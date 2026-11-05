import { useEffect, useRef, useState } from 'react'

// Imagem com brilho de "carregando" no próprio lugar, até o arquivo chegar.
// O tamanho vem do CSS de quem usa: sem altura, não há onde mostrar o brilho.
export default function LoadingImage({ src, className = '', alt = '', ...props }) {
  const image = useRef(null)
  const [settledSrc, setSettledSrc] = useState(null)

  // Imagem já em cache pode terminar antes de o onLoad ser ligado.
  useEffect(() => {
    if (image.current?.complete) setSettledSrc(src)
  }, [src])

  const settle = () => setSettledSrc(src)
  const classes = `${className} ${settledSrc === src ? '' : 'skeleton'}`.trim()

  return <img ref={image} src={src} alt={alt} className={classes} onLoad={settle} onError={settle} {...props} />
}
