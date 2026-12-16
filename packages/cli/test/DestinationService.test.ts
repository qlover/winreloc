import assert from 'node:assert/strict'
import { test } from 'node:test'

import { RelocateError } from '@winreloc/core'
import { DestinationService } from '@winreloc/core'
import type { DriveInfoType } from '@winreloc/core'

const drives: readonly DriveInfoType[] = [
  { letter: 'C', freeBytes: 1, fileSystem: 'NTFS' },
  { letter: 'D', freeBytes: 2, fileSystem: 'NTFS' },
]

const service = new DestinationService()

test('只有一个非 C 盘时省略目标', () => {
  const target = service.resolveDirectTarget({
    profilePath: 'C:\\Users\\Administrator',
    directoryName: '.ollama',
    rawDestination: null,
    drives,
  })
  assert.equal(target, 'D:\\Users\\Administrator\\.ollama')
})

test('盘符简写展开到对应用户目录', () => {
  const target = service.resolveDirectTarget({
    profilePath: 'C:\\Users\\Administrator',
    directoryName: '.ollama',
    rawDestination: 'd:',
    drives,
  })
  assert.equal(target, 'D:\\Users\\Administrator\\.ollama')
})

test('子目录保持用户目录下的相对路径', () => {
  const target = service.resolveDirectTarget({
    profilePath: 'C:\\Users\\Administrator',
    directoryName: 'AppData\\Local\\Programs',
    rawDestination: 'd:',
    drives,
  })
  assert.equal(target, 'D:\\Users\\Administrator\\AppData\\Local\\Programs')
})

test('完整路径按原样使用', () => {
  const target = service.resolveDirectTarget({
    profilePath: 'C:\\Users\\Administrator',
    directoryName: '.ollama',
    rawDestination: 'd:\\custom\\ollama',
    drives,
  })
  assert.equal(target, 'D:\\custom\\ollama')
})

test('多个非 C 盘时必须指定目标', () => {
  const many: readonly DriveInfoType[] = [...drives, { letter: 'E', freeBytes: 3, fileSystem: 'NTFS' }]
  assert.throws(
    () => service.resolveDirectTarget({
      profilePath: 'C:\\Users\\Administrator',
      directoryName: '.ollama',
      rawDestination: null,
      drives: many,
    }),
    (error: unknown) => error instanceof RelocateError,
  )
})

test('交互模式的根路径下面再拼接目录名', () => {
  const root = service.resolveRoot({
    profilePath: 'C:\\Users\\Tester',
    rawDestination: 'E:\\data\\moved',
    drives,
  })
  assert.equal(root, 'E:\\data\\moved')
  assert.equal(service.childTarget(root, '.npm'), 'E:\\data\\moved\\.npm')
})
