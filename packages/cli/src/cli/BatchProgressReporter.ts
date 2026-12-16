import { renderProgress } from '@winreloc/core'
import { CLI_COPYING, CLI_LIST_SEPARATOR, CLI_MEASURING } from '@winreloc/core'
import { MessageCatalog } from '@winreloc/core'
import type { ProgressReporterInterface } from '@winreloc/core'
import type { TextOutputInterface } from './TextOutputInterface'

interface ProgressSlot {
  copied: number
  total: number
}

/**
 * 把多个目录的复制进度合成一行。
 * 阶段文字留给每个目录完成时单独写出，避免几路进度互相刷掉。
 */
export class BatchProgressReporter {
  protected readonly slots = new Map<string, ProgressSlot>()
  protected readonly active: string[] = []
  protected lastPaintAt = 0

  public constructor(
    protected readonly output: TextOutputInterface,
    protected readonly messages: MessageCatalog,
  ) {}

  public reporterFor(name: string): ProgressReporterInterface {
    return {
      onProgress: (copiedBytes, totalBytes) => {
        this.record(name, copiedBytes, totalBytes)
      },
      onPhase: () => {},
    }
  }

  public noteActive(name: string): void {
    if (!this.active.includes(name)) {
      this.active.push(name)
    }
    if (!this.slots.has(name)) {
      this.slots.set(name, { copied: 0, total: 0 })
    }
    this.paint(true)
  }

  public noteFinished(name: string): void {
    const slot = this.slots.get(name)
    if (slot && slot.total > 0) {
      slot.copied = Math.max(slot.copied, slot.total)
    }
    const index = this.active.indexOf(name)
    if (index >= 0) {
      this.active.splice(index, 1)
    }
    this.paint(true)
  }

  protected record(name: string, copiedBytes: number, totalBytes: number): void {
    const previous = this.slots.get(name) ?? { copied: 0, total: 0 }
    const total = totalBytes < 0 ? previous.total : totalBytes
    this.slots.set(name, { copied: Math.max(0, copiedBytes), total })
    this.paint(false)
  }

  protected paint(force: boolean): void {
    const now = Date.now()
    if (!force && now - this.lastPaintAt < 200) {
      return
    }
    this.lastPaintAt = now
    let copied = 0
    let total = 0
    for (const slot of this.slots.values()) {
      copied += Math.max(0, slot.copied)
      total += Math.max(0, slot.total)
    }
    const label = this.active.join(this.messages.text(CLI_LIST_SEPARATOR))
    this.output.writeInline(renderProgress(
      copied,
      total,
      label,
      this.messages.text(CLI_MEASURING),
      this.messages.text(CLI_COPYING),
    ))
  }
}
