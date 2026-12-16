import {
  CLI_HELP_DIRECT,
  CLI_HELP_EXAMPLES,
  CLI_HELP_NOTE_COPY,
  CLI_HELP_NOTE_JUNCTION,
  CLI_HELP_NOTE_SAME,
  CLI_HELP_NOTE_SENSITIVE,
  CLI_HELP_NOTES,
  CLI_HELP_OMIT,
  CLI_HELP_OPT_DRY,
  CLI_HELP_OPT_HELP,
  CLI_HELP_OPT_JOBS,
  CLI_HELP_OPT_LANG,
  CLI_HELP_OPT_VERSION,
  CLI_HELP_OPT_YES,
  CLI_HELP_OPTIONS,
  CLI_HELP_SUMMARY,
  CLI_HELP_USAGE,
  CLI_HELP_WIZARD,
} from '@winreloc/core'
import type { MessageCatalog } from '@winreloc/core'

/**
 * 把帮助页的各行按当前语言拼起来。
 * 示例命令两种语言相同，不进语言包。
 */
export function buildHelpText(messages: MessageCatalog): string {
  return [
    messages.text(CLI_HELP_SUMMARY),
    '',
    messages.text(CLI_HELP_USAGE),
    messages.text(CLI_HELP_WIZARD),
    messages.text(CLI_HELP_DIRECT),
    messages.text(CLI_HELP_OMIT),
    '',
    messages.text(CLI_HELP_EXAMPLES),
    '  winreloc .ollama d:',
    '  winreloc .ollama d:\\Users\\Administrator\\.ollama',
    '  winreloc .ollama d: --dry-run',
    '  winreloc .ollama d: --yes',
    '  winreloc AppData\\Local\\Programs d:',
    '  winreloc --lang en',
    '',
    messages.text(CLI_HELP_OPTIONS),
    messages.text(CLI_HELP_OPT_DRY),
    messages.text(CLI_HELP_OPT_YES),
    messages.text(CLI_HELP_OPT_JOBS),
    messages.text(CLI_HELP_OPT_LANG),
    messages.text(CLI_HELP_OPT_HELP),
    messages.text(CLI_HELP_OPT_VERSION),
    '',
    messages.text(CLI_HELP_NOTES),
    messages.text(CLI_HELP_NOTE_COPY),
    messages.text(CLI_HELP_NOTE_JUNCTION),
    messages.text(CLI_HELP_NOTE_SAME),
    messages.text(CLI_HELP_NOTE_SENSITIVE),
  ].join('\n')
}
