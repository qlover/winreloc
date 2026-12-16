import assert from 'node:assert/strict'
import { test } from 'node:test'

import { SpaceBudget } from '@winreloc/core'
import { SpaceService } from '@winreloc/core'

test('预留失败后归还额度可以再预留', () => {
  const budget = new SpaceBudget(11000, new SpaceService())
  assert.equal(budget.tryReserve(5000), true)
  assert.equal(budget.tryReserve(5000), true)
  assert.equal(budget.tryReserve(5000), false)
  budget.release(5000)
  assert.equal(budget.tryReserve(5000), true)
  assert.equal(budget.remaining(), 1000)
})
