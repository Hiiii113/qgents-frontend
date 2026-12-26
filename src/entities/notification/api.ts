import { z } from 'zod'
import { apiRequest, apiRequestVoid } from '@/shared/api/http'
import { notificationSchema } from './schemas'

export const notificationApi = {
  list(signal?: AbortSignal) {
    return apiRequest('/notifications', z.array(notificationSchema), { signal })
  },

  markRead(notificationId: string) {
    return apiRequestVoid(`/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'POST',
    })
  },

  markAllRead() {
    return apiRequestVoid('/notifications/read-all', {
      method: 'POST',
    })
  },
}
