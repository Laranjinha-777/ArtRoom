import { SOCIALS, socialUrl } from '../lib/social.js'

// Ícones simples (traço), no tamanho do texto ao redor.
export function SocialIcon({ network }) {
  if (network === 'instagram') {
    return (
      <svg className="social-icon" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="17.5" cy="6.5" r="1.3" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg className="social-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <text x="12" y="16.6" textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="Georgia, serif" fill="currentColor">
        P
      </text>
    </svg>
  )
}

// Links do artista (Instagram/Pinterest) para a TV; nada se não houver.
export default function SocialLinks({ instagram, pinterest, className = '' }) {
  if (!instagram && !pinterest) return null
  return (
    <span className={`social-links ${className}`}>
      {instagram && (
        <a href={socialUrl('instagram', instagram)} target="_blank" rel="noreferrer" aria-label={`Instagram @${instagram}`} title={`Instagram @${instagram}`}>
          <SocialIcon network="instagram" />
        </a>
      )}
      {pinterest && (
        <a href={socialUrl('pinterest', pinterest)} target="_blank" rel="noreferrer" aria-label={`Pinterest ${pinterest}`} title={`Pinterest ${pinterest}`}>
          <SocialIcon network="pinterest" />
        </a>
      )}
    </span>
  )
}

// Crédito do artista na TV. Com uma rede só, o nome e o ícone inteiros levam
// a ela; com as duas, cada ícone leva à sua rede.
export function ArtistCredit({ author, instagram, pinterest }) {
  const only = instagram && !pinterest ? 'instagram' : pinterest && !instagram ? 'pinterest' : null

  if (only) {
    const name = SOCIALS[only].name
    return (
      <a
        className="tv__credit tv__credit--link"
        href={socialUrl(only, instagram ?? pinterest)}
        target="_blank"
        rel="noreferrer"
        aria-label={`Por ${author}: abrir no ${name}`}
        title={`Abrir no ${name}`}
      >
        <span>por {author}</span>
        <SocialIcon network={only} />
      </a>
    )
  }

  return (
    <div className="tv__credit">
      <span>por {author}</span>
      <SocialLinks instagram={instagram} pinterest={pinterest} />
    </div>
  )
}
