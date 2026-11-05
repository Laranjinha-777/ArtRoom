// Formas que seguram o lugar do conteúdo enquanto ele carrega. Cada lista
// repete o desenho da versão pronta, para a tela não pular quando os dados
// chegam. Para leitor de tela, o grupo inteiro é um único aviso de "carregando".

export default function Skeleton({ className = '', width, height }) {
  return <span className={`skeleton ${className}`} style={{ width, height }} aria-hidden="true" />
}

export function SkeletonGroup({ label = 'Carregando', className, children }) {
  return (
    <div className={className} role="status" aria-label={label}>
      {children}
    </div>
  )
}

const times = (count) => Array.from({ length: count }, (_, i) => i)

export function RoomGridSkeleton({ count = 3, label = 'Carregando salas' }) {
  return (
    <SkeletonGroup label={label}>
      <ul className="room-grid">
        {times(count).map((i) => (
          <li key={i} className="room-card">
            <div className="room-card__cover skeleton" />
            <div className="room-card__body">
              <Skeleton className="skeleton--text" width="70%" />
              <Skeleton className="skeleton--small" width="90%" />
            </div>
            <div className="room-card__actions">
              <Skeleton className="skeleton--key" width="84px" />
              <Skeleton className="skeleton--key" width="72px" />
            </div>
          </li>
        ))}
      </ul>
    </SkeletonGroup>
  )
}

export function TopListSkeleton({ count = 5 }) {
  return (
    <SkeletonGroup label="Carregando o ranking">
      <ol className="top-list">
        {times(count).map((i) => (
          <li key={i}>
            <div className="top-row">
              <Skeleton className="skeleton--rank" />
              <span className="top-row__cover skeleton" />
              <span className="top-row__info">
                <Skeleton className="skeleton--text" width="55%" />
                <span className="top-row__artist">
                  <Skeleton className="top-row__avatar skeleton--round" />
                  <Skeleton className="skeleton--small" width="110px" />
                </span>
              </span>
              <Skeleton className="skeleton--rank" width="48px" />
            </div>
          </li>
        ))}
      </ol>
    </SkeletonGroup>
  )
}

export function UserListSkeleton({ count = 5 }) {
  return (
    <SkeletonGroup label="Carregando contas">
      <ul className="user-list">
        {times(count).map((i) => (
          <li key={i} className="user-row">
            <Skeleton className="user-row__avatar skeleton--round" />
            <div className="user-row__info">
              <Skeleton className="skeleton--text" width="35%" />
              <Skeleton className="skeleton--small" width="55%" />
            </div>
            <div className="user-row__actions">
              <Skeleton className="skeleton--key" width="92px" />
              <Skeleton className="skeleton--key" width="72px" />
            </div>
          </li>
        ))}
      </ul>
    </SkeletonGroup>
  )
}

export function IdentitySkeleton({ showEmail = true }) {
  return (
    <div className="identity">
      <Skeleton className="identity__avatar skeleton--round" />
      <div className="identity__text skeleton-grow">
        <Skeleton className="skeleton--text" width="40%" />
        {showEmail && <Skeleton className="skeleton--small" width="60%" />}
      </div>
    </div>
  )
}

export function FieldSkeleton({ tall = false }) {
  return (
    <div className="form__field">
      <Skeleton className="skeleton--small" width="120px" />
      <Skeleton className={tall ? 'skeleton--area' : 'skeleton--input'} />
    </div>
  )
}

export function ProfileFormSkeleton() {
  return (
    <SkeletonGroup label="Carregando perfil" className="skeleton-stack">
      <IdentitySkeleton />
      <FieldSkeleton />
      <div className="form__row">
        <FieldSkeleton />
        <FieldSkeleton />
      </div>
    </SkeletonGroup>
  )
}

export function StatsSkeleton({ labels }) {
  return (
    <div className="stats" role="status" aria-label="Carregando números">
      {labels.map((label) => (
        <div key={label} className="stat">
          <Skeleton className="stat__value skeleton--stat" />
          <span className="stat__label">{label}</span>
        </div>
      ))}
    </div>
  )
}

export function TextSkeleton({ lines = 2 }) {
  return (
    <SkeletonGroup className="skeleton-stack skeleton-stack--tight">
      {times(lines).map((i) => (
        <Skeleton key={i} className="skeleton--text" width={i === lines - 1 ? '60%' : '100%'} />
      ))}
    </SkeletonGroup>
  )
}
