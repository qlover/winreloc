import path from 'node:path'

import { RELOCATE_CONFIG } from '@winreloc/core'
import { RelocateErrorCode } from '@winreloc/core'
import {
  CLI_ALL_LINKED,
  CLI_CANCELLED,
  CLI_CANDIDATE_MORE,
  CLI_COL_LABEL,
  CLI_COL_NAME,
  CLI_COL_SIZE,
  CLI_CANDIDATE_TITLE,
  CLI_CANNOT_MOVE,
  CLI_CHOOSE_ACTION,
  CLI_CHOOSE_DRIVE,
  CLI_CONFIRM_START,
  CLI_CURRENT_PROFILE,
  CLI_DEFAULT_SUMMARY,
  CLI_DETAIL_CONTENT,
  CLI_DETAIL_EMPTY,
  CLI_DETAIL_LABEL,
  CLI_DETAIL_PATH,
  CLI_DETAIL_SIZE,
  CLI_DETAIL_UNLISTED,
  CLI_DRIVE_FREE,
  CLI_DRY_RUN,
  CLI_EMPTY_PATH,
  CLI_ENTER_FULL_PATH,
  CLI_ENTER_YN,
  CLI_FAILED,
  CLI_FAILURE_DETAILS,
  CLI_FULL_PATH_PROMPT,
  CLI_ITEM_DONE,
  CLI_ITEM_FAILED,
  CLI_ITEM_PROGRESS,
  CLI_PARALLEL_COPY,
  CLI_LABEL_DESCEND,
  CLI_LABEL_LINKED,
  CLI_LABEL_RECOMMENDED,
  CLI_LABEL_SENSITIVE,
  CLI_LABEL_SYSTEM,
  CLI_LABEL_TEMP,
  CLI_LINK_SHORT,
  CLI_LIST_SEPARATOR,
  CLI_MENU_ALL,
  CLI_MENU_DETAIL,
  CLI_MENU_ENTER,
  CLI_MENU_EXCLUDE,
  CLI_MENU_INCLUDE,
  CLI_MENU_MORE,
  CLI_MENU_PATH,
  CLI_MENU_TITLE,
  CLI_NESTED_EMPTY,
  CLI_NESTED_PATH_PROMPT,
  CLI_NESTED_PICK_PROMPT,
  CLI_NESTED_SCANNING,
  CLI_NESTED_SYNTAX,
  CLI_NESTED_TITLE,
  CLI_NO_CANDIDATES,
  CLI_NONE_SELECTED,
  CLI_NOT_IN_DEFAULT,
  CLI_PROFILE_CONFIRM,
  CLI_SCAN_ROOT_HINT,
  CLI_SCAN_ROOT_LOCAL,
  CLI_FOLDER_TOO_BIG,
  CLI_SIZE_CAPPED,
  CLI_SIZE_PENDING,
  CLI_UNSIZED_NO_DEFAULT,
  CLI_RESUME,
  CLI_SCANNING,
  CLI_SELECTION_SENSITIVE,
  CLI_SENSITIVE_COUNT,
  CLI_SENSITIVE_SHORT,
  CLI_ALREADY_LINKED,
  CLI_SPACE_OK,
  CLI_SUMMARY,
  CLI_TARGET_CONFIRM,
  CLI_TARGET_FREE,
  CLI_TEMP_NOTE,
  CLI_TOTAL_TO_MOVE,
  CLI_UNRECOGNIZED,
  CLI_WIZARD_SAME_DISK,
} from '@winreloc/core'
import { ERR_NO_FIXED_DRIVE, ERR_PROFILE_INVALID, ERR_SYSTEM_DIRECTORY } from '@winreloc/core'
import { MessageCatalog, createRelocateError } from '@winreloc/core'
import type { DestinationService } from '@winreloc/core'
import { formatBytes } from '@winreloc/core'
import type { DriveQueryInterface, FileSystemGatewayInterface } from '@winreloc/core'
import {
  MoveStrategy,
  RelocateStatus,
  SelectionKind,
  type DirectoryCandidateType,
  type DriveInfoType,
  type RelocateAssessmentType,
  type WizardOptionsType,
} from '@winreloc/core'
import { isSameOrInside, normalizePath, samePath } from '@winreloc/core'
import { systemErrorCode } from '@winreloc/core'
import type { RelocateService } from '@winreloc/core'
import type { ScanService } from '@winreloc/core'
import { ProfilePath } from '@winreloc/core'
import { SpaceBudget } from '@winreloc/core'
import type { SelectionParser } from './SelectionParser'
import type { SpaceService } from '@winreloc/core'
import { clipDisplay, displayWidth, padDisplay } from './DisplayWidth'
import { BatchProgressReporter } from './BatchProgressReporter'
import { TaskPool } from './TaskPool'
import { parseConfirmation } from './ConfirmUtil'
import { closeProgramText, doNotTouchText } from './MoveCaution'
import type { PromptServiceInterface, SelectItemType } from './PromptServiceInterface'
import type { RelocationPresenter } from './RelocationPresenter'
import type { TextOutputInterface } from './TextOutputInterface'

const CUSTOM_PATH_VALUE = '__custom_path__'

interface PlannedItem {
  readonly candidate: DirectoryCandidateType
  readonly assessment: RelocateAssessmentType
}

interface MoveTally {
  success: number
  skipped: number
  readonly failed: Array<{ name: string; message: string }>
}

