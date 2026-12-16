import os from 'node:os'

import { ArgumentParser } from './ArgumentParser'
import { buildHelpText } from './CliHelp'
import { InstanceLock } from './InstanceLock'
import {
  CLI_ALREADY_LINKED,
  CLI_CANCELLED,
  CLI_CONFIRM_START,
  CLI_DONE,
  CLI_DRY_RUN,
  CLI_ENTER_YN,
  CLI_RESUME,
  CLI_SAME_VOLUME,
  CLI_SENSITIVE_DIRECT,
  CLI_TEMP_NOTE,
} from '@winreloc/core'
import { ERR_CONTAINER_DIRECTORY, ERR_SYSTEM_DIRECTORY } from '@winreloc/core'
import { MessageCatalog, createRelocateError } from '@winreloc/core'
import { DestinationService } from '@winreloc/core'
import { NodeDriveQuery } from '@winreloc/core'
import { NodeFileSystemGateway } from '@winreloc/core'
import type { DriveQueryInterface, FileSystemGatewayInterface } from '@winreloc/core'
import { RelocateErrorCode } from '@winreloc/core'
import { MoveStrategy, RelocateStatus, type ParsedCommandType, type RunContextType } from '@winreloc/core'
import { ProfilePath } from '@winreloc/core'
import { DirectoryTreeWalker } from '@winreloc/core'
import { RelocateService } from '@winreloc/core'
import { ScanService } from '@winreloc/core'
import { SelectionParser } from './SelectionParser'
import { SpaceService } from '@winreloc/core'
import { parseConfirmation } from './ConfirmUtil'
import { closeProgramText, doNotTouchText } from './MoveCaution'
import { ConsoleTextOutput } from './ConsoleTextOutput'
import { InteractiveWizard } from './InteractiveWizard'
import { NodePromptService } from './NodePromptService'
import type { PromptServiceInterface } from './PromptServiceInterface'
import { RelocationPresenter } from './RelocationPresenter'
import type { TextOutputInterface } from './TextOutputInterface'

/**
 * 命令行入口。
 * 组装各服务，并把直传模式和交互向导分开。
 */
export class CliApplication {
  protected readonly profilePaths = new ProfilePath()
  public constructor(
    protected readonly argumentParser: ArgumentParser,
    protected readonly driveQuery: DriveQueryInterface,
    protected readonly gateway: FileSystemGatewayInterface,
    protected readonly destinationService: DestinationService,
    protected readonly spaceService: SpaceService,
    protected readonly relocateService: RelocateService,
    protected readonly wizard: InteractiveWizard,
    protected readonly presenter: RelocationPresenter,
    protected readonly prompt: PromptServiceInterface,
    protected readonly output: TextOutputInterface,
    protected readonly lock: InstanceLock,
    protected readonly version: string,
    protected readonly messages: MessageCatalog,
  ) {}

  public static createDefault(version: string): CliApplication {
    const messages = new MessageCatalog()
    const output = new ConsoleTextOutput()
    const presenter = new RelocationPresenter(output, messages)
    const gateway = new NodeFileSystemGateway()
    const driveQuery = new NodeDriveQuery()
    const walker = new DirectoryTreeWalker(gateway)
    const spaceService = new SpaceService(messages)
    const relocateService = new RelocateService(gateway, walker, spaceService, messages)
    const scanService = new ScanService(gateway, walker, messages)
    const destinationService = new DestinationService()
    const prompt = new NodePromptService(messages)
    const wizard = new InteractiveWizard(
      scanService,
      destinationService,
      spaceService,
      relocateService,
      gateway,
      driveQuery,
      presenter,
      prompt,
      output,
      new SelectionParser(messages),
      messages,
    )
    return new CliApplication(
      new ArgumentParser(),
      driveQuery,
      gateway,
      destinationService,
      spaceService,
      relocateService,
      wizard,
      presenter,
      prompt,
      output,
      InstanceLock.createDefault(),
      version,
      messages,
    )
  }

