# winreloc

把 Windows 用户目录里的数据目录迁到其他盘，并在原路径留下 junction。程序仍通过原来的路径访问，不用改配置。

命令行和桌面窗口做的是同一件事。扫描、空间检查、复制和 junction 放在 `@winreloc/core` 里，命令行发布时会把这份代码打进单个文件。窗口程序在 exe 里自行完成迁移，运行时不依赖 Node。

要求 Node.js 18.15 或更高版本，系统为 Windows 10/11。

## 目录

```
winreloc/
├─ package.json              工作区脚本和包管理器版本
├─ pnpm-workspace.yaml       把 packages/* 和 apps/* 收进同一个工作区
├─ packages/cli/             命令行 winreloc
│  ├─ bin/winreloc.ts        入口
│  ├─ src/cli/               交互和参数
│  └─ README.md              命令用法
├─ packages/core/            扫描、复制、junction
│  └─ src/
└─ apps/desktop/                 桌面窗口
   ├─ ui/                    窗口页面
   └─ src-tauri/             窗口里的迁移实现，编译出 exe
```

常用命令在仓库根目录执行：

| 命令 | 作用 |
| --- | --- |
| `pnpm build` | 先构建 `@winreloc/core`，再打包命令行 |
| `pnpm test` | 跑命令行测试 |
| `pnpm start` | 启动命令行 |
| `pnpm app` | 打开桌面窗口 |

命令参数和交互说明见 [packages/cli/README.md](packages/cli/README.md)。

## package.json

### 仓库根目录

这个包不会发布。`private` 让 npm 拒绝发布它。`packageManager` 固定为 pnpm 12.18.0，安装和 CI 都用这个版本。`engines` 要求 Node.js 18.15 及以上。`scripts` 是上面那几条命令的入口。

### packages/cli

这是会发布到 npm 的命令行包。

| 字段 | 作用 |
| --- | --- |
| `name` | 包名 `winreloc`，也是安装后的命令名 |
| `bin` | 把命令 `winreloc` 指到 `dist/winreloc.js` |
| `files` | 发布时只带上 `dist/winreloc.js` 和本包的 README |
| `os` | 只允许安装在 Windows 上 |
| `engines` | 与仓库根目录相同的 Node.js 版本要求 |
| `scripts.build` | 用 tsup 打成单个文件 |
| `scripts.start` | 运行刚打好的命令行 |
| `scripts.test` | 编译测试并执行 |

`@winreloc/core` 只在构建时使用，打包后的命令行不再依赖它。

### packages/core

`private` 为真，不发布。`main`、`types`、`exports` 告诉 Node 和 TypeScript 从 `dist` 加载编译结果。`prepare` 在安装依赖时生成文案并编译，这样命令行才能接着构建。

### apps/desktop

`private` 为真，窗口程序不通过 npm 发布。`scripts.dev` 在开发时打开窗口。给别人用的是编译出的 `winreloc-app.exe`。
