import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { RelocateErrorCode } from '@winreloc/core'
import { ERR_LOCKED, ERR_LOCKED_PID } from '@winreloc/core'
import { createRelocateError } from '@winreloc/core'
import { systemErrorCode } from '@winreloc/core'

/**
 * 同一时刻只允许一个 winreloc 改目录。
 * 锁文件里的进程已经退出时，视为上次异常留下的锁，可以接过。
 */
export class InstanceLock {
  public constructor(protected readonly lockPath: string) {}

  public static createDefault(): InstanceLock {
    return new InstanceLock(path.join(os.tmpdir(), 'winreloc.lock'))
  }

  public async acquire(): Promise<void> {
    await fs.promises.mkdir(path.dirname(this.lockPath), { recursive: true })
    try {
      await fs.promises.writeFile(this.lockPath, String(process.pid), { flag: 'wx' })
      return
    } catch (error) {
      if (systemErrorCode(error) !== 'EEXIST') {
        throw error
      }
    }
    const owner = await this.readOwner()
    if (owner !== null && this.isAlive(owner)) {
      throw createRelocateError(RelocateErrorCode.locked, ERR_LOCKED_PID, { pid: owner })
    }
    await fs.promises.rm(this.lockPath, { force: true })
    try {
      await fs.promises.writeFile(this.lockPath, String(process.pid), { flag: 'wx' })
    } catch (error) {
      if (systemErrorCode(error) === 'EEXIST') {
        throw createRelocateError(RelocateErrorCode.locked, ERR_LOCKED)
      }
      throw error
    }
  }

  public async release(): Promise<void> {
    let raw = ''
    try {
      raw = await fs.promises.readFile(this.lockPath, 'utf8')
    } catch (error) {
      if (systemErrorCode(error) === 'ENOENT') {
        return
      }
      throw error
    }
    if (raw.trim() !== String(process.pid)) {
      return
    }
    await fs.promises.rm(this.lockPath, { force: true })
  }

  protected async readOwner(): Promise<number | null> {
    try {
      const raw = await fs.promises.readFile(this.lockPath, 'utf8')
      const pid = Number(raw.trim())
      return Number.isInteger(pid) ? pid : null
    } catch {
      return null
    }
  }

  protected isAlive(pid: number): boolean {
    if (pid <= 0) {
      return false
    }
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }
}