  public async run(argv: readonly string[], context?: RunContextType): Promise<number> {
    let locked = false
    try {
      const locale = this.argumentParser.localeOf(argv)
      this.messages.use(locale)
      const parsed = this.argumentParser.parse(argv)
      if (parsed.help) {
        this.output.writeLine(buildHelpText(this.messages))
        return 0
      }
      if (parsed.version) {
        this.output.writeLine(this.version)
        return 0
      }
      await this.lock.acquire()
      locked = true
      const runtime: RunContextType = context ?? {
        profilePath: os.homedir(),
        cwd: process.cwd(),
      }
      if (parsed.directoryName === null) {
        return await this.wizard.run({
          profilePath: runtime.profilePath,
          cwd: runtime.cwd,
          dryRun: parsed.dryRun,
          yes: parsed.yes,
          jobs: parsed.jobs,
        })
      }
      return await this.runDirect(parsed, runtime)
    } catch (error) {
      this.output.writeLine(this.messages.errorText(error))
      return 1
    } finally {
      if (locked) {
        await this.lock.release()
      }
      this.prompt.close()
    }
  }

  protected async runDirect(parsed: ParsedCommandType, context: RunContextType): Promise<number> {
    const directoryName = parsed.directoryName
    if (directoryName === null) {
      return 1
    }
    const kind = this.profilePaths.kind(directoryName)
    if (kind === 'container') {
      throw createRelocateError(RelocateErrorCode.invalidArgument, ERR_CONTAINER_DIRECTORY, { path: directoryName })
    }
    if (kind === 'system') {
      throw createRelocateError(RelocateErrorCode.invalidArgument, ERR_SYSTEM_DIRECTORY, { path: directoryName })
    }
    const drives = await this.driveQuery.listFixedDrives()
    const targetPath = this.destinationService.resolveDirectTarget({
      profilePath: context.profilePath,
      directoryName,
      rawDestination: parsed.destination,
      drives,
    })
    const sourcePath = this.profilePaths.resolve(context.profilePath, directoryName)
    if (this.profilePaths.isTemp(directoryName)) {
      this.output.writeLine(this.messages.text(CLI_TEMP_NOTE, { path: directoryName }))
    }
    const assessment = await this.relocateService.assess(sourcePath, targetPath, context.cwd, this.presenter)
    if (parsed.dryRun) {
      this.output.writeLine(this.messages.text(CLI_DRY_RUN))
    }
    this.presenter.printDirectPlan(directoryName, assessment)
    if (assessment.skip) {
      this.output.writeLine(this.messages.text(CLI_ALREADY_LINKED))
      return 0
    }
    if (assessment.unfinished) {
      this.output.writeLine(this.messages.text(CLI_RESUME))
    }
    if (assessment.sensitive) {
      this.output.writeLine(this.messages.text(CLI_SENSITIVE_DIRECT, { name: directoryName }))
    }
    if (!assessment.enough) {
      this.output.writeLine(this.spaceService.deficitText(assessment.freeBytes, assessment.bytes))
      return 1
    }
    if (assessment.strategy === MoveStrategy.rename) {
      this.output.writeLine(this.messages.text(CLI_SAME_VOLUME))
    }
    if (parsed.dryRun) {
      return 0
    }
    this.output.writeLine(closeProgramText([directoryName], this.messages))
    if (!parsed.yes && !(await this.confirm(this.messages.text(CLI_CONFIRM_START)))) {
      this.output.writeLine(this.messages.text(CLI_CANCELLED))
      return 0
    }
    this.output.writeLine(doNotTouchText([assessment.sourcePath, assessment.targetPath], this.messages))
    const outcome = await this.relocateService.relocate({
      sourcePath: assessment.sourcePath,
      targetPath: assessment.targetPath,
      cwd: context.cwd,
      reporter: this.presenter,
    })
    if (outcome.status === RelocateStatus.skipped) {
      this.output.writeLine(this.messages.text(CLI_ALREADY_LINKED))
      return 0
    }
    this.presenter.printJunctionDone()
    this.output.writeLine(this.messages.text(CLI_DONE))
    return 0
  }

  protected async confirm(text: string): Promise<boolean> {
    while (true) {
      const parsed = parseConfirmation(await this.prompt.question(text))
      if (parsed !== null) {
        return parsed
      }
      this.output.writeLine(this.messages.text(CLI_ENTER_YN))
    }
  }
}
