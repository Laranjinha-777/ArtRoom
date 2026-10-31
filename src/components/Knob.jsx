import { useEffect, useRef, useState } from 'react'

const SWEEP = 270 // graus entre o mínimo e o máximo
const CLICK_TOLERANCE = 4
const BUBBLE_MS = 900

// Botão giratório de TV antiga. Gira seguindo o ângulo do dedo/mouse em
// volta do centro (como um botão de verdade), com a roda do mouse ou com
// as setas do teclado. Um clique sem arrastar chama onClick (no canal,
// pula para o próximo). Enquanto gira, um balão mostra o valor (display).
export default function Knob({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  valueText,
  display,
  onChange,
  onClick,
  disabled = false,
  size = 'md',
  className = '',
}) {
  const ref = useRef(null)
  const drag = useRef(null)
  const lastSent = useRef(value)
  const bubbleTimer = useRef(null)
  const [dragging, setDragging] = useState(false)
  const [bubble, setBubble] = useState(false)
  const range = Math.max(max - min, 1)
  const angle = -SWEEP / 2 + ((value - min) / range) * SWEEP

  const clamp = (v) => Math.min(max, Math.max(min, Math.round(v / step) * step))

  const flashBubble = () => {
    setBubble(true)
    clearTimeout(bubbleTimer.current)
    bubbleTimer.current = setTimeout(() => setBubble(false), BUBBLE_MS)
  }

  const emit = (v) => {
    flashBubble()
    const next = clamp(v)
    if (next === lastSent.current) return
    lastSent.current = next
    onChange?.(next)
  }

  useEffect(() => {
    lastSent.current = value
  }, [value])

  useEffect(() => () => clearTimeout(bubbleTimer.current), [])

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

  // Ângulo do ponteiro em volta do centro: 0° em cima, positivo no
  // sentido horário. Fora do arco (embaixo) não muda nada.
  const valueAt = (e) => {
    const { cx, cy } = drag.current
    const deg = (Math.atan2(e.clientX - cx, cy - e.clientY) * 180) / Math.PI
    if (Math.abs(deg) > SWEEP / 2 + 15) return null
    const clampedDeg = Math.max(-SWEEP / 2, Math.min(SWEEP / 2, deg))
    return min + ((clampedDeg + SWEEP / 2) / SWEEP) * range
  }

  const onPointerDown = (e) => {
    if (disabled) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus()
    const box = e.currentTarget.getBoundingClientRect()
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      cx: box.left + box.width / 2,
      cy: box.top + box.height / 2,
      moved: false,
    }
  }
  const onPointerMove = (e) => {
    const d = drag.current
    if (!d) return
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > CLICK_TOLERANCE) {
      d.moved = true
      setDragging(true)
    }
    if (!d.moved) return
    const v = valueAt(e)
    if (v !== null) emit(v)
  }
  const onPointerUp = () => {
    const d = drag.current
    drag.current = null
    setDragging(false)
    if (d && !d.moved) {
      onClick?.()
      if (onClick) flashBubble()
    }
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
    <div className={`knob knob--${size} ${disabled ? 'is-disabled' : ''} ${dragging ? 'is-dragging' : ''} ${className}`}>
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
        onPointerCancel={() => {
          drag.current = null
          setDragging(false)
        }}
        onKeyDown={onKeyDown}
      >
        <span className="knob__cap" />
        {display !== undefined && (
          <span className={`knob__bubble ${bubble || dragging ? 'is-visible' : ''}`} aria-hidden="true">
            {display}
          </span>
        )}
      </div>
      <span className="knob__label" aria-hidden="true">{label}</span>
    </div>
  )
}
