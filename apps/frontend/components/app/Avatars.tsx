import * as dto from '@/types/dto'
import { Avatar, avatarVariants } from '@/components/ui/avatar'
import { stringToHslColor } from '@/components/ui/LetterAvatar'
import { VariantProps } from 'class-variance-authority'
import { useTranslation } from 'react-i18next'

interface Props extends VariantProps<typeof avatarVariants> {
  assistant: dto.AssistantIdentification
  className?: string
}

export const AssistantAvatar = ({ size, assistant, className }: Props) => {
  const { t } = useTranslation()
  return (
    <Avatar
      size={size}
      className={className}
      url={assistant.iconUri ?? undefined}
      fallback={assistant.name || t('assistant')}
      fallbackColor={stringToHslColor(assistant.id)}
    />
  )
}
