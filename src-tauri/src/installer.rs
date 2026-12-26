use crate::lockfile::{
    load_lockfile_sync, save_lockfile_sync, upsert_lockfile_entry, utc_now_iso8601, LockfileEntry,
    SkillsLockfile,
};
use crate::paths::{expand_path, load_agent_paths_sync, AgentPathEntry};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};
use zip::ZipArchive;

const DISABLED_DIR_NAME: &str = ".disabled";

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum DeployMode {
    #[serde(rename = "copy")]
    Copy,
    #[serde(rename = "junction_or_symlink", alias = "junctionOrSymlink")]
    JunctionOrSymlink,
}

impl DeployMode {
    pub fn as_str(&self) -> &'static str {
        match self {
            DeployMode::Copy => "copy",
            DeployMode::JunctionOrSymlink => "junction_or_symlink",
        }
    }

    fn from_str(raw: &str) -> Self {
        match raw {
            "junction_or_symlink" => DeployMode::JunctionOrSymlink,
            _ => DeployMode::Copy,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallGitRequest {
    pub repo_url: String,
    #[serde(default)]
    pub subpath: Option<String>,
    #[serde(default)]
    pub branch: Option<String>,
    pub target_agents: Vec<String>,
    pub deploy_mode: DeployMode,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallLocalRequest {
    pub source_path: String,
    pub target_agents: Vec<String>,
    pub deploy_mode: DeployMode,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillActionResult {
    pub skill_id: String,
    pub name: String,
    pub message: String,
    pub deployed_paths: Vec<String>,
    pub lockfile: SkillsLockfile,
}

/// RAII temporary staging directory that cleans itself up on drop (success or error).
struct TempStagingDir {
    path: PathBuf,
}

impl TempStagingDir {
    fn new(prefix: &str) -> Result<Self, String> {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let pid = std::process::id();
        let dir = std::env::temp_dir().join(format!("skillinabox-{prefix}-{pid}-{nanos}"));
        fs::create_dir_all(&dir).map_err(|e| {
            format!(
                "Failed to create staging directory '{}': {e}",
                dir.display()
            )
        })?;
        Ok(Self { path: dir })
    }

    fn path(&self) -> &Path {
        &self.path
    }
}

impl Drop for TempStagingDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

#[derive(Debug, Default)]
struct ParsedSkillMeta {
    name: Option<String>,
    version: Option<String>,
}

/// Reads SKILL.md strictly as text with CRLF -> LF normalization in memory.
/// Never modifies files on disk or touches binary assets.
fn read_skill_md_meta(skill_dir: &Path) -> Result<ParsedSkillMeta, String> {
    let skill_md = skill_dir.join("SKILL.md");
    if !skill_md.is_file() {
        return Err(format!(
            "Invalid skill package: missing SKILL.md in '{}'",
            skill_dir.display()
        ));
    }

    let bytes = fs::read(&skill_md)
        .map_err(|e| format!("Failed to read '{}': {e}", skill_md.display()))?;
    let lossy = String::from_utf8_lossy(&bytes);
    let normalized = lossy
        .strip_prefix('\u{feff}')
        .unwrap_or(&lossy)
        .replace("\r\n", "\n");

    let mut meta = ParsedSkillMeta::default();
    let mut lines = normalized.lines();
    if lines.next().map(str::trim) != Some("---") {
        return Ok(meta);
    }

    for line in lines {
        let trimmed = line.trim();
        if trimmed == "---" || trimmed == "..." {
            break;
        }
        if let Some((raw_k, raw_v)) = line.split_once(':') {
            let key = raw_k.trim().to_ascii_lowercase();
            let val = raw_v
                .trim()
                .trim_matches('"')
                .trim_matches('\'')
                .trim()
                .to_string();
            if val.is_empty() {
                continue;
            }
            match key.as_str() {
                "name" => meta.name = Some(val),
                "version" => meta.version = Some(val),
                _ => {}
            }
        }
    }

    Ok(meta)
}

fn sanitize_skill_id(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "skill".to_string()
    } else {
        trimmed
    }
}

fn validate_git_url(raw: &str) -> Result<String, String> {
    let url = raw.trim();
    if url.is_empty() {
        return Err("Repository URL cannot be empty".to_string());
    }
    if url.starts_with('-') {
        return Err("Invalid repository URL: must not start with '-'".to_string());
    }
    if url.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err("Invalid repository URL: whitespace or control characters are not allowed".to_string());
    }

    let is_https = url.starts_with("https://");
    let is_ssh_scheme = url.starts_with("ssh://");
    let is_scp_ssh = url.starts_with("git@") && url.contains(':');

    if !(is_https || is_ssh_scheme || is_scp_ssh) {
        return Err(
            "Unsupported repository URL. Use an HTTPS (https://...) or SSH (git@... / ssh://...) Git URL."
                .to_string(),
        );
    }

    Ok(url.to_string())
}

fn validate_relative_subpath(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim().trim_matches('/').trim_matches('\\');
    if trimmed.is_empty() {
        return Err("Subpath cannot be empty".to_string());
    }

    let rel = PathBuf::from(trimmed);
    for comp in rel.components() {
        match comp {
            Component::Normal(_) => {}
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(format!(
                    "Invalid subpath '{raw}': path traversal and absolute paths are not allowed"
                ));
            }
        }
    }

    Ok(rel)
}

fn validate_branch_name(raw: &str) -> Result<String, String> {
    let branch = raw.trim();
    if branch.is_empty() {
        return Err("Branch name cannot be empty".to_string());
    }
    if branch.starts_with('-') || branch.contains("..") || branch.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err(format!("Invalid Git branch/tag name: '{branch}'"));
    }
    Ok(branch.to_string())
}

