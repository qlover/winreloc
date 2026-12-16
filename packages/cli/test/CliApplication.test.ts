import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createTestApp } from './createTestApp'

const profile = 'C:\\Users\\Tester'
const cwd = 'C:\\Windows'

test('帮助不提问也不迁移', async () => {
  const { app, output, prompt } = createTestApp()
  const code = await app.run(['--help'])
  assert.equal(code, 0)
  assert.match(output.text(), /winreloc/)
  assert.match(output.text(), /交互式向导/)
  assert.match(output.text(), /--jobs/)
  assert.equal(prompt.questions.length, 0)
})

test('英文帮助', async () => {
  const { app, output } = createTestApp()
  const code = await app.run(['--lang', 'en', '--help'])
  assert.equal(code, 0)
  assert.match(output.text(), /interactive wizard/)
  assert.doesNotMatch(output.text(), /交互式向导/)
})

test('直传模式把目录迁到盘符对应的用户目录', async () => {
  const { app, gateway, output } = createTestApp()
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile(`${profile}\\.cache\\a.txt`, 'hello')

  const code = await app.run(['.cache', 'd:', '--yes'], { profilePath: profile, cwd })

  assert.equal(code, 0)
  assert.equal(gateway.kindOf(`${profile}\\.cache`), 'link')
  assert.equal(gateway.linkTargetOf(`${profile}\\.cache`).toLowerCase(), 'd:\\users\\tester\\.cache')
  assert.equal(gateway.fileText('D:\\Users\\Tester\\.cache\\a.txt'), 'hello')
  assert.match(output.text(), /完成/)
})

test('演练不改动源目录', async () => {
  const { app, gateway, output } = createTestApp()
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile(`${profile}\\.cache\\a.txt`, 'hello')

  const code = await app.run(['.cache', 'd:', '--dry-run'], { profilePath: profile, cwd })

  assert.equal(code, 0)
  assert.equal(gateway.kindOf(`${profile}\\.cache`), 'dir')
  assert.match(output.text(), /演练模式/)
})

test('多个非 C 盘且省略目标时失败', async () => {
  const { app, gateway } = createTestApp()
  gateway.addFile(`${profile}\\.cache\\a.txt`, 'hello')
  gateway.setFreeBytes('D', 1024)
  gateway.setFreeBytes('E', 1024)

  const code = await app.run(['.cache', '--yes'], { profilePath: profile, cwd })

  assert.equal(code, 1)
  assert.equal(gateway.kindOf(`${profile}\\.cache`), 'dir')
})

test('直传可以迁移 AppData 下面的具体目录', async () => {
  const { app, gateway, output } = createTestApp()
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile(`${profile}\\AppData\\Local\\Programs\\a.txt`, 'hello')

  const code = await app.run(['AppData/Local/Programs', 'd:', '--yes'], { profilePath: profile, cwd })

  assert.equal(code, 0, output.text())
  assert.equal(gateway.kindOf(`${profile}\\AppData\\Local\\Programs`), 'link')
  assert.equal(gateway.linkTargetOf(`${profile}\\AppData\\Local\\Programs`).toLowerCase(), 'd:\\users\\tester\\appdata\\local\\programs')
  assert.equal(gateway.fileText('D:\\Users\\Tester\\AppData\\Local\\Programs\\a.txt'), 'hello')
})

test('AppData 和 Windows 组件目录不能整棵迁移', async () => {
  const { app, gateway, output } = createTestApp()
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile(`${profile}\\AppData\\Local\\Microsoft\\a.txt`, 'keep')

  const container = await app.run(['AppData', 'd:', '--yes'], { profilePath: profile, cwd })
  const system = await app.run(['AppData\\Local\\Microsoft', 'd:', '--yes'], { profilePath: profile, cwd })

  assert.equal(container, 1)
  assert.equal(system, 1)
  assert.match(output.text(), /不能整目录迁移/)
  assert.match(output.text(), /Windows 组件目录/)
  assert.equal(gateway.kindOf(`${profile}\\AppData`), 'dir')
  assert.equal(gateway.fileText(`${profile}\\AppData\\Local\\Microsoft\\a.txt`), 'keep')
})

test('输入 1 打开 AppData，再进入下一层', async () => {
  const { app, gateway, output } = createTestApp(['1', '1', '1', 'D', ''])
  gateway.setFreeBytes('C', 1024 * 1024)
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile(`${profile}\\AppData\\Local\\Programs\\a.txt`, 'hellohello')
  gateway.addFile(`${profile}\\AppData\\Local\\Pub\\b.txt`, 'x')

  const code = await app.run([], { profilePath: profile, cwd })

  assert.equal(code, 0, output.text())
  assert.equal(gateway.kindOf(`${profile}\\AppData\\Local\\Programs`), 'link')
  assert.equal(gateway.kindOf(`${profile}\\AppData\\Local\\Pub`), 'dir')
  assert.equal(gateway.fileText('D:\\Users\\Tester\\AppData\\Local\\Programs\\a.txt'), 'hellohello')
})

