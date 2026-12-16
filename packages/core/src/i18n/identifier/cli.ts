/**
 * @description Help summary
 * @localZh winreloc — 把用户目录下的数据目录迁到其他盘，并在原路径留下 junction
 * @localEn winreloc — move profile data folders to another drive and leave a junction behind
 */
export const CLI_HELP_SUMMARY = 'cli:help_summary'

/**
 * @description Help usage heading
 * @localZh 用法:
 * @localEn Usage:
 */
export const CLI_HELP_USAGE = 'cli:help_usage'

/**
 * @description Help wizard usage
 * @localZh   winreloc                         交互式向导
 * @localEn   winreloc                         interactive wizard
 */
export const CLI_HELP_WIZARD = 'cli:help_wizard'

/**
 * @description Help direct usage
 * @localZh   winreloc <相对路径> <盘符或路径>  迁移用户目录下的一个目录
 * @localEn   winreloc <relative-path> <drive-or-path>  move one folder inside the profile
 */
export const CLI_HELP_DIRECT = 'cli:help_direct'

/**
 * @description Help omitted destination usage
 * @localZh   winreloc <目录名>                 仅有一个非 C 盘时，迁到那个盘
 * @localEn   winreloc <name>                  when only one non-C drive exists, move there
 */
export const CLI_HELP_OMIT = 'cli:help_omit'

/**
 * @description Help examples heading
 * @localZh 示例:
 * @localEn Examples:
 */
export const CLI_HELP_EXAMPLES = 'cli:help_examples'

/**
 * @description Help options heading
 * @localZh 选项:
 * @localEn Options:
 */
export const CLI_HELP_OPTIONS = 'cli:help_options'

/**
 * @description Help dry-run option
 * @localZh   --dry-run       只打印计划，不改动文件
 * @localEn   --dry-run       print the plan only, do not change files
 */
export const CLI_HELP_OPT_DRY = 'cli:help_opt_dry'

/**
 * @description Help yes option
 * @localZh   --yes           跳过确认。有多个非 C 盘时仍必须指定目标
 * @localEn   --yes           skip confirmation. A target is still required when several non-C drives exist
 */
export const CLI_HELP_OPT_YES = 'cli:help_opt_yes'

/**
 * @description Help jobs option
 * @localZh   --jobs <1-4>    向导同时复制的目录数，默认 2，最多 4
 * @localEn   --jobs <1-4>    folders copied at once in the wizard, default 2, maximum 4
 */
export const CLI_HELP_OPT_JOBS = 'cli:help_opt_jobs'

/**
 * @description Help lang option
 * @localZh   --lang zh|en    界面语言，默认 zh
 * @localEn   --lang zh|en    interface language, default zh
 */
export const CLI_HELP_OPT_LANG = 'cli:help_opt_lang'

/**
 * @description Help help option
 * @localZh   --help          显示帮助
 * @localEn   --help          show help
 */
export const CLI_HELP_OPT_HELP = 'cli:help_opt_help'

/**
 * @description Help version option
 * @localZh   --version       显示版本
 * @localEn   --version       show version
 */
export const CLI_HELP_OPT_VERSION = 'cli:help_opt_version'

/**
 * @description Help notes heading
 * @localZh 说明:
 * @localEn Notes:
 */
export const CLI_HELP_NOTES = 'cli:help_notes'

/**
 * @description Help note about copy then delete
 * @localZh   跨盘先完整复制，核对后再删除源目录。
 * @localEn   A cross-drive move copies everything, checks it, then deletes the source.
 */
export const CLI_HELP_NOTE_COPY = 'cli:help_note_copy'

/**
 * @description Help note about inner junctions
 * @localZh   目录内部的 junction 会原样重建，不会把链接对面的内容再复制一份。
 * @localEn   Junctions inside the folder are recreated. The other side of the link is not copied.
 */
export const CLI_HELP_NOTE_JUNCTION = 'cli:help_note_junction'

/**
 * @description Help note about same-volume moves
 * @localZh   同盘移动不会释放空间。
 * @localEn   A same-drive move does not free space.
 */
