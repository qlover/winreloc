import assert from 'node:assert/strict'
import { test } from 'node:test'

import { clipDisplay, displayWidth, padDisplay } from '../src/cli/DisplayWidth'

test('中文按两个显示宽度计算', () => {
  assert.equal(displayWidth('目录名'), 6)
  assert.equal(displayWidth('Temp'), 4)
  assert.equal(padDisplay('微信', 6), '微信  ')
  assert.equal(displayWidth(padDisplay('大小', 6, 'end')), 6)
})

test('超长目录名截断后仍不超过列宽', () => {
  const clipped = clipDisplay('ConnectedDevicesPlatform', 12)
  assert.ok(clipped.endsWith('…'))
  assert.ok(displayWidth(clipped) <= 12)
})
