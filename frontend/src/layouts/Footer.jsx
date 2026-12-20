import { Link } from 'react-router-dom'
import { Box, Container, IconButton, Typography, Link as MuiLink } from '@mui/material'
import { Globe, Mail, MessageCircle } from 'lucide-react'
import { Logo } from './Brand.jsx'

const env = import.meta.env
const CONTACT_EMAIL = env.VITE_CONTACT_EMAIL || 'Pradeshta.demo@gmail.com'

export default function Footer() {
  const contact = [env.VITE_CONTACT_PHONE, env.VITE_CONTACT_ADDRESS].filter(Boolean)
  const socials = [
    ['Website', env.VITE_SOCIAL_WEBSITE, Globe],
    ['Community', env.VITE_SOCIAL_COMMUNITY, MessageCircle],
    ['Email', `mailto:${CONTACT_EMAIL}`, Mail],
  ]
  return (
    <Box component="footer" sx={{ borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper', mt: 8, py: 5 }}>
      <Container maxWidth="lg">
        <Box sx={{ display: 'grid', gap: 4, gridTemplateColumns: { xs: '1fr', md: '2fr 1fr 1fr' } }}>
          <Box>
            <Logo />
            <Typography color="text.secondary" sx={{ mt: 1.5, maxWidth: 380 }}>
              CampusFlow brings college events into one place, from the first proposal to attendance at the door.
            </Typography>
          </Box>
          <Box component="nav" sx={{ display: 'grid', gap: 1, alignContent: 'start' }}>
            <Typography sx={{ fontWeight: 700 }}>Navigate</Typography>
            {[['Home', '/'], ['Explore Events', '/events'], ['About', '/about'], ['Login', '/login'], ['Register', '/register']].map(([l, to]) => (
              <MuiLink key={to} component={Link} to={to} color="text.secondary" underline="hover">{l}</MuiLink>
            ))}
          </Box>
          <Box>
            <Typography sx={{ fontWeight: 700, mb: 1 }}>Contact</Typography>
            <MuiLink href={`mailto:${CONTACT_EMAIL}`} color="text.secondary" underline="hover">{CONTACT_EMAIL}</MuiLink>
            {contact.map((c) => <Typography key={c} color="text.secondary">{c}</Typography>)}
            <Box sx={{ mt: 1 }}>
              {socials.map(([label, href, Icon]) => (
                <IconButton key={label} aria-label={label} disabled={!href} {...(href ? { component: 'a', href, target: '_blank', rel: 'noreferrer' } : {})}>
                  <Icon size={20} />
                </IconButton>
              ))}
            </Box>
          </Box>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 4 }}>© {new Date().getFullYear()} CampusFlow. All rights reserved.</Typography>
      </Container>
    </Box>
  )
}
