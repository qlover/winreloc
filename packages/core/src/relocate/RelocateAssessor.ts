import path from 'node:path'

import { CLOUD_ATTRIBUTE_NAMES, SENSITIVE_DIRECTORY_NAMES } from '../RelocateConfig'
import { RelocateError, RelocateErrorCode } from '../RelocateError'
import { CLI_TALLY_SIZE } from '../i18n/identifier/cli'
import {
  ERR_ATTRIBUTE_UNKNOWN,
  ERR_CLOUD_PLACEHOLDER,
  ERR_COPYING_TARGET_EXISTS,
  ERR_CWD_INSIDE_SOURCE,
  ERR_OTHER_MIGRATION,
  ERR_SAME_PATH,
  ERR_SOURCE_GONE,
  ERR_SOURCE_MISSING,
  ERR_SOURCE_NOT_DIRECTORY,
  ERR_STAGING_EXISTS,
  ERR_TARGET_EXISTS,
  ERR_TARGET_INSIDE_SOURCE,
  ERR_TARGET_MISSING,
} from '../i18n/identifier/error'
import { MessageCatalog, createRelocateError } from '../i18n/MessageCatalog'
import type { FileSystemGatewayInterface } from '../fs/FileSystemGatewayInterface'
import {
  MoveStrategy,
  RelocatePhase,
  type ProgressReporterInterface,
  type RelocateAssessmentType,
  type RelocateStateType,
} from '../RelocateTypes'
import { isSameOrInside, normalizePath, samePath } from '../PathUtil'
import type { DirectoryTreeWalkerInterface } from './DirectoryTreeWalkerInterface'
import type { PathLookupService } from './PathLookupService'
import type { RelocateStateStore } from './RelocateStateStore'
import type { SpaceService } from './SpaceService'

/**
 * 迁移开始前判断能不能搬、该改名还是复制。
 * 云占位、目标已占用、当前目录在源目录里，都会在这里停下来。
 * 已有状态文件时按未完成的迁移估算，而不是当成一次新的搬移。
 */
export class RelocateAssessor {
  public constructor(
    protected readonly gateway: FileSystemGatewayInterface,
    protected readonly walker: DirectoryTreeWalkerInterface,
    protected readonly spaceService: SpaceService,
    protected readonly stateStore: RelocateStateStore,
    protected readonly lookup: PathLookupService,
    protected readonly messages: MessageCatalog,
  ) {}

  public async assess(
    sourcePath: string,
    targetPath: string,
    cwd: string,
    reporter?: ProgressReporterInterface,
  ): Promise<RelocateAssessmentType> {
    const source = normalizePath(sourcePath)
    const target = normalizePath(targetPath)
    const current = normalizePath(cwd)
    this.assertPaths(source, target, current)
    const state = await this.stateStore.read(target)
    if (state && !samePath(state.sourcePath, source)) {
      throw createRelocateError(RelocateErrorCode.inconsistentState, ERR_OTHER_MIGRATION, { path: state.sourcePath })
    }
    const sourceStat = await this.lookup.statOrNull(source)
    if (sourceStat === null) {
      return this.assessMissingSource(source, target, state)
    }
    if (sourceStat.symbolicLink) {
      return this.skippedAssessment(source, target)
    }
    if (!sourceStat.directory) {
      throw createRelocateError(RelocateErrorCode.sourceNotDirectory, ERR_SOURCE_NOT_DIRECTORY, { path: source })
    }
    const attributeWarning = await this.assertNotCloud(source)
    const measure = await this.walker.measure(source, (fileBytes) => {
      reporter?.onProgress(fileBytes, -1, this.messages.text(CLI_TALLY_SIZE))
    })
    await this.assertTargetAvailable(target, state)
    const strategy = (await this.gateway.volumeId(target)) === sourceStat.volumeId
      ? MoveStrategy.rename
      : MoveStrategy.copy
    let freeBytes = await this.gateway.freeBytes(target)
    let reclaimableBytes = 0
    if (state?.phase === RelocatePhase.copying) {
      reclaimableBytes = await this.stagingBytes(target)
      freeBytes += reclaimableBytes
    }
    const countsTowardSpace = strategy === MoveStrategy.copy
      && (state === null || state.phase === RelocatePhase.copying)
    const enough = !countsTowardSpace || this.spaceService.hasEnough(freeBytes, measure.fileBytes)
    return {
      sourcePath: source,
      targetPath: target,
      bytes: measure.fileBytes,
      strategy,
      freeBytes,
      enough,
      countsTowardSpace,
      reclaimableBytes,
      skip: false,
      unfinished: state !== null,
      sensitive: this.isSensitive(source),
      attributeWarning,
    }
  }