fn resolve_home_dir(app: &AppHandle) -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        if let Ok(profile) = std::env::var("USERPROFILE") {
            if !profile.trim().is_empty() {
                return PathBuf::from(profile);
            }
        }
    }
    if let Ok(home) = std::env::var("HOME") {
        if !home.trim().is_empty() {
            return PathBuf::from(home);
        }
    }
    app.path().home_dir().unwrap_or_else(|_| PathBuf::from("."))
}

fn resolve_target_agents(
    app: &AppHandle,
    requested_ids: &[String],
) -> Result<Vec<(AgentPathEntry, PathBuf)>, String> {
    if requested_ids.is_empty() {
        return Err("Select at least one target agent".to_string());
    }

    let home = resolve_home_dir(app);
    let registry = load_agent_paths_sync(app)?;
    let mut resolved = Vec::new();

    for req_id in requested_ids {
        let entry = registry
            .iter()
            .find(|e| e.id == *req_id)
            .ok_or_else(|| format!("Unknown target agent id: '{req_id}'"))?;
        let expanded = expand_path(&entry.path, &home);
        resolved.push((entry.clone(), expanded));
    }

    Ok(resolved)
}

fn central_store_dir(app: &AppHandle, skill_id: &str) -> Result<PathBuf, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
    Ok(data_dir.join("store").join(skill_id))
}

fn is_windows_reparse_dir(path: &Path) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0000_0400;
        if let Ok(meta) = fs::symlink_metadata(path) {
            return (meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT) != 0 && meta.is_dir();
        }
    }
    let _ = path;
    false
}

/// Removes a deployed skill directory, POSIX symlink, or Windows NTFS directory junction
/// without recursing into the target of a link.
fn remove_deployed_entry(path: &Path) -> Result<(), String> {
    let meta = match fs::symlink_metadata(path) {
        Ok(m) => m,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(format!("Failed to inspect '{}': {e}", path.display())),
    };

    if meta.file_type().is_symlink() {
        // On Windows, directory symlinks are removed with remove_dir; on Unix with remove_file.
        #[cfg(windows)]
        {
            if meta.is_dir() {
                fs::remove_dir(path)
                    .map_err(|e| format!("Failed to remove directory symlink '{}': {e}", path.display()))?;
                return Ok(());
            }
        }
        fs::remove_file(path)
            .map_err(|e| format!("Failed to remove symlink '{}': {e}", path.display()))?;
        return Ok(());
    }

    if is_windows_reparse_dir(path) {
        fs::remove_dir(path)
            .map_err(|e| format!("Failed to remove Windows junction '{}': {e}", path.display()))?;
        return Ok(());
    }

    if meta.is_dir() {
        fs::remove_dir_all(path)
            .map_err(|e| format!("Failed to remove directory '{}': {e}", path.display()))?;
    } else {
        fs::remove_file(path)
            .map_err(|e| format!("Failed to remove file '{}': {e}", path.display()))?;
    }

    Ok(())
}

