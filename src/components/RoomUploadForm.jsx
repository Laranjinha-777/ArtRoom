import { useEffect, useState } from 'react'
import { isSupabaseConfigured } from '../lib/supabase.js'
import { ART_ACCEPT, MAX_ARTS_PER_ROOM, validateArtFile, validateArtFiles } from '../lib/rules.js'
import { fetchMusicTitle, formatTime, parseTime, startFromUrl, toEmbed, validateMusicUrl } from '../lib/music.js'
import { useSession } from '../hooks/useSession.js'
import { useProfile } from '../hooks/useProfile.js'
import { useRoomUpload } from '../hooks/useRoomUpload.js'
import MusicStartPicker from './MusicStartPicker.jsx'
import ShareLinkButton, { channelUrl } from './ShareLinkButton.jsx'

const ROOM_TEMPLATE_URL = '/modelos/modelo-quarto-artroom.png'
const PLATFORM_NAMES = { youtube: 'YouTube', soundcloud: 'SoundCloud' }

function SignInPrompt() {
  return (
    <div className="form">
      <p className="form__note">Entre na sua conta para publicar uma sala.</p>
      <div className="auth__links">
        <a className="form__submit" href="/entrar?next=/publicar">Entrar</a>
        <a className="form__submit form__submit--ghost" href="/entrar?modo=cadastro&next=/publicar">Criar conta</a>
      </div>
    </div>
  )
}

export default function RoomUploadForm() {
  const session = useSession()
  const profile = useProfile(session)
  const { status, progress, error, room, submit } = useRoomUpload()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [files, setFiles] = useState([])
  const [musicUrl, setMusicUrl] = useState('')
  const [musicTitle, setMusicTitle] = useState('')
  const [musicStart, setMusicStart] = useState('')
  // Enquanto o artista não mexer no início, ele vem do link (?t=…).
  const [startEdited, setStartEdited] = useState(false)
  // Enquanto o artista não mexer no nome, ele vem do link.
  const [titleEdited, setTitleEdited] = useState(false)
  const [lookingUpTitle, setLookingUpTitle] = useState(false)
  const [touched, setTouched] = useState(false)
  const [acceptedRules, setAcceptedRules] = useState(false)

  const musicError = musicUrl ? validateMusicUrl(musicUrl) : null
  const musicPlatform = !musicError && musicUrl ? toEmbed(musicUrl)?.platform : null

  useEffect(() => {
    if (!musicPlatform || titleEdited) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLookingUpTitle(true)
      const found = await fetchMusicTitle(musicUrl, controller.signal)
      if (controller.signal.aborted) return
      setLookingUpTitle(false)
      if (found) setMusicTitle(found)
    }, 400)
    return () => {
      clearTimeout(timer)
      controller.abort()
      setLookingUpTitle(false)
    }
  }, [musicUrl, musicPlatform, titleEdited])

  useEffect(() => {
    if (startEdited) return
    const fromLink = startFromUrl(musicUrl)
    setMusicStart(fromLink > 0 ? formatTime(fromLink) : '')
  }, [musicUrl, startEdited])

  if (!isSupabaseConfigured) {
    return (
      <Page>
        <p className="form__error">
          Supabase não configurado. Copie <code>.env.example</code> para <code>.env</code>, preencha as chaves e
          reinicie o <code>npm run dev</code>.
        </p>
      </Page>
    )
  }

  if (session === undefined) return <Page><p className="form__note">Carregando…</p></Page>
  if (!session) return <Page><SignInPrompt /></Page>

  const suspendedUntil = profile?.account_status === 'suspended' ? new Date(profile.suspended_until) : null
  if (profile?.account_status === 'banned' || (suspendedUntil && suspendedUntil > new Date())) {
    return (
      <Page>
        <p className="form__error form__error--block">
          {suspendedUntil
            ? `Sua conta está suspensa até ${suspendedUntil.toLocaleDateString('pt-BR')} e não pode publicar.`
            : 'Sua conta foi banida e não pode publicar.'}
        </p>
      </Page>
    )
  }

  if (status === 'done') {
    const link = channelUrl(room.slug)
    return (
      <Page>
        <p className="form__note">Sala publicada! Este é o link do seu canal na TV:</p>
        <a className="form__link" href={link}>{link}</a>
        <div className="auth__links">
          <ShareLinkButton className="form__submit" url={link} title={title} label="Copiar link" />
          <a className="form__submit form__submit--ghost" href={link}>Ver na TV</a>
        </div>
      </Page>
    )
  }

  const onSubmit = (e) => {
    e.preventDefault()
    setTouched(true)
    const start = parseTime(musicStart)
    if (validateArtFiles(files).length || validateMusicUrl(musicUrl) || !title.trim() || !musicTitle.trim() || start === null || !acceptedRules) return
    submit({ title, description, files, music: { url: musicUrl, title: musicTitle, start } })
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

        <div className="template-download">
          <div>
            <strong>Modelo oficial do quarto</strong>
            <span>Imagem .png de 1920×1080, para usar como base da sua arte.</span>
          </div>
          <a className="btn btn--sm btn--ghost" href={ROOM_TEMPLATE_URL} download="modelo-quarto-artroom.png">
            Baixar modelo
          </a>
        </div>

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
          <span>Link da música (YouTube ou SoundCloud)</span>
          <input
            type="url"
            placeholder="https://www.youtube.com/watch?v=…"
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
          <input
            value={musicTitle}
            maxLength={120}
            placeholder={lookingUpTitle ? 'Buscando o nome…' : 'Preenchido a partir do link'}
            onChange={(e) => {
              setMusicTitle(e.target.value)
              setTitleEdited(e.target.value.trim() !== '')
            }}
            disabled={saving}
          />
          {touched && !musicTitle.trim() && <small className="form__error">Dê um nome para a música.</small>}
        </label>

        {musicPlatform && (
          <MusicStartPicker
            url={musicUrl}
            value={musicStart}
            onChange={(value) => {
              setMusicStart(value)
              setStartEdited(true)
            }}
            disabled={saving}
          />
        )}

        <section className="rules" aria-labelledby="rules-title">
          <h2 id="rules-title">Regras de publicação</h2>
          <p>Ao publicar uma sala no ArtRoom, você concorda com as regras abaixo.</p>
          <dl>
            <dt>1. Modelo do quarto</dt>
            <dd>
              Sua arte deve ser feita a partir do modelo oficial do quarto, disponível para download nesta página. Não são
              aceitas imagens em outros formatos ou composições.
            </dd>
            <dt>2. Liberdade de criação</dt>
            <dd>Você pode modificar toda a estrutura do quarto, desde que mantenha as medidas do modelo original.</dd>
            <dt>3. Nudez e conteúdo explícito</dt>
            <dd>Não é permitido publicar nudez nem qualquer conteúdo explícito.</dd>
            <dt>4. Temas</dt>
            <dd>
              Todos os temas são bem-vindos, desde que tenham propósito artístico. Obras provocativas são aceitas, para
              qualquer público. Não é permitido conteúdo ofensivo de forma gratuita, sem intenção artística.
            </dd>
          </dl>
          <label className="rules__accept">
            <input
              type="checkbox"
              checked={acceptedRules}
              onChange={(e) => setAcceptedRules(e.target.checked)}
              disabled={saving}
            />
            <span>Li e concordo com as regras de publicação do ArtRoom.</span>
          </label>
          {touched && !acceptedRules && (
            <small className="form__error">Para publicar, marque que concorda com as regras.</small>
          )}
        </section>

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
