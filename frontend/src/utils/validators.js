export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || '')

/** Turns the server's [{ field, message }] validation details into a field map. */
export const serverFieldErrors = (error) =>
  (error?.code === 'VALIDATION_ERROR' && Array.isArray(error.details)
    ? Object.fromEntries(error.details.map((d) => [d.field, d.message])) : {})

/** Runs { field: errorMessageOrFalsy } and keeps only the failures. */
export const collect = (checks) => Object.fromEntries(Object.entries(checks).filter(([, v]) => v))
