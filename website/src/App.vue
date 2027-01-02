<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from './components/AppIcon.vue'
import DiscordLink from './components/DiscordLink.vue'
import { startLogin } from './api'
import { isMeLoaded, league, loadError, loadLeague, may, me, messages, site, todoCount } from './store'

const route = useRoute()

/** What waits for this visitor. */
const counts = computed<Record<string, number>>(() => ({ '/manage': todoCount.value, '/me': me.value?.returnedArticles ?? 0 }))

const links = computed(() => [
  { to: '/', icon: 'home', text: 'Home', isActive: route.path === '/' },
  { to: '/seasons', icon: 'trophy', text: 'Seasons', isActive: /^\/(seasons|races)/.test(route.path) },
  { to: '/drivers', icon: 'helmet', text: 'Drivers', isActive: /^\/(drivers|records)/.test(route.path) },
  { to: '/articles', icon: 'article', text: 'Articles', isActive: route.path.startsWith('/articles') },
  ...(may('submit', 'writing') ? [{ to: '/manage', icon: 'edit', text: 'Manage', isActive: route.path.startsWith('/manage') }] : []),
  { to: '/me', icon: 'person', text: me.value ? 'Me' : 'Sign in', isActive: /^\/(me|login)/.test(route.path) },
])

watchEffect(() => document.querySelectorAll<HTMLLinkElement>('link[rel$=icon]').forEach((link) => (link.href = site.value.logoUrl)))

const isAllowed = computed(() => !route.meta.needs || may(...route.meta.needs))
</script>

<template>
  <header class="top">
    <RouterLink to="/" class="brand"><img :src="site.logoUrl" alt="" width="44" height="44" /><span>SSR Grand Prix Classics</span></RouterLink>
    <nav aria-label="Main">
      <RouterLink v-for="link in links" :key="link.to" :to="link.to" :class="{ active: link.isActive }" :aria-current="link.isActive ? 'page' : undefined">
        <img v-if="link.to === '/me' && me?.avatarUrl" :src="me.avatarUrl" alt="" class="avatar" />
        <AppIcon v-else :name="link.icon" />
        <span>{{ link.text }}</span>
        <span v-if="counts[link.to] > 0" class="count">{{ counts[link.to] }}<span class="hidden"> to do</span></span>
      </RouterLink>
    </nav>
    <DiscordLink class="discord" aria-label="Join us on Discord" title="Join us on Discord" />
  </header>

  <main>
    <div v-if="loadError && !league" class="panel padded stack">
      <p>{{ loadError }}</p>
      <p><button class="button" @click="loadLeague">Try again</button></p>
    </div>
    <p v-else-if="!league || (route.meta.needs && !isMeLoaded)" class="muted" role="status">Loading…</p>
    <div v-else-if="!isAllowed" class="panel padded stack">
      <p>{{ me ? 'You are not allowed to see this page.' : 'Please sign in to see this page.' }}</p>
      <p v-if="!me"><button class="button primary" @click="startLogin(route.fullPath)">Sign in with Discord</button></p>
    </div>
    <RouterView v-else :key="route.path" />
  </main>

  <footer>
    <p>Want to race with us?</p>
    <DiscordLink class="button">Join us on Discord</DiscordLink>
  </footer>

  <div class="messages" role="status">
    <p v-for="message in messages" :key="message.id" :class="{ error: message.isError }">{{ message.text }}</p>
  </div>
</template>

<style scoped>
.top {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  max-width: 70rem;
  margin: 0 auto;
  padding: calc(0.75rem + env(safe-area-inset-top)) 1rem 0;
}

.brand {
  display: flex;
  gap: 0.7rem;
  align-items: center;
  color: var(--text);
  /* As large as fits on one line next to the logo. */
  font: italic 800 clamp(1.4rem, 11.6vw - 0.75rem, 2rem) / 1 var(--heavy);
  text-decoration: none;
  text-shadow: 0 2px 6px rgb(0 0 0 / 60%);
}

