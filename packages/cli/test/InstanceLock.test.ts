import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

import { InstanceLock } from '../src/cli/InstanceLock'
import { RelocateError } from '@winreloc/core'

test('同一把锁不能被第二个调用者拿走', async () => {
  const lockPath = path.join(os.tmpdir(), `winreloc-lock-${process.pid}-${Date.now()}.lock`)
  const first = new InstanceLock(lockPath)
  const second = new InstanceLock(lockPath)
  await first.acquire()
  await assert.rejects(second.acquire(), (error: unknown) => error instanceof RelocateError)
  await first.release()
  await second.acquire()
  await second.release()
  assert.equal(fs.existsSync(lockPath), false)
})
