import { useEffect, useRef, useState } from 'react'
import { isSupabaseConfigured } from '../lib/supabase.js'
import { ART_ACCEPT, MAX_ARTS_PER_ROOM, validateArtFile, validateArtFiles } from '../lib/rules.js'
import { fetchMusicTitle, formatTime, parseTime, startFromUrl, toEmbed, validateMusicUrl } from '../lib/music.js'
import { useSession } from '../hooks/useSession.js'
import { useProfile } from '../hooks/useProfile.js'
import { useRoomUpload } from '../hooks/useRoomUpload.js'
import { Panel } from './AppShell.jsx'
import LoadingImage from './LoadingImage.jsx'
import MusicStartPicker from './MusicStartPicker.jsx'
import ShareLinkButton, { channelUrl } from './ShareLinkButton.jsx'
import Skeleton, { FieldSkeleton, SkeletonGroup } from './Skeleton.jsx'
import Television from './Television.jsx'

const ROOM_TEMPLATE_URL = '/modelos/modelo-quarto-artroom.png'
const PLATFORM_NAMES = { youtube: 'YouTube', soundcloud: 'SoundCloud' }
const TITLE_MAX = 120
const DESCRIPTION_MAX = 2000

const artName = (file) => file.name.replace(/\.[^.]+$/, '')
const pad = (n) => String(n).padStart(2, '0')

// Tela só da publicação, sem a estante: a prévia em destaque à esquerda e o
// formulário colado nela. Sem prévia (login, conta bloqueada), só a coluna.
function Page({ subtitle, preview, children }) {
  return (
    <div className={`shell shell--publish ${preview ? '' : 'is-single'}`}>
      {preview}
      <main className="publish__main">
        <a className="page__back" href="/">← Voltar para a TV</a>
        <header className="shell__head">
          <div>
            <h1 className="shell__title">Publicar sala</h1>
            {subtitle && <p className="shell__subtitle">{subtitle}</p>}
          </div>
        </header>
        {children}
      </main>
    </div>
  )
}

function PublishSkeleton() {
  return (
    <Page
      preview={
        <div className="publish__stage">
          <div className="publish__spot">
            <Skeleton className="skeleton--tv" />
            <Skeleton className="skeleton--area" />
          </div>
        </div>
      }
    >
      <SkeletonGroup label="Carregando o formulário" className="publish__form">
        <Panel title="1 · Sobre a sala">
          <FieldSkeleton />
          <FieldSkeleton tall />
        </Panel>
        <Panel title="2 · Artes">
          <Skeleton className="skeleton--dropzone" />
        </Panel>
      </SkeletonGroup>
    </Page>
  )
}

