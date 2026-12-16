import path from 'node:path'

import { systemErrorCode } from '../SystemErrorUtil'
import type { FileSystemGatewayInterface } from '../fs/FileSystemGatewayInterface'
import { normalizePath, samePath } from '../PathUtil'

/**
 * 查看一个路径现在在不在、是不是已经指向目标。
 * 缺失路径按不存在处理，其他读取错误继续抛出。
 * 迁移各步骤都要先看路径，所以集中在这里。
 */
export class PathLookupService {
  public constructor(protected readonly gateway: FileSystemGatewayInterface) {}

  public async statOrNull(targetPath: string): Promise<{ directory: boolean; symbolicLink: boolean; volumeId: number } | null> {
    try {
      return await this.gateway.lstat(targetPath)
    } catch (error) {
      if (systemErrorCode(error) === 'ENOENT') {
        return null
      }
      throw error
    }
  }

  public async exists(targetPath: string): Promise<boolean> {
    return (await this.statOrNull(targetPath)) !== null
  }

  public async ensureParent(targetPath: string): Promise<void> {
    const parent = path.win32.dirname(normalizePath(targetPath))
    await this.gateway.mkdir(parent)
  }

  public async isLinkToTarget(sourcePath: string, targetPath: string): Promise<boolean> {
    const stat = await this.statOrNull(sourcePath)
    if (stat === null || !stat.symbolicLink) {
      return false
    }
    const linked = await this.gateway.readlink(sourcePath)
    return samePath(linked, targetPath)
  }
}
