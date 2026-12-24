import type { Message } from '@/entities/chat'

export interface DirectoryMember {
  user_id: string
  display_name: string
  email?: string
  role?: string
}

export interface DirectoryAgent {
  id: string
  name: string
  is_default?: boolean
}

export interface DirectoryIdentity {
  name: string
  email?: string
  isAgent: boolean
}

export function findMember(
  members: readonly DirectoryMember[],
  userId?: string,
): DirectoryMember | undefined {
  if (!userId) return undefined
  return members.find((member) => member.user_id === userId)
}

export function findAgent(
  agents: readonly DirectoryAgent[],
  agentId?: string,
): DirectoryAgent | undefined {
  if (!agentId) return undefined
  return agents.find((agent) => agent.id === agentId)
}

export function resolveSender(
  message: Message,
  members: readonly DirectoryMember[],
  agents: readonly DirectoryAgent[],
): DirectoryIdentity {
  if (message.sender_type === 'agent') {
    const agent = findAgent(agents, message.sender_agent_id)
    return {
      name: agent?.name ?? 'Agent',
      isAgent: true,
    }
  }
  const member = findMember(members, message.sender_user_id)
  return {
    name: member?.display_name ?? member?.email ?? '成员',
    email: member?.email,
    isAgent: false,
  }
}

export function resolvePeerName(
  peerUserId: string | undefined,
  peerAgentId: string | undefined,
  members: readonly DirectoryMember[],
  agents: readonly DirectoryAgent[],
): DirectoryIdentity {
  if (peerAgentId) {
    const agent = findAgent(agents, peerAgentId)
    return { name: agent?.name ?? 'Agent', isAgent: true }
  }
  const member = findMember(members, peerUserId)
  return {
    name: member?.display_name ?? member?.email ?? '私聊',
    email: member?.email,
    isAgent: false,
  }
}