export default function RoomUploadForm() {
  const session = useSession()
  const profile = useProfile(session)
  const { status, progress, error, room, submit } = useRoomUpload()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  // Cada arte escolhida: o arquivo, um id e, se for válida, a imagem local.
  const [arts, setArts] = useState([])
  const [dragging, setDragging] = useState(false)
  const [channel, setChannel] = useState(0)
  const [power, setPower] = useState(true)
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

  // Libera as imagens locais ao sair da página.
  const latestArts = useRef(arts)
  latestArts.current = arts
  useEffect(
    () => () => {
      latestArts.current.forEach((art) => art.url && URL.revokeObjectURL(art.url))
    },
    [],
  )

  if (!isSupabaseConfigured) {
    return (
      <Page>
        <p className="form__error form__error--block">
          Supabase não configurado. Copie <code>.env.example</code> para <code>.env</code>, preencha as chaves e
          reinicie o <code>npm run dev</code>.
        </p>
      </Page>
    )
  }

  if (session === undefined) return <PublishSkeleton />
  if (!session) {
    return (
      <Page subtitle="Entre na sua conta para publicar uma sala.">
        <Panel>
          <div className="auth__links">
            <a className="btn" href="/entrar?next=/publicar">Entrar</a>
            <a className="btn btn--ghost" href="/entrar?modo=cadastro&next=/publicar">Criar conta</a>
          </div>
        </Panel>
      </Page>
    )
  }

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

  const files = arts.map((art) => art.file)
  const validArts = arts.filter((art) => art.url)
  const tuned = Math.min(channel, Math.max(validArts.length - 1, 0))
  const startSeconds = parseTime(musicStart)
  const saving = status === 'saving'

  const addFiles = (picked) => {
    setArts((current) => {
      const known = new Set(current.map((art) => art.id))
      const added = []
      for (const file of picked) {
        const id = `${file.name}:${file.size}:${file.lastModified}`
        if (known.has(id)) continue
        known.add(id)
        added.push({ id, file, url: validateArtFile(file) ? null : URL.createObjectURL(file) })
      }
      return [...current, ...added]
    })
  }

  const removeArt = (target) => {
    if (target.url) URL.revokeObjectURL(target.url)
    setArts((current) => current.filter((art) => art.id !== target.id))
  }

  const tuneToArt = (art) => {
    setPower(true)
    setChannel(validArts.indexOf(art))
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    if (!saving) addFiles([...e.dataTransfer.files])
  }

  const checklist = [
    { label: 'Título da sala', done: Boolean(title.trim()) },
    { label: 'Artes válidas', done: validateArtFiles(files).length === 0 },
    { label: 'Música e trecho', done: Boolean(musicUrl && !musicError && musicTitle.trim() && startSeconds !== null) },
    { label: 'Regras aceitas', done: acceptedRules },
  ]
  const doneCount = checklist.filter((item) => item.done).length

  const onSubmit = (e) => {
    e.preventDefault()
    setTouched(true)
    if (checklist.some((item) => !item.done)) {
      // Leva ao primeiro campo com problema, que só aparece depois deste render.
      requestAnimationFrame(() => {
        document.querySelector('.publish__form .form__error')?.scrollIntoView({ block: 'center' })
      })
      return
    }
    submit({ title, description, files, music: { url: musicUrl, title: musicTitle, start: startSeconds } })
  }

  const preview = (
    <aside className="publish__stage" aria-label="Prévia da sala">
      <div className="publish__spot">
        <p className="publish__eyebrow">Como vai aparecer na TV</p>
        <Television
          preview
          arts={validArts.map((art) => ({
            id: art.id,
            src: art.url,
            title: artName(art.file),
            author: profile?.username ? `@${profile.username}` : 'você',
            username: null,
            instagram: profile?.instagram_username ?? null,
            pinterest: profile?.pinterest_username ?? null,
          }))}
          status="ready"
          channel={tuned}
          power={power}
          switching={false}
          showOsd
          onNext={() => setChannel((tuned + 1) % Math.max(validArts.length, 1))}
          onSelect={setChannel}
          onTogglePower={() => setPower((on) => !on)}
          volume={70}
          onVolume={() => {}}
          volumeLocked
          soundOn
          onToggleSound={() => {}}
          nowPlaying={musicTitle.trim() ? { title: musicTitle.trim() } : null}
          soundNote={null}
          askForSound={false}
          like={{ liked: false, count: 0, burst: 0, notice: null, onLike: () => {}, onToggle: () => {} }}
        />

        <div className="publish__card">
          <strong className={title.trim() ? 'publish__room-title' : 'publish__room-title is-empty'}>
            {title.trim() || 'Sua sala ainda não tem título'}
          </strong>
          {description.trim() && <p className="publish__room-description">{description.trim()}</p>}
          <span className="publish__room-meta">
            {validArts.length === 1 ? '1 canal' : `${validArts.length} canais`}
            {' · '}
            {lookingUpTitle ? <Skeleton className="skeleton--small" width="110px" /> : musicTitle.trim() ? `♪ ${musicTitle.trim()}` : 'sem música'}
          </span>
        </div>
      </div>
    </aside>
  )

  if (status === 'done') {
    const link = channelUrl(room.slug)
    return (
      <Page subtitle="Sua sala já está no ar." preview={preview}>
        <Panel title="Sala publicada!" description="Este é o link do seu canal na TV.">
          <a className="form__link" href={link}>{link}</a>
          <div className="auth__links">
            <ShareLinkButton className="btn" url={link} title={title} label="Copiar link" />
            <a className="btn btn--ghost" href={link}>Ver na TV</a>
          </div>
        </Panel>
      </Page>
    )
  }

  return (
    <Page subtitle="Monte a sala e veja na TV como ela vai ficar." preview={preview}>
      <form className="form publish__form" onSubmit={onSubmit} noValidate>
        <Panel title="1 · Sobre a sala" description="O título e a descrição aparecem na página da sala.">
          <label className="form__field">
            <span>Título da sala</span>
            <input value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} disabled={saving} />
            <span className="form__meta">
              {touched && !title.trim() ? <small className="form__error">Dê um título para a sala.</small> : <span />}
              <small>{title.length}/{TITLE_MAX}</small>
            </span>
          </label>

          <label className="form__field">
            <span>Descrição <em>(opcional)</em></span>
            <textarea
              value={description}
              maxLength={DESCRIPTION_MAX}
              rows={3}
              onChange={(e) => setDescription(e.target.value)}
              disabled={saving}
            />
            <span className="form__meta">
              <span />
              <small>{description.length}/{DESCRIPTION_MAX}</small>
            </span>
          </label>
        </Panel>

        <Panel
          title="2 · Artes"
          description="Cada arte vira um canal na TV. Use o modelo oficial do quarto, em .png de 1920×1080."
          aside={
            <a className="btn btn--sm btn--ghost" href={ROOM_TEMPLATE_URL} download="modelo-quarto-artroom.png">
              Baixar modelo
            </a>
          }
        >
          <label
            className={`dropzone ${dragging ? 'is-dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <input
              className="dropzone__input"
              type="file"
              accept={ART_ACCEPT}
              multiple
              disabled={saving}
              onChange={(e) => {
                addFiles([...e.target.files])
                e.target.value = ''
              }}
            />
            <strong>Arraste os arquivos .png para cá</strong>
            <span>ou clique para escolher · até 50 MB cada · no máximo {MAX_ARTS_PER_ROOM} artes</span>
          </label>

          {arts.length > 0 && (
            <ul className="art-list">
              {arts.map((art) => {
                const problem = validateArtFile(art.file)
                const index = validArts.indexOf(art)
                return (
                  <li key={art.id} className={`art-row ${problem ? 'is-invalid' : ''} ${index === tuned && !problem ? 'is-tuned' : ''}`}>
                    {problem ? (
                      <span className="art-row__thumb art-row__thumb--empty" aria-hidden="true">✕</span>
                    ) : (
                      <button
                        type="button"
                        className="art-row__thumb"
                        onClick={() => tuneToArt(art)}
                        aria-label={`Ver ${artName(art.file)} na TV`}
                        title="Ver na TV"
                      >
                        <LoadingImage src={art.url} />
                      </button>
                    )}
                    <span className="art-row__info">
                      <strong title={art.file.name}>{art.file.name}</strong>
                      {problem ? (
                        <small className="form__error">{problem}</small>
                      ) : (
                        <small>CH {pad(index + 1)} · {(art.file.size / 1024 / 1024).toFixed(1)} MB</small>
                      )}
                    </span>
                    <button
                      type="button"
                      className="btn btn--sm btn--ghost"
                      onClick={() => removeArt(art)}
                      disabled={saving}
                      aria-label={`Remover ${art.file.name}`}
                    >
                      Remover
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {arts.length > MAX_ARTS_PER_ROOM && (
            <small className="form__error">No máximo {MAX_ARTS_PER_ROOM} artes por sala.</small>
          )}
          {touched && arts.length === 0 && <small className="form__error">Escolha pelo menos uma arte.</small>}
        </Panel>

        <Panel title="3 · Música" description="Ela toca enquanto a sala estiver no canal.">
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
            {lookingUpTitle && !musicTitle ? (
              <Skeleton className="skeleton--input" />
            ) : (
              <input
                value={musicTitle}
                maxLength={TITLE_MAX}
                placeholder="Preenchido a partir do link"
                onChange={(e) => {
                  setMusicTitle(e.target.value)
                  setTitleEdited(e.target.value.trim() !== '')
                }}
                disabled={saving}
              />
            )}
            {touched && !musicTitle.trim() && !lookingUpTitle && <small className="form__error">Dê um nome para a música.</small>}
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
        </Panel>

        <Panel title="4 · Regras de publicação" description="Ao publicar uma sala no ArtRoom, você concorda com as regras abaixo.">
          <section className="rules" aria-label="Regras de publicação">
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
        </Panel>

        <div className="publish__card">
          <div className="publish__progress">
            <strong>Pronto para publicar</strong>
            <span>{doneCount} de {checklist.length}</span>
          </div>
          <ul className="checklist">
            {checklist.map((item) => (
              <li key={item.label} className={item.done ? 'is-done' : ''}>
                <span className="checklist__led" aria-hidden="true" />
                {item.label}
                <span className="sr-only">{item.done ? ': pronto' : ': falta'}</span>
              </li>
            ))}
          </ul>
        </div>

        {error && <p className="form__error form__error--block">{error}</p>}
        {saving && <p className="form__note publish__status" aria-live="polite">{progress || 'Publicando…'}</p>}
        <button className="btn publish__submit" disabled={saving}>
          {saving ? 'Publicando…' : 'Publicar sala'}
        </button>
      </form>
    </Page>
  )
}
