import assert from 'node:assert/strict'
import { test } from 'node:test'

import { RelocateError } from '@winreloc/core'
import { RelocatePhase, MoveStrategy, RelocateStatus, type ProgressReporterInterface } from '@winreloc/core'
import { RELOCATE_CONFIG } from '@winreloc/core'
import { DirectoryTreeWalker } from '@winreloc/core'
import { RelocateService } from '@winreloc/core'
import { SpaceService } from '@winreloc/core'
import { MemoryFileSystemGateway } from './MemoryFileSystemGateway'

const reporter: ProgressReporterInterface = {
  onProgress() {},
  onPhase() {},
}

function createService(): { gateway: MemoryFileSystemGateway; service: RelocateService } {
  const gateway = new MemoryFileSystemGateway()
  const service = new RelocateService(gateway, new DirectoryTreeWalker(gateway), new SpaceService())
  return { gateway, service }
}

test('跨盘迁移保留内部 junction，并在原路径留下链接', async () => {
  const { gateway, service } = createService()
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile('C:\\sentinel\\keep.txt', 'SECRET')
  gateway.addFile('C:\\Users\\Tester\\.cache\\a.txt', 'hello')
  gateway.addLink('C:\\Users\\Tester\\.cache\\j', 'C:\\sentinel')
  gateway.addLink('C:\\Users\\Tester\\.cache\\loop', 'C:\\Users\\Tester\\.cache')

  const outcome = await service.relocate({
    sourcePath: 'C:\\Users\\Tester\\.cache',
    targetPath: 'D:\\Users\\Tester\\.cache',
    cwd: 'C:\\Windows',
    reporter,
  })

  assert.equal(outcome.status, RelocateStatus.moved)
  assert.equal(gateway.kindOf('C:\\Users\\Tester\\.cache'), 'link')
  assert.equal(gateway.linkTargetOf('C:\\Users\\Tester\\.cache').toLowerCase(), 'd:\\users\\tester\\.cache')
  assert.equal(gateway.kindOf('D:\\Users\\Tester\\.cache\\j'), 'link')
  assert.equal(gateway.linkTargetOf('D:\\Users\\Tester\\.cache\\j').toLowerCase(), 'c:\\sentinel')
  assert.equal(gateway.kindOf('D:\\Users\\Tester\\.cache\\loop'), 'link')
  assert.equal(gateway.fileText('D:\\Users\\Tester\\.cache\\a.txt'), 'hello')
  assert.equal(gateway.fileText('C:\\sentinel\\keep.txt'), 'SECRET')
  assert.equal(gateway.kindOf(`D:\\Users\\Tester\\.cache${RELOCATE_CONFIG.stagingSuffix}`), 'missing')
})

test('同盘空间为 0 时仍然可以改名', async () => {
  const { gateway, service } = createService()
  gateway.addFile('C:\\Users\\Tester\\.cache\\a.txt', 'hello')
  gateway.setFreeBytes('C', 0)

  await service.relocate({
    sourcePath: 'C:\\Users\\Tester\\.cache',
    targetPath: 'C:\\moved\\.cache',
    cwd: 'C:\\Windows',
    reporter,
  })

  assert.equal(gateway.kindOf('C:\\Users\\Tester\\.cache'), 'link')
  assert.equal(gateway.fileText('C:\\moved\\.cache\\a.txt'), 'hello')
})

test('空间不足时不创建目标', async () => {
  const { gateway, service } = createService()
  gateway.addFile('C:\\Users\\Tester\\.cache\\a.txt', 'x'.repeat(1000))
  gateway.setFreeBytes('D', 1100)

  await assert.rejects(
    service.relocate({
      sourcePath: 'C:\\Users\\Tester\\.cache',
      targetPath: 'D:\\Users\\Tester\\.cache',
      cwd: 'C:\\Windows',
      reporter,
    }),
    (error: unknown) => error instanceof RelocateError,
  )
  assert.equal(gateway.kindOf('C:\\Users\\Tester\\.cache'), 'dir')
  assert.equal(gateway.kindOf('D:\\Users\\Tester\\.cache'), 'missing')
})

test('账本已经预留空间时不再按单目录拒绝', async () => {
  const { gateway, service } = createService()
  gateway.addFile('C:\\Users\\Tester\\.cache\\a.txt', 'x'.repeat(1000))
  gateway.setFreeBytes('D', 1100)

  const outcome = await service.relocate({
    sourcePath: 'C:\\Users\\Tester\\.cache',
    targetPath: 'D:\\Users\\Tester\\.cache',
    cwd: 'C:\\Windows',
    reporter,
    spaceReserved: true,
  })

  assert.equal(outcome.status, RelocateStatus.moved)
  assert.equal(gateway.kindOf('C:\\Users\\Tester\\.cache'), 'link')
})

