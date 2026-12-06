import { useState } from 'react'
import { Alert, Box, Button } from '@mui/material'
import { PageHeader } from '../../components/common/Basics.jsx'
import DataTable from '../../components/common/DataTable.jsx'
import { ConfirmationDialog, Modal } from '../../components/common/Dialogs.jsx'
import FormInput from '../../components/common/FormInput.jsx'
import { AsyncView } from '../../components/common/Feedback.jsx'
import { useToast } from '../../context/ToastContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { useForm } from '../../hooks/useForm.js'
import { venueApi } from '../../services/index.js'
import { collect } from '../../utils/validators.js'

function VenueForm({ venue, onSaved, onCancel }) {
  const { values, errors, setErrors, set } = useForm({
    name: venue.name || '', building: venue.building || '', capacity: venue.capacity || '', facilities: (venue.facilities || []).join(', '),
  })
  const [failure, setFailure] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    const found = collect({
      name: !values.name.trim() && 'Enter a name.',
      capacity: !(Number(values.capacity) >= 1) && 'Capacity must be at least 1.',
    })
    setErrors(found)
    if (Object.keys(found).length) return
    const body = {
      name: values.name.trim(), building: values.building.trim(), capacity: Number(values.capacity),
      facilities: values.facilities.split(',').map((s) => s.trim()).filter(Boolean),
    }
    try {
      if (venue._id) await venueApi.update(venue._id, body)
      else await venueApi.create(body)
      onSaved()
    } catch (err) { setFailure(err.message) }
  }
  const field = { form: values, errors, onChange: set }
  return (
    <Box component="form" noValidate onSubmit={submit} sx={{ display: 'grid', gap: 2, pt: 1 }}>
      {failure && <Alert severity="error">{failure}</Alert>}
      <FormInput name="name" label="Venue name" {...field} />
      <FormInput name="building" label="Building" {...field} />
      <FormInput name="capacity" label="Capacity" type="number" {...field} />
      <FormInput name="facilities" label="Facilities (comma separated)" {...field} />
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
        <Button onClick={onCancel}>Cancel</Button><Button type="submit" variant="contained">Save</Button>
      </Box>
    </Box>
  )
}

export default function VenuesPage() {
  const toast = useToast()
  const state = useAsync(() => venueApi.list(), [])
  const [editing, setEditing] = useState(null)
  const [dialog, setDialog] = useState(null)
  const deactivate = (v) => setDialog({
    title: `Deactivate ${v.name}?`, danger: true, confirmLabel: 'Deactivate',
    message: 'It can no longer be booked. The server does not list inactive venues, so it cannot be reactivated from this screen.',
    onConfirm: async () => { await venueApi.update(v._id, { isActive: false }); toast.success('Venue deactivated.'); state.reload() },
  })
  return (
    <>
      <PageHeader title="Venues" subtitle="Events can only be created for venues listed here." actions={<Button variant="contained" onClick={() => setEditing({})}>Add venue</Button>} />
      <AsyncView state={state}>
        {(venues) => <DataTable rows={venues} emptyTitle="No venues yet" columns={[
          { key: 'name', label: 'Venue' }, { key: 'building', label: 'Building' }, { key: 'capacity', label: 'Capacity' },
          { key: 'facilities', label: 'Facilities', render: (v) => v.facilities?.join(', ') || '—' },
          { key: 'a', label: 'Actions', render: (v) => <><Button size="small" onClick={() => setEditing(v)}>Edit</Button><Button size="small" color="error" onClick={() => deactivate(v)}>Deactivate</Button></> },
        ]} />}
      </AsyncView>
      <Modal open={Boolean(editing)} title={editing?._id ? 'Edit venue' : 'Add venue'} onClose={() => setEditing(null)}>
        {editing && <VenueForm venue={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); toast.success('Venue saved.'); state.reload() }} />}
      </Modal>
      <ConfirmationDialog config={dialog} onClose={() => setDialog(null)} />
    </>
  )
}
