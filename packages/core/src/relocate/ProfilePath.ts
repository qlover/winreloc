import path from 'node:path'

import { CONTAINER_PROFILE_RELATIVES, SYSTEM_PROFILE_RELATIVES } from '../RelocateConfig'
import { RelocateErrorCode } from '../RelocateError'
import { ERR_DIRECTORY_IS_PATH } from '../i18n/identifier/error'
import { createRelocateError } from '../i18n/MessageCatalog'
import { isSameOrInside, normalizePath, samePath } from '../PathUtil'

export type ProfileRelativeKind = 'container' | 'system'

/**
 * 把用户输入收成用户目录下的相对路径。
 * AppData、Local、Roaming 这类容器目录，以及 Windows 组件目录，不能整棵搬走。
 */
export class ProfilePath {
  public parse(input: string): string {
    const trimmed = input.trim().replace(/\//g, '\\').replace(/^\\+/, '').replace(/\\+$/g, '')
    if (trimmed === '' || /^[a-zA-Z]:/.test(trimmed) || trimmed.startsWith('\\\\')) {
      throw this.invalid()
    }
    const parts = trimmed.split('\\')
    if (parts.some((part) => part === '' || part === '.' || part === '..')) {
      throw this.invalid()
    }
    return parts.join('\\')
  }

  public resolve(profilePath: string, relativePath: string): string {
    const relative = this.parse(relativePath)
    const absolute = normalizePath(path.win32.join(profilePath, relative))
    if (samePath(profilePath, absolute) || !isSameOrInside(profilePath, absolute)) {
      throw this.invalid()
    }
    return absolute
  }

  public kind(relativePath: string): ProfileRelativeKind | null {
    const key = this.parse(relativePath).toLowerCase()
    if (CONTAINER_PROFILE_RELATIVES.some((item) => item.toLowerCase() === key)) {
      return 'container'
    }
    if (SYSTEM_PROFILE_RELATIVES.some((item) => key === item.toLowerCase() || key.startsWith(`${item.toLowerCase()}\\`))) {
      return 'system'
    }
    return null
  }

  public isTemp(relativePath: string): boolean {
    return this.parse(relativePath).toLowerCase() === 'appdata\\local\\temp'
  }

  protected invalid() {
    return createRelocateError(RelocateErrorCode.invalidArgument, ERR_DIRECTORY_IS_PATH)
  }
}
