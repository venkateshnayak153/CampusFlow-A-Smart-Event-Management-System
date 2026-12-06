import { Link } from 'react-router-dom'
import { Box, IconButton, Tooltip, Typography } from '@mui/material'
import { CalendarCheck2, Moon, Sun } from 'lucide-react'
import { useThemeMode } from '../context/ThemeContext.jsx'

export function Logo() {
  return (
    <Box component={Link} to="/" sx={{ display: 'flex', alignItems: 'center', gap: 1, textDecoration: 'none', color: 'text.primary' }}>
      <Box sx={{ color: 'primary.main', display: 'flex' }}><CalendarCheck2 size={26} aria-hidden /></Box>
      <Typography sx={{ fontWeight: 800, fontSize: '1.15rem' }}>CampusFlow</Typography>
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
