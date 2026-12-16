import { formatBytes } from '../ByteFormatUtil'
import { ERR_SPACE_DEFICIT } from '../i18n/identifier/error'
import { MessageCatalog } from '../i18n/MessageCatalog'
import type { SpaceServiceInterface } from './SpaceServiceInterface'

/**
 * 跨盘复制期间源和目标会同时占空间。
 * 剩余空间必须大于源大小的 1.1 倍；同盘改名不走这里。
 */
export class SpaceService implements SpaceServiceInterface {
  public constructor(protected readonly messages: MessageCatalog = new MessageCatalog()) {}

  public hasEnough(freeBytes: number, sourceBytes: number): boolean {
    if (sourceBytes <= 0) {
      return true
    }
    const free = BigInt(Math.floor(freeBytes))
    const source = BigInt(Math.floor(sourceBytes))
    return free * 10n > source * 11n
  }

  public deficitText(freeBytes: number, sourceBytes: number): string {
    return this.messages.text(ERR_SPACE_DEFICIT, {
      free: formatBytes(freeBytes),
      need: formatBytes(sourceBytes),
    })
  }
}
