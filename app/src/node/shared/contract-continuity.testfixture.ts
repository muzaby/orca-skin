// 계약 표본 — Conversation Continuity 도착 (0341). import 없음.
//
// 에이전트 호스트가 새 세션(핸드오프·분기)의 첫 턴에서 저장 스트림으로 보내는 프레임(`frames`)과 그 턴이
// 화면에 내보내는 이벤트 순서(`forwarded`)다. 두 실행 주체의 시험이 같은 표본을 본다:
// - 에이전트 쪽은 실제 코디네이터·송신기를 `turn` 입력으로 돌려 나온 프레임·이벤트가 표본과 같은지 본다.
// - 데이터 쪽은 `frames` 를 실제 수신기에 넣어 `source` 가 심어진 DB 에 `stored` 가 남는지 본다.
// 표본이 바뀌면 양쪽 시험이 함께 바뀌어야 하므로 한쪽만 고쳐서는 통과하지 못한다.

export interface ContinuityFrame {
  kind: 'notify' | 'request'
  method: string
  payload: unknown
  answer?: unknown
}

const AUTO_MESSAGE =
  '/compact [핸드오프] 이 세션은 이전 세션 "원본 대화"에서 핸드오프로 이어졌다.\n이전 대화의 전체 이력이 이 세션의 컨텍스트에 로드되어 있다. 이전 대화에서\n무엇을 했는지 다음 구조를 보존해 압축 요약하라: ① 배경·컨텍스트 ② 목표\n③ 확정된 결정·제약 ④ 드러난/잠재/미해결 이슈 ⑤ 다음 단계(1개).\n파일 경로·식별자·에러 메시지·확정 코드 조각·정확한 수치는 원문 그대로 보존한다.'

export const CONTINUITY_SAMPLE = {
  // 출발 세션 — 데이터 쪽 시험이 이 이력을 심고, 에이전트 쪽 시험이 이 제목으로 핸드오프 자동 메시지를 만든다.
  source: {
    id: 'src-session',
    title: '원본 대화',
    turns: [
      { role: 'user', text: '질문' },
      { role: 'assistant', text: '답' }
    ]
  },
  // 에이전트가 이 계보의 턴을 시작하는 입력 — 송신기가 그대로 `turn.begin` 에 싣는다.
  handoff: {
    sessionId: 'new-session',
    initialTitle: '[핸드오프] 원본 대화',
    message: AUTO_MESSAGE,
    lineage: { parentSessionId: 'src-session', relation: 'handoff' },
    frames: [
      {
        kind: 'notify',
        method: 'turn.begin',
        payload: {
          turnKey: 'turn_1',
          backend: 'claude',
          fields: {
            pendingUserText: AUTO_MESSAGE,
            initialTitle: '[핸드오프] 원본 대화',
            pendingProjectId: null,
            agentKind: 'code',
            lineage: {
              parentSessionId: 'src-session',
              relation: 'handoff'
            },
            cwd: '/w',
            dbSessionId: 'new-session',
            providerKey: null,
            isNewSession: true
          }
        }
      },
      {
        kind: 'notify',
        method: 'turn.event',
        payload: {
          turnKey: 'turn_1',
          event: {
            type: 'session.info',
            sessionId: 'new-session',
            oo: {
              patch: {
                agentKind: 'code',
                cwd: '/w'
              }
            }
          }
        }
      },
      {
        kind: 'notify',
        method: 'turn.event',
        payload: {
          turnKey: 'turn_1',
          event: {
            type: 'session.state',
            sessionId: 'new-session',
            acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
          }
        }
      },
      {
        kind: 'request',
        method: 'turn.commitUser',
        payload: {
          turnKey: 'turn_1',
          batch: {
            messageKey: 'u:prompt-item',
            text: AUTO_MESSAGE,
            createdAt: 1
          }
        },
        answer: {
          id: 1,
          created: true
        }
      }
    ] as ContinuityFrame[],
    // 창 세션 이벤트(0360 §10-A): 정보 갱신 · 확정된 입력. 합성 턴 끝(idle)은 저장되지만 창으로 가지 않는다.
    forwarded: ['session.info', 'prompt.accepted'],
    // 수신기가 이 프레임으로 DB 에 남겨야 하는 것 — 복사 이력 없이 자동 메시지(user) 하나.
    stored: {
      title: '[핸드오프] 원본 대화',
      lineage: { parent_session_id: 'src-session', relation: 'handoff' },
      parts: [['user', 'text']]
    }
  },
  fork: {
    sessionId: 'fork-session',
    message: '다른 방향으로 가자',
    lineage: { parentSessionId: 'src-session', relation: 'fork' },
    frames: [
      {
        kind: 'notify',
        method: 'turn.begin',
        payload: {
          turnKey: 'turn_1',
          backend: 'claude',
          fields: {
            pendingUserText: '다른 방향으로 가자',
            pendingProjectId: null,
            agentKind: 'code',
            lineage: {
              parentSessionId: 'src-session',
              relation: 'fork'
            },
            cwd: '/w',
            dbSessionId: 'fork-session',
            providerKey: null,
            isNewSession: true
          }
        }
      },
      {
        kind: 'notify',
        method: 'turn.event',
        payload: {
          turnKey: 'turn_1',
          event: {
            type: 'session.info',
            sessionId: 'fork-session',
            oo: {
              patch: {
                agentKind: 'code',
                cwd: '/w'
              }
            }
          }
        }
      },
      {
        kind: 'notify',
        method: 'turn.event',
        payload: {
          turnKey: 'turn_1',
          event: {
            type: 'session.state',
            sessionId: 'fork-session',
            acp: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
          }
        }
      },
      {
        kind: 'request',
        method: 'turn.commitUser',
        payload: {
          turnKey: 'turn_1',
          batch: {
            messageKey: 'u:prompt-item',
            text: '다른 방향으로 가자',
            createdAt: 1
          }
        },
        answer: {
          id: 1,
          created: true
        }
      }
    ] as ContinuityFrame[],
    // 창 세션 이벤트(0360 §10-A): 정보 갱신 · 확정된 입력. 합성 턴 끝(idle)은 저장되지만 창으로 가지 않는다.
    forwarded: ['session.info', 'prompt.accepted'],
    // 복사된 [user, assistant] 이력 + '분기된 지점' 마커 + 새 user 발화가 그 뒤에.
    stored: {
      lineage: { parent_session_id: 'src-session', relation: 'fork' },
      parts: [
        ['user', 'text'],
        ['assistant', 'text'],
        ['assistant', 'fork_boundary'],
        ['user', 'text']
      ]
    }
  }
}
