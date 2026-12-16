export interface SpaceServiceInterface {
  hasEnough(freeBytes: number, sourceBytes: number): boolean
  deficitText(freeBytes: number, sourceBytes: number): string
}
