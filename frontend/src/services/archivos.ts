/** Lectura de archivos elegidos en un formulario. */

/** Devuelve el archivo como texto «data:», el formato que acepta el servidor y muestra una imagen. */
export function leerArchivo(archivo: File, mensaje: string) {
  return new Promise<string>((resolve, reject) => {
    const lector = new FileReader()
    lector.onload = () => resolve(String(lector.result))
    lector.onerror = () => reject(new Error(mensaje))
    lector.readAsDataURL(archivo)
  })
}

/** Comprueba el tipo y el tamaño de una foto antes de leerla. El servidor repite la revisión. */
export function leerFoto(archivo: File) {
  if (!['image/jpeg', 'image/png'].includes(archivo.type) || archivo.size > 2000000)
    return Promise.reject(new Error('Elige una imagen JPG o PNG de hasta 2 MB.'))
  return leerArchivo(archivo, 'No se pudo leer la foto. Selecciona otra imagen.')
}