export const CLI_HELP_NOTE_SAME = 'cli:help_note_same'

/**
 * @description Help note about sensitive folders
 * @localZh   默认不迁移 .ssh、.gnupg、.aws、.azure、.kube、.docker 等敏感目录。
 * @localEn   Sensitive folders such as .ssh, .gnupg, .aws, .azure, .kube, and .docker are skipped by default.
 */
export const CLI_HELP_NOTE_SENSITIVE = 'cli:help_note_sensitive'

/**
 * @description Dry-run banner
 * @localZh 演练模式，不会改动文件。
 * @localEn Dry run. No files will be changed.
 */
export const CLI_DRY_RUN = 'cli:dry_run'

/**
 * @description Folder is already a link
 * @localZh 已是链接，跳过。
 * @localEn Already a link. Skipped.
 */
export const CLI_ALREADY_LINKED = 'cli:already_linked'

/**
 * @description Resume an unfinished move
 * @localZh 发现未完成的迁移，将从中断处继续。
 * @localEn An unfinished move was found and will continue.
 */
export const CLI_RESUME = 'cli:resume'

/**
 * @description Sensitive folder warning in direct mode
 * @localZh 注意：{name} 是敏感目录，部分程序会校验路径。
 * @localEn Note: {name} is a sensitive folder. Some programs check the path.
 */
export const CLI_SENSITIVE_DIRECT = 'cli:sensitive_direct'

/**
 * @description Same-disk move does not free space
 * @localZh 同盘移动不会释放空间。
 * @localEn A same-drive move does not free space.
 */
export const CLI_SAME_VOLUME = 'cli:same_volume'

/**
 * @description User cancelled
 * @localZh 已取消。
 * @localEn Cancelled.
 */
export const CLI_CANCELLED = 'cli:cancelled'

/**
 * @description Confirm start prompt
 * @localZh 确认开始？(Y/n): 
 * @localEn Start now? (Y/n): 
 */
export const CLI_CONFIRM_START = 'cli:confirm_start'

/**
 * @description Finished one direct move
 * @localZh 完成。
 * @localEn Done.
 */
export const CLI_DONE = 'cli:done'

/**
 * @description Invalid yes or no
 * @localZh 请输入 Y 或 n。
 * @localEn Enter Y or n.
 */
export const CLI_ENTER_YN = 'cli:enter_yn'

/**
 * @description Rename phase
 * @localZh 正在同盘移动...
 * @localEn Moving on the same drive...
 */
export const CLI_PHASE_RENAME = 'cli:phase_rename'

/**
 * @description Remove source phase
 * @localZh 正在删除源目录...
 * @localEn Deleting the source folder...
 */
export const CLI_PHASE_REMOVE = 'cli:phase_remove'

/**
 * @description Create junction phase
 * @localZh 正在创建 junction...
 * @localEn Creating the junction...
 */
export const CLI_PHASE_JUNCTION = 'cli:phase_junction'

/**
 * @description Restore phase
 * @localZh junction 失败，正在把数据搬回源路径...
 * @localEn Junction failed. Moving data back to the source...
 */
export const CLI_PHASE_RESTORE = 'cli:phase_restore'

/**
 * @description Direct plan title
 * @localZh 将迁移 {name}
 * @localEn Will move {name}
 */
export const CLI_PLAN_TITLE = 'cli:plan_title'

/**
 * @description Plan source line
 * @localZh   源：{path}
 * @localEn   Source: {path}
 */
export const CLI_PLAN_SOURCE = 'cli:plan_source'

/**
 * @description Plan target line
 * @localZh   目标：{path}
 * @localEn   Target: {path}
 */
export const CLI_PLAN_TARGET = 'cli:plan_target'

/**
 * @description Plan size line
 * @localZh   大小：{size}
 * @localEn   Size: {size}
 */
export const CLI_PLAN_SIZE = 'cli:plan_size'

/**
 * @description Plan strategy line
 * @localZh   方式：{strategy}
 * @localEn   Method: {strategy}
 */
