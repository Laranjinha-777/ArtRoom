import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { reportRoom } from '../api/rooms.js'
import { useProfile } from '../hooks/useProfile.js'
import { useSession } from '../hooks/useSession.js'

const OTHER_REASON = 'Outro motivo'
const REASONS = [
  'Nudez ou conteúdo sexual',
  'Violência ou discurso de ódio',
  'Arte copiada de outra pessoa',
  'Spam ou propaganda',
  OTHER_REASON,
]

// A janela fica dentro da tela da TV para o React: sem isto, clicar nela contaria
// como toque na tela e as teclas trocariam de canal.
const keepInside = (e) => e.stopPropagation()

// Denunciar uma sala. Precisa de conta, como curtir. owner: @ do dono, que não vê o botão.
export default function ReportRoomButton({ roomId, slug, owner, className = '', iconOnly = false }) {
  const session = useSession()
  const profile = useProfile(session)
  const [open, setOpen] = useState(false)

  if (owner && profile?.username === owner) return null

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => setOpen(true)}
        aria-label="Denunciar sala"
        title="Denunciar sala"
      >
        {iconOnly ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 21V4h13l-3 4.5 3 4.5H5" />
          </svg>
        ) : (
          'Denunciar sala'
        )}
      </button>
      {open &&
        createPortal(
          <ReportDialog roomId={roomId} slug={slug} loggedIn={Boolean(session)} onClose={() => setOpen(false)} />,
          document.body,
        )}
    </>
  )
}

function ReportDialog({ roomId, slug, loggedIn, onClose }) {
  const dialog = useRef(null)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  const text = details.trim()
  const canSend = reason && (reason !== OTHER_REASON || text.length >= 3) && !busy

  const send = async (e) => {
    e.preventDefault()
    if (!canSend) return
    setBusy(true)
    setError('')
    try {
      await reportRoom(roomId, text ? `${reason}: ${text}` : reason)
      setSent(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="report-dialog"
      aria-label="Denunciar sala"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onPointerUp={keepInside}
      onKeyDown={keepInside}
    >
      <h2 className="report-dialog__title">Denunciar sala</h2>

      {!loggedIn && (
        <>
          <p className="report-dialog__text">Entre na sua conta para denunciar esta sala.</p>
          <div className="report-dialog__actions">
            <button type="button" className="btn btn--sm btn--ghost" onClick={onClose}>Cancelar</button>
            <a className="btn btn--sm" href={`/entrar?next=/tv/${slug}`}>Entrar</a>
          </div>
        </>
      )}

      {loggedIn && sent && (
        <>
          <p className="report-dialog__text">Recebemos sua denúncia. A equipe do ArtRoom vai analisar esta sala.</p>
          <div className="report-dialog__actions">
            <button type="button" className="btn btn--sm" onClick={onClose}>Fechar</button>
          </div>
        </>
      )}

      {loggedIn && !sent && (
        <form onSubmit={send}>
          <fieldset className="report-dialog__reasons" disabled={busy}>
            <legend>O que há de errado com esta sala?</legend>
            {REASONS.map((label) => (
              <label key={label}>
                <input
                  type="radio"
                  name="report-reason"
                  checked={reason === label}
                  onChange={() => setReason(label)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="report-dialog__details">
            <span>{reason === OTHER_REASON ? 'Conte o que aconteceu' : 'Mais detalhes (opcional)'}</span>
            <textarea rows={3} maxLength={500} value={details} disabled={busy} onChange={(e) => setDetails(e.target.value)} />
          </label>
          {error && <p className="form__error">{error}</p>}
          <div className="report-dialog__actions">
            <button type="button" className="btn btn--sm btn--ghost" onClick={onClose} disabled={busy}>Cancelar</button>
            <button className="btn btn--sm btn--danger" disabled={!canSend}>{busy ? 'Enviando…' : 'Enviar denúncia'}</button>
          </div>
        </form>
      )}
    </dialog>
  )
}
