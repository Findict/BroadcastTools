import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { isAllowed, type LeagueData, type Me, type Permission } from '../shared/league'
import { League } from '../shared/standings'
import { toLeagueTime } from '../shared/time'
import { ApiError, call, getToken, logoUrl, setToken } from './api'

const league = shallowRef<League>()
const me = ref<Me | null>(null)
const loadError = ref<string>()
const isMeLoaded = ref(getToken() === null)

export async function loadLeague() {
  try {
    league.value = new League(await call<LeagueData>('GET', '/league'), toLeagueTime(new Date()))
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

/** Whether the visitor may do at least one of these. The API checks this again for every change. */
export const may = (...needed: Permission[]) => needed.some((p) => isAllowed(me.value?.roles, p))

/** How much there is to do under "Manage". */
export const todoCount = computed(() => (me.value ? Object.values(me.value.todo).reduce((total, n) => total + n, 0) : 0))

/** Pages are only shown once this is there, see App.vue. */
export const useLeague = () => computed(() => league.value!)

// The logo and Discord link, remembered so the top of the page is right before the data is there.

interface Site {
  discordUrl: string
  logoUrl: string
}

const SITE = 'ssr-site'

function getRememberedSite(): Site {
  try {
    const remembered = JSON.parse(localStorage.getItem(SITE) ?? '')
    if (remembered.discordUrl && remembered.logoUrl) return remembered
  } catch {
    // Nothing there yet.
  }
  return { discordUrl: 'https://discord.gg/cA9UVc282U', logoUrl: '/logo.png' }
}

const rememberedSite = getRememberedSite()

export const site = computed<Site>(() => {
  if (!league.value) return rememberedSite
  const { discordUrl, logoId } = league.value.data.site
  const logo = logoId === null ? undefined : league.value.logos.get(logoId)
  return { discordUrl, logoUrl: logo ? logoUrl(logo.version) : '/logo.png' }
})

watch(site, (value) => localStorage.setItem(SITE, JSON.stringify(value)))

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
