'use client'
import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import React from 'react'
import '@/lib/zod/setup'

/** What the user picked. `system` follows the device's color scheme. */
export type ThemePreference = 'light' | 'dark' | 'system'
/** The theme actually applied to the page. */
export type ResolvedTheme = 'light' | 'dark'

export const themePreferences: readonly ThemePreference[] = ['light', 'dark', 'system']

// Keep in sync with apps/frontend/public/theme-init.js, which applies the
// stored preference before React loads to avoid a flash of the wrong theme.
export const THEME_STORAGE_KEY = 'logicle.theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'

type ContextType = {
  /** The user's preference (`light`, `dark` or `system`). */
  preference: ThemePreference
  setPreference: (preference: ThemePreference) => void
  /** The theme in effect after resolving `system`. */
  theme: ResolvedTheme
}

type Props = {
  children: React.ReactNode
}

const ThemeContext = React.createContext<ContextType>({
  preference: 'system',
  setPreference: () => {},
  theme: 'light',
})

const isThemePreference = (value: unknown): value is ThemePreference =>
  value === 'light' || value === 'dark' || value === 'system'

const readStoredPreference = (): ThemePreference => {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isThemePreference(stored) ? stored : 'system'
  } catch {
    return 'system'
  }
}

const systemPrefersDark = () =>
  typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(DARK_QUERY).matches

const applyTheme = (theme: ResolvedTheme) => {
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
}

const ThemeProvider: React.FC<Props> = ({ children }) => {
  const [preference, setPreferenceState] = useState<ThemePreference>(readStoredPreference)
  const [systemDark, setSystemDark] = useState<boolean>(systemPrefersDark)

  // Follow device theme changes (relevant while the preference is `system`).
  useEffect(() => {
    if (!window.matchMedia) return
    const query = window.matchMedia(DARK_QUERY)
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  // Keep multiple tabs in sync when the preference changes elsewhere.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) {
        setPreferenceState(isThemePreference(event.newValue) ? event.newValue : 'system')
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const theme: ResolvedTheme =
    preference === 'system' ? (systemDark ? 'dark' : 'light') : preference

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next)
    try {
      if (next === 'system') {
        window.localStorage.removeItem(THEME_STORAGE_KEY)
      } else {
        window.localStorage.setItem(THEME_STORAGE_KEY, next)
      }
    } catch {
      // Storage unavailable: the choice still applies for this visit.
    }
  }, [])

  const value = useMemo<ContextType>(
    () => ({ preference, setPreference, theme }),
    [preference, setPreference, theme]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

const useTheme = (): ContextType => useContext(ThemeContext)

export { useTheme }

export default ThemeProvider
