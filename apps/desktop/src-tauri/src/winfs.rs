use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::os::windows::ffi::OsStrExt;
use std::os::windows::fs::symlink_file;
use std::path::{Path, PathBuf};

const DRIVE_FIXED: u32 = 3;
const GENERIC_WRITE: u32 = 0x4000_0000;
const FILE_FLAG_OPEN_REPARSE_POINT: u32 = 0x0020_0000;
const FSCTL_SET_REPARSE_POINT: u32 = 0x0009_00A4;
const IO_REPARSE_TAG_MOUNT_POINT: u32 = 0xA000_0003;
const FILE_ATTRIBUTE_READONLY: u32 = 0x1;
const FILE_ATTRIBUTE_OFFLINE: u32 = 0x1000;
const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
const FILE_ATTRIBUTE_RECALL_ON_OPEN: u32 = 0x4_0000;
const FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS: u32 = 0x40_0000;
const INVALID_FILE_ATTRIBUTES: u32 = 0xFFFF_FFFF;
const FILE_READ_ATTRIBUTES: u32 = 0x80;
const FILE_SHARE_ALL: u32 = 0x1 | 0x2 | 0x4;
const OPEN_EXISTING: u32 = 3;
const FILE_FLAG_BACKUP_SEMANTICS: u32 = 0x0200_0000;
const COPY_CHUNK: u64 = 1024 * 1024;

#[repr(C)]
struct FileTime {
    low: u32,
    high: u32,
}

#[repr(C)]
struct ByHandleFileInformation {
    file_attributes: u32,
    creation: FileTime,
    last_access: FileTime,
    last_write: FileTime,
    volume_serial: u32,
    size_high: u32,
    size_low: u32,
    links: u32,
    index_high: u32,
    index_low: u32,
}

#[link(name = "kernel32")]
extern "system" {
    fn GetLogicalDrives() -> u32;
    fn GetDriveTypeW(root: *const u16) -> u32;
    fn GetDiskFreeSpaceExW(
        directory: *const u16,
        free_to_caller: *mut u64,
        total: *mut u64,
        total_free: *mut u64,
    ) -> i32;
    fn GetFileAttributesW(path: *const u16) -> u32;
    fn SetFileAttributesW(path: *const u16, attributes: u32) -> i32;
    fn CreateFileW(
        path: *const u16,
        access: u32,
        share: u32,
        security: *mut std::ffi::c_void,
        disposition: u32,
        flags: u32,
        template: isize,
    ) -> isize;
    fn GetFileInformationByHandle(handle: isize, info: *mut ByHandleFileInformation) -> i32;
    fn CloseHandle(handle: isize) -> i32;
    fn DeviceIoControl(
        handle: isize,
        code: u32,
        input: *const u8,
        input_size: u32,
        output: *mut u8,
        output_size: u32,
        returned: *mut u32,
        overlapped: *mut std::ffi::c_void,
    ) -> i32;
}

struct OwnedHandle(isize);

impl Drop for OwnedHandle {
    fn drop(&mut self) {
        if self.0 != 0 && self.0 != -1 {
            unsafe { CloseHandle(self.0) };
        }
    }
}

pub struct Stat {
    pub directory: bool,
    pub symbolic_link: bool,
    pub size_bytes: u64,
}

pub struct CloudFlags {
    pub cloud: bool,
    pub reparse: bool,
}

pub struct FixedDrive {
    pub letter: String,
    pub free_bytes: u64,
}

pub fn fs_path(path: &str) -> PathBuf {
    let full = super::engine::normalize_path(path);
    if full.starts_with(r"\\?\") || full.len() < 240 {
        return PathBuf::from(full);
    }
    if let Some(rest) = full.strip_prefix(r"\\") {
        return PathBuf::from(format!(r"\\?\UNC\{rest}"));
    }
    PathBuf::from(format!(r"\\?\{full}"))
}

