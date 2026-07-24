pub mod document;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            document::archive::open_document,
            document::archive::save_document
        ])
        .run(tauri::generate_context!())
        .expect("error while running xxMind");
}
