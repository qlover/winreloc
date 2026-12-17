fn main() {
    let attributes = tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&["drives", "list_dir", "measure_row", "pick_folder", "start_move", "job_status"]),
    );
    if let Err(error) = tauri_build::try_build(attributes) {
        panic!("winreloc 窗口构建失败：{error}");
    }
}