/// Byte-for-byte recursive copy that preserves binary assets untouched and skips `.git`.
fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    fs::create_dir_all(dst)
        .map_err(|e| format!("Failed to create directory '{}': {e}", dst.display()))?;

    let entries = fs::read_dir(src)
        .map_err(|e| format!("Failed to read source directory '{}': {e}", src.display()))?;

    for entry_res in entries {
        let entry = entry_res.map_err(|e| format!("Failed to read directory entry: {e}"))?;
        let name = entry.file_name();
        if name == ".git" {
            continue;
        }

        let src_path = entry.path();
        let dst_path = dst.join(&name);
        let meta = fs::symlink_metadata(&src_path)
            .map_err(|e| format!("Failed to stat '{}': {e}", src_path.display()))?;

        if meta.file_type().is_symlink() {
            // Skip nested symlinks during copy to prevent escaping the skill package.
            continue;
        }

        if meta.is_dir() {
            copy_dir_recursive(&src_path, &dst_path)?;
        } else if meta.is_file() {
            fs::copy(&src_path, &dst_path).map_err(|e| {
                format!(
                    "Failed to copy '{}' to '{}': {e}",
                    src_path.display(),
                    dst_path.display()
                )
            })?;
        }
    }

    Ok(())
}

fn create_junction_or_symlink(target: &Path, link: &Path) -> Result<(), String> {
    if fs::symlink_metadata(link).is_ok() {
        return Err(format!(
            "Target link path '{}' already exists; remove or resolve conflict before linking.",
            link.display()
        ));
    }

    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(target, link).map_err(|e| {
            format!(
                "Failed to create symlink '{}' -> '{}': {e}",
                link.display(),
                target.display()
            )
        })
    }

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;

        let link_str = link.to_string_lossy();
        let target_str = target.to_string_lossy();

        // Reject UNC/SMB network paths upfront: NTFS directory junctions only work on local NTFS volumes.
        if link_str.starts_with(r"\\") || target_str.starts_with(r"\\") {
            return Err(format!(
                "Windows NTFS directory junctions are not supported on UNC/SMB network paths ('{}'). Switch Deployment Mode to 'Copy'.",
                link.display()
            ));
        }

        if link_str.contains('"')
            || target_str.contains('"')
            || link_str.chars().any(|c| c.is_control())
            || target_str.chars().any(|c| c.is_control())
        {
            return Err("Invalid characters in path for Windows junction creation.".to_string());
        }

        if std::os::windows::fs::symlink_dir(target, link).is_ok() {
            return Ok(());
        }

        // Clean up any partial artifact before attempting NTFS directory junction fallback.
        let _ = remove_deployed_entry(link);

        // Fall back to NTFS directory junction via cmd /C mklink /J with explicit quoting via raw_arg.
        let raw_cmdline = format!(r#"/C mklink /J "{}" "{}""#, link_str, target_str);
        let output = Command::new("cmd")
            .raw_arg(&raw_cmdline)
            .output()
            .map_err(|e| format!("Failed to invoke mklink for NTFS junction: {e}"))?;

        if !output.status.success() {
            let _ = remove_deployed_entry(link);
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
            let combined = format!("{stderr} {stdout}").trim().to_string();
            let lower = combined.to_ascii_lowercase();

            if lower.contains("local ntfs") || lower.contains("not supported") {
                return Err(format!(
                    "Windows NTFS junction unsupported on drive for '{}' (FAT32/exFAT or network volume). Use 'Copy' mode instead. ({combined})",
                    link.display()
                ));
            }
            if lower.contains("already exists") {
                return Err(format!(
                    "Cannot create junction '{}': target already exists. ({combined})",
                    link.display()
                ));
            }
            if lower.contains("access is denied") || lower.contains("privilege") {
                return Err(format!(
                    "Permission denied creating junction '{}'. Check folder permissions or use 'Copy' mode. ({combined})",
                    link.display()
                ));
            }

            return Err(format!(
                "Failed to create Windows directory junction '{}' -> '{}': {combined}. Try 'Copy' deployment mode.",
                link.display(),
                target.display()
            ));
        }

        // Verify the created junction is readable; roll back if broken.
        if !link.is_dir() {
            let _ = remove_deployed_entry(link);
            return Err(format!(
                "Created Windows junction '{}' could not be verified as a readable directory; rolled back.",
                link.display()
            ));
        }
        Ok(())
    }
}

