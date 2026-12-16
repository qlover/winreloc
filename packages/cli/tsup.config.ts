import { readFileSync } from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'tsup'

const packageJson = JSON.parse(readFileSync(path.resolve('package.json'), 'utf8')) as { version: string }

export default defineConfig({
  entry: { winreloc: 'bin/winreloc.ts' },
  format: ['cjs'],
  outDir: 'dist',
  clean: true,
  splitting: false,
  sourcemap: false,
  minify: false,
  target: 'node18',
  platform: 'node',
  define: {
    __WINRELOC_VERSION__: JSON.stringify(packageJson.version),
  },
  noExternal: [/^@winreloc\/core$/],
})
