import { Link } from 'react-router-dom'
import { Box, IconButton, Tooltip } from '@mui/material'
import { Moon, Sun } from 'lucide-react'
import logoDark from '../assets/logo-dark.png'
import logoLight from '../assets/logo-light.png'
import { useThemeMode } from '../context/ThemeContext.jsx'

export function Logo() {
  const { mode } = useThemeMode()
  return (
    <Box component={Link} to="/" aria-label="CampusFlow home" sx={{ display: 'flex', alignItems: 'center', minHeight: 44, minWidth: 0 }}>
      <Box component="img" src={mode === 'dark' ? logoDark : logoLight} alt="CampusFlow: plan, organize, experience" sx={{ width: { xs: 180, sm: 250 }, maxWidth: '100%', height: 'auto', aspectRatio: '900 / 181', objectFit: 'contain' }} />
    </Box>
  )
}

export function ThemeToggle() {
  const { mode, toggle } = useThemeMode()
  const label = mode === 'light' ? 'Switch to dark theme' : 'Switch to light theme'
  return (
    <Tooltip title={label}>
      <IconButton onClick={toggle} aria-label={label} color="inherit">
        {mode === 'light' ? <Moon size={20} /> : <Sun size={20} />}
      </IconButton>
    </Tooltip>
  )
}