test('选择目录时可以直接输入路径', async () => {
  const { app, gateway, output } = createTestApp(['', 'AppData\\Local\\Pub', 'D', ''])
  gateway.setFreeBytes('C', 1024 * 1024)
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile(`${profile}\\AppData\\Local\\Programs\\a.txt`, 'hello')
  gateway.addFile(`${profile}\\AppData\\Local\\Pub\\b.txt`, 'x')

  const code = await app.run([], { profilePath: profile, cwd })

  assert.equal(code, 0, output.text())
  assert.equal(gateway.kindOf(`${profile}\\AppData\\Local\\Pub`), 'link')
  assert.equal(gateway.kindOf(`${profile}\\AppData\\Local\\Programs`), 'dir')
  assert.equal(gateway.fileText('D:\\Users\\Tester\\AppData\\Local\\Pub\\b.txt'), 'x')
})

test('向导可以选择 AppData 下一层里的多个目录', async () => {
  const { app, gateway, output } = createTestApp(['', 'path', 'AppData\\Local', '1,2', 'D', ''])
  gateway.setFreeBytes('C', 1024 * 1024)
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile(`${profile}\\AppData\\Local\\Programs\\a.txt`, 'hellohello')
  gateway.addFile(`${profile}\\AppData\\Local\\Pub\\b.txt`, 'x')

  const code = await app.run([], { profilePath: profile, cwd })

  assert.equal(code, 0, output.text())
  assert.equal(gateway.kindOf(`${profile}\\AppData\\Local\\Programs`), 'link')
  assert.equal(gateway.kindOf(`${profile}\\AppData\\Local\\Pub`), 'link')
  assert.equal(gateway.fileText('D:\\Users\\Tester\\AppData\\Local\\Programs\\a.txt'), 'hellohello')
  assert.equal(gateway.fileText('D:\\Users\\Tester\\AppData\\Local\\Pub\\b.txt'), 'x')
})

test('向导默认迁走非敏感目录', async () => {
  const { app, gateway, output } = createTestApp(['', '', 'D', ''])
  gateway.setFreeBytes('C', 1024 * 1024)
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile(`${profile}\\.cache\\a.txt`, 'hello')
  gateway.addFile(`${profile}\\.ssh\\id`, 'key')
  gateway.addFile(`${profile}\\Documents\\note.txt`, 'doc')

  const code = await app.run([], { profilePath: profile, cwd })

  assert.equal(code, 0, output.text())
  assert.equal(gateway.kindOf(`${profile}\\.cache`), 'link')
  assert.equal(gateway.kindOf(`${profile}\\Documents`), 'link')
  assert.equal(gateway.kindOf(`${profile}\\.ssh`), 'dir')
  assert.equal(gateway.fileText(`${profile}\\.ssh\\id`), 'key')
  assert.equal(gateway.fileText('D:\\Users\\Tester\\.cache\\a.txt'), 'hello')
  assert.match(output.text(), /完成：2 成功/)
})

test('默认同时复制多个跨盘目录', async () => {
  const { app, gateway, output } = createTestApp(['', '', 'D', ''])
  gateway.copyHoldMs = 40
  gateway.setFreeBytes('C', 1024 * 1024)
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile(`${profile}\\.cache\\a.txt`, 'hello')
  gateway.addFile(`${profile}\\Documents\\note.txt`, 'doc')

  const code = await app.run([], { profilePath: profile, cwd })

  assert.equal(code, 0, output.text())
  assert.ok(gateway.maxInflightCopies >= 2, String(gateway.maxInflightCopies))
  assert.match(output.text(), /同时复制 2 个目录，并行 2/)
  assert.equal(gateway.kindOf(`${profile}\\.cache`), 'link')
  assert.equal(gateway.kindOf(`${profile}\\Documents`), 'link')
})

test('jobs 为 1 时逐个复制', async () => {
  const { app, gateway, output } = createTestApp(['', '', 'D', ''])
  gateway.copyHoldMs = 20
  gateway.setFreeBytes('C', 1024 * 1024)
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile(`${profile}\\.cache\\a.txt`, 'hello')
  gateway.addFile(`${profile}\\Documents\\note.txt`, 'doc')

  const code = await app.run(['--jobs', '1'], { profilePath: profile, cwd })

  assert.equal(code, 0, output.text())
  assert.equal(gateway.maxInflightCopies, 1)
  assert.doesNotMatch(output.text(), /同时复制/)
})

test('并行时一个目录失败不影响另一个', async () => {
  const { app, gateway, output } = createTestApp(['', '', 'D', ''])
  gateway.setFreeBytes('C', 1024 * 1024)
  gateway.setFreeBytes('D', 1024 * 1024)
  gateway.addFile(`${profile}\\.cache\\a.txt`, 'hello')
  gateway.addFile(`${profile}\\Documents\\bad.txt`, 'doc')
  gateway.failCopyOf('bad.txt')

  const code = await app.run([], { profilePath: profile, cwd })

  assert.equal(code, 1, output.text())
  assert.equal(gateway.kindOf(`${profile}\\.cache`), 'link')
  assert.equal(gateway.kindOf(`${profile}\\Documents`), 'dir')
  assert.match(output.text(), /Documents：失败/)
  assert.match(output.text(), /完成：1 成功/)
})
