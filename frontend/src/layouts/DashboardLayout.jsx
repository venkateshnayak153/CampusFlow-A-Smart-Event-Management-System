import { useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Avatar, Box, Divider, IconButton, Menu, MenuItem, Typography } from '@mui/material'
import { NAV, SCANNER_ITEM } from './navigation.js'
import NotificationPanel from './NotificationPanel.jsx'
import { Logo, ThemeToggle } from './Brand.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { initials } from '../utils/format.js'

export default function DashboardLayout({ area }) {
  const { user, isOrganiser, logout } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [menu, setMenu] = useState(null)
  const go = (to) => { setMenu(null); navigate(to) }
  const signOut = () => { navigate('/'); logout() }
  const items = [...NAV[area].items]
  if (user.role === 'volunteer' || user.role === 'admin' || (area === 'organiser' && isOrganiser)) items.push(SCANNER_ITEM)
  const selected = (to) => (to.split('/').length === 2 && to !== '/scanner' ? pathname === to : pathname.startsWith(to))

  return (
    <Box sx={{ minHeight: '100vh', pb: '120px' }}>
      <Box component="header" sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 2, maxWidth: 1280, mx: 'auto' }}>
        <Logo />
        <Typography sx={{ ml: 1, px: 1.5, borderRadius: 9, border: 2, fontWeight: 700, display: { xs: 'none', sm: 'block' } }}>{NAV[area].title}</Typography>
        <Box sx={{ flex: 1 }} />
        <ThemeToggle />
        <NotificationPanel area={area} />
        <IconButton onClick={(e) => setMenu(e.currentTarget)} aria-label="Account menu">
          <Avatar sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', fontWeight: 700, border: 2, borderColor: 'text.primary' }}>{initials(user.name)}</Avatar>
        </IconButton>
        <Menu anchorEl={menu} open={Boolean(menu)} onClose={() => setMenu(null)}>
          <Box sx={{ px: 2, py: 1 }}>
            <Typography sx={{ fontWeight: 700 }}>{user.name}</Typography>
            <Typography variant="body2" color="text.secondary">{user.email}</Typography>
          </Box>
          <Divider />
          {isOrganiser && area !== 'organiser' && <MenuItem onClick={() => go('/organiser')}>Switch to Organiser</MenuItem>}
          {area === 'organiser' && <MenuItem onClick={() => go('/student')}>Switch to Student</MenuItem>}
          <MenuItem onClick={() => go(`/${area}/profile`)}>Profile</MenuItem>
          <MenuItem onClick={signOut}>Sign out</MenuItem>
        </Menu>
      </Box>
      <Box component="main" sx={{ p: { xs: 2, sm: 3 }, maxWidth: 1280, mx: 'auto' }}><Outlet /></Box>
      <Box component="nav" aria-label={`${NAV[area].title} navigation`} sx={{ position: 'fixed', bottom: 'calc(12px + env(safe-area-inset-bottom))', left: '50%', transform: 'translateX(-50%)', zIndex: 1100, display: 'flex', gap: 0.5, p: 1, maxWidth: 'calc(100vw - 20px)', overflowX: 'auto', bgcolor: '#17122b', border: '2px solid #c6ff3d', borderRadius: 6, boxShadow: '0 14px 40px rgba(0,0,0,.35)' }}>
        {items.map(([label, to, Icon]) => (
          <Box key={to} component={Link} to={to} aria-current={selected(to) ? 'page' : undefined}
            sx={{ flexShrink: 0, minWidth: 76, py: 0.75, px: 1, borderRadius: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.25, textDecoration: 'none', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', color: selected(to) ? '#17122b' : '#f4f1ff', bgcolor: selected(to) ? '#c6ff3d' : 'transparent', '&:hover': { bgcolor: selected(to) ? '#c6ff3d' : '#31285a' } }}>
            <Icon size={20} aria-hidden />{label}
          </Box>
        ))}
      </Box>
    </Box>
  )
}