export const CLI_PLAN_STRATEGY = 'cli:plan_strategy'

/**
 * @description Same-drive strategy label
 * @localZh 同盘移动（不会释放该盘空间）
 * @localEn Same-drive move (does not free space on that drive)
 */
export const CLI_STRATEGY_RENAME = 'cli:strategy_rename'

/**
 * @description Cross-drive strategy label
 * @localZh 跨盘复制
 * @localEn Cross-drive copy
 */
export const CLI_STRATEGY_COPY = 'cli:strategy_copy'

/**
 * @description Plan attribute warning
 * @localZh   注意：{text}
 * @localEn   Note: {text}
 */
export const CLI_PLAN_WARNING = 'cli:plan_warning'

/**
 * @description Junction created
 * @localZh 创建 junction ✅
 * @localEn Junction created
 */
export const CLI_JUNCTION_DONE = 'cli:junction_done'

/**
 * @description Progress while the total size is unknown
 * @localZh 正在统计...
 * @localEn Counting...
 */
export const CLI_MEASURING = 'cli:measuring'

/**
 * @description Progress while copying
 * @localZh 复制中...
 * @localEn Copying...
 */
export const CLI_COPYING = 'cli:copying'

/**
 * @description Measuring the source before copy
 * @localZh 正在核对大小
 * @localEn Checking size
 */
export const CLI_TALLY_SIZE = 'cli:tally_size'

/**
 * @description Verifying the source after copy
 * @localZh 正在核对源目录
 * @localEn Checking the source folder
 */
export const CLI_VERIFY_SOURCE = 'cli:verify_source'

/**
 * @description Verifying the copied tree
 * @localZh 正在核对已复制的文件
 * @localEn Checking the copied files
 */
export const CLI_VERIFY_COPY = 'cli:verify_copy'

/**
 * @description Ask the user to quit programs before starting
 * @localZh 开始前请退出仍占用这些目录的程序，否则复制时会因文件被占用而失败。
 * @localEn Quit programs that still have these folders open. Otherwise the copy can fail because a file is in use.
 */
export const CLI_CLOSE_INTRO = 'cli:close_intro'

/**
 * @description Name the program to quit for one folder
 * @localZh   {name}：请先退出 {program}
 * @localEn   {name}: quit {program} first
 */
export const CLI_CLOSE_LINE = 'cli:close_line'

/**
 * @description Quit any other program using the folders
 * @localZh   其他正在打开这些目录的程序也请先退出。
 * @localEn   Also quit any other program that has these folders open.
 */
export const CLI_CLOSE_OTHER = 'cli:close_other'

/**
 * @description Do not touch paths after the move starts
 * @localZh 迁移已开始。结束前不要打开、修改或删除这些路径里的文件，也不要关闭本窗口：
 * @localEn The move has started. Until it finishes, do not open, edit, or delete files in these paths, and do not close this window:
 */
export const CLI_DO_NOT_TOUCH = 'cli:do_not_touch'

/**
 * @description Ollama program name
 * @localZh Ollama
 * @localEn Ollama
 */
export const CLI_APP_OLLAMA = 'cli:app_ollama'

/**
 * @description VS Code program name
 * @localZh VS Code
 * @localEn VS Code
 */
export const CLI_APP_VSCODE = 'cli:app_vscode'

/**
 * @description Cursor program name
 * @localZh Cursor
 * @localEn Cursor
 */
export const CLI_APP_CURSOR = 'cli:app_cursor'

/**
 * @description Docker program name
 * @localZh Docker Desktop
 * @localEn Docker Desktop
 */
export const CLI_APP_DOCKER = 'cli:app_docker'

/**
 * @description Maven program name
 * @localZh Maven 或 Java
 * @localEn Maven or Java
 */
export const CLI_APP_MAVEN = 'cli:app_maven'

/**
 * @description npm program name
 * @localZh Node.js / npm
 * @localEn Node.js / npm
 */
export const CLI_APP_NPM = 'cli:app_npm'

