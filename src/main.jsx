import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import AccentSync from './components/AccentSync.jsx'
import AdminPage from './components/AdminPage.jsx'
import AuthPage from './components/AuthPage.jsx'
import HighlightsPage from './components/HighlightsPage.jsx'
import { AboutPage, PrivacyPage, TermsPage } from './components/InfoPages.jsx'
import ProfilePage from './components/ProfilePage.jsx'
import PublicProfilePage from './components/PublicProfilePage.jsx'
import RoomUploadForm from './components/RoomUploadForm.jsx'
import RoomView from './components/RoomView.jsx'
import { restoreAccent } from './lib/accent.js'
import './index.css'
import './pages.css'

restoreAccent()

// Rotas mínimas, sem biblioteca de roteamento:
//   /           → TV
//   /entrar     → login, cadastro e recuperação de senha
//   /tv/<slug>  → TV já sintonizada na sala (link de compartilhar)
//   /publicar   → formulário de nova sala
//   /admin      → painel admin (canais e contas)
//   /destaques  → salas mais curtidas da semana e do mês
//   /perfil     → perfil do artista: nome, redes sociais e suas salas
//   /u/<nome>   → perfil de um artista, só para ver
//   /r/<slug>   → sala publicada
//   /sobre, /termos, /privacidade → páginas de texto do site
// Um link digitado errado, com % solto, cai em "Perfil não encontrado".
function decodePathPart(part) {
  try {
    return decodeURIComponent(part)
  } catch {
    return part
  }
}

function pageFor(pathname) {
  // O link do e-mail de nova senha pode cair em qualquer página, se o Supabase
  // não reconhecer o endereço pedido e mandar para a principal.
  if (/[#&]type=recovery(&|$)/.test(window.location.hash)) return <AuthPage initialMode="nova-senha" />
  const room = /^\/r\/([A-Za-z0-9_-]{10})\/?$/.exec(pathname)
  if (room) return <RoomView slug={room[1]} />
  const artist = /^\/u\/([^/]+)\/?$/.exec(pathname)
  if (artist) return <PublicProfilePage username={decodePathPart(artist[1])} />
  const tv = /^\/tv\/([A-Za-z0-9_-]{10})\/?$/.exec(pathname)
  if (tv) {
    // A barra de endereço acompanha o canal, então recarregar a página cairia
    // sempre na mesma sala: recarregar sintoniza outra, e só um link aberto
    // de verdade vai direto para a sala dele.
    const isReload = performance.getEntriesByType('navigation')[0]?.type === 'reload'
    return <App initialSlug={isReload ? null : tv[1]} />
  }
  if (/^\/sobre\/?$/.test(pathname)) return <AboutPage />
  if (/^\/termos\/?$/.test(pathname)) return <TermsPage />
  if (/^\/privacidade\/?$/.test(pathname)) return <PrivacyPage />
  if (/^\/entrar\/?$/.test(pathname)) return <AuthPage />
  if (/^\/publicar\/?$/.test(pathname)) return <RoomUploadForm />
  if (/^\/admin\/?$/.test(pathname)) return <AdminPage />
  if (/^\/perfil\/?$/.test(pathname)) return <ProfilePage />
  if (/^\/destaques\/?$/.test(pathname)) return <HighlightsPage />
  return <App />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AccentSync />
    {pageFor(window.location.pathname)}
  </StrictMode>,
)
