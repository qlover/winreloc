import assert from 'node:assert/strict'
import { test } from 'node:test'

import { SelectionKind } from '@winreloc/core'
import { SelectionParser } from '../src/cli/SelectionParser'

const parser = new SelectionParser()

test('回车接受默认', () => {
  assert.equal(parser.parse('', 8).kind, SelectionKind.acceptDefault)
})

test('正选、反选、全选和详情', () => {
  assert.deepEqual(parser.parse('1, 2，4', 8).indexes, [1, 2, 4])
  assert.equal(parser.parse('-3,-6', 8).kind, SelectionKind.exclude)
  assert.deepEqual(parser.parse('-3,-6', 8).indexes, [3, 6])
  assert.equal(parser.parse('all', 8).kind, SelectionKind.all)
  assert.equal(parser.parse('MORE', 8).kind, SelectionKind.more)
  assert.deepEqual(parser.parse('? 3', 8).indexes, [3])
})

test('拒绝混合正反选和越界编号', () => {
  assert.equal(parser.parse('1,-2', 8).kind, SelectionKind.invalid)
  assert.equal(parser.parse('99', 8).kind, SelectionKind.invalid)
  assert.equal(parser.parse('?', 8).kind, SelectionKind.invalid)
})
