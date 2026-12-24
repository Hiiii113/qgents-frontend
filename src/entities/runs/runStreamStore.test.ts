import { beforeEach, describe, expect, it } from 'vitest'
import { useRunStreamStore } from './runStreamStore'

describe('useRunStreamStore', () => {
  beforeEach(() => {
    useRunStreamStore.getState().reset()
  })

  it('tracks live run deltas, tool start/finish, and terminal transitions isolated by runId', () => {
    const store = useRunStreamStore.getState()

    store.registerTriggeredRuns({
      projectId: 'p1',
      conversationType: 'topic',
      conversationId: 't1',
      triggerMessageId: 'm1',
      runs: [{ runId: 'r1', agentId: 'a1' }],
    })

    store.handleRunEvent({
      type: 'run.started',
      project_id: 'p1',
      conversation_type: 'topic',
      conversation_id: 't1',
      payload: { run_id: 'r1', agent_id: 'a1', status: 'running' },
    })
    store.handleRunEvent({
      type: 'run.delta',
      project_id: 'p1',
      conversation_type: 'topic',
      conversation_id: 't1',
      payload: { run_id: 'r1', agent_id: 'a1', content: '', reasoning_content: 'Step 1. ' },
    })
    store.handleRunEvent({
      type: 'run.delta',
      project_id: 'p1',
      conversation_type: 'topic',
      conversation_id: 't1',
      payload: { run_id: 'r1', agent_id: 'a1', content: 'Hello ', reasoning_content: 'Step 2.' },
    })
    store.handleRunEvent({
      type: 'run.tool_start',
      project_id: 'p1',
      conversation_type: 'topic',
      conversation_id: 't1',
      payload: {
        run_id: 'r1',
        agent_id: 'a1',
        call_id: 'c1',
        tool_name: 'read_file',
        arguments: '{"path":"README.md"}',
      },
    })
    store.handleRunEvent({
      type: 'run.tool_finish',
      project_id: 'p1',
      conversation_type: 'topic',
      conversation_id: 't1',
      payload: {
        run_id: 'r1',
        agent_id: 'a1',
        call_id: 'c1',
        tool_name: 'read_file',
        is_error: false,
        duration_ms: 42,
      },
    })
    store.handleRunEvent({
      type: 'run.completed',
      project_id: 'p1',
      conversation_type: 'topic',
      conversation_id: 't1',
      payload: {
        run_id: 'r1',
        agent_id: 'a1',
        status: 'completed',
        reply_message_id: 'm2',
        final_content: 'Hello world',
      },
    })

    const run = useRunStreamStore.getState().runs.r1
    expect(run).toBeDefined()
    expect(run?.status).toBe('completed')
    expect(run?.triggerMessageId).toBe('m1')
    expect(run?.reasoningContent).toBe('Step 1. Step 2.')
    expect(run?.content).toBe('Hello world')
    expect(run?.replyMessageId).toBe('m2')
    expect(run?.tools).toHaveLength(1)
    expect(run?.tools[0]).toMatchObject({
      callId: 'c1',
      toolName: 'read_file',
      arguments: '{"path":"README.md"}',
      status: 'done',
      isError: false,
      durationMs: 42,
    })

    useRunStreamStore.getState().reset()
    expect(useRunStreamStore.getState().runs).toEqual({})
  })
})
