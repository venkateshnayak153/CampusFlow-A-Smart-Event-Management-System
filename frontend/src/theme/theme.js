import { createTheme } from '@mui/material/styles'

// Categorical chart colours, validated separately for each surface.
const CHART = {
  light: ['#2a78d6', '#1baf7a', '#eda100', '#4a3aa7'],
  dark: ['#3987e5', '#199e70', '#c98500', '#9085e9'],
}

export function buildTheme(mode) {
  const dark = mode === 'dark'
  return createTheme({
    palette: {
      mode,
      primary: { main: dark ? '#5eead4' : '#0f766e', contrastText: dark ? '#042f2e' : '#ffffff' },
      secondary: { main: dark ? '#fbbf24' : '#b45309' },
      background: dark ? { default: '#0e1116', paper: '#171b22' } : { default: '#f6f7f9', paper: '#ffffff' },
      divider: dark ? '#2a303a' : '#e4e7ec',
      chart: CHART[mode],
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
      h1: { fontWeight: 800, letterSpacing: '-0.03em', fontSize: 'clamp(2.1rem, 5vw, 3.5rem)', lineHeight: 1.1 },
      h2: { fontWeight: 750, letterSpacing: '-0.02em', fontSize: 'clamp(1.6rem, 3vw, 2.1rem)' },
      h4: { fontWeight: 700, letterSpacing: '-0.02em', fontSize: '1.6rem' },
      h6: { fontWeight: 650, fontSize: '1.05rem' },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiButton: { defaultProps: { disableElevation: true } },
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
      MuiCard: {
        defaultProps: { variant: 'outlined' },
        styleOverrides: { root: { borderRadius: 14, boxShadow: '0 1px 2px rgba(15,23,42,.05)' } },
      },
      MuiTextField: { defaultProps: { fullWidth: true, size: 'small' } },
      MuiTableCell: { styleOverrides: { head: { fontWeight: 650, whiteSpace: 'nowrap' } } },
    },
  })
}