test('复制失败时删除临时目录并保留源', async () => {
  const { gateway, service } = createService()
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile('C:\\Users\\Tester\\.cache\\a.txt', 'hello')
  gateway.addFile('C:\\Users\\Tester\\.cache\\boom.txt', 'x')
  gateway.failCopyOf('boom.txt')

  await assert.rejects(
    service.relocate({
      sourcePath: 'C:\\Users\\Tester\\.cache',
      targetPath: 'D:\\Users\\Tester\\.cache',
      cwd: 'C:\\Windows',
      reporter,
    }),
    (error: unknown) => error instanceof RelocateError,
  )
  assert.equal(gateway.fileText('C:\\Users\\Tester\\.cache\\a.txt'), 'hello')
  assert.equal(gateway.fileText('C:\\Users\\Tester\\.cache\\boom.txt'), 'x')
  assert.equal(gateway.kindOf(`D:\\Users\\Tester\\.cache${RELOCATE_CONFIG.stagingSuffix}`), 'missing')
})

test('目标已存在时拒绝覆盖', async () => {
  const { gateway, service } = createService()
  gateway.addFile('C:\\Users\\Tester\\.cache\\a.txt', 'hello')
  gateway.addFile('D:\\Users\\Tester\\.cache\\old.txt', 'keep')

  await assert.rejects(
    service.relocate({
      sourcePath: 'C:\\Users\\Tester\\.cache',
      targetPath: 'D:\\Users\\Tester\\.cache',
      cwd: 'C:\\Windows',
      reporter,
    }),
    (error: unknown) => error instanceof RelocateError,
  )
  assert.equal(gateway.fileText('D:\\Users\\Tester\\.cache\\old.txt'), 'keep')
})

test('源目录已经是链接时跳过', async () => {
  const { gateway, service } = createService()
  gateway.addLink('C:\\Users\\Tester\\.cache', 'D:\\already')
  const outcome = await service.relocate({
    sourcePath: 'C:\\Users\\Tester\\.cache',
    targetPath: 'D:\\Users\\Tester\\.cache',
    cwd: 'C:\\Windows',
    reporter,
  })
  assert.equal(outcome.status, RelocateStatus.skipped)
  assert.equal(gateway.kindOf('D:\\Users\\Tester\\.cache'), 'missing')
})

test('从已删除源的状态继续创建 junction', async () => {
  const { gateway, service } = createService()
  gateway.addDir('C:\\Users\\Tester')
  gateway.addFile('D:\\Users\\Tester\\.cache\\a.txt', 'hello')
  const statePath = `D:\\Users\\Tester\\.cache${RELOCATE_CONFIG.stateSuffix}`
  await gateway.writeBytes(statePath, Buffer.from(JSON.stringify({
    phase: RelocatePhase.sourceRemoved,
    strategy: MoveStrategy.copy,
    sourcePath: 'C:\\Users\\Tester\\.cache',
    targetPath: 'D:\\Users\\Tester\\.cache',
    bytes: 5,
  })))

  await service.relocate({
    sourcePath: 'C:\\Users\\Tester\\.cache',
    targetPath: 'D:\\Users\\Tester\\.cache',
    cwd: 'C:\\Windows',
    reporter,
  })

  assert.equal(gateway.kindOf('C:\\Users\\Tester\\.cache'), 'link')
  assert.equal(gateway.fileText('D:\\Users\\Tester\\.cache\\a.txt'), 'hello')
  assert.equal(gateway.kindOf(statePath), 'missing')
})

test('未完成的临时目录会在重试时被重新复制', async () => {
  const { gateway, service } = createService()
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile('C:\\Users\\Tester\\.cache\\a.txt', 'hello')
  const staging = `D:\\Users\\Tester\\.cache${RELOCATE_CONFIG.stagingSuffix}`
  gateway.addFile(`${staging}\\partial.txt`, 'junk')
  await gateway.writeBytes(`D:\\Users\\Tester\\.cache${RELOCATE_CONFIG.stateSuffix}`, Buffer.from(JSON.stringify({
    phase: RelocatePhase.copying,
    strategy: MoveStrategy.copy,
    sourcePath: 'C:\\Users\\Tester\\.cache',
    targetPath: 'D:\\Users\\Tester\\.cache',
    bytes: 5,
  })))

  await service.relocate({
    sourcePath: 'C:\\Users\\Tester\\.cache',
    targetPath: 'D:\\Users\\Tester\\.cache',
    cwd: 'C:\\Windows',
    reporter,
  })

  assert.equal(gateway.fileText('D:\\Users\\Tester\\.cache\\a.txt'), 'hello')
  assert.equal(gateway.kindOf(`${staging}\\partial.txt`), 'missing')
  assert.equal(gateway.kindOf('C:\\Users\\Tester\\.cache'), 'link')
})

test('拒绝把目录搬进自身或从目录内部执行', async () => {
  const { gateway, service } = createService()
  gateway.addFile('C:\\Users\\Tester\\.cache\\a.txt', 'hello')
  const request = {
    sourcePath: 'C:\\Users\\Tester\\.cache',
    targetPath: 'C:\\Users\\Tester\\.cache\\nested',
    cwd: 'C:\\Windows',
    reporter,
  }
  await assert.rejects(service.relocate(request), (error: unknown) => error instanceof RelocateError)
  await assert.rejects(
    service.relocate({ ...request, targetPath: 'D:\\Users\\Tester\\.cache', cwd: 'C:\\Users\\Tester\\.cache' }),
    (error: unknown) => error instanceof RelocateError,
  )
  assert.equal(gateway.fileText('C:\\Users\\Tester\\.cache\\a.txt'), 'hello')
})