fn deploy_staged_skill(
    app: &AppHandle,
    staged_skill_dir: &Path,
    skill_id: &str,
    targets: &[(AgentPathEntry, PathBuf)],
    deploy_mode: DeployMode,
) -> Result<Vec<String>, String> {
    let mut deployed_paths = Vec::with_capacity(targets.len());
    let mut created_entries: Vec<PathBuf> = Vec::with_capacity(targets.len());

    let store_path = if deploy_mode == DeployMode::JunctionOrSymlink {
        let store = central_store_dir(app, skill_id)?;
        remove_deployed_entry(&store)?;
        copy_dir_recursive(staged_skill_dir, &store)?;
        Some(store)
    } else {
        None
    };

    let rollback = |entries: &[PathBuf], store: &Option<PathBuf>| {
        for p in entries {
            let _ = remove_deployed_entry(p);
        }
        if let Some(s) = store {
            let _ = remove_deployed_entry(s);
        }
    };

    for (_, agent_root) in targets {
        if let Err(e) = fs::create_dir_all(agent_root) {
            rollback(&created_entries, &store_path);
            return Err(format!(
                "Failed to create agent skills directory '{}': {e}",
                agent_root.display()
            ));
        }

        let dest_dir = agent_root.join(skill_id);
        let disabled_dir = agent_root.join(DISABLED_DIR_NAME).join(skill_id);

        if let Err(e) = remove_deployed_entry(&dest_dir)
            .and_then(|_| remove_deployed_entry(&disabled_dir))
        {
            rollback(&created_entries, &store_path);
            return Err(e);
        }

        let deploy_res = match deploy_mode {
            DeployMode::Copy => copy_dir_recursive(staged_skill_dir, &dest_dir),
            DeployMode::JunctionOrSymlink => match store_path.as_ref() {
                Some(target) => create_junction_or_symlink(target, &dest_dir),
                None => Err("Internal error: missing central store path".to_string()),
            },
        };

        if let Err(e) = deploy_res {
            let _ = remove_deployed_entry(&dest_dir);
            rollback(&created_entries, &store_path);
            return Err(e);
        }

        created_entries.push(dest_dir.clone());
        deployed_paths.push(dest_dir.to_string_lossy().into_owned());
    }

    Ok(deployed_paths)
}

