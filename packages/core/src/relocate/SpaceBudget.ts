import type { SpaceService } from './SpaceService'

/**
 * 一次批量复制共用的空间账本。
 * 每个目录开始前先扣掉它的大小，失败并清掉临时目录后再还回去。
 */
export class SpaceBudget {
  public constructor(
    protected remainingBytes: number,
    protected readonly spaceService: SpaceService,
  ) {}

  public remaining(): number {
    return this.remainingBytes
  }

  public tryReserve(bytes: number): boolean {
    const size = Math.max(0, Math.floor(bytes))
    if (!this.spaceService.hasEnough(this.remainingBytes, size)) {
      return false
    }
    this.remainingBytes -= size
    return true
  }

  public release(bytes: number): void {
    this.remainingBytes += Math.max(0, Math.floor(bytes))
  }
}
