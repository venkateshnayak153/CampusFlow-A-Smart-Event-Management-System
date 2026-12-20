import { Box, Card, CardContent, Chip, InputAdornment, MenuItem, Pagination, TextField, Typography } from '@mui/material'
import { Search } from 'lucide-react'
import { STATUS } from '../../utils/constants.js'
import { titleCase } from '../../utils/format.js'

export function PageHeader({ title, subtitle, actions }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center', textAlign: 'center', mb: 3 }}>
      <Box>
        <Typography variant="h4" component="h1">{title}</Typography>
        {subtitle && <Typography color="text.secondary">{subtitle}</Typography>}
      </Box>
      {actions && <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: 'center' }}>{actions}</Box>}
    </Box>
  )
}

export function Section({ title, action, children, sx }) {
  return (
    <Card sx={sx}>
      <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
        {(title || action) && (
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 2 }}>
            <Typography variant="h6" component="h2">{title}</Typography>
            {action}
          </Box>
        )}
        {children}
      </CardContent>
    </Card>
  )
}

export function StatusBadge({ status }) {
  const [label, color] = STATUS[status] || [titleCase(status || 'unknown'), 'default']
  return <Chip size="small" label={label} color={color} variant="outlined" sx={{ fontWeight: 600 }} />
}

/** `value` of null/undefined shows a dash: an unknown figure must never look like zero. */
export function AnalyticsCard({ label, value, icon: Icon, hint }) {
  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, color: 'text.secondary' }}>
          <Typography variant="body2">{label}</Typography>
          {Icon && <Icon size={20} aria-hidden />}
        </Box>
        <Typography variant="h4" component="p" sx={{ mt: 1 }}>{value ?? '—'}</Typography>
        {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
      </CardContent>
    </Card>
  )
}

export function SearchBar({ value, onChange, placeholder = 'Search…' }) {
  return (
    <TextField type="search" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
      slotProps={{
        htmlInput: { 'aria-label': placeholder },
        input: { startAdornment: <InputAdornment position="start"><Search size={18} /></InputAdornment> },
      }} />
  )
}

/** options: array of strings or [value, label] pairs. */
export function FilterDropdown({ label, value, onChange, options, allLabel = 'All' }) {
  return (
    <TextField select label={label} value={value} onChange={(e) => onChange(e.target.value)}
      slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
      {allLabel !== null && <MenuItem value="">{allLabel}</MenuItem>}
      {options.map((o) => {
        const [v, text] = Array.isArray(o) ? o : [o, titleCase(o)]
        return <MenuItem key={v} value={v}>{text}</MenuItem>
      })}
    </TextField>
  )
}

export function FilterBar({ children }) {
  return (
    <Box sx={{ display: 'grid', gap: 1.5, mb: 2.5, gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))' }}>
      {children}
    </Box>
  )
}

export function Pager({ page, pages, onChange }) {
  if (pages <= 1) return null
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
      <Pagination page={page} count={pages} onChange={(_, p) => onChange(p)} color="primary" />
    </Box>
  )
}

export function DetailList({ items }) {
  return (
    <Box component="dl" sx={{ m: 0, display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))' }}>
      {items.map(([label, value]) => (
        <Box key={label}>
          <Typography component="dt" variant="caption" color="text.secondary">{label}</Typography>
          <Typography component="dd" sx={{ m: 0, fontWeight: 550, overflowWrap: 'anywhere' }}>{value || value === 0 ? value : '—'}</Typography>
        </Box>
      ))}
    </Box>
  )
}
