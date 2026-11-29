# nav-probe — 설계 턴 실측 (0335 ΔV1)

production `Sidebar`·`SessionListView`·`ProjectsScreen`·`ArtifactsView`를 Electron 39에 띄워 실제 휠로 잰다.

- 실행: 이 디렉토리를 `app/scripts/nav-scroll-probe/`로 복사한 뒤 `app/`에서 `node scripts/nav-scroll-probe/run.mjs <electron 바이너리>`.
- 환경 변수: `BISECT`(Sidebar 스타일 변형 목록) · `SURF`(`navStatic`·`navVirtual`·`nav50`) · `POINTER`(1 = 매 휠 전 포인터 이동) · `PAUSE`(1 = hover 멈춤) · `DELTA`(휠 1회 px).
- 출력: `../nav-*.out.jsonl`.
