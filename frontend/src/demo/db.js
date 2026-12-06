// The demo "database": one JSON document in localStorage, with an in-memory fallback.
import { createSeed } from './seed.js'
import { demoId } from './accounts.js'

export const DB_KEY = 'cf.demo.db.v1'
let memory = null

export function loadDb() {
  try {
    const saved = localStorage.getItem(DB_KEY)
    if (saved) return JSON.parse(saved)
  } catch { /* storage blocked or corrupt: fall through */ }
  if (memory) return JSON.parse(memory)
  const fresh = createSeed()
  saveDb(fresh)
  return fresh
}

export function saveDb(db) {
  const text = JSON.stringify(db)
  try {
    localStorage.setItem(DB_KEY, text)
    memory = null
  } catch {
    // Full or blocked storage: keep working for this visit, without persistence.
    memory = text
    try { localStorage.removeItem(DB_KEY) } catch { /* ignore */ }
  }
}

export function resetDb() {
  memory = null
  try { localStorage.removeItem(DB_KEY) } catch { /* ignore */ }
}

export const newId = (db) => demoId(db.nextId++)
