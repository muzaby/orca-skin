// 백그라운드 작업 계약 표본(0341) — 에이전트의 Claude 어댑터가 SDK 메시지(`raw`)에서 내는 백그라운드 이벤트(`events`)의 흐름.
// 아무것도 import 하지 않는다. 생산(에이전트)은 `raw` 를 실제 매퍼에 넣어 `events` 와 같은지(`mapper` 번호는 새 매퍼 생성 순서, 세대는
// `gen-<번호>`, 시계는 `now`), 소비(창)는 `events` 를 저장소에 넣어 패널이 맞게 보이는지 본다. `spark` 단계는 그 시점의
// 진행 중 작업 수가 에이전트 추적기·창 목록·카운트가 모두 같아야 하는 자리다.

export interface BackgroundFlowStep {
  mapper: number
  now: number
  raw: unknown
  events: unknown[]
  spark?: boolean
}
export interface BackgroundFlow {
  steps: BackgroundFlowStep[]
}
export type BackgroundFlowName =
  | 'excluded'
  | 'excludedCompleted'
  | 'excludedFailed'
  | 'excludedStopped'
  | 'remoteTask'
  | 'remoteCall'
  | 'workflowRunning'
  | 'workflowPaused'

export const backgroundGeneration = (mapper: number): string => `gen-${mapper}`

// 로컬 에이전트 작업 a·b 가 뜬 뒤 실시간 목록에서 a 가 빠진다(종료 근거 없음).
const EXCLUDED_STEPS: BackgroundFlowStep[] = [
  {
    mapper: 0,
    now: 1000,
    raw: {
      type: 'system',
      subtype: 'init'
    },
    events: [
      {
        type: 'background.connection',
        sessionId: 's',
        source: {
          generation: 'gen-0',
          sequence: 0,
          receivedAt: 1000,
          replay: false
        },
        state: 'connected'
      }
    ]
  },
  {
    mapper: 0,
    now: 1000,
    raw: {
      type: 'system',
      subtype: 'task_started',
      task_id: 'a',
      tool_use_id: 'call-a',
      task_type: 'local_agent',
      is_backgrounded: true
    },
    events: [
      {
        type: 'background.task',
        sessionId: 's',
        source: {
          generation: 'gen-0',
          sequence: 1,
          receivedAt: 1000,
          replay: false
        },
        taskId: 'a',
        toolUseId: 'call-a',
        phase: 'started',
        patch: {
          taskType: 'local_agent',
          status: 'running',
          isBackgrounded: true
        }
      }
    ]
  },
  {
    mapper: 0,
    now: 1000,
    raw: {
      type: 'system',
      subtype: 'task_started',
      task_id: 'b',
      tool_use_id: 'call-b',
      task_type: 'local_agent',
      is_backgrounded: true
    },
    events: [
      {
        type: 'background.task',
        sessionId: 's',
        source: {
          generation: 'gen-0',
          sequence: 2,
          receivedAt: 1000,
          replay: false
        },
        taskId: 'b',
        toolUseId: 'call-b',
        phase: 'started',
        patch: {
          taskType: 'local_agent',
          status: 'running',
          isBackgrounded: true
        }
      }
    ]
  },
  {
    mapper: 0,
    now: 1000,
    raw: {
      type: 'system',
      subtype: 'background_tasks_changed',
      tasks: [
        {
          task_id: 'a'
        },
        {
          task_id: 'b'
        }
      ]
    },
    spark: true,
    events: [
      {
        type: 'background.snapshot',
        sessionId: 's',
        source: {
          generation: 'gen-0',
          sequence: 3,
          receivedAt: 1000,
          replay: false
        },
        tasks: [
          {
            taskId: 'a'
          },
          {
            taskId: 'b'
          }
        ]
      }
    ]
  },
  {
    mapper: 0,
    now: 7000,
    raw: {
      type: 'system',
      subtype: 'task_progress',
      task_id: 'a'
    },
    events: [
      {
        type: 'background.task',
        sessionId: 's',
        source: {
          generation: 'gen-0',
          sequence: 4,
          receivedAt: 7000,
          replay: false
        },
        taskId: 'a',
        toolUseId: 'call-a',
        phase: 'progress',
        patch: {}
      }
    ]
  },
  {
    mapper: 0,
    now: 7000,
    raw: {
      type: 'system',
      subtype: 'background_tasks_changed',
      tasks: [
        {
          task_id: 'b'
        }
      ]
    },
    spark: true,
    events: [
      {
        type: 'background.snapshot',
        sessionId: 's',
        source: {
          generation: 'gen-0',
          sequence: 5,
          receivedAt: 7000,
          replay: false
        },
        tasks: [
          {
            taskId: 'b'
          }
        ]
      }
    ]
  }
]

