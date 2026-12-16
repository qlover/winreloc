import { formatBytes, renderProgress } from '@winreloc/core'
import {
  CLI_COPYING,
  CLI_JUNCTION_DONE,
  CLI_MEASURING,
  CLI_PHASE_JUNCTION,
  CLI_PHASE_REMOVE,
  CLI_PHASE_RENAME,
  CLI_PHASE_RESTORE,
  CLI_PLAN_SIZE,
  CLI_PLAN_SOURCE,
  CLI_PLAN_STRATEGY,
  CLI_PLAN_TARGET,
  CLI_PLAN_TITLE,
  CLI_PLAN_WARNING,
  CLI_STRATEGY_COPY,
  CLI_STRATEGY_RENAME,
} from '@winreloc/core'
import { MessageCatalog } from '@winreloc/core'
import {
  MoveStrategy,
  ProgressPhase,
  type ProgressPhaseType,
  type RelocateAssessmentType,
} from '@winreloc/core'
import type { TextOutputInterface } from './TextOutputInterface'

/**
 * 把复制进度和阶段写成中文终端文字。
 */
export class RelocationPresenter {
  protected lastPaintAt = 0

  public constructor(
    protected readonly output: TextOutputInterface,
    protected readonly messages: MessageCatalog = new MessageCatalog(),
  ) {}

  public onProgress(copiedBytes: number, totalBytes: number, label = ''): void {
    const now = Date.now()
    if (now - this.lastPaintAt < 200 && copiedBytes !== totalBytes) {
      return
    }
    this.lastPaintAt = now
    this.output.writeInline(renderProgress(
      copiedBytes,
      totalBytes,
      label,
      this.messages.text(CLI_MEASURING),
      this.messages.text(CLI_COPYING),
    ))
  }

  public onPhase(phase: ProgressPhaseType): void {
    const text: Record<ProgressPhaseType, string> = {
      [ProgressPhase.rename]: this.messages.text(CLI_PHASE_RENAME),
      [ProgressPhase.removeSource]: this.messages.text(CLI_PHASE_REMOVE),
      [ProgressPhase.junction]: this.messages.text(CLI_PHASE_JUNCTION),
      [ProgressPhase.restore]: this.messages.text(CLI_PHASE_RESTORE),
    }
    this.output.writeLine(text[phase])
  }

  public printDirectPlan(directoryName: string, assessment: RelocateAssessmentType): void {
    const strategy = assessment.strategy === MoveStrategy.rename
      ? this.messages.text(CLI_STRATEGY_RENAME)
      : this.messages.text(CLI_STRATEGY_COPY)
    this.output.writeLine(this.messages.text(CLI_PLAN_TITLE, { name: directoryName }))
    this.output.writeLine(this.messages.text(CLI_PLAN_SOURCE, { path: assessment.sourcePath }))
    this.output.writeLine(this.messages.text(CLI_PLAN_TARGET, { path: assessment.targetPath }))
    this.output.writeLine(this.messages.text(CLI_PLAN_SIZE, { size: formatBytes(assessment.bytes) }))
    this.output.writeLine(this.messages.text(CLI_PLAN_STRATEGY, { strategy }))
    if (assessment.attributeWarning) {
      this.output.writeLine(this.messages.text(CLI_PLAN_WARNING, { text: assessment.attributeWarning }))
    }
  }

  public printJunctionDone(): void {
    this.output.writeLine(this.messages.text(CLI_JUNCTION_DONE))
  }
}
