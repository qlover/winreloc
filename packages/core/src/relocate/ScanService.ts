import path from 'node:path'

import {
  CLOUD_ATTRIBUTE_NAMES,
  KNOWN_PROFILE_DIRECTORY_NAMES,
  SENSITIVE_DIRECTORY_NAMES,
} from '../RelocateConfig'
import { RelocateErrorCode } from '../RelocateError'
import { systemErrorCode } from '../SystemErrorUtil'
import { ERR_SOURCE_MISSING, ERR_SOURCE_NOT_DIRECTORY } from '../i18n/identifier/error'
import { createRelocateError } from '../i18n/MessageCatalog'
import { CLI_SCAN_NO_CLOUD, CLI_SCAN_UNREADABLE, CLI_SIZE_UNKNOWN, CLI_SKIP_CLOUD, CLI_SKIP_REPARSE, CLI_UNKNOWN_ERROR } from '../i18n/identifier/cli'
import { MessageCatalog } from '../i18n/MessageCatalog'
import type { FileSystemGatewayInterface } from '../fs/FileSystemGatewayInterface'
import type { DirectoryCandidateType, ScanResultType } from '../RelocateTypes'
import { normalizePath } from '../PathUtil'
import type { DirectoryTreeWalkerInterface } from './DirectoryTreeWalkerInterface'
import type { ScanServiceInterface } from './ScanServiceInterface'

/**
 * 扫描用户目录下以点开头的目录，以及 Documents、Downloads。
 * 大小统计不进入 junction，避免把链接对面的整棵树算进来。
 */
export class ScanService implements ScanServiceInterface {
  public constructor(
    protected readonly gateway: FileSystemGatewayInterface,
    protected readonly walker: DirectoryTreeWalkerInterface,
    protected readonly messages: MessageCatalog = new MessageCatalog(),
  ) {}

  public isDefaultCandidate(candidate: DirectoryCandidateType): boolean {
    return !candidate.sensitive && !candidate.link && candidate.skipReason === null
  }

  public async scan(
    profilePath: string,
    onDirectory?: (name: string, fileBytes: number) => void,
  ): Promise<ScanResultType> {
    const profile = normalizePath(profilePath)
    const names = await this.gateway.readdir(profile)
    const warnings: string[] = []
    const preliminary: Array<{ name: string; absolutePath: string; link: boolean }> = []
    for (const name of names) {
      if (!this.shouldConsider(name)) {
        continue
      }
      const absolutePath = normalizePath(path.win32.join(profile, name))
      try {
        const stat = await this.gateway.lstat(absolutePath)
        if (!stat.directory && !stat.symbolicLink) {
          continue
        }
        preliminary.push({ name, absolutePath, link: stat.symbolicLink })
      } catch (error) {
        warnings.push(this.messages.text(CLI_SCAN_UNREADABLE, {
          name,
          reason: systemErrorCode(error) ?? this.messages.text(CLI_UNKNOWN_ERROR),
        }))
      }
    }
    return this.collect(preliminary, warnings, onDirectory)
  }

  public async listChildren(
    parentPath: string,
    profilePath: string,
    onDirectory?: (name: string, fileBytes: number) => void,
    measureSizes = true,
    limitBytes?: number,
  ): Promise<ScanResultType> {
    const parent = normalizePath(parentPath)
    const profile = normalizePath(profilePath)
    const names = await this.gateway.readdir(parent)
    const warnings: string[] = []
    const preliminary: Array<{ name: string; absolutePath: string; link: boolean }> = []
    for (const name of names) {
      if (name === '.' || name === '..') {
        continue
      }
      const absolutePath = normalizePath(path.win32.join(parent, name))
      try {
        const stat = await this.gateway.lstat(absolutePath)
        if (!stat.directory && !stat.symbolicLink) {
          continue
        }
        preliminary.push({
          name: path.win32.relative(profile, absolutePath),
          absolutePath,
          link: stat.symbolicLink,
        })
      } catch (error) {
        warnings.push(this.messages.text(CLI_SCAN_UNREADABLE, {
          name,
          reason: systemErrorCode(error) ?? this.messages.text(CLI_UNKNOWN_ERROR),
        }))
      }
    }
    return this.collect(preliminary, warnings, onDirectory, measureSizes, limitBytes)
  }

  public async exceeds(
    absolutePath: string,
    limitBytes: number,
    onBytes?: (fileBytes: number) => void,
  ): Promise<boolean> {
    const measure = await this.walker.measure(absolutePath, onBytes, limitBytes)
    return measure.exceeded
  }

