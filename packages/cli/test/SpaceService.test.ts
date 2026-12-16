import assert from 'node:assert/strict'
import { test } from 'node:test'

import { SpaceService } from '@winreloc/core'

const space = new SpaceService()

test('剩余空间必须大于源大小的 1.1 倍', () => {
  assert.equal(space.hasEnough(12, 10), true)
  assert.equal(space.hasEnough(11, 10), false)
  assert.equal(space.hasEnough(111, 100), true)
  assert.equal(space.hasEnough(110, 100), false)
  assert.equal(space.hasEnough(0, 0), true)
})
