import { useState } from 'react'
import { GREEN, ORANGE, isReadableColor } from '../lib/accent.js'

// Escolha de cor conforme o que a conta pode usar. value null: "Padrão".
// access: 'orange' mostra verde e laranja; 'free' mostra também qualquer cor.
// showDefault false: sem "Padrão", e nada escolhido conta como verde (o site).
export default function ColorChoice({ access, value: rawValue, onChange, disabled, showDefault = true }) {
  const [problem, setProblem] = useState('')
  if (access !== 'orange' && access !== 'free') return null

  const value = showDefault ? rawValue : (rawValue ?? GREEN)
  const presets = [
    ...(showDefault ? [{ hex: null, label: 'Padrão' }] : []),
    { hex: GREEN, label: 'Verde' },
    { hex: ORANGE, label: 'Laranja' },
  ]
  const isCustom = value && value !== GREEN && value !== ORANGE

  const pickCustom = (hex) => {
    if (!isReadableColor(hex)) return setProblem('Essa cor é escura demais para ler. Escolha uma mais clara.')
    setProblem('')
    onChange(hex)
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
            onClick={() => {
              setProblem('')
              onChange(hex)
            }}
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
              value={isCustom ? value : ORANGE}
              disabled={disabled}
              onChange={(e) => pickCustom(e.target.value)}
              aria-label="Escolher qualquer cor"
            />
            Outra cor
          </label>
        )}
      </div>
      {problem && <small className="form__error">{problem}</small>}
    </div>
  )
}