// a 가 뒤늦게 받는 실제 종료 알림 — 상태마다 이벤트가 다르다.
const NOTIFICATION_STEP = {
  completed: {
    mapper: 0,
    now: 8000,
    raw: {
      type: 'system',
      subtype: 'task_notification',
      task_id: 'a',
      status: 'completed'
    },
    spark: true,
    events: [
      {
        type: 'background.task',
        sessionId: 's',
        source: {
          generation: 'gen-0',
          sequence: 6,
          receivedAt: 8000,
          replay: false
        },
        taskId: 'a',
        toolUseId: 'call-a',
        phase: 'notification',
        patch: {
          status: 'completed'
        }
      }
    ]
  },
  failed: {
    mapper: 0,
    now: 8000,
    raw: {
      type: 'system',
      subtype: 'task_notification',
      task_id: 'a',
      status: 'failed'
    },
    spark: true,
    events: [
      {
        type: 'background.task',
        sessionId: 's',
        source: {
          generation: 'gen-0',
          sequence: 6,
          receivedAt: 8000,
          replay: false
        },
        taskId: 'a',
        toolUseId: 'call-a',
        phase: 'notification',
        patch: {
          status: 'failed'
        }
      }
    ]
  },
  stopped: {
    mapper: 0,
    now: 8000,
    raw: {
      type: 'system',
      subtype: 'task_notification',
      task_id: 'a',
      status: 'stopped'
    },
    spark: true,
    events: [
      {
        type: 'background.task',
        sessionId: 's',
        source: {
          generation: 'gen-0',
          sequence: 6,
          receivedAt: 8000,
          replay: false
        },
        taskId: 'a',
        toolUseId: 'call-a',
        phase: 'notification',
        patch: {
          status: 'stopped'
        }
      }
    ]
  }
} satisfies Record<string, BackgroundFlowStep>

