pub mod installer;
pub mod lockfile;
pub mod paths;
pub mod scanner;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            paths::get_os_info,
            paths::get_agent_paths,
            paths::save_agent_paths,
            paths::detect_agent_paths,
            scanner::list_installed_skills,
            scanner::inspect_skill,
            lockfile::get_lockfile,
            lockfile::remove_lockfile_entry,
            installer::install_from_git,
            installer::install_from_local,
            installer::toggle_skill,
            installer::update_skill,
            installer::uninstall_skill,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Skillinabox");
}
