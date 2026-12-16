# winreloc

> Windows 用户目录数据迁移工具：把 `C:\Users\<用户名>\` 下的数据目录移到其他盘，原路径保留为 junction，程序访问无感知。

---

## 1. 项目简介

**winreloc** 解决 Windows 系统盘（C 盘）空间不足的问题。它把用户目录下的数据目录（如 `.ollama`、`.cache`、`.npm`、`Documents` 等）迁移到其他盘，并在原位置创建 **junction（目录联接）**，使所有程序仍能通过原路径正常访问，无需修改任何配置。

核心特性：

- **两种模式**：命令行直传参数（快速） + 交互式向导（批量、安全）
- **空间检查**：迁移前计算目标盘剩余空间，留出余量
- **安全兜底**：先完整复制再删除源，失败可恢复；支持 `--dry-run`
- **敏感目录保护**：`.ssh`、`.gnupg`、`.aws` 等默认标记并排除
- **零依赖**：只用 Node.js 内置模块
- **无需管理员权限**：使用 junction 而非符号链接

---

## 2. 安装

```bash
npm install -g winreloc
```

要求：Node.js 18+，Windows 10/11。

---

## 3. 用法

### 3.1 命令行直传模式

```bash
# 形式 A：第二个参数是盘符
winreloc .ollama d:

# 形式 B：第二个参数是完整目标路径
winreloc .ollama d:\Users\Administrator\.ollama
```

**参数说明：**

| 参数    | 说明                                                                           |
| :------ | :----------------------------------------------------------------------------- |
| 第 1 个 | 要迁移的目录名（位于 `%USERPROFILE%` 下），如 `.ollama`                        |
| 第 2 个 | **必填**。盘符（如 `d:`）或完整目标路径（如 `d:\Users\Administrator\.ollama`） |

**盘符简写规则：**

- `d:` → 目标路径自动解析为 `D:\Users\<当前用户名>\.ollama`
- `d:\Users\Administrator\.ollama` → 直接使用该路径
- 如果系统只有两个盘（C 和 D），**省略第二个参数时默认使用 D 盘**（即除 C 盘外的另一个盘）；有多个非 C 盘时必须显式指定

**执行流程：**

1. 校验源目录存在且不是链接
2. 计算源目录大小
3. 检查目标盘剩余空间（需 > 源大小 × 1.1）
4. 移动：同盘 `rename`，跨盘 `cp` + `rm`
5. 在原位置创建 junction 指向新位置
6. 输出结果

**可选参数：**

```bash
winreloc .ollama d: --dry-run    # 只打印计划，不实际执行
winreloc .ollama d: --yes        # 跳过确认
```

---

### 3.2 交互式模式

直接运行不带参数：

```bash
winreloc
```

进入分步向导，流程如下：

#### 第 1 步：确认用户

```
当前用户目录: C:\Users\Administrator
是否正确？(Y/n):
```

如果当前用户不是预期的用户（比如以管理员身份运行时 `USERPROFILE` 可能不同），可以在此输入其他用户名路径。

#### 第 2 步：选择要迁移的目录

扫描 `%USERPROFILE%` 下所有 `.` 开头的目录（以及可选的 `Documents`、`Downloads` 等），按大小降序展示：

```
发现以下目录（按大小排序）：

  #   目录名              大小        标签
  1   .ollama            12.3 GB    推荐迁移
  2   .cache              4.2 GB    推荐迁移
  3   .npm                1.8 GB    推荐迁移
  4   .vscode             800 MB    推荐迁移
  5   .ssh                12 KB     ⚠️ 敏感（默认排除）
  6   .gnupg              8 KB      ⚠️ 敏感（默认排除）
  7   .aws                4 KB      ⚠️ 敏感（默认排除）
  8   .docker             2.1 GB    ⚠️ 敏感（默认排除）
  ...

默认策略：迁移所有非敏感目录（共 4 个，合计 19.1 GB）。

请选择操作：
  [回车]   接受默认策略
  1,2,4    只迁移这些编号
  -3,-6    从默认中排除这些编号
  all      迁移全部（含敏感目录）
  ?        查看某个目录的详情
```

**交互设计说明（为什么这样设计）：**

目录很多时，逐个 y/n 确认很烦，全选又怕误伤。所以采用**"默认策略 + 增量调整"**：

1. **默认已选好**——所有非敏感目录自动选中，用户直接回车即可，零操作完成；
2. **按大小排序**——大目录在最前面，一眼看到"搬哪些最划算"；
3. **敏感目录自动排除**——`.ssh`、`.gnupg`、`.aws` 等默认不选，避免误操作；
4. **支持三种输入**——回车（默认）、正选（`1,2,4`）、反选（`-3,-6`），想精细控制也很快；
5. **`all` 兜底**——确实要全部搬时一个词搞定；
6. **`?` 查看详情**——对某个目录不确定时可以先看内容再决定。

如果目录超过 20 个，只展示前 20 个并提示 "还有 N 个较小目录未显示，输入 `more` 查看"。

#### 第 3 步：确认目标位置

```
请选择目标盘符（可用: D, E）：
  D  (可用 120.5 GB)
  E  (可用 45.2 GB)

