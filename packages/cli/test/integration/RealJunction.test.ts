import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

import { NodeDriveQuery } from '@winreloc/core'
import { NodeFileSystemGateway } from '@winreloc/core'
import type { ProgressReporterInterface } from '@winreloc/core'
import { DirectoryTreeWalker } from '@winreloc/core'
import { RelocateService } from '@winreloc/core'
import { SpaceService } from '@winreloc/core'

const reporter: ProgressReporterInterface = {
  onProgress() {},
  onPhase() {},
}

// junction 和 powershell 只存在于 Windows。Linux 上 path.win32 会把 /tmp 收成 \tmp。
const windowsOnly = process.platform === 'win32' ? false : '仅在 Windows 上运行'

test('真实磁盘上复制 junction 不会带走目标内容', { skip: windowsOnly }, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'winreloc-junction-'))
  const gateway = new NodeFileSystemGateway()
  const walker = new DirectoryTreeWalker(gateway)
  const sentinel = path.join(root, 'sentinel')
  const sentinelFile = path.join(sentinel, 'keep.txt')
  const source = path.join(root, 'source')
  const dest = path.join(root, 'dest')
  fs.mkdirSync(sentinel)
  fs.writeFileSync(sentinelFile, 'SENTINEL')
  fs.mkdirSync(source)
  fs.writeFileSync(path.join(source, 'a.txt'), 'hello')
  fs.symlinkSync(sentinel, path.join(source, 'j'), 'junction')
  try {
    await walker.copy(source, dest, reporter, 5)
    const copied = path.join(dest, 'j')
    assert.equal(fs.lstatSync(copied).isSymbolicLink(), true)
    assert.equal(fs.readFileSync(sentinelFile, 'utf8'), 'SENTINEL')
    await walker.remove(source)
    await walker.remove(dest)
    assert.equal(fs.readFileSync(sentinelFile, 'utf8'), 'SENTINEL')
  } finally {
    await walker.remove(root)
  }
})

test('真实磁盘上同盘迁移后原路径是 junction', { skip: windowsOnly }, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'winreloc-move-'))
  const gateway = new NodeFileSystemGateway()
  const walker = new DirectoryTreeWalker(gateway)
  const service = new RelocateService(gateway, walker, new SpaceService())
  const source = path.join(root, 'profile', 'box')
  const target = path.join(root, 'dest', 'box')
  fs.mkdirSync(source, { recursive: true })
  fs.writeFileSync(path.join(source, 'a.txt'), 'hello')
  try {
    await service.relocate({
      sourcePath: source,
      targetPath: target,
      cwd: path.parse(root).root,
      reporter,
    })
    assert.equal(fs.lstatSync(source).isSymbolicLink(), true)
    assert.equal(fs.readFileSync(path.join(target, 'a.txt'), 'utf8'), 'hello')
    fs.unlinkSync(source)
  } finally {
    await walker.remove(root)
  }
})

test('能列出本机固定磁盘', { skip: windowsOnly }, async () => {
  const drives = await new NodeDriveQuery().listFixedDrives()
  assert.ok(drives.some((drive) => drive.letter === 'C'))
  assert.ok(drives.every((drive) => /^[A-Z]$/.test(drive.letter)))
})
