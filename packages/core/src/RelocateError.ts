export const RelocateErrorCode = {
  sourceMissing: 'SOURCE_MISSING',
  sourceNotDirectory: 'SOURCE_NOT_DIRECTORY',
  targetExists: 'TARGET_EXISTS',
  targetInsideSource: 'TARGET_INSIDE_SOURCE',
  samePath: 'SAME_PATH',
  insufficientSpace: 'INSUFFICIENT_SPACE',
  destinationRequired: 'DESTINATION_REQUIRED',
  busy: 'BUSY',
  copyFailed: 'COPY_FAILED',
  junctionFailed: 'JUNCTION_FAILED',
  cloudPlaceholder: 'CLOUD_PLACEHOLDER',
  cwdInsideSource: 'CWD_INSIDE_SOURCE',
  invalidArgument: 'INVALID_ARGUMENT',
  locked: 'LOCKED',
  inconsistentState: 'INCONSISTENT_STATE',
} as const

export type RelocateErrorCodeType = (typeof RelocateErrorCode)[keyof typeof RelocateErrorCode]

/**
 * 迁移失败。
 * code 给调用方分支。messageId 指向语言包，界面按当前语言重新取文案。
 * message 保留中文，方便不经语言包的调用方直接阅读。
 */
export class RelocateError extends Error {
  public readonly code: RelocateErrorCodeType
  public readonly messageId: string | null
  public readonly messageValues: Readonly<Record<string, string | number>>

  public constructor(
    code: RelocateErrorCodeType,
    message: string,
    messageId: string | null = null,
    messageValues: Readonly<Record<string, string | number>> = {},
  ) {
    super(message)
    this.name = 'RelocateError'
    this.code = code
    this.messageId = messageId
    this.messageValues = messageValues
  }
}
