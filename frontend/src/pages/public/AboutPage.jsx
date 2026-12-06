import { Box, Container, Typography } from '@mui/material'
import { Section } from '../../components/common/Basics.jsx'

const ROLES = [
  ['Students', 'Discover events, register or join a waitlist, and carry a personal QR ticket.'],
  ['Organisers', 'Students in a verified club draft events, check for clashes and send proposals for approval.'],
  ['Faculty coordinators', 'Review proposals through a secure emailed link and a one-time code.'],
  ['Administrators', 'Verify clubs, manage users and venues, and review the audit trail.'],
]

export default function AboutPage() {
  return (
    <Container maxWidth="md" sx={{ py: 6 }}>
      <Typography variant="h2" component="h1" gutterBottom>About CampusFlow</Typography>
      <Typography color="text.secondary" sx={{ mb: 4 }}>
        CampusFlow is a smart college event management system that runs an event from proposal to attendance.
      </Typography>
      <Box className="cf-two">
        {ROLES.map(([title, text]) => <Section key={title} title={title}><Typography color="text.secondary">{text}</Typography></Section>)}
      </Box>
    </Container>
  )
}
