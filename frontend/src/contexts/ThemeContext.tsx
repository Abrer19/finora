import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ThemeContext, type ResolvedTheme, type ThemePreference } from './theme'
const storageKey = 'finora-theme'
const isTheme = (value: string | null): value is ThemePreference => value === 'light' || value === 'dark' || value === 'system'
const systemTheme = (): ResolvedTheme => window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
function readPreference(): ThemePreference { try { const stored = localStorage.getItem(storageKey); return isTheme(stored) ? stored : 'system' } catch { return 'system' } }

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePreference>(readPreference)
  const [systemResolved, setSystemResolved] = useState<ResolvedTheme>(systemTheme)
  const resolvedTheme = theme === 'system' ? systemResolved : theme
  useEffect(() => { const media = window.matchMedia('(prefers-color-scheme: dark)'); const onChange = () => setSystemResolved(media.matches ? 'dark' : 'light'); media.addEventListener('change', onChange); return () => media.removeEventListener('change', onChange) }, [])
  useEffect(() => { document.documentElement.classList.toggle('dark', resolvedTheme === 'dark'); document.documentElement.dataset.theme = resolvedTheme; document.documentElement.style.colorScheme = resolvedTheme }, [resolvedTheme])
  const setTheme = useCallback((next: ThemePreference) => { document.documentElement.classList.add('theme-transition'); window.setTimeout(() => document.documentElement.classList.remove('theme-transition'), 300); setThemeState(next); try { localStorage.setItem(storageKey, next) } catch { /* Session-only fallback. */ } }, [])
  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
