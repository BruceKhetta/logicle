'use client'
import { useUserProfile } from '@/components/providers/userProfileContext'
import { useForm } from 'react-hook-form'
import { Form, FormField, FormItem, FormLabel } from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { put } from '@/lib/fetch'
import { mutate } from 'swr'
import toast from 'react-hot-toast'
import * as dto from '@/types/dto'
import { useTranslation } from 'react-i18next'
import { ReactNode, useEffect } from 'react'
import { Switch } from '../ui/switch'
import { ThemePreference, themePreferences, useTheme } from '../providers/themeContext'

interface FormRowProps {
  label: ReactNode
  children: ReactNode
}

export function FormRow({ label, children }: FormRowProps) {
  return (
    <FormItem>
      <div className="flex items-center justify-between">
        <FormLabel>{label}</FormLabel>
        {children}
      </div>
    </FormItem>
  )
}

// The theme is a per-device preference kept in localStorage (not in the
// server-side user preferences): it must apply before the profile loads, on
// public pages such as login, and "System" is inherently device-specific.
const ThemeSelector = () => {
  const { t } = useTranslation()
  const { preference, setPreference } = useTheme()
  const labels: Record<ThemePreference, string> = {
    light: t('theme-light'),
    dark: t('theme-dark'),
    system: t('theme-system'),
  }
  return (
    <div className="flex items-center justify-between">
      <span className="text-label">{t('theme')}</span>
      <Select value={preference} onValueChange={(value) => setPreference(value as ThemePreference)}>
        <SelectTrigger className="w-auto min-w-[4rem]" aria-label={t('theme')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end" sideOffset={0}>
          <SelectGroup>
            {themePreferences.map((key) => (
              <SelectItem value={key} key={key}>
                {labels[key]}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}

export const UserPreferences = () => {
  const userPreferences = useUserProfile()?.preferences ?? {}
  const { t } = useTranslation()
  const form = useForm<Partial<dto.UserPreferences>>({
    defaultValues: userPreferences,
  })

  useEffect(() => {
    const subscription = form.watch(async () => {
      const response = await put('/api/me/preferences', form.getValues())
      if (response.error) {
        toast.error(response.error.message)
        return
      }
      await mutate('/api/me/profile')
    })
    return () => subscription.unsubscribe()
  }, [form])

  return (
    <Form {...form} className="space-y-6">
      <ThemeSelector />
      <FormField
        name="language"
        render={({ field }) => (
          <FormRow label={t('language')}>
            <Select onValueChange={field.onChange} value={field.value}>
              <SelectTrigger className="w-auto min-w-[4rem]">
                <SelectValue placeholder={t('default-option')} />
              </SelectTrigger>
              <SelectContent align="end" sideOffset={0}>
                <SelectGroup>
                  {['it', 'en', 'default'].map((key) => (
                    <SelectItem value={key} key={key}>
                      {t(key)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </FormRow>
        )}
      />
      <FormField
        name="conversationEditing"
        render={({ field }) => (
          <FormRow label={t('conversation-editing')}>
            <Switch
              onCheckedChange={(value) => {
                form.setValue(field.name, value)
              }}
              checked={field.value ?? dto.userPreferencesDefaults.conversationEditing}
            ></Switch>
          </FormRow>
        )}
      />
      <FormField
        name="showIconsInChatbar"
        render={({ field }) => (
          <FormRow label={t('show-icons-in-chatbar')}>
            <Switch
              onCheckedChange={(value) => {
                form.setValue(field.name, value)
              }}
              checked={field.value ?? dto.userPreferencesDefaults.showIconsInChatbar}
            ></Switch>
          </FormRow>
        )}
      />
      <FormField
        name="advancedSystemPromptEditor"
        render={({ field }) => (
          <FormRow label={t('advanced-system-prompt-editor')}>
            <Switch
              onCheckedChange={(value) => {
                form.setValue(field.name, value)
              }}
              checked={field.value ?? dto.userPreferencesDefaults.advancedSystemPromptEditor}
            ></Switch>
          </FormRow>
        )}
      />
      <FormField
        name="advancedMessageEditor"
        render={({ field }) => (
          <FormRow label={t('advanced-message-editor')}>
            <Switch
              onCheckedChange={(value) => {
                form.setValue(field.name, value)
              }}
              checked={field.value ?? dto.userPreferencesDefaults.advancedMessageEditor}
            ></Switch>
          </FormRow>
        )}
      />
    </Form>
  )
}
