import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ScanService } from '@winreloc/core'
import { DirectoryTreeWalker } from '@winreloc/core'
import { MemoryFileSystemGateway } from './MemoryFileSystemGateway'

test('扫描点目录和文档目录，并排除敏感、链接和云占位', async () => {
  const gateway = new MemoryFileSystemGateway()
  const scan = new ScanService(gateway, new DirectoryTreeWalker(gateway))
  gateway.addFile('C:\\Users\\Tester\\.cache\\a.txt', 'hello')
  gateway.addFile('C:\\Users\\Tester\\.ssh\\id', 'key')
  gateway.addFile('C:\\Users\\Tester\\Documents\\note.txt', 'doc')
  gateway.addFile('C:\\Users\\Tester\\.npmrc', 'registry')
  gateway.addFile('C:\\sentinel\\keep.txt', 'S'.repeat(1000))
  gateway.addLink('C:\\Users\\Tester\\.old', 'C:\\sentinel')
  gateway.addFile('C:\\Users\\Tester\\.cloud\\big.bin', 'B'.repeat(500))
  gateway.setAttributes('C:\\Users\\Tester\\.cloud', ['RecallOnDataAccess'])

  const result = await scan.scan('C:\\Users\\Tester')
  const byName = new Map(result.candidates.map((candidate) => [candidate.name, candidate]))
  assert.equal(byName.has('.npmrc'), false)
  assert.equal(byName.get('.cache')?.sizeBytes, 5)
  assert.equal(scan.isDefaultCandidate(byName.get('.cache')!), true)
  assert.equal(byName.get('.ssh')?.sensitive, true)
  assert.equal(scan.isDefaultCandidate(byName.get('.ssh')!), false)
  assert.equal(byName.get('Documents')?.sensitive, false)
  assert.equal(byName.get('.old')?.link, true)
  assert.equal(byName.get('.old')?.sizeBytes, 0)
  assert.match(byName.get('.cloud')?.skipReason ?? '', /云占位/)
  assert.equal(byName.get('.cloud')?.sizeBytes, 0)
})
