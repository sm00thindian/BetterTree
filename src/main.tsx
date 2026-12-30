import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
// Registers early so the browser's one-time install event isn't missed
import './lib/install'
import App from './App.tsx'
import { countVisit } from './lib/visits'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
countVisit()
