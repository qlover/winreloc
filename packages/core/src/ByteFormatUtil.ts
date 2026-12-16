/**
 * 把字节数写成终端里的短尺寸，并画出复制进度。
 */
export function formatBytes(bytes: number): string {
  const safe = Math.max(0, Math.floor(bytes))
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = safe
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  if (unitIndex === 0) {
    return `${value} B`
  }
  const rounded = value.toFixed(1)
  const text = rounded.endsWith('.0') ? rounded.slice(0, -2) : rounded
  return `${text} ${units[unitIndex]}`
}

export function shortenLabel(label: string, maxLength = 48): string {
  if (label.length <= maxLength) {
    return label
  }
  const head = Math.ceil((maxLength - 1) / 2)
  const tail = Math.floor((maxLength - 1) / 2)
  return `${label.slice(0, head)}…${label.slice(label.length - tail)}`
}

export function renderProgress(
  copiedBytes: number,
  totalBytes: number,
  label?: string,
  measuring = '正在统计...',
  copying = '复制中...',
): string {
  const name = label ? `  ${shortenLabel(label)}` : ''
  if (totalBytes < 0) {
    return `${measuring} ${formatBytes(Math.max(0, copiedBytes))}${name}`
  }
  const ratio = totalBytes <= 0 ? 1 : Math.max(0, Math.min(1, copiedBytes / totalBytes))
  const width = 20
  const filled = Math.round(ratio * width)
  const bar = `${'█'.repeat(filled)}${'░'.repeat(width - filled)}`
  const percent = Math.round(ratio * 100)
  const total = totalBytes <= 0 ? formatBytes(copiedBytes) : formatBytes(totalBytes)
  return `${copying} ${bar} ${percent}%  ${formatBytes(copiedBytes)} / ${total}${name}`
}
