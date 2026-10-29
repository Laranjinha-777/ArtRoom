import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import AuthPage from './components/AuthPage.jsx'
import RoomUploadForm from './components/RoomUploadForm.jsx'
import RoomView from './components/RoomView.jsx'
import './index.css'
import './pages.css'

// Rotas mínimas, sem biblioteca de roteamento:
//   /           → TV
//   /entrar     → login, cadastro e recuperação de senha
//   /publicar   → formulário de nova sala
//   /r/<slug>   → sala publicada
function pageFor(pathname) {
  const room = /^\/r\/([A-Za-z0-9_-]{10})\/?$/.exec(pathname)
  if (room) return <RoomView slug={room[1]} />
  if (/^\/entrar\/?$/.test(pathname)) return <AuthPage />
  if (/^\/publicar\/?$/.test(pathname)) return <RoomUploadForm />
  return <App />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>{pageFor(window.location.pathname)}</StrictMode>,
)