/**
 * 四步向导：确认用户、选择目录、确认目标，然后迁移。
 * 同盘改名逐个做。跨盘复制按 jobs 并行，默认 2，最多 4。
 * 单个目录失败不影响其余目录。
 */
export class InteractiveWizard {
  protected readonly profilePaths = new ProfilePath()
  protected activeProfile = ''
  public constructor(
    protected readonly scanService: ScanService,
    protected readonly destinationService: DestinationService,
    protected readonly spaceService: SpaceService,
    protected readonly relocateService: RelocateService,
    protected readonly gateway: FileSystemGatewayInterface,
    protected readonly driveQuery: DriveQueryInterface,
    protected readonly presenter: RelocationPresenter,
    protected readonly prompt: PromptServiceInterface,
    protected readonly output: TextOutputInterface,
    protected readonly selectionParser: SelectionParser,
    protected readonly messages: MessageCatalog = new MessageCatalog(),
  ) {}

  protected t(key: string, values: Readonly<Record<string, string | number>> = {}): string {
    return this.messages.text(key, values)
  }

  public async run(options: WizardOptionsType): Promise<number> {
    const location = await this.confirmScanRoot(normalizePath(options.profilePath), options)
    const profilePath = location.profilePath
    this.activeProfile = profilePath
    this.output.writeLine(this.t(CLI_SCANNING))
    const onDirectory = (name: string, fileBytes: number) => {
      this.presenter.onProgress(fileBytes, -1, name)
    }
    const scan = samePath(location.scanRoot, profilePath)
      ? await this.scanService.scan(profilePath, onDirectory)
      : await this.scanService.listChildren(location.scanRoot, profilePath, onDirectory, false)
    this.output.writeLine('')
    for (const warning of scan.warnings) {
      this.output.writeLine(warning)
    }
    if (scan.candidates.length === 0) {
      this.output.writeLine(this.t(CLI_NO_CANDIDATES))
    }
    const selected = await this.chooseDirectories(this.annotate(scan.candidates), options.yes, profilePath)
    if (selected.length === 0) {
      this.output.writeLine(this.t(CLI_NONE_SELECTED))
      return 0
    }
    const rootPath = await this.confirmRoot(profilePath, options)
    if (rootPath === null) {
      this.output.writeLine(this.t(CLI_CANCELLED))
      return 0
    }
    const plans = await this.plan(selected, rootPath, options.cwd)
    this.printPlan(rootPath, plans)
    const movable = plans.filter((item) => !item.assessment.skip)
    if (movable.length === 0) {
      this.output.writeLine(this.t(CLI_ALL_LINKED))
      return 0
    }
    const copyBytes = movable
      .filter((item) => item.assessment.countsTowardSpace)
      .reduce((sum, item) => sum + item.assessment.bytes, 0)
    const freeBytes = movable[0]?.assessment.freeBytes ?? 0
    const renameOnly = movable.every((item) => item.assessment.strategy === MoveStrategy.rename)
    if (renameOnly) {
      this.output.writeLine(this.t(CLI_WIZARD_SAME_DISK))
    } else if (!this.spaceService.hasEnough(freeBytes, copyBytes)) {
      this.output.writeLine(this.spaceService.deficitText(freeBytes, copyBytes))
      return 1
    } else {
      this.output.writeLine(this.t(CLI_TOTAL_TO_MOVE, { size: formatBytes(copyBytes) }))
      this.output.writeLine(this.t(CLI_TARGET_FREE, { size: formatBytes(freeBytes) }))
      this.output.writeLine(this.t(CLI_SPACE_OK))
    }
    if (options.dryRun) {
      this.output.writeLine(this.t(CLI_DRY_RUN))
      return 0
    }
    this.output.writeLine(closeProgramText(movable.map((item) => item.candidate.name), this.messages))
    if (!options.yes && !(await this.confirm(this.t(CLI_CONFIRM_START)))) {
      this.output.writeLine(this.t(CLI_CANCELLED))
      return 0
    }
    const touched = movable.flatMap((item) => [item.assessment.sourcePath, item.assessment.targetPath])
    this.output.writeLine(doNotTouchText(touched, this.messages))
    return this.execute(plans, options.cwd, options.jobs)
  }

  protected async confirmScanRoot(
    profilePath: string,
    options: WizardOptionsType,
  ): Promise<{ profilePath: string; scanRoot: string }> {
    if (options.yes) {
      return { profilePath, scanRoot: profilePath }
    }
    this.output.writeLine(this.t(CLI_CURRENT_PROFILE, { path: profilePath }))
    this.output.writeLine(this.t(CLI_SCAN_ROOT_HINT))
    this.output.writeLine(this.t(CLI_SCAN_ROOT_LOCAL))
    while (true) {
      const answer = (await this.prompt.question(this.t(CLI_PROFILE_CONFIRM))).trim()
      if (answer === '' || answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes') {
        return { profilePath, scanRoot: profilePath }
      }
      const input = answer === '1' ? 'AppData' : answer
      const located = await this.locateScanRoot(profilePath, input)
      if (located !== null) {
        return located
      }
    }
  }

