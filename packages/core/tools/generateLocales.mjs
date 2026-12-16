import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { Ts2Locales } from '@brain-toolkit/ts2locales'

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const identifierDir = join(packageRoot, 'src', 'i18n', 'identifier')
const localeDir = join(packageRoot, 'locales')

function listTypeScriptFiles(dir) {
  const files = []
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, item.name)
    if (item.isDirectory()) {
      files.push(...listTypeScriptFiles(fullPath))
    } else if (item.isFile() && item.name.endsWith('.ts')) {
      files.push(fullPath)
    }
  }
  return files
}

rmSync(localeDir, { recursive: true, force: true })
const generator = new Ts2Locales(['zh', 'en'])
const target = join(localeDir, '{{lng}}.json')
for (const source of listTypeScriptFiles(identifierDir)) {
  await generator.generate({ source, target })
}

const zh = JSON.parse(readFileSync(join(localeDir, 'zh.json'), 'utf8'))
const en = JSON.parse(readFileSync(join(localeDir, 'en.json'), 'utf8'))
const generatedDir = join(packageRoot, 'src', 'i18n', 'generated')
mkdirSync(generatedDir, { recursive: true })
const body = [
  '/* 由 tools/generateLocales.mjs 从标识常量生成，请勿手改。 */',
  `export const catalogMessages = ${JSON.stringify({ zh, en }, null, 2)} as const`,
  '',
].join('\n')
writeFileSync(join(generatedDir, 'CatalogMessages.ts'), body)
