// O script do AdSense só entra na página da TV, e só depois que um canal aparece
// na tela. Antes disso a página fica em "SINTONIZANDO" ou "SEM SINAL", e o Google
// recusa anúncios em telas sem conteúdo (política "screens without publisher-content").
// Nas outras páginas (login, perfil, admin…) ele nem é carregado.
const CLIENT = 'ca-pub-8831218372572742'

export function loadAdsense() {
  if (document.querySelector('script[data-artroom-adsense]')) return
  const script = document.createElement('script')
  script.async = true
  script.crossOrigin = 'anonymous'
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`
  script.dataset.artroomAdsense = ''
  document.head.appendChild(script)
}
