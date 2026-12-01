// @vitest-environment jsdom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { SWRConfig } from 'swr'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ChatSection } from '@/app/chat/components/ChatSection'
import ChatPageContext from '@/app/chat/components/context'
import { defaultChatPageState } from '@/app/chat/components/state'
import type { ConversationWithMessages } from '@/lib/chat/types'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('react-loader-spinner', () => ({ RotatingLines: () => null }))
vi.mock('@/app/chat/components/Markdown', () => ({
  Markdown: ({ children }: { children: string }) => <div>{children}</div>,
  MemoizedMarkdown: ({ children }: { children: string }) => <div>{children}</div>,
}))
vi.mock('@/app/chat/components/ChatInput', () => ({
  ChatInput: () => <textarea aria-label="Message" />,
}))
vi.mock('@/app/chat/components/AssistantDropdown', () => ({
  AssistantDropdown: () => <button type="button">Assistant settings</button>,
}))

const savedChat: ConversationWithMessages = {
  id: 'old-chat',
  name: 'Saved discussion',
  assistantId: 'former-assistant',
  ownerId: 'user',
  createdAt: '2026-01-01T00:00:00.000Z',
  lastMsgSentAt: null,
  messages: [
    {
      id: 'question',
      conversationId: 'old-chat',
      parent: null,
      role: 'user',
      content: 'An earlier question',
      attachments: [],
      sentAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'answer',
      conversationId: 'old-chat',
      parent: 'question',
      role: 'assistant',
      parts: [{ type: 'text', text: 'The saved answer' }],
      sentAt: '2026-01-01T00:00:01.000Z',
    },
  ],
}

const originalAssistant = { id: savedChat.assistantId, name: 'Former assistant', iconUri: null }
let root: ReturnType<typeof createRoot>
let container: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  HTMLElement.prototype.scrollIntoView = vi.fn()
  container = document.createElement('div')
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
  vi.unstubAllGlobals()
})

const assistantUrl = `/api/me/assistants/${savedChat.assistantId}`

async function openChat(
  assistant: ConversationWithMessages['assistant'],
  liveAssistantAvailable = false
) {
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith('/feedbacks')) return Response.json([])
    if (url !== assistantUrl) throw Error(`Unexpected URL: ${url}`)
    return liveAssistantAvailable
      ? Response.json({
          ...originalAssistant,
          usability: { state: 'usable' },
          supportedMedia: [],
          model: 'test-model',
          tokenLimit: 1024,
        })
      : Response.json({ error: { message: 'Not found' } }, { status: 404 })
  })
  vi.stubGlobal('fetch', fetch)
  await act(async () =>
    root.render(
      <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
        <ChatPageContext.Provider
          value={{
            state: { ...defaultChatPageState, selectedConversation: { ...savedChat, assistant } },
            urlChatId: savedChat.id,
            loadConversation: vi.fn(),
            setSelectedConversation: vi.fn(),
            navigateToChat: vi.fn(),
            getConversationSnapshot: vi.fn(),
            setNewChatAssistantId: vi.fn(),
            sendMessage: vi.fn(),
          }}
        >
          <ChatSection />
        </ChatPageContext.Provider>
      </SWRConfig>
    )
  )
  return fetch
}

test.each([
  { reason: 'deleted', assistant: { ...originalAssistant, deleted: true }, lookup: false },
  {
    reason: 'deleted with a blank name',
    assistant: { ...originalAssistant, name: '', deleted: true },
    lookup: false,
  },
  { reason: 'missing', assistant: null, lookup: false },
  { reason: 'inaccessible', assistant: { ...originalAssistant, deleted: false }, lookup: true },
])('opens the transcript when its assistant is $reason', async ({ assistant, lookup }) => {
  const fetch = await openChat(assistant)
  expect(fetch.mock.calls.some(([url]) => url === assistantUrl)).toBe(lookup)
  expect(container.textContent).toContain('An earlier question')
  expect(container.textContent).toContain('The saved answer')
  expect(container.querySelector('h3')?.textContent).toBe(assistant?.name || 'assistant')
  expect(container.textContent).toContain('chat-assistant-unavailable')
  expect(container.querySelector('[title="copy-to-clipboard"]')).not.toBeNull()
  expect(container.querySelector('[title="try-send-message-again"]')).toBeNull()
  expect(container.querySelector('textarea')).toBeNull()
})

test('allows replies when the assistant is still available', async () => {
  await openChat({ ...originalAssistant, deleted: false }, true)
  expect(container.textContent).toContain('The saved answer')
  expect(container.querySelector('[title="try-send-message-again"]')).not.toBeNull()
  expect(container.querySelector('textarea')).not.toBeNull()
  expect(container.textContent).not.toContain('chat-assistant-unavailable')
})
