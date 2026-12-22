import { useState } from 'react'
import { Box } from '@mui/material'
import { CalendarDays } from 'lucide-react'

/** Shows the whole poster, fitted inside the box, or a neutral placeholder when there is none or it fails to load. */
export default function EventPoster({ event, height = 160 }) {
  const [broken, setBroken] = useState(false)
  if (event.posterUrl && !broken) {
    return <Box component="img" src={event.posterUrl} alt={`${event.title} poster`} onError={() => setBroken(true)}
      sx={{ width: '100%', height, objectFit: 'contain', bgcolor: 'action.hover', display: 'block' }} />
  }
  return (
    <Box aria-hidden sx={{ height, display: 'grid', placeItems: 'center', background: 'repeating-linear-gradient(45deg,#4f27d9 0 22px,#5d38e0 22px 44px)', color: '#c6ff3d' }}>
      <CalendarDays size={44} strokeWidth={1.4} />
    </Box>
  )
}
