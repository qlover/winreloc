import { RelocateErrorCode } from '../RelocateError'
import { ERR_BOTH_EXIST, ERR_NEITHER_EXISTS } from '../i18n/identifier/error'
import { createRelocateError } from '../i18n/MessageCatalog'
import { systemErrorCode } from '../SystemErrorUtil'
import type { FileSystemGatewayInterface } from '../fs/FileSystemGatewayInterface'
import {
  MoveStrategy,
  ProgressPhase,
  RelocatePhase,
  type RelocateOutcomeType,
  type RelocateRequestType,
  type RelocateStateType,
} from '../RelocateTypes'
import type { DirectoryMoverInterface } from './DirectoryMoverInterface'
import { wrapMoveError } from './MoveErrorUtil'
import type { PathLookupService } from './PathLookupService'
import type { RelocateJunction } from './RelocateJunction'
import type { RelocateStateStore } from './RelocateStateStore'

/**
 * 同一卷上直接改名，不复制文件，也不要求额外空闲空间。
 * 改名若报告跨盘，就改走复制。
 * 中断后续跑时，源和目标不能同时在，也不能同时丢。
 */
export class RenameDirectoryMover implements DirectoryMoverInterface {
  public constructor(
    protected readonly gateway: FileSystemGatewayInterface,
    protected readonly stateStore: RelocateStateStore,
    protected readonly junction: RelocateJunction,
    protected readonly copyMover: DirectoryMoverInterface,
    protected readonly lookup: PathLookupService,
  ) {}

  public async move(request: RelocateRequestType, bytes: number): Promise<RelocateOutcomeType> {
    await this.lookup.ensureParent(request.targetPath)
    await this.stateStore.write(this.stateStore.make(RelocatePhase.copied, MoveStrategy.rename, request, bytes))
    request.reporter.onPhase(ProgressPhase.rename)
    try {
      await this.gateway.rename(request.sourcePath, request.targetPath)
    } catch (error) {
      await this.stateStore.delete(request.targetPath)
      if (systemErrorCode(error) === 'EXDEV') {
        return this.copyMover.move(request, bytes)
      }
      throw wrapMoveError(error)
    }
    await this.stateStore.write(this.stateStore.make(RelocatePhase.sourceRemoved, MoveStrategy.rename, request, bytes))
    return this.junction.finish(request, bytes, MoveStrategy.rename)
  }

  public async resume(request: RelocateRequestType, state: RelocateStateType): Promise<RelocateOutcomeType> {
    const sourceExists = await this.lookup.exists(request.sourcePath)
    const targetExists = await this.lookup.exists(request.targetPath)
    if (sourceExists && targetExists) {
      throw createRelocateError(RelocateErrorCode.inconsistentState, ERR_BOTH_EXIST)
    }
    if (!sourceExists && !targetExists) {
      throw createRelocateError(RelocateErrorCode.inconsistentState, ERR_NEITHER_EXISTS)
    }
    if (sourceExists) {
      await this.lookup.ensureParent(request.targetPath)
      request.reporter.onPhase(ProgressPhase.rename)
      await this.gateway.rename(request.sourcePath, request.targetPath)
    }
    await this.stateStore.write(this.stateStore.make(RelocatePhase.sourceRemoved, MoveStrategy.rename, request, state.bytes))
    return this.junction.finish(request, state.bytes, MoveStrategy.rename)
  }
}
