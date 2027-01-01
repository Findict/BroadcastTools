import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-ext-400.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-ext-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-ext-600.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource/barlow-condensed/latin-ext-800-italic.css'
import './style.css'
import { createApp } from 'vue'
import { loadArticles } from './articles'
import App from './App.vue'
import { router } from './router'
import { watchMessages } from './messages'
import { loadLeague, loadMe } from './store'

void Promise.all([loadLeague(), loadMe()]).then(watchMessages)
void loadArticles()

createApp(App).use(router).mount('#app')
