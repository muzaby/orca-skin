// 이력 parts 계약 표본(0341) — 데이터 호스트가 이력 페이지로 주는 메시지·본문 조각(`HistoryPageReply`)과 그것을 읽는 창.
// 아무것도 import 하지 않는다. 생산(데이터)은 실제 핸들러가 낸 응답이 이 함수들이 만든 값과 같은지, 소비(창)는 같은 값을 전송 계층 응답으로
// 받아 chatStore·본문 읽기가 메시지를 맞게 채우는지 본다. 본문 응답은 64KB 조각의 base64라 리터럴로 두지 않고 조각 생성 함수로 둔다.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function toBase64(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]
    const b1 = bytes[i + 1]
    const b2 = bytes[i + 2]
    const triple = (b0 << 16) | ((b1 ?? 0) << 8) | (b2 ?? 0)
    out += ALPHABET[(triple >> 18) & 63] + ALPHABET[(triple >> 12) & 63]
    out += b1 === undefined ? '=' : ALPHABET[(triple >> 6) & 63]
    out += b2 === undefined ? '=' : ALPHABET[triple & 63]
  }
  return out
}

// 본문 하나가 한 쪽(256KB)에 들어가지 않는 텍스트 — JSON 으로 280,034바이트라 64KB 조각 5개가 된다.
export function largeBodyText(): string {
  return 'needle ' + '🦦界'.repeat(40000)
}

export function textParts(text: string): { type: 'text'; text: string }[] {
  return [{ type: 'text', text }]
}

// 쪽에 들어가지 않아 본문을 미룬 메시지 — `parts` 는 비고 `deferredBody` 가 본문의 위치(세대·바이트 수)를 가리킨다.
export function deferredMessage(spec: {
  session: string
  generation: string
  id: string
  role: 'user' | 'assistant'
  createdAt: number
  bytes: number
}): {
  id: string
  role: 'user' | 'assistant'
  createdAt: number
  parts: never[]
  deferredBody: {
    kind: 'parts'
    session: string
    generation: string
    message: string
    bytes: number
  }
} {
  return {
    id: spec.id,
    role: spec.role,
    createdAt: spec.createdAt,
    parts: [],
    deferredBody: {
      kind: 'parts',
      session: spec.session,
      generation: spec.generation,
      message: spec.id,
      bytes: spec.bytes
    }
  }
}

// 본문 조회(`kind: 'body'`)에 이어서 받는 응답 열 — `JSON.stringify(parts)` 의 UTF-8 바이트를 `chunkBytes` 단위로 자르고 조각마다 base64.
// 요청이 되돌리는 `sessionId`·`requestId`·`openGeneration` 은 받은 쪽이 요청에서 채운다.
export interface HistoryBodyReply {
  status: 'body'
  generation: string
  bytes: number
  base64: string
  offset: number
  nextOffset: number
  done: boolean
}
export function historyBodyReplies(
  parts: readonly unknown[],
  generation: string,
  chunkBytes: number
): HistoryBodyReply[] {
  const bytes = new TextEncoder().encode(JSON.stringify(parts))
  const replies: HistoryBodyReply[] = []
  for (let offset = 0; offset < bytes.length; offset += chunkBytes) {
    const nextOffset = Math.min(offset + chunkBytes, bytes.length)
    replies.push({
      status: 'body',
      generation,
      bytes: bytes.length,
      base64: toBase64(bytes.subarray(offset, nextOffset)),
      offset,
      nextOffset,
      done: nextOffset === bytes.length
    })
  }
  return replies
}

// 한 턴의 `events`(`contract-turn-events` 의 `SETTLEMENT_FLOWS`)를 저장한 뒤 `loadSession` 이 돌려주는 세션 — 시계는 1000, 세션 `s1`·작업 폴더 `/w`.
// 생산(데이터)은 같은 입력을 저장·복원해 이 값과 같은지, 소비(창)는 이 값을 `LOAD_SESSION` 에 넣어 실시간 결과와 같은 도구 결과가 되는지 본다.
export const SETTLEMENT_LOADED: Record<
  'no_result' | 'retracted' | 'user-rejected' | 'cancelled' | 'late-result',
  unknown
