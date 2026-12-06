import { createContext, useContext, useMemo, useState } from 'react'
import { ThemeProvider } from '@mui/material/styles'
import CssBaseline from '@mui/material/CssBaseline'
import { buildTheme } from '../theme/theme.js'
import { storage } from '../utils/storage.js'

const ThemeModeContext = createContext(null)
export const useThemeMode = () => useContext(ThemeModeContext)

function initialMode() {
  const saved = storage.get('cf.theme')
  if (saved === 'light' || saved === 'dark') return saved
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function ThemeModeProvider({ children }) {
  const [mode, setMode] = useState(initialMode)
  const theme = useMemo(() => buildTheme(mode), [mode])
  const toggle = () => {
    const next = mode === 'light' ? 'dark' : 'light'
    storage.set('cf.theme', next)
    setMode(next)
  }
  return (
    <ThemeModeContext.Provider value={{ mode, toggle }}>
      <ThemeProvider theme={theme}>
        <CssBaseline enableColorScheme />
        {children}
      </ThemeProvider>
    </ThemeModeContext.Provider>
  )
}
