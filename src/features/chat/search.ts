export type ChatTab = 'topics' | 'dms'

export interface ChatSearch {
  topicId?: string
  dm?: string
  tab?: ChatTab
}

export function parseChatSearch(search: Record<string, unknown>): ChatSearch {
  const result: ChatSearch = {}
  if (typeof search.topicId === 'string' && search.topicId.trim()) {
    result.topicId = search.topicId
  }
  if (typeof search.dm === 'string' && search.dm.trim()) {
    result.dm = search.dm
  }
  if (search.tab === 'topics' || search.tab === 'dms') {
    result.tab = search.tab
  }
  return result
}

export function makeChatSearch(input: {
  topicId?: string
  dm?: string
  tab?: ChatTab
}): ChatSearch {
  const result: ChatSearch = {}
  if (input.topicId) result.topicId = input.topicId
  if (input.dm) result.dm = input.dm
  if (input.tab) result.tab = input.tab
  return result
}
