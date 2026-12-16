import { execFile } from 'node:child_process'

import type { DriveInfoType } from '../RelocateTypes'
import type { DriveQueryInterface } from './FileSystemGatewayInterface'

interface LogicalDiskRow {
  readonly DeviceID?: string
  readonly DriveType?: number
  readonly FreeSpace?: number | string | null
  readonly FileSystem?: string | null
}

/**
 * 只列出本地固定磁盘。
 * Node 的 fs 看不到驱动器类型，逐个盘符试探又会在断开的网络盘上卡住，所以这里问一次 WMI。
 */
export class NodeDriveQuery implements DriveQueryInterface {
  public async listFixedDrives(): Promise<readonly DriveInfoType[]> {
    const script = [
      '[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false',
      '$OutputEncoding = [Console]::OutputEncoding',
      'Get-CimInstance -ClassName Win32_LogicalDisk | Select-Object DeviceID, DriveType, FreeSpace, FileSystem | ConvertTo-Json -Compress',
    ].join('; ')
    const text = await this.execPowerShell(script)
    return this.parse(text)
  }

  protected parse(text: string): readonly DriveInfoType[] {
    const trimmed = text.trim()
    if (trimmed === '') {
      return []
    }
    const parsed: unknown = JSON.parse(trimmed)
    const rows = (Array.isArray(parsed) ? parsed : [parsed]) as LogicalDiskRow[]
    const drives: DriveInfoType[] = []
    for (const row of rows) {
      if (row.DriveType !== 3 || typeof row.DeviceID !== 'string') {
        continue
      }
      const letter = row.DeviceID.replace(':', '').toUpperCase()
      if (!/^[A-Z]$/.test(letter)) {
        continue
      }
      const freeRaw = row.FreeSpace ?? 0
      const freeBytes = typeof freeRaw === 'number' ? freeRaw : Number(freeRaw)
      drives.push({
        letter,
        freeBytes: Number.isFinite(freeBytes) ? freeBytes : 0,
        fileSystem: row.FileSystem ?? '',
      })
    }
    drives.sort((left, right) => left.letter.localeCompare(right.letter))
    return drives
  }

  protected execPowerShell(script: string): Promise<string> {
    return new Promise((resolve, reject) => {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', script],
        { windowsHide: true, timeout: 20000, maxBuffer: 1024 * 1024, encoding: 'buffer' },
        (error, stdout) => {
          if (error) {
            reject(error)
            return
          }
          const buffer = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout)
          const utf16 = buffer.length >= 2 && buffer[1] === 0
          const text = utf16 ? buffer.toString('utf16le') : buffer.toString('utf8')
          resolve(text.replace(/^\uFEFF/, ''))
        },
      )
    })
  }
}
