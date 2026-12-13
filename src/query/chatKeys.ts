export const chatKeys = {
  topics: (projectId: string) => ['chat', 'projects', projectId, 'topics'] as const,
  messages: (projectId: string, topicId: string) =>
    ['chat', 'projects', projectId, 'topics', topicId, 'messages'] as const,
  members: (projectId: string, topicId: string) =>
    ['chat', 'projects', projectId, 'members', topicId] as const,
  conversations: (projectId: string) =>
    ['chat', 'projects', projectId, 'direct-messages'] as const,
  conversationMessages: (projectId: string, conversationId: string) =>
    ['chat', 'projects', projectId, 'direct-messages', conversationId, 'messages'] as const,
  // 创建话题只列出本项目已启用的 Agent，与项目设置共用同一份缓存。
  agents: (projectId: string) => ['projects', projectId, 'agents'] as const,
}
