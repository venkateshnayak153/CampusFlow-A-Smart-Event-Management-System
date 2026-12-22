import { useState } from 'react'
import { Alert, Box, Button, Typography } from '@mui/material'
import { PageHeader, Section, StatusBadge } from '../../components/common/Basics.jsx'
import { ConfirmationDialog, Modal } from '../../components/common/Dialogs.jsx'
import { AsyncView, EmptyState } from '../../components/common/Feedback.jsx'
import ClubForm from './ClubForm.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { clubApi } from '../../services/index.js'

/** Faculty create clubs here, choose the coordinator, and assign student organisers. */
export default function FacultyClubsPage() {
  const toast = useToast()
  const state = useAsync(() => clubApi.mine(), [])
  const [editing, setEditing] = useState(null) // null | {} (new) | club
  const [dialog, setDialog] = useState(null)

  const done = async (message) => {
    toast.success(message)
    setEditing(null)
    state.reload()
  }
  const resubmit = (club) => setDialog({
    title: 'Resubmit club?', message: `${club.name} will go back to the administrator for review.`, confirmLabel: 'Resubmit',
    onConfirm: async () => { await clubApi.resubmit(club._id); await done('Club resubmitted.') },
  })
  const removeOrganiser = (club, organiser) => setDialog({
    title: 'Remove organiser?', danger: true, confirmLabel: 'Remove',
    message: `${organiser.name || organiser.email} will no longer be able to create or manage events for ${club.name}. They will be notified.`,
    onConfirm: async () => { await clubApi.removeOrganiser(club._id, organiser._id); await done('Organiser removed.') },
  })
  const addOrganiser = (club) => setDialog({
    title: 'Add student organiser', message: 'Enter the email of a registered student account.', confirmLabel: 'Add',
    input: { label: 'Student email', required: true },
    onConfirm: async (email) => { await clubApi.addOrganiser(club._id, email); await done('Organiser added.') },
  })

  return (
    <>
      <PageHeader title="Clubs" subtitle="Create clubs, choose the faculty coordinator and assign student organisers."
        actions={<Button variant="contained" onClick={() => setEditing({})}>Create club</Button>} />
      <AsyncView state={state}>
        {(clubs) => (clubs.length ? (
          <Box className="cf-two">
            {clubs.map((club) => (
              <Section key={club._id} title={club.name} action={<StatusBadge status={club.status} />}>
                <Typography color="text.secondary">{club.description || 'No description.'}</Typography>
                <Typography variant="body2" sx={{ mt: 1 }}>
                  Faculty: {club.facultyCoordinators?.map((c) => `${c.name} (${c.email})`).join(', ')}
                </Typography>
                <Typography variant="body2" sx={{ mt: 1 }}>Student organisers:</Typography>
                {club.organisers?.length ? club.organisers.map((o) => (
                  <Box key={o._id || o} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                    <Typography variant="body2">{o.name ? `${o.name} (${o.email})` : o}</Typography>
                    {o._id && club.organisers.length > 1 && (
                      <Button size="small" color="error" onClick={() => removeOrganiser(club, o)}>Remove</Button>
                    )}
                  </Box>
                )) : <Typography variant="body2">None</Typography>}
                {club.status === 'rejected' && <Alert severity="warning" sx={{ mt: 2 }}>{club.decision?.reason}</Alert>}
                {club.status === 'suspended' && <Alert severity="error" sx={{ mt: 2 }}>{club.suspendReason}</Alert>}
                <Box sx={{ display: 'flex', gap: 1, mt: 2, flexWrap: 'wrap' }}>
                  {['rejected', 'submitted'].includes(club.status) && <Button variant="outlined" onClick={() => setEditing(club)}>Edit</Button>}
                  {club.status === 'rejected' && <Button variant="contained" onClick={() => resubmit(club)}>Resubmit</Button>}
                  <Button onClick={() => addOrganiser(club)}>Add organiser</Button>
                </Box>
              </Section>
            ))}
          </Box>
        ) : <EmptyState title="No clubs yet" message="Create a club and assign a student organiser so they can start creating events." />)}
      </AsyncView>
      <Modal open={Boolean(editing)} title={editing?._id ? 'Edit club' : 'Create a club'} onClose={() => setEditing(null)}>
        {editing && <ClubForm club={editing} onCancel={() => setEditing(null)} onSaved={done} />}
      </Modal>
      <ConfirmationDialog config={dialog} onClose={() => setDialog(null)} />
    </>
  )
}
