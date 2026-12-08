// 에이전트 호스트 진입점 (0324 D-034 · §7-F 4c). 셸이 데이터 호스트가 준비된 뒤 `utilityProcess.fork` 로 띄운다.
import { startHostProcess } from '../../../node/app/host-process'
import { AgentBootstrap } from './bootstrap'

startHostProcess('agent-host', (context) => new AgentBootstrap(context))
