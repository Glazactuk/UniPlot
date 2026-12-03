import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import App from './App'
import '@fontsource-variable/inter/wght.css'
import './styles/global.css'
import './styles/planner.css'

const Router = import.meta.env.MODE === 'pages' ? HashRouter : BrowserRouter

createRoot(document.getElementById('root')!).render(
  <StrictMode><Router><App /></Router></StrictMode>,
)
