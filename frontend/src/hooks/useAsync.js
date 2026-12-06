import { useCallback, useEffect, useRef, useState } from 'react'

/** Loads data with loading/error state and ignores stale responses. */
export function useAsync(loader, deps = []) {
  const [state, setState] = useState({ data: undefined, error: null, loading: true })
  const run = useRef(0)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => {
    const id = ++run.current
    setState((s) => ({ ...s, error: null, loading: true }))
    try {
      const data = await loader()
      if (id === run.current) setState({ data, error: null, loading: false })
    } catch (error) {
      if (id === run.current) setState({ data: undefined, error, loading: false })
    }
  }, deps)

  useEffect(() => {
    load()
    return () => { run.current += 1 }
  }, [load])

  return { ...state, reload: load }
}
