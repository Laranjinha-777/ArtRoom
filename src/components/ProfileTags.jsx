// O que a conta pode fazer com as tags dos outros. Dev é a conta mestre e é
// sempre também admin. Quem garante essas regras de verdade é o banco.
export const accountAccess = (profile) => ({
  isAdmin: profile?.role === 'admin',
  isDev: profile?.role === 'admin' && Boolean(profile?.tags?.includes('dev')),
})

// Tags guardadas na conta. A de Admin não entra aqui: ela é o próprio cargo.
export const EDITABLE_TAGS = {
  beta_tester: { label: 'Beta tester', className: 'profile-tag--beta' },
  dev: { label: 'Dev', className: 'profile-tag--dev' },
}

export function ProfileTag({ tag }) {
  const { label, className } = EDITABLE_TAGS[tag]
  return <span className={`profile-tag ${className}`}>{label}</span>
}

// Etiquetas ao lado do @ da pessoa; nada se ela não tiver nenhuma.
export default function ProfileTags({ role, tags }) {
  const known = (tags ?? []).filter((tag) => EDITABLE_TAGS[tag])
  if (role !== 'admin' && !known.length) return null
  return (
    <span className="profile-tags">
      {role === 'admin' && <span className="profile-tag">Admin</span>}
      {known.map((tag) => (
        <ProfileTag key={tag} tag={tag} />
      ))}
    </span>
  )
}
