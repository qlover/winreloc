import path from 'node:path'

import { systemError } from '@winreloc/core'
import type { DriveQueryInterface, FileSystemGatewayInterface } from '@winreloc/core'
import { LinkType, type DriveInfoType, type FileStatType, type LinkTypeType } from '@winreloc/core'
import { driveLetter, normalizePath } from '@winreloc/core'

interface MemFile {
  kind: 'file'
  data: Buffer
  writable: boolean
}

interface MemDir {
  kind: 'dir'
  entries: Map<string, { name: string; node: MemNode }>
}

interface MemLink {
  kind: 'link'
  target: string
  linkType: LinkTypeType
}

type MemNode = MemFile | MemDir | MemLink

interface MemDrive {
  dev: number
  freeBytes: number
  root: MemDir
}

/**
 * 内存里的 Windows 盘。
 * 复制时遇到链接只保存链接本身；可用空间只被 copyFile 扣减。
 */
export class MemoryFileSystemGateway implements FileSystemGatewayInterface, DriveQueryInterface {
  protected readonly drives = new Map<string, MemDrive>()
  protected readonly attributes = new Map<string, readonly string[]>()
  protected readonly failCopyNames = new Set<string>()
  protected nextDev = 1
  public copyHoldMs = 0
  public maxInflightCopies = 0
  protected inflightCopies = 0

  public addDir(targetPath: string): void {
    this.mkdirSync(targetPath)
  }