  protected async locateScanRoot(
    profilePath: string,
    input: string,
  ): Promise<{ profilePath: string; scanRoot: string } | null> {
    try {
      let profile = profilePath
      let scanRoot = profilePath
      if (this.isAbsoluteInput(input)) {
        const absolute = normalizePath(input)
        if (isSameOrInside(profilePath, absolute)) {
          scanRoot = absolute
        } else {
          profile = absolute
          scanRoot = absolute
        }
      } else {
        scanRoot = this.profilePaths.resolve(profilePath, input)
      }
      const stat = await this.gateway.lstat(scanRoot).catch(() => null)
      if (stat === null || !stat.directory || stat.symbolicLink) {
        this.output.writeLine(this.messages.errorText(
          createRelocateError(RelocateErrorCode.invalidArgument, ERR_PROFILE_INVALID, { path: scanRoot }),
        ))
        return null
      }
      return { profilePath: profile, scanRoot }
    } catch (error) {
      this.output.writeLine(this.messages.errorText(error))
      return null
    }
  }

  protected isAbsoluteInput(input: string): boolean {
    return /^[a-zA-Z]:[\\/]/.test(input) || input.startsWith('\\\\')
  }

  protected async chooseDirectories(
    candidates: readonly DirectoryCandidateType[],
    yes: boolean,
    profilePath: string,
  ): Promise<readonly DirectoryCandidateType[]> {
    let current = [...candidates]
    let defaults = this.defaultCandidates(current)
    if (yes) {
      return defaults
    }
    let showAll = false
    this.printCandidates(current, showAll)
    this.printLayerHint(current, defaults)
    this.printMenu()
    while (true) {
      const answer = await this.prompt.question(this.t(CLI_CHOOSE_ACTION))
      const action = this.selectionParser.parse(answer, current.length)
      if (action.kind === SelectionKind.invalid) {
        if (this.looksLikeTypedPath(answer)) {
          const opened = await this.openTyped(profilePath, answer.trim())
          if (opened.status === 'picked') {
            return opened.picked
          }
          if (opened.status === 'listed') {
            current = opened.candidates
            defaults = this.defaultCandidates(current)
            showAll = true
            this.printCandidates(current, true)
            this.printLayerHint(current, defaults)
          }
          continue
        }
        this.output.writeLine(action.message ?? this.t(CLI_UNRECOGNIZED))
        continue
      }
      if (action.kind === SelectionKind.path) {
        const picked = await this.chooseNested(profilePath)
        if (picked === null) {
          continue
        }
        if (picked.length === 0) {
          this.output.writeLine(this.t(CLI_NONE_SELECTED))
          continue
        }
        return picked
      }
      if (action.kind === SelectionKind.more) {
        showAll = true
        this.printCandidates(current, true)
        continue
      }
      if (action.kind === SelectionKind.detail) {
        const index = action.indexes[0]
        if (index === undefined) {
          continue
        }
        await this.printDetail(current[index - 1])
        continue
      }
      if (action.kind === SelectionKind.acceptDefault) {
        if (this.hasUnmeasured(current)) {
          this.output.writeLine(this.t(CLI_UNSIZED_NO_DEFAULT))
          continue
        }
        return defaults
      }
      if (action.kind === SelectionKind.all) {
        if (this.hasUnmeasured(current)) {
          this.output.writeLine(this.t(CLI_UNSIZED_NO_DEFAULT))
          continue
        }
        const picked = current.filter((candidate) => !candidate.link && candidate.skipReason === null)
        const sensitive = picked.filter((candidate) => candidate.sensitive).length
        if (sensitive > 0) {
          this.output.writeLine(this.t(CLI_SENSITIVE_COUNT, { count: sensitive }))
        }
        return picked
      }
      if (action.kind === SelectionKind.exclude) {
        const outside = action.indexes.filter((index) => !this.scanService.isDefaultCandidate(current[index - 1]))
        if (outside.length > 0) {
          this.output.writeLine(this.t(CLI_NOT_IN_DEFAULT, { indexes: outside.join(',') }))
          continue
        }
        const excluded = new Set(action.indexes)
        return defaults.filter((candidate) => !excluded.has(current.indexOf(candidate) + 1))
      }
      const picked = action.indexes.map((index) => current[index - 1])
      const blocked = picked.filter((candidate) => candidate.link || candidate.skipReason !== null)
      if (blocked.length > 0) {
        this.output.writeLine(this.t(CLI_CANNOT_MOVE, {
          names: blocked.map((candidate) => candidate.name).join(this.t(CLI_LIST_SEPARATOR)),
        }))
        continue
      }
      const opened = await this.openSelection(profilePath, picked)
      if (opened !== null) {
        current = opened
        defaults = this.defaultCandidates(current)
        showAll = true
        this.printCandidates(current, true)
        this.printLayerHint(current, defaults)
        continue
      }
      if (picked.some((candidate) => candidate.sensitive)) {
        this.output.writeLine(this.t(CLI_SELECTION_SENSITIVE))
      }
      return picked
    }
  }

