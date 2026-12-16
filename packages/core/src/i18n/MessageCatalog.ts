import { RelocateError } from '../RelocateError'
import { catalogMessages } from './generated/CatalogMessages'
import { Locale, type LocaleType } from './Locale'

export type MessageValues = Readonly<Record<string, string | number>>

/**
 * 按当前语言取出 ts2locales 生成的文案，并替换 {name} 占位。
 * 默认中文。调用 use 之后，同一实例上的界面和错误一起换语言。
 */
export class MessageCatalog {
  public constructor(protected locale: LocaleType = Locale.zh) {}

  public use(locale: LocaleType): void {
    this.locale = locale
  }

  public text(key: string, values: MessageValues = {}): string {
    const table = catalogMessages[this.locale]
    const template = table[key as keyof typeof table] ?? key
    return template.replace(/\{(\w+)\}/g, (match, name: string) => {
      const value = values[name]
      return value === undefined ? match : String(value)
    })
  }

  public errorText(error: unknown): string {
    if (error instanceof RelocateError && error.messageId !== null) {
      return this.text(error.messageId, error.messageValues)
    }
    const detail = error instanceof Error ? error.message : String(error)
    return this.text('error:unexpected', { detail })
  }
}

export function createRelocateError(
  code: RelocateError['code'],
  messageId: string,
  messageValues: MessageValues = {},
): RelocateError {
  const message = new MessageCatalog(Locale.zh).text(messageId, messageValues)
  return new RelocateError(code, message, messageId, messageValues)
}
