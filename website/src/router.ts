import { createRouter, createWebHistory, type RouteLocationNormalized } from 'vue-router'
import type { Permission } from '../shared/league'
import HomePage from './pages/HomePage.vue'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    /** Who may open this page: someone with at least one of these. */
    needs?: Permission[]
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
    { path: '/races/:id(\\d+)/report', component: () => import('./pages/StoryPage.vue'), props: withId, meta: { title: 'Your race report' } },
    { path: '/reports/:id(\\d+)', component: () => import('./pages/ReportPage.vue'), props: withId },
    { path: '/drivers', component: () => import('./pages/DriversPage.vue'), meta: { title: 'Drivers' } },
    { path: '/drivers/:id(\\d+)', component: () => import('./pages/DriverPage.vue'), props: withId },
    { path: '/records', component: () => import('./pages/RecordsPage.vue'), meta: { title: 'Records' } },
    { path: '/articles', component: () => import('./pages/ArticlesPage.vue'), meta: { title: 'Articles' } },
    { path: '/articles/:id(\\d+)', component: () => import('./pages/ArticlePage.vue'), props: withId },
    { path: '/me', component: () => import('./pages/MePage.vue'), meta: { title: 'My profile' } },
    { path: '/me/articles/:id(\\d+)', component: () => import('./pages/ReviewPage.vue'), props: withId, meta: { title: 'Your article' } },
    { path: '/login', component: () => import('./pages/LoginPage.vue'), meta: { title: 'Sign in' } },
    { path: '/manage', component: () => import('./pages/manage/ManagePage.vue'), meta: { title: 'Manage', needs: ['submit', 'writing'] } },
    { path: '/manage/seasons/:id(\\d+)', component: () => import('./pages/manage/ManageSeasonPage.vue'), props: withId, meta: { title: 'Edit season', needs: ['results'] } },
    { path: '/manage/races/:id(\\d+)', component: () => import('./pages/manage/ManageResultsPage.vue'), props: withId, meta: { title: 'Edit results', needs: ['results'] } },
    { path: '/manage/races/:id(\\d+)/order', component: () => import('./pages/manage/ManageOrderPage.vue'), props: withId, meta: { title: 'Final order', needs: ['results'] } },
    { path: '/manage/reports/:id(\\d+)', component: () => import('./pages/manage/ManageReportPage.vue'), props: withId, meta: { title: 'Steward report', needs: ['results'] } },
    { path: '/manage/articles', component: () => import('./pages/manage/ManageArticlesPage.vue'), meta: { title: 'Articles', needs: ['writing'] } },
    { path: '/manage/articles/:id(\\d+)', component: () => import('./pages/manage/ManageArticlePage.vue'), props: withId, meta: { title: 'Edit article', needs: ['writing'] } },
    { path: '/manage/reviews/:id(\\d+)', component: () => import('./pages/ReviewPage.vue'), props: (to) => ({ ...withId(to), isEditor: true }), meta: { title: 'Article by a driver', needs: ['writing'] } },
    { path: '/manage/logos', component: () => import('./pages/manage/ManageLogosPage.vue'), meta: { title: 'Logos', needs: ['results'] } },
    { path: '/manage/scoring', component: () => import('./pages/manage/ManageScoringPage.vue'), meta: { title: 'Scoring tables', needs: ['results'] } },
    { path: '/manage/app', component: () => import('./pages/manage/ManageAppPage.vue'), meta: { title: 'Broadcasting app', needs: ['submit'] } },
    { path: '/manage/members', component: () => import('./pages/manage/ManageMembersPage.vue'), meta: { title: 'Members', needs: ['admin'] } },
    { path: '/manage/stories', component: () => import('./pages/manage/ManageStoriesPage.vue'), meta: { title: 'Race reports by drivers', needs: ['writing'] } },
    { path: '/manage/site', component: () => import('./pages/manage/ManageSitePage.vue'), meta: { title: 'This site', needs: ['admin'] } },
    { path: '/:path(.*)', component: () => import('./pages/NotFoundPage.vue'), meta: { title: 'Not found' } },
  ],
})

export function setTitle(title?: string) {
  document.title = title ? `${title} · SSR Grand Prix Classics` : 'SSR Grand Prix Classics'
}

// Not for another tab or place on the same page, which has given itself a title.
router.afterEach((to, from) => {
  if (to.path !== from.path) setTitle(to.meta.title)
})
