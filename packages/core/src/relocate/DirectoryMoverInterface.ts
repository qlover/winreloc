import type { RelocateOutcomeType, RelocateRequestType, RelocateStateType } from '../RelocateTypes'

/**
 * 把目录从源路径搬到目标路径的一种做法。
 * 改名和跨盘复制都实现它，编排层按策略选一个，不再分叉两套流程。
 * resume 从状态文件记录的阶段接着做。
 */
export interface DirectoryMoverInterface {
  move(request: RelocateRequestType, bytes: number): Promise<RelocateOutcomeType>
  resume(request: RelocateRequestType, state: RelocateStateType): Promise<RelocateOutcomeType>
}
