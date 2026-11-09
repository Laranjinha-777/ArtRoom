import { useState } from 'react'
import ProfileTags, { ProfileTag, heldTags } from './ProfileTags.jsx'

// Em /perfil: a pessoa escolhe quais das próprias tags aparecem. Só muda o que os
// outros veem; as permissões continuam as mesmas.
export default function ProfileTagsVisibility({ role, tags, hidden, awards, onSave }) {
  const [draft, setDraft] = useState(null) // null: fechado; lista das escondidas
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const held = heldTags(role, tags)
  if (!held.length) return <ProfileTags role={role} tags={tags} hidden={hidden} awards={awards} />

  const toggle = (tag) =>
    setDraft((current) => (current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]))

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await onSave(draft)
      setDraft(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ProfileTags role={role} tags={tags} hidden={hidden} awards={awards} />
      {!draft && (
        <button
          type="button"
          className="profile-tags__edit"
          onClick={() => {
            setError('')
            setDraft(hidden ?? [])
          }}
        >
          ✎ Mudar tags
        </button>
      )}
      {draft && (
        <div className="profile-tags__panel">
          {held.map((tag) => (
            <label key={tag} className="profile-tags__option">
              <input type="checkbox" checked={!draft.includes(tag)} disabled={busy} onChange={() => toggle(tag)} />
              <ProfileTag tag={tag} />
            </label>
          ))}
          <small className="form__note">
            Desmarcar só tira a tag do seu perfil. Suas permissões continuam iguais, e você pode marcar de novo quando quiser.
          </small>
          {error && <p className="form__error form__error--block">{error}</p>}
          <div className="profile-tags__actions">
            <button type="button" className="btn btn--sm btn--ghost" disabled={busy} onClick={() => setDraft(null)}>
              Cancelar
            </button>
            <button type="button" className="btn btn--sm" disabled={busy} onClick={save}>
              {busy ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
