import { adminApi, eventApi } from '../services/index.js'
import { toEvent } from './models.js'

/**
 * There is no "all events" endpoint, so events are gathered club by club.
 * Active and suspended clubs are the only ones that can have created events.
 */
export async function loadAllEvents() {
  const [active, suspended] = await Promise.all([adminApi.clubs('active'), adminApi.clubs('suspended')])
  const lists = await Promise.all([...active, ...suspended].map(async (club) =>
    (await eventApi.forClub(club._id)).map((e) => ({ ...toEvent(e), clubName: club.name }))))
  return lists.flat()
}
