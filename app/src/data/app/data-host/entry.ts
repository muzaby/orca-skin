// 데이터 호스트 진입점 (0324 D-034 · §7-F 4b). 셸이 `utilityProcess.fork` 로 띄운다.
import { startHostProcess } from '../../../node/app/host-process'
import { DataBootstrap } from './bootstrap'

startHostProcess('data-host', (context) => new DataBootstrap(context))
