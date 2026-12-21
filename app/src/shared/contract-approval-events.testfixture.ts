// 승인 이벤트 계약 표본(0341 · 0362 세션 이벤트 어휘) — 에이전트의 승인 요청기가 어댑터의 권한 요청(`action`)에서 내는
// `session.permission` 이벤트(요청: `oo.action`·`oo.approvalId`·`oo.origin`, 해소: `oo.resolution`)와 계획 승인 뒤의 주 모드,
// 그리고 창이 돌려보내는 응답(`responses`)과 그에 대한 SDK 거부 메시지. 아무것도 import 하지 않는다.
// 생산(에이전트)은 같은 입력에서 이 이벤트·결과가 나오는지, 소비(창 chatStore)는 이 이벤트를 받아 승인 카드·모드·응답이 맞는지 본다.
// 승인 ID 는 에이전트 쪽이 `approval-1` 로 고정해 만든 값이다.
// `sessionId` 는 세션 이벤트의 필수 문자열이다 — 세션 확정 전 요청은 `''`(창이 pending draft 로 보관한다).

export const APPROVAL_SAMPLE = {
  approvalId: 'approval-1',
  // 세션 확정 전(`dbSessionId` 없음) 요청 — 창의 pending draft 가 소유한다. 계획 요청만 저장 입력으로도 간다(`persisted`).
  draft: {
    askQuestion: {
      action: {
        kind: 'ask_question',
        request: {
          requestId: '',
          questions: []
        }
      },
      requested: {
        type: 'session.permission',
        sessionId: '',
        oo: {
          approvalId: 'approval-1',
          origin: 'agent',
          action: {
            kind: 'ask_question',
            request: {
              requestId: 'approval-1',
              questions: []
            }
          }
        }
      }
    },
    planReview: {
      action: {
        kind: 'plan_review',
        request: {
          requestId: '',
          plan: '# 승인 시점 계획'
        },
        input: {
          plan: '# 승인 시점 계획',
          planFilePath: 'C:/plans/owner.md',
          allowedPrompts: [
            {
              tool: 'Bash',
              prompt: '테스트를 실행한다'
            }
          ],
          extra: 'keep'
        },
        providerRequest: {
          requestId: 'control',
          toolUseId: 'exit'
        }
      },
      requested: {
        type: 'session.permission',
        sessionId: '',
        oo: {
          approvalId: 'approval-1',
          origin: 'agent',
          action: {
            kind: 'plan_review',
            request: {
              requestId: 'approval-1',
              plan: '# 승인 시점 계획'
            },
            input: {
              plan: '# 승인 시점 계획',
              planFilePath: 'C:/plans/owner.md',
              allowedPrompts: [
                {
                  tool: 'Bash',
                  prompt: '테스트를 실행한다'
                }
              ],
              extra: 'keep'
            },
            providerRequest: {
              requestId: 'control',
              toolUseId: 'exit'
            }
          }
        }
      }
    },
    toolApproval: {
      action: {
        kind: 'tool_approval',
        toolName: 'Bash',
        input: {
          command: 'run-tests'
        }
      },
      requested: {
        type: 'session.permission',
        sessionId: '',
        oo: {
          approvalId: 'approval-1',
          origin: 'agent',
          action: {
            kind: 'tool_approval',
            toolName: 'Bash',
            input: {
              command: 'run-tests'
            }
          }
        }
      }
    }
  },
  // 해소 이벤트 — 소유 세션을 모르면 `sessionId` 가 `''` 이고, 세션이 확정된 뒤에는 그 ID 가 붙는다.
  resolved: {
    deny: {
      type: 'session.permission',
      sessionId: '',
      oo: {
        approvalId: 'approval-1',
        resolution: {
          behavior: 'deny'
        }
      }
    },
    // 세션이 확정된 소유 요청의 해소(승인 응답).
    owned: {
      type: 'session.permission',
      sessionId: 's',
      oo: {
        approvalId: 'approval-1',
        resolution: { behavior: 'allow' }
      }
    },
    allowPromoted: {
      type: 'session.permission',
      sessionId: 'promoted',
      oo: {
        approvalId: 'approval-1',
        resolution: {
          behavior: 'allow'
        }
      }
    }
  },
  // ExitPlanMode 권한 요청 — 주 에이전트와 하위 에이전트(`agentID`). `accepted` 는 `{ behavior: 'allow' }` 응답 뒤의 결과다.
  plan: {
    input: {
      plan: '# Requested plan',
      planFilePath: 'C:/plans/request.md'
    },
    sdk: { requestId: 'control-X2', toolUseID: 'exit-X2', generation: 'independent-X2' },
    sessionId: 's',
    main: {
      requested: {
        type: 'session.permission',
        sessionId: 's',
        oo: {
          approvalId: 'approval-1',
          origin: 'agent',
          action: {
            kind: 'plan_review',
            request: {
              requestId: 'approval-1',
              plan: '# Requested plan'
            },
            input: {
              plan: '# Requested plan',
              planFilePath: 'C:/plans/request.md'
            },
            providerRequest: {
              requestId: 'control-X2',
              toolUseId: 'exit-X2',
              generation: 'independent-X2'
            }
          }
        }
      },
      accepted: {
        result: {
          behavior: 'allow',
          updatedInput: {
            plan: '# Requested plan',
            planFilePath: 'C:/plans/request.md'
          },
          updatedPermissions: [
            {
              type: 'setMode',
              mode: 'acceptEdits',
              destination: 'session'
            }
          ]
        },
        mode: 'accept_edits'
      }
    },
    child: {
      agentId: 'child-X2',
      requested: {
        type: 'session.permission',
        sessionId: 's',
        oo: {
          approvalId: 'approval-1',
          origin: 'agent',
          action: {
            kind: 'plan_review',
            request: {
              requestId: 'approval-1',
              plan: '# Requested plan'
            },
            input: {
              plan: '# Requested plan',
              planFilePath: 'C:/plans/request.md'
            },
            providerRequest: {
              requestId: 'control-X2',
              toolUseId: 'exit-X2',
              agentId: 'child-X2',
              generation: 'independent-X2'
            }
          }
        }
      },
      accepted: {
        result: {
          behavior: 'allow',
          updatedInput: {
            plan: '# Requested plan',
            planFilePath: 'C:/plans/request.md'
          }
        },
        mode: 'plan'
      }
    }
  },
  // 창이 돌려보내는 응답과 SDK 가 받는 거부 메시지.
  responses: {
    approve: { behavior: 'allow' },
    revise: { behavior: 'deny', message: 'Revise this plan' },
    comments: {
      behavior: 'deny',
      planFeedback: {
        comments: [{ id: 'c', quote: 'plan', start: 0, end: 4, body: 'Revise' }],
        note: 'Include tests'
      }
    },
    reject: { behavior: 'deny' }
  },
  sdkMessages: {
    revise: '사용자 수정 요청: Revise this plan',
    reject: '사용자가 계획을 거부했습니다. 다른 계획이나 제안 없이 여기서 중단하세요.',
    commentsContain: [
      '<<<ORCINUS_ORCA_PLAN_FEEDBACK_START count="1">>>',
      '<<<ORCINUS_ORCA_PLAN_COMMENT_START id="c" index="1" range="0-4">>>',
      '<quote>plan</quote>\n<comment>Revise</comment>',
      '<note>Include tests</note>',
      '<<<ORCINUS_ORCA_PLAN_FEEDBACK_END>>>'
    ]
  }
}
