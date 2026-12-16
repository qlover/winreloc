import type { TextOutputInterface } from '../src/cli/TextOutputInterface'

export class MemoryTextOutput implements TextOutputInterface {
  public readonly lines: string[] = []
  public readonly frames: string[] = []

  public writeLine(text: string): void {
    this.lines.push(text)
  }

  public writeInline(text: string): void {
    this.frames.push(text)
  }

  public text(): string {
    return this.lines.join('\n')
  }
}
