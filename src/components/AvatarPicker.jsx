import { useRef, useState } from 'react'
import { AVATAR_ACCEPT, avatarFileProblem } from '../api/profiles.js'
import Avatar from './Avatar.jsx'
import AvatarCropper from './AvatarCropper.jsx'

// A foto do perfil com o + em cima: o clique escolhe a imagem e abre o ajuste.
export default function AvatarPicker({ username, path, busy, onCrop, onError }) {
  const input = useRef(null)
  const [file, setFile] = useState(null)

  const onPick = (e) => {
    const picked = e.target.files[0]
    e.target.value = ''
    if (!picked) return
    const problem = avatarFileProblem(picked)
    onError(problem ?? '')
    if (!problem) setFile(picked)
  }

  const label = path ? 'Trocar foto de perfil' : 'Colocar foto de perfil'

  return (
    <>
      <button
        type="button"
        className="avatar-picker"
        disabled={busy}
        aria-label={label}
        title={label}
        onClick={() => input.current.click()}
      >
        <Avatar className="identity__avatar" username={username} path={path} />
        <span className="avatar-picker__plus" aria-hidden="true">+</span>
      </button>
      <input ref={input} type="file" accept={AVATAR_ACCEPT} hidden onChange={onPick} />
      {file && (
        <AvatarCropper
          file={file}
          onCancel={() => setFile(null)}
          onConfirm={(blob) => {
            setFile(null)
            onCrop(blob)
          }}
          onError={(message) => {
            setFile(null)
            onError(message)
          }}
        />
      )}
    </>
  )
}
