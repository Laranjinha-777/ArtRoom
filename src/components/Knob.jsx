import { useEffect, useRef } from 'react'

const SWEEP = 270 // graus entre o mínimo e o máximo
const DRAG_PX = 160 // arrasto vertical que vai do mínimo ao máximo
const CLICK_TOLERANCE = 4

// Botão giratório de TV antiga. Gira arrastando para cima/baixo, com a
// roda do mouse ou com as setas do teclado; um clique sem arrastar chama
// onClick (no canal, pula para o próximo).
export default function Knob({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  valueText,
  onChange,
  onClick,
  disabled = false,
  size = 'md',
  className = '',
}) {
  const ref = useRef(null)
  const drag = useRef(null)
  const lastSent = useRef(value)
  const range = Math.max(max - min, 1)
  const angle = -SWEEP / 2 + ((value - min) / range) * SWEEP

  const clamp = (v) => Math.min(max, Math.max(min, Math.round(v / step) * step))
  const emit = (v) => {
    const next = clamp(v)
    if (next === lastSent.current) return
    lastSent.current = next
    onChange?.(next)
  }

  useEffect(() => {
    lastSent.current = value
  }, [value])

  // Roda do mouse: o listener do React é passivo e não impediria a rolagem.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onWheel = (e) => {
      if (disabled) return
      e.preventDefault()
      emit(lastSent.current + (e.deltaY < 0 ? step : -step))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })

  const onPointerDown = (e) => {
    if (disabled) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, start: value, moved: false }
  }
  const onPointerMove = (e) => {
    const d = drag.current
    if (!d) return
    const dy = d.y - e.clientY
    if (Math.abs(dy) > CLICK_TOLERANCE) d.moved = true
    if (d.moved) emit(d.start + (dy / DRAG_PX) * range)
  }
  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    if (d && !d.moved) onClick?.()
  }

  const onKeyDown = (e) => {
    if (disabled) return
    const moves = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step }
    if (e.key in moves) emit(lastSent.current + moves[e.key])
    else if (e.key === 'Home') emit(min)
    else if (e.key === 'End') emit(max)
    else if (e.key === 'Enter' || e.key === ' ') onClick?.()
    else return
    e.preventDefault()
    // As setas também trocam de canal na página; aqui valem só para o botão.
    e.stopPropagation()
  }

  return (
    <div className={`knob knob--${size} ${disabled ? 'is-disabled' : ''} ${className}`}>
      <div
        ref={ref}
        className="knob__dial"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={valueText}
        aria-disabled={disabled || undefined}
        title={valueText ? `${label}: ${valueText}` : label}
        style={{ '--knob-angle': `${angle}deg` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={onKeyDown}
      >
        <span className="knob__cap" />
      </div>
      <span className="knob__label" aria-hidden="true">{label}</span>
    </div>
  )
}
