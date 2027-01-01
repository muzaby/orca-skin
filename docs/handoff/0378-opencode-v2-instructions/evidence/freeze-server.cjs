// 실제 앱 시험을 한 번 돌리며 OpenCode 서버를 무작위 순간에 한 번 얼렸다 푼다(Linux). 0377의 참조 구현까지 붙인 트리의 app에서 돌린다.
//   node <이 파일> <얼릴 초> <서버가 뜬 뒤 얼리는 가장 늦은 때(초)> <시험 이름> <결과 파일의 앞부분>
//   예: node ../docs/handoff/0378-opencode-v2-instructions/evidence/freeze-server.cjs 6 3.5 '백그라운드 명령은 계속 돌고' /tmp/freeze-1
// 얼린 때와 시험의 출력을 <앞부분>.txt에 남긴다. 이벤트(<앞부분>.events)는 measure-requests.patch의 계측을 붙였을 때만 남는다.
const { spawn } = require('node:child_process'), fs = require('node:fs')
const [, , hold, latest, name, out] = process.argv
const began = Date.now(), log = []
const child = spawn(process.execPath, ['scripts/opencode-cli.mjs', 'scripts/e2e/opencode-v2-hosts-lifecycle.cli.integration.test.ts', '-t', name], { env: { ...process.env, NO_COLOR: '1', EVENTS: out + '.events' } })
let text = ''; child.stdout.on('data', (d) => (text += d)); child.stderr.on('data', (d) => (text += d))
const stat = (pid) => { try { const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8'); return s.slice(s.lastIndexOf(')') + 2).split(' ') } catch { return null } }
const within = (pid) => { for (let p = pid; p > 1; ) { if (p === child.pid) return true; const s = stat(p); if (!s) return false; p = Number(s[1]) } return false }
const seen = new Set()
const timer = setInterval(() => {
  for (const pid of fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n)).map(Number)) {
    if (seen.has(pid)) continue
    let cmd = ''; try { cmd = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0').join(' ') } catch { continue }
    if (!/opencode\S* serve --stdio/.test(cmd) || !within(pid)) continue
    seen.add(pid)
    const wait = Math.random() * latest * 1000
    setTimeout(() => {
      try { process.kill(pid, 'SIGSTOP') } catch { return }
      log.push(`freeze ${pid} at +${Math.round(wait)}ms ${new Date().toISOString()}`)
      setTimeout(() => { try { process.kill(pid, 'SIGCONT') } catch {} ; log.push(`thaw ${pid} ${new Date().toISOString()}`) }, hold * 1000)
    }, wait)
  }
}, 20)
child.on('exit', (code) => { clearInterval(timer); fs.writeFileSync(out + '.txt', log.join('\n') + '\n' + text); console.log(code === 0 ? 'ok' : 'failed', out.split('/').pop(), log.filter((l) => l.startsWith('freeze')).map((l) => l.split(' ')[3]).join(' '), `${Math.round((Date.now() - began) / 1000)}s`); process.exit(0) })