/**
 * @description NuGet program name
 * @localZh Visual Studio
 * @localEn Visual Studio
 */
export const CLI_APP_NUGET = 'cli:app_nuget'

/**
 * @description Cache program name
 * @localZh 浏览器或构建工具
 * @localEn a browser or build tool
 */
export const CLI_APP_CACHE = 'cli:app_cache'

/**
 * @description Browser program name
 * @localZh 浏览器
 * @localEn the browser
 */
export const CLI_APP_BROWSER = 'cli:app_browser'

/**
 * @description Documents program name
 * @localZh Office 或其他正在编辑文档的程序
 * @localEn Office or another program editing documents
 */
export const CLI_APP_DOCUMENTS = 'cli:app_documents'

/**
 * @description Scan is measuring folder sizes
 * @localZh 正在统计目录大小，目录较大时这一步会持续一段时间。
 * @localEn Measuring folder sizes. Large folders stay on this step for a while.
 */
export const CLI_SCANNING = 'cli:scanning'

/**
 * @description Nothing to move
 * @localZh 没有发现可迁移的目录。
 * @localEn No folders can be moved.
 */
export const CLI_NO_CANDIDATES = 'cli:no_candidates'

/**
 * @description User selected nothing
 * @localZh 没有选中任何目录。
 * @localEn No folder was selected.
 */
export const CLI_NONE_SELECTED = 'cli:none_selected'

/**
 * @description Every selected folder is already a link
 * @localZh 选中的目录都已是链接，无需迁移。
 * @localEn Every selected folder is already a link. Nothing to move.
 */
export const CLI_ALL_LINKED = 'cli:all_linked'

/**
 * @description Wizard same-disk note
 * @localZh 目标与源在同一磁盘，移动不会释放空间。
 * @localEn The target is on the same disk as the source. Moving will not free space.
 */
export const CLI_WIZARD_SAME_DISK = 'cli:wizard_same_disk'

/**
 * @description Total bytes to move
 * @localZh 待迁移总计: {size}
 * @localEn Total to move: {size}
 */
export const CLI_TOTAL_TO_MOVE = 'cli:total_to_move'

/**
 * @description Free space on the target
 * @localZh 目标盘可用: {size}
 * @localEn Target drive free: {size}
 */
export const CLI_TARGET_FREE = 'cli:target_free'

/**
 * @description Enough free space
 * @localZh 余量充足 ✅
 * @localEn Enough free space
 */
export const CLI_SPACE_OK = 'cli:space_ok'

/**
 * @description Current profile path
 * @localZh 当前用户目录: {path}
 * @localEn Current profile: {path}
 */
export const CLI_CURRENT_PROFILE = 'cli:current_profile'

/**
 * @description Confirm the profile path
 * @localZh 回车使用当前目录: 
 * @localEn Press Enter to use the current folder: 
 */
export const CLI_PROFILE_CONFIRM = 'cli:profile_confirm'

/**
 * @description Shortcut into AppData\Local
 * @localZh 1       AppData
 * @localEn 1       AppData
 */
export const CLI_SCAN_ROOT_LOCAL = 'cli:scan_root_local'

/**
 * @description Shortcut into AppData\Roaming
 * @localZh 2       AppData\Roaming
 * @localEn 2       AppData\Roaming
 */
export const CLI_SCAN_ROOT_ROAMING = 'cli:scan_root_roaming'

/**
 * @description Profile prompt accepts a number, a path, or Enter
 * @localZh 输入 1 打开 AppData，或直接输入其他目录。回车使用上面的用户目录。
 * @localEn Type 1 to open AppData, or type another folder. Press Enter to use the profile above.
 */
export const CLI_SCAN_ROOT_HINT = 'cli:scan_root_hint'

/**
 * @description Ask for a profile path
 * @localZh 请输入用户目录路径: 
 * @localEn Profile path: 
 */
export const CLI_PROFILE_PROMPT = 'cli:profile_prompt'

/**
 * @description Empty path
 * @localZh 路径不能为空。
 * @localEn The path cannot be empty.
 */
