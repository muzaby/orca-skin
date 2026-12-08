#!/usr/bin/env bash
# repeat_under_load.sh — 시간·순서·부하에 기대는 oracle이 "결정적"인지 잰다.
#
# 같은 명령을 부하 없이 N회, CPU 코어 수만큼 바쁜 루프를 띄운 채 N회 돌려 통과(exit 0) 수를 낸다.
# 부하 없는 실행만으로는 경쟁(늦게 오는 이벤트·짧은 대기)이 숨는다 — 0335 D-31: `--frame-canary`가
# 부하 없이 9/9, 부하 아래 1/4였다(setTimeout LoAF 항목이 4프레임 대기 뒤 도착).
#
# 사용(명령의 작업 디렉토리에서):
#   bash .agents/skills/handoff-verify/scripts/repeat_under_load.sh [-n N] [-o DIR] -- <명령...>
#   -n N    조건마다 반복 수(기본 5)
#   -o DIR  실행마다 stdout·stderr를 DIR/{idle,load}-<i>.{out,err}로 남긴다(없으면 버린다)
#
# 출력: 실행마다 `idle|load <i> exit <code> <초>s` 한 줄(stderr), 끝에 `결과 idle k/N · load k/N`(stdout).
# 종료 코드: 0 두 조건 모두 N/N · 1 하나라도 실패 · 2 사용법 오류.
# 바쁜 루프는 끝나거나 중단되면(trap) 정리한다. 다른 무거운 작업과 겹쳐 돌리지 않는다 — 부하 조건이 흐려진다.
set -u

n=5
out=""
while [ $# -gt 0 ]; do
  case "$1" in
    -n) n="${2:-}"; shift 2 ;;
    -o) out="${2:-}"; shift 2 ;;
    --) shift; break ;;
    *) echo "사용법: $0 [-n N] [-o DIR] -- <명령...>" >&2; exit 2 ;;
  esac
done
if [ $# -eq 0 ] || ! [ "$n" -ge 1 ] 2>/dev/null; then
  echo "사용법: $0 [-n N] [-o DIR] -- <명령...>" >&2
  exit 2
fi
[ -n "$out" ] && mkdir -p "$out"

hogs=()
stop_load() {
  for p in "${hogs[@]:-}"; do [ -n "$p" ] && kill "$p" 2>/dev/null; done
  for p in "${hogs[@]:-}"; do [ -n "$p" ] && wait "$p" 2>/dev/null; done
  hogs=()
}
trap 'stop_load' EXIT INT TERM

run_set() {
  local label="$1" pass=0 i code start
  shift
  for i in $(seq 1 "$n"); do
    start=$(date +%s)
    if [ -n "$out" ]; then
      "$@" >"$out/$label-$i.out" 2>"$out/$label-$i.err"
    else
      "$@" >/dev/null 2>&1
    fi
    code=$?
    [ "$code" -eq 0 ] && pass=$((pass + 1))
    echo "$label $i exit $code $(($(date +%s) - start))s" >&2
  done
  echo "$pass"
}

idle_pass=$(run_set idle "$@")

cores=$(nproc 2>/dev/null || echo 2)
for _ in $(seq 1 "$cores"); do
  (while :; do :; done) &
  hogs+=("$!")
done
load_pass=$(run_set load "$@")
stop_load

echo "결과 idle $idle_pass/$n · load $load_pass/$n (바쁜 루프 $cores개)"
[ "$idle_pass" -eq "$n" ] && [ "$load_pass" -eq "$n" ]