.brand > img {
  flex: none;
  object-fit: contain;
}

.discord {
  /* On a phone the title needs the room, and there is a link below each page. */
  display: none;
  flex: none;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  margin-left: auto;
  color: var(--muted);
  background: rgb(10 23 29 / 72%);
  border: 1px solid var(--line);
  border-radius: 50%;
}

.discord:hover {
  color: var(--text);
}

footer {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem 1rem;
  align-items: center;
  justify-content: center;
  max-width: 70rem;
  margin: 0 auto;
  padding: 0 1rem calc(6rem + env(safe-area-inset-bottom));
  color: var(--muted);
}

nav {
  position: fixed;
  z-index: 10;
  inset: auto 0 0;
  display: flex;
  padding-bottom: env(safe-area-inset-bottom);
  background: #0f222a;
  border-top: 1px solid var(--line);
}

nav > a {
  position: relative;
  display: grid;
  flex: 1;
  gap: 0.15rem;
  align-content: center;
  justify-items: center;
  min-height: 3.75rem;
  color: var(--muted);
  font-size: 0.78rem;
  font-weight: 600;
  text-decoration: none;
}

nav > a.active {
  color: var(--lime);
}

.avatar {
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 50%;
}

/* In the corner of the icon on a phone. */
.count {
  position: absolute;
  top: 0.3rem;
  left: calc(50% + 0.4rem);
  min-width: 1.2rem;
  padding: 0 0.3rem;
  color: #2e2003;
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.2rem;
  text-align: center;
  background: var(--gold);
  border-radius: 0.6rem;
}

main {
  max-width: 70rem;
  min-height: 70vh;
  margin: 0 auto;
  padding: 1.5rem 1rem 2.5rem;
}

.messages {
  position: fixed;
  z-index: 100;
  inset: auto 1rem calc(4.75rem + env(safe-area-inset-bottom));
  display: grid;
  gap: 0.5rem;
  justify-items: center;
  pointer-events: none;
}

.messages > p {
  max-width: 30rem;
  padding: 0.7rem 1.1rem;
  color: #07211b;
  font-weight: 600;
  background: var(--lime);
  border-radius: 0.6rem;
  box-shadow: 0 4px 16px rgb(0 0 0 / 50%);
}

.messages > p.error {
  color: #3d0a04;
  background: #ffb4aa;
}

@media (min-width: 30rem) {
  .discord {
    display: grid;
  }
}

@media (min-width: 60rem) {
  /* One bar, as wide as the panels below it. */
  .top {
    gap: 0.5rem;
    width: calc(100% - 2rem);
    max-width: 68rem;
    margin-top: 0.75rem;
    padding: 0.5rem 0.75rem;
    background: rgb(10 23 29 / 72%);
    border: 1px solid var(--line);
    border-radius: 2rem;
  }

  .brand {
    font-size: 1.75rem;
    white-space: nowrap;
  }

  .discord {
    margin-left: 0;
    background: none;
    border: 0;
  }

  nav {
    position: static;
    margin-left: auto;
    background: none;
    border: 0;
  }

  nav > a {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    min-height: 2.75rem;
    padding: 0 0.6rem;
    font-size: 1rem;
    white-space: nowrap;
  }

  /* No room for these next to the longest menu. */
  nav > a > :is(svg, img) {
    display: none;
  }

  nav > a:hover {
    color: var(--text);
  }

  .count {
    position: static;
  }

  nav > a.active:hover {
    color: var(--lime);
  }

  main {
    padding-top: 2rem;
  }

  footer {
    padding-bottom: 2.5rem;
  }

  .messages {
    bottom: 1.5rem;
  }
}

@media (min-width: 72rem) {
  .brand {
    font-size: 2.2rem;
  }

  nav > a {
    padding: 0 0.7rem;
  }

  nav > a > :is(svg, img) {
    display: block;
  }
}
</style>
