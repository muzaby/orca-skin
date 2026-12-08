// 0291 로그인 프리 연결 배선 가드의 소스 스캔 헬퍼 (0341 — 두 실행 주체의 시험이 함께 쓴다).
//
// 데이터 호스트 조립(`run` 콜백·`createAuthRuntime` 인자)과 에이전트 호스트 조립(`harnessInstalled`·
// `harnessListModels` 응답)은 서로 다른 주체의 소스다 — 각 시험은 자기 주체의 소스만 읽고 정규식과 호출
// 인자 추출은 여기서 같이 쓴다. 주석·문자열·import 는 배선이 아니다(`stripCommentsAndStrings`).
import { stripCommentsAndStrings } from './source-scan'

// 호출의 객체 인자에서 이름 붙은 속성 값을 꺼낸다.
export function callBodies(source: string, callee: string): string[] {
  const stripped = stripCommentsAndStrings(source)
  return [...stripped.matchAll(new RegExp(`${callee}\\s*\\(\\s*\\{`, 'g'))].map((match) => {
    const start = match.index! + match[0].length
    let depth = 1
    let end = start
    for (; end < stripped.length && depth > 0; end++) {
      if (stripped[end] === '{') depth++
      if (stripped[end] === '}') depth--
    }
    return stripped.slice(start, end - 1)
  })
}

export function runCallbackBody(source: string): string | null {
  for (const body of callBodies(source, 'createRuntimeModelAuthResume')) {
    const match = /\brun\s*:\s*\(\s*\)\s*=>\s*\{/.exec(body)
    if (!match) continue
    let depth = 1
    let end = match.index + match[0].length
    for (; end < body.length && depth > 0; end++) {
      if (body[end] === '{') depth++
      if (body[end] === '}') depth--
    }
    return body.slice(match.index + match[0].length, end - 1)
  }
  return null
}

export const CONNECT_ALL = /\bvoid\s+auth\.connectAll\s*\(\s*\)/

// 하네스는 에이전트 호스트에 있다(0324) — 데이터 호스트의 인증 조립은 두 능력을 에이전트 링크로 묻고
// (없으면 띄운다 — `data-host/agent-requests.ts`, 동작은 `agent-requests.test.ts`), 에이전트 호스트가 그
// 요청을 서버 시작과 같은 `createHostHarnessPort` 로 답한다.
export const HOST_ARG =
  /\bloginFreeHost\s*:\s*createRemoteHarnessHost\(\s*\(\)\s*=>\s*this\.requireAgentLink\(\)\s*\)/

// 연산 이름은 문자열이라 주석만 지운 원문에서 본다(`callBodies` 는 문자열도 지운다).
export const withoutComments = (source: string): string =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/[^\n]*$/gm, '')

export const AGENT_INSTALLED =
  /\bharnessInstalled\s*:\s*\(harnessId\)\s*=>\s*createHostHarnessPort\s*\(\s*this\.registry\s*\)\.installed\(harnessId\)/
export const AGENT_LIST_MODELS =
  /\bharnessListModels\s*:\s*\(harnessId,\s*provider,\s*env\)\s*=>\s*createHostHarnessPort\s*\(\s*this\.registry\s*\)\.listModels\(/
