import assert from 'node:assert/strict'
import { test } from 'node:test'

import { MenuKey, moveIndex, parseMenuKey } from '../src/cli/MenuKeyUtil'

test('识别上下键、回车和取消', () => {
  assert.equal(parseMenuKey('\u001b[A'), MenuKey.up)
  assert.equal(parseMenuKey('\u001b[B'), MenuKey.down)
  assert.equal(parseMenuKey('\r'), MenuKey.enter)
  assert.equal(parseMenuKey('\u0003'), MenuKey.abort)
  assert.equal(parseMenuKey('d'), null)
})

test('上下移动在列表里循环', () => {
  assert.equal(moveIndex(0, MenuKey.up, 3), 2)
  assert.equal(moveIndex(2, MenuKey.down, 3), 0)
  assert.equal(moveIndex(1, MenuKey.down, 3), 2)
})
