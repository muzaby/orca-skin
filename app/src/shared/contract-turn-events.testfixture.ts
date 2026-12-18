// 턴 이벤트 계약 표본(0341) — 에이전트 호스트가 한 턴에서 화면에 내보내는 이벤트 열(`events`)과 그 턴을 만든 Claude SDK 원문(`sdk`).
// 아무것도 import 하지 않는다. 시나리오마다 `sdk` 는 도구 호출 하나가 결과 없이 끝나거나(no_result)·철회되거나(retracted)·거부되거나(user-rejected)·
// 취소되거나(cancelled)·철회된 뒤 늦은 결과가 오는(late-result) 턴이다. 생산(에이전트)은 `sdk` 를 매퍼·코디네이터·저장 송신기에 넣어 화면에 간 이벤트와
// 저장 쪽에 간 이벤트가 모두 `events` 와 같은지, 소비(창)는 `events` 를 reducer 에 넣어 도구 결과가 맞게 분류·표시되는지 본다.
// 저장 쪽(데이터)도 같은 `events` 를 입력으로 받는다 — 그 결과는 `contract-history-parts` 의 `SETTLEMENT_LOADED`.

export const SETTLEMENT_SCENARIOS = [
  'no_result',
  'retracted',
  'user-rejected',
  'cancelled',
  'late-result'
] as const

export const SETTLEMENT_FLOWS: Record<
  (typeof SETTLEMENT_SCENARIOS)[number],
  { sdk: unknown[]; events: unknown[]; sessionEvents: unknown[] }
