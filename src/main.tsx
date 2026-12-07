import './assets/main.css'
import { isTauriRuntime, setupTauriBridge } from './tauriApiBridge'

// Initialize the native Tauri bridge or mobile/web IndexedDB adapter
setupTauriBridge()

if (
  !isTauriRuntime() &&
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
