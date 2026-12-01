import { db } from '@/db/database'
import { errorSpec, notFound, ok, operation, responseSpec } from '@/lib/routes'
import { getConversationMessages } from '@/models/conversation'
import { extractLinearConversation } from '@/lib/chat/conversationUtils'
import { sharedConversationSchema, type AssistantUsability } from '@/types/dto'
import { canUserAccessAssistant } from '@/models/assistant'
import { listUserSecretStatuses } from '@/models/userSecrets'
import { isUserProvidedApiKey, USER_SECRET_TYPE } from '@/lib/userSecrets/constants'

export const GET = operation({
  name: 'Get shared conversation',
  description: 'Fetch a shared conversation preview.',
  authentication: 'user',
  responses: [responseSpec(200, sharedConversationSchema), errorSpec(404)] as const,
  implementation: async ({ params, session }) => {
    const conversation = await db
      .selectFrom('ConversationSharing')
      .innerJoin('Message as LastMessage', (join) =>
        join.onRef('LastMessage.id', '=', 'ConversationSharing.lastMessageId')
      )
      .innerJoin('Conversation', (join) =>
        join.onRef('Conversation.id', '=', 'LastMessage.conversationId')
      )
      .leftJoin('Assistant', (join) => join.onRef('Assistant.id', '=', 'Conversation.assistantId'))
      .leftJoin('AssistantVersion', (join) =>
        join.onRef('AssistantVersion.id', '=', 'Assistant.publishedVersionId')
      )
      .leftJoin('Backend', (join) => join.onRef('Backend.id', '=', 'AssistantVersion.backendId'))
      .where('ConversationSharing.id', '=', params.shareId)
      .select([
        'AssistantVersion.imageId',
        'AssistantVersion.name as assistantName',
        'Backend.id as backendId',
        'Backend.name as backendName',
        'Backend.configuration as backendConfiguration',
        'LastMessage.conversationId',
        'Conversation.assistantId',
        'Conversation.name as title',
        'lastMessageId',
      ])
      .executeTakeFirst()
    if (!conversation) {
      return notFound(`No shared conversation with id ${params.shareId}`)
    }
    const messages = await getConversationMessages(conversation.conversationId)
    const linear = extractLinearConversation(
      messages,
      messages.find((m) => m.id === conversation.lastMessageId)!
    )
    let usability: AssistantUsability = { state: 'usable' }
    if (
      !conversation.backendId ||
      !(await canUserAccessAssistant(session.userId, conversation.assistantId))
    ) {
      usability = { state: 'not-usable', constraint: 'chat-assistant-unavailable' }
    } else {
      try {
        const config = JSON.parse(conversation.backendConfiguration ?? '{}')
        if (isUserProvidedApiKey(config.apiKey)) {
          const statuses = await listUserSecretStatuses(session.userId, USER_SECRET_TYPE)
          if (!statuses.some((s) => s.context === conversation.backendId && s.readable)) {
            usability = {
              state: 'need-api-key',
              backendId: conversation.backendId,
              backendName: conversation.backendName ?? conversation.backendId,
            }
          }
        }
      } catch {
        usability = { state: 'usable' }
      }
    }
    return ok({
      title: conversation.title,
      assistant: {
        id: conversation.assistantId,
        iconUri: conversation.imageId ? `/api/images/${conversation.imageId}` : null,
        name: conversation.assistantName ?? '',
      },
      assistantUsability: usability,
      messages: linear,
    })
  },
})
