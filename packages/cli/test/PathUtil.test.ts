import assert from 'node:assert/strict'
import { test } from 'node:test'

import { driveLetter, isSameOrInside, normalizePath, samePath } from '@winreloc/core'

test('盘符简写固定为盘根，不跟随当前目录', () => {
  assert.equal(normalizePath('d:'), 'D:\\')
  assert.equal(normalizePath('d:\\'), 'D:\\')
  assert.equal(normalizePath('d:/'), 'D:\\')
  assert.equal(normalizePath('D:/Users/Administrator/.ollama'), 'D:\\Users\\Administrator\\.ollama')
  assert.equal(driveLetter('d:\\custom\\path'), 'D')
})

test('判断目录是否位于另一目录里面', () => {
  assert.equal(isSameOrInside('C:\\Users\\a\\.cache', 'C:\\Users\\a\\.cache\\sub'), true)
  assert.equal(isSameOrInside('C:\\Users\\a\\.cache', 'C:\\Users\\a\\.cache'), true)
  assert.equal(isSameOrInside('C:\\Users\\a\\.cache', 'D:\\Users\\a\\.cache'), false)
  assert.equal(samePath('d:\\Users\\A', 'D:\\Users\\a'), true)
})
