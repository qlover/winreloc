import type {
  DriveInfoType,
  FileStatType,
  LinkTypeType,
} from '../RelocateTypes'

/**
 * 文件与磁盘操作的端口。
 * 业务代码只依赖它，测试用内存实现替换，不碰真实磁盘。
 */
export interface FileSystemGatewayInterface {
  lstat(targetPath: string): Promise<FileStatType>
  readdir(targetPath: string): Promise<readonly string[]>
  mkdir(targetPath: string): Promise<void>
  copyFile(sourcePath: string, targetPath: string, onChunk: (chunkBytes: number) => void): Promise<void>
  readBytes(targetPath: string): Promise<Buffer>
  writeBytes(targetPath: string, data: Buffer): Promise<void>
  rename(sourcePath: string, targetPath: string): Promise<void>
  unlink(targetPath: string): Promise<void>
  rmdir(targetPath: string): Promise<void>
  symlink(target: string, linkPath: string, linkType: LinkTypeType): Promise<void>
  readlink(targetPath: string): Promise<string>
  freeBytes(targetPath: string): Promise<number>
  volumeId(targetPath: string): Promise<number>
  getAttributesBatch(targetPaths: readonly string[]): Promise<Readonly<Record<string, readonly string[]>>>
  makeWritable(targetPath: string): Promise<void>
}

export interface DriveQueryInterface {
  listFixedDrives(): Promise<readonly DriveInfoType[]>
}
