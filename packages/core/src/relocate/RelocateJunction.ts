import { RelocateError, RelocateErrorCode } from '../RelocateError'
import {
  ERR_JUNCTION_OCCUPIED,
  ERR_JUNCTION_RESTORED,
  ERR_JUNCTION_RESTORE_FAILED,
  ERR_SOURCE_STILL_THERE,
} from '../i18n/identifier/error'
import { createRelocateError } from '../i18n/MessageCatalog'
import type { FileSystemGatewayInterface } from '../fs/FileSystemGatewayInterface'
import {
  LinkType,
  MoveStrategy,
  ProgressPhase,
  RelocateStatus,
  type MoveStrategyType,
  type RelocateOutcomeType,
  type RelocateRequestType,
} from '../RelocateTypes'
import type { DirectoryTreeWalkerInterface } from './DirectoryTreeWalkerInterface'
import type { PathLookupService } from './PathLookupService'
import type { RelocateStateStore } from './RelocateStateStore'

/**
 * 在原路径留下指向目标的 junction。
 * 源目录还在时拒绝创建，避免把还没搬完的数据盖掉。
 * 创建失败时把数据搬回源路径；搬回也失败则保留目标目录里的数据。
 */
export class RelocateJunction {
  public constructor(
    protected readonly gateway: FileSystemGatewayInterface,
    protected readonly walker: DirectoryTreeWalkerInterface,
    protected readonly stateStore: RelocateStateStore,
    protected readonly lookup: PathLookupService,
  ) {}

  public async finish(
    request: RelocateRequestType,
    bytes: number,
    strategy: MoveStrategyType,
  ): Promise<RelocateOutcomeType> {
    if (await this.lookup.isLinkToTarget(request.sourcePath, request.targetPath)) {
      await this.stateStore.delete(request.targetPath)
      return this.outcome(request, bytes, strategy)
    }
    if (await this.lookup.exists(request.sourcePath)) {
      throw createRelocateError(RelocateErrorCode.inconsistentState, ERR_SOURCE_STILL_THERE, {
        source: request.sourcePath,
        target: request.targetPath,
      })
    }
    request.reporter.onPhase(ProgressPhase.junction)
    try {
      await this.gateway.symlink(request.targetPath, request.sourcePath, LinkType.junction)
    } catch (error) {
      await this.restoreAfterFailure(request, strategy, error)
    }
    await this.stateStore.delete(request.targetPath)
    return this.outcome(request, bytes, strategy)
  }

  protected async restoreAfterFailure(
    request: RelocateRequestType,
    strategy: MoveStrategyType,
    cause: unknown,
  ): Promise<never> {
    request.reporter.onPhase(ProgressPhase.restore)
    let startedRestore = false
    try {
      if (await this.lookup.exists(request.sourcePath)) {
        throw createRelocateError(RelocateErrorCode.junctionFailed, ERR_JUNCTION_OCCUPIED, {
          target: request.targetPath,
        })
      }
      startedRestore = true
      if (strategy === MoveStrategy.rename) {
        await this.gateway.rename(request.targetPath, request.sourcePath)
      } else {
        await this.walker.copy(request.targetPath, request.sourcePath, request.reporter, 0)
        await this.walker.remove(request.targetPath)
      }
    } catch (error) {
      const partialCopy = startedRestore
        && strategy === MoveStrategy.copy
        && await this.lookup.exists(request.sourcePath)
        && await this.lookup.exists(request.targetPath)
      if (partialCopy) {
        await this.walker.remove(request.sourcePath)
      }
      if (error instanceof RelocateError) {
        throw error
      }
      const detail = error instanceof Error ? error.message : String(error)
      throw createRelocateError(RelocateErrorCode.junctionFailed, ERR_JUNCTION_RESTORE_FAILED, {
        target: request.targetPath,
        detail,
      })
    }
    await this.stateStore.delete(request.targetPath)
    const detail = cause instanceof Error ? cause.message : String(cause)
    throw createRelocateError(RelocateErrorCode.junctionFailed, ERR_JUNCTION_RESTORED, { detail })
  }

  protected outcome(
    request: RelocateRequestType,
    bytes: number,
    strategy: MoveStrategyType,
  ): RelocateOutcomeType {
    return {
      status: RelocateStatus.moved,
      sourcePath: request.sourcePath,
      targetPath: request.targetPath,
      bytes,
      strategy,
    }
  }
}
