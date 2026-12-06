import { useState } from 'react'
import { Box, Button, TextField, Typography } from '@mui/material'
import { useToast } from '../../context/ToastContext.jsx'
import { eventApi } from '../../services/index.js'
import { idOf } from '../../utils/models.js'

// The API takes user IDs and offers organisers no user lookup, so IDs are entered directly.
export default function VolunteerPanel({ event, onSaved }) {
  const toast = useToast()
  const [text, setText] = useState((event.volunteers || []).map(idOf).join('\n'))
  const save = async () => {
    const ids = text.split(/[\s,]+/).filter(Boolean)
    if (ids.some((i) => !/^[0-9a-f]{24}$/i.test(i))) { toast.error('Each volunteer ID must be 24 hexadecimal characters.'); return }
    try { await eventApi.setVolunteers(event.id, ids); toast.success('Volunteer list saved.'); onSaved() } catch (e) { toast.error(e.message) }
  }
  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      <Typography variant="body2" color="text.secondary">One user ID per line. An administrator can provide the IDs. Saving replaces the current list.</Typography>
      <TextField multiline minRows={2} label="Volunteer user IDs" value={text} onChange={(e) => setText(e.target.value)} />
      <Button variant="outlined" onClick={save} sx={{ justifySelf: 'start' }}>Save volunteers</Button>
    </Box>
  )
}
