import { RelocateErrorCode } from '../RelocateError'
import { formatBytes } from '../ByteFormatUtil'
import { ERR_SPACE_DEFICIT } from '../i18n/identifier/error'
import { MessageCatalog, createRelocateError } from '../i18n/MessageCatalog'
import type { FileSystemGatewayInterface } from '../fs/FileSystemGatewayInterface'
import {
  MoveStrategy,
  RelocatePhase,
  RelocateStatus,
  type MoveStrategyType,
  type ProgressReporterInterface,
  type RelocateAssessmentType,
  type RelocateOutcomeType,
  type RelocateRequestType,
  type RelocateStateType,
} from '../RelocateTypes'
import { CopyDirectoryMover } from './CopyDirectoryMover'
import type { DirectoryMoverInterface } from './DirectoryMoverInterface'
import type { DirectoryTreeWalkerInterface } from './DirectoryTreeWalkerInterface'
import { PathLookupService } from './PathLookupService'
import { RelocateAssessor } from './RelocateAssessor'
import { RelocateJunction } from './RelocateJunction'
import type { RelocateServiceInterface } from './RelocateServiceInterface'
import { RelocateStateStore } from './RelocateStateStore'
import { RenameDirectoryMover } from './RenameDirectoryMover'
import type { SpaceService } from './SpaceService'

/**
 * 把一个目录迁到目标路径，再在原处留下 junction。
 * 先评估，再按同盘改名或跨盘复制执行；中断后从状态文件接着做。
 * 检查、复制、改名和 junction 各自负责一步，这里只做选择和衔接。
 */
export class RelocateService implements RelocateServiceInterface {
  protected readonly stateStore: RelocateStateStore
  protected readonly assessor: RelocateAssessor
  protected readonly junction: RelocateJunction
  protected readonly lookup: PathLookupService
  protected readonly movers: Readonly<Record<MoveStrategyType, DirectoryMoverInterface>>

  public constructor(
    gateway: FileSystemGatewayInterface,
    walker: DirectoryTreeWalkerInterface,
    spaceService: SpaceService,
    messages: MessageCatalog = new MessageCatalog(),
  ) {
    this.stateStore = new RelocateStateStore(gateway)
    this.lookup = new PathLookupService(gateway)
    this.assessor = new RelocateAssessor(gateway, walker, spaceService, this.stateStore, this.lookup, messages)
    this.junction = new RelocateJunction(gateway, walker, this.stateStore, this.lookup)
    const copyMover = new CopyDirectoryMover(gateway, walker, this.stateStore, this.junction, this.lookup, messages)
    const renameMover = new RenameDirectoryMover(gateway, this.stateStore, this.junction, copyMover, this.lookup)
    this.movers = {
      [MoveStrategy.rename]: renameMover,
      [MoveStrategy.copy]: copyMover,
    }
  }

  public async assess(
    sourcePath: string,
    targetPath: string,
    cwd: string,
    reporter?: ProgressReporterInterface,
  ): Promise<RelocateAssessmentType> {
    return this.assessor.assess(sourcePath, targetPath, cwd, reporter)
  }

  public async relocate(request: RelocateRequestType): Promise<RelocateOutcomeType> {
    const assessment = await this.assess(
      request.sourcePath,
      request.targetPath,
      request.cwd,
      request.spaceReserved === true ? undefined : request.reporter,
    )
    if (assessment.skip) {
      if (await this.lookup.isLinkToTarget(assessment.sourcePath, assessment.targetPath)) {
        await this.stateStore.delete(assessment.targetPath)
      }
      return {
        status: RelocateStatus.skipped,
        sourcePath: assessment.sourcePath,
        targetPath: assessment.targetPath,
        bytes: 0,
        strategy: null,
      }
    }
    if (request.spaceReserved !== true && assessment.countsTowardSpace && !assessment.enough) {
      throw createRelocateError(RelocateErrorCode.insufficientSpace, ERR_SPACE_DEFICIT, {
        free: formatBytes(assessment.freeBytes),
        need: formatBytes(assessment.bytes),
      })
    }
    const state = await this.stateStore.read(assessment.targetPath)
    const next: RelocateRequestType = {
      sourcePath: assessment.sourcePath,
      targetPath: assessment.targetPath,
      cwd: request.cwd,
      reporter: request.reporter,
    }
    if (state) {
      return this.resume(next, state)
    }
    return this.movers[assessment.strategy].move(next, assessment.bytes)
  }

  protected async resume(request: RelocateRequestType, state: RelocateStateType): Promise<RelocateOutcomeType> {
    if (state.phase === RelocatePhase.sourceRemoved) {
      return this.junction.finish(request, state.bytes, state.strategy)
    }
    return this.movers[state.strategy].resume(request, state)
  }
}
