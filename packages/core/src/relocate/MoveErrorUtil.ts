import { RelocateError, RelocateErrorCode } from '../RelocateError'
import { systemErrorCode } from '../SystemErrorUtil'
import { ERR_BUSY, ERR_COPY_FAILED_DETAIL, ERR_DISK_FULL } from '../i18n/identifier/error'
import { createRelocateError } from '../i18n/MessageCatalog'

/**
 * 把复制或改名时的系统错误收成迁移错误。
 * 占用和权限不足要提示用户先关程序，空间不足单独提示。
 * 已经是迁移错误的原样返回，避免把原因再包一层。
 */
export function wrapMoveError(error: unknown): Error {
  if (error instanceof RelocateError) {
    return error
  }
  const code = systemErrorCode(error)
  if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') {
    return createRelocateError(RelocateErrorCode.busy, ERR_BUSY)
  }
  if (code === 'ENOSPC') {
    return createRelocateError(RelocateErrorCode.insufficientSpace, ERR_DISK_FULL)
  }
  const detail = error instanceof Error ? error.message : String(error)
  return createRelocateError(RelocateErrorCode.copyFailed, ERR_COPY_FAILED_DETAIL, { detail })
}
