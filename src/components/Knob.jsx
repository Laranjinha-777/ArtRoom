import { useEffect, useRef, useState } from 'react'

const SWEEP = 270 // graus entre o mínimo e o máximo
const CLICK_TOLERANCE = 4
const BUBBLE_MS = 900

// Botão giratório de TV antiga. Gira acompanhando o dedo/mouse em volta
// do centro (como um botão de verdade), com a roda do mouse ou com as
// setas do teclado. O giro é contado pela diferença entre um movimento e
// o seguinte, então o valor anda de pouco em pouco (…98, 99, 100) e para
// nas pontas: nunca pula de 100 para 0 dando a volta. Um clique sem arrastar chama onClick (no canal,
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
  // sentido horário; null se estiver em cima do centro (ângulo instável).
  const angleAt = (e) => {
    const { cx, cy } = drag.current
    if (Math.hypot(e.clientX - cx, e.clientY - cy) < 6) return null
    return (Math.atan2(e.clientX - cx, cy - e.clientY) * 180) / Math.PI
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
      amount: value, // valor contínuo, antes de arredondar para o passo
      lastAngle: null,
    }
    drag.current.lastAngle = angleAt(e)
  }
  const onPointerMove = (e) => {
    const d = drag.current
    if (!d) return
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > CLICK_TOLERANCE) {
      d.moved = true
      setDragging(true)
    }
    if (!d.moved) return
    const angle = angleAt(e)
    if (angle === null) return
    if (d.lastAngle !== null) {
      // Diferença no menor caminho (−180°…180°), para não dar a volta.
      let delta = angle - d.lastAngle
      if (delta > 180) delta -= 360
      if (delta < -180) delta += 360
      d.amount = Math.min(max, Math.max(min, d.amount + (delta / SWEEP) * range))
      emit(d.amount)
    }
    d.lastAngle = angle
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
    const moves = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: step * 10, PageDown: -step * 10 }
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
