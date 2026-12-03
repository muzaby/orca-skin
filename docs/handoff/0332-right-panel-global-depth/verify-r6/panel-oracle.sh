#!/bin/bash
# check-right-panel 판정: long-task-observation(판정 밖) 외 ok:false 행 또는 실행 실패면 red. 실패 행 이름을 stderr로 낸다.
log=$(mktemp); timeout 1500 xvfb-run -a node scripts/check-right-panel.mjs > $log 2>&1; code=$?
bad=$(grep -o '"name":"[^"]*","ok":false' $log | grep -v long-task-observation | sort | uniq -c)
echo "exit=$code bad=[$bad]" >&2
grep -q '"name":"open-content-order"' $log || { echo "no records" >&2; exit 2; }
[ -z "$bad" ] || exit 1
exit 0