  protected async confirmRoot(profilePath: string, options: WizardOptionsType): Promise<string | null> {
    const drives = await this.listDrives()
    if (options.yes) {
      return this.destinationService.resolveRoot({
        profilePath,
        rawDestination: null,
        drives,
      })
    }
    if (drives.length === 0) {
      throw createRelocateError(RelocateErrorCode.destinationRequired, ERR_NO_FIXED_DRIVE)
    }
    const items: SelectItemType[] = [
      ...drives.map((drive) => ({
        value: drive.letter,
        label: this.t(CLI_DRIVE_FREE, { letter: drive.letter, size: formatBytes(drive.freeBytes) }),
      })),
      { value: CUSTOM_PATH_VALUE, label: this.t(CLI_ENTER_FULL_PATH) },
    ]
    const preferred = items.findIndex((item) => item.value !== 'C' && item.value !== CUSTOM_PATH_VALUE)
    const choice = await this.prompt.select(this.t(CLI_CHOOSE_DRIVE), items, preferred < 0 ? 0 : preferred)
    if (choice === null) {
      return null
    }
    if (choice === CUSTOM_PATH_VALUE) {
      return this.askCustomRoot(profilePath, drives, options)
    }
    return this.destinationService.resolveRoot({
      profilePath,
      rawDestination: choice,
      drives,
    })
  }

  protected async askCustomRoot(
    profilePath: string,
    drives: readonly DriveInfoType[],
    options: WizardOptionsType,
  ): Promise<string | null> {
    while (true) {
      const answer = await this.prompt.question(this.t(CLI_FULL_PATH_PROMPT))
      if (answer.toLowerCase() === 'n') {
        return this.confirmRoot(profilePath, options)
      }
      if (answer === '') {
        this.output.writeLine(this.t(CLI_EMPTY_PATH))
        continue
      }
      try {
        return this.destinationService.resolveRoot({
          profilePath,
          rawDestination: answer,
          drives,
        })
      } catch (error) {
        this.output.writeLine(this.messages.errorText(error))
      }
    }
  }

  protected async listDrives() {
    return this.driveQuery.listFixedDrives()
  }

  protected async plan(
    selected: readonly DirectoryCandidateType[],
    rootPath: string,
    cwd: string,
  ): Promise<readonly PlannedItem[]> {
    const plans: PlannedItem[] = []
    for (const candidate of selected) {
      const targetPath = this.destinationService.childTarget(rootPath, candidate.name)
      const assessment = await this.relocateService.assess(
        candidate.absolutePath,
        targetPath,
        cwd,
        this.presenter,
      )
      plans.push({ candidate, assessment })
    }
    return plans
  }

  protected printPlan(rootPath: string, plans: readonly PlannedItem[]): void {
    this.output.writeLine(this.t(CLI_TARGET_CONFIRM))
    this.output.writeLine(`  ${rootPath}`)
    for (const plan of plans) {
      const note = plan.assessment.skip ? this.t(CLI_LINK_SHORT) : formatBytes(plan.assessment.bytes)
      this.output.writeLine(`  ├── ${plan.candidate.name}    (${note})`)
    }
  }

  protected async execute(plans: readonly PlannedItem[], cwd: string, jobs: number): Promise<number> {
    const tally: MoveTally = {
      success: 0,
      skipped: plans.filter((plan) => plan.assessment.skip).length,
      failed: [],
    }
    const runnable = plans.filter((plan) => !plan.assessment.skip)
    const renames = runnable.filter((plan) => plan.assessment.strategy === MoveStrategy.rename)
    const copies = runnable.filter((plan) => plan.assessment.strategy === MoveStrategy.copy)
    let index = 0
    for (const plan of renames) {
      index += 1
      await this.runSerial(plan, index, runnable.length, cwd, tally)
    }
    if (copies.length > 1 && jobs > 1) {
      await this.runCopies(copies, cwd, jobs, tally)
    } else {
      for (const plan of copies) {
        index += 1
        await this.runSerial(plan, index, runnable.length, cwd, tally)
      }
    }
    this.printSummary(tally)
    return tally.failed.length > 0 ? 1 : 0
  }

  protected async runSerial(
    plan: PlannedItem,
    index: number,
    count: number,
    cwd: string,
    tally: MoveTally,
  ): Promise<void> {
    this.output.writeLine(this.t(CLI_ITEM_PROGRESS, {
      index,
      count,
      name: plan.candidate.name,
    }))
    if (plan.assessment.unfinished) {
      this.output.writeLine(this.t(CLI_RESUME))
    }
    if (plan.assessment.sensitive) {
      this.output.writeLine(this.t(CLI_SENSITIVE_SHORT, { name: plan.candidate.name }))
    }
    try {
      const outcome = await this.relocateService.relocate({
        sourcePath: plan.assessment.sourcePath,
        targetPath: plan.assessment.targetPath,
        cwd,
        reporter: this.presenter,
      })
      if (outcome.status === RelocateStatus.skipped) {
        tally.skipped += 1
        this.output.writeLine(this.t(CLI_ALREADY_LINKED))
      } else {
        tally.success += 1
        this.presenter.printJunctionDone()
      }
    } catch (error) {
      const message = this.messages.errorText(error)
      tally.failed.push({ name: plan.candidate.name, message })
      this.output.writeLine(this.t(CLI_FAILED, { message }))
    }
  }

  protected async runCopies(
    plans: readonly PlannedItem[],
    cwd: string,
    jobs: number,
    tally: MoveTally,
  ): Promise<void> {
    const budget = new SpaceBudget(await this.copyBudgetFree(plans), this.spaceService)
    const batch = new BatchProgressReporter(this.output, this.messages)
    const width = Math.min(jobs, plans.length)
    this.output.writeLine(this.t(CLI_PARALLEL_COPY, { count: plans.length, jobs: width }))
    await new TaskPool().run(plans, width, async (plan) => {
      await this.runOneCopy(plan, cwd, budget, batch, tally)
    })
  }

