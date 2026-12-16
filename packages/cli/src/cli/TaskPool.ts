/**
 * 有限并发地跑一组互不依赖的任务。
 * 单个任务内部仍按原顺序执行，这里只决定同时有几个任务在跑。
 */
export class TaskPool {
  public async run<T>(
    items: readonly T[],
    limit: number,
    worker: (item: T) => Promise<void>,
  ): Promise<void> {
    if (items.length === 0) {
      return
    }
    const width = Math.min(Math.max(1, limit), items.length)
    let cursor = 0
    const lanes: Array<Promise<void>> = []
    for (let lane = 0; lane < width; lane += 1) {
      lanes.push(this.drain(items, () => {
        if (cursor >= items.length) {
          return -1
        }
        const index = cursor
        cursor += 1
        return index
      }, worker))
    }
    await Promise.all(lanes)
  }

  protected async drain<T>(
    items: readonly T[],
    nextIndex: () => number,
    worker: (item: T) => Promise<void>,
  ): Promise<void> {
    let index = nextIndex()
    while (index >= 0) {
      await worker(items[index])
      index = nextIndex()
    }
  }
}
