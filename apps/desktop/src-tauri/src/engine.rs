use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;

use crate::text::{fill, format_bytes, has_enough};
use crate::winfs;

const MAX_FOLDER_BYTES: u64 = 10 * 1024 * 1024 * 1024;
const STAGING_SUFFIX: &str = ".winreloc-tmp";
const STATE_SUFFIX: &str = ".winreloc-state.json";
const COPY_JOBS: usize = 2;

const SENSITIVE: &[&str] = &[
    ".ssh", ".gnupg", ".aws", ".azure", ".kube", ".docker", ".git-credentials", ".netrc", ".npmrc",
];
const KNOWN: &[&str] = &["Documents", "Downloads"];
const CONTAINERS: &[&str] = &["AppData", r"AppData\Local", r"AppData\Roaming", r"AppData\LocalLow"];
const SYSTEMS: &[&str] = &[
    r"AppData\Local\Microsoft",
    r"AppData\Local\Packages",
    r"AppData\Roaming\Microsoft",
];

#[derive(Clone, Copy, PartialEq, Eq)]
enum Strategy {
    Rename,
    Copy,
}

impl Strategy {
    fn as_str(self) -> &'static str {
        match self {
            Self::Rename => "rename",
            Self::Copy => "copy",
        }
    }

    fn parse(value: &str) -> Option<Self> {
        match value {
            "rename" => Some(Self::Rename),
            "copy" => Some(Self::Copy),
            _ => None,
        }
    }
}

#[derive(Clone)]
struct MoveState {
    phase: String,
    strategy: Strategy,
    source: String,
    target: String,
    bytes: u64,
}

#[derive(Clone)]
struct Assessment {
    source: String,
    target: String,
    bytes: u64,
    strategy: Strategy,
    free_bytes: u64,
    counts: bool,
    reclaimable: u64,
    skip: bool,
}

#[derive(Clone)]
struct Item {
    name: String,
    absolute: String,
    size_bytes: u64,
    measured: bool,
    size_capped: bool,
    sensitive: bool,
    link: bool,
    skip: Option<String>,
}

