/**
 * @description Another unfinished move targets this path
 * @localZh 目标路径有另一项未完成的迁移：{path}
 * @localEn Another unfinished move uses this target: {path}
 */
export const ERR_OTHER_MIGRATION = 'error:other_migration'

/**
 * @description Source path is not a directory
 * @localZh 源路径不是目录：{path}
 * @localEn Source path is not a folder: {path}
 */
export const ERR_SOURCE_NOT_DIRECTORY = 'error:source_not_directory'

/**
 * @description Source and target are the same path
 * @localZh 源路径和目标路径相同
 * @localEn Source and target are the same path
 */
export const ERR_SAME_PATH = 'error:same_path'

/**
 * @description Target is inside the source tree
 * @localZh 目标不能位于源目录里面
 * @localEn The target cannot be inside the source folder
 */
export const ERR_TARGET_INSIDE_SOURCE = 'error:target_inside_source'

/**
 * @description Current directory is inside the source
 * @localZh 当前目录位于要迁移的目录里，请先切换到其他目录再执行
 * @localEn The current directory is inside the folder being moved. Change directory and try again
 */
export const ERR_CWD_INSIDE_SOURCE = 'error:cwd_inside_source'

/**
 * @description Cloud placeholder directory
 * @localZh 该目录是云占位或脱机文件，读取会触发整目录下载，已拒绝：{path}
 * @localEn This folder is a cloud placeholder or offline file. Reading it would download the whole folder. Refused: {path}
 */
export const ERR_CLOUD_PLACEHOLDER = 'error:cloud_placeholder'

/**
 * @description Could not read attributes
 * @localZh 未能读取目录属性，无法确认是否为云占位文件。
 * @localEn Could not read folder attributes, so a cloud placeholder could not be ruled out.
 */
export const ERR_ATTRIBUTE_UNKNOWN = 'error:attribute_unknown'

/**
 * @description Target already exists
 * @localZh 目标已存在，已拒绝覆盖：{path}
 * @localEn Target already exists and will not be overwritten: {path}
 */
export const ERR_TARGET_EXISTS = 'error:target_exists'

/**
 * @description Staging directory left behind
 * @localZh 发现临时目录 {path}。确认里面没有需要的数据后删除它，再重新执行。
 * @localEn Found a temporary folder {path}. Delete it after checking it has nothing you need, then run again.
 */
export const ERR_STAGING_EXISTS = 'error:staging_exists'

/**
 * @description Copy unfinished but final target exists
 * @localZh 复制尚未完成，但最终目标已经存在，已停止。
 * @localEn The copy is unfinished, but the final target already exists. Stopped.
 */
export const ERR_COPYING_TARGET_EXISTS = 'error:copying_target_exists'

/**
 * @description Source folder is missing
 * @localZh 源目录不存在：{path}
 * @localEn Source folder does not exist: {path}
 */
export const ERR_SOURCE_MISSING = 'error:source_missing'

/**
 * @description Source disappeared during copy
 * @localZh 源目录已消失，无法继续复制
 * @localEn The source folder disappeared, so the copy cannot continue
 */
export const ERR_SOURCE_GONE = 'error:source_gone'

/**
 * @description Migrated target is missing
 * @localZh 找不到已迁移的目标目录：{path}
 * @localEn Cannot find the moved target folder: {path}
 */
export const ERR_TARGET_MISSING = 'error:target_missing'

/**
 * @description State file is corrupt
 * @localZh 状态文件损坏：{path}
 * @localEn State file is damaged: {path}
 */
export const ERR_STATE_CORRUPT = 'error:state_corrupt'

/**
 * @description State file is not recognized
 * @localZh 状态文件无法识别：{path}
 * @localEn State file is not recognized: {path}
 */
export const ERR_STATE_UNKNOWN = 'error:state_unknown'

/**
 * @description Source and target both exist
 * @localZh 源目录和目标目录同时存在，已停止。
 * @localEn Both the source and target folders exist. Stopped.
 */
export const ERR_BOTH_EXIST = 'error:both_exist'

/**
 * @description Source and target are both missing
 * @localZh 源目录和目标目录都不存在。
 * @localEn Neither the source nor the target folder exists.
 */
export const ERR_NEITHER_EXISTS = 'error:neither_exists'

/**
 * @description Staging and target both exist
 * @localZh 临时目录和目标目录同时存在，已停止以免覆盖。
 * @localEn Both the temporary folder and the target exist. Stopped to avoid overwriting.
 */
export const ERR_STAGING_AND_TARGET = 'error:staging_and_target'

/**
 * @description Copied target cannot be found
 * @localZh 找不到已复制的目标目录。
 * @localEn The copied target folder cannot be found.
 */
export const ERR_COPIED_TARGET_MISSING = 'error:copied_target_missing'

/**
 * @description Copy does not match the source
 * @localZh 复制结果与源目录不一致，已保留源目录。请关闭正在使用这些文件的程序后重试。
 * @localEn The copy does not match the source. The source was kept. Close programs using these files and try again.
 */
export const ERR_COPY_MISMATCH = 'error:copy_mismatch'

/**
 * @description Source still exists so junction cannot be created
 * @localZh 源路径仍存在，无法创建 junction：{source}。数据在 {target}
 * @localEn The source path still exists, so the junction was not created: {source}. Data is at {target}
 */
export const ERR_SOURCE_STILL_THERE = 'error:source_still_there'

/**
 * @description Junction failed and source is occupied
 * @localZh junction 创建失败，源路径仍被占用。数据在 {target}
 * @localEn Creating the junction failed and the source path is still occupied. Data is at {target}
 */