> = {
  no_result: {
    sdk: [
      {
        type: 'assistant',
        uuid: 'a1',
        message: {
          content: [
            {
              type: 'tool_use',
              id: 't',
              name: 'Read',
              input: {}
            }
          ]
        }
      },
      {
        type: 'result',
        subtype: 'success',
        usage: {}
      }
    ],
    events: [
      {
        type: 'tool.call.started',
        sessionId: 's1',
        toolRunId: 't',
        toolName: 'Read',
        args: {},
        nativeMessageId: 'a1',
        messageKey: 'a:1'
      },
      {
        type: 'tool.call.completed',
        sessionId: 's1',
        toolRunId: 't',
        result: {
          reason: 'not_executed',
          message: '실행되지 않았습니다'
        },
        isError: true,
        nonExecution: {
          source: 'host',
          kind: 'no_result'
        },
        messageKey: 'a:1',
        messageKeySource: 'owner'
      },
      {
        type: 'telemetry',
        sessionId: 's1'
      }
    ],
    sessionEvents: [
      {
        type: 'session.tool',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 't',
          title: 'Read',
          name: 'Read',
          kind: 'read',
          status: 'in_progress',
          rawInput: {},
          _meta: {
            'com.orcinus-orca/nativeMessageId': 'a1'
          }
        },
        oo: {
          messageKey: 'a:1'
        }
      },
      {
        type: 'session.tool',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 't',
          status: 'cancelled',
          rawOutput: {
            reason: 'not_executed',
            message: '실행되지 않았습니다'
          },
          _meta: {
            'com.orcinus-orca/nonExecution': {
              source: 'host',
              kind: 'no_result'
            }
          }
        },
        oo: {
          messageKey: 'a:1',
          isError: true
        }
      },
      {
        type: 'session.state',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'state_update',
          state: 'idle',
          stopReason: 'end_turn'
        }
      }
    ]
  },
  retracted: {
    sdk: [
      {
        type: 'assistant',
        uuid: 'a1',
        message: {
          content: [
            {
              type: 'tool_use',
              id: 't',
              name: 'Read',
              input: {}
            }
          ]
        }
      },
      {
        type: 'system',
        subtype: 'model_refusal_fallback',
        retracted_message_uuids: ['a1']
      },
      {
        type: 'result',
        subtype: 'success',
        usage: {}
      }
    ],
    events: [
      {
        type: 'tool.call.started',
        sessionId: 's1',
        toolRunId: 't',
        toolName: 'Read',
        args: {},
        nativeMessageId: 'a1',
        messageKey: 'a:1'
      },
      {
        type: 'tool.call.completed',
        sessionId: 's1',
        toolRunId: 't',
        result: {
          reason: 'not_executed',
          message: '실행되지 않았습니다'
        },
        isError: true,
        nonExecution: {
          source: 'host',
          kind: 'retracted'
        },
        messageKey: 'a:1',
        messageKeySource: 'owner'
      },
      {
        type: 'telemetry',
        sessionId: 's1'
      }
    ],
    sessionEvents: [
      {
        type: 'session.tool',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 't',
          title: 'Read',
          name: 'Read',
          kind: 'read',
          status: 'in_progress',
          rawInput: {},
          _meta: {
            'com.orcinus-orca/nativeMessageId': 'a1'
          }
        },
        oo: {
          messageKey: 'a:1'
        }
      },
      {
        type: 'session.tool',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 't',
          status: 'cancelled',
          rawOutput: {
            reason: 'not_executed',
            message: '실행되지 않았습니다'
          },
          _meta: {
            'com.orcinus-orca/nonExecution': {
              source: 'host',
              kind: 'retracted'
            }
          }
        },
        oo: {
          messageKey: 'a:1',
          isError: true
        }
      },
      {
        type: 'session.state',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'state_update',
          state: 'idle',
          stopReason: 'end_turn'
        }
      }
    ]
  },
  'user-rejected': {
    sdk: [
      {
        type: 'assistant',
        uuid: 'a1',
        message: {
          content: [
            {
              type: 'tool_use',
              id: 't',
              name: 'Read',
              input: {}
            }
          ]
        }
      },
      {
        type: 'user',
        message: {
          content: [
            {
              type: 'tool_result',
              tool_use_id: 't',
              content: 'receipt',
              is_error: true
            }
          ]
        },
        tool_result_meta: [
          {
            id: 't',
            non_execution_kind: 'user-rejected'
          }
        ]
      },
      {
        type: 'result',
        subtype: 'success',
        usage: {}
      }
    ],
    events: [
      {
        type: 'tool.call.started',
        sessionId: 's1',
        toolRunId: 't',
        toolName: 'Read',
        args: {},
        nativeMessageId: 'a1',
        messageKey: 'a:1'
      },
      {
        type: 'tool.call.completed',
        sessionId: 's1',
        toolRunId: 't',
        result: 'receipt',
        isError: true,
        nonExecution: {
          source: 'sdk',
          kind: 'user-rejected'
        },
        messageKey: 'a:1',
        messageKeySource: 'owner'
      },
      {
        type: 'telemetry',
        sessionId: 's1'
      }
    ],
    sessionEvents: [
      {
        type: 'session.tool',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 't',
          title: 'Read',
          name: 'Read',
          kind: 'read',
          status: 'in_progress',
          rawInput: {},
          _meta: {
            'com.orcinus-orca/nativeMessageId': 'a1'
          }
        },
        oo: {
          messageKey: 'a:1'
        }
      },
      {
        type: 'session.tool',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 't',
          status: 'cancelled',
          rawOutput: 'receipt',
          _meta: {
            'com.orcinus-orca/nonExecution': {
              source: 'sdk',
              kind: 'user-rejected'
            }
          }
        },
        oo: {
          messageKey: 'a:1',
          isError: true
        }
      },
      {
        type: 'session.state',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'state_update',
          state: 'idle',
          stopReason: 'end_turn'
        }
      }
    ]
  },
  cancelled: {
    sdk: [
      {
        type: 'assistant',
        uuid: 'a1',
        message: {
          content: [
            {
              type: 'tool_use',
              id: 't',
              name: 'Read',
              input: {}
            }
          ]
        }
      },
      {
        type: 'user',
        message: {
          content: [
            {
              type: 'tool_result',
              tool_use_id: 't',
              content: 'receipt',
              is_error: true
            }
          ]
        },
        tool_result_meta: [
          {
            id: 't',
            non_execution_kind: 'cancelled'
          }
        ]
      },
      {
        type: 'result',
        subtype: 'success',
        usage: {}
      }
    ],
    events: [
      {
        type: 'tool.call.started',
        sessionId: 's1',
        toolRunId: 't',
        toolName: 'Read',
        args: {},
        nativeMessageId: 'a1',
        messageKey: 'a:1'
      },
      {
        type: 'tool.call.completed',
        sessionId: 's1',
        toolRunId: 't',
        result: 'receipt',
        isError: true,
        nonExecution: {
          source: 'sdk',
          kind: 'cancelled'
        },
        messageKey: 'a:1',
        messageKeySource: 'owner'
      },
      {
        type: 'telemetry',
        sessionId: 's1'
      }
    ],
    sessionEvents: [
      {
        type: 'session.tool',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 't',
          title: 'Read',
          name: 'Read',
          kind: 'read',
          status: 'in_progress',
          rawInput: {},
          _meta: {
            'com.orcinus-orca/nativeMessageId': 'a1'
          }
        },
        oo: {
          messageKey: 'a:1'
        }
      },
      {
        type: 'session.tool',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 't',
          status: 'cancelled',
          rawOutput: 'receipt',
          _meta: {
            'com.orcinus-orca/nonExecution': {
              source: 'sdk',
              kind: 'cancelled'
            }
          }
        },
        oo: {
          messageKey: 'a:1',
          isError: true
        }
      },
      {
        type: 'session.state',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'state_update',
          state: 'idle',
          stopReason: 'end_turn'
        }
      }
    ]
  },
  'late-result': {
    sdk: [
      {
        type: 'assistant',
        uuid: 'a1',
        message: {
          content: [
            {
              type: 'tool_use',
              id: 't',
              name: 'Read',
              input: {}
            }
          ]
        }
      },
      {
        type: 'system',
        subtype: 'model_refusal_fallback',
        retracted_message_uuids: ['a1']
      },
      {
        type: 'user',
        message: {
          content: [
            {
              type: 'tool_result',
              tool_use_id: 't',
              content: 'receipt',
              is_error: false
            }
          ]
        }
      },
      {
        type: 'result',
        subtype: 'success',
        usage: {}
      }
    ],
    events: [
      {
        type: 'tool.call.started',
        sessionId: 's1',
        toolRunId: 't',
        toolName: 'Read',
        args: {},
        nativeMessageId: 'a1',
        messageKey: 'a:1'
      },
      {
        type: 'tool.call.completed',
        sessionId: 's1',
        toolRunId: 't',
        result: {
          reason: 'not_executed',
          message: '실행되지 않았습니다'
        },
        isError: true,
        nonExecution: {
          source: 'host',
          kind: 'retracted'
        },
        messageKey: 'a:1',
        messageKeySource: 'owner'
      },
      {
        type: 'tool.call.completed',
        sessionId: 's1',
        toolRunId: 't',
        result: 'receipt',
        isError: false,
        messageKey: 'a:1',
        messageKeySource: 'owner'
      },
      {
        type: 'telemetry',
        sessionId: 's1'
      }
    ],
    sessionEvents: [
      {
        type: 'session.tool',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 't',
          title: 'Read',
          name: 'Read',
          kind: 'read',
          status: 'in_progress',
          rawInput: {},
          _meta: {
            'com.orcinus-orca/nativeMessageId': 'a1'
          }
        },
        oo: {
          messageKey: 'a:1'
        }
      },
      {
        type: 'session.tool',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 't',
          status: 'cancelled',
          rawOutput: {
            reason: 'not_executed',
            message: '실행되지 않았습니다'
          },
          _meta: {
            'com.orcinus-orca/nonExecution': {
              source: 'host',
              kind: 'retracted'
            }
          }
        },
        oo: {
          messageKey: 'a:1',
          isError: true
        }
      },
      {
        type: 'session.tool',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 't',
          status: 'completed',
          rawOutput: 'receipt'
        },
        oo: {
          messageKey: 'a:1'
        }
      },
      {
        type: 'session.state',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'state_update',
          state: 'idle',
          stopReason: 'end_turn'
        }
      }
    ]
  }
}