fn extract_zip_safe(zip_path: &Path, dest_dir: &Path) -> Result<PathBuf, String> {
    let file = fs::File::open(zip_path)
        .map_err(|e| format!("Failed to open ZIP archive '{}': {e}", zip_path.display()))?;
    let mut archive = ZipArchive::new(file)
        .map_err(|e| format!("Invalid ZIP archive '{}': {e}", zip_path.display()))?;

    let canonical_dest = fs::canonicalize(dest_dir)
        .map_err(|e| format!("Failed to canonicalize staging dir: {e}"))?;

    for i in 0..archive.len() {
        let mut entry = archive
            .by_index(i)
            .map_err(|e| format!("Failed to read ZIP entry #{i}: {e}"))?;

        // Zip Slip protection: enclosed_name() rejects absolute paths, drive prefixes, and `..`.
        let enclosed = entry.enclosed_name().ok_or_else(|| {
            format!(
                "Unsafe path detected in ZIP archive (Zip Slip rejected): '{}'",
                entry.name()
            )
        })?;

        let out_path = canonical_dest.join(&enclosed);
        if !out_path.starts_with(&canonical_dest) {
            return Err(format!(
                "Unsafe extraction path outside staging root: '{}'",
                entry.name()
            ));
        }

        // Reject symlink entries inside untrusted archives.
        if let Some(mode) = entry.unix_mode() {
            if (mode & 0o170000) == 0o120000 {
                return Err(format!(
                    "Refusing to extract symlink '{}' from ZIP archive",
                    entry.name()
                ));
            }
        }

        if entry.is_dir() {
            fs::create_dir_all(&out_path)
                .map_err(|e| format!("Failed to create extracted dir '{}': {e}", out_path.display()))?;
        } else {
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent)
                    .map_err(|e| format!("Failed to create parent dir '{}': {e}", parent.display()))?;
            }
            let mut out_file = fs::File::create(&out_path)
                .map_err(|e| format!("Failed to create extracted file '{}': {e}", out_path.display()))?;
            io::copy(&mut entry, &mut out_file)
                .map_err(|e| format!("Failed to extract '{}': {e}", entry.name()))?;
        }
    }

    // If SKILL.md is directly in dest_dir, use dest_dir; otherwise unwrap a single top-level directory.
    if canonical_dest.join("SKILL.md").is_file() {
        return Ok(canonical_dest);
    }

    let top_entries: Vec<PathBuf> = fs::read_dir(&canonical_dest)
        .map_err(|e| format!("Failed to inspect extracted ZIP: {e}"))?
        .flatten()
        .map(|e| e.path())
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|n| !n.starts_with("__MACOSX") && !n.starts_with('.'))
                .unwrap_or(true)
        })
        .collect();

    if top_entries.len() == 1 && top_entries[0].is_dir() && top_entries[0].join("SKILL.md").is_file()
    {
        return Ok(top_entries[0].clone());
    }

    Err("ZIP archive does not contain SKILL.md at root or inside a single top-level folder".to_string())
}

fn clone_git_to_staging(
    repo_url: &str,
    branch: Option<&str>,
    staging_dir: &Path,
) -> Result<(PathBuf, Option<String>), String> {
    let clone_dir = staging_dir.join("repo");
    let mut cmd = Command::new("git");
    cmd.env("GIT_TERMINAL_PROMPT", "0");
    if std::env::var_os("GIT_SSH_COMMAND").is_none() {
        cmd.env("GIT_SSH_COMMAND", "ssh -o BatchMode=yes");
    }

    cmd.arg("clone").arg("--depth").arg("1");
    if let Some(b) = branch {
        cmd.arg("--branch").arg(b);
    }
    cmd.arg("--").arg(repo_url).arg(&clone_dir);

    let output = cmd.output().map_err(|e| {
        if e.kind() == io::ErrorKind::NotFound {
            "Git executable not found in PATH. Install Git and retry.".to_string()
        } else {
            format!("Failed to execute git clone: {e}")
        }
    })?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("git clone failed: {}", stderr.trim()));
    }

    let commit = Command::new("git")
        .arg("-C")
        .arg(&clone_dir)
        .args(["rev-parse", "--short", "HEAD"])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .filter(|s| !s.is_empty());

    Ok((clone_dir, commit))
}

