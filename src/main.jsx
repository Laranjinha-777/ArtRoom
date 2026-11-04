import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import AdminPage from './components/AdminPage.jsx'
import AuthPage from './components/AuthPage.jsx'
import HighlightsPage from './components/HighlightsPage.jsx'
import ProfilePage from './components/ProfilePage.jsx'
import RoomUploadForm from './components/RoomUploadForm.jsx'
import RoomView from './components/RoomView.jsx'
import './index.css'
import './pages.css'

// Rotas mínimas, sem biblioteca de roteamento:
//   /           → TV
//   /entrar     → login, cadastro e recuperação de senha
//   /tv/<slug>  → TV já sintonizada na sala (link de compartilhar)
//   /publicar   → formulário de nova sala
//   /admin      → painel admin (canais e contas)
//   /destaques  → salas mais curtidas da semana e do mês
//   /perfil     → perfil do artista: nome, redes sociais e suas salas
//   /r/<slug>   → sala publicada
function pageFor(pathname) {
  const room = /^\/r\/([A-Za-z0-9_-]{10})\/?$/.exec(pathname)
  if (room) return <RoomView slug={room[1]} />
  const tv = /^\/tv\/([A-Za-z0-9_-]{10})\/?$/.exec(pathname)
  if (tv) {
    // A barra de endereço acompanha o canal, então recarregar a página cairia
    // sempre na mesma sala: recarregar sintoniza outra, e só um link aberto
    // de verdade vai direto para a sala dele.
    const isReload = performance.getEntriesByType('navigation')[0]?.type === 'reload'
    return <App initialSlug={isReload ? null : tv[1]} />
  }
  if (/^\/entrar\/?$/.test(pathname)) return <AuthPage />
  if (/^\/publicar\/?$/.test(pathname)) return <RoomUploadForm />
  if (/^\/admin\/?$/.test(pathname)) return <AdminPage />
  if (/^\/perfil\/?$/.test(pathname)) return <ProfilePage />
  if (/^\/destaques\/?$/.test(pathname)) return <HighlightsPage />
  return <App />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>{pageFor(window.location.pathname)}</StrictMode>,
)
