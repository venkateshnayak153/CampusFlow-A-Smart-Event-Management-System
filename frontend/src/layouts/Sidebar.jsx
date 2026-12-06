import { Link, useLocation } from 'react-router-dom'
import { Box, List, ListItemButton, ListItemIcon, ListItemText, Typography } from '@mui/material'
import { NAV, SCANNER_ITEM } from './navigation.js'
import { Logo } from './Brand.jsx'
import { useAuth } from '../context/AuthContext.jsx'

export default function Sidebar({ area, onNavigate }) {
  const { pathname } = useLocation()
  const { user, isOrganiser } = useAuth()
  const items = [...NAV[area].items]
  // Volunteers, organisers and admins may scan; the server enforces who can scan which event.
  if (user.role === 'volunteer' || user.role === 'admin' || (area === 'organiser' && isOrganiser)) items.push(SCANNER_ITEM)
  const selected = (to) => (to.split('/').length === 2 && to !== '/scanner' ? pathname === to : pathname.startsWith(to))

  return (
    <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Logo />
      <Typography variant="overline" color="text.secondary" sx={{ mt: 2 }}>{NAV[area].title}</Typography>
      <List component="nav" dense>
        {items.map(([label, to, Icon]) => (
          <ListItemButton key={to} component={Link} to={to} selected={selected(to)} onClick={onNavigate} sx={{ borderRadius: 2, mb: 0.5 }}>
            <ListItemIcon sx={{ minWidth: 36 }}><Icon size={19} /></ListItemIcon>
            <ListItemText primary={label} />
          </ListItemButton>
        ))}
      </List>
    </Box>
  )
}
