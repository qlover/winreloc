const NAME_MARK = '…'

export function displayWidth(text: string): number {
  let width = 0
  for (const char of text) {
    width += charWidth(char.codePointAt(0) ?? 0)
  }
  return width
}

export function padDisplay(text: string, width: number, align: 'start' | 'end' = 'start'): string {
  const gap = Math.max(0, width - displayWidth(text))
  const spaces = ' '.repeat(gap)
  return align === 'end' ? `${spaces}${text}` : `${text}${spaces}`
}

export function clipDisplay(text: string, width: number): string {
  if (displayWidth(text) <= width) {
    return text
  }
  const limit = Math.max(1, width - displayWidth(NAME_MARK))
  let kept = ''
  let used = 0
  for (const char of text) {
    const next = charWidth(char.codePointAt(0) ?? 0)
    if (used + next > limit) {
      break
    }
    kept += char
    used += next
  }
  return `${kept}${NAME_MARK}`
}

function charWidth(code: number): number {
  if (code >= 0xfe00 && code <= 0xfe0f) {
    return 0
  }
  if (
    (code >= 0x1100 && code <= 0x115f)
    || (code >= 0x2e80 && code <= 0xa4cf)
    || (code >= 0xac00 && code <= 0xd7a3)
    || (code >= 0xf900 && code <= 0xfaff)
    || (code >= 0xfe10 && code <= 0xfe19)
    || (code >= 0xfe30 && code <= 0xfe6f)
    || (code >= 0xff00 && code <= 0xff60)
    || (code >= 0xffe0 && code <= 0xffe6)
    || (code >= 0x1f300 && code <= 0x1f64f)
    || (code >= 0x20000 && code <= 0x3fffd)
  ) {
    return 2
  }
  return 1
}
