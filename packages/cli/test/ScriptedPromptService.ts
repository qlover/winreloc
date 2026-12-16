import type { PromptServiceInterface, SelectItemType } from '../src/cli/PromptServiceInterface'

export class ScriptedPromptService implements PromptServiceInterface {
  public readonly questions: string[] = []
  protected index = 0

  public constructor(protected readonly answers: readonly string[]) {}

  public async question(text: string): Promise<string> {
    this.questions.push(text)
    return this.take(text)
  }

  public async select(title: string, items: readonly SelectItemType[]): Promise<string | null> {
    this.questions.push(title)
    const answer = this.take(title)
    if (answer.toLowerCase() === 'cancel') {
      return null
    }
    const found = items.find((item) => item.value.toLowerCase() === answer.toLowerCase())
    if (!found) {
      throw new Error(`预设选择无法匹配：${answer}`)
    }
    return found.value
  }

  public close(): void {}

  protected take(prompt: string): string {
    const answer = this.answers[this.index]
    this.index += 1
    if (answer === undefined) {
      throw new Error(`没有更多预设回答：${prompt}`)
    }
    return answer
  }
}
