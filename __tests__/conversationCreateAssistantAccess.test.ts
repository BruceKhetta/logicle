import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { Kysely, Migrator, type Migration, PostgresAdapter, SqliteAdapter } from 'kysely'
import { db } from '@/db/database'
import { migrationModules } from '@/db/migrations.generated'
import { SESSION_COOKIE_NAME } from '@/lib/auth/session'
import { createSession } from '@/models/session'
import { createUser } from '@/models/user'
import { createAssistant } from '@/models/assistant'
import { createConversation, getConversationsPage } from '@/models/conversation'
import { saveMessage } from '@/models/message'
import * as dto from '@/types/dto'
import * as conversationsRoute from '@/api/conversations/route'
import * as assistantRoute from '@/api/assistants/[assistantId]/route'
import * as conversationRoute from '@/api/conversations/[conversationId]/route'
import * as messagesRoute from '@/api/conversations/[conversationId]/messages/route'
import * as shareRoute from '@/api/share/[shareId]/route'
import * as chatRunsRoute from '@/api/chat/runs/route'

function getDialectName(client: Kysely<any>) {
  if (client.getExecutor().adapter instanceof SqliteAdapter) return 'sqlite'
  if (client.getExecutor().adapter instanceof PostgresAdapter) return 'postgresql'
  return undefined
}

async function migrateTestDb() {
  const dialectName = getDialectName(db)
  const migrator = new Migrator({
    db,
    provider: {
      getMigrations: async () =>
        Object.fromEntries(
          Object.entries(migrationModules).map(([name, migration]) => [
            name,
            {
              up: async (client: Kysely<any>) => {
                await (
                  migration as { up: (db: Kysely<any>, dialect?: string) => Promise<void> }
                ).up(client, dialectName)
              },
            } satisfies Migration,
          ])
        ),
    },
  })
  const { error } = await migrator.migrateToLatest()
  if (error) throw error
}

async function resetTables() {
  await db.deleteFrom('ConversationSharing').execute()
  await db.deleteFrom('Conversation').execute()
  await db.deleteFrom('AssistantVersion').execute()
  await db.deleteFrom('AssistantSharing').execute()
  await db.deleteFrom('Assistant').execute()
  await db.deleteFrom('Backend').execute()
  await db.deleteFrom('Session').execute()
  await db.deleteFrom('User').execute()
}

async function insertBackend(id: string) {
  await db
    .insertInto('Backend')
    .values({
      id,
      name: `Backend ${id}`,
      providerType: 'openai',
      configuration: '{}',
      provisioned: 0,
    })
    .execute()
}

const makeDraft = (backendId: string): dto.InsertableAssistantDraft => ({
  backendId,
  description: 'desc',
  model: 'gpt-4o-mini',
  name: 'assistant',
  versionName: null,
  systemPrompt: 'You are helpful',
  temperature: 0,
  tokenLimit: 4096,
  reasoning_effort: null,
  contextCompression: null,
  tags: [],
  prompts: [],
  tools: [],
  files: [],
  iconUri: null,
  subAssistants: [],
})

let requesterCookie: string
let requesterId: string
let privateAssistantId: string
let otherOwnerId: string
let ownAssistantId: string

beforeAll(async () => {
  await migrateTestDb()
})

beforeEach(async () => {
  await resetTables()
  await insertBackend('b1')

  const otherOwner = await createUser({
    name: 'Other Owner',
    email: 'convcreate-other@example.com',
    ssoUser: 0,
  })
  const privateAssistant = await createAssistant(makeDraft('b1'), otherOwner.id)
  privateAssistantId = privateAssistant.assistantId
  otherOwnerId = otherOwner.id

  const requester = await createUser({
    name: 'Requester',
    email: 'convcreate-requester@example.com',
    ssoUser: 0,
  })
  requesterId = requester.id
  const requesterSession = await createSession(
    requester.id,
    new Date(Date.now() + 60_000),
    'password',
    null
  )
  requesterCookie = `${SESSION_COOKIE_NAME}=${requesterSession.id}`

  const ownAssistant = await createAssistant(makeDraft('b1'), requester.id)
  ownAssistantId = ownAssistant.assistantId
})

describe('POST /api/conversations', () => {
  test('returns 403 and creates nothing when the assistant is not accessible to the caller', async () => {
    const response = await conversationsRoute.POST(
      new Request('http://localhost/api/conversations', {
        method: 'POST',
        headers: { cookie: requesterCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ assistantId: privateAssistantId, name: 'hijacked' }),
      }),
      { params: Promise.resolve({}) }
    )

    expect(response.status).toBe(403)
    const conversations = await db
      .selectFrom('Conversation')
      .select('id')
      .where('assistantId', '=', privateAssistantId)
      .execute()
    expect(conversations).toHaveLength(0)
  })

  test('creates a conversation when the caller owns the assistant', async () => {
    const response = await conversationsRoute.POST(
      new Request('http://localhost/api/conversations', {
        method: 'POST',
        headers: { cookie: requesterCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ assistantId: ownAssistantId, name: 'my chat' }),
      }),
      { params: Promise.resolve({}) }
    )

    expect(response.status).toBe(201)
    const body = await response.json()
    expect(body.assistantId).toBe(ownAssistantId)
    expect(body.ownerId).toBe(requesterId)
  })
})

