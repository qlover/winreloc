import {
  CLI_DETAIL_SYNTAX,
  CLI_DUPLICATE_INDEX,
  CLI_MIXED_SELECTION,
  CLI_NO_INDEX,
  CLI_SELECTION_SYNTAX,
} from '@winreloc/core'
import { MessageCatalog } from '@winreloc/core'
import { SelectionKind, type SelectionActionType } from '@winreloc/core'

/**
 * 解析向导里的一行选择。
 * 回车是默认，正号是只迁这些，负号是从默认里去掉。
 */
export class SelectionParser {
  public constructor(protected readonly messages: MessageCatalog = new MessageCatalog()) {}

  public parse(input: string, itemCount: number): SelectionActionType {
    const trimmed = input.trim()
    if (trimmed === '') {
      return { kind: SelectionKind.acceptDefault, indexes: [], message: null }
    }
    const lower = trimmed.toLowerCase()
    if (lower === 'all') {
      return { kind: SelectionKind.all, indexes: [], message: null }
    }
    if (lower === 'more') {
      return { kind: SelectionKind.more, indexes: [], message: null }
    }
    if (lower === 'path') {
      return { kind: SelectionKind.path, indexes: [], message: null }
    }
    const detail = /^\?\s*(\d+)$/.exec(trimmed)
    if (detail) {
      const index = Number(detail[1])
      if (!this.inRange(index, itemCount)) {
        return { kind: SelectionKind.invalid, indexes: [], message: this.messages.text(CLI_NO_INDEX, { index }) }
      }
      return { kind: SelectionKind.detail, indexes: [index], message: null }
    }
    if (trimmed === '?') {
      return { kind: SelectionKind.invalid, indexes: [], message: this.messages.text(CLI_DETAIL_SYNTAX) }
    }
    const tokens = trimmed.split(/[,，]/).map((token) => token.trim()).filter((token) => token !== '')
    if (tokens.length === 0 || tokens.some((token) => !/^-?\d+$/.test(token))) {
      return { kind: SelectionKind.invalid, indexes: [], message: this.messages.text(CLI_SELECTION_SYNTAX) }
    }
    const negative = tokens.every((token) => token.startsWith('-'))
    const positive = tokens.every((token) => !token.startsWith('-'))
    if (!negative && !positive) {
      return { kind: SelectionKind.invalid, indexes: [], message: this.messages.text(CLI_MIXED_SELECTION) }
    }
    const indexes = tokens.map((token) => Math.abs(Number(token)))
    const missing = indexes.find((index) => !this.inRange(index, itemCount))
    if (missing !== undefined) {
      return { kind: SelectionKind.invalid, indexes: [], message: this.messages.text(CLI_NO_INDEX, { index: missing }) }
    }
    if (new Set(indexes).size !== indexes.length) {
      return { kind: SelectionKind.invalid, indexes: [], message: this.messages.text(CLI_DUPLICATE_INDEX) }
    }
    return {
      kind: negative ? SelectionKind.exclude : SelectionKind.explicit,
      indexes,
      message: null,
    }
  }

  protected inRange(index: number, itemCount: number): boolean {
    return Number.isInteger(index) && index >= 1 && index <= itemCount
  }
}