export const CLI_EMPTY_PATH = 'cli:empty_path'

/**
 * @description Choose action prompt
 * @localZh 请选择操作: 
 * @localEn Choose an action: 
 */
export const CLI_CHOOSE_ACTION = 'cli:choose_action'

/**
 * @description Selection was not understood
 * @localZh 无法识别
 * @localEn Not recognized
 */
export const CLI_UNRECOGNIZED = 'cli:unrecognized'

/**
 * @description Selected folders cannot be moved
 * @localZh 这些目录不能迁移：{names}
 * @localEn These folders cannot be moved: {names}
 */
export const CLI_CANNOT_MOVE = 'cli:cannot_move'

/**
 * @description Selection includes sensitive folders
 * @localZh 选择里包含敏感目录。
 * @localEn The selection includes sensitive folders.
 */
export const CLI_SELECTION_SENSITIVE = 'cli:selection_sensitive'

/**
 * @description How many sensitive folders are included
 * @localZh 其中 {count} 个是敏感目录。
 * @localEn {count} of them are sensitive.
 */
export const CLI_SENSITIVE_COUNT = 'cli:sensitive_count'

/**
 * @description Indexes are not in the default selection
 * @localZh 这些编号不在默认选择里：{indexes}
 * @localEn These numbers are not in the default selection: {indexes}
 */
export const CLI_NOT_IN_DEFAULT = 'cli:not_in_default'

/**
 * @description Choose a target drive
 * @localZh 请选择目标盘
 * @localEn Choose a target drive
 */
export const CLI_CHOOSE_DRIVE = 'cli:choose_drive'

/**
 * @description Drive menu label
 * @localZh {letter}:    可用 {size}
 * @localEn {letter}:    {size} free
 */
export const CLI_DRIVE_FREE = 'cli:drive_free'

/**
 * @description Menu item for typing a full path
 * @localZh 输入完整路径
 * @localEn Enter a full path
 */
export const CLI_ENTER_FULL_PATH = 'cli:enter_full_path'

/**
 * @description Prompt for a full target path
 * @localZh 完整目标路径（n 返回）: 
 * @localEn Full target path (n to go back): 
 */
export const CLI_FULL_PATH_PROMPT = 'cli:full_path_prompt'

/**
 * @description Confirm target location heading
 * @localZh 目标位置确认：
 * @localEn Target location:
 */
export const CLI_TARGET_CONFIRM = 'cli:target_confirm'

/**
 * @description Short label when a folder is already a link
 * @localZh 已是链接
 * @localEn already a link
 */
export const CLI_LINK_SHORT = 'cli:link_short'

/**
 * @description Per-folder progress heading
 * @localZh [{index}/{count}] {name}
 * @localEn [{index}/{count}] {name}
 */
export const CLI_ITEM_PROGRESS = 'cli:item_progress'

/**
 * @description Parallel cross-drive copy is starting
 * @localZh 同时复制 {count} 个目录，并行 {jobs}。
 * @localEn Copying {count} folders, {jobs} at a time.
 */
export const CLI_PARALLEL_COPY = 'cli:parallel_copy'

/**
 * @description One folder finished while others may still be copying
 * @localZh {name}：创建 junction ✅
 * @localEn {name}: junction created
 */
export const CLI_ITEM_DONE = 'cli:item_done'

/**
 * @description One named folder failed
 * @localZh {name}：失败：{message}
 * @localEn {name}: failed: {message}
 */
export const CLI_ITEM_FAILED = 'cli:item_failed'

/**
 * @description Short sensitive warning
 * @localZh 注意：{name} 是敏感目录。
 * @localEn Note: {name} is a sensitive folder.
 */
export const CLI_SENSITIVE_SHORT = 'cli:sensitive_short'

/**
 * @description One folder failed
 * @localZh 失败：{message}
 * @localEn Failed: {message}
 */
export const CLI_FAILED = 'cli:failed'

/**
 * @description Wizard summary
 * @localZh 完成：{success} 成功，{skipped} 跳过，{failed} 失败。
 * @localEn Done: {success} moved, {skipped} skipped, {failed} failed.
 */
