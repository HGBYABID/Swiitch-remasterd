import './assets/main.css'
import { setupTauriBridge } from './tauriApiBridge'

// Initialize the native Tauri bridge for window.api and window.electron
setupTauriBridge()

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
