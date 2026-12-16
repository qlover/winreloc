export const MoveStrategy = {
  rename: 'rename',
  copy: 'copy',
} as const

export type MoveStrategyType = (typeof MoveStrategy)[keyof typeof MoveStrategy]

export const RelocatePhase = {
  copying: 'copying',
  copied: 'copied',
  sourceRemoved: 'source-removed',
} as const

export type RelocatePhaseType = (typeof RelocatePhase)[keyof typeof RelocatePhase]

export const RelocateStatus = {
  moved: 'moved',
  skipped: 'skipped',
} as const

export type RelocateStatusType = (typeof RelocateStatus)[keyof typeof RelocateStatus]

export const LinkType = {
  junction: 'junction',
  file: 'file',
} as const

export type LinkTypeType = (typeof LinkType)[keyof typeof LinkType]

export const ProgressPhase = {
  rename: 'rename',
  removeSource: 'remove-source',
  junction: 'junction',
  restore: 'restore',
} as const

export type ProgressPhaseType = (typeof ProgressPhase)[keyof typeof ProgressPhase]

export const SelectionKind = {
  acceptDefault: 'accept-default',
  explicit: 'explicit',
  exclude: 'exclude',
  all: 'all',
  more: 'more',
  detail: 'detail',
  path: 'path',
  invalid: 'invalid',
} as const

export type SelectionKindType = (typeof SelectionKind)[keyof typeof SelectionKind]

export interface FileStatType {
  readonly directory: boolean
  readonly symbolicLink: boolean
  readonly sizeBytes: number
  readonly volumeId: number
}

export interface DriveInfoType {
  readonly letter: string
  readonly freeBytes: number
  readonly fileSystem: string
}

export interface DirectoryCandidateType {
  readonly name: string
  readonly absolutePath: string
  readonly sizeBytes: number
  readonly measured: boolean
  readonly sizeCapped: boolean
  readonly sensitive: boolean
  readonly link: boolean
  readonly skipReason: string | null
}

export interface ScanResultType {
  readonly candidates: readonly DirectoryCandidateType[]
  readonly warnings: readonly string[]
}

export interface TreeMeasureType {
  readonly fileCount: number
  readonly fileBytes: number
  readonly linkCount: number
  readonly exceeded: boolean
}

export interface ProgressReporterInterface {
  onProgress(copiedBytes: number, totalBytes: number, label?: string): void
  onPhase(phase: ProgressPhaseType): void
}

export interface RelocateStateType {
  readonly phase: RelocatePhaseType
  readonly strategy: MoveStrategyType
  readonly sourcePath: string
  readonly targetPath: string
  readonly bytes: number
}

export interface RelocateRequestType {
  readonly sourcePath: string
  readonly targetPath: string
  readonly cwd: string
  readonly reporter: ProgressReporterInterface
  readonly spaceReserved?: boolean
}

export interface RelocateAssessmentType {
  readonly sourcePath: string
  readonly targetPath: string
  readonly bytes: number
  readonly strategy: MoveStrategyType
  readonly freeBytes: number
  readonly enough: boolean
  readonly countsTowardSpace: boolean
  readonly reclaimableBytes: number
  readonly skip: boolean
  readonly unfinished: boolean
  readonly sensitive: boolean
  readonly attributeWarning: string | null
}

export interface RelocateOutcomeType {
  readonly status: RelocateStatusType
  readonly sourcePath: string
  readonly targetPath: string
  readonly bytes: number
  readonly strategy: MoveStrategyType | null
}

export interface DirectDestinationRequestType {
  readonly profilePath: string
  readonly directoryName: string
  readonly rawDestination: string | null
  readonly drives: readonly DriveInfoType[]
}

export interface RootDestinationRequestType {
  readonly profilePath: string
  readonly rawDestination: string | null
  readonly drives: readonly DriveInfoType[]
}

export interface ParsedCommandType {
  readonly help: boolean
  readonly version: boolean
  readonly dryRun: boolean
  readonly yes: boolean
  readonly jobs: number
  readonly locale: 'zh' | 'en'
  readonly directoryName: string | null
  readonly destination: string | null
}

export interface SelectionActionType {
  readonly kind: SelectionKindType
  readonly indexes: readonly number[]
  readonly message: string | null
}

export interface RunContextType {
  readonly profilePath: string
  readonly cwd: string
}

export interface WizardOptionsType {
  readonly profilePath: string
  readonly cwd: string
  readonly dryRun: boolean
  readonly yes: boolean
  readonly jobs: number
}
