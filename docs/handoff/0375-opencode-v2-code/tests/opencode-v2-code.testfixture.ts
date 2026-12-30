// 0375 — 코드 실행을 실제 CLI로 보는 시험들의 바탕(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { onTestFinished } from 'vitest'
import { lastText, type Chat, type Reply, type World } from './opencode-v2-channel.testfixture'

/** 웹 페이지를 코드로 읽는 CLI인지. 앞 버전에는 `webfetch`가 따로 있고, 앱이 코드 실행을 끈다. */
export const readsByCode = (version: string): boolean => Number(version.split('.')[1]) >= 7

/** 앱이 코드 실행을 끈 버전에서도 켜는 프로젝트 설정. 에이전트의 권한이 앱의 금지를 이긴다. */
export const allowed = (
  ...denied: [action: string, resource: string][]
): Record<string, object> => {
  const agent = { permissions: [{ action: 'execute', resource: '*', effect: 'allow' }] }
  const permissions = denied.map(([action, resource]) => ({ action, resource, effect: 'deny' }))
  return { 'opencode.json': { permissions, agents: { build: agent, general: agent } } }
}

export interface Site {
  url: string
  /** 받은 요청 */
  hits: string[]
}
/** 시험이 여는 웹 사이트 */
export async function site(): Promise<Site> {
  const hits: string[] = []
  const server = createServer(({ method, url }, response) => {
    hits.push(`${method} ${url}`)
    response.setHeader('content-type', 'text/html')
    response.end('<html><style>a{}</style><script>let x</script><h1>Title</h1>\n<p>Body</p></html>')
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  onTestFinished(() => {
    server.closeAllConnections()
    server.close()
  })
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, hits }
}

export const code = (code: string): { name: string; args: object } => ({
  name: 'execute',
  args: { code }
})
/** 모델이 마지막으로 받은 도구의 결과 */
export const resultOf = ({ chats }: World): string => JSON.parse(lastText(chats.at(-1)!)) as string
/** 모델이 받은 지시문 */
export const rulesOf = ({ messages }: Chat): string =>
  messages
    .filter(({ role }) => role === 'system')
    .flatMap(({ content }) =>
      typeof content === 'string'
        ? content
        : (content as { text: string }[]).map(({ text }) => text)
    )
    .join('\n')
/** 모델이 아는 방법으로 그 주소를 읽는다. 코드로 읽는 방법은 앱의 지시문에 적힌 보기다. */
export function reading(chat: Chat, url: string): Reply {
  if (chat.tools.some((tool) => tool.function.name === 'webfetch'))
    return { tools: [{ name: 'webfetch', args: { url, format: 'text' } }] }
  const [, example] = /```js\n([\s\S]+?)\n```/.exec(rulesOf(chat))!
  return { tools: [code(example.replace('https://example.com', url))] }
}