export const CLI_SUMMARY = 'cli:summary'

/**
 * @description Failure details heading
 * @localZh 失败详情：
 * @localEn Failures:
 */
export const CLI_FAILURE_DETAILS = 'cli:failure_details'

/**
 * @description Candidate list title
 * @localZh 发现以下目录（按大小排序）：
 * @localEn Folders found (largest first):
 */
export const CLI_CANDIDATE_TITLE = 'cli:candidate_title'

/**
 * @description Candidate table header
 * @localZh   #   目录名                大小        标签
 * @localEn   #   Folder                Size        Label
 */
export const CLI_CANDIDATE_HEADER = 'cli:candidate_header'

/**
 * @description Name column
 * @localZh 目录名
 * @localEn Folder
 */
export const CLI_COL_NAME = 'cli:col_name'

/**
 * @description Size column
 * @localZh 大小
 * @localEn Size
 */
export const CLI_COL_SIZE = 'cli:col_size'

/**
 * @description Label column
 * @localZh 标签
 * @localEn Label
 */
export const CLI_COL_LABEL = 'cli:col_label'

/**
 * @description Hidden smaller folders
 * @localZh 还有 {count} 个较小目录未显示，输入 more 查看。
 * @localEn {count} smaller folders are hidden. Type more to show them.
 */
export const CLI_CANDIDATE_MORE = 'cli:candidate_more'

/**
 * @description Default selection summary
 * @localZh 默认策略：迁移所有可读的非敏感目录（共 {count} 个，合计 {size}）。
 * @localEn Default: move every readable non-sensitive folder ({count}, {size} total).
 */
export const CLI_DEFAULT_SUMMARY = 'cli:default_summary'

/**
 * @description Selection menu title
 * @localZh 请选择操作：
 * @localEn Choose an action:
 */
export const CLI_MENU_TITLE = 'cli:menu_title'

/**
 * @description Accept default with Enter
 * @localZh   [回车]   接受默认策略
 * @localEn   [Enter]  accept the default
 */
export const CLI_MENU_ENTER = 'cli:menu_enter'

/**
 * @description Include by number
 * @localZh   1,2,4    只迁移这些编号
 * @localEn   1,2,4    move only these numbers
 */
export const CLI_MENU_INCLUDE = 'cli:menu_include'

/**
 * @description Exclude by number
 * @localZh   -3,-6    从默认中排除这些编号
 * @localEn   -3,-6    remove these numbers from the default
 */
export const CLI_MENU_EXCLUDE = 'cli:menu_exclude'

/**
 * @description Move all including sensitive
 * @localZh   all      迁移全部（含敏感目录，仍跳过链接和云占位）
 * @localEn   all      move all (including sensitive; still skip links and cloud placeholders)
 */
export const CLI_MENU_ALL = 'cli:menu_all'

/**
 * @description Show one folder
 * @localZh   ? 编号   查看某个目录的详情
 * @localEn   ? number show one folder
 */
export const CLI_MENU_DETAIL = 'cli:menu_detail'

/**
 * @description Show the rest of the list
 * @localZh   more     显示其余较小目录
 * @localEn   more     show the smaller folders
 */
export const CLI_MENU_MORE = 'cli:menu_more'

/**
 * @description Enter a nested profile path
 * @localZh   AppData\Local  直接输入路径。path 后再输入也可以
 * @localEn   AppData\Local  type a path directly. path also works
 */
export const CLI_MENU_PATH = 'cli:menu_path'

/**
 * @description Prompt for a nested profile path
 * @localZh 用户目录下的相对路径（n 返回）: 
 * @localEn Relative path inside the profile (n to go back): 
 */
export const CLI_NESTED_PATH_PROMPT = 'cli:nested_path_prompt'

/**
 * @description Prompt after a nested folder list
 * @localZh 编号，或更深的相对路径（n 返回）: 
 * @localEn Number, or a deeper relative path (n to go back): 
 */
export const CLI_NESTED_PICK_PROMPT = 'cli:nested_pick_prompt'

