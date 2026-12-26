import { z } from 'zod'

export const mcpAuthModeSchema = z.enum(['BEARER', 'OAUTH'])
export const mcpCredentialStatusSchema = z.enum(['MISSING', 'CONNECTED', 'REAUTH_REQUIRED'])

export const mcpConnectionSchema = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string(),
  authMode: mcpAuthModeSchema,
  enabled: z.boolean(),
  credentialStatus: mcpCredentialStatusSchema,
  agentIds: z.array(z.string()).default([]),
})

export const mcpOAuthUrlSchema = z.object({
  authorizationUrl: z.string(),
})

export const mcpTestResultSchema = z.object({
  tools: z.array(z.string()).default([]),
})

export type McpAuthMode = z.infer<typeof mcpAuthModeSchema>
export type McpCredentialStatus = z.infer<typeof mcpCredentialStatusSchema>
export type McpConnection = z.infer<typeof mcpConnectionSchema>
export type McpTestResult = z.infer<typeof mcpTestResultSchema>
