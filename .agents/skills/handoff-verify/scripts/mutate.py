#!/usr/bin/env python3
"""mutate.py — 고장 내 보기(mutation) 하네스. handoff-impl의 열거 sweep과 handoff-verify의 고장 이력이 같이 쓴다.

spec 파일(JSONL, 한 줄에 고장 하나)을 순서대로 적용한다: 파일을 고친다 → oracle 명령을 돌린다 → 원문으로 되돌린다.
결과는 TSV(`id · 결과 · exit · 요약 · 초`)로 stdout에 낸다. 판정(잡음/못 잡음/동치)은 사람이 결과를 보고 고장 이력에 적는다.

spec 한 줄의 키:
  id      고장 ID (고장 이력 표의 ID와 같게)
  file    --cwd 기준 경로
  old     바꿀 원문. 정확히 일치해야 한다(공백·줄바꿈 포함)
  new     바꿀 문자열("" = 제거)
  oracle  실행할 셸 명령(--cwd에서 실행). 예: "node --test scripts/x.test.mjs", "./node_modules/.bin/vitest run src/a.test.ts"
  occ     (선택) old가 여러 번 나오면 몇 번째(0부터)를 바꿀지. 없고 여러 번 나오면 SKIP
  mode    (선택) replace(기본) · append(파일 끝에 new 추가, old 무시) · replace_last(마지막 출현을 바꿈)
  expect  (선택) "red" 또는 "green". 적으면 결과 열에 기대 일치 여부를 붙인다(역변이·대조 입력은 green)

시간 상한(2026-12-03 사용자 결정 — `docs/handoff/AGENTS.md §고장 내 보기`):
  변이를 심기 전에 서로 다른 oracle을 변이 없이 한 번씩 돌려(기준 실행) 시간을 잰다.
  - 기준이 red인 oracle의 행은 SKIP — 변이 없이도 red라 아무것도 재지 못한다.
  - 기준이 --row-cap(10초)을 넘는 oracle의 행은 SKIP — 단일 테스트 파일이나 `-t`로 좁힌다.
  - 기준 실행 + 남은 행의 기준 시간 합이 --budget(900초)을 넘으면 변이를 하나도 심지 않고 끝낸다.
  - 실행 중 누적 시간이 --budget을 넘으면 남은 행을 SKIP한다.
  - 한 행이 --timeout을 넘으면 oracle의 프로세스 그룹째 끝내고 결과를 `timeout`으로 적는다.
  상한 때문에 돌지 않은 행이 있으면 exit 3이다. 상한을 바꾸는 것은 사용자 결정이다.

사용:
  python3 .agents/skills/handoff-verify/scripts/mutate.py <spec.jsonl> --cwd app [--estimate] [--dry-run]

주의:
  - 깨끗한 작업 트리에서 돌리고, 끝나면 `git status`로 원복을 확인한다. kill -9로 끝나면 마지막 파일이 고친 채로 남을 수 있다
    (SIGTERM·SIGINT·SIGHUP은 원복하고 끝난다).
  - oracle은 exit 0 = green, 그 밖 = red로 읽는다. 게이트가 위반을 exit 0으로 내는 도구라면 oracle 명령에서 판정을 exit code로 바꿔 준다.
  - `timeout` 행은 기준이 상한 안에서 끝난 oracle이 변이 뒤 멈춘 것이다. 멈춘 이유(무한 반복 등)를 읽고 잡음으로 셀지 정한다.
"""
import argparse
import hashlib
import json
import os
import re
import signal
import subprocess
import sys
import time


def summarize(out: str) -> str:
    """흔한 테스트 러너 출력에서 한 줄 요약을 뽑는다. 못 찾으면 마지막 비어 있지 않은 줄."""
    m = re.findall(r"^# fail (\d+)", out, re.M)
    if m:
        names = re.findall(r"^\s*not ok \d+ - (.*)$", out, re.M)
        tail = f" · {'; '.join(names[:3])[:160]}" if names else ""
        return f"node --test fail {m[-1]}{tail}"
    m = re.findall(r"Tests\s+([^\n]*?(?:failed|passed)[^\n]*)", out)
    if m:
        return f"vitest {m[-1].strip()}"
    lines = [line.strip() for line in out.splitlines() if line.strip()]
    return lines[-1][:200] if lines else "(출력 없음)"


def apply(orig: str, spec: dict):
    mode = spec.get("mode", "replace")
    if mode == "append":
        return orig + "\n" + spec["new"] + "\n", None
    old = spec["old"]
    count = orig.count(old)
    if count == 0:
        return None, "old 원문 없음"
    if mode == "replace_last":
        idx = orig.rindex(old)
    else:
        occ = spec.get("occ")
        if count > 1 and occ is None:
            return None, f"old가 {count}회 나옴 — occ 지정 필요"
        idx = -1
        for _ in range((occ or 0) + 1):
            idx = orig.index(old, idx + 1)
    return orig[:idx] + spec["new"] + orig[idx + len(old):], None


def kill_group(proc: subprocess.Popen) -> None:
    """oracle이 띄운 프로세스 그룹 전체를 끝낸다 — 셸만 끝내면 테스트 러너 워커가 남는다."""
    try:
        os.killpg(proc.pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError):
        pass


