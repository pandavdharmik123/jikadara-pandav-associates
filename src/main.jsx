import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './utils/transliterateBridge'
import './styles/index.scss'
import './styles/office.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
