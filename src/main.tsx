import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import AppWrapper from './components/AppWrapper'
import AvisoVersion from './components/AvisoVersion'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppWrapper />
    <AvisoVersion />
  </StrictMode>,
)
