// 관리 MCP 계약 표본(0341) — 데이터 호스트가 만드는 "실행 스냅샷(해석된 사용자 정의 + 플러그인 서버)" 과
// "브리지 임대(플러그인 서버마다 루프백 주소 + 일회 토큰)" 의 모양. 아무것도 import 하지 않는다.
// 데이터 쪽은 실제 `createManagedMcp` 가 같은 저장 입력에서 이 스냅샷·임대를 만드는지, 에이전트 쪽은 이 스냅샷·임대를
// 받아 OpenCode 서버 프로필(환경·구성)을 만들고 자기 임대만 풀어 주는지 본다.

export const MANAGED_MCP_SAMPLE = {
  // 해석기가 모든 `${…}` 를 바꿔 주는 값 — 구성 파일에는 절대 나오지 않고 서버 환경에만 실린다.
  secret: 'secret-0288-lifecycle',
  // 저장된 사용자 MCP 정의(해석 전)와 스냅샷에 실리는 해석 뒤 모양.
  stored: { user: { command: 'distinct command', env: { TOKEN: '${TOKEN}' } } },
  resolved: { user: { command: 'distinct command', env: { TOKEN: 'secret-0288-lifecycle' } } },
  // 애플리케이션 범위 플러그인 서버 하나 — 스냅샷의 `plugins` 키와 임대 주소 키는 `descriptor.id` 다.
  plugin: {
    authId: 'docs',
    descriptor: {
      id: 'docs-server',
      connectorId: 'docs',
      executionScope: 'application',
      tools: []
    },
    identity: { kind: 'builtin', sourceId: 'docs', name: 'docs', mentionId: 'docs' }
  },
  // 세대 규칙 — 정의(definitions)가 바뀌면 `definitionRevision` 이 오르며 'definitions' 로, 선택(desired)만 바뀌면
  // `connectionRevision` 만 올라 'connections' 로 알린다. 브리지 임대는 정의 세대마다 하나씩 센다.
  generations: { definitionChange: 'definitions', selectionChange: 'connections' },
  // 임대 주소 모양 — 데이터 쪽은 실제 임대가 이 모양인지, 에이전트 쪽은 같은 모양의 가짜 임대를 받는다.
  lease: {
    url: 'http://127.0.0.1:24999/mcp/docs-server',
    token: 'bridge-token-fixture-0341',
    host: '127.0.0.1',
    path: '/mcp/docs-server',
    tokenHexLength: 64
  }
} as const