export const ERR_JUNCTION_OCCUPIED = 'error:junction_occupied'

/**
 * @description Junction failed and restore failed
 * @localZh junction 创建失败，且自动搬回失败。数据在 {target}。{detail}
 * @localEn Creating the junction failed, and moving the data back also failed. Data is at {target}. {detail}
 */
export const ERR_JUNCTION_RESTORE_FAILED = 'error:junction_restore_failed'

/**
 * @description Junction failed and data was restored
 * @localZh junction 创建失败，数据已搬回源路径。{detail}
 * @localEn Creating the junction failed. Data was moved back to the source. {detail}
 */
export const ERR_JUNCTION_RESTORED = 'error:junction_restored'

/**
 * @description File is busy or access is denied
 * @localZh 文件被占用或没有权限，请关闭相关程序后单独重试
 * @localEn A file is in use or access was denied. Close the related program and try that folder again
 */
export const ERR_BUSY = 'error:busy'

/**
 * @description Disk is full during the move
 * @localZh 目标盘空间不足
 * @localEn The target drive is out of space
 */
export const ERR_DISK_FULL = 'error:disk_full'

/**
 * @description Copy failed with a raw detail
 * @localZh {detail}
 * @localEn {detail}
 */
export const ERR_COPY_FAILED_DETAIL = 'error:copy_failed_detail'

/**
 * @description Not enough free space before starting
 * @localZh 目标盘可用 {free}，需要大于源大小的 1.1 倍（{need}）
 * @localEn Target drive has {free} free. It must be more than 1.1 times the source size ({need})
 */
export const ERR_SPACE_DEFICIT = 'error:space_deficit'

/**
 * @description Unknown command argument
 * @localZh 未知参数：{token}
 * @localEn Unknown argument: {token}
 */
export const ERR_UNKNOWN_ARGUMENT = 'error:unknown_argument'

/**
 * @description Too many positional arguments
 * @localZh 最多两个位置参数：目录名和目标
 * @localEn At most two positional arguments: folder name and target
 */
export const ERR_TOO_MANY_ARGS = 'error:too_many_args'

/**
 * @description Directory argument looks like a path
 * @localZh 必须是用户目录下的相对路径，例如 .ollama 或 AppData\Local\Programs
 * @localEn The folder must be a relative path inside the profile, for example .ollama or AppData\Local\Programs
 */
export const ERR_DIRECTORY_IS_PATH = 'error:directory_is_path'

/**
 * @description A container directory must not be moved as a whole
 * @localZh {path} 不能整目录迁移，请改选它下面的具体目录
 * @localEn {path} cannot be moved as a whole. Choose a folder inside it
 */
export const ERR_CONTAINER_DIRECTORY = 'error:container_directory'

/**
 * @description A Windows component directory must not be moved
 * @localZh {path} 是 Windows 组件目录，不能迁移
 * @localEn {path} belongs to Windows and cannot be moved
 */
export const ERR_SYSTEM_DIRECTORY = 'error:system_directory'

/**
 * @description Unsupported --lang value
 * @localZh 不支持的语言：{lang}。可选 zh、en
 * @localEn Unsupported language: {lang}. Use zh or en
 */
export const ERR_UNSUPPORTED_LANG = 'error:unsupported_lang'

/**
 * @description --jobs is outside 1..4
 * @localZh --jobs 必须是 1 到 4 的整数
 * @localEn --jobs must be an integer from 1 to 4
 */
export const ERR_JOBS_RANGE = 'error:jobs_range'

/**
 * @description Another winreloc process holds the lock
 * @localZh 已有一个 winreloc 正在运行（pid {pid}）
 * @localEn Another winreloc is already running (pid {pid})
 */
export const ERR_LOCKED_PID = 'error:locked_pid'

/**
 * @description Lock is held without a live pid
 * @localZh 已有一个 winreloc 正在运行
 * @localEn Another winreloc is already running
 */
export const ERR_LOCKED = 'error:locked'

/**
 * @description Destination is required when several drives exist
 * @localZh 有多个或没有唯一的非 C 盘，请显式指定目标。当前固定盘：{letters}
 * @localEn There is not exactly one non-C drive. Pass a target. Fixed drives: {letters}
 */
export const ERR_DESTINATION_REQUIRED = 'error:destination_required'

/**
 * @description Drive letter is not a fixed disk
 * @localZh 盘符 {letter}: 不是可用的固定磁盘
 * @localEn Drive {letter}: is not an available fixed disk
 */
export const ERR_UNKNOWN_DRIVE = 'error:unknown_drive'

/**
 * @description Destination is neither a drive nor an absolute path
 * @localZh 目标必须是盘符（如 d:）或绝对路径
 * @localEn The target must be a drive (for example d:) or an absolute path
 */
export const ERR_DESTINATION_SHAPE = 'error:destination_shape'

/**
 * @description No fixed drives were found
 * @localZh 没有可用的固定磁盘
 * @localEn No fixed drives are available
 */
export const ERR_NO_FIXED_DRIVE = 'error:no_fixed_drive'

/**
 * @description Profile path is missing or not a directory
 * @localZh 用户目录不存在或不是普通目录：{path}
 * @localEn The profile path does not exist or is not a normal folder: {path}
 */
export const ERR_PROFILE_INVALID = 'error:profile_invalid'

/**
 * @description Unexpected failure
 * @localZh 意外错误：{detail}
 * @localEn Unexpected error: {detail}
 */
export const ERR_UNEXPECTED = 'error:unexpected'
