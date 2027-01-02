export type DuplicateToolFixtureEvent =
  | {
      type: 'tool.call.started'
      sessionId: string
      messageKey: string
      toolRunId: string
      toolName: string
      args: Record<string, unknown>
    }
  | {
      type: 'tool.call.completed'
      sessionId: string
      messageKey: string
      toolRunId: string
      result: string
      isError: boolean
      messageKeySource: 'owner'
    }

export const duplicateToolResultEvents = (): DuplicateToolFixtureEvent[] => [
  {
    type: 'tool.call.started',
    sessionId: 's1',
    messageKey: 'a:first',
    toolRunId: 'dup',
    toolName: 'Agent',
    args: { description: 'First' }
  },
  {
    type: 'tool.call.started',
    sessionId: 's1',
    messageKey: 'a:second',
    toolRunId: 'dup',
    toolName: 'Agent',
    args: { description: 'Second' }
  },
  {
    type: 'tool.call.completed',
    sessionId: 's1',
    messageKey: 'a:first',
    toolRunId: 'dup',
    result: 'paired output',
    isError: false,
    messageKeySource: 'owner'
  }
]
