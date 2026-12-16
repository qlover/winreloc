import os from 'node:os'
import path from 'node:path'

import { ArgumentParser } from '../src/cli/ArgumentParser'
import { CliApplication } from '../src/cli/CliApplication'
import { InstanceLock } from '../src/cli/InstanceLock'
import { DestinationService } from '@winreloc/core'
import { DirectoryTreeWalker } from '@winreloc/core'
import { RelocateService } from '@winreloc/core'
import { ScanService } from '@winreloc/core'
import { SelectionParser } from '../src/cli/SelectionParser'
import { SpaceService } from '@winreloc/core'
import { InteractiveWizard } from '../src/cli/InteractiveWizard'
import { RelocationPresenter } from '../src/cli/RelocationPresenter'
import { MemoryFileSystemGateway } from './MemoryFileSystemGateway'
import { MemoryTextOutput } from './MemoryTextOutput'
import { MessageCatalog } from '@winreloc/core'
import { ScriptedPromptService } from './ScriptedPromptService'

export interface TestAppBundle {
  readonly app: CliApplication
  readonly gateway: MemoryFileSystemGateway
  readonly output: MemoryTextOutput
  readonly prompt: ScriptedPromptService
}

export function createTestApp(answers: readonly string[] = []): TestAppBundle {
  const messages = new MessageCatalog()
  const gateway = new MemoryFileSystemGateway()
  const output = new MemoryTextOutput()
  const prompt = new ScriptedPromptService(answers)
  const presenter = new RelocationPresenter(output, messages)
  const walker = new DirectoryTreeWalker(gateway)
  const spaceService = new SpaceService(messages)
  const relocateService = new RelocateService(gateway, walker, spaceService, messages)
  const scanService = new ScanService(gateway, walker, messages)
  const destinationService = new DestinationService()
  const wizard = new InteractiveWizard(
    scanService,
    destinationService,
    spaceService,
    relocateService,
    gateway,
    gateway,
    presenter,
    prompt,
    output,
    new SelectionParser(messages),
    messages,
  )
  const lockPath = path.join(os.tmpdir(), `winreloc-test-${process.pid}-${Math.random().toString(16).slice(2)}.lock`)
  const app = new CliApplication(
    new ArgumentParser(),
    gateway,
    gateway,
    destinationService,
    spaceService,
    relocateService,
    wizard,
    presenter,
    prompt,
    output,
    new InstanceLock(lockPath),
    '0.1.0',
    messages,
  )
  return { app, gateway, output, prompt }
}
