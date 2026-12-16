import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { RELOCATE_CONFIG } from '../RelocateConfig'
import { systemErrorCode } from '../SystemErrorUtil'
import type { FileStatType, LinkTypeType } from '../RelocateTypes'
import { normalizePath } from '../PathUtil'
import type { FileSystemGatewayInterface } from './FileSystemGatewayInterface'

/**
 * Node 内置文件系统的 Windows 实现。
 * 长路径才加 `\\?\` 前缀；junction 的目标保持普通绝对路径，避免部分程序无法进入。
 */
export class NodeFileSystemGateway implements FileSystemGatewayInterface {
  public async lstat(targetPath: string): Promise<FileStatType> {
    const stat = await fs.promises.lstat(this.toFsPath(targetPath))
    return {
      directory: stat.isDirectory(),
      symbolicLink: stat.isSymbolicLink(),
      sizeBytes: stat.isSymbolicLink() ? 0 : stat.size,
      volumeId: stat.dev,
    }
  }

  public async readdir(targetPath: string): Promise<readonly string[]> {
    return fs.promises.readdir(this.toFsPath(targetPath))
  }

  public async mkdir(targetPath: string): Promise<void> {
    await fs.promises.mkdir(this.toFsPath(targetPath), { recursive: true })
  }

  public async copyFile(
    sourcePath: string,
    targetPath: string,
    onChunk: (chunkBytes: number) => void,
  ): Promise<void> {
    const source = this.toFsPath(sourcePath)
    const target = this.toFsPath(targetPath)
    const stat = await fs.promises.lstat(source)
    if (stat.size <= RELOCATE_CONFIG.smallFileBytes) {
      await fs.promises.copyFile(source, target)
      onChunk(stat.size)
      return
    }
    const sourceHandle = await fs.promises.open(source, 'r')
    const targetHandle = await fs.promises.open(target, 'w')
    try {
      const buffer = Buffer.alloc(RELOCATE_CONFIG.copyBufferBytes)
      let position = 0
      while (position < stat.size) {
        const read = await sourceHandle.read(buffer, 0, buffer.length, position)
        if (read.bytesRead === 0) {
          break
        }
        await targetHandle.write(buffer, 0, read.bytesRead)
        position += read.bytesRead
        onChunk(read.bytesRead)
      }
    } finally {
      await sourceHandle.close()
      await targetHandle.close()
    }
  }

  public async readBytes(targetPath: string): Promise<Buffer> {
    return fs.promises.readFile(this.toFsPath(targetPath))
  }

  public async writeBytes(targetPath: string, data: Buffer): Promise<void> {
    await fs.promises.mkdir(this.toFsPath(path.win32.dirname(normalizePath(targetPath))), { recursive: true })
    await fs.promises.writeFile(this.toFsPath(targetPath), data)
  }

  public async rename(sourcePath: string, targetPath: string): Promise<void> {
    await fs.promises.rename(this.toFsPath(sourcePath), this.toFsPath(targetPath))
  }

  public async unlink(targetPath: string): Promise<void> {
    await fs.promises.unlink(this.toFsPath(targetPath))
  }

  public async rmdir(targetPath: string): Promise<void> {
    await fs.promises.rmdir(this.toFsPath(targetPath))
  }

  public async symlink(target: string, linkPath: string, linkType: LinkTypeType): Promise<void> {
    await fs.promises.symlink(target, this.toFsPath(linkPath), linkType)
  }

  public async readlink(targetPath: string): Promise<string> {
    return fs.promises.readlink(this.toFsPath(targetPath))
  }

  public async freeBytes(targetPath: string): Promise<number> {
    const existing = await this.nearestExisting(targetPath)
    const stat = await fs.promises.statfs(this.toFsPath(existing))
    return stat.bavail * stat.bsize
  }

  public async volumeId(targetPath: string): Promise<number> {
    const existing = await this.nearestExisting(targetPath)
    const stat = await fs.promises.lstat(this.toFsPath(existing))
    return stat.dev
  }

  public async getAttributesBatch(
    targetPaths: readonly string[],
  ): Promise<Readonly<Record<string, readonly string[]>>> {
    if (targetPaths.length === 0) {
      return {}
    }
    const listed = targetPaths.map((item) => this.powershellQuote(normalizePath(item))).join(',')
    const script = [
      '[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false',
      '$OutputEncoding = [Console]::OutputEncoding',
      `$paths = @(${listed})`,
      '$rows = foreach ($p in $paths) {',
      '  try {',
      '    $item = Get-Item -Force -LiteralPath $p',
      '    [PSCustomObject]@{ Path = $p; Attributes = [string]$item.Attributes }',
      '  } catch {',
      '    [PSCustomObject]@{ Path = $p; Attributes = "" }',
      '  }',
      '}',
      '$rows | ConvertTo-Json -Compress',
    ].join('; ')
    const text = await this.execPowerShell(script)
    return this.parseAttributes(targetPaths, text)
  }

  public async makeWritable(targetPath: string): Promise<void> {
    await fs.promises.chmod(this.toFsPath(targetPath), 0o666)
  }

  protected toFsPath(targetPath: string): string {
    const full = normalizePath(targetPath)
    if (full.startsWith('\\\\?\\')) {
      return full
    }
    if (full.length < 240) {
      return full
    }
    if (full.startsWith('\\\\')) {
      return `\\\\?\\UNC\\${full.slice(2)}`
    }
    return `\\\\?\\${full}`
  }

  protected async nearestExisting(targetPath: string): Promise<string> {
    let current = normalizePath(targetPath)
    for (let depth = 0; depth < 64; depth += 1) {
      try {
        await fs.promises.lstat(this.toFsPath(current))
        return current
      } catch (error) {
        if (systemErrorCode(error) !== 'ENOENT') {
          throw error
        }
        const parent = path.win32.dirname(current)
        if (parent === current) {
          throw error
        }
        current = parent
      }
    }
    return current
  }

  protected powershellQuote(value: string): string {
    return `'${value.replace(/'/g, "''")}'`
  }

  protected parseAttributes(
    targetPaths: readonly string[],
    text: string,
  ): Readonly<Record<string, readonly string[]>> {
    const trimmed = text.trim()
    if (trimmed === '') {
      return {}
    }
    const parsed: unknown = JSON.parse(trimmed)
    const rows = Array.isArray(parsed) ? parsed : [parsed]
    const result: Record<string, readonly string[]> = {}
    rows.forEach((row, index) => {
      const record = row as { Attributes?: unknown }
      const raw = typeof record.Attributes === 'string' ? record.Attributes : ''
      const attributes = raw.split(',').map((item) => item.trim()).filter((item) => item !== '')
      const key = targetPaths[index]
      if (key !== undefined) {
        result[key] = attributes
      }
    })
    return result
  }

  protected execPowerShell(script: string): Promise<string> {
    return new Promise((resolve, reject) => {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', script],
        { windowsHide: true, timeout: 20000, maxBuffer: 8 * 1024 * 1024, encoding: 'buffer' },
        (error, stdout) => {
          if (error) {
            reject(error)
            return
          }
          resolve(this.decodePowerShell(stdout))
        },
      )
    })
  }

  protected decodePowerShell(stdout: string | Buffer): string {
    const buffer = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout)
    const utf16 = buffer.length >= 2 && buffer[1] === 0
    const text = utf16 ? buffer.toString('utf16le') : buffer.toString('utf8')
    return text.replace(/^\uFEFF/, '')
  }
}