fn wide(path: &Path) -> Vec<u16> {
    path.as_os_str().encode_wide().chain(std::iter::once(0)).collect()
}

pub fn lstat(path: &str) -> io::Result<Stat> {
    let meta = fs::symlink_metadata(fs_path(path))?;
    let kind = meta.file_type();
    Ok(Stat {
        directory: kind.is_dir(),
        symbolic_link: kind.is_symlink(),
        size_bytes: if kind.is_symlink() { 0 } else { meta.len() },
    })
}

pub fn read_dir(path: &str) -> io::Result<Vec<String>> {
    let mut names = Vec::new();
    for entry in fs::read_dir(fs_path(path))? {
        let entry = entry?;
        names.push(entry.file_name().to_string_lossy().into_owned());
    }
    Ok(names)
}

pub fn mkdir(path: &str) -> io::Result<()> {
    fs::create_dir_all(fs_path(path))
}

pub fn rename(source: &str, target: &str) -> io::Result<()> {
    fs::rename(fs_path(source), fs_path(target))
}

pub fn unlink(path: &str) -> io::Result<()> {
    fs::remove_file(fs_path(path))
}

pub fn rmdir(path: &str) -> io::Result<()> {
    fs::remove_dir(fs_path(path))
}

pub fn remove_link(path: &str) -> io::Result<()> {
    match unlink(path) {
        Ok(()) => Ok(()),
        Err(_) => rmdir(path),
    }
}

pub fn read_bytes(path: &str) -> io::Result<Vec<u8>> {
    fs::read(fs_path(path))
}

pub fn write_bytes(path: &str, data: &[u8]) -> io::Result<()> {
    if let Some(parent) = fs_path(path).parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(fs_path(path), data)
}

pub fn read_link(path: &str) -> io::Result<String> {
    let target = fs::read_link(fs_path(path))?;
    Ok(target.to_string_lossy().into_owned())
}

pub fn copy_file(source: &str, target: &str, on_chunk: &mut dyn FnMut(u64)) -> io::Result<()> {
    let size = fs::symlink_metadata(fs_path(source))?.len();
    if size <= COPY_CHUNK {
        fs::copy(fs_path(source), fs_path(target))?;
        on_chunk(size);
        return Ok(());
    }
    let mut input = File::open(fs_path(source))?;
    let mut output = File::create(fs_path(target))?;
    let mut buffer = vec![0_u8; COPY_CHUNK as usize];
    loop {
        let read = input.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        output.write_all(&buffer[..read])?;
        on_chunk(read as u64);
    }
    Ok(())
}

