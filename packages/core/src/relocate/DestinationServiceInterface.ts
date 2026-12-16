import type {
  DirectDestinationRequestType,
  RootDestinationRequestType,
} from '../RelocateTypes'

export interface DestinationServiceInterface {
  resolveDirectTarget(request: DirectDestinationRequestType): string
  resolveRoot(request: RootDestinationRequestType): string
  childTarget(rootPath: string, directoryName: string): string
}
