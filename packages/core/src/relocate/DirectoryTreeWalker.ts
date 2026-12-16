import path from 'node:path'

import { systemErrorCode } from '../SystemErrorUtil'
import type { FileSystemGatewayInterface } from '../fs/FileSystemGatewayInterface'
import {
  LinkType,
  type LinkTypeType,
  type ProgressReporterInterface,
  type TreeMeasureType,
} from '../RelocateTypes'
import { normalizePath } from '../PathUtil'
import type { DirectoryTreeWalkerInterface } from './DirectoryTreeWalkerInterface'

/**
 * 复制、测量、删除目录树。
 * 遇到 junction 或符号链接只处理链接本身。
 * Node 24 上 fs.cp 即使用 verbatimSymlinks，也会把 Windows junction 展开成真实目录；robocopy 不加排除时同样会展开。
 */
export class DirectoryTreeWalker implements DirectoryTreeWalkerInterface {
  public constructor(protected readonly gateway: FileSystemGatewayInterface) {}

  public async measure(
    targetPath: string,
    onBytes?: (fileBytes: number) => void,
    limitBytes?: number,
  ): Promise<TreeMeasureType> {
    const measure = { fileCount: 0, fileBytes: 0, linkCount: 0, exceeded: false }
    await this.measureEntry(normalizePath(targetPath), measure, true, onBytes, limitBytes)
    return measure
  }

  public async copy(
    sourcePath: string,
    targetPath: string,
    reporter: ProgressReporterInterface,
    totalBytes: number,
  ): Promise<void> {
    const copied = { bytes: 0 }
    const root = normalizePath(sourcePath)
    await this.copyEntry(root, normalizePath(targetPath), reporter, copied, totalBytes, root)
    if (copied.bytes === 0) {
      reporter.onProgress(0, totalBytes)
    }
  }

  public async remove(targetPath: string): Promise<void> {
    try {
      await this.removeEntry(normalizePath(targetPath))
    } catch (error) {
      if (systemErrorCode(error) === 'ENOENT') {
        return
      }
      throw error
    }
  }

  protected async measureEntry(
    targetPath: string,
    measure: { fileCount: number; fileBytes: number; linkCount: number; exceeded: boolean },
    isRoot: boolean,
    onBytes?: (fileBytes: number) => void,
    limitBytes?: number,
  ): Promise<void> {
    if (measure.exceeded) {
      return
    }
    const stat = await this.gateway.lstat(targetPath)
    if (stat.symbolicLink) {
      if (!isRoot) {
        measure.linkCount += 1
      }
      return
    }
    if (stat.directory) {
      const names = await this.gateway.readdir(targetPath)
      for (const name of names) {
        if (measure.exceeded) {
          return
        }
        await this.measureEntry(path.win32.join(targetPath, name), measure, false, onBytes, limitBytes)
      }
      return
    }
    measure.fileCount += 1
    measure.fileBytes += stat.sizeBytes
    onBytes?.(measure.fileBytes)
    if (limitBytes !== undefined && measure.fileBytes > limitBytes) {
      measure.exceeded = true
    }
  }

  protected async copyEntry(
    sourcePath: string,
    targetPath: string,
    reporter: ProgressReporterInterface,
    copied: { bytes: number },
    totalBytes: number,
    sourceRoot: string,
  ): Promise<void> {
    const stat = await this.gateway.lstat(sourcePath)
    if (stat.symbolicLink) {
      await this.copyLink(sourcePath, targetPath)
      return
    }
    if (stat.directory) {
      await this.gateway.mkdir(targetPath)
      const names = await this.gateway.readdir(sourcePath)
      for (const name of names) {
        await this.copyEntry(
          path.win32.join(sourcePath, name),
          path.win32.join(targetPath, name),
          reporter,
          copied,
          totalBytes,
          sourceRoot,
        )
      }
      return
    }
    const label = path.win32.relative(sourceRoot, sourcePath) || path.win32.basename(sourcePath)
    reporter.onProgress(copied.bytes, totalBytes, label)
    await this.gateway.copyFile(sourcePath, targetPath, (chunkBytes) => {
      copied.bytes += chunkBytes
      reporter.onProgress(copied.bytes, totalBytes, label)
    })
  }

  protected async copyLink(sourcePath: string, targetPath: string): Promise<void> {
    const rawTarget = await this.gateway.readlink(sourcePath)
    const absoluteTarget = path.win32.isAbsolute(rawTarget)
      ? rawTarget
      : path.win32.resolve(path.win32.dirname(sourcePath), rawTarget)
    const linkType = await this.linkTypeFor(absoluteTarget)
    await this.gateway.symlink(normalizePath(absoluteTarget), targetPath, linkType)
  }

  protected async linkTypeFor(targetPath: string): Promise<LinkTypeType> {
    try {
      const stat = await this.gateway.lstat(targetPath)
      if (!stat.directory && !stat.symbolicLink) {
        return LinkType.file
      }
      return LinkType.junction
    } catch (error) {
      if (systemErrorCode(error) === 'ENOENT') {
        return LinkType.junction
      }
      throw error
    }
  }

  protected async removeEntry(targetPath: string): Promise<void> {
    const stat = await this.gateway.lstat(targetPath)
    if (stat.symbolicLink) {
      await this.unlinkRetry(targetPath)
      return
    }
    if (stat.directory) {
      const names = await this.gateway.readdir(targetPath)
      for (const name of names) {
        await this.removeEntry(path.win32.join(targetPath, name))
      }
      await this.gateway.rmdir(targetPath)
      return
    }
    await this.unlinkRetry(targetPath)
  }

  protected async unlinkRetry(targetPath: string): Promise<void> {
    try {
      await this.gateway.unlink(targetPath)
    } catch (error) {
      const code = systemErrorCode(error)
      if (code !== 'EPERM' && code !== 'EACCES') {
        throw error
      }
      await this.gateway.makeWritable(targetPath)
      await this.gateway.unlink(targetPath)
    }
  }
}
