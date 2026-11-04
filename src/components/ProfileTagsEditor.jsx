import { useState } from 'react'
import ProfileTags, { EDITABLE_TAGS, ProfileTag } from './ProfileTags.jsx'

// Etiquetas do perfil com o botão de mudar ao lado. canEdit só decide o que
// aparece na tela: quem garante que só admin muda é o banco.
export default function ProfileTagsEditor({ role, tags, canEdit, onSave }) {
  const [draft, setDraft] = useState(null) // null: fechado
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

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
      <ProfileTags role={role} tags={tags} />
      {canEdit && !draft && (
        <button
          type="button"
          className="profile-tags__edit"
          onClick={() => {
            setError('')
            setDraft(tags ?? [])
          }}
        >
          ✎ Mudar tags
        </button>
      )}
      {canEdit && draft && (
        <div className="profile-tags__panel">
          {Object.keys(EDITABLE_TAGS).map((tag) => (
            <label key={tag} className="profile-tags__option">
              <input type="checkbox" checked={draft.includes(tag)} disabled={busy} onChange={() => toggle(tag)} />
              <ProfileTag tag={tag} />
            </label>
          ))}
          {role === 'admin' && <small className="form__note">A tag Admin vem do cargo da conta e não muda aqui.</small>}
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