fn install_from_git_inner(
    app: &AppHandle,
    req: InstallGitRequest,
) -> Result<SkillActionResult, String> {
    let repo_url = validate_git_url(&req.repo_url)?;
    let branch = match req.branch.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(b) => Some(validate_branch_name(b)?),
        None => None,
    };
    let rel_subpath = match req.subpath.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(sp) => Some(validate_relative_subpath(sp)?),
        None => None,
    };
    let targets = resolve_target_agents(app, &req.target_agents)?;

    let staging = TempStagingDir::new("git")?;
    let (clone_dir, commit) = clone_git_to_staging(&repo_url, branch.as_deref(), staging.path())?;

    let source_skill_dir = match &rel_subpath {
        Some(sp) => {
            let candidate = clone_dir.join(sp);
            if !candidate.is_dir() {
                return Err(format!(
                    "Subpath '{}' does not exist in repository '{}'",
                    sp.display(),
                    repo_url
                ));
            }
            // Verify canonical path remains inside clone_dir.
            let canon_clone = fs::canonicalize(&clone_dir)
                .map_err(|e| format!("Failed to canonicalize clone dir: {e}"))?;
            let canon_sub = fs::canonicalize(&candidate)
                .map_err(|e| format!("Failed to canonicalize subpath: {e}"))?;
            if !canon_sub.starts_with(&canon_clone) {
                return Err("Subpath escapes cloned repository root".to_string());
            }
            canon_sub
        }
        None => clone_dir.clone(),
    };

    let meta = read_skill_md_meta(&source_skill_dir)?;

    let fallback_name = rel_subpath
        .as_ref()
        .and_then(|p| p.file_name())
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| {
            repo_url
                .trim_end_matches('/')
                .trim_end_matches(".git")
                .rsplit(['/', ':'])
                .next()
                .unwrap_or("skill")
                .to_string()
        });

    let name = meta.name.unwrap_or(fallback_name);
    let skill_id = sanitize_skill_id(&name);
    let commit_or_version = commit.or(meta.version);

    let deployed_paths =
        deploy_staged_skill(app, &source_skill_dir, &skill_id, &targets, req.deploy_mode)?;

    let now = utc_now_iso8601();
    let lockfile = upsert_lockfile_entry(
        app,
        LockfileEntry {
            skill_id: skill_id.clone(),
            name: name.clone(),
            source_type: "git".to_string(),
            source_url: repo_url,
            subpath: req.subpath.filter(|s| !s.trim().is_empty()),
            commit_or_version,
            deploy_mode: req.deploy_mode.as_str().to_string(),
            target_agents: req.target_agents,
            installed_at: now.clone(),
            updated_at: now,
        },
    )?;

    Ok(SkillActionResult {
        skill_id,
        name: name.clone(),
        message: format!("Installed '{name}' to {} agent(s)", deployed_paths.len()),
        deployed_paths,
        lockfile,
    })
}

fn install_from_local_inner(
    app: &AppHandle,
    req: InstallLocalRequest,
) -> Result<SkillActionResult, String> {
    let trimmed = req.source_path.trim();
    if trimmed.is_empty() {
        return Err("Source path cannot be empty".to_string());
    }

    let home = resolve_home_dir(app);
    let expanded_source = expand_path(trimmed, &home);
    if !expanded_source.exists() {
        return Err(format!(
            "Source path does not exist: '{}'",
            expanded_source.display()
        ));
    }

    let targets = resolve_target_agents(app, &req.target_agents)?;
    let staging = TempStagingDir::new("local")?;

    let (staged_skill_dir, source_type) = if expanded_source.is_dir() {
        let staged = staging.path().join("folder");
        copy_dir_recursive(&expanded_source, &staged)?;
        (staged, "local".to_string())
    } else if expanded_source
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("zip"))
        .unwrap_or(false)
    {
        let extract_root = staging.path().join("zip");
        fs::create_dir_all(&extract_root)
            .map_err(|e| format!("Failed to create zip staging dir: {e}"))?;
        let skill_dir = extract_zip_safe(&expanded_source, &extract_root)?;
        (skill_dir, "zip".to_string())
    } else {
        return Err(
            "Local source must be a skill directory or a .zip archive".to_string(),
        );
    };

    let meta = read_skill_md_meta(&staged_skill_dir)?;
    let fallback_name = expanded_source
        .file_stem()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "local-skill".to_string());

    let name = meta.name.unwrap_or(fallback_name);
    let skill_id = sanitize_skill_id(&name);

    let deployed_paths =
        deploy_staged_skill(app, &staged_skill_dir, &skill_id, &targets, req.deploy_mode)?;

    let now = utc_now_iso8601();
    let lockfile = upsert_lockfile_entry(
        app,
        LockfileEntry {
            skill_id: skill_id.clone(),
            name: name.clone(),
            source_type,
            source_url: expanded_source.to_string_lossy().into_owned(),
            subpath: None,
            commit_or_version: meta.version,
            deploy_mode: req.deploy_mode.as_str().to_string(),
            target_agents: req.target_agents,
            installed_at: now.clone(),
            updated_at: now,
        },
    )?;

    Ok(SkillActionResult {
        skill_id,
        name: name.clone(),
        message: format!("Installed '{name}' to {} agent(s)", deployed_paths.len()),
        deployed_paths,
        lockfile,
    })
}

