'use client'
import { FC } from 'react'
import { useTranslation } from 'react-i18next'
import { IconMoon, IconSun } from '@tabler/icons-react'
import { useTheme } from '@/components/providers/themeContext'

type Props = {
  /** Icon size, to match the surrounding navigation icons. */
  size?: number
}

/**
 * One-click Light/Dark toggle. Writes the same preference as the profile's
 * Theme setting ("System" is only offered there); while on System it toggles
 * away from the theme currently in effect. The icon shows the active theme.
 */
export const ThemeToggle: FC<Props> = ({ size = 28 }) => {
  const { t } = useTranslation()
  const { theme, setPreference } = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  const label = `${t('theme')}: ${next === 'dark' ? t('theme-dark') : t('theme-light')}`
  return (
    <button
      type="button"
      className="flex items-center justify-center rounded-md p-1 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      title={label}
      aria-label={label}
      onClick={() => setPreference(next)}
    >
      {theme === 'dark' ? <IconMoon size={size} /> : <IconSun size={size} />}
    </button>
  )
}
