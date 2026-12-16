import path from 'node:path'

/**
 * 把用户输入收成稳定的 Windows 绝对路径。
 * `d:` 在 Win32 里表示 D 盘当前目录，这里固定成 `D:\`，避免把当前工作目录当成目标。
 */
export function normalizePath(targetPath: string): string {
  let value = targetPath.trim().replace(/\//g, '\\')
  if (value.startsWith('\\\\?\\UNC\\')) {
    value = `\\\\${value.slice('\\\\?\\UNC\\'.length)}`
  } else if (value.startsWith('\\\\?\\')) {
    value = value.slice('\\\\?\\'.length)
  }
  if (/^[a-zA-Z]:$/.test(value)) {
    return `${value[0].toUpperCase()}:\\`
  }
  let normalized = path.win32.normalize(value)
  if (/^[a-zA-Z]:$/.test(normalized)) {
    return `${normalized[0].toUpperCase()}:\\`
  }
  if (/^[a-zA-Z]:/.test(normalized)) {
    normalized = `${normalized[0].toUpperCase()}${normalized.slice(1)}`
  }
  if (!/^[a-zA-Z]:\\$/.test(normalized)) {
    normalized = normalized.replace(/\\+$/g, '')
  }
  return normalized
}

export function driveLetter(targetPath: string): string | null {
  const match = /^([a-zA-Z]):/.exec(normalizePath(targetPath))
  return match ? match[1].toUpperCase() : null
}

export function samePath(left: string, right: string): boolean {
  return normalizePath(left).toLowerCase() === normalizePath(right).toLowerCase()
}

/**
 * child 等于 parent，或位于 parent 里面。
 * 用来拦住“把目录搬进自己”以及“当前目录就在被搬的树里”。
 */
export function isSameOrInside(parentPath: string, childPath: string): boolean {
  const parent = normalizePath(parentPath).toLowerCase()
  const child = normalizePath(childPath).toLowerCase()
  const relative = path.win32.relative(parent, child)
  if (relative === '') {
    return true
  }
  return !relative.startsWith('..') && !path.win32.isAbsolute(relative)
}
