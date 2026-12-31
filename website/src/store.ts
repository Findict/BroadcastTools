import { computed, reactive, ref, shallowRef } from 'vue'
import { hasRole, LEAGUE_TIME_ZONE, type LeagueData, type Me } from '../shared/league'
import { League, toLeagueTime } from '../shared/standings'
import { ApiError, call, getToken, setToken } from './api'

const league = shallowRef<League>()
const me = ref<Me | null>(null)
const loadError = ref<string>()
const isMeLoaded = ref(getToken() === null)

export async function loadLeague() {
  try {
    league.value = new League(await call<LeagueData>('GET', '/league'), toLeagueTime(new Date(), LEAGUE_TIME_ZONE))
    loadError.value = undefined
  } catch (error) {
    // Something to show is better than nothing, so what is already there stays.
    if (!league.value) loadError.value = (error as Error).message
  }
}

export async function loadMe() {
  if (getToken() === null) {
    me.value = null
  } else {
    try {
      me.value = await call<Me>('GET', '/me')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setToken(null)
        me.value = null
      }
    }
  }
  isMeLoaded.value = true
}

export async function logout() {
  await call('DELETE', '/auth/session').catch(() => undefined)
  setToken(null)
  me.value = null
}

export const canEdit = computed(() => hasRole(me.value?.role, 'editor'))
export const isAdmin = computed(() => hasRole(me.value?.role, 'admin'))

/** Pages are only shown once this is there, see App.vue. */
export const useLeague = () => computed(() => league.value!)

export { isMeLoaded, league, loadError, me }

// Short messages at the bottom of the screen.

export const messages = reactive<{ id: number; text: string; isError: boolean }[]>([])
let lastMessage = 0

export function showMessage(text: string, isError = false) {
  const id = ++lastMessage
  messages.push({ id, text, isError })
  setTimeout(() => messages.splice(messages.findIndex((m) => m.id === id), 1), isError ? 7000 : 3000)
}

/** Does something on the server, loads the result, and tells how it went. */
export async function save(action: () => Promise<unknown>, message: string, onError = (text: string) => showMessage(text, true)): Promise<boolean> {
  try {
    await action()
  } catch (error) {
    onError((error as Error).message)
    if (error instanceof ApiError && error.status === 401) await loadMe()
    return false
  }
  await loadLeague()
  showMessage(message)
  return true
}
