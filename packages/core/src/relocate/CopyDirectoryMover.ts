import { RelocateErrorCode } from '../RelocateError'
import { CLI_VERIFY_COPY, CLI_VERIFY_SOURCE } from '../i18n/identifier/cli'
import { ERR_COPIED_TARGET_MISSING, ERR_COPY_MISMATCH, ERR_STAGING_AND_TARGET } from '../i18n/identifier/error'
import { MessageCatalog, createRelocateError } from '../i18n/MessageCatalog'
import type { FileSystemGatewayInterface } from '../fs/FileSystemGatewayInterface'
import {
  MoveStrategy,
  ProgressPhase,
  RelocatePhase,
  type ProgressReporterInterface,
  type RelocateOutcomeType,
  type RelocateRequestType,
  type RelocateStateType,
} from '../RelocateTypes'
import type { DirectoryMoverInterface } from './DirectoryMoverInterface'
import type { DirectoryTreeWalkerInterface } from './DirectoryTreeWalkerInterface'
import { wrapMoveError } from './MoveErrorUtil'
import type { PathLookupService } from './PathLookupService'
import type { RelocateJunction } from './RelocateJunction'
import type { RelocateStateStore } from './RelocateStateStore'

/**
 * 跨盘时把目录复制到临时目录，核对后再换成正式目标。
 * 核对失败会删掉临时目录并保留源目录。
 * 源目录删除后才创建 junction，避免复制未完成就把原路径换成链接。
 */
export class CopyDirectoryMover implements DirectoryMoverInterface {
  public constructor(
    protected readonly gateway: FileSystemGatewayInterface,
    protected readonly walker: DirectoryTreeWalkerInterface,
    protected readonly stateStore: RelocateStateStore,
    protected readonly junction: RelocateJunction,
    protected readonly lookup: PathLookupService,
    protected readonly messages: MessageCatalog,
  ) {}

  public async move(request: RelocateRequestType, bytes: number): Promise<RelocateOutcomeType> {
    const staging = this.stateStore.stagingPath(request.targetPath)
    await this.lookup.ensureParent(request.targetPath)
    await this.stateStore.write(this.stateStore.make(RelocatePhase.copying, MoveStrategy.copy, request, bytes))
    await this.walker.remove(staging)
    try {
      await this.walker.copy(request.sourcePath, staging, request.reporter, bytes)
      await this.assertCopied(request.sourcePath, staging, request.reporter)
    } catch (error) {
      await this.walker.remove(staging)
      await this.stateStore.delete(request.targetPath)
      throw wrapMoveError(error)
    }
    await this.stateStore.write(this.stateStore.make(RelocatePhase.copied, MoveStrategy.copy, request, bytes))
    return this.finishCopied(request, bytes)
  }

  public async resume(request: RelocateRequestType, state: RelocateStateType): Promise<RelocateOutcomeType> {
    if (state.phase === RelocatePhase.copied) {
      return this.finishCopied(request, state.bytes)
    }
    return this.move(request, state.bytes)
  }

  protected async finishCopied(request: RelocateRequestType, bytes: number): Promise<RelocateOutcomeType> {
    const staging = this.stateStore.stagingPath(request.targetPath)
    const stagingExists = await this.lookup.exists(staging)
    const targetExists = await this.lookup.exists(request.targetPath)
    if (stagingExists && targetExists) {
      throw createRelocateError(RelocateErrorCode.inconsistentState, ERR_STAGING_AND_TARGET)
    }
    if (stagingExists) {
      await this.gateway.rename(staging, request.targetPath)
    } else if (!targetExists) {
      throw createRelocateError(RelocateErrorCode.inconsistentState, ERR_COPIED_TARGET_MISSING)
    }
    if (await this.lookup.exists(request.sourcePath)) {
      request.reporter.onPhase(ProgressPhase.removeSource)
      await this.walker.remove(request.sourcePath)
    }
    await this.stateStore.write(this.stateStore.make(RelocatePhase.sourceRemoved, MoveStrategy.copy, request, bytes))
    return this.junction.finish(request, bytes, MoveStrategy.copy)
  }

  protected async assertCopied(
    sourcePath: string,
    stagingPath: string,
    reporter: ProgressReporterInterface,
  ): Promise<void> {
    const source = await this.walker.measure(sourcePath, (fileBytes) => {
      reporter.onProgress(fileBytes, -1, this.messages.text(CLI_VERIFY_SOURCE))
    })
    const copied = await this.walker.measure(stagingPath, (fileBytes) => {
      reporter.onProgress(fileBytes, -1, this.messages.text(CLI_VERIFY_COPY))
    })
    const same = source.fileCount === copied.fileCount
      && source.fileBytes === copied.fileBytes
      && source.linkCount === copied.linkCount
    if (!same) {
      throw createRelocateError(RelocateErrorCode.copyFailed, ERR_COPY_MISMATCH)
    }
  }
}