fn find_owning_agent_root(app: &AppHandle, target_path: &Path) -> Result<PathBuf, String> {
    let home = resolve_home_dir(app);
    let registry = load_agent_paths_sync(app)?;

    // Canonicalize the parent directory so symlinks/junctions at the leaf are not followed.
    let parent = target_path
        .parent()
        .ok_or_else(|| format!("Invalid skill path '{}'", target_path.display()))?;
    let canon_parent = fs::canonicalize(parent).map_err(|e| {
        format!(
            "Failed to resolve parent directory of '{}': {e}",
            target_path.display()
        )
    })?;

    for entry in registry {
        let root = expand_path(&entry.path, &home);
        if let Ok(canon_root) = fs::canonicalize(&root) {
            if canon_parent == canon_root || canon_parent == canon_root.join(DISABLED_DIR_NAME) {
                return Ok(canon_root);
            }
        }
    }

    Err(format!(
        "Refusing to modify '{}': path is outside all configured agent skill roots",
        target_path.display()
    ))
}

#[tauri::command]
pub async fn install_from_git(
    app: AppHandle,
    req: InstallGitRequest,
) -> Result<SkillActionResult, String> {
    install_from_git_inner(&app, req)
}

#[tauri::command]
pub async fn install_from_local(
    app: AppHandle,
    req: InstallLocalRequest,
) -> Result<SkillActionResult, String> {
    install_from_local_inner(&app, req)
}

#[tauri::command]
pub async fn toggle_skill(
    app: AppHandle,
    skill_path: String,
    enabled: bool,
) -> Result<SkillActionResult, String> {
    let trimmed = skill_path.trim();
    if trimmed.is_empty() {
        return Err("skill_path cannot be empty".to_string());
    }

    let current_path = PathBuf::from(trimmed);
    if fs::symlink_metadata(&current_path).is_err() {
        return Err(format!("Skill path does not exist: '{}'", current_path.display()));
    }

    let agent_root = find_owning_agent_root(&app, &current_path)?;
    let raw_name = current_path
        .file_name()
        .ok_or_else(|| "Invalid skill directory name".to_string())?
        .to_string_lossy()
        .into_owned();
    let clean_name = raw_name
        .strip_suffix(".disabled")
        .unwrap_or(&raw_name)
        .to_string();

    let dest_path = if enabled {
        agent_root.join(&clean_name)
    } else {
        let disabled_root = agent_root.join(DISABLED_DIR_NAME);
        fs::create_dir_all(&disabled_root).map_err(|e| {
            format!(
                "Failed to create disabled directory '{}': {e}",
                disabled_root.display()
            )
        })?;
        disabled_root.join(&clean_name)
    };

    if current_path != dest_path {
        if fs::symlink_metadata(&dest_path).is_ok() {
            return Err(format!(
                "Target path '{}' already exists; resolve conflict before toggling",
                dest_path.display()
            ));
        }

        // fs::rename moves directories, POSIX symlinks, and Windows NTFS junctions
        // atomically within the same volume without dereferencing or touching binary assets.
        fs::rename(&current_path, &dest_path).map_err(|e| {
            format!(
                "Failed to move '{}' to '{}': {e}",
                current_path.display(),
                dest_path.display()
            )
        })?;
    }

    let lockfile = load_lockfile_sync(&app)?;
    let skill_id = sanitize_skill_id(&clean_name);

    Ok(SkillActionResult {
        skill_id,
        name: clean_name.clone(),
        message: if enabled {
            format!("Enabled '{clean_name}'")
        } else {
            format!("Disabled '{clean_name}'")
        },
        deployed_paths: vec![dest_path.to_string_lossy().into_owned()],
        lockfile,
    })
}

