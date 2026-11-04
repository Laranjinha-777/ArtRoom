const PATH =
  'M12 20.5s-7.5-4.6-9.6-9.3C1 7.9 2.9 4.5 6.3 4.5c2.2 0 3.9 1.2 5.7 3.4 1.8-2.2 3.5-3.4 5.7-3.4 3.4 0 5.3 3.4 3.9 6.7-2.1 4.7-9.6 9.3-9.6 9.3z'

// Coração em traço, no estilo dos outros ícones da tela; filled o preenche.
export default function HeartIcon({ filled = false, className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATH} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}
