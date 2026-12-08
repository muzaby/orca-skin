// 계약 표본 — 턴 저장 스트림(에이전트 호스트 송신 → 데이터 호스트 수신). import 없음.
//
// 두 실행 주체의 시험이 같은 표본을 본다: 에이전트 쪽은 `turn`·`input` 을 송신기에 넣어 나온 프레임이
// `frames` 와 같은지, 데이터 쪽은 `frames` 를 수신기에 넣어 저장된 것이 `stored` 와 같은지 본다.
// 표본이 바뀌면 양쪽 시험이 함께 바뀌어야 하므로 한쪽만 고쳐서는 통과하지 못한다.

const SESSION_ID = 'session-contract-1'
const TURN_KEY = 'turn_1'

export const PERSISTENCE_SAMPLE = {
  sessionId: SESSION_ID,
  turnKey: TURN_KEY,
  backend: 'claude',
  // 에이전트 쪽 턴 상태 가운데 저장 스트림이 싣는 필드(시작 필드 + 도중 필드). 값은 서로·기본값과 다르다.
  turn: {
    pendingUserText: 'first words',
    initialTitle: 'Contract sample title',
    pendingProjectId: null,
    agentKind: 'code',
    cwd: '/work/contract-cwd',
    extraDirs: ['/work/contract-extra'],
    providerKey: 'provider-contract',
    modelFamily: 'family-contract',
    isNewSession: true
  },
  // 어댑터가 낸 이벤트(송신기가 메시지 키를 붙이기 전).
  input: [
    { type: 'session.updated', sessionId: SESSION_ID, patch: {} },
    {
      type: 'tool.call.started',
      sessionId: SESSION_ID,
      toolRunId: 'tool-contract-1',
      toolName: 'Read',
      args: { path: 'notes.txt' }
    },
    {
      type: 'tool.call.completed',
      sessionId: SESSION_ID,
      toolRunId: 'tool-contract-1',
      result: 'file body',
      isError: false
    },
    { type: 'message.completed', sessionId: SESSION_ID, message: { text: 'the answer' } }
  ],
  // 포트를 건너는 프레임 — 송신기가 내고 수신기가 받는다. 메시지 키 `a:m-1` 은 송신기에 준 `newId` 의 첫 값이다.
  frames: [
    {
      method: 'turn.begin',
      payload: {
        turnKey: TURN_KEY,
        backend: 'claude',
        fields: {
          pendingUserText: 'first words',
          initialTitle: 'Contract sample title',
          pendingProjectId: null,
          agentKind: 'code',
          cwd: '/work/contract-cwd',
          extraDirs: ['/work/contract-extra'],
          dbSessionId: SESSION_ID,
          providerKey: 'provider-contract',
          modelFamily: 'family-contract',
          isNewSession: true
        }
      }
    },
    {
      method: 'turn.event',
      payload: {
        turnKey: TURN_KEY,
        ev: { type: 'session.updated', sessionId: SESSION_ID, patch: {} }
      }
    },
    {
      method: 'turn.event',
      payload: {
        turnKey: TURN_KEY,
        ev: {
          type: 'tool.call.started',
          sessionId: SESSION_ID,
          toolRunId: 'tool-contract-1',
          toolName: 'Read',
          args: { path: 'notes.txt' },
          messageKey: 'a:m-1'
        }
      }
    },
    {
      method: 'turn.event',
      payload: {
        turnKey: TURN_KEY,
        ev: {
          type: 'tool.call.completed',
          sessionId: SESSION_ID,
          toolRunId: 'tool-contract-1',
          result: 'file body',
          isError: false,
          messageKey: 'a:m-1',
          messageKeySource: 'owner'
        }
      }
    },
    {
      method: 'turn.event',
      payload: {
        turnKey: TURN_KEY,
        ev: {
          type: 'message.completed',
          sessionId: SESSION_ID,
          message: { text: 'the answer' },
          messageKey: 'a:m-1'
        }
      }
    },
    { method: 'turn.end', payload: { turnKey: TURN_KEY } }
  ],
  // 수신기가 이 프레임으로 DB 에 남겨야 하는 것.
  stored: {
    session: {
      backend: 'claude',
      title: 'Contract sample title',
      provider_key: 'provider-contract',
      cwd: '/work/contract-cwd'
    },
    message: { message_key: 'a:m-1', role: 'assistant', complete: 1 },
    // 메시지 안의 파트 순서와 종류.
    parts: [
      { type: 'tool_call', tool_run_id: 'tool-contract-1' },
      { type: 'tool_result', tool_run_id: 'tool-contract-1' },
      { type: 'text', tool_run_id: null }
    ]
  }
}