输入盘符（D/E）: D

目标位置确认：
  D:\Users\Administrator\
  ├── .ollama    (12.3 GB)
  ├── .cache     (4.2 GB)
  ├── .npm       (1.8 GB)
  └── .vscode    (800 MB)

待迁移总计: 19.1 GB
目标盘可用: 120.5 GB
余量充足 ✅

确认开始？(Y/n):
```

也可在此时手动输入完整目标路径覆盖默认的 `D:\Users\<用户名>\`。

#### 第 4 步：执行

逐个迁移，实时输出进度：

```
[1/4] .ollama
  复制中... ████████████████████ 100%  (12.3 GB)
  创建 junction ✅

[2/4] .cache
  ...

完成：4 成功，0 失败。
```

失败时汇总：

```
完成：3 成功，1 失败。

失败详情：
  .vscode: EBUSY（文件被占用，请关闭 VS Code 后单独重试）
```

#### 失败重试

如果某个目录失败（通常是被程序占用），脚本会保留它原样不动，并在最后提示。用户可以关闭程序后单独执行：

```bash
winreloc .vscode d:
```

---

## 4. 参数与行为一览

| 命令                              | 行为                                          |
| :-------------------------------- | :-------------------------------------------- |
| `winreloc`                        | 交互式向导                                    |
| `winreloc .ollama d:`             | 迁移 `.ollama` 到 `D:\Users\<用户名>\.ollama` |
| `winreloc .ollama d:\custom\path` | 迁移到指定完整路径                            |
| `winreloc .ollama`                | 仅两个盘时自动选 D 盘；多盘时报错提示指定     |
| `winreloc --dry-run`              | 交互模式 + 只打印计划                         |
| `winreloc .ollama d: --dry-run`   | 命令行模式 + 只打印计划                       |
| `winreloc --yes`                  | 跳过所有确认                                  |
| `winreloc --help`                 | 帮助                                          |
| `winreloc --version`              | 版本                                          |

---

## 5. 安全机制

1. **空间检查**：目标盘剩余空间必须 > 待迁移总计 × 1.1，否则终止
2. **先复制后删除**：跨盘移动时先完整 `cp`，确认成功后再 `rm` 源目录
3. **已存在检查**：目标路径已存在时拒绝执行，避免覆盖
4. **已是链接跳过**：源目录如果已经是 junction/symlink，跳过并提示
5. **`--dry-run`**：任何模式下都可加，只打印计划不执行
6. **敏感目录标记**：`.ssh`、`.gnupg`、`.aws`、`.azure`、`.kube`、`.docker`、`.git-credentials`、`.netrc`、`.npmrc` 默认排除
7. **逐目录容错**：单个目录失败不影响其他目录，最后汇总报告

---

## 6. 注意事项

- **执行前退出相关程序**：Ollama、VS Code、浏览器等可能持有文件句柄，导致 `EBUSY`
- **junction 不是符号链接**：`mklink /J` 创建的是目录联接，本地使用行为一致，但移动该链接本身会变成普通文件夹；本工具只创建不移动，无影响
- **`rm` 不进回收站**：删除源目录是永久的，所以脚本严格保证"先复制成功再删除"
- **敏感目录谨慎处理**：`.ssh` 等目录即使迁移后能工作，部分工具会校验路径，建议保持默认排除
- **用户名获取**：使用 `process.env.USERPROFILE` 或 `os.homedir()`，以管理员身份运行时可能指向不同用户，交互模式第 1 步会确认

---

## 7. 项目结构（建议）

```
winreloc/
├─ bin/
│  └─ winreloc.js        # CLI 入口，#!/usr/bin/env node
├─ src/
│  ├─ scan.js            # 扫描目录、计算大小、识别链接
│  ├─ relocate.js        # 移动 + junction 核心逻辑
│  ├─ ui.js              # 交互问答（readline 封装）
│  ├─ space.js           # 空间检查
│  └─ constants.js       # 敏感目录表、默认策略
├─ package.json          # "name": "winreloc", "bin": { "winreloc": "bin/winreloc.js" }
└─ README.md
```

---

## 8. package.json 关键字段

```json
{
  "name": "winreloc",
  "version": "0.1.0",
  "description": "Relocate Windows user profile data directories to another drive with junction redirect",
  "bin": { "winreloc": "bin/winreloc.js" },
  "engines": { "node": ">=18" },
  "os": ["win32"],
  "keywords": [
    "windows",
    "junction",
    "symlink",
    "relocate",
    "userprofile",
    "disk-space"
  ],
  "license": "MIT"
}
```
