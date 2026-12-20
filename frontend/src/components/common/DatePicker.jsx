import { useState } from 'react'
import { Box, Button, IconButton, Typography } from '@mui/material'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { dateKey } from '../../utils/format.js'

const pad = (n) => String(n).padStart(2, '0')

/** Month calendar. value and marked days are 'YYYY-MM-DD'. Past days are disabled. */
export default function DatePicker({ value, onChange, marked = [] }) {
  const today = dateKey(new Date())
  const [month, setMonth] = useState(() => (value || today).slice(0, 7))
  const [y, m] = month.split('-').map(Number)
  const offset = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const shift = (d) => {
    const next = new Date(Date.UTC(y, m - 1 + d, 1))
    setMonth(`${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}`)
  }
  const label = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)))

  return (
    <Box sx={{ maxWidth: 360, mx: 'auto' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={20} /></IconButton>
        <Typography sx={{ fontWeight: 650 }}>{label}</Typography>
        <IconButton onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={20} /></IconButton>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.5, textAlign: 'center' }}>
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <Typography key={d} variant="caption" color="text.secondary">{d}</Typography>)}
        {Array.from({ length: offset }, (_, i) => <span key={`e${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const key = `${month}-${pad(i + 1)}`
          return (
            <Button key={key} size="small" disabled={key < today} onClick={() => onChange(key)}
              variant={key === value ? 'contained' : 'text'} aria-pressed={key === value} aria-label={key}
              sx={{ minWidth: 0, p: 0.75, textDecoration: marked.includes(key) ? 'underline' : 'none' }}>
              {i + 1}
            </Button>
          )
        })}
      </Box>
    </Box>
  )
}