#[tauri::command]
pub async fn update_skill(
    app: AppHandle,
    skill_id: String,
) -> Result<SkillActionResult, String> {
    let trimmed = skill_id.trim();
    if trimmed.is_empty() {
        return Err("skill_id cannot be empty".to_string());
    }

    let lockfile = load_lockfile_sync(&app)?;
    let entry = lockfile
        .entries
        .into_iter()
        .find(|e| e.skill_id == trimmed)
        .ok_or_else(|| format!("Skill '{trimmed}' is not tracked in skills-lock.json"))?;

    let deploy_mode = DeployMode::from_str(&entry.deploy_mode);

    match entry.source_type.as_str() {
        "git" => install_from_git_inner(
            &app,
            InstallGitRequest {
                repo_url: entry.source_url,
                subpath: entry.subpath,
                branch: None,
                target_agents: entry.target_agents,
                deploy_mode,
            },
        ),
        "local" | "zip" => install_from_local_inner(
            &app,
            InstallLocalRequest {
                source_path: entry.source_url,
                target_agents: entry.target_agents,
                deploy_mode,
            },
        ),
        other => Err(format!("Unsupported lockfile sourceType '{other}'")),
    }
}

#[tauri::command]
pub async fn uninstall_skill(
    app: AppHandle,
    skill_id: String,
    remove_from_agents: Option<Vec<String>>,
) -> Result<SkillActionResult, String> {
    let trimmed = skill_id.trim();
    if trimmed.is_empty() {
        return Err("skill_id cannot be empty".to_string());
    }
    if trimmed.contains('/') || trimmed.contains('\\') || trimmed.contains("..") {
        return Err(format!("Invalid skill_id '{trimmed}'"));
    }

    let home = resolve_home_dir(&app);
    let registry = load_agent_paths_sync(&app)?;
    let mut lockfile = load_lockfile_sync(&app)?;

    let target_agent_ids: Vec<String> = match remove_from_agents {
        Some(ids) if !ids.is_empty() => ids,
        _ => lockfile
            .entries
            .iter()
            .find(|e| e.skill_id == trimmed)
            .map(|e| e.target_agents.clone())
            .unwrap_or_else(|| registry.iter().map(|r| r.id.clone()).collect()),
    };

    let mut removed_paths = Vec::new();

    for agent_id in &target_agent_ids {
        let Some(agent) = registry.iter().find(|r| r.id == *agent_id) else {
            continue;
        };

        let root = expand_path(&agent.path, &home);
        let Ok(canon_root) = fs::canonicalize(&root) else {
            continue;
        };

        let candidates = [
            canon_root.join(trimmed),
            canon_root.join(DISABLED_DIR_NAME).join(trimmed),
            canon_root.join(format!("{trimmed}.disabled")),
        ];

        for candidate in candidates {
            // Safety check: strictly refuse to delete outside the resolved agent skill root.
            if !candidate.starts_with(&canon_root) {
                return Err(format!(
                    "Refusing to delete '{}': outside agent root '{}'",
                    candidate.display(),
                    canon_root.display()
                ));
            }

            if fs::symlink_metadata(&candidate).is_ok() {
                remove_deployed_entry(&candidate)?;
                removed_paths.push(candidate.to_string_lossy().into_owned());
            }
        }
    }

    // Update or remove the lockfile entry depending on whether any targets remain.
    let mut fully_removed = true;
    if let Some(entry) = lockfile.entries.iter_mut().find(|e| e.skill_id == trimmed) {
        entry
            .target_agents
            .retain(|a| !target_agent_ids.contains(a));
        if !entry.target_agents.is_empty() {
            entry.updated_at = utc_now_iso8601();
            fully_removed = false;
        }
    }

    if fully_removed {
        lockfile.entries.retain(|e| e.skill_id != trimmed);
        if let Ok(store_dir) = central_store_dir(&app, trimmed) {
            let _ = remove_deployed_entry(&store_dir);
        }
    }

    lockfile.updated_at = utc_now_iso8601();
    save_lockfile_sync(&app, &lockfile)?;

    Ok(SkillActionResult {
        skill_id: trimmed.to_string(),
        name: trimmed.to_string(),
        message: format!(
            "Uninstalled '{trimmed}' from {} location(s)",
            removed_paths.len()
        ),
        deployed_paths: removed_paths,
        lockfile,
    })
}
