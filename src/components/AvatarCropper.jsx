import { useCallback, useEffect, useRef, useState } from 'react'

const VIEW = 280 // lado da área de corte na tela, em px
const MAX_ZOOM = 4
const OUTPUT = 512 // lado máximo da foto salva, em px
const KEY_STEP = 10

const bound = (value, limit) => Math.min(Math.max(value, -limit), limit)
const boundZoom = (zoom) => Math.min(Math.max(zoom, 1), MAX_ZOOM)

// Janela para enquadrar a foto: arrastar move, e o controle, a roda do mouse ou
// o movimento de pinça dão zoom. A imagem sempre cobre o círculo inteiro.
export default function AvatarCropper({ file, onCancel, onConfirm, onError }) {
  const dialog = useRef(null)
  const stage = useRef(null)
  const image = useRef(null)
  const pointers = useRef(new Map())
  const [url, setUrl] = useState(null)
  const [size, setSize] = useState(null)
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file])

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  // Escala em que o lado menor da imagem ocupa exatamente a área de corte.
  const base = size ? VIEW / Math.min(size.width, size.height) : 1

  const fit = useCallback(
    (zoom, x, y) => ({
      zoom,
      x: bound(x, (size.width * base * zoom - VIEW) / 2),
      y: bound(y, (size.height * base * zoom - VIEW) / 2),
    }),
    [size, base],
  )

  // Mantém no centro o ponto da imagem que já estava lá.
  const zoomTo = useCallback(
    (next, panX = 0, panY = 0) => {
      if (!size) return
      setView((current) => {
        const zoom = boundZoom(next(current.zoom))
        const ratio = zoom / current.zoom
        return fit(zoom, (current.x + panX) * ratio, (current.y + panY) * ratio)
      })
    },
    [size, fit],
  )

  // O React registra a roda do mouse como passiva, e aqui ela não pode rolar a página.
  useEffect(() => {
    const element = stage.current
    const onWheel = (e) => {
      e.preventDefault()
      zoomTo((zoom) => zoom * Math.exp(-e.deltaY * 0.002))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [zoomTo])

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }

  const onPointerMove = (e) => {
    const previous = pointers.current.get(e.pointerId)
    if (!previous) return
    const dx = e.clientX - previous.x
    const dy = e.clientY - previous.y
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1]
    if (other) {
      const before = Math.hypot(previous.x - other.x, previous.y - other.y)
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
      zoomTo((zoom) => (before ? (zoom * after) / before : zoom), dx / 2, dy / 2)
    } else {
      zoomTo((zoom) => zoom, dx, dy)
    }
  }

  const onPointerEnd = (e) => {
    pointers.current.delete(e.pointerId)
  }

  const onKeyDown = (e) => {
    const moves = {
      ArrowLeft: [KEY_STEP, 0],
      ArrowRight: [-KEY_STEP, 0],
      ArrowUp: [0, KEY_STEP],
      ArrowDown: [0, -KEY_STEP],
    }
    if (!moves[e.key]) return
    e.preventDefault()
    zoomTo((zoom) => zoom, ...moves[e.key])
  }

  // Redesenhar a imagem também tira os dados escondidos da foto, como o local
  // onde ela foi tirada.
  const confirm = () => {
    const scale = base * view.zoom
    const side = VIEW / scale
    const left = size.width / 2 - view.x / scale - side / 2
    const top = size.height / 2 - view.y / scale - side / 2
    const output = Math.max(1, Math.min(Math.round(side), OUTPUT))

    const canvas = document.createElement('canvas')
    canvas.width = output
    canvas.height = output
    canvas.getContext('2d').drawImage(image.current, left, top, side, side, 0, 0, output, output)

    setSaving(true)
    // Navegador sem suporte a webp devolve png; o envio usa o tipo do resultado.
    canvas.toBlob(
      (blob) => {
        if (blob) onConfirm(blob)
        else onError('Não foi possível preparar essa imagem. Tente outro arquivo.')
      },
      'image/webp',
      0.9,
    )
  }

  return (
    <dialog
      ref={dialog}
      className="avatar-cropper"
      aria-label="Ajustar foto de perfil"
      onCancel={(e) => {
        e.preventDefault()
        onCancel()
      }}
    >
      <h2 className="avatar-cropper__title">Ajustar foto</h2>
      <div
        ref={stage}
        className="avatar-cropper__stage"
        style={{ width: VIEW, height: VIEW }}
        tabIndex={0}
        role="group"
        aria-label="Área de enquadramento. Use as setas para mover a foto."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
      >
        {url && (
          <img
            ref={image}
            className="avatar-cropper__image"
            src={url}
            alt=""
            draggable="false"
            onLoad={(e) => setSize({ width: e.target.naturalWidth, height: e.target.naturalHeight })}
            onError={() => onError('Não foi possível abrir essa imagem. Tente outro arquivo.')}
            style={
              size
                ? {
                    width: size.width * base,
                    height: size.height * base,
                    transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
                  }
                : { visibility: 'hidden' }
            }
          />
        )}
        <span className="avatar-cropper__mask" aria-hidden="true" />
      </div>

      <label className="avatar-cropper__zoom">
        <span aria-hidden="true">−</span>
        <input
          type="range"
          min="1"
          max={MAX_ZOOM}
          step="0.01"
          value={view.zoom}
          aria-label="Zoom"
          onChange={(e) => zoomTo(() => Number(e.target.value))}
        />
        <span aria-hidden="true">+</span>
      </label>
      <p className="form__note">Arraste para enquadrar.</p>

      <div className="avatar-cropper__actions">
        <button type="button" className="btn btn--sm btn--ghost" onClick={onCancel} disabled={saving}>Cancelar</button>
        <button type="button" className="btn btn--sm" onClick={confirm} disabled={!size || saving}>
          {saving ? 'Preparando…' : 'Usar foto'}
        </button>
      </div>
    </dialog>
  )
}
