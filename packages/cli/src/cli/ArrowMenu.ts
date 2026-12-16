import { MenuKey, moveIndex, parseMenuKey } from './MenuKeyUtil'
import type { SelectItemType } from './PromptServiceInterface'

/**
 * 在终端里用上下键选一项。
 * 只在 TTY 的 raw 模式下读按键，结束时恢复光标和输入模式。
 */
export class ArrowMenu {
  public constructor(
    protected readonly input: NodeJS.ReadStream,
    protected readonly output: NodeJS.WriteStream,
  ) {}

  public pick(
    title: string,
    items: readonly SelectItemType[],
    initialIndex = 0,
    hint = '↑↓ 选择，回车确认',
  ): Promise<string | null> {
    if (items.length === 0) {
      return Promise.resolve(null)
    }
    let index = Math.min(Math.max(initialIndex, 0), items.length - 1)
    let pending = ''
    return new Promise((resolve) => {
      const finish = (value: string | null): void => {
        this.input.off('data', onData)
        this.output.write('\x1b[?25h')
        if (this.input.isTTY && this.input.isRaw) {
          this.input.setRawMode(false)
        }
        resolve(value)
      }
      const onData = (chunk: Buffer | string): void => {
        pending += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk
        if (pending === '\u001b' || pending === '\u001b[' || pending === '\u001bO') {
          return
        }
        const key = parseMenuKey(pending)
        pending = ''
        if (key === MenuKey.up || key === MenuKey.down) {
          index = moveIndex(index, key, items.length)
          this.paint(title, items, index, false, hint)
          return
        }
        if (key === MenuKey.enter) {
          const chosen = items[index]
          finish(chosen ? chosen.value : null)
          return
        }
        if (key === MenuKey.abort) {
          finish(null)
        }
      }
      this.input.setRawMode(true)
      this.input.resume()
      this.output.write('\x1b[?25l')
      this.paint(title, items, index, true, hint)
      this.input.on('data', onData)
    })
  }

  protected paint(
    title: string,
    items: readonly SelectItemType[],
    index: number,
    first: boolean,
    hint: string,
  ): void {
    const lines = [
      title,
      hint,
      ...items.map((item, itemIndex) => `${itemIndex === index ? '>' : ' '} ${item.label}`),
    ]
    let text = first ? '' : `\x1b[${lines.length}A`
    for (const line of lines) {
      text += `\x1b[2K${line}\n`
    }
    this.output.write(text)
  }
}
