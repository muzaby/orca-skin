// 오류 보고 계약 표본(0341) — 데이터 호스트가 창에 주는 `AppErrorReport`(`errorDrain` 응답 · `errorReportEvent` 통지).
// 아무것도 import 하지 않는다. 생산(데이터)은 `input` 으로 `reportError` 를 불러 창에 간 보고가 `report` 와 같은지(`id` 는 보고마다 새로
// 만드는 UUID 라 문자열이기만 하면 된다), 소비(창)는 `report` 를 `connectMainErrorReports` 에 넣어 토스트가 맞게 쌓이는지 본다.

export const ERROR_REPORT_SAMPLE = {
  // 창이 `errorDrain` 을 부르기 전에 난 보고 — 보류됐다가 첫 drain 응답으로 간다.
  early: {
    input: {
      event: 'app.uncaught.exception',
      scope: 'app',
      title: 'unexpected',
      message: 'before ready',
      target: { kind: 'page', path: '/plugins' }
    },
    report: {
      id: 'report-early',
      title: 'unexpected',
      detail: 'before ready',
      origin: 'main',
      target: { kind: 'page', path: '/plugins' }
    }
  },
  // 창이 준비된 뒤에 난 보고 — 통지로 곧바로 간다.
  live: {
    input: {
      event: 'app.unhandled.rejection',
      scope: 'app',
      title: 'unexpected',
      message: 'after ready',
      target: { kind: 'settings', tab: 'usage' }
    },
    report: {
      id: 'report-live',
      title: 'unexpected',
      detail: 'after ready',
      origin: 'main',
      target: { kind: 'settings', tab: 'usage' }
    }
  },
  // 창이 닫힌 뒤에 난 보고 — 통지로 가지 않고 보류돼 다음 drain 에 간다. 이동 대상은 없다.
  afterDestroyed: {
    input: {
      event: 'app.unhandled.rejection',
      scope: 'app',
      title: 'unexpected',
      message: 'after destroyed'
    },
    report: {
      id: 'report-destroyed',
      title: 'unexpected',
      detail: 'after destroyed',
      origin: 'main'
    }
  }
} as const
