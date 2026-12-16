import type { ProgressReporterInterface, TreeMeasureType } from '../RelocateTypes'

export interface DirectoryTreeWalkerInterface {
  measure(targetPath: string, onBytes?: (fileBytes: number) => void, limitBytes?: number): Promise<TreeMeasureType>
  copy(
    sourcePath: string,
    targetPath: string,
    reporter: ProgressReporterInterface,
    totalBytes: number,
  ): Promise<void>
  remove(targetPath: string): Promise<void>
}