  protected async runOneCopy(
    plan: PlannedItem,
    cwd: string,
    budget: SpaceBudget,
    batch: BatchProgressReporter,
    tally: MoveTally,
  ): Promise<void> {
    const name = plan.candidate.name
    if (plan.assessment.unfinished) {
      this.output.writeLine(this.t(CLI_RESUME))
    }
    if (plan.assessment.sensitive) {
      this.output.writeLine(this.t(CLI_SENSITIVE_SHORT, { name }))
    }
    const bytes = plan.assessment.bytes
    const reserve = plan.assessment.countsTowardSpace
    if (reserve && !budget.tryReserve(bytes)) {
      const message = this.spaceService.deficitText(budget.remaining(), bytes)
      tally.failed.push({ name, message })
      this.output.writeLine(this.t(CLI_ITEM_FAILED, { name, message }))
      return
    }
    batch.noteActive(name)
    try {
      const outcome = await this.relocateService.relocate({
        sourcePath: plan.assessment.sourcePath,
        targetPath: plan.assessment.targetPath,
        cwd,
        reporter: batch.reporterFor(name),
        spaceReserved: reserve,
      })
      if (outcome.status === RelocateStatus.skipped) {
        if (reserve) {
          budget.release(bytes)
        }
        tally.skipped += 1
        this.output.writeLine(this.t(CLI_ALREADY_LINKED))
        return
      }
      tally.success += 1
      this.output.writeLine(this.t(CLI_ITEM_DONE, { name }))
    } catch (error) {
      if (reserve && await this.copyWasRolledBack(plan)) {
        budget.release(bytes)
      }
      const message = this.messages.errorText(error)
      tally.failed.push({ name, message })
      this.output.writeLine(this.t(CLI_ITEM_FAILED, { name, message }))
    } finally {
      batch.noteFinished(name)
    }
  }

  protected async copyBudgetFree(plans: readonly PlannedItem[]): Promise<number> {
    const live = await this.gateway.freeBytes(plans[0].assessment.targetPath)
    const credit = plans.reduce((sum, plan) => sum + plan.assessment.reclaimableBytes, 0)
    return live + credit
  }

  protected async copyWasRolledBack(plan: PlannedItem): Promise<boolean> {
    try {
      const target = plan.assessment.targetPath
      const staging = `${normalizePath(target)}${RELOCATE_CONFIG.stagingSuffix}`
      const targetLeft = await this.pathExists(target)
      const stagingLeft = await this.pathExists(staging)
      return !targetLeft && !stagingLeft
    } catch {
      return false
    }
  }

  protected async pathExists(targetPath: string): Promise<boolean> {
    try {
      await this.gateway.lstat(targetPath)
      return true
    } catch (error) {
      if (systemErrorCode(error) === 'ENOENT') {
        return false
      }
      throw error
    }
  }

  protected printSummary(tally: MoveTally): void {
    this.output.writeLine(this.t(CLI_SUMMARY, {
      success: tally.success,
      skipped: tally.skipped,
      failed: tally.failed.length,
    }))
    if (tally.failed.length === 0) {
      return
    }
    this.output.writeLine('')
    this.output.writeLine(this.t(CLI_FAILURE_DETAILS))
    for (const item of tally.failed) {
      this.output.writeLine(`  ${item.name}: ${item.message}`)
    }
  }

  protected printCandidates(candidates: readonly DirectoryCandidateType[], showAll: boolean): void {
    const limit = showAll ? candidates.length : Math.min(candidates.length, RELOCATE_CONFIG.previewLimit)
    const visible = candidates.slice(0, limit)
    this.output.writeLine(this.listTitle(visible))
    this.output.writeLine('')
    for (const line of this.candidateLines(visible)) {
      this.output.writeLine(line)
    }
    if (!showAll && candidates.length > limit) {
      this.output.writeLine(this.t(CLI_CANDIDATE_MORE, { count: candidates.length - limit }))
    }
  }

  protected listTitle(candidates: readonly DirectoryCandidateType[]): string {
    const parents = new Set(candidates.map((candidate) => path.win32.dirname(candidate.name)))
    const parent = parents.size === 1 ? [...parents][0] : ''
    if (parent !== undefined && parent !== '' && parent !== '.') {
      return this.t(CLI_NESTED_TITLE, { path: parent })
    }
    return this.t(CLI_CANDIDATE_TITLE)
  }

  protected listName(candidate: DirectoryCandidateType): string {
    const base = path.win32.basename(candidate.name)
    return base === '' ? candidate.name : base
  }

  protected candidateLines(candidates: readonly DirectoryCandidateType[]): string[] {
    const nameLimit = 32
    const rows = candidates.map((candidate, index) => ({
      index: String(index + 1),
      name: clipDisplay(this.listName(candidate), nameLimit),
      size: this.sizeText(candidate),
      label: this.labelOf(candidate),
    }))
    const indexWidth = Math.max(1, ...rows.map((row) => displayWidth(row.index)))
    const nameWidth = Math.max(
      displayWidth(this.t(CLI_COL_NAME)),
      ...rows.map((row) => displayWidth(row.name)),
    )
    const sizeWidth = Math.max(
      displayWidth(this.t(CLI_COL_SIZE)),
      ...rows.map((row) => displayWidth(row.size)),
    )
    const header = [
      padDisplay('#', indexWidth, 'end'),
      padDisplay(this.t(CLI_COL_NAME), nameWidth),
      padDisplay(this.t(CLI_COL_SIZE), sizeWidth, 'end'),
      this.t(CLI_COL_LABEL),
    ].join('  ')
    return [
      `  ${header}`,
      ...rows.map((row) => `  ${[
        padDisplay(row.index, indexWidth, 'end'),
        padDisplay(row.name, nameWidth),
        padDisplay(row.size, sizeWidth, 'end'),
        row.label,
      ].join('  ')}`),
    ]
  }