describe('GET /api/conversations', () => {
  test('keeps the saved chat and its messages accessible to their owner after assistant deletion', async () => {
    const assistantId = privateAssistantId
    await db
      .insertInto('AssistantSharing')
      .values({ id: 'shared', assistantId, workspaceId: null, provisioned: 0 })
      .execute()
    const ownerSession = await createSession(
      otherOwnerId,
      new Date(Date.now() + 60_000),
      'password',
      null
    )
    const assistantOwnerHeaders = { cookie: `${SESSION_COOKIE_NAME}=${ownerSession.id}` }
    const headers = { cookie: requesterCookie, 'content-type': 'application/json' }
    const conversationsUrl = 'http://localhost/api/conversations'
    const create = () =>
      conversationsRoute.POST(
        new Request(conversationsUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({ assistantId, name: 'Saved chat' }),
        }),
        { params: Promise.resolve({}) }
      )
    const created = await create()
    expect(created.status).toBe(201)
    const { id: conversationId } = await created.json()
    const messages: dto.Message[] = [
      {
        id: 'question',
        role: 'user',
        content: 'My question',
        attachments: [],
        parent: null,
        conversationId,
        sentAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'answer',
        role: 'assistant',
        parts: [{ type: 'text', text: 'Saved reply' }],
        parent: 'question',
        conversationId,
        sentAt: '2026-01-01T00:00:01.000Z',
      },
    ]
    for (const message of messages) await saveMessage(message)
    await db
      .insertInto('ConversationSharing')
      .values({ id: 'saved-share', lastMessageId: 'answer' })
      .execute()

    const deleted = await assistantRoute.DELETE(
      new Request(`http://localhost/api/assistants/${assistantId}`, {
        method: 'DELETE',
        headers: assistantOwnerHeaders,
      }),
      { params: Promise.resolve({ assistantId }) }
    )
    expect(deleted.status).toBe(204)

    const page = await conversationsRoute.GET(new Request(conversationsUrl, { headers }), {
      params: Promise.resolve({}),
    })
    await expect(page.json()).resolves.toMatchObject({
      conversations: [{ id: conversationId, name: 'Saved chat' }],
    })
    const url = `${conversationsUrl}/${conversationId}`
    const params = { params: Promise.resolve({ conversationId }) }
    const detail = await conversationRoute.GET(new Request(url, { headers }), params)
    expect(detail.status).toBe(200)
    await expect(detail.json()).resolves.toMatchObject({
      assistant: { id: assistantId, name: 'assistant', deleted: true },
    })
    const history = await messagesRoute.GET(new Request(`${url}/messages`, { headers }), params)
    await expect(history.json()).resolves.toEqual(expect.arrayContaining(messages))
    const otherReader = new Request(url, { headers: assistantOwnerHeaders })
    expect((await conversationRoute.GET(otherReader, params)).status).toBe(403)
    expect((await messagesRoute.GET(otherReader, params)).status).toBe(403)
    expect((await create()).status).toBe(403)
    const run = await chatRunsRoute.POST(
      new Request('http://localhost/api/chat/runs', {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...messages[0], id: 'new-turn', parent: 'answer' }),
      }),
      { params: Promise.resolve({}) }
    )
    expect(run.status).toBe(403)
    const shared = await shareRoute.GET(
      new Request('http://localhost/api/share/saved-share', { headers: assistantOwnerHeaders }),
      { params: Promise.resolve({ shareId: 'saved-share' }) }
    )
    await expect(shared.json()).resolves.toMatchObject({
      assistantUsability: { state: 'not-usable' },
      messages,
    })
  })

  test('lists and opens old conversations even when the published assistant version is missing', async () => {
    const chat = await createConversation(requesterId, {
      assistantId: ownAssistantId,
      name: 'Old chat',
    })
    await db
      .updateTable('Assistant')
      .set({ deleted: 1, publishedVersionId: null })
      .where('id', '=', ownAssistantId)
      .execute()
    const headers = { cookie: requesterCookie }
    const url = 'http://localhost/api/conversations'
    const page = await conversationsRoute.GET(new Request(url, { headers }), {
      params: Promise.resolve({}),
    })
    await expect(page.json()).resolves.toMatchObject({
      conversations: [{ id: chat.id, assistant: { id: ownAssistantId, name: '', iconUri: null } }],
    })
    const detail = await conversationRoute.GET(new Request(`${url}/${chat.id}`, { headers }), {
      params: Promise.resolve({ conversationId: chat.id }),
    })
    await expect(detail.json()).resolves.toMatchObject({ id: chat.id, assistant: null })
  })

  test('returns a cursor for the next conversation page', async () => {
    const now = Date.now()
    await db
      .insertInto('Conversation')
      .values(
        [0, 1, 2].map((index) => ({
          id: `page-${index}`,
          ownerId: requesterId,
          assistantId: ownAssistantId,
          name: `Conversation ${index}`,
          createdAt: new Date(now - index * 1000).toISOString(),
          lastMsgSentAt: new Date(now - index * 1000).toISOString(),
        }))
      )
      .execute()

    const firstPage = await getConversationsPage({
      ownerId: requesterId,
      limit: 2,
    })
    expect(firstPage.conversations).toHaveLength(2)
    expect(firstPage.nextCursor).toEqual(expect.any(String))

    const response = await conversationsRoute.GET(
      new Request(
        `http://localhost/api/conversations?cursor=${encodeURIComponent(firstPage.nextCursor!)}`,
        { headers: { cookie: requesterCookie } }
      ),
      { params: Promise.resolve({}) }
    )
    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      conversations: [{ id: 'page-2' }],
      nextCursor: null,
    })
  })

  test('rejects malformed cursors', async () => {
    const response = await conversationsRoute.GET(
      new Request('http://localhost/api/conversations?cursor=not-a-cursor', {
        headers: { cookie: requesterCookie },
      }),
      { params: Promise.resolve({}) }
    )

    expect(response.status).toBe(400)
  })
})
