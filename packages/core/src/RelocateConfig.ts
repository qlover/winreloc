/**
 * 迁移策略里的固定名单和阈值。
 * 只放数据，不写分支。
 */
export const SENSITIVE_DIRECTORY_NAMES = [
  '.ssh',
  '.gnupg',
  '.aws',
  '.azure',
  '.kube',
  '.docker',
  '.git-credentials',
  '.netrc',
  '.npmrc',
] as const

export const KNOWN_PROFILE_DIRECTORY_NAMES = ['Documents', 'Downloads'] as const

export const CONTAINER_PROFILE_RELATIVES = [
  'AppData',
  'AppData\\Local',
  'AppData\\Roaming',
  'AppData\\LocalLow',
] as const

export const SYSTEM_PROFILE_RELATIVES = [
  'AppData\\Local\\Microsoft',
  'AppData\\Local\\Packages',
  'AppData\\Roaming\\Microsoft',
] as const

export const CLOUD_ATTRIBUTE_NAMES = ['RecallOnDataAccess', 'RecallOnOpen', 'Offline'] as const

export const RELOCATE_CONFIG = {
  spaceMarginRatio: 1.1,
  defaultCopyJobs: 2,
  maxCopyJobs: 4,
  previewLimit: 20,
  maxFolderBytes: 10 * 1024 * 1024 * 1024,
  stagingSuffix: '.winreloc-tmp',
  stateSuffix: '.winreloc-state.json',
  copyBufferBytes: 1024 * 1024,
  smallFileBytes: 1024 * 1024,
} as const