struct Measure {
    file_count: u64,
    file_bytes: u64,
    link_count: u64,
    exceeded: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JobSnapshot {
    pub name: String,
    pub status: String,
    pub copied: u64,
    pub total: u64,
    pub message: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveInfo {
    pub letter: String,
    pub free_bytes: u64,
    pub free_text: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DrivesPage {
    pub profile_path: String,
    pub drives: Vec<DriveInfo>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Row {
    pub name: String,
    pub path: String,
    pub relative: String,
    pub size_text: String,
    pub size_bytes: u64,
    pub label: String,
    pub can_check: bool,
    pub can_open: bool,
    pub checked: bool,
    pub measured: bool,
    pub pending: bool,
    pub recommend: bool,
    pub sensitive: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ListPage {
    pub crumb: String,
    pub parent: Option<String>,
    pub at_root: bool,
    pub rows: Vec<Row>,
    pub warnings: Vec<String>,
}

struct Board {
    jobs: Mutex<Vec<JobSnapshot>>,
    last: Mutex<Instant>,
    publish: Arc<dyn Fn(Vec<JobSnapshot>) + Send + Sync>,
}

impl Board {
    fn new(publish: Arc<dyn Fn(Vec<JobSnapshot>) + Send + Sync>) -> Self {
        Self {
            jobs: Mutex::new(Vec::new()),
            last: Mutex::new(Instant::now() - Duration::from_secs(1)),
            publish,
        }
    }

    fn push(&self, job: JobSnapshot) -> usize {
        let mut jobs = self.jobs.lock().unwrap();
        jobs.push(job);
        let index = jobs.len() - 1;
        let snap = jobs.clone();
        drop(jobs);
        (self.publish)(snap);
        index
    }

    fn touch(&self, index: usize, copied: u64, message: Option<&str>, force: bool) {
        let mut jobs = self.jobs.lock().unwrap();
        if let Some(job) = jobs.get_mut(index) {
            job.copied = copied;
            if let Some(message) = message {
                job.message = message.to_string();
            }
        }
        let mut last = self.last.lock().unwrap();
        if !force && last.elapsed() < Duration::from_millis(200) {
            return;
        }
        *last = Instant::now();
        let snap = jobs.clone();
        drop(jobs);
        drop(last);
        (self.publish)(snap);
    }

    fn finish(&self, index: usize, status: &str, message: &str, copied: u64, total: u64) {
        let mut jobs = self.jobs.lock().unwrap();
        if let Some(job) = jobs.get_mut(index) {
            job.status = status.to_string();
            job.message = message.to_string();
            job.copied = copied;
            job.total = total;
        }
        let snap = jobs.clone();
        drop(jobs);
        (self.publish)(snap);
    }
}

pub fn normalize_path(input: &str) -> String {
    let mut value = input.trim().replace('/', "\\");
    if let Some(rest) = value.strip_prefix(r"\\?\UNC\") {
        value = format!(r"\\{rest}");
    } else if let Some(rest) = value.strip_prefix(r"\\?\") {
        value = rest.to_string();
    } else if let Some(rest) = value.strip_prefix(r"\\??\") {
        value = rest.to_string();
    }
    if value.len() >= 2 && value.as_bytes()[1] == b':' {
        let drive = value.chars().next().unwrap().to_ascii_uppercase();
        value = format!("{drive}{}", &value[1..]);
    }
    if value.len() == 2 && value.as_bytes()[1] == b':' {
        return format!("{}:\\", &value[..1]);
    }
    let unc = value.starts_with(r"\\");
    let raw: Vec<&str> = if unc {
        value.trim_start_matches('\\').split('\\').collect()
    } else {
        value.split('\\').collect()
    };
    let mut stack: Vec<&str> = Vec::new();
    for part in raw {
        if part.is_empty() || part == "." {
            continue;
        }
        if part == ".." {
            let floor = if unc { 0 } else { 1 };
            if stack.len() > floor {
                stack.pop();
            }
            continue;
        }
        stack.push(part);
    }
    if unc {
        return format!(r"\\{}", stack.join("\\"));
    }
    if stack.is_empty() {
        return value;
    }
    let mut out = stack.join("\\");
    if out.len() == 2 && out.as_bytes()[1] == b':' {
        out.push('\\');
    }
    out
}

pub fn same_path(left: &str, right: &str) -> bool {
    normalize_path(left).eq_ignore_ascii_case(&normalize_path(right))
}

fn is_inside(parent: &str, child: &str) -> bool {
    let parent = normalize_path(parent);
    let child = normalize_path(child);
    if same_path(&parent, &child) {
        return true;
    }
    let prefix = if parent.ends_with('\\') {
        parent.to_lowercase()
    } else {
        format!("{}\\", parent.to_lowercase())
    };
    child.to_lowercase().starts_with(&prefix)
}

fn join(parent: &str, name: &str) -> String {
    let parent = normalize_path(parent);
    if parent.ends_with('\\') {
        normalize_path(&format!("{parent}{name}"))
    } else {
        normalize_path(&format!("{parent}\\{name}"))
    }
}

fn parent_of(path: &str) -> String {
    let norm = normalize_path(path);
    if norm.len() <= 3 && norm.ends_with(":\\") {
        return norm;
    }
    match norm.rfind('\\') {
        Some(index) => {
            let parent = &norm[..index];
            if parent.len() == 2 && parent.as_bytes()[1] == b':' {
                format!("{parent}\\")
            } else if parent.is_empty() {
                norm
            } else {
                parent.to_string()
            }
        }
        None => norm,
    }
}

fn basename(path: &str) -> String {
    let norm = normalize_path(path);
    norm.rsplit('\\').next().unwrap_or(&norm).to_string()
}

fn relative_to(base: &str, full: &str) -> String {
    let base = normalize_path(base);
    let full = normalize_path(full);
    if same_path(&base, &full) {
        return String::new();
    }
    let root = base.len() == 3 && base.as_bytes()[1] == b':' && base.as_bytes()[2] == b'\\';
    let head_len = if root { 3 } else { base.len() };
    if full.len() > head_len
        && full[..head_len].eq_ignore_ascii_case(&base[..head_len])
        && (root || full.as_bytes().get(base.len()) == Some(&b'\\'))
    {
        let skip = if root { 3 } else { base.len() + 1 };
        return full[skip..].to_string();
    }
    String::new()
}

fn profile_path() -> Result<String, String> {
    let raw = std::env::var("USERPROFILE").unwrap_or_default();
    let path = normalize_path(&raw);
    if path.len() < 3 {
        return Err(fill("用户目录不存在或不是普通目录：{path}", &[("path", &raw)]));
    }
    match winfs::lstat(&path) {
        Ok(stat) if stat.directory && !stat.symbolic_link => Ok(path),
        _ => Err(fill("用户目录不存在或不是普通目录：{path}", &[("path", &path)])),
    }
}

fn kind_container(relative: &str) -> bool {
    CONTAINERS.iter().any(|item| item.eq_ignore_ascii_case(relative))
}

fn kind_system(relative: &str) -> bool {
    let key = relative.to_lowercase();
    SYSTEMS.iter().any(|item| {
        let item = item.to_lowercase();
        key == item || key.starts_with(&format!("{item}\\"))
    })
}

fn is_temp(relative: &str) -> bool {
    relative.eq_ignore_ascii_case(r"AppData\Local\Temp")
}

fn is_sensitive_name(name: &str) -> bool {
    let leaf = basename(name);
    SENSITIVE.iter().any(|item| item.eq_ignore_ascii_case(&leaf))
}

fn should_consider(name: &str) -> bool {
    if name.starts_with('.') {
        return name != "." && name != "..";
    }
    KNOWN.iter().any(|item| item.eq_ignore_ascii_case(name))
}

fn io_text(error: &std::io::Error) -> String {
    if winfs::is_busy(error) {
        return "文件被占用或没有权限，请关闭相关程序后单独重试".to_string();
    }
    if winfs::is_disk_full(error) {
        return "目标盘空间不足".to_string();
    }
    error.to_string()
}

fn user_root(profile: &str, letter: &str) -> String {
    join(&format!("{}:\\", letter.to_ascii_uppercase()), &join("Users", &basename(profile)))
}

fn state_path(target: &str) -> String {
    format!("{}{STATE_SUFFIX}", normalize_path(target))
}

fn staging_path(target: &str) -> String {
    format!("{}{STAGING_SUFFIX}", normalize_path(target))
}

fn exists(path: &str) -> Result<bool, String> {
    match winfs::lstat(path) {
        Ok(_) => Ok(true),
        Err(error) if winfs::not_found(&error) => Ok(false),
        Err(error) => Err(io_text(&error)),
    }
}

fn unlink_retry(path: &str) -> Result<(), String> {
    match winfs::unlink(path) {
        Ok(()) => Ok(()),
        Err(error) if winfs::is_busy(&error) => {
            winfs::make_writable(path).map_err(|error| io_text(&error))?;
            winfs::unlink(path).map_err(|error| io_text(&error))
        }
        Err(error) => Err(io_text(&error)),
    }
}

fn remove_tree(path: &str) -> Result<(), String> {
    let stat = match winfs::lstat(path) {
        Ok(stat) => stat,
        Err(error) if winfs::not_found(&error) => return Ok(()),
        Err(error) => return Err(io_text(&error)),
    };
    if stat.symbolic_link {
        return winfs::remove_link(path).or_else(|error| {
            if winfs::is_busy(&error) {
                winfs::make_writable(path).map_err(|error| io_text(&error))?;
                winfs::remove_link(path).map_err(|error| io_text(&error))
            } else {
                Err(io_text(&error))
            }
        });
    }
    if stat.directory {
        for name in winfs::read_dir(path).map_err(|error| io_text(&error))? {
            remove_tree(&join(path, &name))?;
        }
        return match winfs::rmdir(path) {
            Ok(()) => Ok(()),
            Err(error) if winfs::not_found(&error) => Ok(()),
            Err(error) => Err(io_text(&error)),
        };
    }
    unlink_retry(path)
}

fn measure_entry(path: &str, measure: &mut Measure, is_root: bool, limit: Option<u64>, on_bytes: &mut dyn FnMut(u64)) -> Result<(), String> {
    if measure.exceeded {
        return Ok(());
    }
    let stat = winfs::lstat(path).map_err(|error| io_text(&error))?;
    if stat.symbolic_link {
        if !is_root {
            measure.link_count += 1;
        }
        return Ok(());
    }
    if stat.directory {
        for name in winfs::read_dir(path).map_err(|error| io_text(&error))? {
            if measure.exceeded {
                return Ok(());
            }
            measure_entry(&join(path, &name), measure, false, limit, on_bytes)?;
        }
        return Ok(());
    }
    measure.file_count += 1;
    measure.file_bytes += stat.size_bytes;
    on_bytes(measure.file_bytes);
    if limit.is_some_and(|limit| measure.file_bytes > limit) {
        measure.exceeded = true;
    }
    Ok(())
}

fn measure(path: &str, limit: Option<u64>, on_bytes: &mut dyn FnMut(u64)) -> Result<Measure, String> {
    let mut measure = Measure { file_count: 0, file_bytes: 0, link_count: 0, exceeded: false };
    measure_entry(path, &mut measure, true, limit, on_bytes)?;
    Ok(measure)
}

fn has_child_dir(path: &str) -> bool {
    let names = match winfs::read_dir(path) {
        Ok(names) => names,
        Err(_) => return true,
    };
    for name in names {
        match winfs::lstat(&join(path, &name)) {
            Ok(stat) if stat.directory || stat.symbolic_link => return true,
            _ => {}
        }
    }
    false
}

fn copy_link(source: &str, target: &str) -> Result<(), String> {
    let raw = winfs::read_link(source).map_err(|error| io_text(&error))?;
    let absolute = if raw.len() >= 2 && (raw.as_bytes()[1] == b':' || raw.starts_with(r"\\")) {
        normalize_path(&raw)
    } else {
        join(&parent_of(source), &raw)
    };
    let file_link = match winfs::lstat(&absolute) {
        Ok(stat) => !stat.directory && !stat.symbolic_link,
        Err(error) if winfs::not_found(&error) => false,
        Err(error) => return Err(io_text(&error)),
    };
    if file_link {
        winfs::create_file_link(&absolute, target).map_err(|error| io_text(&error))
    } else {
        winfs::create_junction(target, &absolute).map_err(|error| io_text(&error))
    }
}

fn copy_entry(source: &str, target: &str, source_root: &str, copied: &mut u64, on_progress: &mut dyn FnMut(u64, &str)) -> Result<(), String> {
    let stat = winfs::lstat(source).map_err(|error| io_text(&error))?;
    if stat.symbolic_link {
        return copy_link(source, target);
    }
    if stat.directory {
        winfs::mkdir(target).map_err(|error| io_text(&error))?;
        for name in winfs::read_dir(source).map_err(|error| io_text(&error))? {
            copy_entry(&join(source, &name), &join(target, &name), source_root, copied, on_progress)?;
        }
        return Ok(());
    }
    let label = {
        let relative = relative_to(source_root, source);
        if relative.is_empty() { basename(source) } else { relative }
    };
    on_progress(*copied, &label);
    winfs::copy_file(source, target, &mut |chunk| {
        *copied += chunk;
        on_progress(*copied, &label);
    })
    .map_err(|error| io_text(&error))
}

fn read_state(target: &str) -> Result<Option<MoveState>, String> {
    let path = state_path(target);
    let raw = match winfs::read_bytes(&path) {
        Ok(raw) => raw,
        Err(error) if winfs::not_found(&error) => return Ok(None),
        Err(error) => return Err(io_text(&error)),
    };
    let parsed: serde_json::Value = serde_json::from_slice(&raw)
        .map_err(|_| fill("状态文件损坏：{path}", &[("path", &path)]))?;
    let phase = parsed.get("phase").and_then(|value| value.as_str()).unwrap_or("");
    let strategy = parsed.get("strategy").and_then(|value| value.as_str()).and_then(Strategy::parse);
    let source = parsed.get("sourcePath").and_then(|value| value.as_str()).unwrap_or("");
    let state_target = parsed.get("targetPath").and_then(|value| value.as_str()).unwrap_or("");
    let bytes = parsed.get("bytes").and_then(|value| value.as_u64()).or_else(|| parsed.get("bytes").and_then(|value| value.as_f64()).map(|value| value as u64));
    let phase_ok = matches!(phase, "copying" | "copied" | "source-removed");
    if !phase_ok || strategy.is_none() || source.is_empty() || bytes.is_none() || !same_path(state_target, target) {
        return Err(fill("状态文件无法识别：{path}", &[("path", &path)]));
    }
    Ok(Some(MoveState {
        phase: phase.to_string(),
        strategy: strategy.unwrap(),
        source: normalize_path(source),
        target: normalize_path(target),
        bytes: bytes.unwrap(),
    }))
}

fn write_state(state: &MoveState) -> Result<(), String> {
    let body = serde_json::json!({
        "phase": state.phase,
        "strategy": state.strategy.as_str(),
        "sourcePath": state.source,
        "targetPath": state.target,
        "bytes": state.bytes,
    });
    winfs::write_bytes(&state_path(&state.target), body.to_string().as_bytes()).map_err(|error| io_text(&error))
}

fn delete_state(target: &str) -> Result<(), String> {
    match winfs::unlink(&state_path(target)) {
        Ok(()) => Ok(()),
        Err(error) if winfs::not_found(&error) => Ok(()),
        Err(error) => Err(io_text(&error)),
    }
}

fn nearest_existing(path: &str) -> Result<String, String> {
    let mut current = normalize_path(path);
    for _ in 0..64 {
        match winfs::lstat(&current) {
            Ok(_) => return Ok(current),
            Err(error) if winfs::not_found(&error) => {
                let parent = parent_of(&current);
                if same_path(&parent, &current) {
                    return Err(io_text(&error));
                }
                current = parent;
            }
            Err(error) => return Err(io_text(&error)),
        }
    }
    Ok(current)
}

fn assess(source: &str, target: &str, cwd: &str, on_bytes: &mut dyn FnMut(u64)) -> Result<Assessment, String> {
    let source = normalize_path(source);
    let target = normalize_path(target);
    let cwd = normalize_path(cwd);
    if same_path(&source, &target) {
        return Err("源路径和目标路径相同".to_string());
    }
    if is_inside(&source, &target) && !same_path(&source, &target) {
        return Err("目标不能位于源目录里面".to_string());
    }
    if is_inside(&source, &cwd) && !same_path(&source, &cwd) {
        return Err("当前目录位于要迁移的目录里，请先切换到其他目录再执行".to_string());
    }
    let state = read_state(&target)?;
    if let Some(state) = &state {
        if !same_path(&state.source, &source) {
            return Err(fill("目标路径有另一项未完成的迁移：{path}", &[("path", &state.source)]));
        }
    }
    let source_stat = match winfs::lstat(&source) {
        Ok(stat) => Some(stat),
        Err(error) if winfs::not_found(&error) => None,
        Err(error) => return Err(io_text(&error)),
    };
    let Some(source_stat) = source_stat else {
        return assess_missing(&source, &target, state);
    };
    if source_stat.symbolic_link {
        return Ok(Assessment {
            source,
            target,
            bytes: 0,
            strategy: Strategy::Copy,
            free_bytes: 0,
            counts: false,
            reclaimable: 0,
            skip: true,
        });
    }
    if !source_stat.directory {
        return Err(fill("源路径不是目录：{path}", &[("path", &source)]));
    }
    match winfs::attributes(&source) {
        Ok(flags) if flags.cloud => {
            return Err(fill("该目录是云占位或脱机文件，读取会触发整目录下载，已拒绝：{path}", &[("path", &source)]));
        }
        Ok(_) => {}
        Err(_) => {}
    }
    let measured = measure(&source, None, on_bytes)?;
    let target_exists = exists(&target)?;
    let staging_exists = exists(&staging_path(&target))?;
    if state.is_none() && target_exists {
        return Err(fill("目标已存在，已拒绝覆盖：{path}", &[("path", &target)]));
    }
    if state.is_none() && staging_exists {
        let staging = staging_path(&target);
        return Err(fill("发现临时目录 {path}。确认里面没有需要的数据后删除它，再重新执行。", &[("path", &staging)]));
    }
    if state.as_ref().is_some_and(|state| state.phase == "copying") && target_exists {
        return Err("复制尚未完成，但最终目标已经存在，已停止。".to_string());
    }
    let volume_path = nearest_existing(&target)?;
    let target_volume = winfs::volume_id(&volume_path).map_err(|error| io_text(&error))?;
    let source_volume = winfs::volume_id(&source).map_err(|error| io_text(&error))?;
    let strategy = if target_volume == source_volume { Strategy::Rename } else { Strategy::Copy };
    let mut free_bytes = winfs::free_bytes(&volume_path).map_err(|error| io_text(&error))?;
    let mut reclaimable = 0_u64;
    if state.as_ref().is_some_and(|state| state.phase == "copying") {
        let staging = staging_path(&target);
        if exists(&staging)? {
            reclaimable = measure(&staging, None, &mut |_| {})?.file_bytes;
            free_bytes += reclaimable;
        }
    }
    let counts = strategy == Strategy::Copy && state.as_ref().is_none_or(|state| state.phase == "copying");
    Ok(Assessment {
        source,
        target,
        bytes: measured.file_bytes,
        strategy,
        free_bytes,
        counts,
        reclaimable,
        skip: false,
    })
}

fn assess_missing(source: &str, target: &str, state: Option<MoveState>) -> Result<Assessment, String> {
    let Some(state) = state else {
        return Err(fill("源目录不存在：{path}", &[("path", source)]));
    };
    if state.phase == "copying" {
        return Err("源目录已消失，无法继续复制".to_string());
    }
    if !exists(target)? {
        return Err(fill("找不到已迁移的目标目录：{path}", &[("path", target)]));
    }
    Ok(Assessment {
        source: source.to_string(),
        target: target.to_string(),
        bytes: state.bytes,
        strategy: state.strategy,
        free_bytes: 0,
        counts: false,
        reclaimable: 0,
        skip: false,
    })
}

fn link_points_at(source: &str, target: &str) -> Result<bool, String> {
    let stat = match winfs::lstat(source) {
        Ok(stat) => stat,
        Err(error) if winfs::not_found(&error) => return Ok(false),
        Err(error) => return Err(io_text(&error)),
    };
    if !stat.symbolic_link {
        return Ok(false);
    }
    let linked = winfs::read_link(source).map_err(|error| io_text(&error))?;
    Ok(same_path(&linked, target))
}

fn finish_junction(source: &str, target: &str, _bytes: u64, strategy: Strategy) -> Result<(), String> {
    if link_points_at(source, target)? {
        delete_state(target)?;
        return Ok(());
    }
    if exists(source)? {
        return Err(fill(
            "源路径仍存在，无法创建 junction：{source}。数据在 {target}",
            &[("source", source), ("target", target)],
        ));
    }
    if let Err(error) = winfs::create_junction(source, target) {
        return restore_after_junction_failure(source, target, strategy, &io_text(&error));
    }
    delete_state(target)?;
    Ok(())
}

fn restore_after_junction_failure(source: &str, target: &str, strategy: Strategy, cause: &str) -> Result<(), String> {
    let mut started = false;
    let restore = (|| -> Result<(), String> {
        if exists(source)? {
            return Err(fill("junction 创建失败，源路径仍被占用。数据在 {target}", &[("target", target)]));
        }
        started = true;
        if strategy == Strategy::Rename {
            winfs::rename(target, source).map_err(|error| io_text(&error))?;
        } else {
            let mut copied = 0_u64;
            copy_entry(target, source, target, &mut copied, &mut |_, _| {})?;
            remove_tree(target)?;
        }
        Ok(())
    })();
    if let Err(error) = restore {
        let partial = started && strategy == Strategy::Copy && exists(source).unwrap_or(false) && exists(target).unwrap_or(false);
        if partial {
            let _ = remove_tree(source);
        }
        if error.contains("junction 创建失败，源路径仍被占用") {
            return Err(error);
        }
        return Err(fill(
            "junction 创建失败，且自动搬回失败。数据在 {target}。{detail}",
            &[("target", target), ("detail", &error)],
        ));
    }
    delete_state(target)?;
    Err(fill("junction 创建失败，数据已搬回源路径。{detail}", &[("detail", cause)]))
}

fn assert_copied(source: &str, staging: &str, on_bytes: &mut dyn FnMut(u64, &str)) -> Result<(), String> {
    let source_measure = measure(source, None, &mut |bytes| on_bytes(bytes, "正在核对源目录"))?;
    let copied = measure(staging, None, &mut |bytes| on_bytes(bytes, "正在核对已复制的文件"))?;
    if source_measure.file_count == copied.file_count
        && source_measure.file_bytes == copied.file_bytes
        && source_measure.link_count == copied.link_count
    {
        return Ok(());
    }
    Err("复制结果与源目录不一致，已保留源目录。请关闭正在使用这些文件的程序后重试。".to_string())
}

fn finish_copied(source: &str, target: &str, bytes: u64, on_bytes: &mut dyn FnMut(u64, &str)) -> Result<(), String> {
    let staging = staging_path(target);
    let staging_exists = exists(&staging)?;
    let target_exists = exists(target)?;
    if staging_exists && target_exists {
        return Err("临时目录和目标目录同时存在，已停止以免覆盖。".to_string());
    }
    if staging_exists {
        winfs::rename(&staging, target).map_err(|error| io_text(&error))?;
    } else if !target_exists {
        return Err("找不到已复制的目标目录。".to_string());
    }
    if exists(source)? {
        on_bytes(bytes, "正在删除源目录...");
        remove_tree(source)?;
    }
    write_state(&MoveState {
        phase: "source-removed".to_string(),
        strategy: Strategy::Copy,
        source: source.to_string(),
        target: target.to_string(),
        bytes,
    })?;
    finish_junction(source, target, bytes, Strategy::Copy)
}

fn move_copy(source: &str, target: &str, bytes: u64, on_bytes: &mut dyn FnMut(u64, &str)) -> Result<(), String> {
    let staging = staging_path(target);
    winfs::mkdir(&parent_of(target)).map_err(|error| io_text(&error))?;
    write_state(&MoveState {
        phase: "copying".to_string(),
        strategy: Strategy::Copy,
        source: source.to_string(),
        target: target.to_string(),
        bytes,
    })?;
    remove_tree(&staging)?;
    let copied = (|| {
        let mut copied = 0_u64;
        copy_entry(source, &staging, source, &mut copied, on_bytes)?;
        if copied == 0 {
            on_bytes(0, "");
        }
        assert_copied(source, &staging, on_bytes)?;
        Ok(())
    })();
    if let Err(error) = copied {
        let _ = remove_tree(&staging);
        let _ = delete_state(target);
        return Err(error);
    }
    write_state(&MoveState {
        phase: "copied".to_string(),
        strategy: Strategy::Copy,
        source: source.to_string(),
        target: target.to_string(),
        bytes,
    })?;
    finish_copied(source, target, bytes, on_bytes)
}

fn move_rename(source: &str, target: &str, bytes: u64, on_bytes: &mut dyn FnMut(u64, &str)) -> Result<(), String> {
    winfs::mkdir(&parent_of(target)).map_err(|error| io_text(&error))?;
    write_state(&MoveState {
        phase: "copied".to_string(),
        strategy: Strategy::Rename,
        source: source.to_string(),
        target: target.to_string(),
        bytes,
    })?;
    on_bytes(bytes, "正在同盘移动...");
    match winfs::rename(source, target) {
        Ok(()) => {}
        Err(error) if winfs::is_cross_device(&error) => {
            delete_state(target)?;
            return move_copy(source, target, bytes, on_bytes);
        }
        Err(error) => {
            let _ = delete_state(target);
            return Err(io_text(&error));
        }
    }
    write_state(&MoveState {
        phase: "source-removed".to_string(),
        strategy: Strategy::Rename,
        source: source.to_string(),
        target: target.to_string(),
        bytes,
    })?;
    finish_junction(source, target, bytes, Strategy::Rename)
}

fn resume(source: &str, target: &str, state: &MoveState, on_bytes: &mut dyn FnMut(u64, &str)) -> Result<(), String> {
    if state.phase == "source-removed" {
        return finish_junction(source, target, state.bytes, state.strategy);
    }
    if state.strategy == Strategy::Copy {
        if state.phase == "copied" {
            return finish_copied(source, target, state.bytes, on_bytes);
        }
        return move_copy(source, target, state.bytes, on_bytes);
    }
    let source_exists = exists(source)?;
    let target_exists = exists(target)?;
    if source_exists && target_exists {
        return Err("源目录和目标目录同时存在，已停止。".to_string());
    }
    if !source_exists && !target_exists {
        return Err("源目录和目标目录都不存在。".to_string());
    }
    if source_exists {
        winfs::mkdir(&parent_of(target)).map_err(|error| io_text(&error))?;
        on_bytes(state.bytes, "正在同盘移动...");
        winfs::rename(source, target).map_err(|error| io_text(&error))?;
    }
    write_state(&MoveState {
        phase: "source-removed".to_string(),
        strategy: Strategy::Rename,
        source: source.to_string(),
        target: target.to_string(),
        bytes: state.bytes,
    })?;
    finish_junction(source, target, state.bytes, Strategy::Rename)
}

fn execute(assessment: &Assessment, space_reserved: bool, on_bytes: &mut dyn FnMut(u64, &str)) -> Result<bool, String> {
    if assessment.skip {
        if link_points_at(&assessment.source, &assessment.target)? {
            delete_state(&assessment.target)?;
        }
        return Ok(false);
    }
    if !space_reserved && assessment.counts && !has_enough(assessment.free_bytes, assessment.bytes) {
        return Err(fill(
            "目标盘可用 {free}，需要大于源大小的 1.1 倍（{need}）",
            &[("free", &format_bytes(assessment.free_bytes)), ("need", &format_bytes(assessment.bytes))],
        ));
    }
    if let Some(state) = read_state(&assessment.target)? {
        resume(&assessment.source, &assessment.target, &state, on_bytes)?;
        return Ok(true);
    }
    match assessment.strategy {
        Strategy::Rename => move_rename(&assessment.source, &assessment.target, assessment.bytes, on_bytes)?,
        Strategy::Copy => move_copy(&assessment.source, &assessment.target, assessment.bytes, on_bytes)?,
    }
    Ok(true)
}

fn rolled_back(target: &str) -> bool {
    let staging = staging_path(target);
    match (exists(target), exists(&staging)) {
        (Ok(false), Ok(false)) => true,
        _ => false,
    }
}

fn size_text(item: &Item) -> String {
    if !item.measured {
        return "未统计".to_string();
    }
    if item.size_capped {
        return format!("≥ {}", format_bytes(MAX_FOLDER_BYTES));
    }
    format_bytes(item.size_bytes)
}

fn to_row(item: &Item, profile: &str, will_measure: bool) -> Row {
    let relative = if item.name.contains('\\') || kind_container(&item.name) || kind_system(&item.name) || is_temp(&item.name) {
        item.name.clone()
    } else {
        relative_to(profile, &item.absolute)
    };
    let relative = if relative.is_empty() { basename(&item.absolute) } else { relative };
    let blocked = item.link || item.skip.is_some();
    let container = kind_container(&relative);
    if will_measure && !blocked && !container && !item.measured {
        return Row {
            name: basename(&relative),
            path: item.absolute.clone(),
            relative,
            size_text: "统计中".to_string(),
            size_bytes: 0,
            label: "统计中".to_string(),
            can_check: false,
            can_open: true,
            checked: false,
            measured: false,
            pending: true,
            recommend: false,
            sensitive: item.sensitive,
        };
    }
    let leaf = !blocked && !container && (!item.measured || item.size_capped) && !has_child_dir(&item.absolute);
    let descend = !blocked && !leaf && (container || item.size_capped || !item.measured);
    let label = if item.link {
        "已是链接（跳过）".to_string()
    } else if let Some(reason) = &item.skip {
        reason.clone()
    } else if item.sensitive {
        "⚠️ 敏感（默认排除）".to_string()
    } else if is_temp(&relative) {
        "临时目录".to_string()
    } else if descend {
        "再进一层".to_string()
    } else {
        "推荐迁移".to_string()
    };
    let can_check = !blocked && !descend;
    let recommend = can_check && item.measured && !item.size_capped && !item.sensitive && !is_temp(&relative) && item.skip.is_none() && !item.link;
    Row {
        name: basename(&relative),
        path: item.absolute.clone(),
        relative,
        size_text: size_text(item),
        size_bytes: item.size_bytes,
        label,
        can_check,
        can_open: descend,
        checked: false,
        measured: item.measured,
        pending: false,
        recommend,
        sensitive: item.sensitive,
    }
}

fn annotate(item: Item, profile: &str) -> Item {
    if item.link || item.skip.is_some() {
        return item;
    }
    let relative = relative_to(profile, &item.absolute);
    if kind_system(&relative) {
        return Item { skip: Some("系统目录".to_string()), ..item };
    }
    item
}

fn collect(preliminary: Vec<(String, String, bool)>, warnings: &mut Vec<String>, measure_sizes: bool, limit: Option<u64>) -> Result<Vec<Item>, String> {
    let mut cloud_failed = false;
    let mut items = Vec::new();
    for (name, absolute, link) in preliminary {
        let sensitive = is_sensitive_name(&name);
        if link {
            items.push(Item {
                name,
                absolute,
                size_bytes: 0,
                measured: false,
                size_capped: false,
                sensitive,
                link: true,
                skip: None,
            });
            continue;
        }
        let flags = match winfs::attributes(&absolute) {
            Ok(flags) => flags,
            Err(_) => {
                cloud_failed = true;
                winfs::CloudFlags { cloud: false, reparse: false }
            }
        };
        if flags.cloud {
            items.push(Item {
                name,
                absolute,
                size_bytes: 0,
                measured: false,
                size_capped: false,
                sensitive,
                link: false,
                skip: Some("云占位（默认排除）".to_string()),
            });
            continue;
        }
        if flags.reparse {
            items.push(Item {
                name,
                absolute,
                size_bytes: 0,
                measured: false,
                size_capped: false,
                sensitive,
                link: false,
                skip: Some("未知重解析点（默认排除）".to_string()),
            });
            continue;
        }
        if !measure_sizes {
            items.push(Item {
                name,
                absolute,
                size_bytes: 0,
                measured: false,
                size_capped: false,
                sensitive,
                link: false,
                skip: None,
            });
            continue;
        }
        match measure(&absolute, limit, &mut |_| {}) {
            Ok(measured) => items.push(Item {
                name,
                absolute,
                size_bytes: measured.file_bytes,
                measured: true,
                size_capped: measured.exceeded,
                sensitive,
                link: false,
                skip: None,
            }),
            Err(error) => items.push(Item {
                name,
                absolute,
                size_bytes: 0,
                measured: false,
                size_capped: false,
                sensitive,
                link: false,
                skip: Some(fill("无法计算大小（{reason}）", &[("reason", &error)])),
            }),
        }
    }
    if cloud_failed {
        warnings.push("未能检查云占位属性，将按普通目录处理。".to_string());
    }
    items.sort_by(|left, right| left.name.to_lowercase().cmp(&right.name.to_lowercase()));
    Ok(items)
}

fn list_children(parent: &str, profile: &str, measure_sizes: bool, limit: Option<u64>, warnings: &mut Vec<String>) -> Result<Vec<Item>, String> {
    let names = winfs::read_dir(parent).map_err(|error| io_text(&error))?;
    let mut preliminary = Vec::new();
    for name in names {
        if name == "." || name == ".." {
            continue;
        }
        let absolute = join(parent, &name);
        match winfs::lstat(&absolute) {
            Ok(stat) if stat.directory || stat.symbolic_link => {
                let relative = relative_to(profile, &absolute);
                preliminary.push((if relative.is_empty() { name } else { relative }, absolute, stat.symbolic_link));
            }
            Ok(_) => {}
            Err(error) => warnings.push(fill(
                "{name}：无法读取（{reason}）",
                &[("name", &name), ("reason", &io_text(&error))],
            )),
        }
    }
    let items = collect(preliminary, warnings, measure_sizes, limit)?;
    Ok(items.into_iter().map(|item| annotate(item, profile)).collect())
}

fn scan_profile(profile: &str, warnings: &mut Vec<String>) -> Result<Vec<Item>, String> {
    let names = winfs::read_dir(profile).map_err(|error| io_text(&error))?;
    let mut preliminary = Vec::new();
    for name in names {
        if !should_consider(&name) {
            continue;
        }
        let absolute = join(profile, &name);
        match winfs::lstat(&absolute) {
            Ok(stat) if stat.directory || stat.symbolic_link => preliminary.push((name, absolute, stat.symbolic_link)),
            Ok(_) => {}
            Err(error) => warnings.push(fill(
                "{name}：无法读取（{reason}）",
                &[("name", &name), ("reason", &io_text(&error))],
            )),
        }
    }
    let mut items = collect(preliminary, warnings, false, None)?;
    let app_data = join(profile, "AppData");
    if !items.iter().any(|item| same_path(&item.absolute, &app_data)) {
        if let Ok(stat) = winfs::lstat(&app_data) {
            if stat.directory || stat.symbolic_link {
                items.insert(
                    0,
                    Item {
                        name: "AppData".to_string(),
                        absolute: app_data,
                        size_bytes: 0,
                        measured: false,
                        size_capped: false,
                        sensitive: false,
                        link: stat.symbolic_link,
                        skip: None,
                    },
                );
            }
        }
    }
    Ok(items.into_iter().map(|item| annotate(item, profile)).collect())
}

pub fn list_drives() -> Result<DrivesPage, String> {
    let profile_path = profile_path()?;
    let found = winfs::list_fixed_drives().map_err(|error| io_text(&error))?;
    let drives = found
        .into_iter()
        .map(|drive| DriveInfo {
            free_text: format_bytes(drive.free_bytes),
            letter: drive.letter,
            free_bytes: drive.free_bytes,
        })
        .collect();
    Ok(DrivesPage { profile_path, drives })
}

pub fn list_page(path: Option<String>) -> Result<ListPage, String> {
    let profile = profile_path()?;
    let mut warnings = Vec::new();
    let target = path.as_deref().map(str::trim).filter(|value| !value.is_empty());
    let (items, at_root, parent, crumb) = if target.is_none_or(|value| same_path(value, &profile)) {
        let items = scan_profile(&profile, &mut warnings)?;
        (items, true, None, profile.clone())
    } else {
        let target = normalize_path(target.unwrap());
        if !is_inside(&profile, &target) {
            return Err("必须是用户目录下的相对路径，例如 .ollama 或 AppData\\Local\\Programs".to_string());
        }
        let relative = relative_to(&profile, &target);
        let items = list_children(&target, &profile, false, None, &mut warnings)?;
        let parent = parent_of(&target);
        let parent = if same_path(&parent, &profile) { None } else { Some(parent) };
        (items, false, parent, relative)
    };
    let defer_sizes = !crumb.eq_ignore_ascii_case("appdata");
    let rows = items
        .iter()
        .map(|item| {
            let relative = relative_to(&profile, &item.absolute);
            let container = kind_container(&relative);
            to_row(item, &profile, defer_sizes && !container)
        })
        .collect();
    Ok(ListPage { crumb, parent, at_root, rows, warnings })
}

pub fn measure_row(path: &str) -> Result<Row, String> {
    let profile = profile_path()?;
    let absolute = normalize_path(path);
    if same_path(&profile, &absolute) || !is_inside(&profile, &absolute) {
        return Err("必须是用户目录下的相对路径，例如 .ollama 或 AppData\\Local\\Programs".to_string());
    }
    let relative = relative_to(&profile, &absolute);
    let stat = winfs::lstat(&absolute).map_err(|error| io_text(&error))?;
    let sensitive = is_sensitive_name(&relative);
    if stat.symbolic_link || !stat.directory || kind_container(&relative) || kind_system(&relative) {
        let item = annotate(
            Item {
                name: relative,
                absolute,
                size_bytes: 0,
                measured: false,
                size_capped: false,
                sensitive,
                link: stat.symbolic_link,
                skip: None,
            },
            &profile,
        );
        return Ok(to_row(&item, &profile, false));
    }
    let limit = if same_path(&parent_of(&absolute), &profile) { None } else { Some(MAX_FOLDER_BYTES) };
    let item = match measure(&absolute, limit, &mut |_| {}) {
        Ok(measured) => Item {
            name: relative,
            absolute,
            size_bytes: measured.file_bytes,
            measured: true,
            size_capped: measured.exceeded,
            sensitive,
            link: false,
            skip: None,
        },
        Err(error) => Item {
            name: relative,
            absolute,
            size_bytes: 0,
            measured: false,
            size_capped: false,
            sensitive,
            link: false,
            skip: Some(fill("无法计算大小（{reason}）", &[("reason", &error)])),
        },
    };
    Ok(to_row(&annotate(item, &profile), &profile, false))
}

struct Plan {
    target: String,
    assessment: Assessment,
}

fn destination_root(profile: &str, raw: &str, drives: &[String]) -> Result<String, String> {
    let trimmed = raw.trim().replace('/', "\\");
    if trimmed.is_empty() {
        return Err("先勾选目录，并选择目标位置".to_string());
    }
    let bytes = trimmed.as_bytes();
    let letter = if bytes.len() == 1 && bytes[0].is_ascii_alphabetic() {
        (bytes[0] as char).to_ascii_uppercase().to_string()
    } else if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        (bytes[0] as char).to_ascii_uppercase().to_string()
    } else {
        return Err("目标必须是盘符（如 d:）或绝对路径".to_string());
    };
    if letter == "C" {
        return Err("系统盘不能作为目标，请换一个盘".to_string());
    }
    if !drives.iter().any(|drive| drive.eq_ignore_ascii_case(&letter)) {
        return Err(fill("盘符 {letter}: 不是可用的固定磁盘", &[("letter", &letter)]));
    }
    let path = if bytes.len() >= 3 && (bytes[2] == b'\\' || bytes[2] == b'/') {
        normalize_path(&trimmed)
    } else if bytes.len() <= 3 {
        String::new()
    } else {
        return Err("目标必须是盘符（如 d:）或绝对路径".to_string());
    };
    if path.len() <= 3 {
        return Ok(user_root(profile, &letter));
    }
    Ok(path)
}

pub fn move_selected(paths: &[String], destination: &str, publish: Arc<dyn Fn(Vec<JobSnapshot>) + Send + Sync>) -> Result<(), String> {
    let profile = profile_path()?;
    let drives = winfs::list_fixed_drives().map_err(|error| io_text(&error))?;
    let letters: Vec<String> = drives.into_iter().map(|drive| drive.letter).collect();
    let root = destination_root(&profile, destination, &letters)?;
    let board = Board::new(publish);
    let mut plans = Vec::new();
    for source in paths {
        let source = normalize_path(source);
        let name = basename(&source);
        let relative = relative_to(&profile, &source);
        if relative.is_empty() || !is_inside(&profile, &source) {
            board.push(fail_job(&name, "必须是用户目录下的相对路径，例如 .ollama 或 AppData\\Local\\Programs"));
            continue;
        }
        if kind_container(&relative) {
            board.push(fail_job(&name, &fill("{path} 不能整目录迁移，请改选它下面的具体目录", &[("path", &relative)])));
            continue;
        }
        if kind_system(&relative) {
            board.push(fail_job(&name, &fill("{path} 是 Windows 组件目录，不能迁移", &[("path", &relative)])));
            continue;
        }
        let target = join(&root, &relative);
        let index = board.push(JobSnapshot {
            name: name.clone(),
            status: "copy".to_string(),
            copied: 0,
            total: 0,
            message: "正在统计...".to_string(),
        });
        match assess(&source, &target, &profile, &mut |bytes| {
            board.touch(index, bytes, Some(&format!("正在统计... {}", format_bytes(bytes))), false);
        }) {
            Ok(assessment) => {
                board.touch(index, assessment.bytes, Some(""), true);
                plans.push((index, Plan { target, assessment }));
            }
            Err(message) => board.finish(index, "fail", &message, 0, 0),
        }
    }
    let copy_bytes = plans
        .iter()
        .filter(|(_, plan)| plan.assessment.counts && !plan.assessment.skip)
        .map(|(_, plan)| plan.assessment.bytes)
        .sum::<u64>();
    let sample = plans.iter().find(|(_, plan)| plan.assessment.strategy == Strategy::Copy && plan.assessment.counts && !plan.assessment.skip);
    if let Some((_, sample)) = sample {
        if !has_enough(sample.assessment.free_bytes, copy_bytes) {
            let message = fill(
                "目标盘可用 {free}，需要大于源大小的 1.1 倍（{need}）",
                &[("free", &format_bytes(sample.assessment.free_bytes)), ("need", &format_bytes(copy_bytes))],
            );
            for (index, plan) in &plans {
                board.finish(*index, "fail", &message, 0, plan.assessment.bytes);
            }
            return Ok(());
        }
    }
    let mut renames = Vec::new();
    let mut copies = Vec::new();
    for (index, plan) in plans {
        if plan.assessment.skip || plan.assessment.strategy == Strategy::Rename {
            renames.push((index, plan));
        } else {
            copies.push((index, plan));
        }
    }
    for (index, plan) in &renames {
        let mut unused = 0_u64;
        run_one(&board, *index, plan, false, &mut unused);
    }
    let remaining = {
        let credit: u64 = copies.iter().map(|(_, plan)| plan.assessment.reclaimable).sum();
        let live = copies.first().map(|(_, plan)| plan.assessment.free_bytes).unwrap_or(0);
        Mutex::new(live + credit)
    };
    if !copies.is_empty() {
        let width = COPY_JOBS.min(copies.len());
        let cursor = std::sync::atomic::AtomicUsize::new(0);
        std::thread::scope(|scope| {
            for _ in 0..width {
                scope.spawn(|| {
                    loop {
                        let next = cursor.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                        if next >= copies.len() {
                            break;
                        }
                        let (index, plan) = &copies[next];
                        let mut budget = 0_u64;
                        let reserve = plan.assessment.counts;
                        if reserve {
                            let mut remaining = remaining.lock().unwrap();
                            if !has_enough(*remaining, plan.assessment.bytes) {
                                let free_now = *remaining;
                                drop(remaining);
                                board.finish(
                                    *index,
                                    "fail",
                                    &fill(
                                        "目标盘可用 {free}，需要大于源大小的 1.1 倍（{need}）",
                                        &[("free", &format_bytes(free_now)), ("need", &format_bytes(plan.assessment.bytes))],
                                    ),
                                    0,
                                    plan.assessment.bytes,
                                );
                                continue;
                            }
                            *remaining = remaining.saturating_sub(plan.assessment.bytes);
                            budget = plan.assessment.bytes;
                        }
                        run_one(&board, *index, plan, reserve, &mut budget);
                        if budget > 0 {
                            let mut remaining = remaining.lock().unwrap();
                            *remaining += budget;
                        }
                    }
                });
            }
        });
    }
    Ok(())
}

fn fail_job(name: &str, message: &str) -> JobSnapshot {
    JobSnapshot {
        name: name.to_string(),
        status: "fail".to_string(),
        copied: 0,
        total: 0,
        message: message.to_string(),
    }
}

fn run_one(board: &Board, index: usize, plan: &Plan, reserved: bool, refund: &mut u64) {
    if plan.assessment.skip {
        board.finish(index, "skip", "已是链接", 0, 0);
        return;
    }
    board.touch(index, 0, Some(""), true);
    let mut jobs = board.jobs.lock().unwrap();
    if let Some(job) = jobs.get_mut(index) {
        job.total = plan.assessment.bytes;
        job.status = "copy".to_string();
    }
    drop(jobs);
    let outcome = execute(&plan.assessment, reserved, &mut |copied, message| {
        board.touch(index, copied, Some(message), false);
    });
    let give_back = outcome.is_err() && reserved && rolled_back(&plan.target);
    match &outcome {
        Ok(true) => board.finish(index, "done", "完成", plan.assessment.bytes, plan.assessment.bytes),
        Ok(false) => board.finish(index, "skip", "已跳过", 0, 0),
        Err(message) => board.finish(index, "fail", message, 0, plan.assessment.bytes),
    }
    if !give_back {
        *refund = 0;
    }
}

#[cfg(test)]
mod tests {
    use super::{destination_root, is_temp, kind_container, kind_system, normalize_path, relative_to, same_path};
    use std::fs;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn normalizes_drive_roots_and_dots() {
        assert_eq!(normalize_path("d:"), r"D:\");
        assert_eq!(normalize_path(r"d:\Users\Foo\..\Bar"), r"D:\Users\Bar");
        assert_eq!(normalize_path(r"\\?\D:\Users\A"), r"D:\Users\A");
        assert!(same_path(r"D:\Users\A", r"d:\users\a"));
        assert_eq!(relative_to(r"D:\Users\A", r"D:\Users\A\AppData\Local"), r"AppData\Local");
    }

    #[test]
    fn resolves_a_destination_root() {
        let drives = vec!["C".to_string(), "D".to_string(), "E".to_string()];
        assert_eq!(destination_root(r"C:\Users\Ada", "d", &drives).unwrap(), r"D:\Users\Ada");
        assert_eq!(destination_root(r"C:\Users\Ada", r"D:\", &drives).unwrap(), r"D:\Users\Ada");
        assert_eq!(destination_root(r"C:\Users\Ada", r"E:\Archive\winreloc", &drives).unwrap(), r"E:\Archive\winreloc");
        assert!(destination_root(r"C:\Users\Ada", "C", &drives).is_err());
        assert!(destination_root(r"C:\Users\Ada", r"C:\Archive", &drives).is_err());
        assert!(destination_root(r"C:\Users\Ada", r"F:\Archive", &drives).is_err());
        assert!(destination_root(r"C:\Users\Ada", "Archive", &drives).is_err());
    }

    #[test]
    fn classifies_profile_folders() {
        assert!(kind_container("AppData"));
        assert!(kind_container(r"appdata\local"));
        assert!(kind_system(r"AppData\Local\Microsoft\Windows"));
        assert!(!kind_system(r"AppData\Local\Programs"));
        assert!(is_temp(r"AppData\Local\Temp"));
        assert!(!is_temp(r"AppData\Local\Temp\foo"));
    }

    #[test]
    fn moves_a_folder_and_leaves_a_junction() {
        let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis();
        let root = std::env::temp_dir().join(format!("winreloc-engine-{stamp}"));
        let source = root.join("box");
        let target = root.join("dest").join("box");
        fs::create_dir_all(&source).unwrap();
        fs::write(source.join("hello.txt"), b"ok").unwrap();
        let source_text = source.to_string_lossy().to_string();
        let target_text = target.to_string_lossy().to_string();
        let cwd = root.to_string_lossy().to_string();
        let cleanup = root.clone();
        let _guard = scopeguard_remove(&cleanup);
        let assessment = super::assess(&source_text, &target_text, &cwd, &mut |_| {}).unwrap();
        let moved = super::execute(&assessment, true, &mut |_, _| {}).unwrap();
        assert!(moved);
        let linked = fs::symlink_metadata(&source).unwrap();
        assert!(linked.file_type().is_symlink());
        assert_eq!(fs::read(source.join("hello.txt")).unwrap(), b"ok");
        assert_eq!(fs::read(target.join("hello.txt")).unwrap(), b"ok");
    }

    fn scopeguard_remove(root: &std::path::Path) -> impl Drop {
        struct Guard(std::path::PathBuf);
        impl Drop for Guard {
            fn drop(&mut self) {
                let source = self.0.join("box");
                let _ = crate::winfs::remove_link(&source.to_string_lossy());
                let _ = fs::remove_dir_all(&self.0);
            }
        }
        Guard(root.to_path_buf())
    }
}
