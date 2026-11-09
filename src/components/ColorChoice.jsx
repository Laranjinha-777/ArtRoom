import { useEffect, useRef, useState } from 'react'
import { GREEN, ORANGE, liftToReadable } from '../lib/accent.js'

// Espera a pessoa parar de arrastar no seletor antes de salvar.
const SAVE_DELAY_MS = 350

// Escolha de cor conforme o que a conta pode usar. value null: "Padrão".
// access: 'orange' mostra verde e laranja; 'free' mostra também qualquer cor.
// showDefault false: sem "Padrão", e nada escolhido conta como verde (o site).
// defaultLabel: nome da opção "sem cor própria".
export default function ColorChoice({ access, value: rawValue, onChange, disabled, showDefault = true, defaultLabel = 'Padrão' }) {
  const [draft, setDraft] = useState(null) // cor no seletor enquanto arrasta
  const [adjusted, setAdjusted] = useState(false)
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  if (access !== 'orange' && access !== 'free') return null

  const value = showDefault ? rawValue : (rawValue ?? GREEN)
  const presets = [
    ...(showDefault ? [{ hex: null, label: defaultLabel }] : []),
    { hex: GREEN, label: 'Verde' },
    { hex: ORANGE, label: 'Laranja' },
  ]
  const isCustom = value && value !== GREEN && value !== ORANGE

  const pickPreset = (hex) => {
    clearTimeout(timer.current)
    setDraft(null)
    setAdjusted(false)
    onChange(hex)
  }

  const pickCustom = (hex) => {
    setDraft(hex)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const readable = liftToReadable(hex)
      setAdjusted(readable !== hex)
      setDraft(null)
      onChange(readable)
    }, SAVE_DELAY_MS)
  }

  return (
    <div className="color-choice">
      <div className="color-choice__options" role="radiogroup" aria-label="Cor">
        {presets.map(({ hex, label }) => (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={value === hex}
            className={`color-choice__option ${value === hex ? 'is-selected' : ''}`}
            disabled={disabled}
            onClick={() => pickPreset(hex)}
          >
            {hex && <span className="color-choice__swatch" style={{ background: hex }} aria-hidden="true" />}
            {label}
          </button>
        ))}
        {access === 'free' && (
          <label className={`color-choice__option ${isCustom ? 'is-selected' : ''}`}>
            <input
              type="color"
              className="color-choice__input"
              value={draft ?? (isCustom ? value : ORANGE)}
              onChange={(e) => pickCustom(e.target.value)}
              aria-label="Escolher qualquer cor"
            />
            Outra cor
          </label>
        )}
      </div>
      {adjusted && <small className="form__note">Clareamos um pouco essa cor para dar para ler no fundo escuro.</small>}
    </div>
  )
}
