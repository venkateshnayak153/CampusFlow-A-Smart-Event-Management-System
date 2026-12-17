import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AppBar, Box, Button, Container, Drawer, IconButton, List, ListItemButton, ListItemText, Toolbar } from '@mui/material'
import { Menu as MenuIcon } from 'lucide-react'
import { Logo, ThemeToggle } from './Brand.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { homeFor } from '../utils/constants.js'

export default function Navbar() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const links = [['Home', '/'], ['Explore Events', '/events'], ['About', '/about']]
  const account = user ? [['Dashboard', homeFor(user)]] : [['Login', '/login'], ['Get Started', '/register']]

  return (
    <AppBar position="sticky" color="transparent" elevation={0} sx={{ pt: 1.5 }}>
      <Container maxWidth="lg">
        <Toolbar sx={{ gap: 1, bgcolor: 'background.paper', border: 2, borderColor: 'text.primary', borderRadius: 99, boxShadow: '5px 5px 0 #7c5cff' }}>
          <Logo />
          <Box component="nav" sx={{ display: { xs: 'none', md: 'flex' }, ml: 4, gap: 0.5 }}>
            {links.map(([label, to]) => <Button key={to} component={Link} to={to} color="inherit">{label}</Button>)}
          </Box>
          <Box sx={{ flexGrow: 1 }} />
          <ThemeToggle />
          <Box sx={{ display: { xs: 'none', md: 'flex' }, gap: 1 }}>
            {account.map(([label, to], i) => (
              <Button key={to} component={Link} to={to} variant={i === account.length - 1 ? 'contained' : 'text'}>{label}</Button>
            ))}
          </Box>
          <IconButton sx={{ display: { md: 'none' } }} onClick={() => setOpen(true)} aria-label="Open menu" color="inherit">
            <MenuIcon size={22} />
          </IconButton>
        </Toolbar>
      </Container>
      <Drawer anchor="right" open={open} onClose={() => setOpen(false)}>
        <List sx={{ width: 240 }}>
          {[...links, ...account].map(([label, to]) => (
            <ListItemButton key={to} component={Link} to={to} onClick={() => setOpen(false)}><ListItemText primary={label} /></ListItemButton>
          ))}
        </List>
      </Drawer>
    </AppBar>
  )
}
