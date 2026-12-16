export const MenuKey = {
  up: 'up',
  down: 'down',
  enter: 'enter',
  abort: 'abort',
} as const

export type MenuKeyType = (typeof MenuKey)[keyof typeof MenuKey]

/**
 * 识别方向键和回车。
 * Windows 终端在 raw 模式下会给出 ESC [ A / ESC [ B。
 */
export function parseMenuKey(input: string): MenuKeyType | null {
  const value = input.replace('\r\n', '\r')
  if (value === '\u001b[A' || value === '\u001bOA') {
    return MenuKey.up
  }
  if (value === '\u001b[B' || value === '\u001bOB') {
    return MenuKey.down
  }
  if (value === '\r' || value === '\n') {
    return MenuKey.enter
  }
  if (value === '\u0003') {
    return MenuKey.abort
  }
  return null
}

export function moveIndex(current: number, key: typeof MenuKey.up | typeof MenuKey.down, count: number): number {
  if (count <= 0) {
    return 0
  }
  if (key === MenuKey.up) {
    return (current - 1 + count) % count
  }
  return (current + 1) % count
}