/**
 * @description Counting the next level of a folder
 * @localZh 正在统计 {path} 的下一层目录...
 * @localEn Counting the next level of {path}...
 */
export const CLI_NESTED_SCANNING = 'cli:nested_scanning'

/**
 * @description Heading for the next level
 * @localZh {path} 的下一层：
 * @localEn Next level of {path}:
 */
export const CLI_NESTED_TITLE = 'cli:nested_title'

/**
 * @description The next level has no folders
 * @localZh 这一层没有子目录。
 * @localEn This level has no subfolders.
 */
export const CLI_NESTED_EMPTY = 'cli:nested_empty'

/**
 * @description Size was not counted yet
 * @localZh 未统计
 * @localEn not counted
 */
export const CLI_SIZE_PENDING = 'cli:size_pending'

/**
 * @description Size count stopped because the folder is past the limit
 * @localZh ≥ {size}
 * @localEn ≥ {size}
 */
export const CLI_SIZE_CAPPED = 'cli:size_capped'

/**
 * @description Enter does not move an unsized folder list
 * @localZh 这一层只列出子目录，没有统计大小，也不会整层迁移。请输入编号，或再输入下一层目录。
 * @localEn This level only lists subfolders. Sizes are not counted, and the whole level will not be moved. Type a number or another folder.
 */
export const CLI_UNSIZED_NO_DEFAULT = 'cli:unsized_no_default'

/**
 * @description A folder is too large to move as one piece
 * @localZh {path} 超过 {size}，不整目录迁移。请改选它下面的子目录。
 * @localEn {path} is larger than {size}, so it will not be moved as a whole. Choose a folder inside it.
 */
export const CLI_FOLDER_TOO_BIG = 'cli:folder_too_big'

/**
 * @description How to answer the nested prompt
 * @localZh 输入编号（如 1,3）、更深的相对路径，或 n 返回。
 * @localEn Enter numbers (for example 1,3), a deeper relative path, or n to go back.
 */
export const CLI_NESTED_SYNTAX = 'cli:nested_syntax'

/**
 * @description Mark a folder that should be opened instead of moved
 * @localZh 再进一层
 * @localEn open next level
 */
export const CLI_LABEL_DESCEND = 'cli:label_descend'

/**
 * @description Mark a Windows component folder
 * @localZh 系统目录
 * @localEn Windows folder
 */
export const CLI_LABEL_SYSTEM = 'cli:label_system'

/**
 * @description Mark the Windows temp folder
 * @localZh 临时目录
 * @localEn temporary
 */
export const CLI_LABEL_TEMP = 'cli:label_temp'

/**
 * @description Warning before moving AppData\Local\Temp
 * @localZh {path} 是临时目录，多数内容可以直接删除。继续迁移前请先关掉正在使用它的程序。
 * @localEn {path} is a temporary folder. Most of it can be deleted. Close programs still using it before moving it.
 */
export const CLI_TEMP_NOTE = 'cli:temp_note'

/**
 * @description Detail path line
 * @localZh   路径：{path}
 * @localEn   Path: {path}
 */
export const CLI_DETAIL_PATH = 'cli:detail_path'

/**
 * @description Detail size line
 * @localZh   大小：{size}
 * @localEn   Size: {size}
 */
export const CLI_DETAIL_SIZE = 'cli:detail_size'

/**
 * @description Detail label line
 * @localZh   标签：{label}
 * @localEn   Label: {label}
 */
export const CLI_DETAIL_LABEL = 'cli:detail_label'

/**
 * @description Detail contents line
 * @localZh   内容：{content}
 * @localEn   Contents: {content}
 */
export const CLI_DETAIL_CONTENT = 'cli:detail_content'

/**
 * @description Empty folder contents
 * @localZh 空目录
 * @localEn empty folder
 */
export const CLI_DETAIL_EMPTY = 'cli:detail_empty'

/**
 * @description Contents could not be listed
 * @localZh   内容：无法列出
 * @localEn   Contents: could not list
 */