// 계획 승인 턴(0249 VP-35) — Claude 가 `ExitPlanMode` 를 부르고 사용자가 승인하는 한 턴에서 에이전트가 내보내는 단계(`steps`)와 승인 시점의 입력.
// `original` 은 모델이 낸 입력, `approved` 는 승인 시점에 본문(`plan`)과 파일 경로(`planFilePath`)가 채워진 입력이다.
// `orders` 는 도구 호출 이벤트가 승인 요청보다 먼저(started-first)·나중(approval-first) 오는 두 순서다. `persisted: false` 인 단계(`session.updated`)는 화면에만 가고
// 저장되지 않는다. `ROOT` 는 생산 시험이 만든 임시 작업 폴더, `GEN` 은 승인 요청이 만드는 세대 UUID 로 시험이 실제 값을 바꿔 비교한다.
export const PLAN_REVIEW_FLOWS: {
  original: Record<string, unknown>
  approved: Record<string, unknown>
  orders: Record<
    'started-first' | 'approval-first',
    { steps: { event: unknown; persisted: boolean }[] }
  >
} = {
  original: {
    allowedPrompts: [
      {
        tool: 'Bash',
        prompt: '테스트를 실행한다'
      }
    ],
    extra: 'keep'
  },
  approved: {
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
  orders: {
    'started-first': {
      "steps": [
        {
          "event": {
            "type": "session.info",
            "sessionId": "plan-session",
            "oo": {
              "patch": {
                "permissionMode": "plan"
              }
            }
          },
          "persisted": false
        },
        {
          "event": {
            "type": "session.tool",
            "sessionId": "plan-session",
            "acp": {
              "toolCallId": "neighbor",
              "name": "Read",
              "title": "Read",
              "kind": "read",
              "status": "in_progress",
              "rawInput": {
                "file_path": "other.md"
              },
              "sessionUpdate": "tool_call_update"
            }
          },
          "persisted": true
        },
        {
          "event": {
            "type": "session.tool",
            "sessionId": "plan-session",
            "acp": {
              "toolCallId": "exit",
              "name": "ExitPlanMode",
              "title": "ExitPlanMode",
              "kind": "switch_mode",
              "status": "in_progress",
              "rawInput": {
                "allowedPrompts": [
                  {
                    "tool": "Bash",
                    "prompt": "테스트를 실행한다"
                  }
                ],
                "extra": "keep",
                "plan": "# 시작 본문",
                "planFilePath": "ROOT/plans/review.md"
              },
              "sessionUpdate": "tool_call_update"
            }
          },
          "persisted": true
        },
        {
          "event": {
            "type": "session.permission",
            "sessionId": "plan-session",
            "oo": {
              "approvalId": "approval",
              "origin": "agent",
              "action": {
                "kind": "plan_review",
                "request": {
                  "requestId": "",
                  "plan": "# 승인 시점 본문"
                },
                "input": {
                  "allowedPrompts": [
                    {
                      "tool": "Bash",
                      "prompt": "테스트를 실행한다"
                    }
                  ],
                  "extra": "keep",
                  "plan": "# 승인 시점 본문",
                  "planFilePath": "ROOT/plans/review.md"
                },
                "providerRequest": {
                  "requestId": "control",
                  "toolUseId": "exit",
                  "generation": "GEN"
                }
              }
            }
          },
          "persisted": true
        }
      ]
    },
    'approval-first': {
      "steps": [
        {
          "event": {
            "type": "session.info",
            "sessionId": "plan-session",
            "oo": {
              "patch": {
                "permissionMode": "plan"
              }
            }
          },
          "persisted": false
        },
        {
          "event": {
            "type": "session.permission",
            "sessionId": "plan-session",
            "oo": {
              "approvalId": "approval",
              "origin": "agent",
              "action": {
                "kind": "plan_review",
                "request": {
                  "requestId": "",
                  "plan": "# 승인 시점 본문"
                },
                "input": {
                  "allowedPrompts": [
                    {
                      "tool": "Bash",
                      "prompt": "테스트를 실행한다"
                    }
                  ],
                  "extra": "keep",
                  "plan": "# 승인 시점 본문",
                  "planFilePath": "ROOT/plans/review.md"
                },
                "providerRequest": {
                  "requestId": "control",
                  "toolUseId": "exit",
                  "generation": "GEN"
                }
              }
            }
          },
          "persisted": true
        },
        {
          "event": {
            "type": "session.tool",
            "sessionId": "plan-session",
            "acp": {
              "toolCallId": "neighbor",
              "name": "Read",
              "title": "Read",
              "kind": "read",
              "status": "in_progress",
              "rawInput": {
                "file_path": "other.md"
              },
              "sessionUpdate": "tool_call_update"
            }
          },
          "persisted": true
        },
        {
          "event": {
            "type": "session.tool",
            "sessionId": "plan-session",
            "acp": {
              "toolCallId": "exit",
              "name": "ExitPlanMode",
              "title": "ExitPlanMode",
              "kind": "switch_mode",
              "status": "in_progress",
              "rawInput": {
                "allowedPrompts": [
                  {
                    "tool": "Bash",
                    "prompt": "테스트를 실행한다"
                  }
                ],
                "extra": "keep"
              },
              "sessionUpdate": "tool_call_update"
            }
          },
          "persisted": true
        }
      ]
    }
  }
}
