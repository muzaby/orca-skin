export interface HostPair {
  /** 창이 그 호스트의 채널을 부른다. */
  invoke(kind: 'agent' | 'data', channel: string, payload?: unknown): Promise<unknown>
  /** 창이 받은 채팅 통지 */
  received: unknown[]
  /** 두 호스트를 셸의 차례로 끝낸다. 종료 코드가 0이 아니면 실패한다. */
  close(): Promise<void>
}
/** 번들한 두 호스트를 띄워 서로 잇는다. */
export declare function bootPair(out: string, root: string): Promise<HostPair>
