import { useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { AppBar, Avatar, Box, Divider, Drawer, IconButton, Menu, MenuItem, Toolbar, Typography } from '@mui/material'
import { Menu as MenuIcon } from 'lucide-react'
import Sidebar from './Sidebar.jsx'
import NotificationPanel from './NotificationPanel.jsx'
import { ThemeToggle } from './Brand.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { initials } from '../utils/format.js'

const WIDTH = 252

export default function DashboardLayout({ area }) {
  const { user, isOrganiser, logout } = useAuth()
  const navigate = useNavigate()
  const [drawer, setDrawer] = useState(false)
  const [menu, setMenu] = useState(null)
  const go = (to) => { setMenu(null); navigate(to) }
  const signOut = () => { navigate('/'); logout() }

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <Drawer variant="permanent" sx={{ width: WIDTH, flexShrink: 0, display: { xs: 'none', md: 'block' }, '& .MuiDrawer-paper': { width: WIDTH } }}>
        <Sidebar area={area} />
      </Drawer>
      <Drawer open={drawer} onClose={() => setDrawer(false)} sx={{ display: { md: 'none' }, '& .MuiDrawer-paper': { width: WIDTH } }}>
        <Sidebar area={area} onNavigate={() => setDrawer(false)} />
      </Drawer>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <AppBar position="sticky" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Toolbar sx={{ gap: 1 }}>
            <IconButton sx={{ display: { md: 'none' } }} onClick={() => setDrawer(true)} aria-label="Open navigation"><MenuIcon size={22} /></IconButton>
            <Box sx={{ flex: 1 }} />
            <ThemeToggle />
            <NotificationPanel area={area} />
            <IconButton onClick={(e) => setMenu(e.currentTarget)} aria-label="Account menu">
              <Avatar sx={{ width: 34, height: 34, bgcolor: 'primary.main', color: 'primary.contrastText', fontSize: 14 }}>{initials(user.name)}</Avatar>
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
          </Toolbar>
        </AppBar>
        <Box component="main" sx={{ p: { xs: 2, sm: 3 }, maxWidth: 1280, mx: 'auto' }}><Outlet /></Box>
      </Box>
    </Box>
  )
}