  public async candidateAt(
    absolutePath: string,
    name: string,
    onDirectory?: (name: string, fileBytes: number) => void,
  ): Promise<DirectoryCandidateType> {
    const absolute = normalizePath(absolutePath)
    let link = false
    try {
      const stat = await this.gateway.lstat(absolute)
      if (!stat.directory && !stat.symbolicLink) {
        throw createRelocateError(RelocateErrorCode.sourceNotDirectory, ERR_SOURCE_NOT_DIRECTORY, { path: absolute })
      }
      link = stat.symbolicLink
    } catch (error) {
      if (systemErrorCode(error) === 'ENOENT') {
        throw createRelocateError(RelocateErrorCode.sourceMissing, ERR_SOURCE_MISSING, { path: absolute })
      }
      throw error
    }
    const result = await this.collect([{ name, absolutePath: absolute, link }], [], onDirectory)
    return result.candidates[0]
  }

  protected async collect(
    preliminary: Array<{ name: string; absolutePath: string; link: boolean }>,
    warnings: string[],
    onDirectory?: (name: string, fileBytes: number) => void,
    measureSizes = true,
    limitBytes?: number,
  ): Promise<ScanResultType> {
    const attributePaths = preliminary.filter((item) => !item.link).map((item) => item.absolutePath)
    let attributes: Readonly<Record<string, readonly string[]>> = {}
    try {
      attributes = await this.gateway.getAttributesBatch(attributePaths)
    } catch {
      warnings.push(this.messages.text(CLI_SCAN_NO_CLOUD))
    }
    const candidates: DirectoryCandidateType[] = []
    for (const item of preliminary) {
      candidates.push(await this.toCandidate(item, attributes, onDirectory, measureSizes, limitBytes))
    }
    candidates.sort((left, right) => right.sizeBytes - left.sizeBytes || left.name.localeCompare(right.name))
    return { candidates, warnings }
  }

  protected async toCandidate(
    item: { name: string; absolutePath: string; link: boolean },
    attributes: Readonly<Record<string, readonly string[]>>,
    onDirectory?: (name: string, fileBytes: number) => void,
    measureSizes = true,
    limitBytes?: number,
  ): Promise<DirectoryCandidateType> {
    const sensitive = this.isSensitive(item.name)
    if (item.link) {
      return {
        name: item.name,
        absolutePath: item.absolutePath,
        sizeBytes: 0,
        measured: false,
        sizeCapped: false,
        sensitive,
        link: true,
        skipReason: null,
      }
    }
    const attrs = attributes[item.absolutePath] ?? []
    const skipReason = this.skipReasonFor(attrs)
    if (skipReason !== null) {
      return {
        name: item.name,
        absolutePath: item.absolutePath,
        sizeBytes: 0,
        measured: false,
        sizeCapped: false,
        sensitive,
        link: false,
        skipReason,
      }
    }
    if (!measureSizes) {
      return {
        name: item.name,
        absolutePath: item.absolutePath,
        sizeBytes: 0,
        measured: false,
        sizeCapped: false,
        sensitive,
        link: false,
        skipReason: null,
      }
    }
    try {
      const measure = await this.walker.measure(item.absolutePath, (fileBytes) => {
        onDirectory?.(item.name, fileBytes)
      }, limitBytes)
      return {
        name: item.name,
        absolutePath: item.absolutePath,
        sizeBytes: measure.fileBytes,
        measured: true,
        sizeCapped: measure.exceeded,
        sensitive,
        link: false,
        skipReason: null,
      }
    } catch (error) {
      const reason = systemErrorCode(error) ?? (error instanceof Error ? error.message : this.messages.text(CLI_UNKNOWN_ERROR))
      return {
        name: item.name,
        absolutePath: item.absolutePath,
        sizeBytes: 0,
        measured: false,
        sizeCapped: false,
        sensitive,
        link: false,
        skipReason: this.messages.text(CLI_SIZE_UNKNOWN, { reason }),
      }
    }
  }

  protected shouldConsider(name: string): boolean {
    if (name.startsWith('.')) {
      return name !== '.' && name !== '..'
    }
    return KNOWN_PROFILE_DIRECTORY_NAMES.some((item) => item.toLowerCase() === name.toLowerCase())
  }

  protected isSensitive(name: string): boolean {
    const leaf = path.win32.basename(name)
    return SENSITIVE_DIRECTORY_NAMES.some((item) => item.toLowerCase() === leaf.toLowerCase())
  }

  protected skipReasonFor(attributes: readonly string[]): string | null {
    const cloud = attributes.some((attribute) =>
      CLOUD_ATTRIBUTE_NAMES.some((name) => name.toLowerCase() === attribute.toLowerCase()),
    )
    if (cloud) {
      return this.messages.text(CLI_SKIP_CLOUD)
    }
    const reparse = attributes.some((attribute) => attribute.toLowerCase() === 'reparsepoint')
    if (reparse) {
      return this.messages.text(CLI_SKIP_REPARSE)
    }
    return null
  }
}
