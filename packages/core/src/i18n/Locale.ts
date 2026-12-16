export const Locale = {
  zh: 'zh',
  en: 'en',
} as const

export type LocaleType = (typeof Locale)[keyof typeof Locale]

/**
 * 把 --lang 的值收成 zh 或 en。认不出就返回 null。
 */
export function parseLocale(raw: string): LocaleType | null {
  const value = raw.trim().toLowerCase()
  if (value === Locale.zh || value === 'zh-cn' || value === 'cn') {
    return Locale.zh
  }
  if (value === Locale.en || value === 'en-us') {
    return Locale.en
  }
  return null
}