  protected printDefaultSummary(defaults: readonly DirectoryCandidateType[]): void {
    const total = defaults.reduce((sum, candidate) => sum + candidate.sizeBytes, 0)
    this.output.writeLine(this.t(CLI_DEFAULT_SUMMARY, { count: defaults.length, size: formatBytes(total) }))
  }

  protected printMenu(): void {
    this.output.writeLine(this.t(CLI_MENU_TITLE))
    this.output.writeLine(this.t(CLI_MENU_ENTER))
    this.output.writeLine(this.t(CLI_MENU_INCLUDE))
    this.output.writeLine(this.t(CLI_MENU_EXCLUDE))
    this.output.writeLine(this.t(CLI_MENU_ALL))
    this.output.writeLine(this.t(CLI_MENU_DETAIL))
    this.output.writeLine(this.t(CLI_MENU_MORE))
    this.output.writeLine(this.t(CLI_MENU_PATH))
  }

  protected async chooseNested(profilePath: string): Promise<readonly DirectoryCandidateType[] | null> {
    let listed: readonly DirectoryCandidateType[] | null = null
    while (true) {
      const answer = await this.prompt.question(this.t(listed ? CLI_NESTED_PICK_PROMPT : CLI_NESTED_PATH_PROMPT))
      const trimmed = answer.trim()
      if (trimmed.toLowerCase() === 'n') {
        return null
      }
      if (trimmed === '') {
        this.output.writeLine(this.t(CLI_EMPTY_PATH))
        continue
      }
      if (listed && this.looksLikeSelection(trimmed)) {
        const choice = this.resolveListed(listed, trimmed)
        if (choice.status === 'done') {
          const drilled = await this.openSelection(profilePath, choice.picked)
          if (drilled !== null) {
            listed = drilled
            this.printNestedRows(drilled)
            continue
          }
          this.warnTemp(choice.picked)
          return choice.picked
        }
        if (choice.status === 'descend') {
          listed = await this.showChildren(profilePath, choice.candidate.absolutePath, choice.candidate.name)
        }
        continue
      }
      let relative = ''
      try {
        relative = this.profilePaths.parse(trimmed)
      } catch (error) {
        this.output.writeLine(this.messages.errorText(error))
        continue
      }
      const absolute = this.profilePaths.resolve(profilePath, relative)
      if (this.profilePaths.kind(relative) === 'system') {
        this.output.writeLine(this.messages.errorText(
          createRelocateError(RelocateErrorCode.invalidArgument, ERR_SYSTEM_DIRECTORY, { path: relative }),
        ))
        continue
      }
      const children = await this.showChildren(profilePath, absolute, relative)
      if (children.length > 0 || this.profilePaths.kind(relative) === 'container') {
        listed = children
        continue
      }
      try {
        const candidate = await this.scanService.candidateAt(absolute, relative, (name, fileBytes) => {
          this.presenter.onProgress(fileBytes, -1, name)
        })
        if (candidate.link || candidate.skipReason !== null) {
          this.output.writeLine(this.t(CLI_CANNOT_MOVE, { names: candidate.name }))
          continue
        }
        this.warnTemp([candidate])
        return [candidate]
      } catch (error) {
        this.output.writeLine(this.messages.errorText(error))
      }
    }
  }

  protected async showChildren(
    profilePath: string,
    parentPath: string,
    relativePath: string,
  ): Promise<readonly DirectoryCandidateType[]> {
    this.output.writeLine(this.t(CLI_NESTED_SCANNING, { path: relativePath }))
    const scan = await this.scanService.listChildren(parentPath, profilePath, (name, fileBytes) => {
      this.presenter.onProgress(fileBytes, -1, name)
    }, true, RELOCATE_CONFIG.maxFolderBytes)
    this.output.writeLine('')
    for (const warning of scan.warnings) {
      this.output.writeLine(warning)
    }
    if (scan.candidates.length === 0) {
      this.output.writeLine(this.t(CLI_NESTED_EMPTY))
      return []
    }
    const annotated = this.annotate(scan.candidates)
    this.output.writeLine(this.t(CLI_NESTED_TITLE, { path: relativePath }))
    this.printNestedRows(annotated)
    return annotated
  }

  protected printNestedRows(candidates: readonly DirectoryCandidateType[]): void {
    for (const line of this.candidateLines([...candidates])) {
      this.output.writeLine(line)
    }
  }

