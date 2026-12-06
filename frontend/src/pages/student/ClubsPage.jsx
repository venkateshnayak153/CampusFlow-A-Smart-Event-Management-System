import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Box, Button, Typography } from '@mui/material'
import { PageHeader, Section, StatusBadge } from '../../components/common/Basics.jsx'
import { ConfirmationDialog, Modal } from '../../components/common/Dialogs.jsx'
import { AsyncView, EmptyState } from '../../components/common/Feedback.jsx'
import ClubForm from './ClubForm.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { clubApi } from '../../services/index.js'

export default function ClubsPage() {
  const { user, refresh } = useAuth()
  const toast = useToast()
  const state = useAsync(() => clubApi.mine(), [])
  const [editing, setEditing] = useState(null) // null | {} | club
  const [dialog, setDialog] = useState(null)

  const done = async (message) => {
    toast.success(message)
    setEditing(null)
    state.reload()
    await refresh().catch(() => {})
  }
  const resubmit = (club) => setDialog({
    title: 'Resubmit club?', message: `${club.name} will go back to the administrator for review.`, confirmLabel: 'Resubmit',
    onConfirm: async () => { await clubApi.resubmit(club._id); await done('Club resubmitted.') },
  })
  const addOrganiser = (club) => setDialog({
    title: 'Add organiser', message: 'Enter the college email of a registered student.', confirmLabel: 'Add',
    input: { label: 'Student email', required: true },
    onConfirm: async (email) => { await clubApi.addOrganiser(club._id, email); await done('Organiser added.') },
  })

  return (
    <>
      <PageHeader title="My Clubs" subtitle="Organiser tools unlock once an administrator verifies your club."
        actions={user.role === 'student' && <Button variant="contained" onClick={() => setEditing({})}>Register a club</Button>} />
      {user.role !== 'student' ? <Alert severity="info">Only student accounts can register clubs.</Alert> : (
        <AsyncView state={state}>
          {(clubs) => (clubs.length ? (
            <Box className="cf-two">
              {clubs.map((club) => (
                <Section key={club._id} title={club.name} action={<StatusBadge status={club.status} />}>
                  <Typography color="text.secondary">{club.description || 'No description.'}</Typography>
                  <Typography variant="body2" sx={{ mt: 1 }}>Coordinators: {club.facultyCoordinators?.map((c) => `${c.name} (${c.email})`).join(', ')}</Typography>
                  {club.status === 'rejected' && <Alert severity="warning" sx={{ mt: 2 }}>{club.decision?.reason}</Alert>}
                  {club.status === 'suspended' && <Alert severity="error" sx={{ mt: 2 }}>{club.suspendReason}</Alert>}
                  <Box sx={{ display: 'flex', gap: 1, mt: 2, flexWrap: 'wrap' }}>
                    {club.status === 'active' && <Button component={Link} to="/organiser" variant="contained">Organiser dashboard</Button>}
                    {['rejected', 'submitted'].includes(club.status) && <Button variant="outlined" onClick={() => setEditing(club)}>Edit</Button>}
                    {club.status === 'rejected' && <Button variant="contained" onClick={() => resubmit(club)}>Resubmit</Button>}
                    <Button onClick={() => addOrganiser(club)}>Add organiser</Button>
                  </Box>
                </Section>
              ))}
            </Box>
          ) : <EmptyState title="No clubs yet" message="Register your club to start creating events." />)}
        </AsyncView>
      )}
      <Modal open={Boolean(editing)} title={editing?._id ? 'Edit club' : 'Register a club'} onClose={() => setEditing(null)}>
        {editing && <ClubForm club={editing} onCancel={() => setEditing(null)} onSaved={done} />}
      </Modal>
      <ConfirmationDialog config={dialog} onClose={() => setDialog(null)} />
    </>
  )
}
