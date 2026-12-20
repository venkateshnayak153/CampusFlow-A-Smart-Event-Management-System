import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, TextField, Typography } from '@mui/material'
import ScanResult from './ScanResult.jsx'
import { PageHeader, Section } from '../../components/common/Basics.jsx'
import FormInput from '../../components/common/FormInput.jsx'
import { AsyncView, EmptyState } from '../../components/common/Feedback.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useAsync } from '../../hooks/useAsync.js'
import { useQrScanner } from '../../hooks/useQrScanner.js'
import { eventApi, registrationApi } from '../../services/index.js'
import { idOf, toEvent } from '../../utils/models.js'
import { formatDate, formatTime, titleCase } from '../../utils/format.js'
import { DEMO_MODE } from '../../services/config.js'
import { LIVE_EVENT_ID, SAMPLE_TICKETS } from '../../demo/accounts.js'

/** Events this account can plausibly scan. The server makes the real authorisation decision. */
function useScannableEvents() {
  const { user, activeClubs } = useAuth()
  return useAsync(async () => {
    const published = (await eventApi.published()).map(toEvent)
    if (user.role === 'admin') return published
    const mine = new Set(activeClubs.map((c) => c._id))
    return published.filter((e) => mine.has(e.clubKey) || (e.volunteers || []).some((v) => idOf(v) === user.id))
  }, [user.id, activeClubs.length])
}

/** The server's own log of the latest scans for this event, refreshed after every scan. */
function RecentScans({ eventId, refreshKey }) {
  const state = useAsync(() => registrationApi.scans(eventId).catch(() => []), [eventId, refreshKey])
  const rows = state.data || []
  return (
    <Section title="Recent scans">
      {!rows.length ? <Typography color="text.secondary">No scans recorded yet.</Typography> : (
        <Box sx={{ display: 'grid', gap: 1 }}>
          {rows.map((r) => (
            <Box key={r._id} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <Typography variant="body2">{r.studentId?.name || 'Unknown ticket'}{r.studentId?.usn ? ` (${r.studentId.usn})` : ''}</Typography>
              <Typography variant="body2" color={r.result === 'OK' ? 'success.main' : 'error.main'} sx={{ whiteSpace: 'nowrap' }}>
                {r.result === 'OK' ? 'Verified' : titleCase(String(r.result).toLowerCase())} · {formatTime(r.scannedAt)}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    </Section>
  )
}

function Scanner({ events }) {
  const [eventId, setEventId] = useState((events.find((e) => DEMO_MODE && e.id === LIVE_EVENT_ID) || events[0]).id)
  const [outcome, setOutcome] = useState(null)
  const [manual, setManual] = useState('')
  const busy = useRef(false)
  const last = useRef({ text: '', at: 0 })

  // The front end never validates tickets: it forwards the QR text and shows the server's answer.
  const verify = useCallback(async (qrText) => {
    const now = Date.now()
    if (busy.current || (qrText === last.current.text && now - last.current.at < 5000)) return
    busy.current = true
    setOutcome({ pending: true })
    try {
      setOutcome({ ...(await registrationApi.scan(eventId, qrText)), at: new Date() })
    } catch (error) {
      setOutcome({ error, at: new Date() })
    }
    last.current = { text: qrText, at: Date.now() }
    busy.current = false
  }, [eventId])

  const { videoRef, active, error, start, stop } = useQrScanner(verify)
  useEffect(() => { setOutcome(null); last.current = { text: '', at: 0 } }, [eventId])

  return (
    <Box className="cf-two">
      <Box sx={{ display: 'grid', gap: 2, alignContent: 'start' }}>
        <Section title="Scan">
          <FormInput name="event" label="Event" options={events.map((e) => [e.id, `${e.title} (${formatDate(e.start)})`])}
            form={{ event: eventId }} onChange={(_, v) => { stop(); setEventId(v) }} />
          <Box sx={{ mt: 2, bgcolor: '#000', borderRadius: 2, aspectRatio: '4 / 3', display: 'grid', placeItems: 'center', overflow: 'hidden', position: 'relative' }}>
            <video ref={videoRef} muted playsInline aria-label="Camera preview" style={{ width: '100%', height: '100%', objectFit: 'cover', display: active ? 'block' : 'none' }} />
            {!active && <Typography sx={{ color: '#fff' }}>Camera is off</Typography>}
          </Box>
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
          <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
            <Button variant="contained" onClick={start} disabled={active}>Start Scanner</Button>
            <Button variant="outlined" onClick={stop} disabled={!active}>Stop Scanner</Button>
          </Box>
        </Section>
        {DEMO_MODE && eventId === LIVE_EVENT_ID && (
          <Section title="Demo sample tickets">
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {SAMPLE_TICKETS.map(([label, code]) => (
                <Button key={label} variant="outlined" onClick={() => { last.current = { text: '', at: 0 }; verify(code) }}>{label}</Button>
              ))}
            </Box>
          </Section>
        )}
        <Section title="Manual entry">
          <Box component="form" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) { last.current = { text: '', at: 0 }; verify(manual.trim()) } }} sx={{ display: 'flex', gap: 1 }}>
            <TextField label="Ticket code (from a handheld scanner)" value={manual} onChange={(e) => setManual(e.target.value)} />
            <Button type="submit" variant="outlined">Verify</Button>
          </Box>
        </Section>
      </Box>
      <Box sx={{ display: 'grid', gap: 2, alignContent: 'start' }}>
        <Section title="Verification result"><ScanResult outcome={outcome} /></Section>
        <RecentScans eventId={eventId} refreshKey={outcome?.at?.getTime() || 0} />
        <Section title="Instructions">
          <Box component="ol" sx={{ m: 0, pl: 2.5 }}>
            <li>Choose the event you are checking people into.</li>
            <li>Press Start Scanner and allow camera access.</li>
            <li>Hold the ticket QR code steady inside the frame.</li>
            <li>Wait for the result before admitting the student.</li>
          </Box>
        </Section>
      </Box>
    </Box>
  )
}

export default function ScannerPage() {
  const state = useScannableEvents()
  return (
    <>
      <PageHeader title="QR Attendance Scanner" />
      <AsyncView state={state}>
        {(events) => (events.length ? <Scanner events={events} /> : <EmptyState title="No events to scan" message="You need to organise or volunteer for a published event." />)}
      </AsyncView>
    </>
  )
}
