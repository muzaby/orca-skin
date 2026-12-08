// 계약 표본 — OpenCode native 이력 (에이전트 어댑터 → 데이터 호스트 native-sync · 이력 저장) (0341). import 없음.
//
// 두 실행 주체의 시험이 같은 표본을 본다:
// - 에이전트 쪽은 OpenCode client 응답(`source`·`body`)으로 읽기 결과(`result`·`unchanged`)가 표본과 같은지, 그리고
//   OpenCode 도구 이벤트가 정규화되어 `toolCall.started` 가 되는지 본다.
// - 데이터 쪽은 `result` 를 `refreshNativeHistory` 에 넣어 같은 트랜잭션에 스냅샷·검색 본문이 남고 다음 읽기에 `previous`
//   가 표본 모양으로 가는지, `toolCall.started` 가 저장 페이로드·되읽기 파트가 되는지 본다.
// 표본이 바뀌면 양쪽 시험이 함께 바뀌어야 하므로 한쪽만 고쳐서는 통과하지 못한다.

const SOURCE = {
  id: 'session',
  directory: 'C:/fixture/worktree'
}
const BODY = [
  {
    info: {
      id: 'native-u',
      role: 'user',
      time: {
        created: 1
      }
    },
    parts: [
      {
        id: 'u-part',
        messageID: 'native-u',
        sessionID: 'session',
        type: 'text',
        text: 'external question'
      }
    ]
  },
  {
    info: {
      id: 'native-a',
      role: 'assistant',
      parentID: 'native-u',
      cost: 0,
      tokens: {
        input: 1,
        output: 1,
        reasoning: 0,
        cache: {
          read: 0,
          write: 0
        }
      },
      time: {
        created: 2,
        completed: 3
      },
      finish: 'stop'
    },
    parts: [
      {
        id: 'a-part',
        messageID: 'native-a',
        sessionID: 'session',
        type: 'text',
        text: 'external answer'
      }
    ]
  }
]
const MESSAGES = [
  {
    id: 'native-u',
    role: 'user',
    parts: [
      {
        type: 'text',
        text: 'external question'
      }
    ],
    createdAt: 1
  },
  {
    id: 'native-a',
    role: 'assistant',
    parts: [
      {
        type: 'text',
        text: 'external answer'
      }
    ],
    createdAt: 2
  }
]
const CURSOR = {
  version: 1,
  sourceKey: 'native-db',
  revision: '95ec8987d3871e606aa219ade1ca9a74a40fffd5f09c85aaf94b26df42494d77',
  checkpoint: {
    kind: 'opencode-sqlite',
    sequence: 4,
    digest: 'native-projection'
  }
}
const REVISION = '95ec8987d3871e606aa219ade1ca9a74a40fffd5f09c85aaf94b26df42494d77'

export const NATIVE_HISTORY_SAMPLE = {
  opencode: {
    sessionId: 'session',
    cwd: 'C:/fixture/worktree',
    // OpenCode client 가 주는 세션·메시지 원본과 저장소 식별(sourceKey)·변경 탐지(probe).
    source: SOURCE,
    body: BODY,
    sourceKey: 'native-db',
    probe: {
      kind: 'opencode-sqlite',
      sequence: 4,
      digest: 'native-projection'
    },
    // 에이전트가 읽어 낸 결과 — 데이터 호스트가 한 트랜잭션으로 저장한다.
    result: {
      status: 'ready',
      cursor: CURSOR,
      snapshot: {
        sessionId: 'session',
        cwd: 'C:/fixture/worktree',
        sourceKey: 'native-db',
        revision: REVISION,
        messages: MESSAGES,
        raw: { session: SOURCE, messages: BODY }
      }
    },
    // 두 번째 읽기 — 데이터 호스트가 저장된 스냅샷(raw 제외)과 커서를 `previous` 로 주면 에이전트는 바뀐 게 없다고 답한다.
    previous: {
      snapshot: {
        sessionId: 'session',
        cwd: 'C:/fixture/worktree',
        sourceKey: 'native-db',
        revision: REVISION,
        messages: MESSAGES
      },
      cursor: CURSOR
    },
    unchanged: { status: 'unchanged' },
    // 저장 뒤 화면에 보이는 대화 본문.
    transcript: ['external question', 'external answer']
  },
  // OpenCode 도구 호출 — 정규화된 시작 이벤트와 저장 페이로드·되읽은 파트(제공자 원본 이름·입력 포함).
  toolCall: {
    started: {
      type: 'tool.call.started',
      sessionId: 's1',
      nativeMessageId: 'a1',
      toolRunId: 'call-1',
      toolName: 'Edit',
      args: {
        filePath: 'src/a.ts',
        oldString: 'old',
        newString: 'new',
        file_path: 'src/a.ts',
        old_string: 'old',
        new_string: 'new'
      },
      providerTool: {
        name: 'edit',
        input: {
          filePath: 'src/a.ts',
          oldString: 'old',
          newString: 'new'
        }
      }
    },
    payload: {
      toolName: 'Edit',
      args: {
        filePath: 'src/a.ts',
        oldString: 'old',
        newString: 'new',
        file_path: 'src/a.ts',
        old_string: 'old',
        new_string: 'new'
      },
      providerTool: {
        name: 'edit',
        input: {
          filePath: 'src/a.ts',
          oldString: 'old',
          newString: 'new'
        }
      }
    },
    part: {
      type: 'tool_call',
      toolName: 'Edit',
      args: {
        filePath: 'src/a.ts',
        oldString: 'old',
        newString: 'new',
        file_path: 'src/a.ts',
        old_string: 'old',
        new_string: 'new'
      },
      providerTool: {
        name: 'edit',
        input: {
          filePath: 'src/a.ts',
          oldString: 'old',
          newString: 'new'
        }
      },
      toolRunId: 'call-1'
    }
  }
}
