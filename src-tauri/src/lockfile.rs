use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const LOCKFILE_NAME: &str = "skills-lock.json";
pub const LOCKFILE_SCHEMA_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockfileEntry {
    pub skill_id: String,
    pub name: String,
    pub source_type: String,
    pub source_url: String,
    #[serde(default)]
    pub subpath: Option<String>,
    #[serde(default)]
    pub commit_or_version: Option<String>,
    pub deploy_mode: String,
    pub target_agents: Vec<String>,
    pub installed_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillsLockfile {
    pub version: u32,
    pub updated_at: String,
    pub entries: Vec<LockfileEntry>,
}

/// Converts a Unix timestamp to an ISO-8601 UTC string (YYYY-MM-DDTHH:MM:SSZ)
/// without pulling in an external datetime crate.
pub fn utc_now_iso8601() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    let hour = rem / 3_600;
    let minute = (rem % 3_600) / 60;
    let second = rem % 60;

    // Howard Hinnant's civil_from_days algorithm (Gregorian calendar).
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };

    format!("{year:04}-{m:02}-{d:02}T{hour:02}:{minute:02}:{second:02}Z")
}

fn lockfile_path(app: &AppHandle) -> Result<PathBuf, String> {
    let config_dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Failed to resolve app config directory: {e}"))?;
    Ok(config_dir.join(LOCKFILE_NAME))
}

fn write_atomic_lockfile(target: &Path, lockfile: &SkillsLockfile) -> Result<(), String> {
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| {
            format!(
                "Failed to create config directory '{}': {e}",
                parent.display()
            )
        })?;
    }

    let payload = serde_json::to_string_pretty(lockfile)
        .map_err(|e| format!("Failed to serialize skills-lock.json: {e}"))?;

    let tmp_path = target.with_extension("json.tmp");
    {
        let mut file = fs::File::create(&tmp_path).map_err(|e| {
            format!(
                "Failed to create temporary lockfile '{}': {e}",
                tmp_path.display()
            )
        })?;
        file.write_all(payload.as_bytes()).map_err(|e| {
            format!(
                "Failed to write temporary lockfile '{}': {e}",
                tmp_path.display()
            )
        })?;
        file.sync_all().map_err(|e| {
            format!(
                "Failed to sync temporary lockfile '{}': {e}",
                tmp_path.display()
            )
        })?;
    }

    fs::rename(&tmp_path, target).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        format!(
            "Failed to atomically replace lockfile '{}': {e}",
            target.display()
        )
    })?;

    Ok(())
}

pub fn load_lockfile_sync(app: &AppHandle) -> Result<SkillsLockfile, String> {
    let path = lockfile_path(app)?;
    if !path.is_file() {
        return Ok(SkillsLockfile {
            version: LOCKFILE_SCHEMA_VERSION,
            updated_at: utc_now_iso8601(),
            entries: Vec::new(),
        });
    }

    let raw = fs::read_to_string(&path)
        .map_err(|e| format!("Failed to read '{}': {e}", path.display()))?;
    let lockfile: SkillsLockfile = serde_json::from_str(&raw)
        .map_err(|e| format!("Failed to parse '{}': {e}", path.display()))?;
    Ok(lockfile)
}

pub fn save_lockfile_sync(app: &AppHandle, lockfile: &SkillsLockfile) -> Result<(), String> {
    let path = lockfile_path(app)?;
    write_atomic_lockfile(&path, lockfile)
}

pub fn upsert_lockfile_entry(
    app: &AppHandle,
    mut entry: LockfileEntry,
) -> Result<SkillsLockfile, String> {
    let mut lockfile = load_lockfile_sync(app)?;
    let now = utc_now_iso8601();

    if let Some(existing) = lockfile
        .entries
        .iter_mut()
        .find(|e| e.skill_id == entry.skill_id)
    {
        entry.installed_at = existing.installed_at.clone();
        entry.updated_at = now.clone();
        *existing = entry;
    } else {
        entry.installed_at = now.clone();
        entry.updated_at = now.clone();
        lockfile.entries.push(entry);
    }

    lockfile.version = LOCKFILE_SCHEMA_VERSION;
    lockfile.updated_at = now;
    save_lockfile_sync(app, &lockfile)?;
    Ok(lockfile)
}

#[tauri::command]
pub async fn get_lockfile(app: AppHandle) -> Result<SkillsLockfile, String> {
    load_lockfile_sync(&app)
}

#[tauri::command]
pub async fn remove_lockfile_entry(
    app: AppHandle,
    skill_id: String,
) -> Result<SkillsLockfile, String> {
    let trimmed = skill_id.trim();
    if trimmed.is_empty() {
        return Err("skill_id cannot be empty".to_string());
    }

    let mut lockfile = load_lockfile_sync(&app)?;
    lockfile.entries.retain(|e| e.skill_id != trimmed);
    lockfile.updated_at = utc_now_iso8601();
    save_lockfile_sync(&app, &lockfile)?;
    Ok(lockfile)
}
