import { useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase.js'
import { ART_ACCEPT, MAX_ARTS_PER_ROOM, validateArtFile, validateArtFiles } from '../lib/rules.js'
import { toEmbed, validateMusicUrl } from '../lib/music.js'
import { useSession } from '../hooks/useSession.js'
import { useRoomUpload } from '../hooks/useRoomUpload.js'

const PLATFORM_NAMES = { youtube: 'YouTube', spotify: 'Spotify', soundcloud: 'SoundCloud' }

function SignIn() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState(null)

  const send = async (e) => {
    e.preventDefault()
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.href },
    })
    if (error) setError(error.message)
    else setSent(true)
  }

  if (sent) return <p className="form__note">Enviamos um link de acesso para {email}. Abra o e-mail para continuar.</p>

  return (
    <form className="form" onSubmit={send}>
      <p className="form__note">Entre com seu e-mail para publicar uma sala.</p>
      <label className="form__field">
        <span>E-mail</span>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {error && <p className="form__error">{error}</p>}
      <button className="form__submit">Receber link de acesso</button>
    </form>
  )
}

export default function RoomUploadForm() {
  const session = useSession()
  const { status, progress, error, room, submit } = useRoomUpload()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [files, setFiles] = useState([])
  const [musicUrl, setMusicUrl] = useState('')
  const [musicTitle, setMusicTitle] = useState('')
  const [touched, setTouched] = useState(false)

  const musicError = musicUrl ? validateMusicUrl(musicUrl) : null
  const musicPlatform = !musicError && musicUrl ? toEmbed(musicUrl)?.platform : null

  if (!isSupabaseConfigured) {
    return (
      <Page>
        <p className="form__error">
          Supabase não configurado. Copie <code>.env.example</code> para <code>.env.local</code>, preencha as chaves e
          reinicie o <code>npm run dev</code>.
        </p>
      </Page>
    )
  }

  if (session === undefined) return <Page><p className="form__note">Carregando…</p></Page>
  if (!session) return <Page><SignIn /></Page>

  if (status === 'done') {
    const link = `${window.location.origin}/r/${room.slug}`
    return (
      <Page>
        <p className="form__note">Sala publicada! Link para compartilhar:</p>
        <a className="form__link" href={link}>{link}</a>
      </Page>
    )
  }

  const onSubmit = (e) => {
    e.preventDefault()
    setTouched(true)
    if (validateArtFiles(files).length || validateMusicUrl(musicUrl) || !title.trim() || !musicTitle.trim()) return
    submit({ title, description, files, music: { url: musicUrl, title: musicTitle } })
  }

  const saving = status === 'saving'

  return (
    <Page>
      <form className="form" onSubmit={onSubmit} noValidate>
        <label className="form__field">
          <span>Título da sala</span>
          <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} disabled={saving} />
          {touched && !title.trim() && <small className="form__error">Dê um título para a sala.</small>}
        </label>

        <label className="form__field">
          <span>Descrição (opcional)</span>
          <textarea value={description} maxLength={2000} rows={3} onChange={(e) => setDescription(e.target.value)} disabled={saving} />
        </label>

        <label className="form__field">
          <span>Artes (.png ou .fbx, até 50 MB cada)</span>
          <input
            type="file"
            accept={ART_ACCEPT}
            multiple
            disabled={saving}
            onChange={(e) => setFiles([...e.target.files])}
          />
        </label>
        {files.length > 0 && (
          <ul className="form__files">
            {files.map((file) => {
              const problem = validateArtFile(file)
              return (
                <li key={file.name + file.size} className={problem ? 'is-invalid' : ''}>
                  {problem ?? `${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB`}
                </li>
              )
            })}
          </ul>
        )}
        {files.length > MAX_ARTS_PER_ROOM && (
          <small className="form__error">No máximo {MAX_ARTS_PER_ROOM} artes por sala.</small>
        )}
        {touched && files.length === 0 && <small className="form__error">Escolha pelo menos uma arte.</small>}

        <label className="form__field">
          <span>Link da música (YouTube, Spotify ou SoundCloud)</span>
          <input
            type="url"
            placeholder="https://open.spotify.com/track/…"
            value={musicUrl}
            onChange={(e) => setMusicUrl(e.target.value)}
            disabled={saving}
          />
          {musicError && (touched || musicUrl.length > 8) && <small className="form__error">{musicError}</small>}
          {musicPlatform && <small className="form__ok">Link do {PLATFORM_NAMES[musicPlatform]} reconhecido.</small>}
          {touched && !musicUrl && <small className="form__error">Cole o link da música.</small>}
        </label>

        <label className="form__field">
          <span>Nome da música</span>
          <input value={musicTitle} maxLength={120} onChange={(e) => setMusicTitle(e.target.value)} disabled={saving} />
          {touched && !musicTitle.trim() && <small className="form__error">Dê um nome para a música.</small>}
        </label>

        {error && <p className="form__error form__error--block">{error}</p>}
        <button className="form__submit" disabled={saving}>
          {saving ? progress || 'Publicando…' : 'Publicar sala'}
        </button>
      </form>
    </Page>
  )
}

function Page({ children }) {
  return (
    <main className="page">
      <a className="page__back" href="/">← Voltar para a TV</a>
      <h1 className="page__title">Publicar sala</h1>
      {children}
    </main>
  )
}