export const BACKGROUND_FLOWS: Record<BackgroundFlowName, BackgroundFlow> = {
  excluded: { steps: EXCLUDED_STEPS },
  excludedCompleted: { steps: [...EXCLUDED_STEPS, NOTIFICATION_STEP.completed] },
  excludedFailed: { steps: [...EXCLUDED_STEPS, NOTIFICATION_STEP.failed] },
  excludedStopped: { steps: [...EXCLUDED_STEPS, NOTIFICATION_STEP.stopped] },
  // 원격 에이전트 작업이 옛 세대에서 시작되고 새 매퍼의 실시간 스냅샷이 온다.
  remoteTask: {
    steps: [
      {
        mapper: 0,
        now: 1000,
        raw: {
          type: 'assistant',
          message: {
            content: [
              {
                type: 'tool_use',
                id: 'remote-call',
                name: 'Agent',
                input: {}
              }
            ]
          }
        },
        events: [
          {
            type: 'background.call',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 0,
              receivedAt: 1000,
              replay: false
            },
            toolUseId: 'remote-call',
            toolName: 'Agent',
            phase: 'started',
            input: {}
          }
        ]
      },
      {
        mapper: 0,
        now: 1000,
        raw: {
          type: 'user',
          message: {
            content: [
              {
                type: 'tool_result',
                tool_use_id: 'remote-call',
                content: 'remote launched'
              }
            ]
          },
          tool_use_result: {
            status: 'remote_launched',
            taskId: 'remote-task'
          }
        },
        events: [
          {
            type: 'background.call',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 1,
              receivedAt: 1000,
              replay: false
            },
            toolUseId: 'remote-call',
            toolName: 'Agent',
            phase: 'returned',
            result: 'remote launched',
            structuredOutput: {
              status: 'remote_launched',
              taskId: 'remote-task'
            },
            patch: {
              status: 'remote_launched',
              mode: 'remote',
              taskId: 'remote-task'
            }
          }
        ]
      },
      {
        mapper: 0,
        now: 1000,
        raw: {
          type: 'system',
          subtype: 'task_started',
          task_id: 'remote-task',
          tool_use_id: 'remote-call',
          task_type: 'remote_agent',
          is_backgrounded: true
        },
        events: [
          {
            type: 'background.task',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 2,
              receivedAt: 1000,
              replay: false
            },
            taskId: 'remote-task',
            toolUseId: 'remote-call',
            phase: 'started',
            patch: {
              taskType: 'remote_agent',
              status: 'running',
              isBackgrounded: true
            }
          }
        ]
      },
      {
        mapper: 0,
        now: 7000,
        raw: {
          type: 'system',
          subtype: 'task_progress',
          task_id: 'remote-task'
        },
        events: [
          {
            type: 'background.task',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 3,
              receivedAt: 7000,
              replay: false
            },
            taskId: 'remote-task',
            toolUseId: 'remote-call',
            phase: 'progress',
            patch: {}
          }
        ]
      },
      {
        mapper: 0,
        now: 7000,
        raw: {
          type: 'system',
          subtype: 'background_tasks_changed',
          tasks: [
            {
              task_id: 'remote-task'
            }
          ]
        },
        spark: true,
        events: [
          {
            type: 'background.snapshot',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 4,
              receivedAt: 7000,
              replay: false
            },
            tasks: [
              {
                taskId: 'remote-task'
              }
            ]
          }
        ]
      },
      {
        mapper: 1,
        now: 9000,
        raw: {
          type: 'system',
          subtype: 'background_tasks_changed',
          tasks: []
        },
        spark: true,
        events: [
          {
            type: 'background.snapshot',
            sessionId: 's',
            source: {
              generation: 'gen-1',
              sequence: 0,
              receivedAt: 9000,
              replay: false
            },
            tasks: []
          }
        ]
      }
    ]
  },
  // 작업 없이 호출만 남은 원격 실행.
  remoteCall: {
    steps: [
      {
        mapper: 0,
        now: 1000,
        raw: {
          type: 'assistant',
          message: {
            content: [
              {
                type: 'tool_use',
                id: 'remote-call',
                name: 'Agent',
                input: {}
              }
            ]
          }
        },
        events: [
          {
            type: 'background.call',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 0,
              receivedAt: 1000,
              replay: false
            },
            toolUseId: 'remote-call',
            toolName: 'Agent',
            phase: 'started',
            input: {}
          }
        ]
      },
      {
        mapper: 0,
        now: 1000,
        raw: {
          type: 'user',
          message: {
            content: [
              {
                type: 'tool_result',
                tool_use_id: 'remote-call',
                content: 'remote launched'
              }
            ]
          },
          tool_use_result: {
            status: 'remote_launched'
          }
        },
        events: [
          {
            type: 'background.call',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 1,
              receivedAt: 1000,
              replay: false
            },
            toolUseId: 'remote-call',
            toolName: 'Agent',
            phase: 'returned',
            result: 'remote launched',
            structuredOutput: {
              status: 'remote_launched'
            },
            patch: {
              status: 'remote_launched',
              mode: 'remote'
            }
          }
        ]
      },
      {
        mapper: 1,
        now: 1000,
        raw: {
          type: 'system',
          subtype: 'background_tasks_changed',
          tasks: []
        },
        events: [
          {
            type: 'background.snapshot',
            sessionId: 's',
            source: {
              generation: 'gen-1',
              sequence: 0,
              receivedAt: 1000,
              replay: false
            },
            tasks: []
          }
        ]
      }
    ]
  },
  // 실패한 시작 호출은 닫기 대상이 아니고 나중 실제 실행(running·paused)부터 보인다.
  workflowRunning: {
    steps: [
      {
        mapper: 0,
        now: 1000,
        raw: {
          type: 'assistant',
          message: {
            content: [
              {
                type: 'tool_use',
                id: 'workflow',
                name: 'Workflow',
                input: {}
              }
            ]
          }
        },
        events: [
          {
            type: 'background.call',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 0,
              receivedAt: 1000,
              replay: false
            },
            toolUseId: 'workflow',
            toolName: 'Workflow',
            phase: 'started',
            input: {}
          }
        ]
      },
      {
        mapper: 0,
        now: 1100,
        raw: {
          type: 'user',
          message: {
            content: [
              {
                type: 'tool_result',
                tool_use_id: 'workflow',
                content: 'syntax error'
              }
            ]
          },
          tool_use_result: {
            status: 'async_launched',
            taskId: 'never-started',
            runId: 'run1',
            error: 'syntax error'
          }
        },
        events: [
          {
            type: 'background.call',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 1,
              receivedAt: 1100,
              replay: false
            },
            toolUseId: 'workflow',
            toolName: 'Workflow',
            phase: 'returned',
            result: 'syntax error',
            structuredOutput: {
              status: 'async_launched',
              taskId: 'never-started',
              runId: 'run1',
              error: 'syntax error'
            },
            patch: {
              taskId: 'never-started',
              runId: 'run1',
              status: 'failed'
            }
          }
        ]
      },
      {
        mapper: 0,
        now: 1200,
        raw: {
          type: 'system',
          subtype: 'task_updated',
          task_id: 'never-started',
          tool_use_id: 'workflow',
          patch: {
            description: 'linked only'
          }
        },
        events: [
          {
            type: 'background.task',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 2,
              receivedAt: 1200,
              replay: false
            },
            taskId: 'never-started',
            toolUseId: 'workflow',
            phase: 'updated',
            patch: {
              description: 'linked only'
            }
          }
        ]
      },
      {
        mapper: 0,
        now: 1300,
        raw: {
          type: 'system',
          subtype: 'task_started',
          task_id: 'never-started',
          tool_use_id: 'workflow',
          is_backgrounded: true
        },
        events: [
          {
            type: 'background.task',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 3,
              receivedAt: 1300,
              replay: false
            },
            taskId: 'never-started',
            toolUseId: 'workflow',
            phase: 'started',
            patch: {
              status: 'running',
              isBackgrounded: true
            }
          }
        ]
      },
      {
        mapper: 0,
        now: 1500,
        raw: {
          type: 'system',
          subtype: 'task_notification',
          task_id: 'never-started',
          status: 'completed'
        },
        events: [
          {
            type: 'background.task',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 4,
              receivedAt: 1500,
              replay: false
            },
            taskId: 'never-started',
            toolUseId: 'workflow',
            phase: 'notification',
            patch: {
              status: 'completed'
            }
          }
        ]
      }
    ]
  },
  workflowPaused: {
    steps: [
      {
        mapper: 0,
        now: 1000,
        raw: {
          type: 'assistant',
          message: {
            content: [
              {
                type: 'tool_use',
                id: 'workflow',
                name: 'Workflow',
                input: {}
              }
            ]
          }
        },
        events: [
          {
            type: 'background.call',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 0,
              receivedAt: 1000,
              replay: false
            },
            toolUseId: 'workflow',
            toolName: 'Workflow',
            phase: 'started',
            input: {}
          }
        ]
      },
      {
        mapper: 0,
        now: 1100,
        raw: {
          type: 'user',
          message: {
            content: [
              {
                type: 'tool_result',
                tool_use_id: 'workflow',
                content: 'syntax error'
              }
            ]
          },
          tool_use_result: {
            status: 'async_launched',
            taskId: 'never-started',
            runId: 'run1',
            error: 'syntax error'
          }
        },
        events: [
          {
            type: 'background.call',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 1,
              receivedAt: 1100,
              replay: false
            },
            toolUseId: 'workflow',
            toolName: 'Workflow',
            phase: 'returned',
            result: 'syntax error',
            structuredOutput: {
              status: 'async_launched',
              taskId: 'never-started',
              runId: 'run1',
              error: 'syntax error'
            },
            patch: {
              taskId: 'never-started',
              runId: 'run1',
              status: 'failed'
            }
          }
        ]
      },
      {
        mapper: 0,
        now: 1200,
        raw: {
          type: 'system',
          subtype: 'task_updated',
          task_id: 'never-started',
          tool_use_id: 'workflow',
          patch: {
            description: 'linked only'
          }
        },
        events: [
          {
            type: 'background.task',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 2,
              receivedAt: 1200,
              replay: false
            },
            taskId: 'never-started',
            toolUseId: 'workflow',
            phase: 'updated',
            patch: {
              description: 'linked only'
            }
          }
        ]
      },
      {
        mapper: 0,
        now: 1300,
        raw: {
          type: 'system',
          subtype: 'task_started',
          task_id: 'never-started',
          tool_use_id: 'workflow',
          is_backgrounded: true
        },
        events: [
          {
            type: 'background.task',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 3,
              receivedAt: 1300,
              replay: false
            },
            taskId: 'never-started',
            toolUseId: 'workflow',
            phase: 'started',
            patch: {
              status: 'running',
              isBackgrounded: true
            }
          }
        ]
      },
      {
        mapper: 0,
        now: 1400,
        raw: {
          type: 'system',
          subtype: 'task_updated',
          task_id: 'never-started',
          patch: {
            status: 'paused'
          }
        },
        events: [
          {
            type: 'background.task',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 4,
              receivedAt: 1400,
              replay: false
            },
            taskId: 'never-started',
            toolUseId: 'workflow',
            phase: 'updated',
            patch: {
              status: 'paused'
            }
          }
        ]
      },
      {
        mapper: 0,
        now: 1500,
        raw: {
          type: 'system',
          subtype: 'task_notification',
          task_id: 'never-started',
          status: 'completed'
        },
        events: [
          {
            type: 'background.task',
            sessionId: 's',
            source: {
              generation: 'gen-0',
              sequence: 5,
              receivedAt: 1500,
              replay: false
            },
            taskId: 'never-started',
            toolUseId: 'workflow',
            phase: 'notification',
            patch: {
              status: 'completed'
            }
          }
        ]
      }
    ]
  }
}
