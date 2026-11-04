// Etiqueta ao lado do @ da pessoa. Hoje só existe a de admin.
export default function ProfileTag({ role }) {
  if (role !== 'admin') return null
  return <span className="profile-tag">Admin</span>
}
