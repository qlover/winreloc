#![windows_subsystem = "windows"]

use std::sync::{Arc, Mutex};

use tauri::State;
use winreloc_app::measure_row as measure_one_folder;
use winreloc_app::{list_drives, list_page, move_selected, DrivesPage, JobSnapshot, ListPage, Row};

struct Session {
    running: bool,
    jobs: Vec<JobSnapshot>,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct JobsBody {
    running: bool,
    jobs: Vec<JobSnapshot>,
}

#[tauri::command]
fn drives() -> Result<DrivesPage, String> {
    list_drives()
}

#[tauri::command]
async fn list_dir(path: Option<String>) -> Result<ListPage, String> {
    tauri::async_runtime::spawn_blocking(move || list_page(path))
        .await
        .map_err(|error| format!("意外错误：{error}"))?
}

#[tauri::command]
async fn measure_row(path: String) -> Result<Row, String> {
    tauri::async_runtime::spawn_blocking(move || measure_one_folder(&path))
        .await
        .map_err(|error| format!("意外错误：{error}"))?
}

#[tauri::command]
fn job_status(session: State<'_, Arc<Mutex<Session>>>) -> JobsBody {
    let guard = session.lock().unwrap();
    JobsBody { running: guard.running, jobs: guard.jobs.clone() }
}

#[tauri::command]
fn pick_folder(title: String) -> Result<Option<String>, String> {
    winreloc_app::browse_folder(&title).map_err(|error| error.to_string())
}

#[tauri::command]
fn start_move(session: State<'_, Arc<Mutex<Session>>>, paths: Vec<String>, destination: String) -> Result<(), String> {
    if paths.is_empty() || destination.trim().is_empty() {
        return Err("先勾选目录，并选择目标位置".to_string());
    }
    {
        let mut guard = session.lock().unwrap();
        if guard.running {
            return Err("已有迁移在进行".to_string());
        }
        guard.running = true;
        guard.jobs.clear();
    }
    let shared = session.inner().clone();
    std::thread::spawn(move || {
        let publisher = shared.clone();
        let publish = Arc::new(move |jobs: Vec<JobSnapshot>| {
            publisher.lock().unwrap().jobs = jobs;
        });
        let outcome = move_selected(&paths, &destination, publish);
        let mut guard = shared.lock().unwrap();
        if let Err(message) = outcome {
            if guard.jobs.is_empty() {
                guard.jobs.push(JobSnapshot {
                    name: "迁移".into(),
                    status: "fail".into(),
                    copied: 0,
                    total: 0,
                    message,
                });
            }
        }
        guard.running = false;
    });
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .manage(Arc::new(Mutex::new(Session { running: false, jobs: Vec::new() })))
        .invoke_handler(tauri::generate_handler![drives, list_dir, measure_row, pick_folder, start_move, job_status])
        .run(tauri::generate_context!())
        .expect("winreloc 窗口启动失败");
}
