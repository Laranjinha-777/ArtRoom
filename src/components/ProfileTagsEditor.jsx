import { useState } from 'react'
import ProfileTags, { EDITABLE_TAGS, ProfileTag, heldTags } from './ProfileTags.jsx'

// Tags do perfil com o botão de mudar ao lado. Um admin só consegue promover
// outra conta a admin; uma conta Dev muda todas, menos o próprio Dev e Admin.
// Estas regras só decidem o que aparece: quem garante é o banco.
export default function ProfileTagsEditor({ role, tags, hidden, awards, viewer, isSelf, targetActive, onSave }) {
  const [draft, setDraft] = useState(null) // null: fechado; { admin, tags }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const isAdmin = role === 'admin'
  const canEdit = viewer.isDev || (viewer.isAdmin && !isAdmin && targetActive)
  if (!canEdit) return <ProfileTags role={role} tags={tags} hidden={hidden} awards={awards} />

  // Conta suspensa ou banida não vira admin, nem por Dev.
  const blockedPromotion = !isAdmin && !targetActive

  const toggleTag = (tag) =>
    setDraft((current) => {
      const has = current.tags.includes(tag)
      return {
        // Dev é sempre também admin.
        admin: current.admin || (tag === 'dev' && !has),
        tags: has ? current.tags.filter((t) => t !== tag) : [...current.tags, tag],
      }
    })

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
            setDraft({ admin: isAdmin, tags: tags ?? [] })
          }}
        >
          ✎ Mudar tags
        </button>
      )}
      {draft && (
        <div className="profile-tags__panel">
          <label className="profile-tags__option">
            <input
              type="checkbox"
              checked={draft.admin}
              disabled={busy || blockedPromotion || isSelf || draft.tags.includes('dev')}
              onChange={() => setDraft((current) => ({ ...current, admin: !current.admin }))}
            />
            <span className="profile-tag">Admin</span>
          </label>
          {viewer.isDev &&
            Object.keys(EDITABLE_TAGS).map((tag) => (
              <label key={tag} className="profile-tags__option">
                <input
                  type="checkbox"
                  checked={draft.tags.includes(tag)}
                  disabled={busy || (tag === 'dev' && (isSelf || blockedPromotion))}
                  onChange={() => toggleTag(tag)}
                />
                <ProfileTag tag={tag} />
              </label>
            ))}

          {heldTags(role, tags).some((tag) => hidden?.includes(tag)) && (
            <small className="form__note">
              A pessoa escondeu do perfil alguma tag marcada aqui. Isso não muda as permissões dela.
            </small>
          )}
          {draft.admin && !isAdmin && (
            <small className="form__note">
              Esta conta poderá suspender, banir e excluir contas e ver o e-mail de todos.
            </small>
          )}
          {draft.tags.includes('dev') && !tags?.includes('dev') && (
            <small className="form__note">Dev é conta mestre: também poderá tirar Admin e Dev de outras contas.</small>
          )}
          {!viewer.isDev && (
            <small className="form__note">Só uma conta Dev pode tirar Admin ou mudar as outras tags.</small>
          )}
          {blockedPromotion && <small className="form__note">Reative a conta para poder torná-la admin.</small>}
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
