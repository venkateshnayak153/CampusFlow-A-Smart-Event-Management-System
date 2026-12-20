import { ToggleButton, ToggleButtonGroup } from '@mui/material'
import { GraduationCap, ShieldCheck, UserCog } from 'lucide-react'
import { AUTH_ROLES } from '../../utils/constants.js'

const ICONS = { student: GraduationCap, faculty: UserCog, admin: ShieldCheck }

/** Switches between the student, faculty and admin versions of the sign-in and sign-up pages. */
export default function RoleTabs({ value, onChange }) {
  return (
    <ToggleButtonGroup exclusive fullWidth color="primary" value={value} aria-label="Account type" sx={{ mb: 3 }}
      onChange={(_, next) => next && onChange(next)}>
      {Object.entries(AUTH_ROLES).map(([key, { label }]) => {
        const Icon = ICONS[key]
        return <ToggleButton key={key} value={key} sx={{ gap: 1, fontWeight: 700 }}><Icon size={18} aria-hidden />{label}</ToggleButton>
      })}
    </ToggleButtonGroup>
  )
}
