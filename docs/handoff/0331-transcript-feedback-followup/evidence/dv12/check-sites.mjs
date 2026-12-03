/** ΔV12 §10 EP-18′·EP-19′ 자리 대조. 저장소 루트에서 Node와 ripgrep으로 실행한다. 인자: errors | markdown (생략하면 둘 다). */
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const cases = JSON.parse(readFileSync(new URL('./site-inventory.json', import.meta.url), 'utf8'))
const arg = process.argv[2]
const group = arg && (Object.hasOwn(cases, arg) ? arg : arg + '′')
if (group && !Object.hasOwn(cases, group)) {
  throw new Error('Expected errors or markdown')
}

function ranges(files) {
  return Object.entries(files)
    .flatMap(([file, lines]) => lines.split(',').map((range) => file + ':' + range))
    .join(',')
}

for (const [name, checks] of Object.entries(cases)) {
  if (group && name !== group) continue
  for (const check of checks) {
    console.log(name + ' / ' + check.name)
    const result = spawnSync(process.execPath, [
      '.agents/skills/handoff-verify/scripts/site_census.mjs',
      '--search', check.search,
      '--sites', ranges(check.sites),
      '--excluded', ranges(check.excluded)
    ], { stdio: 'inherit' })
    if (result.error) throw result.error
    if (result.status !== 0) process.exit(result.status ?? 1)
  }
}
