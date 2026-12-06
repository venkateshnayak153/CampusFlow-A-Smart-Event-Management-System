import { useAsync } from './useAsync.js'
import { useAuth } from '../context/AuthContext.jsx'
import { eventApi } from '../services/index.js'
import { toEvent } from '../utils/models.js'

/** Every event of every active club the user organises. */
export function useOrganiserEvents() {
  const { activeClubs } = useAuth()
  const key = activeClubs.map((c) => c._id).join(',')
  return useAsync(async () => {
    const lists = await Promise.all(activeClubs.map(async (club) =>
      (await eventApi.forClub(club._id)).map((e) => ({ ...toEvent(e), clubName: club.name }))))
    return lists.flat()
  }, [key])
}
