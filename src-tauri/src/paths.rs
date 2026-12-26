use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Manager};

const AGENT_PATHS_FILE: &str = "agent-paths.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OsInfo {
    pub os: String,
    pub arch: String,
    pub home_dir: String,
    pub git_available: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentPathEntry {
    pub id: String,
    pub label: String,
    pub scope: String,
    pub path: String,
    pub exists: bool,
    pub enabled: bool,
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

    if let Ok(home) = app.path().home_dir() {
        return home;
    }

    PathBuf::from(".")
}

pub fn expand_path(raw: &str, home_dir: &Path) -> PathBuf {
    let trimmed = raw.trim();

    if trimmed == "~" {
        return home_dir.to_path_buf();
    }

    if let Some(rest) = trimmed.strip_prefix("~/").or_else(|| trimmed.strip_prefix("~\\")) {
        return home_dir.join(rest);
    }

    if let Some(rest) = trimmed
        .strip_prefix("%USERPROFILE%\\")
        .or_else(|| trimmed.strip_prefix("%USERPROFILE%/"))
    {
        return home_dir.join(rest);
    }

    if trimmed.eq_ignore_ascii_case("%USERPROFILE%") {
        return home_dir.to_path_buf();
    }

    PathBuf::from(trimmed)
}

fn check_git_available() -> bool {
    Command::new("git")
        .arg("--version")
        .output()
        .map(|output| output.status.success())
        .unwrap_or(false)
}

fn path_exists(raw_path: &str, home_dir: &Path) -> bool {
    let expanded = expand_path(raw_path, home_dir);
    expanded.is_dir()
}

fn config_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let config_dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Failed to resolve app config directory: {e}"))?;
    Ok(config_dir.join(AGENT_PATHS_FILE))
}

fn build_default_registry(home_dir: &Path, project_root: Option<&str>) -> Vec<AgentPathEntry> {
    let antigravity_path = if cfg!(target_os = "windows") {
        home_dir.join(".gemini").join("antigravity").join("skills")
    } else if let Ok(xdg_config) = std::env::var("XDG_CONFIG_HOME") {
        if !xdg_config.trim().is_empty() {
            PathBuf::from(xdg_config).join("antigravity").join("skills")
        } else {
            home_dir.join(".config").join("antigravity").join("skills")
        }
    } else {
        home_dir.join(".config").join("antigravity").join("skills")
    };

    let codex_path = home_dir.join(".codex").join("skills");
    let claude_path = home_dir.join(".claude").join("skills");

    let generic_path = match project_root.map(str::trim).filter(|s| !s.is_empty()) {
        Some(root) => PathBuf::from(root).join(".agents").join("skills"),
        None => home_dir.join(".agents").join("skills"),
    };

    let defaults = vec![
        ("antigravity", "Antigravity", "global", antigravity_path),
        ("codex", "Codex", "global", codex_path),
        ("claude-code", "Claude Code", "global", claude_path),
        ("generic", "Generic (.agents/skills)", "project", generic_path),
    ];

    defaults
        .into_iter()
        .map(|(id, label, scope, path_buf)| {
            let exists = path_buf.is_dir();
            AgentPathEntry {
                id: id.to_string(),
                label: label.to_string(),
                scope: scope.to_string(),
                path: path_buf.to_string_lossy().into_owned(),
                exists,
                enabled: true,
            }
        })
        .collect()
}

fn write_atomic_json(target: &Path, entries: &[AgentPathEntry]) -> Result<(), String> {
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create config directory '{}': {e}", parent.display()))?;
    }

    let payload = serde_json::to_string_pretty(entries)
        .map_err(|e| format!("Failed to serialize agent paths: {e}"))?;

    let tmp_path = target.with_extension("json.tmp");
    {
        let mut file = fs::File::create(&tmp_path)
            .map_err(|e| format!("Failed to create temporary config '{}': {e}", tmp_path.display()))?;
        file.write_all(payload.as_bytes())
            .map_err(|e| format!("Failed to write temporary config '{}': {e}", tmp_path.display()))?;
        file.sync_all()
            .map_err(|e| format!("Failed to flush temporary config '{}': {e}", tmp_path.display()))?;
    }

    fs::rename(&tmp_path, target).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        format!("Failed to persist agent paths to '{}': {e}", target.display())
    })?;

    Ok(())
}

pub fn load_agent_paths_sync(app: &AppHandle) -> Result<Vec<AgentPathEntry>, String> {
    let home_dir = resolve_home_dir(app);
    let file_path = config_file_path(app)?;

    if file_path.is_file() {
        let raw = fs::read_to_string(&file_path)
            .map_err(|e| format!("Failed to read '{}': {e}", file_path.display()))?;
        let mut entries: Vec<AgentPathEntry> = serde_json::from_str(&raw)
            .map_err(|e| format!("Failed to parse '{}': {e}", file_path.display()))?;
        for entry in &mut entries {
            entry.exists = path_exists(&entry.path, &home_dir);
        }
        return Ok(entries);
    }

    Ok(build_default_registry(&home_dir, None))
}

#[tauri::command]
pub async fn get_os_info(app: AppHandle) -> Result<OsInfo, String> {
    let home_dir = resolve_home_dir(&app);
    let git_available = check_git_available();

    Ok(OsInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        home_dir: home_dir.to_string_lossy().into_owned(),
        git_available,
    })
}

#[tauri::command]
pub async fn get_agent_paths(app: AppHandle) -> Result<Vec<AgentPathEntry>, String> {
    load_agent_paths_sync(&app)
}

#[tauri::command]
pub async fn save_agent_paths(
    app: AppHandle,
    entries: Vec<AgentPathEntry>,
) -> Result<Vec<AgentPathEntry>, String> {
    let home_dir = resolve_home_dir(&app);
    let mut sanitized = Vec::with_capacity(entries.len());

    for mut entry in entries {
        entry.id = entry.id.trim().to_string();
        entry.label = entry.label.trim().to_string();
        entry.scope = entry.scope.trim().to_string();
        entry.path = entry.path.trim().to_string();

        if entry.id.is_empty() {
            return Err("Agent path entry id cannot be empty".to_string());
        }
        if entry.path.is_empty() {
            return Err(format!("Path for agent '{}' cannot be empty", entry.id));
        }
        if entry.label.is_empty() {
            entry.label = entry.id.clone();
        }
        if entry.scope.is_empty() {
            entry.scope = "global".to_string();
        }

        entry.exists = path_exists(&entry.path, &home_dir);
        sanitized.push(entry);
    }

    let file_path = config_file_path(&app)?;
    write_atomic_json(&file_path, &sanitized)?;
    Ok(sanitized)
}

#[tauri::command]
pub async fn detect_agent_paths(
    app: AppHandle,
    project_root: Option<String>,
) -> Result<Vec<AgentPathEntry>, String> {
    let home_dir = resolve_home_dir(&app);
    let mut detected = build_default_registry(&home_dir, project_root.as_deref());

    // Preserve any custom user-defined entries already saved in the registry.
    let file_path = config_file_path(&app)?;
    if file_path.is_file() {
        if let Ok(raw) = fs::read_to_string(&file_path) {
            if let Ok(existing) = serde_json::from_str::<Vec<AgentPathEntry>>(&raw) {
                for entry in existing {
                    let already_present = detected.iter().any(|d| d.id == entry.id);
                    if !already_present {
                        let exists = path_exists(&entry.path, &home_dir);
                        detected.push(AgentPathEntry { exists, ..entry });
                    }
                }
            }
        }
    }

    Ok(detected)
}
