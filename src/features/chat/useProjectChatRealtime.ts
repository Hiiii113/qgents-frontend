import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { chatKeys } from '@/entities/chat'
import { realtimeClient } from '@/shared/api/ws'

export function useProjectChatRealtime(projectId: string) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!projectId) return
    const invalidateTopics = () =>
      void queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) })
    const invalidateDms = () =>
      void queryClient.invalidateQueries({ queryKey: chatKeys.dms(projectId) })

    const unsubFrame = realtimeClient.onFrame((frame) => {
      if (frame.scope !== 'project' || frame.projectId !== projectId) return
      if (frame.type.startsWith('topic.')) {
        invalidateTopics()
        return
      }
      if (frame.type === 'message.created' || frame.type === 'message.updated') {
        invalidateTopics()
        invalidateDms()
      }
    })
    const unsubReconnect = realtimeClient.onReconnect(() => {
      invalidateTopics()
      invalidateDms()
    })
    return () => {
      unsubFrame()
      unsubReconnect()
    }
  }, [projectId, queryClient])
}
