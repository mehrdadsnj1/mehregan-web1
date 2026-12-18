import '@fontsource-variable/vazirmatn'
import './style.css'
import { createWebHistory } from 'vue-router'
import { createMehreganApp } from './app'

const { app } = createMehreganApp(createWebHistory(import.meta.env.BASE_URL))
app.mount('#app')
