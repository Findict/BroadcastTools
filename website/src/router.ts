import { createRouter, createWebHistory, type RouteLocationNormalized } from 'vue-router'
import type { Role } from '../shared/league'
import HomePage from './pages/HomePage.vue'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    /** Who may open this page. The API checks this again for every change. */
    role?: Role
  }
}

const withId = (route: RouteLocationNormalized) => ({ id: Number(route.params.id) })

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: (to, from, saved) => saved ?? (to.path === from.path ? false : { top: 0 }),
  routes: [
    { path: '/', component: HomePage },
    { path: '/seasons', component: () => import('./pages/SeasonsPage.vue'), meta: { title: 'Seasons' } },
    { path: '/seasons/:id(\\d+)', component: () => import('./pages/SeasonPage.vue'), props: withId },
    { path: '/races/:id(\\d+)', component: () => import('./pages/RacePage.vue'), props: withId },
    { path: '/drivers', component: () => import('./pages/DriversPage.vue'), meta: { title: 'Drivers' } },
    { path: '/drivers/:id(\\d+)', component: () => import('./pages/DriverPage.vue'), props: withId },
    { path: '/records', component: () => import('./pages/RecordsPage.vue'), meta: { title: 'Records' } },
    { path: '/me', component: () => import('./pages/MePage.vue'), meta: { title: 'My profile' } },
    { path: '/login', component: () => import('./pages/LoginPage.vue'), meta: { title: 'Sign in' } },
    { path: '/manage', component: () => import('./pages/manage/ManagePage.vue'), meta: { title: 'Manage', role: 'editor' } },
    { path: '/manage/seasons/:id(\\d+)', component: () => import('./pages/manage/ManageSeasonPage.vue'), props: withId, meta: { title: 'Edit season', role: 'editor' } },
    { path: '/manage/races/:id(\\d+)', component: () => import('./pages/manage/ManageResultsPage.vue'), props: withId, meta: { title: 'Edit results', role: 'editor' } },
    { path: '/manage/logos', component: () => import('./pages/manage/ManageLogosPage.vue'), meta: { title: 'Logos', role: 'editor' } },
    { path: '/manage/scoring', component: () => import('./pages/manage/ManageScoringPage.vue'), meta: { title: 'Scoring tables', role: 'editor' } },
    { path: '/manage/app', component: () => import('./pages/manage/ManageAppPage.vue'), meta: { title: 'Broadcasting app', role: 'editor' } },
    { path: '/manage/members', component: () => import('./pages/manage/ManageMembersPage.vue'), meta: { title: 'Members', role: 'admin' } },
    { path: '/manage/site', component: () => import('./pages/manage/ManageSitePage.vue'), meta: { title: 'This site', role: 'admin' } },
    { path: '/:path(.*)', component: () => import('./pages/NotFoundPage.vue'), meta: { title: 'Not found' } },
  ],
})

export function setTitle(title?: string) {
  document.title = title ? `${title} · SSR Grand Prix Classics` : 'SSR Grand Prix Classics'
}

router.afterEach((to) => setTitle(to.meta.title))
