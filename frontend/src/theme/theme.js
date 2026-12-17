import { createTheme } from '@mui/material/styles'

const CHART = { light: ['#2a78d6', '#1baf7a', '#eda100', '#4a3aa7'], dark: ['#3987e5', '#199e70', '#c98500', '#9085e9'] }
const HEAD = '"Bricolage Grotesque", system-ui, sans-serif'

export function buildTheme(mode) {
  const dark = mode === 'dark'
  const ink = dark ? '#f4f1ff' : '#17122b'
  const hard = `4px 4px 0 ${dark ? '#000' : ink}`
  const line = `2px solid ${ink}`
  const head = { fontFamily: HEAD, fontWeight: 800, letterSpacing: '-0.035em' }
  return createTheme({
    palette: {
      mode,
      primary: { main: dark ? '#c6ff3d' : '#4f27d9', contrastText: dark ? '#17122b' : '#ffffff' },
      secondary: { main: dark ? '#ff8a70' : '#b9321a' },
      text: { primary: ink, secondary: dark ? '#b9b3d1' : '#514b68' },
      background: dark ? { default: '#120e22', paper: '#1d1735' } : { default: '#fff6e6', paper: '#ffffff' },
      divider: dark ? '#4a4170' : '#d9cfe8',
      chart: CHART[mode],
    },
    shape: { borderRadius: 14 },
    typography: {
      fontFamily: '"DM Sans", system-ui, sans-serif',
      h1: { ...head, fontSize: 'clamp(3rem, 9vw, 6.5rem)', lineHeight: 0.92 },
      h2: { ...head, fontSize: 'clamp(2rem, 4.5vw, 3.2rem)' },
      h4: { ...head, fontSize: '2rem' },
      h5: head,
      h6: { ...head, fontSize: '1.25rem' },
      button: { textTransform: 'none', fontWeight: 700 },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: 999, minHeight: 44, paddingInline: 20 },
          contained: { border: line, boxShadow: hard, '&:hover': { boxShadow: `1px 1px 0 ${ink}`, transform: 'translate(3px,3px)' } },
          outlined: { borderWidth: 2, borderColor: ink, color: ink, '&:hover': { borderWidth: 2 } },
        },
      },
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
      MuiCard: { defaultProps: { variant: 'outlined' }, styleOverrides: { root: { border: line, borderRadius: 22, boxShadow: hard } } },
      MuiDialog: { styleOverrides: { paper: { border: line, borderRadius: 24 } } },
      MuiMenu: { styleOverrides: { paper: { border: line, boxShadow: hard } } },
      MuiChip: { styleOverrides: { root: { fontWeight: 700 } } },
      MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 14, backgroundColor: dark ? '#17122b' : '#fff' } } },
      MuiTextField: { defaultProps: { fullWidth: true, size: 'small' } },
      MuiTableCell: { styleOverrides: { head: { fontWeight: 700, whiteSpace: 'nowrap', textTransform: 'uppercase', fontSize: 12, letterSpacing: '.08em' } } },
      MuiSnackbar: { styleOverrides: { root: { '&.MuiSnackbar-anchorOriginBottomCenter, &.MuiSnackbar-anchorOriginBottomRight, &.MuiSnackbar-anchorOriginBottomLeft': { bottom: 104 } } } },
    },
  })
}
