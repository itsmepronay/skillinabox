use crate::paths::{expand_path, load_agent_paths_sync, AgentPathEntry};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

const DISABLED_DIR_NAME: &str = ".disabled";
const SKIPPED_DIRS: &[&str] = &[".git", "node_modules"];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SkillStatus {
    Enabled,
    Disabled,
    Missing,
    Conflict,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillRecord {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub version: Option<String>,
    pub agent_id: String,
    pub agent_label: String,
    pub path: String,
    pub skill_md_path: String,
    pub status: SkillStatus,
    pub link_mode: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillFileEntry {
    pub name: String,
    pub relative_path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillInspection {
    pub skill_path: String,
    pub skill_md_path: String,
    pub name: String,
    pub description: Option<String>,
    pub version: Option<String>,
    pub content: String,
    pub files: Vec<SkillFileEntry>,
}

#[derive(Debug, Default)]
struct FrontmatterMeta {
    name: Option<String>,
    description: Option<String>,
    version: Option<String>,
}

fn read_text_utf8_normalized(path: &Path) -> Result<String, String> {
    let bytes =
        fs::read(path).map_err(|e| format!("Failed to read '{}': {e}", path.display()))?;
    let text = String::from_utf8_lossy(&bytes);
    let normalized = text
        .strip_prefix('\u{feff}')
        .unwrap_or(&text)
        .replace("\r\n", "\n");
    Ok(normalized)
}

fn unquote_yaml_value(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.len() >= 2 {
        let bytes = trimmed.as_bytes();
        let first = bytes[0];
        let last = bytes[trimmed.len() - 1];
        if (first == b'"' && last == b'"') || (first == b'\'' && last == b'\'') {
            return trimmed[1..trimmed.len() - 1].to_string();
        }
    }
    trimmed.to_string()
}

fn parse_frontmatter(content: &str) -> FrontmatterMeta {
    let mut meta = FrontmatterMeta::default();
    let mut lines = content.lines();

    let first_line = match lines.next() {
        Some(line) => line.trim(),
        None => return meta,
    };

    if first_line != "---" {
        return meta;
    }

    let mut current_multiline_key: Option<String> = None;
    let mut multiline_buf: Vec<String> = Vec::new();

    let flush_multiline = |key: &mut Option<String>, buf: &mut Vec<String>, meta: &mut FrontmatterMeta| {
        if let Some(k) = key.take() {
            let joined = buf.join(" ").trim().to_string();
            buf.clear();
            if !joined.is_empty() {
                match k.as_str() {
                    "name" => meta.name = Some(joined),
                    "description" => meta.description = Some(joined),
                    "version" => meta.version = Some(joined),
                    _ => {}
                }
            }
        }
    };

    for line in lines {
        let trimmed = line.trim();
        if trimmed == "---" || trimmed == "..." {
            flush_multiline(&mut current_multiline_key, &mut multiline_buf, &mut meta);
            break;
        }

        if current_multiline_key.is_some() {
            if line.starts_with(' ') || line.starts_with('\t') || trimmed.is_empty() {
                if !trimmed.is_empty() {
                    multiline_buf.push(trimmed.to_string());
                }
                continue;
            } else {
                flush_multiline(&mut current_multiline_key, &mut multiline_buf, &mut meta);
            }
        }

        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }

        if let Some((raw_key, raw_val)) = line.split_once(':') {
            let key = raw_key.trim().to_ascii_lowercase();
            let val = raw_val.trim();

            if val == "|" || val == ">" || val == "|-" || val == ">-" || val.is_empty() {
                if matches!(key.as_str(), "name" | "description" | "version") {
                    current_multiline_key = Some(key);
                    multiline_buf.clear();
                }
                continue;
            }

            let cleaned = unquote_yaml_value(val);
            if cleaned.is_empty() {
                continue;
            }

            match key.as_str() {
                "name" => meta.name = Some(cleaned),
                "description" => meta.description = Some(cleaned),
                "version" => meta.version = Some(cleaned),
                _ => {}
            }
        }
    }

    flush_multiline(&mut current_multiline_key, &mut multiline_buf, &mut meta);
    meta
}

fn detect_link_mode(path: &Path) -> String {
    let meta = match fs::symlink_metadata(path) {
        Ok(m) => m,
        Err(_) => return "unknown".to_string(),
    };

    if meta.file_type().is_symlink() {
        return "symlink".to_string();
    }

    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0000_0400;
        if (meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT) != 0 && meta.is_dir() {
            return "junction".to_string();
        }
    }

    if meta.is_dir() {
        "copy".to_string()
    } else {
        "unknown".to_string()
    }
}

fn resolve_home_dir_fallback(app: &AppHandle) -> PathBuf {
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

fn scan_skill_entry(
    entry_path: &Path,
    agent: &AgentPathEntry,
    is_disabled_location: bool,
) -> Option<SkillRecord> {
    let link_mode = detect_link_mode(entry_path);

    // Follow symlinks/junctions when checking if the target directory is readable.
    let target_exists_as_dir = entry_path.is_dir();
    if !target_exists_as_dir && link_mode == "copy" {
        return None;
    }

    let folder_name = entry_path.file_name()?.to_string_lossy().into_owned();
    let clean_folder_name = folder_name
        .strip_suffix(".disabled")
        .unwrap_or(&folder_name)
        .to_string();
    let is_disabled = is_disabled_location || folder_name.ends_with(".disabled");

    let skill_md_path = entry_path.join("SKILL.md");

    let (status, meta) = if !target_exists_as_dir || !skill_md_path.is_file() {
        (SkillStatus::Missing, FrontmatterMeta::default())
    } else {
        let parsed = read_text_utf8_normalized(&skill_md_path)
            .map(|c| parse_frontmatter(&c))
            .unwrap_or_default();
        let st = if is_disabled {
            SkillStatus::Disabled
        } else {
            SkillStatus::Enabled
        };
        (st, parsed)
    };

    let name = meta.name.unwrap_or_else(|| clean_folder_name.clone());
    let id = format!("{}:{}", agent.id, clean_folder_name);

    Some(SkillRecord {
        id,
        name,
        description: meta.description,
        version: meta.version,
        agent_id: agent.id.clone(),
        agent_label: agent.label.clone(),
        path: entry_path.to_string_lossy().into_owned(),
        skill_md_path: skill_md_path.to_string_lossy().into_owned(),
        status,
        link_mode,
    })
}

fn scan_agent_directory(agent: &AgentPathEntry, root: &Path) -> Vec<SkillRecord> {
    let mut records = Vec::new();
    let read_dir = match fs::read_dir(root) {
        Ok(rd) => rd,
        Err(_) => return records,
    };

    for dir_entry in read_dir.flatten() {
        let entry_path = dir_entry.path();
        let file_name = dir_entry.file_name().to_string_lossy().into_owned();

        if file_name == DISABLED_DIR_NAME {
            if let Ok(disabled_rd) = fs::read_dir(&entry_path) {
                for disabled_entry in disabled_rd.flatten() {
                    let disabled_path = disabled_entry.path();
                    let link_mode = detect_link_mode(&disabled_path);
                    if disabled_path.is_dir() || link_mode == "symlink" || link_mode == "junction" {
                        if let Some(rec) = scan_skill_entry(&disabled_path, agent, true) {
                            records.push(rec);
                        }
                    }
                }
            }
            continue;
        }

        if file_name.starts_with('.') {
            continue;
        }

        let link_mode = detect_link_mode(&entry_path);
        let is_dir_or_link =
            entry_path.is_dir() || link_mode == "symlink" || link_mode == "junction";

        if is_dir_or_link {
            if let Some(rec) = scan_skill_entry(&entry_path, agent, false) {
                records.push(rec);
            }
        }
    }

    records
}

fn walk_skill_files(root: &Path, current: &Path, out: &mut Vec<SkillFileEntry>) -> Result<(), String> {
    let mut entries: Vec<_> = fs::read_dir(current)
        .map_err(|e| format!("Failed to read directory '{}': {e}", current.display()))?
        .flatten()
        .collect();

    entries.sort_by_key(|e| {
        let is_dir = e.path().is_dir();
        let name = e.file_name().to_string_lossy().to_ascii_lowercase();
        (!is_dir, name)
    });

    for entry in entries {
        let name = entry.file_name().to_string_lossy().into_owned();
        if SKIPPED_DIRS.contains(&name.as_str()) {
            continue;
        }

        let path = entry.path();
        let metadata = match fs::symlink_metadata(&path) {
            Ok(m) => m,
            Err(_) => continue,
        };

        let is_dir = path.is_dir();
        let rel = path
            .strip_prefix(root)
            .unwrap_or(&path)
            .to_string_lossy()
            .replace('\\', "/");

        out.push(SkillFileEntry {
            name,
            relative_path: rel,
            is_dir,
            size_bytes: if is_dir { 0 } else { metadata.len() },
        });

        // Avoid infinite symlink/junction loops by only recursing into real directories.
        if is_dir && detect_link_mode(&path) == "copy" {
            walk_skill_files(root, &path, out)?;
        }
    }

    Ok(())
}

#[tauri::command]
pub async fn list_installed_skills(
    app: AppHandle,
    agent_ids: Option<Vec<String>>,
) -> Result<Vec<SkillRecord>, String> {
    let home_dir = resolve_home_dir_fallback(&app);
    let agent_paths = load_agent_paths_sync(&app)?;

    let filter_set: Option<HashSet<String>> =
        agent_ids.map(|ids| ids.into_iter().collect());

    let mut all_records = Vec::new();

    for agent in &agent_paths {
        if !agent.enabled {
            continue;
        }
        if let Some(ref allowed) = filter_set {
            if !allowed.contains(&agent.id) {
                continue;
            }
        }

        let expanded = expand_path(&agent.path, &home_dir);
        if !expanded.is_dir() {
            continue;
        }

        all_records.extend(scan_agent_directory(agent, &expanded));
    }

    // Flag duplicate skill names across enabled agents as Conflict.
    let mut enabled_name_agents: HashMap<String, HashSet<String>> = HashMap::new();
    for rec in &all_records {
        if rec.status == SkillStatus::Enabled {
            enabled_name_agents
                .entry(rec.name.to_ascii_lowercase())
                .or_default()
                .insert(rec.agent_id.clone());
        }
    }

    for rec in &mut all_records {
        if rec.status == SkillStatus::Enabled {
            if let Some(agents) = enabled_name_agents.get(&rec.name.to_ascii_lowercase()) {
                if agents.len() > 1 {
                    rec.status = SkillStatus::Conflict;
                }
            }
        }
    }

    all_records.sort_by(|a, b| {
        a.name
            .to_ascii_lowercase()
            .cmp(&b.name.to_ascii_lowercase())
            .then_with(|| a.agent_id.cmp(&b.agent_id))
    });

    Ok(all_records)
}

#[tauri::command]
pub async fn inspect_skill(skill_path: String) -> Result<SkillInspection, String> {
    let trimmed = skill_path.trim();
    if trimmed.is_empty() {
        return Err("Skill path cannot be empty".to_string());
    }

    let root = PathBuf::from(trimmed);
    if !root.is_dir() {
        return Err(format!("Skill directory does not exist: '{}'", root.display()));
    }

    let skill_md_path = root.join("SKILL.md");
    let content = if skill_md_path.is_file() {
        read_text_utf8_normalized(&skill_md_path)?
    } else {
        String::new()
    };

    let meta = parse_frontmatter(&content);
    let fallback_name = root
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "unknown-skill".to_string());

    let mut files = Vec::new();
    walk_skill_files(&root, &root, &mut files)?;

    Ok(SkillInspection {
        skill_path: root.to_string_lossy().into_owned(),
        skill_md_path: skill_md_path.to_string_lossy().into_owned(),
        name: meta.name.unwrap_or(fallback_name),
        description: meta.description,
        version: meta.version,
        content,
        files,
    })
}
