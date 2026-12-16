import type { DirectoryCandidateType, ScanResultType } from '../RelocateTypes'

export interface ScanServiceInterface {
  scan(profilePath: string, onDirectory?: (name: string, fileBytes: number) => void): Promise<ScanResultType>
  listChildren(
    parentPath: string,
    profilePath: string,
    onDirectory?: (name: string, fileBytes: number) => void,
    measureSizes?: boolean,
    limitBytes?: number,
  ): Promise<ScanResultType>
  exceeds(absolutePath: string, limitBytes: number, onBytes?: (fileBytes: number) => void): Promise<boolean>
  candidateAt(
    absolutePath: string,
    name: string,
    onDirectory?: (name: string, fileBytes: number) => void,
  ): Promise<DirectoryCandidateType>
  isDefaultCandidate(candidate: DirectoryCandidateType): boolean
}
