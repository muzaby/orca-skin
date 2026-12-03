cd /home/user/orca-skin
V=docs/handoff/0332-right-panel-global-depth/verify-r6
for b in registered rerun terms; do
  python3 .agents/skills/handoff-verify/scripts/mutate.py $V/$b.jsonl --cwd app --timeout 1200 > $V/$b.result.tsv 2> $V/$b.stderr
done
git status --short app > $V/run.status
