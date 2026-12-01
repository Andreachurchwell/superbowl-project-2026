import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import SiteView from './SiteView.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SiteView />
  </StrictMode>,
)
