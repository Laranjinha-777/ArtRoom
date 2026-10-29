import { useEffect, useRef } from 'react'

// Chiado de TV fora do ar, desenhado num canvas pequeno e ampliado via CSS.
export default function Static() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const { width, height } = canvas
    const image = ctx.createImageData(width, height)
    let frame

    const draw = () => {
      const data = image.data
      for (let i = 0; i < data.length; i += 4) {
        const v = Math.random() * 255
        data[i] = data[i + 1] = data[i + 2] = v
        data[i + 3] = 255
      }
      ctx.putImageData(image, 0, 0)
      frame = requestAnimationFrame(draw)
    }
    draw()

    return () => cancelAnimationFrame(frame)
  }, [])

  return <canvas ref={canvasRef} className="static" width={160} height={120} />
}
