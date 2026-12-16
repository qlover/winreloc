import { RELOCATE_CONFIG } from '../RelocateConfig'
import { RelocateErrorCode } from '../RelocateError'
import { ERR_STATE_CORRUPT, ERR_STATE_UNKNOWN } from '../i18n/identifier/error'
import { createRelocateError } from '../i18n/MessageCatalog'
import { systemErrorCode } from '../SystemErrorUtil'
import type { FileSystemGatewayInterface } from '../fs/FileSystemGatewayInterface'
import {
  MoveStrategy,
  RelocatePhase,
  type MoveStrategyType,
  type RelocatePhaseType,
  type RelocateRequestType,
  type RelocateStateType,
} from '../RelocateTypes'
import { normalizePath, samePath } from '../PathUtil'

/**
 * 读写目标路径旁边的迁移状态文件。
 * 中断后靠它知道做到哪一步，避免把已经复制的数据再复制一遍。
 * 状态对不上目标路径时直接拒绝，不猜测该续跑哪一次。
 */
export class RelocateStateStore {
  public constructor(protected readonly gateway: FileSystemGatewayInterface) {}

  public statePath(targetPath: string): string {
    return `${normalizePath(targetPath)}${RELOCATE_CONFIG.stateSuffix}`
  }

  public stagingPath(targetPath: string): string {
    return `${normalizePath(targetPath)}${RELOCATE_CONFIG.stagingSuffix}`
  }

  public make(
    phase: RelocatePhaseType,
    strategy: MoveStrategyType,
    request: RelocateRequestType,
    bytes: number,
  ): RelocateStateType {
    return {
      phase,
      strategy,
      sourcePath: request.sourcePath,
      targetPath: request.targetPath,
      bytes,
    }
  }

  public async read(targetPath: string): Promise<RelocateStateType | null> {
    let raw: Buffer
    try {
      raw = await this.gateway.readBytes(this.statePath(targetPath))
    } catch (error) {
      if (systemErrorCode(error) === 'ENOENT') {
        return null
      }
      throw error
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw.toString('utf8')) as unknown
    } catch {
      throw createRelocateError(RelocateErrorCode.inconsistentState, ERR_STATE_CORRUPT, {
        path: this.statePath(targetPath),
      })
    }
    if (!this.isState(parsed) || !samePath(parsed.targetPath, targetPath)) {
      throw createRelocateError(RelocateErrorCode.inconsistentState, ERR_STATE_UNKNOWN, {
        path: this.statePath(targetPath),
      })
    }
    return parsed
  }

  public async write(state: RelocateStateType): Promise<void> {
    const data = Buffer.from(JSON.stringify(state), 'utf8')
    await this.gateway.writeBytes(this.statePath(state.targetPath), data)
  }

  public async delete(targetPath: string): Promise<void> {
    try {
      await this.gateway.unlink(this.statePath(targetPath))
    } catch (error) {
      if (systemErrorCode(error) === 'ENOENT') {
        return
      }
      throw error
    }
  }

  protected isState(value: unknown): value is RelocateStateType {
    if (typeof value !== 'object' || value === null) {
      return false
    }
    const record = value as Record<string, unknown>
    const phaseOk = record.phase === RelocatePhase.copying
      || record.phase === RelocatePhase.copied
      || record.phase === RelocatePhase.sourceRemoved
    const strategyOk = record.strategy === MoveStrategy.rename || record.strategy === MoveStrategy.copy
    return phaseOk
      && strategyOk
      && typeof record.sourcePath === 'string'
      && typeof record.targetPath === 'string'
      && typeof record.bytes === 'number'
  }
}
