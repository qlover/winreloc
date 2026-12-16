import type { TextOutputInterface } from './TextOutputInterface'

/**
 * 终端输出。同一行进度用回车覆盖，下一条正式输出前先换行。
 */
export class ConsoleTextOutput implements TextOutputInterface {
  protected inline = false

  public writeLine(text: string): void {
    if (this.inline) {
      process.stdout.write('\n')
      this.inline = false
    }
    if (text.length > 0) {
      process.stdout.write(`${text}\n`)
    }
  }

  public writeInline(text: string): void {
    process.stdout.write(`\r\x1b[2K${text}`)
    this.inline = true
  }
}
