import assert from 'node:assert/strict'
import { test } from 'node:test'

import { DirectoryTreeWalker } from '@winreloc/core'
import type { ProgressReporterInterface } from '@winreloc/core'
import { MemoryFileSystemGateway } from './MemoryFileSystemGateway'

const reporter: ProgressReporterInterface = {
  onProgress() {},
  onPhase() {},
}

test('统计大小超过上限后停止', async () => {
  const gateway = new MemoryFileSystemGateway()
  const walker = new DirectoryTreeWalker(gateway)
  gateway.addFile('C:\\wide\\a.txt', 'x'.repeat(40))
  gateway.addFile('C:\\wide\\b.txt', 'y'.repeat(40))
  gateway.addFile('C:\\wide\\c.txt', 'z'.repeat(40))

  const measure = await walker.measure('C:\\wide', undefined, 50)

  assert.equal(measure.exceeded, true)
  assert.equal(measure.fileBytes, 80)
  assert.equal(measure.fileCount, 2)
})

test('复制和删除都不进入 junction 对面', async () => {
  const gateway = new MemoryFileSystemGateway()
  const walker = new DirectoryTreeWalker(gateway)
  gateway.addFile('C:\\sentinel\\keep.txt', 'SECRET')
  gateway.addFile('C:\\source\\a.txt', 'hello')
  gateway.addLink('C:\\source\\j', 'C:\\sentinel')

  await walker.copy('C:\\source', 'C:\\dest', reporter, 5)
  assert.equal(gateway.kindOf('C:\\dest\\j'), 'link')
  assert.equal(gateway.linkTargetOf('C:\\dest\\j'), 'C:\\sentinel')
  assert.equal(gateway.fileText('C:\\sentinel\\keep.txt'), 'SECRET')

  await walker.remove('C:\\source')
  await walker.remove('C:\\dest')
  assert.equal(gateway.fileText('C:\\sentinel\\keep.txt'), 'SECRET')
})
