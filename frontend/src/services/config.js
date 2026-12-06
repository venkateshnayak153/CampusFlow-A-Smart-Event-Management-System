/** Demo mode is the default. Only VITE_API_MODE=backend talks to a real server. */
export const DEMO_MODE = import.meta.env.VITE_API_MODE !== 'backend'
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1'
