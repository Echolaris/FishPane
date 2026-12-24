import { createApp } from 'vue'
import App from '../App.vue'
import '../styles/tokens.css'
import '../styles/reader.css'
import { installMockHost } from './mockHost'

installMockHost()
createApp(App).mount('#app')
