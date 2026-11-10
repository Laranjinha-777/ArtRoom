import { useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase.js'
import {
  MIN_PASSWORD_LENGTH,
  isUsernameAvailable,
  sendPasswordReset,
  signIn,
  signOut,
  signUp,
  updatePassword,
} from '../api/auth.js'
import { useSession } from '../hooks/useSession.js'
import { USERNAME_HINT, cleanUsernameInput, isValidUsername } from '../lib/username.js'
import Skeleton, { TextSkeleton } from './Skeleton.jsx'
import Static from './Static.jsx'
import { useProfile } from '../hooks/useProfile.js'

const MODES = ['entrar', 'cadastro', 'esqueci', 'nova-senha']
const TITLES = {
  entrar: 'Entrar',
  cadastro: 'Criar conta',
  esqueci: 'Recuperar senha',
  'nova-senha': 'Nova senha',
}
const SUBTITLES = {
  entrar: 'Bem-vindo de volta. Sintonize sua conta para continuar.',
  cadastro: 'Crie sua conta e coloque suas salas no ar.',
  esqueci: 'Enviaremos um link para você criar uma senha nova.',
  'nova-senha': 'Escolha uma senha nova para a sua conta.',
}

const params = new URLSearchParams(window.location.search)
// Lido ao abrir a página: o Supabase limpa o endereço logo depois.
const recoveryLinkFailed = /[#&]error_code=/.test(window.location.hash)

// Só endereços deste site, para o ?next= não virar redirecionamento aberto. O
// navegador é quem interpreta: ele lê "/\site.com" como outro site, por exemplo.
export function safeNextUrl(next, origin = window.location.origin) {
  try {
    const url = new URL(next ?? '/', origin)
    if (next?.startsWith('/') && url.origin === origin) return url.href
  } catch {
    // Endereço inválido: volta para o início.
  }
  return `${origin}/`
}

const nextPath = () => safeNextUrl(params.get('next'))

function goTo(mode) {
  const url = new URL(window.location.href)
  url.searchParams.set('modo', mode)
  window.history.replaceState(null, '', url)
}

// Telas /entrar: login, cadastro, "esqueci a senha" e definição de nova
// senha (quando o usuário volta pelo link de recuperação do e-mail).
export default function AuthPage({ initialMode }) {
  const session = useSession()
  const profile = useProfile(session)
  const initial = initialMode ?? params.get('modo')
  const [mode, setMode] = useState(MODES.includes(initial) ? initial : 'entrar')

  const switchTo = (next) => {
    goTo(next)
    setMode(next)
  }

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setMode('nova-senha')
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!isSupabaseConfigured) {
    return (
      <AuthShell title="Entrar">
        <p className="form__error">
          Supabase não configurado. Preencha <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> no{' '}
          <code>.env</code> e reinicie o <code>npm run dev</code>.
        </p>
      </AuthShell>
    )
  }

  if (session === undefined) return <AuthShell title="Entrar"><TextSkeleton lines={3} /></AuthShell>

  if (session && mode !== 'nova-senha') {
    return (
      <AuthShell title="Você está dentro" subtitle="Sua conta já está conectada neste navegador.">
        <p className="form__note">
          Conectado como{' '}
          {profile === undefined ? (
            <Skeleton className="skeleton--small auth__name-skeleton" width="90px" />
          ) : (
            <strong>@{profile?.username ?? '?'}</strong>
          )}{' '}
          ({session.user.email}).
        </p>
        <div className="auth__stack">
          <a className="btn" href={nextPath()}>Continuar</a>
          <a className="btn btn--ghost" href="/publicar">Publicar uma sala</a>
          <button className="btn btn--ghost" onClick={() => signOut()}>Sair</button>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell title={TITLES[mode]} subtitle={SUBTITLES[mode]}>
      {(mode === 'entrar' || mode === 'cadastro') && (
        <div className="auth__tabs auth__switch shell__tabs" role="tablist">
          <button role="tab" aria-selected={mode === 'entrar'} onClick={() => switchTo('entrar')}>Entrar</button>
          <button role="tab" aria-selected={mode === 'cadastro'} onClick={() => switchTo('cadastro')}>Criar conta</button>
        </div>
      )}
      {mode === 'entrar' && <SignInForm onForgot={() => switchTo('esqueci')} />}
      {mode === 'cadastro' && <SignUpForm onDone={() => switchTo('entrar')} />}
      {mode === 'esqueci' && <ForgotForm onBack={() => switchTo('entrar')} />}
      {mode === 'nova-senha' && <NewPasswordForm hasSession={Boolean(session) && !recoveryLinkFailed} />}
    </AuthShell>
  )
}

// Duas colunas: à esquerda a tela da TV inteira, com a marca e as frases se
// revezando; à direita o formulário. No celular a TV vira uma faixa no topo.
function AuthShell({ title, subtitle, children }) {
  return (
    <main className="auth crt-room">
      <section className="auth__brand" aria-hidden="true">
        <Static />
        <div className="auth__crt-content">
          <span className="auth__logo">ArtRoom</span>
          <span className="auth__tagline">arte em canais de TV</span>
          <ul className="auth__features">
            <li><span>CH 01</span> Publique suas artes como um canal</li>
            <li><span>CH 02</span> Cada sala com a sua trilha sonora</li>
            <li><span>CH 03</span> Um link próprio para compartilhar</li>
          </ul>
        </div>
        <div className="tv__scanlines" />
        <div className="tv__glass" />
      </section>

      <section className="auth__panel">
        <div className="auth__card">
          <a className="auth__back" href="/">← Voltar para a TV</a>
          <header className="auth__head">
            <h1 className="auth__title">{title}</h1>
            {subtitle && <p className="auth__subtitle">{subtitle}</p>}
          </header>
          {children}
        </div>
      </section>
    </main>
  )
}

// Campo de senha com botão para mostrar o que foi digitado.
function PasswordInput(props) {
  const [visible, setVisible] = useState(false)
  return (
    <span className="auth__password">
      <input {...props} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="auth__reveal"
        onClick={() => setVisible(!visible)}
        aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
      >
        {visible ? 'Ocultar' : 'Mostrar'}
      </button>
    </span>
  )
}

// Envio com estado de "enviando" e erro, comum a todos os formulários.
function useSubmit(action) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const run = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

function SignInForm({ onForgot }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { busy, error, run } = useSubmit(async () => {
    await signIn({ email: email.trim(), password })
    window.location.assign(nextPath())
  })

  return (
    <form className="form" onSubmit={run}>
      <label className="form__field">
        <span>E-mail</span>
        <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="form__field">
        <span>Senha</span>
        <PasswordInput
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <button type="button" className="auth__text-btn auth__forgot" onClick={onForgot}>Esqueci minha senha</button>
      {error && <p className="form__error form__error--block">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
    </form>
  )
}

function SignUpForm({ onDone }) {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [availability, setAvailability] = useState(null) // null | 'checking' | 'free' | 'taken'
  const [sentTo, setSentTo] = useState(null)

  const usernameValid = isValidUsername(username)

  // Confere se o nome está livre, com uma pausa para não consultar a
  // cada tecla.
  useEffect(() => {
    if (!usernameValid) return setAvailability(null)
    setAvailability('checking')
    let active = true
    const timer = setTimeout(() => {
      isUsernameAvailable(username)
        .then((free) => active && setAvailability(free ? 'free' : 'taken'))
        .catch(() => active && setAvailability(null))
    }, 400)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [username, usernameValid])

  const problems = {
    username:
      username && !usernameValid
        ? USERNAME_HINT
        : availability === 'taken'
          ? 'Esse nome já está em uso.'
          : null,
    password:
      password && password.length < MIN_PASSWORD_LENGTH
        ? `Pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`
        : null,
    confirm: confirm && confirm !== password ? 'As senhas não são iguais.' : null,
  }

  const { busy, error, run } = useSubmit(async () => {
    if (!usernameValid || availability === 'taken') throw new Error('Escolha um nome de usuário válido e livre.')
    if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`)
    if (password !== confirm) throw new Error('As senhas não são iguais.')

    const { needsConfirmation } = await signUp({
      email: email.trim(),
      password,
      username,
    })
    if (needsConfirmation) setSentTo(email.trim())
    else window.location.assign(nextPath())
  })

  if (sentTo) {
    return (
      <div className="form">
        <p className="form__note">
          Conta criada! Enviamos um link de confirmação para <strong>{sentTo}</strong>. Abra o e-mail (confira o spam)
          e depois entre com sua senha.
        </p>
        <button className="btn" onClick={onDone}>Ir para o login</button>
      </div>
    )
  }

  return (
    <form className="form" onSubmit={run} noValidate>
      <label className="form__field">
        <span>Nome de usuário</span>
        <input
          autoComplete="username"
          required
          maxLength={30}
          value={username}
          onChange={(e) => setUsername(cleanUsernameInput(e.target.value))}
          placeholder="ex.: Laranjinha_777"
        />
        {problems.username && <small className="form__error">{problems.username}</small>}
        {!problems.username && availability === 'checking' && <small className="form__note">Conferindo…</small>}
        {!problems.username && availability === 'free' && <small className="form__ok">@{username} está livre.</small>}
      </label>

      <label className="form__field">
        <span>E-mail</span>
        <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>

      <label className="form__field">
        <span>Senha</span>
        <PasswordInput
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {problems.password && <small className="form__error">{problems.password}</small>}
      </label>

      <label className="form__field">
        <span>Confirmar senha</span>
        <PasswordInput
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {problems.confirm && <small className="form__error">{problems.confirm}</small>}
      </label>

      {error && <p className="form__error form__error--block">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Criando conta…' : 'Criar conta'}</button>
    </form>
  )
}

function ForgotForm({ onBack }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const { busy, error, run } = useSubmit(async () => {
    await sendPasswordReset(email.trim())
    setSent(true)
  })

  if (sent) {
    return (
      <div className="form">
        <p className="form__note">
          Se existir uma conta com <strong>{email}</strong>, enviamos um link para criar uma senha nova.
        </p>
        <button className="auth__text-btn" onClick={onBack}>Voltar para o login</button>
      </div>
    )
  }

  return (
    <form className="form" onSubmit={run}>
      <p className="form__note">Informe seu e-mail e enviaremos um link para criar uma senha nova.</p>
      <label className="form__field">
        <span>E-mail</span>
        <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {error && <p className="form__error form__error--block">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Enviando…' : 'Enviar link'}</button>
      <button type="button" className="auth__text-btn" onClick={onBack}>Voltar para o login</button>
    </form>
  )
}

function NewPasswordForm({ hasSession }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [done, setDone] = useState(false)
  const { busy, error, run } = useSubmit(async () => {
    if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`)
    if (password !== confirm) throw new Error('As senhas não são iguais.')
    await updatePassword(password)
    setDone(true)
  })

  if (!hasSession) {
    return (
      <p className="form__error">
        O link de recuperação expirou ou já foi usado. Peça outro em <a href="/entrar?modo=esqueci">Recuperar senha</a>.
      </p>
    )
  }

  if (done) {
    return (
      <div className="form">
        <p className="form__ok">Senha alterada. Você já está conectado com a senha nova.</p>
        <a className="btn" href="/">Ir para a TV</a>
      </div>
    )
  }

  return (
    <form className="form" onSubmit={run}>
      <label className="form__field">
        <span>Nova senha</span>
        <PasswordInput autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <label className="form__field">
        <span>Confirmar nova senha</span>
        <PasswordInput autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </label>
      {error && <p className="form__error form__error--block">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Salvando…' : 'Salvar senha'}</button>
    </form>
  )
}
