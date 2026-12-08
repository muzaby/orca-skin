#!/usr/bin/env bash
# verify 6 분류용(좌표 아님): check-right-panel 실행 결과의 long-task 행에 hasFrameAttribution 을 건다.
# exit 0 = 모든 long-task 행이 귀속 판정 통과 · 1 = 실패. check-right-panel 자체 exit(AC13 ⚠️ 로 1)는 보지 않는다.
set -u
cd "$(dirname "$0")/../../../../app"
out=$(mktemp)
timeout 300 xvfb-run -a node scripts/check-right-panel.mjs > "$out" 2>/dev/null
node -e '
const fs=require("fs");const r=JSON.parse(fs.readFileSync(process.argv[1],"utf8").trim().split("\n").pop());
import("./scripts/check-right-panel.mjs").then(m=>{const rows=r.records.filter(x=>x.name==="long-task-observation");
const ok=rows.length>0&&rows.every(m.hasFrameAttribution);
console.log("long-task rows",rows.length,"frames",JSON.stringify(rows.map(x=>(x.longAnimationFrame||[]).length)),ok?"ATTR OK":"ATTR FAIL");process.exit(ok?0:1)})' "$out"
