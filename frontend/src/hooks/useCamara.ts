import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { mensajeError } from '../services/api'

const ANCHO = 640
const PAUSA_MS = 220
const causas: Record<string, string> = {
  NotAllowedError: 'Permite el acceso a la cámara en los ajustes del sitio y vuelve a intentarlo.',
  NotFoundError: 'No se encontró una cámara. Conecta una o usa el lector USB.',
  NotReadableError: 'La cámara está ocupada o no responde. Cierra otras aplicaciones que la usen y vuelve a intentarlo.',
  OverconstrainedError: 'La cámara seleccionada ya no está disponible. Vuelve a activar la selección automática.',
}

/**
 * Enciende la cámara, busca un código QR en la imagen y la apaga al encontrarlo. La lectura ocurre en
 * el propio equipo: ninguna imagen sale hacia el servidor.
 */
export function useCamara(alLeer: (texto: string) => void, alFallar: (mensaje: string) => void) {
  const video = useRef<HTMLVideoElement>(null)
  const [encendida, encender] = useState(false)
  const [camaras, listar] = useState<MediaDeviceInfo[]>([])
  const [elegida, elegir] = useState('')
  // Las funciones más recientes se guardan aparte para no reiniciar la cámara en cada cambio.
  const avisos = useRef({ alLeer, alFallar })
  useEffect(() => { avisos.current = { alLeer, alFallar } })

  useEffect(() => {
    if (!encendida) return
    let activo = true
    let transmision: MediaStream | undefined
    let timer = 0
    const lienzo = document.createElement('canvas')
    const dibujo = lienzo.getContext('2d', { willReadFrequently: true })

    function apagar(mensaje: string) {
      if (!activo) return
      encender(false)
      elegir('')
      avisos.current.alFallar(mensaje)
    }
    // Si otra aplicación toma la cámara o se desconecta, el último fotograma se queda congelado.
    const interrumpir = () => apagar('Se interrumpió la cámara. Vuelve a activarla para leer la credencial.')

    function buscar(v: HTMLVideoElement) {
      if (!activo || !dibujo || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return
      lienzo.width = ANCHO
      lienzo.height = Math.round((ANCHO * v.videoHeight) / v.videoWidth)
      dibujo.drawImage(v, 0, 0, ANCHO, lienzo.height)
      const lectura = jsQR(dibujo.getImageData(0, 0, ANCHO, lienzo.height).data, ANCHO, lienzo.height)
      if (!lectura) return
      encender(false)
      avisos.current.alLeer(lectura.data)
    }

    async function abrir() {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error('La cámara necesita HTTPS o acceso local. También puedes usar un lector USB.')
      transmision = await navigator.mediaDevices.getUserMedia({
        video: elegida ? { deviceId: { exact: elegida } } : { facingMode: { ideal: 'environment' } },
      })
      const v = video.current
      if (!activo || !v) {
        transmision.getTracks().forEach((pista) => pista.stop())
        return
      }
      const pista = transmision.getVideoTracks()[0]
      if (!pista || pista.readyState === 'ended') return interrumpir()
      pista.addEventListener('ended', interrumpir, { once: true })
      v.srcObject = transmision
      await v.play()
      const equipos = await navigator.mediaDevices.enumerateDevices?.().catch(() => []) ?? []
      if (!activo) return
      listar(equipos.filter((d) => d.kind === 'videoinput'))
      timer = window.setInterval(() => buscar(v), PAUSA_MS)
    }

    abrir().catch((e) => apagar(e instanceof DOMException
      ? causas[e.name] ?? 'No se pudo abrir la cámara. Revisa el dispositivo y vuelve a intentarlo.'
      : mensajeError(e)))
    return () => {
      activo = false
      window.clearInterval(timer)
      // Hay que soltar la cámara: si no, el teléfono la deja encendida.
      transmision?.getTracks().forEach((pista) => {
        pista.removeEventListener('ended', interrumpir)
        pista.stop()
      })
    }
  }, [encendida, elegida])

  return { video, encendida, encender, camaras, elegida, elegir }
}
