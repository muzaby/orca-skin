// OpenCode 활동 계약 표본(0341) — OpenCode 서버 이벤트(`raw`)를 활동 매퍼가 정규화한 턴 이벤트(`events`)와 백그라운드 이벤트(`providerEvents`).
// 아무것도 import 하지 않는다. 생산(에이전트)은 `raw` 를 실제 매퍼에 넣어 두 목록이 표본과 같은지, 소비(창)는 두 목록을 reducer·백그라운드 상태에
// 넣어 오른쪽 패널(에이전트·프로세스)이 맞게 투영되는지 본다. 부모 세션 `s1` 의 `task` 도구가 자식 세션 `child` 를 연다.

export const OPENCODE_ACTIVITY_SAMPLE = {
  sessionId: 's1',
  promptId: 'prompt-1',
  // 매퍼가 이벤트 출처에 찍는 시각.
  now: 5000,
  steps: [
    {
      raw: {
        id: 'event-1',
        type: 'message.updated',
        properties: {
          sessionID: 's1',
          info: {
            id: 'a1',
            sessionID: 's1',
            parentID: 'prompt-1',
            role: 'assistant',
            time: {
              created: 100,
              completed: 120
            },
            modelID: 'model-1',
            providerID: 'provider-1',
            mode: 'build',
            agent: 'build',
            path: {
              cwd: 'C:/work',
              root: 'C:/work'
            },
            cost: 0.25,
            tokens: {
              input: 10,
              output: 20,
              reasoning: 3,
              cache: {
                read: 4,
                write: 5
              }
            }
          }
        }
      },
      events: [],
      providerEvents: []
    },
    {
      raw: {
        id: 'event-2',
        type: 'message.part.updated',
        properties: {
          sessionID: 's1',
          time: 1,
          part: {
            id: 'tool-part',
            sessionID: 's1',
            messageID: 'a1',
            type: 'tool',
            callID: 'task',
            tool: 'task',
            state: {
              status: 'running',
              input: {
                description: 'Inspect source'
              },
              metadata: {
                sessionId: 'child'
              },
              time: {
                start: 1
              }
            }
          }
        }
      },
      events: [
        {
          type: 'tool.call.started',
          sessionId: 's1',
          nativeMessageId: 'a1',
          toolRunId: 'task',
          toolName: 'Task',
          args: {
            description: 'Inspect source'
          },
          providerTool: {
            name: 'task',
            input: {
              description: 'Inspect source'
            }
          }
        }
      ],
      providerEvents: [
        {
          type: 'background.call',
          sessionId: 's1',
          toolUseId: 'task',
          toolName: 'Task',
          phase: 'progress',
          input: {
            description: 'Inspect source'
          },
          result: '',
          meta: {
            truncated: false
          },
          patch: {
            status: 'running',
            mode: 'foreground'
          },
          source: {
            generation: 'prompt-1',
            sequence: 1,
            receivedAt: 5000,
            replay: false
          }
        }
      ]
    },
    {
      raw: {
        id: 'event-3',
        type: 'message.updated',
        properties: {
          sessionID: 'child',
          info: {
            id: 'a1',
            sessionID: 'child',
            parentID: 'prompt-1',
            role: 'assistant',
            time: {
              created: 100,
              completed: 120
            },
            modelID: 'model-1',
            providerID: 'provider-1',
            mode: 'build',
            agent: 'build',
            path: {
              cwd: 'C:/work',
              root: 'C:/work'
            },
            cost: 0.25,
            tokens: {
              input: 10,
              output: 20,
              reasoning: 3,
              cache: {
                read: 4,
                write: 5
              }
            }
          }
        }
      },
      events: [],
      providerEvents: []
    },
    {
      raw: {
        id: 'event-4',
        type: 'message.part.updated',
        properties: {
          sessionID: 'child',
          time: 2,
          part: {
            id: 'p1',
            sessionID: 'child',
            messageID: 'a1',
            type: 'text',
            text: 'Found source',
            time: {
              start: 1,
              end: 2
            }
          }
        }
      },
      events: [
        {
          type: 'message.delta',
          sessionId: 's1',
          delta: {
            text: 'Found source'
          },
          parentToolRunId: 'task'
        },
        {
          type: 'message.completed',
          sessionId: 's1',
          nativeMessageId: 'a1',
          message: {
            text: 'Found source'
          },
          parentToolRunId: 'task'
        }
      ],
      providerEvents: []
    },
    {
      raw: {
        id: 'event-5',
        type: 'message.part.updated',
        properties: {
          sessionID: 'child',
          time: 3,
          part: {
            id: 'tool-part',
            sessionID: 'child',
            messageID: 'a1',
            type: 'tool',
            callID: 'shell',
            tool: 'bash',
            state: {
              status: 'running',
              input: {
                command: 'npm test'
              },
              metadata: {
                output: 'tests running'
              },
              time: {
                start: 3
              }
            }
          }
        }
      },
      events: [
        {
          type: 'tool.call.started',
          sessionId: 's1',
          nativeMessageId: 'a1',
          toolRunId: 'child:shell',
          toolName: 'Bash',
          args: {
            command: 'npm test'
          },
          providerTool: {
            name: 'bash',
            input: {
              command: 'npm test'
            }
          },
          parentToolRunId: 'task'
        }
      ],
      providerEvents: [
        {
          type: 'background.call',
          sessionId: 's1',
          toolUseId: 'child:shell',
          toolName: 'Bash',
          parentToolUseId: 'task',
          phase: 'progress',
          input: {
            command: 'npm test'
          },
          result: 'tests running',
          meta: {
            truncated: false
          },
          patch: {
            status: 'running',
            mode: 'foreground'
          },
          source: {
            generation: 'prompt-1',
            sequence: 2,
            receivedAt: 5000,
            replay: false
          }
        }
      ]
    }
  ] as {
    raw: unknown
    events: unknown[]
    providerEvents: unknown[]
  }[]
}