def run_oracle(command: str, cwd: str, timeout: float):
    """(exit 또는 "timeout", 출력, 초). oracle은 새 세션에서 돌고, 끝나면 그룹에 남은 프로세스도 끝낸다."""
    start = time.monotonic()
    proc = subprocess.Popen(command, cwd=cwd, shell=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            text=True, start_new_session=True)
    try:
        out, _ = proc.communicate(timeout=timeout)
        code = proc.returncode
    except subprocess.TimeoutExpired:
        kill_group(proc)
        out, _ = proc.communicate()
        code = "timeout"
    finally:
        kill_group(proc)
    return code, out or "", time.monotonic() - start


def interrupt(signum, _frame):
    raise KeyboardInterrupt(f"signal {signum}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("spec")
    parser.add_argument("--cwd", default=".")
    parser.add_argument("--timeout", type=float, default=30, help="한 행의 강제 종료 시간(초)")
    parser.add_argument("--row-cap", type=float, default=10, help="oracle 기준 실행 상한(초)")
    parser.add_argument("--budget", type=float, default=900, help="spec 전체 직렬 시간 상한(초)")
    parser.add_argument("--estimate", action="store_true", help="기준 실행만 하고 예상 시간을 낸다")
    parser.add_argument("--dry-run", action="store_true", help="원문 일치만 확인하고 아무것도 바꾸지 않는다")
    args = parser.parse_args()
    for signum in (signal.SIGTERM, signal.SIGHUP):
        signal.signal(signum, interrupt)

    specs = []
    with open(args.spec, encoding="utf8") as handle:
        for number, line in enumerate(handle, 1):
            if line.strip() and not line.lstrip().startswith("//"):
                try:
                    specs.append(json.loads(line))
                except json.JSONDecodeError as error:
                    print(f"spec {number}행 JSON 오류: {error}", file=sys.stderr)
                    return 2

    started = time.monotonic()
    baseline = {}
    if not args.dry_run:
        for oracle in dict.fromkeys(spec["oracle"] for spec in specs):
            code, _, secs = run_oracle(oracle, args.cwd, args.timeout)
            baseline[oracle] = (code, secs)
            print(f"# 기준 {secs:.1f}초 exit {code} · {oracle}", file=sys.stderr, flush=True)

    def blocked(spec):
        if args.dry_run:
            return None
        code, secs = baseline[spec["oracle"]]
        if code != 0:
            return f"기준 {code} — oracle이 변이 없이 green이 아니다"
        if secs > args.row_cap:
            return f"기준 {secs:.1f}초 > 상한 {args.row_cap:g}초 — 단일 테스트 파일·-t로 좁힌다"
        return None

    estimate = (time.monotonic() - started) + sum(
        baseline[spec["oracle"]][1] for spec in specs if not args.dry_run and blocked(spec) is None)
    capped = any(blocked(spec) for spec in specs)
    if not args.dry_run:
        print(f"# 예상 직렬 {estimate:.0f}초(기준 실행 포함) · 예산 {args.budget:g}초", file=sys.stderr, flush=True)
        if args.estimate:
            return 3 if capped or estimate > args.budget else 0
        if estimate > args.budget:
            print("# 예산 초과 — 변이를 심지 않았다. 목록·oracle을 좁히거나 handoff를 나눈다(PLAN_GAP)", file=sys.stderr)
            return 3

    touched = {}
    print("id\t결과\texit\t요약\t초")
    try:
        for spec in specs:
            reason = blocked(spec)
            if reason is None and not args.dry_run and time.monotonic() - started > args.budget:
                reason = "예산 초과 — 남은 행"
            if reason:
                capped = True
                print(f"{spec['id']}\tSKIP\t-\t{reason}\t-", flush=True)
                continue
            path = os.path.join(args.cwd, spec["file"])
            with open(path, encoding="utf8") as handle:
                orig = handle.read()
            touched.setdefault(path, hashlib.sha256(orig.encode()).hexdigest())
            mutated, problem = apply(orig, spec)
            if problem:
                print(f"{spec['id']}\tSKIP\t-\t{problem}\t-", flush=True)
                continue
            if args.dry_run:
                print(f"{spec['id']}\tOK(dry-run)\t-\t적용 가능\t-", flush=True)
                continue
            try:
                with open(path, "w", encoding="utf8") as handle:
                    handle.write(mutated)
                code, out, secs = run_oracle(spec["oracle"], args.cwd, args.timeout)
            finally:
                with open(path, "w", encoding="utf8") as handle:
                    handle.write(orig)
            verdict = "timeout" if code == "timeout" else "green" if code == 0 else "red"
            if spec.get("expect") and verdict != "timeout":
                verdict += " (기대 일치)" if verdict == spec["expect"] else f" (기대 {spec['expect']})"
            print(f"{spec['id']}\t{verdict}\t{code}\t{summarize(out)}\t{secs:.1f}", flush=True)
    except KeyboardInterrupt as error:
        print(f"# 중단({error}) — 고친 파일은 원복했다", file=sys.stderr)
        capped = True

    restored = all(
        hashlib.sha256(open(p, encoding="utf8").read().encode()).hexdigest() == digest
        for p, digest in touched.items()
    )
    print(f"# 원복 확인: {'모든 파일 원문 그대로' if restored else '원문과 다른 파일 있음 — git status 확인'}"
          f" · 실제 직렬 {time.monotonic() - started:.0f}초", file=sys.stderr)
    if not restored:
        return 1
    return 3 if capped else 0


if __name__ == "__main__":
    sys.exit(main())
