import { db } from 'db/database'
import * as dto from '@/types/dto'
import { nanoid } from 'nanoid'
import { sql } from 'kysely'
import { dtoMessageFromDbMessage } from './utils'
import { parseContextCompression } from './assistant'

type ConversationCursor = {
  sortKey: string
  id: string
}

const conversationSortKey = sql<string>`coalesce("Conversation"."lastMsgSentAt", "Conversation"."createdAt")`

export const encodeConversationCursor = (cursor: ConversationCursor) =>
  Buffer.from(JSON.stringify(cursor)).toString('base64url')

export const decodeConversationCursor = (value: string): ConversationCursor | undefined => {
  try {
    const parsed = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8')
    ) as Partial<ConversationCursor>
    if (typeof parsed.sortKey !== 'string' || typeof parsed.id !== 'string') {
      return undefined
    }
    return { sortKey: parsed.sortKey, id: parsed.id }
  } catch {
    return undefined
  }
}

export const createConversation = async (
  ownerId: string,
  conversation: dto.InsertableConversation
) => {
  const id = nanoid()
  await db
    .insertInto('Conversation')
    .values({
      ...conversation,
      ownerId,
      createdAt: new Date().toISOString(),
      id: id,
    })
    .executeTakeFirstOrThrow()
  const createdConversation = await getConversation(id)
  if (!createdConversation) {
    throw new Error('Failed creating conversation')
  }
  return createdConversation
}

export const updateConversation = async (
  conversationId: string,
  conversation: Partial<dto.Conversation>
): Promise<boolean> => {
  const result = await db
    .updateTable('Conversation')
    .set({ ...conversation })
    .where('id', '=', conversationId)
    .executeTakeFirst()
  return Number(result.numChangedRows) === 1
}

export const getConversation = async (
  conversationId: dto.Conversation['id']
): Promise<dto.Conversation | undefined> => {
  return await db
    .selectFrom('Conversation')
    .selectAll()
    .where('id', '=', conversationId)
    .executeTakeFirst()
}

// History uses the saved conversation even when the assistant or its published version is gone.
const conversationHistoryQuery = () =>
  db
    .selectFrom('Conversation')
    .leftJoin('Assistant', 'Assistant.id', 'Conversation.assistantId')
    .leftJoin('AssistantVersion', 'AssistantVersion.id', 'Assistant.publishedVersionId')
    .selectAll('Conversation')
    .select([
      'AssistantVersion.name as assistantName',
      'AssistantVersion.imageId as assistantImageId',
    ])

function withAssistantIdentity<
  T extends dto.Conversation & { assistantName: string | null; assistantImageId: string | null },
>({ assistantName, assistantImageId, ...conversation }: T) {
  return {
    ...conversation,
    assistant: {
      id: conversation.assistantId,
      name: assistantName ?? '',
      iconUri: assistantImageId ? `/api/images/${assistantImageId}` : null,
    },
  }
}

export const getConversationDetail = async (
  id: string
): Promise<dto.ConversationDetail | undefined> => {
  const row = await conversationHistoryQuery()
    .select('Assistant.deleted as assistantDeleted')
    .where('Conversation.id', '=', id)
    .executeTakeFirst()
  if (!row) return undefined
  const { assistantDeleted, ...history } = row
  const { assistant, ...conversation } = withAssistantIdentity(history)
  return {
    ...conversation,
    assistant:
      row.assistantName === null ? null : { ...assistant, deleted: assistantDeleted === 1 },
  }
}

export const getConversationWithBackendAssistant = async (
  conversationId: dto.Conversation['id']
) => {
  const row = await db
    .selectFrom('Conversation')
    .innerJoin('Assistant', (join) => join.onRef('Assistant.id', '=', 'Conversation.assistantId'))
    .innerJoin('AssistantVersion', (join) =>
      join.onRef('AssistantVersion.id', '=', 'Assistant.publishedVersionId')
    )
    .innerJoin('Backend', (join) => join.onRef('Backend.id', '=', 'AssistantVersion.backendId'))
    .selectAll('Conversation')
    .select([
      'AssistantVersion.id as assistantVersionId',
      'AssistantVersion.systemPrompt as assistantSystemPrompt',
      'AssistantVersion.tokenLimit as assistantTokenLimit',
      'AssistantVersion.model as assistantModel',
      'AssistantVersion.temperature as assistantTemperature',
      'AssistantVersion.reasoning_effort as assistantReasoningEffort',
      'AssistantVersion.contextCompression as assistantContextCompression',
      'Assistant.deleted as assistantDeleted',
      'Backend.id as backendId',
      'Backend.provisioned as backendProvisioned',
      'Backend.providerType as backendProviderType',
      'Backend.configuration as backendConfiguration',
    ])
    .where('Conversation.id', '=', conversationId)
    .executeTakeFirst()
  if (!row) {
    return undefined
  }
  const {
    assistantVersionId,
    assistantSystemPrompt,
    assistantTokenLimit,
    assistantModel,
    assistantTemperature,
    assistantReasoningEffort,
    assistantContextCompression,
    assistantDeleted,
    backendId,
    backendProvisioned,
    backendProviderType,
    backendConfiguration,
    ...rest
  } = row

  return {
    conversation: rest,
    assistant: {
      assistantId: rest.assistantId,
      assistantVersionId: assistantVersionId,
      systemPrompt: assistantSystemPrompt,
      tokenLimit: assistantTokenLimit,
      model: assistantModel,
      temperature: assistantTemperature,
      reasoning_effort: assistantReasoningEffort,
      contextCompression: parseContextCompression(assistantContextCompression),
      deleted: assistantDeleted,
    },
    backend: {
      id: backendId,
      providerType: backendProviderType,
      configuration: backendConfiguration,
      provisioned: backendProvisioned,
    },
  }
}

