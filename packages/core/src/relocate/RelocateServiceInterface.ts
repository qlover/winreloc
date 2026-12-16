import type {
  ProgressReporterInterface,
  RelocateAssessmentType,
  RelocateOutcomeType,
  RelocateRequestType,
} from '../RelocateTypes'

export interface RelocateServiceInterface {
  assess(
    sourcePath: string,
    targetPath: string,
    cwd: string,
    reporter?: ProgressReporterInterface,
  ): Promise<RelocateAssessmentType>
  relocate(request: RelocateRequestType): Promise<RelocateOutcomeType>
}