  protected resolveListed(
    listed: readonly DirectoryCandidateType[],
    answer: string,
  ): { status: 'invalid' } | { status: 'descend'; candidate: DirectoryCandidateType } | { status: 'done'; picked: readonly DirectoryCandidateType[] } {
    const action = this.selectionParser.parse(answer, listed.length)
    const unsupported = action.kind === SelectionKind.invalid
      || action.kind === SelectionKind.exclude
      || action.kind === SelectionKind.more
      || action.kind === SelectionKind.detail
      || action.kind === SelectionKind.path
      || action.kind === SelectionKind.acceptDefault
    if (unsupported) {
      this.output.writeLine(action.message ?? this.t(CLI_NESTED_SYNTAX))
      return { status: 'invalid' }
    }
    if (action.kind === SelectionKind.all && this.hasUnmeasured(listed)) {
      this.output.writeLine(this.t(CLI_UNSIZED_NO_DEFAULT))
      return { status: 'invalid' }
    }
    const picked = action.kind === SelectionKind.all
      ? listed.filter((candidate) => this.canMoveNested(candidate))
      : action.indexes.map((index) => listed[index - 1])
    if (picked.length === 0) {
      this.output.writeLine(this.t(CLI_NONE_SELECTED))
      return { status: 'invalid' }
    }
    const containers = picked.filter((candidate) => this.profileKind(candidate) === 'container')
    if (containers.length === 1 && picked.length === 1) {
      return { status: 'descend', candidate: containers[0] }
    }
    if (containers.length > 0 || picked.some((candidate) => !this.canMoveNested(candidate))) {
      this.output.writeLine(this.t(CLI_NESTED_SYNTAX))
      return { status: 'invalid' }
    }
    return { status: 'done', picked }
  }

  protected canMoveNested(candidate: DirectoryCandidateType): boolean {
    return !candidate.link
      && candidate.skipReason === null
      && this.profileKind(candidate) === null
  }

  protected warnTemp(candidates: readonly DirectoryCandidateType[]): void {
    for (const candidate of candidates) {
      if (this.profilePaths.isTemp(this.relativeOf(candidate.absolutePath))) {
        this.output.writeLine(this.t(CLI_TEMP_NOTE, { path: candidate.name }))
      }
    }
  }

  protected looksLikeSelection(input: string): boolean {
    if (input === '?' || input.toLowerCase() === 'all' || input.toLowerCase() === 'more') {
      return true
    }
    if (/^\?\s*\d+$/.test(input)) {
      return true
    }
    const tokens = input.split(/[,，]/).map((token) => token.trim()).filter((token) => token !== '')
    return tokens.length > 0 && tokens.every((token) => /^-?\d+$/.test(token))
  }

  protected async printDetail(candidate: DirectoryCandidateType): Promise<void> {
    this.output.writeLine(candidate.name)
    this.output.writeLine(this.t(CLI_DETAIL_PATH, { path: candidate.absolutePath }))
    this.output.writeLine(this.t(CLI_DETAIL_SIZE, { size: this.sizeText(candidate) }))
    this.output.writeLine(this.t(CLI_DETAIL_LABEL, { label: this.labelOf(candidate) }))
    if (candidate.link || candidate.skipReason !== null) {
      return
    }
    try {
      const names = await this.gateway.readdir(candidate.absolutePath)
      const preview = names.slice(0, 8)
      const suffix = names.length > 8 ? '…' : ''
      const content = `${preview.join(this.t(CLI_LIST_SEPARATOR)) || this.t(CLI_DETAIL_EMPTY)}${suffix}`
      this.output.writeLine(this.t(CLI_DETAIL_CONTENT, { content }))
    } catch {
      this.output.writeLine(this.t(CLI_DETAIL_UNLISTED))
    }
  }

  protected labelOf(candidate: DirectoryCandidateType): string {
    if (candidate.link) {
      return this.t(CLI_LABEL_LINKED)
    }
    if (candidate.skipReason) {
      return candidate.skipReason
    }
    if (candidate.sensitive) {
      return this.t(CLI_LABEL_SENSITIVE)
    }
    if (this.profilePaths.isTemp(this.relativeOf(candidate.absolutePath))) {
      return this.t(CLI_LABEL_TEMP)
    }
    if (this.profileKind(candidate) === 'container' || candidate.sizeCapped) {
      return this.t(CLI_LABEL_DESCEND)
    }
    return this.t(CLI_LABEL_RECOMMENDED)
  }

  protected printLayerHint(
    candidates: readonly DirectoryCandidateType[],
    defaults: readonly DirectoryCandidateType[],
  ): void {
    if (this.hasUnmeasured(candidates)) {
      this.output.writeLine(this.t(CLI_UNSIZED_NO_DEFAULT))
      return
    }
    this.printDefaultSummary(defaults)
  }

  protected sizeText(candidate: DirectoryCandidateType): string {
    if (!candidate.measured) {
      return this.t(CLI_SIZE_PENDING)
    }
    if (candidate.sizeCapped) {
      return this.t(CLI_SIZE_CAPPED, { size: formatBytes(RELOCATE_CONFIG.maxFolderBytes) })
    }
    return formatBytes(candidate.sizeBytes)
  }

  protected hasUnmeasured(candidates: readonly DirectoryCandidateType[]): boolean {
    return candidates.some((candidate) => !candidate.measured && !candidate.link && candidate.skipReason === null)
  }

  protected async readChildren(
    profilePath: string,
    parentPath: string,
    label: string,
  ): Promise<DirectoryCandidateType[]> {
    this.output.writeLine(this.t(CLI_NESTED_SCANNING, { path: label }))
    const scan = await this.scanService.listChildren(parentPath, profilePath, (name, fileBytes) => {
      this.presenter.onProgress(fileBytes, -1, name)
    }, true, RELOCATE_CONFIG.maxFolderBytes)
    this.output.writeLine('')
    for (const warning of scan.warnings) {
      this.output.writeLine(warning)
    }
    if (scan.candidates.length === 0) {
      this.output.writeLine(this.t(CLI_NESTED_EMPTY))
    }
    return this.annotate(scan.candidates)
  }

