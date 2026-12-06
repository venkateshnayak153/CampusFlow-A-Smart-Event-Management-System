import { useState } from 'react'
import { IconButton, InputAdornment, MenuItem, TextField } from '@mui/material'
import { Eye, EyeOff } from 'lucide-react'

/** Bound field: <FormInput name="email" form={values} errors={errors} onChange={set} /> */
export default function FormInput({ name, form, errors = {}, onChange, helperText, options, type = 'text', slotProps = {}, ...rest }) {
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'
  const shrink = ['date', 'time', 'datetime-local', 'file'].includes(type)
  return (
    <TextField
      id={name} name={name} {...rest}
      type={isPassword && show ? 'text' : type}
      select={Boolean(options)}
      value={form[name] ?? ''}
      onChange={(e) => onChange(name, e.target.value)}
      error={Boolean(errors[name])}
      helperText={errors[name] || helperText}
      slotProps={{
        ...slotProps,
        ...(shrink ? { inputLabel: { shrink: true } } : {}),
        ...(isPassword ? {
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <IconButton size="small" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </IconButton>
              </InputAdornment>
            ),
          },
        } : {}),
      }}>
      {options?.map((o) => {
        const [v, label] = Array.isArray(o) ? o : [o, o]
        return <MenuItem key={v} value={v}>{label}</MenuItem>
      })}
    </TextField>
  )
}