> = {
  no_result: {
    id: 's1',
    backend: 'claude',
    agentKind: 'code',
    title: null,
    providerKey: null,
    modelFamily: null,
    projectId: null,
    cwd: '/w',
    extraDirs: [],
    messages: [
      {
        id: 'a:1',
        role: 'assistant',
        createdAt: 1000,
        parts: [
          {
            type: 'tool_call',
            toolName: 'Read',
            args: {},
            toolRunId: 't'
          },
          {
            type: 'tool_result',
            result: {
              reason: 'not_executed',
              message: '실행되지 않았습니다'
            },
            isError: true,
            nonExecution: {
              source: 'host',
              kind: 'no_result'
            },
            toolRunId: 't'
          }
        ]
      }
    ]
  },
  retracted: {
    id: 's1',
    backend: 'claude',
    agentKind: 'code',
    title: null,
    providerKey: null,
    modelFamily: null,
    projectId: null,
    cwd: '/w',
    extraDirs: [],
    messages: [
      {
        id: 'a:1',
        role: 'assistant',
        createdAt: 1000,
        parts: [
          {
            type: 'tool_call',
            toolName: 'Read',
            args: {},
            toolRunId: 't'
          },
          {
            type: 'tool_result',
            result: {
              reason: 'not_executed',
              message: '실행되지 않았습니다'
            },
            isError: true,
            nonExecution: {
              source: 'host',
              kind: 'retracted'
            },
            toolRunId: 't'
          }
        ]
      }
    ]
  },
  'user-rejected': {
    id: 's1',
    backend: 'claude',
    agentKind: 'code',
    title: null,
    providerKey: null,
    modelFamily: null,
    projectId: null,
    cwd: '/w',
    extraDirs: [],
    messages: [
      {
        id: 'a:1',
        role: 'assistant',
        createdAt: 1000,
        parts: [
          {
            type: 'tool_call',
            toolName: 'Read',
            args: {},
            toolRunId: 't'
          },
          {
            type: 'tool_result',
            result: 'receipt',
            isError: true,
            nonExecution: {
              source: 'sdk',
              kind: 'user-rejected'
            },
            toolRunId: 't'
          }
        ]
      }
    ]
  },
  cancelled: {
    id: 's1',
    backend: 'claude',
    agentKind: 'code',
    title: null,
    providerKey: null,
    modelFamily: null,
    projectId: null,
    cwd: '/w',
    extraDirs: [],
    messages: [
      {
        id: 'a:1',
        role: 'assistant',
        createdAt: 1000,
        parts: [
          {
            type: 'tool_call',
            toolName: 'Read',
            args: {},
            toolRunId: 't'
          },
          {
            type: 'tool_result',
            result: 'receipt',
            isError: true,
            nonExecution: {
              source: 'sdk',
              kind: 'cancelled'
            },
            toolRunId: 't'
          }
        ]
      }
    ]
  },
  'late-result': {
    id: 's1',
    backend: 'claude',
    agentKind: 'code',
    title: null,
    providerKey: null,
    modelFamily: null,
    projectId: null,
    cwd: '/w',
    extraDirs: [],
    messages: [
      {
        id: 'a:1',
        role: 'assistant',
        createdAt: 1000,
        parts: [
          {
            type: 'tool_call',
            toolName: 'Read',
            args: {},
            toolRunId: 't'
          },
          {
            type: 'tool_result',
            result: 'receipt',
            isError: false,
            toolRunId: 't'
          }
        ]
      }
    ]
  }
}

// 계획 승인 턴(`contract-turn-events` 의 `PLAN_REVIEW_FLOWS`)의 `persisted` 단계를 저장한 뒤 행에서 복원한 메시지 parts — 이웃 도구 호출 `neighbor` 와
// 승인 시점 입력으로 고쳐진 `ExitPlanMode`(`exit`). 두 순서가 같다. 생산(데이터)은 같은 입력을 저장·복원해 이 값과 같은지, 소비(창)는 이 값을 `LOAD_SESSION` 에 넣어
// 실시간 화면과 같은 계획 카드가 되는지 본다.
export const PLAN_REVIEW_PARTS: unknown[] = [
  {
    type: 'tool_call',
    toolName: 'Read',
    args: {
      file_path: 'other.md'
    },
    toolRunId: 'neighbor'
  },
  {
    type: 'tool_call',
    toolName: 'ExitPlanMode',
    args: {
      allowedPrompts: [
        {
          tool: 'Bash',
          prompt: '테스트를 실행한다'
        }
      ],
      extra: 'keep',
      plan: '# 승인 시점 본문',
      planFilePath: 'ROOT/plans/review.md'
    },
    toolRunId: 'exit'
  }
]