pub fn make_writable(path: &str) -> io::Result<()> {
    let wide_path = wide(&fs_path(path));
    let attributes = unsafe { GetFileAttributesW(wide_path.as_ptr()) };
    if attributes == INVALID_FILE_ATTRIBUTES {
        return Err(io::Error::last_os_error());
    }
    let next = attributes & !FILE_ATTRIBUTE_READONLY;
    if unsafe { SetFileAttributesW(wide_path.as_ptr(), next) } == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

pub fn attributes(path: &str) -> io::Result<CloudFlags> {
    let wide_path = wide(&fs_path(path));
    let flags = unsafe { GetFileAttributesW(wide_path.as_ptr()) };
    if flags == INVALID_FILE_ATTRIBUTES {
        return Err(io::Error::last_os_error());
    }
    let cloud = flags & (FILE_ATTRIBUTE_OFFLINE | FILE_ATTRIBUTE_RECALL_ON_OPEN | FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS) != 0;
    Ok(CloudFlags { cloud, reparse: flags & FILE_ATTRIBUTE_REPARSE_POINT != 0 })
}

pub fn free_bytes(path: &str) -> io::Result<u64> {
    let wide_path = wide(&fs_path(path));
    let mut available = 0_u64;
    let ok = unsafe { GetDiskFreeSpaceExW(wide_path.as_ptr(), &mut available, std::ptr::null_mut(), std::ptr::null_mut()) };
    if ok == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(available)
}

pub fn volume_id(path: &str) -> io::Result<u32> {
    let wide_path = wide(&fs_path(path));
    let handle = unsafe {
        CreateFileW(
            wide_path.as_ptr(),
            FILE_READ_ATTRIBUTES,
            FILE_SHARE_ALL,
            std::ptr::null_mut(),
            OPEN_EXISTING,
            FILE_FLAG_BACKUP_SEMANTICS,
            0,
        )
    };
    if handle == -1 || handle == 0 {
        return Err(io::Error::last_os_error());
    }
    let handle = OwnedHandle(handle);
    let mut info = ByHandleFileInformation {
        file_attributes: 0,
        creation: FileTime { low: 0, high: 0 },
        last_access: FileTime { low: 0, high: 0 },
        last_write: FileTime { low: 0, high: 0 },
        volume_serial: 0,
        size_high: 0,
        size_low: 0,
        links: 0,
        index_high: 0,
        index_low: 0,
    };
    if unsafe { GetFileInformationByHandle(handle.0, &mut info) } == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(info.volume_serial)
}

pub fn list_fixed_drives() -> io::Result<Vec<FixedDrive>> {
    let mask = unsafe { GetLogicalDrives() };
    let mut drives = Vec::new();
    for index in 0..26 {
        if mask & (1 << index) == 0 {
            continue;
        }
        let letter = char::from(b'A' + index);
        let root = format!("{letter}:\\");
        let wide_root = wide(Path::new(&root));
        if unsafe { GetDriveTypeW(wide_root.as_ptr()) } != DRIVE_FIXED {
            continue;
        }
        let free_bytes = free_bytes(&root).unwrap_or(0);
        drives.push(FixedDrive { letter: letter.to_string(), free_bytes });
    }
    Ok(drives)
}

pub fn create_junction(link: &str, target: &str) -> io::Result<()> {
    let link = super::engine::normalize_path(link);
    let target = super::engine::normalize_path(target);
    fs::create_dir(fs_path(&link))?;
    if let Err(error) = write_junction(&link, &target) {
        let _ = fs::remove_dir(fs_path(&link));
        return Err(error);
    }
    Ok(())
}

fn write_junction(link: &str, target: &str) -> io::Result<()> {
    let substitute: Vec<u16> = Path::new(&format!(r"\??\{target}"))
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let print_name: Vec<u16> = Path::new(target).as_os_str().encode_wide().chain(std::iter::once(0)).collect();
    let substitute_length = ((substitute.len() - 1) * 2) as u16;
    let print_length = ((print_name.len() - 1) * 2) as u16;
    let print_offset = (substitute.len() * 2) as u16;
    let path_bytes = (substitute.len() + print_name.len()) * 2;
    let data_length = (8 + path_bytes) as u16;
    let mut buffer = Vec::with_capacity(8 + data_length as usize);
    buffer.extend_from_slice(&IO_REPARSE_TAG_MOUNT_POINT.to_le_bytes());
    buffer.extend_from_slice(&data_length.to_le_bytes());
    buffer.extend_from_slice(&0_u16.to_le_bytes());
    buffer.extend_from_slice(&0_u16.to_le_bytes());
    buffer.extend_from_slice(&substitute_length.to_le_bytes());
    buffer.extend_from_slice(&print_offset.to_le_bytes());
    buffer.extend_from_slice(&print_length.to_le_bytes());
    for unit in substitute.iter().chain(print_name.iter()) {
        buffer.extend_from_slice(&unit.to_le_bytes());
    }
    let wide_path = wide(&fs_path(link));
    let handle = unsafe {
        CreateFileW(
            wide_path.as_ptr(),
            GENERIC_WRITE,
            FILE_SHARE_ALL,
            std::ptr::null_mut(),
            OPEN_EXISTING,
            FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT,
            0,
        )
    };
    if handle == -1 || handle == 0 {
        return Err(io::Error::last_os_error());
    }
    let handle = OwnedHandle(handle);
    let mut returned = 0_u32;
    let ok = unsafe {
        DeviceIoControl(
            handle.0,
            FSCTL_SET_REPARSE_POINT,
            buffer.as_ptr(),
            buffer.len() as u32,
            std::ptr::null_mut(),
            0,
            &mut returned,
            std::ptr::null_mut(),
        )
    };
    if ok == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

pub fn create_file_link(target: &str, link: &str) -> io::Result<()> {
    symlink_file(super::engine::normalize_path(target), fs_path(link))
}

pub fn not_found(error: &io::Error) -> bool {
    error.kind() == io::ErrorKind::NotFound || matches!(error.raw_os_error(), Some(2) | Some(3))
}

pub fn is_cross_device(error: &io::Error) -> bool {
    error.raw_os_error() == Some(17)
}

pub fn is_busy(error: &io::Error) -> bool {
    matches!(error.raw_os_error(), Some(5) | Some(32) | Some(33))
        || matches!(error.kind(), io::ErrorKind::PermissionDenied)
}

pub fn is_disk_full(error: &io::Error) -> bool {
    matches!(error.raw_os_error(), Some(112) | Some(39))
}

pub fn browse_folder(title: &str) -> io::Result<Option<String>> {
    use std::ffi::c_void;

    const BIF_RETURNONLYFSDIRS: u32 = 0x1;
    const BIF_EDITBOX: u32 = 0x10;
    const BIF_NEWDIALOGSTYLE: u32 = 0x40;
    const COINIT_APARTMENTTHREADED: u32 = 0x2;

    #[repr(C)]
    struct BrowseInfoW {
        hwnd_owner: isize,
        pidl_root: *mut c_void,
        display_name: *mut u16,
        title: *const u16,
        flags: u32,
        callback: isize,
        param: isize,
        image: i32,
    }

    #[link(name = "shell32")]
    extern "system" {
        fn SHBrowseForFolderW(info: *mut BrowseInfoW) -> *mut c_void;
        fn SHGetPathFromIDListW(pidl: *const c_void, path: *mut u16) -> i32;
    }
    #[link(name = "ole32")]
    extern "system" {
        fn CoInitializeEx(reserved: *mut c_void, coinit: u32) -> i32;
        fn CoUninitialize();
        fn CoTaskMemFree(block: *mut c_void);
    }

    let hr = unsafe { CoInitializeEx(std::ptr::null_mut(), COINIT_APARTMENTTHREADED) };
    let cleanup = hr == 0;
    let title_wide: Vec<u16> = std::ffi::OsStr::new(title).encode_wide().chain(std::iter::once(0)).collect();
    let mut display = vec![0_u16; 260];
    let mut info = BrowseInfoW {
        hwnd_owner: 0,
        pidl_root: std::ptr::null_mut(),
        display_name: display.as_mut_ptr(),
        title: title_wide.as_ptr(),
        flags: BIF_RETURNONLYFSDIRS | BIF_NEWDIALOGSTYLE | BIF_EDITBOX,
        callback: 0,
        param: 0,
        image: 0,
    };
    let pidl = unsafe { SHBrowseForFolderW(&mut info) };
    let result = if pidl.is_null() {
        Ok(None)
    } else {
        let mut path = vec![0_u16; 32768];
        let ok = unsafe { SHGetPathFromIDListW(pidl, path.as_mut_ptr()) };
        unsafe { CoTaskMemFree(pidl) };
        if ok == 0 {
            Err(io::Error::last_os_error())
        } else {
            let end = path.iter().position(|unit| *unit == 0).unwrap_or(path.len());
            Ok(Some(String::from_utf16_lossy(&path[..end])))
        }
    };
    if cleanup {
        unsafe { CoUninitialize() };
    }
    result
}