  protected assertPaths(source: string, target: string, cwd: string): void {
    if (samePath(source, target)) {
      throw createRelocateError(RelocateErrorCode.samePath, ERR_SAME_PATH)
    }
    if (isSameOrInside(source, target)) {
      throw createRelocateError(RelocateErrorCode.targetInsideSource, ERR_TARGET_INSIDE_SOURCE)
    }
    if (isSameOrInside(source, cwd)) {
      throw createRelocateError(RelocateErrorCode.cwdInsideSource, ERR_CWD_INSIDE_SOURCE)
    }
  }

  protected async assertNotCloud(sourcePath: string): Promise<string | null> {
    try {
      const attributes = (await this.gateway.getAttributesBatch([sourcePath]))[sourcePath] ?? []
      const cloud = attributes.some((attribute) =>
        CLOUD_ATTRIBUTE_NAMES.some((name) => name.toLowerCase() === attribute.toLowerCase()),
      )
      if (cloud) {
        throw createRelocateError(RelocateErrorCode.cloudPlaceholder, ERR_CLOUD_PLACEHOLDER, { path: sourcePath })
      }
      return null
    } catch (error) {
      if (error instanceof RelocateError) {
        throw error
      }
      return this.messages.text(ERR_ATTRIBUTE_UNKNOWN)
    }
  }

  protected async assertTargetAvailable(target: string, state: RelocateStateType | null): Promise<void> {
    const targetExists = await this.lookup.exists(target)
    const stagingExists = await this.lookup.exists(this.stateStore.stagingPath(target))
    if (state === null && targetExists) {
      throw createRelocateError(RelocateErrorCode.targetExists, ERR_TARGET_EXISTS, { path: target })
    }
    if (state === null && stagingExists) {
      throw createRelocateError(RelocateErrorCode.targetExists, ERR_STAGING_EXISTS, {
        path: this.stateStore.stagingPath(target),
      })
    }
    if (state?.phase === RelocatePhase.copying && targetExists) {
      throw createRelocateError(RelocateErrorCode.inconsistentState, ERR_COPYING_TARGET_EXISTS)
    }
  }

  protected async assessMissingSource(
    source: string,
    target: string,
    state: RelocateStateType | null,
  ): Promise<RelocateAssessmentType> {
    if (state === null) {
      throw createRelocateError(RelocateErrorCode.sourceMissing, ERR_SOURCE_MISSING, { path: source })
    }
    if (state.phase === RelocatePhase.copying) {
      throw createRelocateError(RelocateErrorCode.inconsistentState, ERR_SOURCE_GONE)
    }
    if (!(await this.lookup.exists(target))) {
      throw createRelocateError(RelocateErrorCode.inconsistentState, ERR_TARGET_MISSING, { path: target })
    }
    return {
      sourcePath: source,
      targetPath: target,
      bytes: state.bytes,
      strategy: state.strategy,
      freeBytes: 0,
      enough: true,
      countsTowardSpace: false,
      reclaimableBytes: 0,
      skip: false,
      unfinished: true,
      sensitive: this.isSensitive(source),
      attributeWarning: null,
    }
  }

  protected skippedAssessment(source: string, target: string): RelocateAssessmentType {
    return {
      sourcePath: source,
      targetPath: target,
      bytes: 0,
      strategy: MoveStrategy.copy,
      freeBytes: 0,
      enough: true,
      countsTowardSpace: false,
      reclaimableBytes: 0,
      skip: true,
      unfinished: false,
      sensitive: this.isSensitive(source),
      attributeWarning: null,
    }
  }

  protected async stagingBytes(targetPath: string): Promise<number> {
    const staging = this.stateStore.stagingPath(targetPath)
    if (!(await this.lookup.exists(staging))) {
      return 0
    }
    const measure = await this.walker.measure(staging)
    return measure.fileBytes
  }

  protected isSensitive(targetPath: string): boolean {
    const name = path.win32.basename(normalizePath(targetPath))
    return SENSITIVE_DIRECTORY_NAMES.some((item) => item.toLowerCase() === name.toLowerCase())
  }
}
