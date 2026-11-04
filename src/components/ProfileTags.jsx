// O que a conta pode fazer com as tags dos outros. Dev é a conta mestre e é
// sempre também admin. Vem de role e tags, nunca de hidden_tags: esconder uma
// tag não muda permissão. Quem garante essas regras de verdade é o banco.
export const accountAccess = (profile) => ({
  isAdmin: profile?.role === 'admin',
  isDev: profile?.role === 'admin' && Boolean(profile?.tags?.includes('dev')),
})

// Tags guardadas na conta. A de Admin não entra aqui: ela é o próprio cargo.
export const EDITABLE_TAGS = {
  beta_tester: { label: 'Beta tester', className: 'profile-tag--beta' },
  dev: { label: 'Dev', className: 'profile-tag--dev' },
}

const ALL_TAGS = { admin: { label: 'Admin', className: '' }, ...EDITABLE_TAGS }

export function ProfileTag({ tag }) {
  const { label, className } = ALL_TAGS[tag]
  return <span className={`profile-tag ${className}`}>{label}</span>
}

// Todas as tags que a conta tem, escondidas ou não.
export function heldTags(role, tags) {
  return [...(role === 'admin' ? ['admin'] : []), ...(tags ?? []).filter((tag) => EDITABLE_TAGS[tag])]
}

// Tags ao lado do @ da pessoa, sem as que ela escondeu; nada se não sobrar nenhuma.
export default function ProfileTags({ role, tags, hidden }) {
  const visible = heldTags(role, tags).filter((tag) => !hidden?.includes(tag))
  if (!visible.length) return null
  return (
    <span className="profile-tags">
      {visible.map((tag) => (
        <ProfileTag key={tag} tag={tag} />
      ))}
    </span>
  )
}
