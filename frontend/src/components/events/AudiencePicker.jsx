import { Box, Button, Checkbox, FormHelperText, Typography } from '@mui/material'
import { DEPARTMENTS, YEARS } from '../../utils/constants.js'

const ALL = DEPARTMENTS.flatMap((d) => YEARS.map((y) => `${d}-${y}`))

export default function AudiencePicker({ value, onChange, error }) {
  const toggle = (key) => onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key])
  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography sx={{ fontWeight: 650 }}>Audience</Typography>
        <Button size="small" onClick={() => onChange(ALL)}>Select all</Button>
        <Button size="small" onClick={() => onChange([])}>Clear</Button>
      </Box>
      <Box sx={{ overflowX: 'auto' }}>
        <table>
          <thead><tr><th align="left">Dept.</th>{YEARS.map((y) => <th key={y}>Year {y}</th>)}</tr></thead>
          <tbody>
            {DEPARTMENTS.map((d) => (
              <tr key={d}>
                <td>{d}</td>
                {YEARS.map((y) => (
                  <td key={y} align="center">
                    <Checkbox size="small" checked={value.includes(`${d}-${y}`)} onChange={() => toggle(`${d}-${y}`)}
                      slotProps={{ input: { 'aria-label': `${d} year ${y}` } }} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Box>
      {error && <FormHelperText error>{error}</FormHelperText>}
    </Box>
  )
}
