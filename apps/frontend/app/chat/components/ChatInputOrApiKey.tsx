'use client'

import type { MutableRefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { ChatApiKeyPanel } from './ChatApiKeyPanel'
import { ChatInput } from './ChatInput'
import * as dto from '@/types/dto'

export const UnavailableAssistantNotice = () => {
  const { t } = useTranslation()
  return (
    <p role="status" className="px-4 py-3 text-center text-sm text-muted-foreground">
      {t('chat-assistant-unavailable')}
    </p>
  )
}

interface Props {
  assistant: dto.AssistantIdentification & {
    usability: dto.AssistantUsability
  }
  chatInput: string
  setChatInput: (chatInput: string) => void
  supportedMedia: string[]
  modelId?: string
  userMessageCount?: number
  draftAssistantForEstimate?: dto.AssistantDraft
  draftMessagesForEstimate?: dto.Message[]
  initialServerContextTokens?: number
  onServerContextTokensChange?: (tokens: number) => void
  conversationId?: string
  targetMessageId?: string
  tokenLimit?: number
  disabled?: boolean
  disabledMsg?: string
  locked?: boolean
  autoFocus?: boolean
  onSend: (params: { content: string; attachments: dto.Attachment[] }) => void
  textAreaRef?: MutableRefObject<HTMLTextAreaElement | null>
}

export const ChatInputOrApiKey = ({
  assistant,
  chatInput,
  setChatInput,
  supportedMedia,
  modelId,
  userMessageCount,
  draftAssistantForEstimate,
  draftMessagesForEstimate,
  initialServerContextTokens,
  onServerContextTokensChange,
  conversationId,
  targetMessageId,
  tokenLimit,
  disabled,
  disabledMsg,
  locked,
  autoFocus,
  onSend,
  textAreaRef,
}: Props) => {
  if (assistant.usability.state === 'not-usable') return <UnavailableAssistantNotice />
  if (assistant.usability.state === 'need-api-key') {
    return (
      <ChatApiKeyPanel
        backendId={assistant.usability.backendId}
        backendName={assistant.usability.backendName}
        assistantId={assistant.id}
      />
    )
  }
  return (
    <ChatInput
      chatInput={chatInput}
      setChatInput={setChatInput}
      supportedMedia={supportedMedia}
      modelId={modelId}
      assistantId={assistant.id}
      userMessageCount={userMessageCount}
      draftAssistantForEstimate={draftAssistantForEstimate}
      draftMessagesForEstimate={draftMessagesForEstimate}
      initialServerContextTokens={initialServerContextTokens}
      onServerContextTokensChange={onServerContextTokensChange}
      conversationId={conversationId}
      targetMessageId={targetMessageId}
      tokenLimit={tokenLimit}
      disabled={disabled}
      disabledMsg={disabledMsg}
      locked={locked}
      autoFocus={autoFocus}
      onSend={onSend}
      textAreaRef={textAreaRef}
    />
  )
}
