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
  // 처리기가 낸 세션 이벤트(송신기가 메시지 키를 붙이기 전). 아래 프레임이 이 입력의 정본 모양이다.
  input: [
    { type: 'session.info', sessionId: SESSION_ID, oo: { patch: {} } },
    {
      type: 'session.tool',
      sessionId: SESSION_ID,
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 'tool-contract-1',
        title: 'Read',
        name: 'Read',
        kind: 'read',
        status: 'in_progress',
        rawInput: { path: 'notes.txt' }
      }
    },
    {
      type: 'session.tool',
      sessionId: SESSION_ID,
      acp: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 'tool-contract-1',
        status: 'completed',
        rawOutput: 'file body'
      }
    },
    {
      type: 'session.message',
      sessionId: SESSION_ID,
      acp: {
        sessionUpdate: 'agent_message',
        content: [{ type: 'text', text: 'the answer' }]
      }
    }
  ],
  // 포트를 건너는 프레임 — 송신기가 내고 수신기가 받는다. 메시지 키 `a:m-1` 은 송신기에 준 `newId` 의 첫 값이다.
  frames: [
    {
      method: 'turn.begin',
      payload: {
        turnKey: 'turn_1',
        backend: 'claude',
        fields: {
          pendingUserText: 'first words',
          initialTitle: 'Contract sample title',
          pendingProjectId: null,
          agentKind: 'code',
          cwd: '/work/contract-cwd',
          extraDirs: ['/work/contract-extra'],
          dbSessionId: 'session-contract-1',
          providerKey: 'provider-contract',
          modelFamily: 'family-contract',
          isNewSession: true
        }
      }
    },
    {
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.info',
          sessionId: 'session-contract-1',
          oo: {
            patch: {}
          }
        }
      }
    },
    {
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.tool',
          sessionId: 'session-contract-1',
          acp: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'tool-contract-1',
            title: 'Read',
            name: 'Read',
            kind: 'read',
            status: 'in_progress',
            rawInput: {
              path: 'notes.txt'
            }
          },
          oo: {
            messageKey: 'a:m-1'
          }
        }
      }
    },
    {
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.tool',
          sessionId: 'session-contract-1',
          acp: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'tool-contract-1',
            status: 'completed',
            rawOutput: 'file body'
          },
          // K2 — 끝 상태는 시작한 묶음 키를 소유 키로 받는다(D-012).
          oo: {
            messageKey: 'a:m-1',
            messageKeySource: 'owner'
          }
        }
      }
    },
    {
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.message',
          sessionId: 'session-contract-1',
          acp: {
            sessionUpdate: 'agent_message',
            content: [
              {
                type: 'text',
                text: 'the answer'
              }
            ]
          },
          oo: {
            messageKey: 'a:m-1'
          }
        }
      }
    },
    {
      method: 'turn.end',
      payload: {
        turnKey: 'turn_1'
      }
    }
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
        event: {
          type: 'session.message',
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'agent_thought',
            content: [
              {
                type: 'text',
                text: 'thinking A'
              }
            ]
          },
          oo: {
            messageKey: 'a:1'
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
          type: 'session.message',
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'agent_message',
            content: [
              {
                type: 'text',
                text: 'assistant A text'
              }
            ]
          },
          oo: {
            messageKey: 'a:1'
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
          type: 'session.tool',
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'tool-x',
            title: 'Bash',
            name: 'Bash',
            kind: 'execute',
            status: 'in_progress',
            rawInput: {
              command: 'echo x'
            }
          },
          oo: {
            messageKey: 'a:1'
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
          type: 'session.tool',
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'tool-y',
            title: 'Write',
            name: 'Write',
            kind: 'edit',
            status: 'in_progress',
            rawInput: {
              file_path: 'out.txt'
            }
          },
          oo: {
            messageKey: 'a:1'
          }
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.artifactEvent',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.tool',
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'tool-y',
            status: 'completed',
            rawOutput:
              '{"type":"orcinus-orca.artifact.published","version":1,"publicationId":"st01-publication"}'
          },
          oo: {
            messageKey: 'a:1'
          }
        }
      },
      answer: null
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.tool',
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'tool-q',
            title: 'AskUserQuestion',
            name: 'AskUserQuestion',
            kind: 'other',
            status: 'in_progress',
            rawInput: {
              questions: []
            }
          },
          oo: {
            messageKey: 'a:1'
          }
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
        event: {
          type: 'session.message',
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'agent_message',
            content: [
              {
                type: 'text',
                text: 'assistant B text'
              }
            ]
          },
          oo: {
            messageKey: 'a:2'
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
          type: 'session.tool',
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'tool-x',
            status: 'completed',
            rawOutput: 'late X result'
          },
          oo: {
            messageKey: 'a:1'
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
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'usage_update',
            _meta: {
              'com.orcinus-orca/usage': {
                inputTokens: 10,
                outputTokens: 5
              }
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
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'end_turn'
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
          type: 'session.message',
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'agent_message',
            content: [
              {
                type: 'text',
                text: 'continuation C text'
              }
            ]
          },
          oo: {
            messageKey: 'a:3'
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
          type: 'session.task',
          sessionId: 'st01-session',
          oo: {
            messageKey: 'a:3',
            notice: {
              toolCallId: 'sub-1',
              status: 'completed',
              summary: 'done'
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
          type: 'session.task',
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'subagent_update',
            sessionId: 'subagent:sub-1'
          },
          oo: {
            messageKey: 'a:3'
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
          type: 'session.tool',
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'tool_call_content_chunk',
            toolCallId: 'sub-1',
            content: {
              type: 'session',
              sessionId: 'subagent:sub-1'
            }
          },
          oo: {
            messageKey: 'a:3'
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
          sessionId: 'subagent:sub-1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'end_turn'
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
          type: 'session.task',
          sessionId: 'st01-session',
          acp: {
            sessionUpdate: 'subagent_update',
            sessionId: 'subagent:sub-1',
            state: {
              state: 'idle',
              stopReason: 'end_turn'
            },
            _meta: {
              'com.orcinus-orca/task': {
                phase: 'settled',
                status: 'completed',
                summary: 'done',
                background: true
              }
            }
          },
          oo: {
            messageKey: 'a:3'
          }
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
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.state',
          sessionId: 'st01-session',
          oo: {
            messageKey: 'a:3',
            error: {
              category: 'stream_error',
              message: 'confirmed continuation failure',
              retryable: true
            },
            failure: {
              failureId: 'st01-accepted-fault',
              ownerUserMessageKey: 'u:steer-1',
              occurredAt: 7,
              assistantMessageKey: 'a:3'
            }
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
  // Work 응답 구간(0360 D-006): 구간은 처리기 수명 기계의 running · idle 상태 갱신이 `_meta` 구간 id 로 연다·닫는다.
  // 조정자의 `response.boundary` 와 `oo.responseBoundary` 는 더 싣지 않는다. 같은 구간 id 가 running 과 idle 을 잇는다.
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'running',
            _meta: {
              'com.orcinus-orca/segment': 'seg-1'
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
          type: 'session.message',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'agent_message',
            content: [
              {
                type: 'text',
                text: 'searchable answer'
              }
            ]
          },
          oo: {
            messageKey: 'a:1'
          }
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
        event: {
          type: 'session.message',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'agent_message',
            content: [
              {
                type: 'text',
                text: 'searchable answer'
              }
            ]
          },
          oo: {
            messageKey: 'a:2'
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
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'end_turn',
            _meta: {
              'com.orcinus-orca/segment': 'seg-1'
            }
          }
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
        event: {
          type: 'session.info',
          sessionId: 'session-1',
          oo: {
            patch: {}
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
          type: 'session.tool',
          sessionId: 'session-1',
          acp: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'publisher',
            title: 'mcp__orcinus_orca_artifacts__publish_artifact',
            name: 'mcp__orcinus_orca_artifacts__publish_artifact',
            kind: 'other',
            status: 'in_progress',
            rawInput: {
              for: 'publisher'
            }
          },
          oo: {
            messageKey: 'a:1'
          }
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
        event: {
          type: 'session.message',
          sessionId: 'session-1',
          acp: {
            sessionUpdate: 'agent_message',
            content: [
              {
                type: 'text',
                text: 'next'
              }
            ]
          },
          oo: {
            messageKey: 'a:2'
          }
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.artifactEvent',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.tool',
          sessionId: 'session-1',
          acp: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'publisher',
            status: 'completed',
            rawOutput:
              '{"type":"orcinus-orca.artifact.published","version":1,"publicationId":"pub-1"}'
          },
          oo: {
            messageKey: 'a:1'
          }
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
        event: {
          type: 'session.message',
          sessionId: 'session-1',
          acp: {
            sessionUpdate: 'agent_message',
            content: [
              {
                type: 'text',
                text: 'after receipt'
              }
            ]
          },
          oo: {
            messageKey: 'a:2'
          }
        }
      }
    }
  ],
  background: [
    {
      kind: 'request',
      method: 'provider.record',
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
        type: 'session.state',
        sessionId: 's',
        oo: {
          backgroundFact: {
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
          }
        }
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
        event: {
          type: 'session.info',
          sessionId: 's',
          oo: {
            patch: {}
          }
        }
      }
    },
    {
      kind: 'request',
      method: 'provider.record',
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
        type: 'session.state',
        sessionId: 's',
        oo: {
          backgroundFact: {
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
          }
        }
      },
      answer: true
    },
    {
      kind: 'request',
      method: 'provider.record',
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
        type: 'session.task',
        sessionId: 's',
        oo: {
          backgroundFact: {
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
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'running',
            _meta: {
              'com.orcinus-orca/segment': 'segment-1'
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
          type: 'session.message',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'agent_message',
            content: [
              {
                type: 'text',
                text: 'partial answer'
              }
            ]
          },
          oo: {
            messageKey: 'a:1'
          }
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.state',
          sessionId: 's1',
          oo: {
            messageKey: 'a:1',
            error: {
              category: 'stream_error',
              message: 'Failure',
              retryable: true,
              provider: 'claude'
            },
            failure: {
              ownerUserMessageKey: 'u:a1,b1',
              occurredAt: 1234,
              failureId: 'failure-1',
              responseBoundaryId: 'segment-1',
              assistantMessageKey: 'a:1'
            }
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'u:a1,b1',
        occurredAt: 1234,
        failureId: 'failure-1',
        responseBoundaryId: 'segment-1',
        assistantMessageKey: 'a:1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'error',
            _meta: {
              'com.orcinus-orca/segment': 'segment-1'
            }
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'running',
            _meta: {
              'com.orcinus-orca/segment': 'segment-2'
            }
          }
        }
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_2',
        event: {
          type: 'session.message',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'agent_message',
            content: [
              {
                type: 'text',
                text: 'partial answer'
              }
            ]
          },
          oo: {
            messageKey: 'a:2'
          }
        }
      }
    },
    {
      kind: 'request',
      method: 'turn.failureEvent',
      payload: {
        turnKey: 'turn_2',
        event: {
          type: 'session.state',
          sessionId: 's1',
          oo: {
            messageKey: 'a:2',
            error: {
              category: 'stream_error',
              message: 'Failure',
              retryable: true,
              provider: 'claude'
            },
            failure: {
              ownerUserMessageKey: 'u:a2,b2',
              occurredAt: 1234,
              failureId: 'failure-2',
              responseBoundaryId: 'segment-2',
              assistantMessageKey: 'a:2'
            }
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'u:a2,b2',
        occurredAt: 1234,
        failureId: 'failure-2',
        responseBoundaryId: 'segment-2',
        assistantMessageKey: 'a:2'
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_2',
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'error',
            _meta: {
              'com.orcinus-orca/segment': 'segment-2'
            }
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'end_turn'
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          oo: {
            messageKey: 'a:1',
            error: {
              category: 'stream_error',
              message: 'Failure',
              retryable: true,
              provider: 'claude'
            },
            failure: {
              ownerUserMessageKey: 'u:a1,b1',
              occurredAt: 1234,
              failureId: 'failure-1',
              assistantMessageKey: 'a:1'
            }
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
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'error'
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'end_turn'
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          oo: {
            messageKey: 'a:2',
            error: {
              category: 'stream_error',
              message: 'Failure',
              retryable: true,
              provider: 'claude'
            },
            failure: {
              ownerUserMessageKey: 'u:a2,b2',
              occurredAt: 1234,
              failureId: 'failure-2',
              assistantMessageKey: 'a:2'
            }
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
      method: 'turn.event',
      payload: {
        turnKey: 'turn_2',
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'error'
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          oo: {
            messageKey: 'a:1',
            error: {
              category: 'stream_error',
              message:
                'OpenCode 모델의 컨텍스트 한도를 초과했습니다. 새 대화에서 다시 시도해 주세요.',
              retryable: false,
              provider: 'opencode'
            },
            failure: {
              ownerUserMessageKey: 'u:a1,b1',
              occurredAt: 1234,
              failureId: 'failure-1',
              assistantMessageKey: 'a:1'
            },
            nativeMessageId: 'provider-assistant-1'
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
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'error'
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          oo: {
            messageKey: 'a:2',
            error: {
              category: 'stream_error',
              message:
                'OpenCode 모델의 컨텍스트 한도를 초과했습니다. 새 대화에서 다시 시도해 주세요.',
              retryable: false,
              provider: 'opencode'
            },
            failure: {
              ownerUserMessageKey: 'u:a2,b2',
              occurredAt: 1234,
              failureId: 'failure-2',
              assistantMessageKey: 'a:2'
            },
            nativeMessageId: 'provider-assistant-2'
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
      method: 'turn.event',
      payload: {
        turnKey: 'turn_2',
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'error'
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          oo: {
            messageKey: 'a:1',
            error: {
              category: 'stream_error',
              message: 'Failure',
              retryable: false
            },
            failure: {
              ownerUserMessageKey: 'u:a1,b1',
              occurredAt: 1234,
              failureId: 'failure-1',
              assistantMessageKey: 'a:1'
            }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          oo: {
            messageKey: 'a:2',
            error: {
              category: 'stream_error',
              message: 'Failure',
              retryable: false
            },
            failure: {
              ownerUserMessageKey: 'u:a2,b2',
              occurredAt: 1234,
              failureId: 'failure-2',
              assistantMessageKey: 'a:2'
            }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'error'
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'error'
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'error'
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'error'
          }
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
          messageKey: 'i:provider-input-1',
          text: 'Question',
          createdAt: 1767323045000,
          origin: {
            kind: 'automatic'
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          oo: {
            messageKey: 'a:1',
            error: {
              category: 'stream_error',
              message: 'Failure',
              retryable: false
            },
            failure: {
              ownerUserMessageKey: 'i:provider-input-1',
              occurredAt: 1234,
              failureId: 'failure-1',
              assistantMessageKey: 'a:1'
            }
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'i:provider-input-1',
        occurredAt: 1234,
        failureId: 'failure-1',
        assistantMessageKey: 'a:1'
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_1',
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'error'
          }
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
          messageKey: 'i:provider-input-2',
          text: 'Question',
          createdAt: 1767323045000,
          origin: {
            kind: 'automatic'
          }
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
        event: {
          type: 'session.state',
          sessionId: 's1',
          oo: {
            messageKey: 'a:2',
            error: {
              category: 'stream_error',
              message: 'Failure',
              retryable: false
            },
            failure: {
              ownerUserMessageKey: 'i:provider-input-2',
              occurredAt: 1234,
              failureId: 'failure-2',
              assistantMessageKey: 'a:2'
            }
          }
        }
      },
      answer: {
        ownerUserMessageKey: 'i:provider-input-2',
        occurredAt: 1234,
        failureId: 'failure-2',
        assistantMessageKey: 'a:2'
      }
    },
    {
      kind: 'notify',
      method: 'turn.event',
      payload: {
        turnKey: 'turn_2',
        event: {
          type: 'session.state',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'state_update',
            state: 'idle',
            stopReason: 'error'
          }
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
