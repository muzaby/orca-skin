#!/bin/bash
# check-right-panel 판정(r7): JSON을 읽어 long-task-observation(판정 밖, D-017) 외 ok:false 행이 있거나 기록이 없으면 red.
# verify-r6 판정기는 "name" 바로 뒤 "ok"만 보아 kindWidth-host-clamp처럼 ok가 뒤에 오는 행을 놓친다 — 여기서는 파싱한다.
log=$(mktemp); timeout 1500 xvfb-run -a node scripts/check-right-panel.mjs > $log 2>&1; code=$?
node -e '
const s=require("fs").readFileSync(process.argv[1],"utf8"); const m=s.match(/\{"records".*\}/s)
if(!m){console.error("no records exit="+process.argv[2]);process.exit(2)}
const bad=JSON.parse(m[0]).records.filter(r=>!r.ok&&r.name!=="long-task-observation").map(r=>r.name+(r.reduced?"(R)":""))
console.error("exit="+process.argv[2]+" bad=["+bad.join(" ")+"]"); process.exit(bad.length?1:0)' $log $code
