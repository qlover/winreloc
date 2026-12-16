import {
  CLI_APP_BROWSER,
  CLI_APP_CACHE,
  CLI_APP_CURSOR,
  CLI_APP_DOCKER,
  CLI_APP_DOCUMENTS,
  CLI_APP_MAVEN,
  CLI_APP_NPM,
  CLI_APP_NUGET,
  CLI_APP_OLLAMA,
  CLI_APP_VSCODE,
  CLI_CLOSE_INTRO,
  CLI_CLOSE_LINE,
  CLI_CLOSE_OTHER,
  CLI_DO_NOT_TOUCH,
} from '@winreloc/core'
import { MessageCatalog } from '@winreloc/core'

const PROGRAM_BY_DIRECTORY: Readonly<Record<string, string>> = {
  '.ollama': CLI_APP_OLLAMA,
  '.vscode': CLI_APP_VSCODE,
  '.vscode-shared': CLI_APP_VSCODE,
  '.cursor': CLI_APP_CURSOR,
  '.docker': CLI_APP_DOCKER,
  '.m2': CLI_APP_MAVEN,
  '.npm': CLI_APP_NPM,
  '.nuget': CLI_APP_NUGET,
  '.cache': CLI_APP_CACHE,
  downloads: CLI_APP_BROWSER,
  documents: CLI_APP_DOCUMENTS,
}

/**
 * 开始前要退出的程序。目录名能对上就点名，对不上也提醒先关掉占用文件的程序。
 */
export function closeProgramText(
  directoryNames: readonly string[],
  messages: MessageCatalog = new MessageCatalog(),
): string {
  const lines = [messages.text(CLI_CLOSE_INTRO)]
  const seen = new Set<string>()
  for (const name of directoryNames) {
    const programKey = PROGRAM_BY_DIRECTORY[name.toLowerCase()]
    if (!programKey || seen.has(programKey)) {
      continue
    }
    seen.add(programKey)
    lines.push(messages.text(CLI_CLOSE_LINE, { name, program: messages.text(programKey) }))
  }
  lines.push(messages.text(CLI_CLOSE_OTHER))
  return lines.join('\n')
}

/**
 * 迁移已经开始后的提醒。源目录和目标目录在结束前都不能改。
 */
export function doNotTouchText(
  paths: readonly string[],
  messages: MessageCatalog = new MessageCatalog(),
): string {
  const unique = [...new Set(paths)]
  return [
    messages.text(CLI_DO_NOT_TOUCH),
    ...unique.map((item) => `  ${item}`),
  ].join('\n')
}
