#!/bin/bash
cd /home/user/orca-skin/docs/handoff/0331-transcript-feedback-followup/verify-r4
(cd /tmp/claude-0/-home-user-orca-skin/0197f6b0-feda-43b1-8cc6-091c89c81709/scratchpad/w4/app && bash /home/user/orca-skin/docs/handoff/0331-transcript-feedback-followup/verify-r4/layout-oracle.sh) > r7-layout-base.log 2>&1; echo "base-exit=$?" >> r7-layout-base.log
timeout 9000 python3 /home/user/orca-skin/.agents/skills/handoff-verify/scripts/mutate.py r7-reg-el.jsonl --cwd /tmp/claude-0/-home-user-orca-skin/0197f6b0-feda-43b1-8cc6-091c89c81709/scratchpad/w4/app --timeout 1200 > r7-reg-el.result.tsv 2> r7-reg-el.stderr; echo done-reg-el >> r7-reg-el.stderr
timeout 3000 python3 /home/user/orca-skin/.agents/skills/handoff-verify/scripts/mutate.py r7-reg.jsonl --cwd /tmp/claude-0/-home-user-orca-skin/0197f6b0-feda-43b1-8cc6-091c89c81709/scratchpad/w4/app --timeout 900 > r7-reg.result.tsv 2> r7-reg.stderr; echo done-reg >> r7-reg.stderr
