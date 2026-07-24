pub mod document;
pub mod export;
pub mod recovery;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            document::archive::open_document,
            document::archive::save_document,
            export::html::write_html_export,
            export::html::write_export_file,
            recovery::fingerprint_document,
            recovery::list_recoveries,
            recovery::remove_recovery,
            recovery::write_recovery
        ])
        .run(tauri::generate_context!())
        .expect("error while running xxMind");
}
