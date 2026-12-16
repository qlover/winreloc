import path from 'node:path'

import { RelocateErrorCode } from '../RelocateError'
import { ERR_DESTINATION_REQUIRED, ERR_DESTINATION_SHAPE, ERR_UNKNOWN_DRIVE } from '../i18n/identifier/error'
import { createRelocateError } from '../i18n/MessageCatalog'
import type {
  DirectDestinationRequestType,
  DriveInfoType,
  RootDestinationRequestType,
} from '../RelocateTypes'
import { driveLetter, normalizePath } from '../PathUtil'
import type { DestinationServiceInterface } from './DestinationServiceInterface'

/**
 * 把盘符简写展开成 `盘符:\Users\<用户名>\...`。
 * 只有一个非 C 固定盘时才能省略目标；多盘必须写明。
 */
export class DestinationService implements DestinationServiceInterface {
  public resolveDirectTarget(request: DirectDestinationRequestType): string {
    if (request.rawDestination === null) {
      const letter = this.onlyNonSystemLetter(request.drives)
      return this.childTarget(this.userRoot(request.profilePath, letter), request.directoryName)
    }
    const parsed = this.parseRaw(request.rawDestination)
    if (parsed.kind === 'path') {
      return parsed.path
    }
    this.assertKnownLetter(parsed.letter, request.drives)
    return this.childTarget(this.userRoot(request.profilePath, parsed.letter), request.directoryName)
  }

  public resolveRoot(request: RootDestinationRequestType): string {
    if (request.rawDestination === null) {
      const letter = this.onlyNonSystemLetter(request.drives)
      return this.userRoot(request.profilePath, letter)
    }
    const parsed = this.parseRaw(request.rawDestination)
    if (parsed.kind === 'path') {
      return parsed.path
    }
    this.assertKnownLetter(parsed.letter, request.drives)
    return this.userRoot(request.profilePath, parsed.letter)
  }

  public childTarget(rootPath: string, directoryName: string): string {
    return normalizePath(path.win32.join(rootPath, directoryName))
  }

  protected userRoot(profilePath: string, letter: string): string {
    const userName = path.win32.basename(normalizePath(profilePath))
    return normalizePath(path.win32.join(`${letter.toUpperCase()}:\\`, 'Users', userName))
  }

  protected onlyNonSystemLetter(drives: readonly DriveInfoType[]): string {
    const others = drives.filter((drive) => drive.letter.toUpperCase() !== 'C')
    if (others.length !== 1) {
      const letters = drives.map((drive) => drive.letter.toUpperCase()).join(', ') || '-'
      throw createRelocateError(RelocateErrorCode.destinationRequired, ERR_DESTINATION_REQUIRED, { letters })
    }
    return others[0].letter
  }

  protected assertKnownLetter(letter: string, drives: readonly DriveInfoType[]): void {
    const known = drives.some((drive) => drive.letter.toUpperCase() === letter.toUpperCase())
    if (!known) {
      throw createRelocateError(RelocateErrorCode.invalidArgument, ERR_UNKNOWN_DRIVE, { letter })
    }
  }

  protected parseRaw(raw: string): { kind: 'letter'; letter: string } | { kind: 'path'; path: string } {
    const trimmed = raw.trim()
    const singleLetter = /^([a-zA-Z])$/.exec(trimmed)
    if (singleLetter) {
      return { kind: 'letter', letter: singleLetter[1].toUpperCase() }
    }
    const letterOnly = /^([a-zA-Z]):[\\/]?$/.exec(trimmed)
    if (letterOnly) {
      return { kind: 'letter', letter: letterOnly[1].toUpperCase() }
    }
    if (/^[a-zA-Z]:[\\/]/.test(trimmed)) {
      const normalized = normalizePath(trimmed)
      const letter = driveLetter(normalized)
      if (letter === null || normalizePath(trimmed) === `${letter}:\\`) {
        return { kind: 'letter', letter: letter ?? trimmed[0].toUpperCase() }
      }
      return { kind: 'path', path: normalized }
    }
    throw createRelocateError(RelocateErrorCode.invalidArgument, ERR_DESTINATION_SHAPE)
  }
}