  public addFile(targetPath: string, content: string | Buffer): void {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content)
    this.mkdirSync(path.win32.dirname(normalizePath(targetPath)))
    const parent = this.parentOf(targetPath)
    this.put(parent.dir, parent.name, { kind: 'file', data, writable: true })
  }

  public addLink(targetPath: string, linkTarget: string, linkType: LinkTypeType = LinkType.junction): void {
    this.mkdirSync(path.win32.dirname(normalizePath(targetPath)))
    const parent = this.parentOf(targetPath)
    this.put(parent.dir, parent.name, { kind: 'link', target: normalizePath(linkTarget), linkType })
  }

  public setFreeBytes(letter: string, bytes: number): void {
    this.ensureDrive(letter).freeBytes = bytes
  }

  public setAttributes(targetPath: string, values: readonly string[]): void {
    this.attributes.set(normalizePath(targetPath).toLowerCase(), values)
  }

  public failCopyOf(name: string): void {
    this.failCopyNames.add(name.toLowerCase())
  }

  public kindOf(targetPath: string): 'file' | 'dir' | 'link' | 'missing' {
    try {
      return this.resolve(targetPath).kind
    } catch (error) {
      if (this.isCode(error, 'ENOENT')) {
        return 'missing'
      }
      throw error
    }
  }

  public linkTargetOf(targetPath: string): string {
    const node = this.resolve(targetPath)
    if (node.kind !== 'link') {
      throw systemError('EINVAL', targetPath)
    }
    return node.target
  }

  public fileText(targetPath: string): string {
    const node = this.resolve(targetPath)
    if (node.kind !== 'file') {
      throw systemError('EISDIR', targetPath)
    }
    return node.data.toString('utf8')
  }

  public async lstat(targetPath: string): Promise<FileStatType> {
    const node = this.resolve(targetPath)
    const letter = this.letterOf(targetPath)
    const volumeId = this.requireDrive(letter).dev
    if (node.kind === 'dir') {
      return { directory: true, symbolicLink: false, sizeBytes: 0, volumeId }
    }
    if (node.kind === 'link') {
      return { directory: false, symbolicLink: true, sizeBytes: 0, volumeId }
    }
    return { directory: false, symbolicLink: false, sizeBytes: node.data.length, volumeId }
  }

  public async readdir(targetPath: string): Promise<readonly string[]> {
    const node = this.resolve(targetPath)
    if (node.kind !== 'dir') {
      throw systemError('ENOTDIR', targetPath)
    }
    return [...node.entries.values()].map((entry) => entry.name)
  }

  public async mkdir(targetPath: string): Promise<void> {
    this.mkdirSync(targetPath)
  }

  public async copyFile(
    sourcePath: string,
    targetPath: string,
    onChunk: (chunkBytes: number) => void,
  ): Promise<void> {
    this.inflightCopies += 1
    this.maxInflightCopies = Math.max(this.maxInflightCopies, this.inflightCopies)
    try {
      if (this.copyHoldMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, this.copyHoldMs))
      }
      await this.writeCopy(sourcePath, targetPath, onChunk)
    } finally {
      this.inflightCopies -= 1
    }
  }

  protected async writeCopy(
    sourcePath: string,
    targetPath: string,
    onChunk: (chunkBytes: number) => void,
  ): Promise<void> {
    const source = this.resolve(sourcePath)
    if (source.kind !== 'file') {
      throw systemError('EISDIR', sourcePath)
    }
    if (this.failCopyNames.has(path.win32.basename(targetPath).toLowerCase())) {
      throw systemError('EBUSY', targetPath)
    }
    const parent = this.parentOf(targetPath)
    if (this.find(parent.dir, parent.name)) {
      throw systemError('EEXIST', targetPath)
    }
    const drive = this.requireDrive(parent.letter)
    if (drive.freeBytes < source.data.length) {
      throw systemError('ENOSPC', targetPath)
    }
    drive.freeBytes -= source.data.length
    this.put(parent.dir, parent.name, { kind: 'file', data: Buffer.from(source.data), writable: true })
    onChunk(source.data.length)
  }

  public async readBytes(targetPath: string): Promise<Buffer> {
    const node = this.resolve(targetPath)
    if (node.kind !== 'file') {
      throw systemError('EISDIR', targetPath)
    }
    return Buffer.from(node.data)
  }

  public async writeBytes(targetPath: string, data: Buffer): Promise<void> {
    this.mkdirSync(path.win32.dirname(normalizePath(targetPath)))
    const parent = this.parentOf(targetPath)
    this.put(parent.dir, parent.name, { kind: 'file', data: Buffer.from(data), writable: true })
  }

  public async rename(sourcePath: string, targetPath: string): Promise<void> {
    const sourceParent = this.parentOf(sourcePath)
    const targetParent = this.parentOf(targetPath)
    if (sourceParent.letter !== targetParent.letter) {
      throw systemError('EXDEV', sourcePath)
    }
    const entry = this.find(sourceParent.dir, sourceParent.name)
    if (!entry) {
      throw systemError('ENOENT', sourcePath)
    }
    if (this.find(targetParent.dir, targetParent.name)) {
      throw systemError('EEXIST', targetPath)
    }
    sourceParent.dir.entries.delete(sourceParent.name.toLowerCase())
    this.put(targetParent.dir, targetParent.name, entry.node)
  }

  public async unlink(targetPath: string): Promise<void> {
    const parent = this.parentOf(targetPath)
    const entry = this.find(parent.dir, parent.name)
    if (!entry) {
      throw systemError('ENOENT', targetPath)
    }
    if (entry.node.kind === 'dir') {
      throw systemError('EPERM', targetPath)
    }
    if (entry.node.kind === 'file' && !entry.node.writable) {
      throw systemError('EPERM', targetPath)
    }
    parent.dir.entries.delete(parent.name.toLowerCase())
  }

  public async rmdir(targetPath: string): Promise<void> {
    const node = this.resolve(targetPath)
    if (node.kind !== 'dir') {
      throw systemError('ENOTDIR', targetPath)
    }
    if (node.entries.size > 0) {
      throw systemError('ENOTEMPTY', targetPath)
    }
    const parent = this.parentOf(targetPath)
    parent.dir.entries.delete(parent.name.toLowerCase())
  }

  public async symlink(target: string, linkPath: string, linkType: LinkTypeType): Promise<void> {
    const parent = this.parentOf(linkPath)
    if (this.find(parent.dir, parent.name)) {
      throw systemError('EEXIST', linkPath)
    }
    this.put(parent.dir, parent.name, { kind: 'link', target: normalizePath(target), linkType })
  }

  public async readlink(targetPath: string): Promise<string> {
    const node = this.resolve(targetPath)
    if (node.kind !== 'link') {
      throw systemError('EINVAL', targetPath)
    }
    return node.target
  }

  public async freeBytes(targetPath: string): Promise<number> {
    return this.requireDrive(this.letterOf(targetPath)).freeBytes
  }

  public async volumeId(targetPath: string): Promise<number> {
    return this.requireDrive(this.letterOf(targetPath)).dev
  }

  public async getAttributesBatch(
    targetPaths: readonly string[],
  ): Promise<Readonly<Record<string, readonly string[]>>> {
    const result: Record<string, readonly string[]> = {}
    for (const targetPath of targetPaths) {
      const key = normalizePath(targetPath)
      result[targetPath] = this.attributes.get(key.toLowerCase()) ?? ['Directory']
    }
    return result
  }

  public async makeWritable(targetPath: string): Promise<void> {
    const node = this.resolve(targetPath)
    if (node.kind === 'file') {
      node.writable = true
    }
  }

  public async listFixedDrives(): Promise<readonly DriveInfoType[]> {
    return [...this.drives.entries()]
      .map(([letter, drive]) => ({ letter, freeBytes: drive.freeBytes, fileSystem: 'NTFS' }))
      .sort((left, right) => left.letter.localeCompare(right.letter))
  }

  protected mkdirSync(targetPath: string): void {
    const parsed = this.parse(targetPath)
    const drive = this.ensureDrive(parsed.letter)
    let current = drive.root
    for (const part of parsed.parts) {
      const entry = this.find(current, part)
      if (!entry) {
        const created: MemDir = { kind: 'dir', entries: new Map() }
        this.put(current, part, created)
        current = created
        continue
      }
      if (entry.node.kind !== 'dir') {
        throw systemError('EEXIST', targetPath)
      }
      current = entry.node
    }
  }

  protected resolve(targetPath: string): MemNode {
    const parsed = this.parse(targetPath)
    let current: MemNode = this.requireDrive(parsed.letter).root
    for (const part of parsed.parts) {
      if (current.kind !== 'dir') {
        throw systemError('ENOTDIR', targetPath)
      }
      const entry = this.find(current, part)
      if (!entry) {
        throw systemError('ENOENT', targetPath)
      }
      current = entry.node
    }
    return current
  }

  protected parentOf(targetPath: string): { dir: MemDir; name: string; letter: string } {
    const parsed = this.parse(targetPath)
    if (parsed.parts.length === 0) {
      throw systemError('EINVAL', targetPath)
    }
    let current = this.requireDrive(parsed.letter).root
    for (const part of parsed.parts.slice(0, -1)) {
      const entry = this.find(current, part)
      if (!entry || entry.node.kind !== 'dir') {
        throw systemError('ENOENT', targetPath)
      }
      current = entry.node
    }
    return { dir: current, name: parsed.parts[parsed.parts.length - 1] ?? '', letter: parsed.letter }
  }

  protected parse(targetPath: string): { letter: string; parts: string[] } {
    const normalized = normalizePath(targetPath)
    const letter = driveLetter(normalized)
    if (letter === null) {
      throw systemError('ENOENT', targetPath)
    }
    const rest = normalized.slice(3)
    const parts = rest === '' ? [] : rest.split('\\').filter((part) => part !== '' && part !== '.')
    return { letter, parts }
  }

  protected letterOf(targetPath: string): string {
    return this.parse(targetPath).letter
  }

  protected ensureDrive(letter: string): MemDrive {
    const key = letter.toUpperCase()
    const existing = this.drives.get(key)
    if (existing) {
      return existing
    }
    const created: MemDrive = {
      dev: this.nextDev,
      freeBytes: 1024 * 1024 * 1024 * 1024,
      root: { kind: 'dir', entries: new Map() },
    }
    this.nextDev += 1
    this.drives.set(key, created)
    return created
  }

  protected requireDrive(letter: string): MemDrive {
    const drive = this.drives.get(letter.toUpperCase())
    if (!drive) {
      throw systemError('ENOENT', `${letter}:\\`)
    }
    return drive
  }

  protected find(dir: MemDir, name: string): { name: string; node: MemNode } | undefined {
    return dir.entries.get(name.toLowerCase())
  }

  protected put(dir: MemDir, name: string, node: MemNode): void {
    dir.entries.set(name.toLowerCase(), { name, node })
  }

  protected isCode(error: unknown, code: string): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: string }).code === code
  }
}