export const getLastSentMessage = async (conversationId: dto.Conversation['id']) => {
  return await db
    .selectFrom('Message')
    .selectAll()
    .orderBy('sentAt', 'desc')
    .where('conversationId', '=', conversationId)
    .limit(1)
    .executeTakeFirst()
}

export const getConversationMessage = async (messageId: string) => {
  const msg = await db
    .selectFrom('Message')
    .selectAll()
    .where('id', '=', messageId)
    .executeTakeFirst()
  return msg && dtoMessageFromDbMessage(msg)
}

export const getConversationMessages = async (conversationId: dto.Conversation['id']) => {
  const msgs = await db
    .selectFrom('Message')
    .selectAll()
    .where('conversationId', '=', conversationId)
    .execute()
  return msgs.map(dtoMessageFromDbMessage)
}

export const getConversationsMessages = async (conversationIds: dto.Conversation['id'][]) => {
  if (conversationIds.length === 0) return []
  const msgs = await db
    .selectFrom('Message')
    .selectAll()
    .where('conversationId', 'in', conversationIds)
    .execute()
  return msgs.map(dtoMessageFromDbMessage)
}

export const getConversations = async (ownerId: string) => {
  return await db
    .selectFrom('Conversation')
    .selectAll()
    .where('ownerId', '=', ownerId)
    .orderBy('Conversation.createdAt desc')
    .execute()
}

export const getMostRecentConversation = async (ownerId: string) => {
  return await db
    .selectFrom('Conversation')
    .selectAll()
    .where('lastMsgSentAt', 'is not', null)
    .where('ownerId', '=', ownerId)
    .orderBy('lastMsgSentAt', 'desc')
    .limit(1)
    .select('assistantId')
    .executeTakeFirst()
}

const conversationsWithFolderQuery = () =>
  conversationHistoryQuery()
    .leftJoin(
      'ConversationFolderMembership',
      'ConversationFolderMembership.conversationId',
      'Conversation.id'
    )
    .select('ConversationFolderMembership.folderId')

export const getConversationsWithFolder = async ({
  ownerId,
  limit,
  folderId,
}: {
  ownerId?: string
  limit?: number
  folderId?: string
}): Promise<dto.ConversationWithFolder[]> => {
  let query = conversationsWithFolderQuery()
  if (ownerId) {
    query = query.where('Conversation.ownerId', '=', ownerId)
  }
  if (folderId) {
    query = query.where('ConversationFolderMembership.folderId', '=', folderId)
  }

  query = query.orderBy('lastMsgSentAt')
  if (limit) {
    query = query.limit(limit)
  }
  const result = await query.execute()
  return result.map(withAssistantIdentity)
}

export const getConversationsPage = async ({
  ownerId,
  cursor,
  limit,
}: {
  ownerId: string
  cursor?: string
  limit: number
}): Promise<dto.ConversationPage> => {
  let query = conversationsWithFolderQuery()
    .select(conversationSortKey.as('conversationSortKey'))
    .where('Conversation.ownerId', '=', ownerId)

  const decodedCursor = cursor ? decodeConversationCursor(cursor) : undefined
  if (decodedCursor) {
    query = query.where(
      sql<boolean>`(${conversationSortKey} < ${decodedCursor.sortKey}) OR (${conversationSortKey} = ${decodedCursor.sortKey} AND "Conversation"."id" < ${decodedCursor.id})`
    )
  }

  const result = await query
    .orderBy(conversationSortKey, 'desc')
    .orderBy('Conversation.id', 'desc')
    .limit(limit + 1)
    .execute()

  const hasMore = result.length > limit
  const page = result.slice(0, limit)
  const conversations = page.map(({ conversationSortKey: _sortKey, ...row }) =>
    withAssistantIdentity(row)
  )

  const lastConversation = page.at(-1)
  return {
    conversations,
    nextCursor:
      hasMore && lastConversation
        ? encodeConversationCursor({
            sortKey: String(lastConversation.conversationSortKey),
            id: lastConversation.id,
          })
        : null,
  }
}

export const deleteConversation = async (id: string) => {
  return await db.deleteFrom('Conversation').where('id', '=', id).execute()
}
