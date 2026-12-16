import { createInterface, type Interface } from 'node:readline/promises'

import { CLI_ARROW_HINT, CLI_NO_SUCH_NUMBER, CLI_NUMBER_PROMPT } from '@winreloc/core'
import { MessageCatalog } from '@winreloc/core'
import { ArrowMenu } from './ArrowMenu'
import type { PromptServiceInterface, SelectItemType } from './PromptServiceInterface'

/**
 * 第一次提问时才打开 readline，避免 --help 把进程挂住。
 */
export class NodePromptService implements PromptServiceInterface {
  protected reader: Interface | null = null

  public constructor(protected readonly messages: MessageCatalog = new MessageCatalog()) {}

  public async question(text: string): Promise<string> {
    this.reader ??= createInterface({ input: process.stdin, output: process.stdout })
    const answer = await this.reader.question(text)
    return answer.trim()
  }

  public async select(title: string, items: readonly SelectItemType[], initialIndex = 0): Promise<string | null> {
    this.close()
    if (items.length === 0) {
      return null
    }
    if (process.stdin.isTTY !== true) {
      return this.selectByNumber(title, items)
    }
    return new ArrowMenu(process.stdin, process.stdout).pick(
      title,
      items,
      initialIndex,
      this.messages.text(CLI_ARROW_HINT),
    )
  }

  public close(): void {
    this.reader?.close()
    this.reader = null
  }

  protected async selectByNumber(title: string, items: readonly SelectItemType[]): Promise<string | null> {
    process.stdout.write(`${title}\n`)
    items.forEach((item, index) => {
      process.stdout.write(`  ${index + 1}  ${item.label}\n`)
    })
    while (true) {
      const answer = await this.question(this.messages.text(CLI_NUMBER_PROMPT))
      if (answer.toLowerCase() === 'n') {
        return null
      }
      const index = Number(answer) - 1
      const item = items[index]
      if (item) {
        return item.value
      }
      process.stdout.write(`${this.messages.text(CLI_NO_SUCH_NUMBER)}\n`)
    }
  }
}
