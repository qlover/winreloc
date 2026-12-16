import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ArgumentParser } from '../src/cli/ArgumentParser'
import { RelocateError } from '@winreloc/core'

const parser = new ArgumentParser()

test('解析直传参数和开关', () => {
  const parsed = parser.parse(['--yes', '.ollama', 'd:', '--dry-run'])
  assert.equal(parsed.yes, true)
  assert.equal(parsed.jobs, 2)
  assert.equal(parsed.dryRun, true)
  assert.equal(parsed.directoryName, '.ollama')
  assert.equal(parsed.destination, 'd:')
})

test('没有目录名时进入向导', () => {
  const parsed = parser.parse(['--dry-run'])
  assert.equal(parsed.directoryName, null)
  assert.equal(parsed.dryRun, true)
})

test('并行数默认 2，可指定 1 到 4', () => {
  assert.equal(parser.parse([]).jobs, 2)
  assert.equal(parser.parse(['--jobs', '1']).jobs, 1)
  assert.equal(parser.parse(['--jobs=4']).jobs, 4)
  assert.throws(() => parser.parse(['--jobs', '5']), (error: unknown) => error instanceof RelocateError)
  assert.throws(() => parser.parse(['--jobs', '0']), (error: unknown) => error instanceof RelocateError)
})

test('接受用户目录下的相对路径', () => {
  const parsed = parser.parse(['AppData/Local/Programs', 'd:'])
  assert.equal(parsed.directoryName, 'AppData\\Local\\Programs')
})

test('拒绝跳出用户目录或使用绝对路径', () => {
  assert.throws(() => parser.parse(['C:\\Users\\a\\.ollama', 'd:']), (error: unknown) => error instanceof RelocateError)
  assert.throws(() => parser.parse(['AppData\\..\\Windows', 'd:']), (error: unknown) => error instanceof RelocateError)
})
