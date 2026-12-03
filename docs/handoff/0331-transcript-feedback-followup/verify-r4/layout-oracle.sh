#!/bin/bash
export PATH=/tmp/claude-0/-home-user-orca-skin/0197f6b0-feda-43b1-8cc6-091c89c81709/scratchpad/oc/node_modules/opencode-linux-x64/bin:$PATH ORCINUS_ORCA_TEST_OPENCODE_EXE=/tmp/claude-0/-home-user-orca-skin/0197f6b0-feda-43b1-8cc6-091c89c81709/scratchpad/oc/node_modules/opencode-linux-x64/bin/opencode
# check-transcript-history 판정: 실패 행 이름을 stderr로 낸다(출력 보존). red=exit≠0.
log=$(mktemp); timeout 1100 xvfb-run -a node scripts/check-transcript-history.mjs --layout > $log 2>&1; code=$?
echo "exit=$code" >&2; grep -oE '"(name|surface|case)":"[^"]*"[^{}]{0,80}"ok":false' $log | sort | uniq -c | head -20 >&2
grep -iE 'error|fail' $log | grep -v '"ok":true' | head -8 >&2
exit $code
