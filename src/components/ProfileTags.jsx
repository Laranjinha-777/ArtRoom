// O que a conta pode fazer com as tags dos outros. Dev é a conta mestre e é
// sempre também admin. Vem de role e tags, nunca de hidden_tags: esconder uma
// tag não muda permissão. Quem garante essas regras de verdade é o banco.
export const accountAccess = (profile) => ({
  isAdmin: profile?.role === 'admin',
  isDev: profile?.role === 'admin' && Boolean(profile?.tags?.includes('dev')),
})

// Tags guardadas na conta, na ordem em que aparecem. A de Admin não entra aqui:
// ela é o próprio cargo. Só Dev dá permissão; as outras são só de aparência.
export const EDITABLE_TAGS = {
  co_founder: { label: 'Co-Founder', className: 'profile-tag--founder' },
  technical_lead: { label: 'Technical-Lead', className: 'profile-tag--lead' },
  art_director: { label: 'Art-Director', className: 'profile-tag--art' },
  dev: { label: 'Dev', className: 'profile-tag--dev' },
  beta_tester: { label: 'Beta tester', className: 'profile-tag--beta' },
}

const ALL_TAGS = { admin: { label: 'Admin', className: '' }, ...EDITABLE_TAGS }

export function ProfileTag({ tag }) {
  const { label, className } = ALL_TAGS[tag]
  return <span className={`profile-tag ${className}`}>{label}</span>
}

// Todas as tags que a conta tem, escondidas ou não.
export function heldTags(role, tags) {
  return [...(role === 'admin' ? ['admin'] : []), ...Object.keys(EDITABLE_TAGS).filter((tag) => tags?.includes(tag))]
}

const PERIOD_LABELS = { weekly: 'semanal', monthly: 'mensal' }
const formatAwardDate = (date) => date.split('-').reverse().join('/')

const DONOR_LABELS = { bronze: 'Bronze', prata: 'Prata', ouro: 'Ouro', diamante: 'Diamante' }

// Top 1 a 5 da apuração de segunda-feira, medalha de doador ou Realeza. A data
// aparece ao passar o mouse ou, no celular, ao tocar (por isso o tabIndex).
function AwardTag({ award }) {
  if (award.royal) {
    return (
      <span className="profile-tag award-tag award-tag--royal" tabIndex={0} data-date="Apoia todo mês" aria-label="Realeza. Apoia todo mês">
        👑 Realeza
      </span>
    )
  }
  if (award.donor) {
    const since = `Desde ${formatAwardDate(award.date)}`
    return (
      <span className={`profile-tag award-tag award-tag--${award.donor}`} tabIndex={0} data-date={since} aria-label={`Doador ${DONOR_LABELS[award.donor]}. ${since}`}>
        {DONOR_LABELS[award.donor]}
      </span>
    )
  }
  const date = `Ganha em ${formatAwardDate(award.date)}`
  return (
    <span className={`profile-tag award-tag award-tag--${award.rank}`} tabIndex={0} data-date={date} aria-label={`Top ${award.rank} ${PERIOD_LABELS[award.period]}. ${date}`}>
      Top {award.rank} {PERIOD_LABELS[award.period]}
    </span>
  )
}

// Tags ao lado do @ da pessoa, sem as que ela escondeu; nada se não sobrar nenhuma.
export default function ProfileTags({ role, tags, hidden, awards }) {
  const visible = heldTags(role, tags).filter((tag) => !hidden?.includes(tag))
  if (!visible.length && !awards?.length) return null
  return (
    <span className="profile-tags">
      {awards?.map((award) => (
        <AwardTag key={award.period ?? award.donor ?? 'royal'} award={award} />
      ))}
      {visible.map((tag) => (
        <ProfileTag key={tag} tag={tag} />
      ))}
    </span>
  )
}
