#!/usr/bin/env node
import os from 'node:os'

import { CliApplication } from '../src/cli/CliApplication'

declare const __WINRELOC_VERSION__: string

const app = CliApplication.createDefault(__WINRELOC_VERSION__)

void app.run(process.argv.slice(2), {
  profilePath: os.homedir(),
  cwd: process.cwd(),
}).then((code) => {
  process.exitCode = code
})
