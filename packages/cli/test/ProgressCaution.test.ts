import assert from 'node:assert/strict'
import { test } from 'node:test'

import { renderProgress } from '@winreloc/core'
import { closeProgramText, doNotTouchText } from '../src/cli/MoveCaution'

test('复制进度同时显示已复制字节和总量', () => {
  const text = renderProgress(1024 * 1024 * 1024, 2 * 1024 * 1024 * 1024, 'models\\blob')
  assert.match(text, /50%/)
  assert.match(text, /1 GB \/ 2 GB/)
  assert.match(text, /models\\blob/)
})

test('总量未知时显示正在统计', () => {
  const text = renderProgress(2048, -1, '.ollama')
  assert.match(text, /正在统计/)
  assert.match(text, /\.ollama/)
})

test('开始前提醒关闭对应程序', () => {
  const text = closeProgramText(['.ollama', 'Downloads'])
  assert.match(text, /退出 Ollama/)
  assert.match(text, /退出 浏览器/)
})

test('开始后列出不要改动的路径', () => {
  const text = doNotTouchText(['C:\\Users\\A\\.ollama', 'D:\\Users\\A\\.ollama'])
  assert.match(text, /不要打开、修改或删除/)
  assert.match(text, /不要关闭本窗口/)
  assert.match(text, /C:\\Users\\A\\.ollama/)
  assert.match(text, /D:\\Users\\A\\.ollama/)
})