// 시나리오 — 실제 송신기가 낸 프레임(에이전트 호스트 → 데이터 호스트)과 그 요청에 수신기가 한 응답.
// 에이전트 쪽 시험은 같은 입력으로 송신기를 돌려 프레임이 이 표와 같은지 보고(요청에는 `answer` 로 답한다),
// 데이터 쪽 시험은 이 프레임을 수신기에 넣어 응답이 `answer` 와 같고 저장된 것이 기대와 같은지 본다.
export interface PersistenceFrame {
  kind: 'notify' | 'request'
  method: string
  payload: unknown
  answer?: unknown
}

export const PERSISTENCE_SCENARIOS: Record<string, PersistenceFrame[]> = {
  identity: [
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_1',
        backend: 'claude',
        fields: {
          agentKind: 'code',
          dbSessionId: 'st01-session'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          text: 'initial prompt',
          createdAt: 1,
          messageKey: 'u:req-1'
        }
      },
      answer: {
        id: 1,
        created: true
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'message.reasoning',
          sessionId: 'st01-session',
          text: 'thinking A',
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'message.completed',
          sessionId: 'st01-session',
          message: {
            text: 'assistant A text'
          },
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'tool.call.started',
          sessionId: 'st01-session',
          toolRunId: 'tool-x',
          toolName: 'Bash',
          args: {
            command: 'echo x'
          },
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'tool.call.started',
          sessionId: 'st01-session',
          toolRunId: 'tool-y',
          toolName: 'Write',
          args: {
            file_path: 'out.txt'
          },
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.artifactEvent',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'tool.call.completed',
          sessionId: 'st01-session',
          toolRunId: 'tool-y',
          result:
            '{"type":"orcinus-orca.artifact.published","version":1,"publicationId":"st01-publication"}',
          isError: false,
          messageKey: 'a:1',
          messageKeySource: 'owner'
        }
      },
      answer: null
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'tool.call.started',
          sessionId: 'st01-session',
          toolRunId: 'tool-q',
          toolName: 'AskUserQuestion',
          args: {
            questions: []
          },
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.askAnswers',
      payload: {
        turnKey: 'turn_1',
        answers: [
          {
            toolUseId: 'tool-q',
            output: {
              answers: {
                q1: 'yes'
              }
            },
            messageKey: 'a:1'
          }
        ]
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          text: 'mid steer prompt',
          createdAt: 2,
          messageKey: 'u:steer-1'
        }
      },
      answer: {
        id: 3,
        created: true
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'message.completed',
          sessionId: 'st01-session',
          message: {
            text: 'assistant B text'
          },
          messageKey: 'a:2'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'tool.call.completed',
          sessionId: 'st01-session',
          toolRunId: 'tool-x',
          result: 'late X result',
          isError: false,
          messageKey: 'a:1',
          messageKeySource: 'owner'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'telemetry',
          sessionId: 'st01-session',
          usage: {
            inputTokens: 10,
            outputTokens: 5
          }
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'message.completed',
          sessionId: 'st01-session',
          message: {
            text: 'continuation C text'
          },
          messageKey: 'a:3'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'subagent.task',
          sessionId: 'st01-session',
          toolUseId: 'sub-1',
          phase: 'settled',
          background: true,
          status: 'completed',
          summary: 'done',
          messageKey: 'a:3'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          text: 'mid steer prompt',
          createdAt: 2,
          messageKey: 'u:steer-1'
        }
      },
      answer: {
        id: 3,
        created: false
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'error',
          sessionId: 'st01-session',
          error: {
            category: 'stream_error',
            message: 'turn error after recommit',
            retryable: false
          },
          messageKey: 'a:3'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'error',
          sessionId: 'st01-session',
          error: {
            category: 'stream_error',
            message: 'confirmed continuation failure',
            retryable: true
          },
          messageKey: 'a:3',
          failure: {
            failureId: 'st01-accepted-fault',
            ownerUserMessageKey: 'u:steer-1',
            occurredAt: 7,
            assistantMessageKey: 'a:3'
          }
        }
      },
      answer: {
        failureId: 'st01-accepted-fault',
        ownerUserMessageKey: 'u:steer-1',
        occurredAt: 7,
        assistantMessageKey: 'a:3'
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_1'
      }
    }
  ],
  boundary: [
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_1',
        backend: 'claude',
        fields: {
          agentKind: 'work',
          dbSessionId: 's1',
          providerKey: null
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'u:first',
          text: 'initial',
          createdAt: 1
        }
      },
      answer: {
        id: 1,
        created: true
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'response.boundary',
          sessionId: 's1',
          boundary: {
            phase: 'begin',
            id: 'uuid-5'
          },
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'message.completed',
          sessionId: 's1',
          message: {
            text: 'searchable answer'
          },
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'response.boundary',
          sessionId: 's1',
          boundary: {
            phase: 'end',
            id: 'uuid-5',
            outcome: 'unknown'
          },
          messageKey: 'a:1',
          messageKeySource: 'owner'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'u:second',
          text: 'steer',
          createdAt: 2
        }
      },
      answer: {
        id: 3,
        created: true
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'response.boundary',
          sessionId: 's1',
          boundary: {
            phase: 'begin',
            id: 'uuid-6'
          },
          messageKey: 'a:2'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'message.completed',
          sessionId: 's1',
          message: {
            text: 'searchable answer'
          },
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'telemetry',
          sessionId: 's1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'response.boundary',
          sessionId: 's1',
          boundary: {
            phase: 'end',
            id: 'uuid-6',
            outcome: 'ended'
          },
          messageKey: 'a:2',
          messageKeySource: 'owner'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_1'
      }
    }
  ],
  background: [
    {
      kind: 'request',
      method: 'provider.event',
      payload: {
        type: 'provider.message',
        sessionId: 's',
        source: {
          generation: 'uuid-1',
          sequence: 0,
          receivedAt: 1767323045000,
          replay: false,
          uuid: 'init'
        },
        raw: {
          type: 'system',
          subtype: 'init',
          session_id: 's',
          uuid: 'init',
          private_field: 'RAW_ONLY'
        }
      },
      answer: true
    },
    {
      kind: 'request',
      method: 'provider.event',
      payload: {
        type: 'background.connection',
        sessionId: 's',
        source: {
          generation: 'uuid-1',
          sequence: 0,
          receivedAt: 1767323045000,
          replay: false,
          uuid: 'init'
        },
        state: 'connected',
        sdkVersion: '0.3.267'
      },
      answer: true
    },
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_1',
        backend: 'claude',
        fields: {
          agentKind: 'code',
          dbSessionId: 's',
          providerKey: 'p',
          isNewSession: false
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'session.updated',
          sessionId: 's',
          patch: {}
        }
      }
    },
    {
      kind: 'request',
      method: 'provider.event',
      payload: {
        type: 'provider.message',
        sessionId: 's',
        source: {
          generation: 'uuid-1',
          sequence: 1,
          receivedAt: 1767323045000,
          replay: false,
          uuid: 'snap'
        },
        raw: {
          type: 'system',
          subtype: 'background_tasks_changed',
          session_id: 's',
          uuid: 'snap',
          tasks: [
            {
              task_id: 't',
              task_type: 'local_bash',
              description: 'test'
            }
          ]
        }
      },
      answer: true
    },
    {
      kind: 'request',
      method: 'provider.event',
      payload: {
        type: 'background.snapshot',
        sessionId: 's',
        source: {
          generation: 'uuid-1',
          sequence: 1,
          receivedAt: 1767323045000,
          replay: false,
          uuid: 'snap'
        },
        tasks: [
          {
            taskId: 't',
            taskType: 'local_bash',
            description: 'test'
          }
        ]
      },
      answer: true
    },
    {
      kind: 'request',
      method: 'provider.event',
      payload: {
        type: 'provider.message',
        sessionId: 's',
        source: {
          generation: 'uuid-1',
          sequence: 2,
          receivedAt: 1767323045000,
          replay: false,
          uuid: 'done'
        },
        raw: {
          type: 'system',
          subtype: 'task_notification',
          session_id: 's',
          uuid: 'done',
          task_id: 't',
          status: 'completed',
          output_file: '/work/background/out.txt'
        }
      },
      answer: true
    },
    {
      kind: 'request',
      method: 'provider.event',
      payload: {
        type: 'background.task',
        sessionId: 's',
        source: {
          generation: 'uuid-1',
          sequence: 2,
          receivedAt: 1767323045000,
          replay: false,
          uuid: 'done'
        },
        taskId: 't',
        phase: 'notification',
        patch: {
          status: 'completed',
          outputFile: '/work/background/out.txt',
          outputRefs: [
            {
              id: '["uuid-1","t","output_file","/work/background/out.txt"]',
              field: 'output_file',
              value: '/work/background/out.txt',
              kind: 'file'
            }
          ]
        }
      },
      answer: true
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_1'
      }
    }
  ],
  artifact: [
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_1',
        backend: 'opencode',
        fields: {
          pendingUserText: 'first words',
          agentKind: 'code',
          dbSessionId: 'session-1',
          providerKey: 'provider-x',
          isNewSession: true
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'session.updated',
          sessionId: 'session-1',
          patch: {}
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'tool.call.started',
          sessionId: 'session-1',
          toolRunId: 'publisher',
          toolName: 'mcp__orcinus_orca_artifacts__publish_artifact',
          args: {
            for: 'publisher'
          },
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          text: 'steer',
          createdAt: 1767323045000
        }
      },
      answer: {
        id: 2,
        created: true
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'message.completed',
          sessionId: 'session-1',
          message: {
            text: 'next'
          },
          messageKey: 'a:2'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.artifactEvent',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'tool.call.completed',
          sessionId: 'session-1',
          toolRunId: 'publisher',
          result: '{"type":"orcinus-orca.artifact.published","version":1,"publicationId":"pub-1"}',
          isError: false,
          messageKey: 'a:1',
          messageKeySource: 'owner'
        }
      },
      answer: {
        publicationId: 'pub-1',
        artifactFileId: 'file-1',
        title: 'report',
        filename: 'report.md',
        kind: 'markdown',
        category: 'artifact',
        sizeBytes: 8,
        publishedAt: 1
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'message.completed',
          sessionId: 'session-1',
          message: {
            text: 'after receipt'
          },
          messageKey: 'a:2'
        }
      }
    }
  ],
  'failure-work': [
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_1',
        backend: 'claude',
        fields: {
          agentKind: 'work',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'u:p1',
          text: 'Question',
          createdAt: 100,
          nativeMessageId: 'pre-1'
        }
      },
      answer: {
        id: 1,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'u:a1,b1',
          text: 'Question\n\nQuestion',
          createdAt: 100,
          nativeMessageId: 'submit-1'
        }
      },
      answer: {
        id: 2,
        created: true
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'response.boundary',
          sessionId: 's1',
          boundary: {
            phase: 'begin',
            id: 'uuid-3'
          },
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'message.completed',
          sessionId: 's1',
          message: {
            text: 'partial answer'
          },
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'telemetry',
          sessionId: 's1',
          userMessageUuids: ['pre-1', 'submit-1']
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message: 'Failure',
            retryable: true,
            provider: 'claude'
          },
          sessionId: 's1',
          messageKey: 'a:1',
          failure: {
            ownerUserMessageKey: 'u:a1,b1',
            occurredAt: 1234,
            failureId: 'failure-1',
            responseBoundaryId: 'uuid-3',
            assistantMessageKey: 'a:1'
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'u:a1,b1',
        occurredAt: 1234,
        failureId: 'failure-1',
        responseBoundaryId: 'uuid-3',
        assistantMessageKey: 'a:1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'response.boundary',
          sessionId: 's1',
          boundary: {
            phase: 'end',
            id: 'uuid-3',
            outcome: 'failed'
          },
          messageKey: 'a:1',
          messageKeySource: 'owner'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_2',
        backend: 'claude',
        fields: {
          agentKind: 'work',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_2',
        batch: {
          messageKey: 'u:p2',
          text: 'Question',
          createdAt: 100,
          nativeMessageId: 'pre-2'
        }
      },
      answer: {
        id: 4,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_2',
        batch: {
          messageKey: 'u:a2,b2',
          text: 'Question\n\nQuestion',
          createdAt: 100,
          nativeMessageId: 'submit-2'
        }
      },
      answer: {
        id: 5,
        created: true
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_2',
        ev: {
          type: 'response.boundary',
          sessionId: 's1',
          boundary: {
            phase: 'begin',
            id: 'uuid-6'
          },
          messageKey: 'a:2'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_2',
        ev: {
          type: 'message.completed',
          sessionId: 's1',
          message: {
            text: 'partial answer'
          },
          messageKey: 'a:2'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_2',
        ev: {
          type: 'telemetry',
          sessionId: 's1',
          userMessageUuids: ['pre-2', 'submit-2']
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_2',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message: 'Failure',
            retryable: true,
            provider: 'claude'
          },
          sessionId: 's1',
          messageKey: 'a:2',
          failure: {
            ownerUserMessageKey: 'u:a2,b2',
            occurredAt: 1234,
            failureId: 'failure-2',
            responseBoundaryId: 'uuid-6',
            assistantMessageKey: 'a:2'
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'u:a2,b2',
        occurredAt: 1234,
        failureId: 'failure-2',
        responseBoundaryId: 'uuid-6',
        assistantMessageKey: 'a:2'
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_2',
        ev: {
          type: 'response.boundary',
          sessionId: 's1',
          boundary: {
            phase: 'end',
            id: 'uuid-6',
            outcome: 'failed'
          },
          messageKey: 'a:2',
          messageKeySource: 'owner'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_2'
      }
    }
  ],
  'failure-claude': [
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_1',
        backend: 'claude',
        fields: {
          agentKind: 'code',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'telemetry',
          sessionId: 's1',
          userMessageUuids: ['pre-1', 'submit-1']
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'u:p1',
          text: 'Question',
          createdAt: 100,
          nativeMessageId: 'pre-1'
        }
      },
      answer: {
        id: 1,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'u:a1,b1',
          text: 'Question\n\nQuestion',
          createdAt: 100,
          nativeMessageId: 'submit-1'
        }
      },
      answer: {
        id: 2,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message: 'Failure',
            retryable: true,
            provider: 'claude'
          },
          sessionId: 's1',
          messageKey: 'a:1',
          failure: {
            ownerUserMessageKey: 'u:a1,b1',
            occurredAt: 1234,
            failureId: 'failure-1',
            assistantMessageKey: 'a:1'
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'u:a1,b1',
        occurredAt: 1234,
        failureId: 'failure-1',
        assistantMessageKey: 'a:1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_2',
        backend: 'claude',
        fields: {
          agentKind: 'code',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_2',
        ev: {
          type: 'telemetry',
          sessionId: 's1',
          userMessageUuids: ['pre-2', 'submit-2']
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_2',
        batch: {
          messageKey: 'u:p2',
          text: 'Question',
          createdAt: 100,
          nativeMessageId: 'pre-2'
        }
      },
      answer: {
        id: 4,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_2',
        batch: {
          messageKey: 'u:a2,b2',
          text: 'Question\n\nQuestion',
          createdAt: 100,
          nativeMessageId: 'submit-2'
        }
      },
      answer: {
        id: 5,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_2',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message: 'Failure',
            retryable: true,
            provider: 'claude'
          },
          sessionId: 's1',
          messageKey: 'a:2',
          failure: {
            ownerUserMessageKey: 'u:a2,b2',
            occurredAt: 1234,
            failureId: 'failure-2',
            assistantMessageKey: 'a:2'
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'u:a2,b2',
        occurredAt: 1234,
        failureId: 'failure-2',
        assistantMessageKey: 'a:2'
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_2'
      }
    }
  ],
  'failure-opencode': [
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_1',
        backend: 'opencode',
        fields: {
          agentKind: 'code',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'u:p1',
          text: 'Question',
          createdAt: 100,
          nativeMessageId: 'provider-input-1'
        }
      },
      answer: {
        id: 1,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'u:a1,b1',
          text: 'Question\n\nQuestion',
          createdAt: 100,
          nativeMessageId: 'provider-input-1'
        }
      },
      answer: {
        id: 2,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message:
              'OpenCode 모델의 컨텍스트 한도를 초과했습니다. 새 대화에서 다시 시도해 주세요.',
            retryable: false,
            provider: 'opencode'
          },
          sessionId: 's1',
          nativeMessageId: 'provider-assistant-1',
          messageKey: 'a:1',
          failure: {
            ownerUserMessageKey: 'u:a1,b1',
            occurredAt: 1234,
            failureId: 'failure-1',
            assistantMessageKey: 'a:1'
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'u:a1,b1',
        occurredAt: 1234,
        failureId: 'failure-1',
        assistantMessageKey: 'a:1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_2',
        backend: 'opencode',
        fields: {
          agentKind: 'code',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_2',
        batch: {
          messageKey: 'u:p2',
          text: 'Question',
          createdAt: 100,
          nativeMessageId: 'provider-input-2'
        }
      },
      answer: {
        id: 4,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_2',
        batch: {
          messageKey: 'u:a2,b2',
          text: 'Question\n\nQuestion',
          createdAt: 100,
          nativeMessageId: 'provider-input-2'
        }
      },
      answer: {
        id: 5,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_2',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message:
              'OpenCode 모델의 컨텍스트 한도를 초과했습니다. 새 대화에서 다시 시도해 주세요.',
            retryable: false,
            provider: 'opencode'
          },
          sessionId: 's1',
          nativeMessageId: 'provider-assistant-2',
          messageKey: 'a:2',
          failure: {
            ownerUserMessageKey: 'u:a2,b2',
            occurredAt: 1234,
            failureId: 'failure-2',
            assistantMessageKey: 'a:2'
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'u:a2,b2',
        occurredAt: 1234,
        failureId: 'failure-2',
        assistantMessageKey: 'a:2'
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_2'
      }
    }
  ],
  'failure-throw': [
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_1',
        backend: 'claude',
        fields: {
          agentKind: 'code',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'u:p1',
          text: 'Question',
          createdAt: 100,
          nativeMessageId: 'provider-input-1'
        }
      },
      answer: {
        id: 1,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'u:a1,b1',
          text: 'Question\n\nQuestion',
          createdAt: 100,
          nativeMessageId: 'provider-input-1'
        }
      },
      answer: {
        id: 2,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message: 'Failure',
            retryable: false
          },
          sessionId: 's1',
          messageKey: 'a:1',
          failure: {
            ownerUserMessageKey: 'u:a1,b1',
            occurredAt: 1234,
            failureId: 'failure-1',
            assistantMessageKey: 'a:1'
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'u:a1,b1',
        occurredAt: 1234,
        failureId: 'failure-1',
        assistantMessageKey: 'a:1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_2',
        backend: 'claude',
        fields: {
          agentKind: 'code',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_2',
        batch: {
          messageKey: 'u:p2',
          text: 'Question',
          createdAt: 100,
          nativeMessageId: 'provider-input-2'
        }
      },
      answer: {
        id: 4,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_2',
        batch: {
          messageKey: 'u:a2,b2',
          text: 'Question\n\nQuestion',
          createdAt: 100,
          nativeMessageId: 'provider-input-2'
        }
      },
      answer: {
        id: 5,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_2',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message: 'Failure',
            retryable: false
          },
          sessionId: 's1',
          messageKey: 'a:2',
          failure: {
            ownerUserMessageKey: 'u:a2,b2',
            occurredAt: 1234,
            failureId: 'failure-2',
            assistantMessageKey: 'a:2'
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'u:a2,b2',
        occurredAt: 1234,
        failureId: 'failure-2',
        assistantMessageKey: 'a:2'
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_2'
      }
    }
  ],
  'failure-listen': [
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_1',
        backend: 'claude',
        fields: {
          agentKind: 'code',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'i:n:provider-input-1',
          text: 'Question',
          createdAt: 1767323045000,
          origin: {
            kind: 'automatic'
          },
          nativeMessageId: 'provider-input-1'
        }
      },
      answer: {
        id: 1,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message: 'Failure',
            retryable: false
          },
          sessionId: 's1',
          messageKey: 'a:1',
          failure: {
            ownerUserMessageKey: 'i:n:provider-input-1',
            occurredAt: 1234,
            failureId: 'failure-1',
            assistantMessageKey: 'a:1'
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'i:n:provider-input-1',
        occurredAt: 1234,
        failureId: 'failure-1',
        assistantMessageKey: 'a:1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_2',
        backend: 'claude',
        fields: {
          agentKind: 'code',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_2',
        batch: {
          messageKey: 'i:n:provider-input-2',
          text: 'Question',
          createdAt: 1767323045000,
          origin: {
            kind: 'automatic'
          },
          nativeMessageId: 'provider-input-2'
        }
      },
      answer: {
        id: 3,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_2',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message: 'Failure',
            retryable: false
          },
          sessionId: 's1',
          messageKey: 'a:2',
          failure: {
            ownerUserMessageKey: 'i:n:provider-input-2',
            occurredAt: 1234,
            failureId: 'failure-2',
            assistantMessageKey: 'a:2'
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'i:n:provider-input-2',
        occurredAt: 1234,
        failureId: 'failure-2',
        assistantMessageKey: 'a:2'
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_2'
      }
    }
  ],
  'failure-unaccepted': [
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_1',
        backend: 'claude',
        fields: {
          agentKind: 'code',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message: 'Failure',
            retryable: false
          },
          sessionId: 's1',
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_2',
        backend: 'claude',
        fields: {
          agentKind: 'code',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_2',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message: 'Failure',
            retryable: false
          },
          sessionId: 's1',
          messageKey: 'a:2'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_2'
      }
    }
  ],
  'failure-stale': [
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_1',
        backend: 'claude',
        fields: {
          agentKind: 'code',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'u:p1',
          text: 'Question',
          createdAt: 100,
          nativeMessageId: 'provider-input-1'
        }
      },
      answer: {
        id: 1,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_1',
        batch: {
          messageKey: 'u:a1,b1',
          text: 'Question\n\nQuestion',
          createdAt: 100,
          nativeMessageId: 'provider-input-1'
        }
      },
      answer: {
        id: 2,
        created: true
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message: 'Failure',
            retryable: false
          },
          sessionId: 's1',
          messageKey: 'a:1'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_2',
        backend: 'claude',
        fields: {
          agentKind: 'code',
          dbSessionId: 's1'
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_2',
        batch: {
          messageKey: 'u:p2',
          text: 'Question',
          createdAt: 100,
          nativeMessageId: 'provider-input-2'
        }
      },
      answer: {
        id: 3,
        created: true
      }
    },
    {
      kind: 'request',
      method: 'turn.commitUser',
      payload: {
        turnKey: 'turn_2',
        batch: {
          messageKey: 'u:a2,b2',
          text: 'Question\n\nQuestion',
          createdAt: 100,
          nativeMessageId: 'provider-input-2'
        }
      },
      answer: {
        id: 4,
        created: true
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_2',
        ev: {
          type: 'error',
          error: {
            category: 'stream_error',
            message: 'Failure',
            retryable: false
          },
          sessionId: 's1',
          messageKey: 'a:2'
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.end',
      payload: {
        turnKey: 'turn_2'
      }
    }
  ]
}