  protected async openSelection(
    profilePath: string,
    picked: readonly DirectoryCandidateType[],
  ): Promise<DirectoryCandidateType[] | null> {
    if (picked.length !== 1) {
      return null
    }
    const candidate = picked[0]
    const relative = this.relativeOf(candidate.absolutePath)
    if (candidate.sizeCapped) {
      this.output.writeLine(this.t(CLI_FOLDER_TOO_BIG, {
        path: relative,
        size: formatBytes(RELOCATE_CONFIG.maxFolderBytes),
      }))
      return this.readChildren(profilePath, candidate.absolutePath, relative)
    }
    if (this.profileKind(candidate) === 'container') {
      return this.readChildren(profilePath, candidate.absolutePath, relative)
    }
    if (candidate.measured || candidate.link || candidate.skipReason !== null) {
      return null
    }
    const scan = await this.scanService.listChildren(candidate.absolutePath, profilePath, undefined, false)
    if (scan.candidates.length === 0) {
      return null
    }
    const tooBig = await this.scanService.exceeds(
      candidate.absolutePath,
      RELOCATE_CONFIG.maxFolderBytes,
      (fileBytes) => this.presenter.onProgress(fileBytes, -1, candidate.name),
    )
    if (!tooBig) {
      return null
    }
    this.output.writeLine(this.t(CLI_FOLDER_TOO_BIG, {
      path: candidate.name,
      size: formatBytes(RELOCATE_CONFIG.maxFolderBytes),
    }))
    return this.readChildren(profilePath, candidate.absolutePath, this.relativeOf(candidate.absolutePath))
  }

  protected annotate(candidates: readonly DirectoryCandidateType[]): DirectoryCandidateType[] {
    return candidates.map((candidate) => {
      if (candidate.link || candidate.skipReason !== null) {
        return candidate
      }
      if (this.profilePaths.kind(this.relativeOf(candidate.absolutePath)) === 'system') {
        return { ...candidate, skipReason: this.t(CLI_LABEL_SYSTEM) }
      }
      return candidate
    })
  }

  protected defaultCandidates(candidates: readonly DirectoryCandidateType[]): DirectoryCandidateType[] {
    return candidates.filter((candidate) =>
      this.scanService.isDefaultCandidate(candidate)
      && !candidate.sizeCapped
      && !this.profilePaths.isTemp(this.relativeOf(candidate.absolutePath)),
    )
  }

  protected looksLikeTypedPath(input: string): boolean {
    const trimmed = input.trim()
    if (trimmed.includes('\\') || trimmed.includes('/') || trimmed.startsWith('.')) {
      return true
    }
    return trimmed.split(/[\\/]/)[0]?.toLowerCase() === 'appdata'
  }

  protected async openTyped(
    profilePath: string,
    input: string,
  ): Promise<{ status: 'stay' } | { status: 'picked'; picked: DirectoryCandidateType[] } | { status: 'listed'; candidates: DirectoryCandidateType[] }> {
    let relative = ''
    try {
      relative = this.profilePaths.parse(input)
    } catch (error) {
      this.output.writeLine(this.messages.errorText(error))
      return { status: 'stay' }
    }
    if (this.profilePaths.kind(relative) === 'system') {
      this.output.writeLine(this.messages.errorText(
        createRelocateError(RelocateErrorCode.invalidArgument, ERR_SYSTEM_DIRECTORY, { path: relative }),
      ))
      return { status: 'stay' }
    }
    const absolute = this.profilePaths.resolve(profilePath, relative)
    const children = await this.readChildren(profilePath, absolute, relative)
    if (children.length > 0 || this.profilePaths.kind(relative) === 'container') {
      return { status: 'listed', candidates: children }
    }
    try {
      const candidate = await this.scanService.candidateAt(absolute, relative, (name, fileBytes) => {
        this.presenter.onProgress(fileBytes, -1, name)
      })
      const [annotated] = this.annotate([candidate])
      if (annotated.link || annotated.skipReason !== null) {
        this.output.writeLine(this.t(CLI_CANNOT_MOVE, { names: annotated.name }))
        return { status: 'stay' }
      }
      this.warnTemp([annotated])
      return { status: 'picked', picked: [annotated] }
    } catch (error) {
      this.output.writeLine(this.messages.errorText(error))
      return { status: 'stay' }
    }
  }

  protected profileKind(candidate: DirectoryCandidateType): ReturnType<ProfilePath['kind']> {
    return this.profilePaths.kind(this.relativeOf(candidate.absolutePath))
  }

  protected relativeOf(absolutePath: string): string {
    if (this.activeProfile === '') {
      return path.win32.basename(absolutePath)
    }
    const relative = path.win32.relative(this.activeProfile, absolutePath)
    return relative === '' ? path.win32.basename(absolutePath) : relative
  }

  protected async confirm(text: string): Promise<boolean> {
    while (true) {
      const answer = await this.prompt.question(text)
      const parsed = parseConfirmation(answer)
      if (parsed !== null) {
        return parsed
      }
      this.output.writeLine(this.t(CLI_ENTER_YN))
    }
  }
}
