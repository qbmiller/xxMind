pub mod document;
pub mod recovery;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            document::archive::open_document,
            document::archive::save_document,
            recovery::fingerprint_document,
            recovery::list_recoveries,
            recovery::remove_recovery,
            recovery::write_recovery
        ])
        .run(tauri::generate_context!())
        .expect("error while running xxMind");
}
