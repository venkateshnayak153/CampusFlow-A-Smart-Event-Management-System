import { registrationApi } from '../services/index.js'
import { toRegistration } from '../utils/models.js'

/**
 * Loads the student's registrations without letting a failure block event browsing.
 * Returns { list, error }: when error is set, registration status is unknown (not "none").
 */
export async function loadRegistrations() {
  try {
    const data = await registrationApi.mine()
    return { list: (data || []).map(toRegistration), error: null }
  } catch (error) {
    return { list: [], error }
  }
}
