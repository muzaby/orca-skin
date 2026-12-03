#!/bin/bash
# usage: run.sh <wait-file> <wait-marker> <worktree> <spec...>
cd /home/user/orca-skin/docs/handoff/0331-transcript-feedback-followup/verify-r4
w=$1; m=$2; wt=$3; shift 3
until grep -q "$m" "$w" 2>/dev/null; do sleep 20; done
for s in "$@"; do
  timeout 30000 python3 /home/user/orca-skin/.agents/skills/handoff-verify/scripts/mutate.py r7-census/$s.jsonl --cwd /tmp/claude-0/-home-user-orca-skin/0197f6b0-feda-43b1-8cc6-091c89c81709/scratchpad/$wt/app --timeout 900 > r7-census/$s.result.tsv 2> r7-census/$s.stderr
  echo done-$s >> r7-census/$s.stderr
done
