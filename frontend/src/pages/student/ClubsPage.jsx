import { Link } from 'react-router-dom'
import { Alert, Box, Button, Typography } from '@mui/material'
import { PageHeader, Section, StatusBadge } from '../../components/common/Basics.jsx'
import { AsyncView, EmptyState } from '../../components/common/Feedback.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { clubApi } from '../../services/index.js'

/** Students cannot create clubs. They see the clubs a faculty member has assigned them to organise. */
export default function ClubsPage() {
  const state = useAsync(() => clubApi.mine(), [])

  return (
    <>
      <PageHeader title="My Clubs" subtitle="Faculty create clubs and assign student organisers. Organiser tools unlock once an administrator verifies the club." />
      <AsyncView state={state}>
        {(clubs) => (clubs.length ? (
          <Box className="cf-two">
            {clubs.map((club) => (
              <Section key={club._id} title={club.name} action={<StatusBadge status={club.status} />}>
                <Typography color="text.secondary">{club.description || 'No description.'}</Typography>
                <Typography variant="body2" sx={{ mt: 1 }}>Faculty: {club.facultyCoordinators?.map((c) => `${c.name} (${c.email})`).join(', ')}</Typography>
                {club.status === 'rejected' && <Alert severity="warning" sx={{ mt: 2 }}>{club.decision?.reason} Ask your faculty coordinator to update and resubmit the club.</Alert>}
                {club.status === 'suspended' && <Alert severity="error" sx={{ mt: 2 }}>{club.suspendReason}</Alert>}
                {club.status === 'active' && (
                  <Box sx={{ mt: 2 }}><Button component={Link} to="/organiser" variant="contained">Organiser dashboard</Button></Box>
                )}
              </Section>
            ))}
          </Box>
        ) : <EmptyState title="You are not an organiser of any club" message="A faculty coordinator can make you an organiser when they create a club." />)}
      </AsyncView>
    </>
  )
}