export const CLI_DETAIL_UNLISTED = 'cli:detail_unlisted'

/**
 * @description Label for an existing link
 * @localZh 已是链接（跳过）
 * @localEn already a link (skip)
 */
export const CLI_LABEL_LINKED = 'cli:label_linked'

/**
 * @description Label for a sensitive folder
 * @localZh ⚠️ 敏感（默认排除）
 * @localEn sensitive (skipped by default)
 */
export const CLI_LABEL_SENSITIVE = 'cli:label_sensitive'

/**
 * @description Label for a recommended folder
 * @localZh 推荐迁移
 * @localEn recommended
 */
export const CLI_LABEL_RECOMMENDED = 'cli:label_recommended'

/**
 * @description Arrow menu hint
 * @localZh ↑↓ 选择，回车确认
 * @localEn Up/Down to choose, Enter to confirm
 */
export const CLI_ARROW_HINT = 'cli:arrow_hint'

/**
 * @description Numbered menu prompt
 * @localZh 输入编号（n 取消）: 
 * @localEn Number (n to cancel): 
 */
export const CLI_NUMBER_PROMPT = 'cli:number_prompt'

/**
 * @description Number is not in the menu
 * @localZh 没有这个编号。
 * @localEn That number is not in the list.
 */
export const CLI_NO_SUCH_NUMBER = 'cli:no_such_number'

/**
 * @description Separator between names
 * @localZh 、
 * @localEn , 
 */
export const CLI_LIST_SEPARATOR = 'cli:list_separator'

/**
 * @description Unknown error word
 * @localZh 未知错误
 * @localEn unknown error
 */
export const CLI_UNKNOWN_ERROR = 'cli:unknown_error'

/**
 * @description Could not read one folder during scan
 * @localZh {name}：无法读取（{reason}）
 * @localEn {name}: could not read ({reason})
 */
export const CLI_SCAN_UNREADABLE = 'cli:scan_unreadable'

/**
 * @description Cloud attribute check failed
 * @localZh 未能检查云占位属性，将按普通目录处理。
 * @localEn Could not check cloud-placeholder attributes. Folders will be treated as normal.
 */
export const CLI_SCAN_NO_CLOUD = 'cli:scan_no_cloud'

/**
 * @description Cloud placeholder skip reason
 * @localZh 云占位（默认排除）
 * @localEn cloud placeholder (skipped by default)
 */
export const CLI_SKIP_CLOUD = 'cli:skip_cloud'

/**
 * @description Unknown reparse point skip reason
 * @localZh 未知重解析点（默认排除）
 * @localEn unknown reparse point (skipped by default)
 */
export const CLI_SKIP_REPARSE = 'cli:skip_reparse'

/**
 * @description Size could not be measured
 * @localZh 无法计算大小（{reason}）
 * @localEn Could not measure size ({reason})
 */
export const CLI_SIZE_UNKNOWN = 'cli:size_unknown'

/**
 * @description Selection number does not exist
 * @localZh 没有编号 {index}
 * @localEn No number {index}
 */
export const CLI_NO_INDEX = 'cli:no_index'

/**
 * @description Detail syntax hint
 * @localZh 查看详情请输入 ? 编号，例如 ? 3
 * @localEn To see details, type ? and a number, for example ? 3
 */
export const CLI_DETAIL_SYNTAX = 'cli:detail_syntax'

/**
 * @description Selection syntax hint
 * @localZh 请输入回车、编号、负编号、all、more 或 ? 编号
 * @localEn Enter nothing, numbers, negative numbers, all, more, or ? and a number
 */
export const CLI_SELECTION_SYNTAX = 'cli:selection_syntax'

/**
 * @description Mixed include and exclude
 * @localZh 不能同时使用正选和反选
 * @localEn Do not mix included and excluded numbers
 */
export const CLI_MIXED_SELECTION = 'cli:mixed_selection'

/**
 * @description Duplicate numbers
 * @localZh 编号重复了
 * @localEn A number was repeated
 */
export const CLI_DUPLICATE_INDEX = 'cli:duplicate_index'
