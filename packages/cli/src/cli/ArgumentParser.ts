import { RELOCATE_CONFIG } from '@winreloc/core'
import { RelocateErrorCode } from '@winreloc/core'
import {
  ERR_JOBS_RANGE,
  ERR_TOO_MANY_ARGS,
  ERR_UNKNOWN_ARGUMENT,
  ERR_UNSUPPORTED_LANG,
} from '@winreloc/core'
import { Locale, parseLocale, type LocaleType } from '@winreloc/core'
import { createRelocateError } from '@winreloc/core'
import type { ParsedCommandType } from '@winreloc/core'
import { ProfilePath } from '@winreloc/core'

/**
 * 把 argv 拆成帮助、语言、演练、确认、并行数，以及最多两个位置参数。
 */
export class ArgumentParser {
  protected readonly profilePath = new ProfilePath()
  public localeOf(argv: readonly string[]): LocaleType {
    for (let index = 0; index < argv.length; index += 1) {
      const token = argv[index]
      if (token === '--lang') {
        return this.requireLocale(argv[index + 1] ?? '')
      }
      if (token.startsWith('--lang=')) {
        return this.requireLocale(token.slice('--lang='.length))
      }
    }
    return Locale.zh
  }

  public parse(argv: readonly string[]): ParsedCommandType {
    const locale = this.localeOf(argv)
    let dryRun = false
    let yes = false
    let jobs: number = RELOCATE_CONFIG.defaultCopyJobs
    let help = false
    let version = false
    const positionals: string[] = []
    for (let index = 0; index < argv.length; index += 1) {
      const token = argv[index]
      if (token === '--dry-run') {
        dryRun = true
        continue
      }
      if (token === '--yes') {
        yes = true
        continue
      }
      if (token === '--jobs') {
        jobs = this.readJobs(argv[index + 1] ?? '')
        index += 1
        continue
      }
      if (token.startsWith('--jobs=')) {
        jobs = this.readJobs(token.slice('--jobs='.length))
        continue
      }
      if (token === '--help' || token === '-h') {
        help = true
        continue
      }
      if (token === '--version' || token === '-v') {
        version = true
        continue
      }
      if (token === '--lang') {
        index += 1
        continue
      }
      if (token.startsWith('--lang=')) {
        continue
      }
      if (token.startsWith('-')) {
        throw createRelocateError(RelocateErrorCode.invalidArgument, ERR_UNKNOWN_ARGUMENT, { token })
      }
      positionals.push(token)
    }
    if (positionals.length > 2) {
      throw createRelocateError(RelocateErrorCode.invalidArgument, ERR_TOO_MANY_ARGS)
    }
    const rawDirectory = positionals[0] ?? null
    const directoryName = rawDirectory === null ? null : this.profilePath.parse(rawDirectory)
    return {
      help,
      version,
      dryRun,
      yes,
      jobs,
      locale,
      directoryName,
      destination: positionals[1] ?? null,
    }
  }

  protected readJobs(raw: string): number {
    if (!/^[1-9]\d*$/.test(raw)) {
      throw createRelocateError(RelocateErrorCode.invalidArgument, ERR_JOBS_RANGE)
    }
    const jobs = Number(raw)
    if (jobs > RELOCATE_CONFIG.maxCopyJobs) {
      throw createRelocateError(RelocateErrorCode.invalidArgument, ERR_JOBS_RANGE)
    }
    return jobs
  }

  protected requireLocale(raw: string): LocaleType {
    const locale = parseLocale(raw)
    if (locale === null) {
      throw createRelocateError(RelocateErrorCode.invalidArgument, ERR_UNSUPPORTED_LANG, { lang: raw })
    }
    return locale
  }
}
