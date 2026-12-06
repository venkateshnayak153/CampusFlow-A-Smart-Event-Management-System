import { useState } from 'react'

/** Client-side pagination. The page is clamped so filtering never strands the user on an empty page. */
export function usePaged(items, size = 10) {
  const [requested, setPage] = useState(1)
  const pages = Math.max(Math.ceil(items.length / size), 1)
  const page = Math.min(requested, pages)
  return { page, pages, setPage, slice: items.slice((page - 1) * size, page * size) }
}
