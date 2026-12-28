const {
  chromium,
} = require('playwright')
const path = require('path')
// Verifica la imagen recibida al volver a consultar la API, no solo la previsualización local.
async function verificarFoto(contenedor) {
  const foto = contenedor.locator('.foto-directorio img')
  await foto.waitFor({state:'visible'})
  await foto.evaluate(img => img.decode())
  if (!(await foto.evaluate(img => img.naturalWidth === 40 && img.src.startsWith('data:image/jpeg;base64,')))) {
    throw Error('La foto guardada no se recuperó desde el directorio')
  }
}

async function run() {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  })
  try {
    for (const width of [1440, 390, 820]) {
      const p = await browser.newPage({ viewport: { width, height: 900 } })
      p.setDefaultTimeout(4500)
      let errores = 0
      p.on('pageerror', (e) => {
        errores++
        console.log(
          'Excepción de interfaz',
          e.name,
          e.message.match(
            /Cannot access|before initialization|is not defined|is not a function|undefined|null/g,
          ),
        )
      })
      p.on('response', (r) => {
        if (r.status() >= 400 && r.status() !== 401) console.log(r.status(), new URL(r.url()).pathname)
      })
      await p.goto(process.env.TEST_ORIGIN)
      await p.locator('#user').fill(process.env.TEST_ACCOUNT)
      await p.locator('#password').fill('x')
      await p.locator('form button[type=submit]').click()
      await p.locator('[role=alert]').first().waitFor()
      await p.locator('#password').fill(process.env.TEST_LOGIN)
      await p.locator('form button[type=submit]').click()
      await p.locator('nav').waitFor({ state: 'attached' })
      if (width < 980) {
        const menu = p.locator('.nav-movil')
        await menu.click()
        await p.locator('nav').waitFor()
        await p.keyboard.press('Escape')
        await p.locator('nav').waitFor({ state:'hidden' })
        if (!(await menu.evaluate((el) => document.activeElement === el))) throw Error('Se perdió el foco del menú')
      }
      let idPendiente
      for (const section of [
        'Inicio',
        'Usuarios',
        'Pasantes',
        'Horarios',
        'Control QR',
        'Asistencia',
        'Reportes',
        'Auditoría',
        'Mi perfil',
      ]) {
        const btn = p.locator('nav button').filter({ hasText: section }).first()
        if (!(await btn.isVisible())) await p.locator('button[aria-expanded]').first().click()
        await btn.click()
        await p.waitForTimeout(340)
        const fallos = await p.locator('[role=alert]:visible').count()
        const exceso = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
        console.log(width, section, 'errores', errores + fallos, 'desborde', exceso)
        if (errores || fallos || exceso > 2) {
          console.log('Revisa alertas visibles')
          process.exitCode = 1
        }
        if (
          process.env.QA_DIR &&
          width === 1440 &&
          ['Inicio', 'Horarios', 'Asistencia', 'Reportes'].includes(section)
        ) {
          if (section === 'Asistencia') await p.locator('.reloj-lista').waitFor()
          await p.screenshot({
            path: path.join(process.env.QA_DIR, section + '.png'),
            animations: 'disabled',
          })
        }
        if (section === 'Usuarios') {
          // Una cuenta puede cambiar de correo sin reemplazar la foto ni la contraseña.
          const directorio = p.locator('.tabla-usuarios')
          const filtro = directorio.locator('input[type=search]')
          for (const [doc, conFoto] of [[process.env.TEST_PERSON, true], [process.env.TEST_PENDING, true], [process.env.TEST_GUARD, false]]) {
            await filtro.fill(doc)
            const fila = directorio.locator('tbody tr').filter({ hasText: doc })
            await fila.getByRole('button', { name: 'Editar', exact: true }).click()
            const modal = p.locator('dialog[open]')
            const correo = 'docencia' + width + '.' + doc + '@example.org'
            await modal.locator('input[name=correo]').fill(correo)
            if (doc === process.env.TEST_PENDING) await modal.locator('input[name=nombres]').fill('Pendiente')
            if (conFoto) {
              const png = await p.evaluate(() => {
                const imagen = document.createElement('canvas')
                imagen.width = imagen.height = 40
                const ctx = imagen.getContext('2d')
                ctx.fillStyle = '#007746'
                ctx.fillRect(0, 0, 40, 40)
                return imagen.toDataURL('image/png').split(',')[1]
              })
              await modal.locator('input[type=file]').setInputFiles({
                name: 'ensayo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64'),
              })
              await modal.getByAltText('Nueva foto').waitFor()
            }
            p.once('dialog', d => d.accept())
            const [respuesta] = await Promise.all([
              p.waitForResponse(r => r.request().method() === 'PUT' && /\/usuarios\/\d+$/.test(r.url())),
              modal.getByRole('button', { name: 'Guardar cambios' }).click(),
            ])
            if (!respuesta.ok()) throw Error('Edición rechazada: ' + respuesta.status())
            if (doc === process.env.TEST_PENDING) idPendiente = new URL(respuesta.url()).pathname.split('/').pop()
            const datos = respuesta.request().postDataJSON()
            if ('requiere_asistencia' in datos || 'password' in datos || !datos.activo ||
                Boolean(datos.fotografia) !== conFoto) throw Error('Campos de edición incorrectos')
            await modal.waitFor({ state: 'detached' })
            await fila.getByText(correo, { exact: true }).waitFor()
            if (conFoto) {
              await verificarFoto(fila)
              await fila.getByRole('button', { name: 'Editar', exact: true }).click()
              await verificarFoto(modal)
              await modal.getByRole('button', { name: 'Cancelar' }).click()
            }
          }
          console.log(width, 'Edición de pasante con foto y guardia sin foto OK')
        }
        if (section === 'Pasantes') {
          await p.getByRole('button', { name: /Nueva ficha/ }).click()
          const selector = p.locator('select[name=id_usuario]')
          // La base de ensayos conserva fichas pendientes con el mismo nombre entre ejecuciones.
          if (!idPendiente) throw Error('No se identificó la cuenta pendiente de esta prueba')
          const opcion = selector.locator('option[value="' + idPendiente + '"]')
          await opcion.waitFor({state:'attached'})
          await selector.selectOption(await opcion.getAttribute('value'))
          await verificarFoto(p.locator('.pasante-identidad'))
          // El directorio muestra 12 fichas por página; se busca la persona como lo haría Docencia.
          await p.getByPlaceholder('Buscar pasante...').fill(process.env.TEST_PERSON)
          await verificarFoto(p.locator('.pasante-tabla tbody tr').filter({hasText:process.env.TEST_PERSON}))
          console.log(width, 'Foto recuperada en la ficha pendiente y en el directorio académico OK')
        }
        if (section === 'Horarios') {
          for (const nombre of ['Día', 'Mes', 'Semana']) {
            await p.getByRole('button', { name: nombre, exact: true }).first().click()
          }
          await p.getByRole('button', { name: 'Asignar horario', exact: false }).first().click()
          const modal = p.locator('dialog[aria-labelledby=titulo-asignar]')
          await modal.waitFor()
          await modal.locator('select').first().selectOption({ index: 0 })
          await modal.locator('button[type=submit]').click()
          await modal.locator('[role=alert]').first().waitFor()
          await p.keyboard.press('Escape')
          await modal.waitFor({ state: 'detached' })
          console.log(width, 'Modal, validación por pasante y Escape OK')
          await p.getByText('Importar horarios', { exact: false }).first().click()
          await p.locator('dialog').first().waitFor()
          await p.keyboard.press('Escape')
        }
      }
      if (width === 1440) {
        const abrir = async (cuenta) => {
          const pagina = await browser.newPage()
          pagina.setDefaultTimeout(5700)
          await pagina.goto(process.env.TEST_ORIGIN)
          await pagina.locator('#user').fill(cuenta)
          await pagina.locator('#password').fill(process.env.TEST_LOGIN)
          await pagina.locator('form button[type=submit]').click()
          await pagina.locator('nav').waitFor({ state: 'attached' })
          return pagina
        }
        const titular = await abrir(process.env.TEST_PERSON)
        const lector = await abrir(process.env.TEST_GUARD)
        /**
         * El mismo recorrido sirve en PC y en teléfono. En una pantalla estrecha se abre primero el
         * menú que se cerró con la selección anterior.
         */
        async function modulo(v, nombre) {
          const boton = v.locator('nav button').filter({ hasText: nombre }).first()
          if (!(await boton.isVisible())) await v.locator('.nav-movil').click()
          await boton.click()
          await v.locator('.dash-heading h1').filter({ hasText: nombre }).waitFor()
          if (await v.locator('[role=alert]:visible').count()) throw Error('Fallo ' + nombre)
        }
        await modulo(titular, 'Mi horario')
        await titular.locator('.personal-calendario article').first().waitFor()
        await modulo(titular, 'Credencial')
        await titular.getByText(/Aún no tienes una credencial activa/).waitFor()
        await modulo(p, 'Pasantes')
        await p.getByPlaceholder('Buscar pasante...').fill(process.env.TEST_PERSON)
        const abrirQR = p.getByRole('button', {name:'Credencial QR',exact:true})
        await abrirQR.click()
        const emitir = p.getByRole('button', {name:'Emitir QR permanente'})
        p.once('dialog', (d) => d.accept())
        const emision = p.waitForResponse((r) => r.url().endsWith('/qr') && r.request().method() === 'POST')
        await emitir.click()
        const codigo = (await (await emision).json()).codigo
        await p.locator('.qr-ficha section svg').waitFor()
        await p.getByRole('button',{name:'Cerrar credencial'}).click()
        await abrirQR.click()
        await p.locator('.qr-ficha section svg').waitFor()
        const credencial = titular.waitForResponse((r) => r.url().endsWith('/credencial'))
        await titular.getByRole('button', {name:'Actualizar credencial'}).click()
        await titular.locator('.qpass > svg').waitFor()
        const qr = (await (await credencial).json()).codigo
        if (qr !== codigo || qr.length!==43) throw Error('No coincide la credencial del titular')
        await modulo(lector, 'Escáner')
        const encender = lector.getByRole('button', { name: 'Activar cámara' })
        // Prueba la recuperación sin tocar la cámara del equipo ni autorizar permisos reales.
        await lector.evaluate(() => {
          navigator.mediaDevices.getUserMedia = async () => {
            throw new DOMException('Ensayo', 'NotAllowedError')
          }
        })
        await encender.click()
        await lector.getByRole('alert').filter({hasText:'Permite el acceso a la cámara'}).waitFor()
        await lector.evaluate(() => {
          navigator.mediaDevices.getUserMedia = async () => {
            const lienzo = document.createElement('canvas')
            lienzo.getContext('2d').fillRect(0, 0, 100, 100)
            return lienzo.captureStream(8)
          }
        })
        await encender.click()
        await lector.waitForFunction(() => document.querySelector('.qscan video')?.videoWidth > 0)
        await lector.evaluate(() => {
          const pista = document.querySelector('.qscan video').srcObject.getVideoTracks()[0]
          pista.dispatchEvent(new Event('ended'))
        })
        await lector.getByRole('alert').filter({hasText:'Se interrumpió la cámara'}).waitFor()
        await encender.waitFor()
        console.log('Permiso denegado y recuperación del lector tras interrumpirse el vídeo OK')
        // La cámara de ensayo recibe el SVG del teléfono en memoria, sin guardar la credencial.
        const dibujo = await titular.locator('.qpass > svg').evaluate((svg) => new XMLSerializer().serializeToString(svg))
        await lector.evaluate((svg) => {
          navigator.mediaDevices.getUserMedia = async () => {
            const marco = document.createElement('canvas')
            marco.width = marco.height = 640
            const ctx = marco.getContext('2d')
            const imagen = new Image()
            imagen.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
            await imagen.decode()
            ctx.fillStyle = 'white'
            ctx.fillRect(0,0,640,640)
            ctx.drawImage(imagen,70,70,500,500)
            const video = marco.captureStream(8)
            const timer = setInterval(() => {
              if (!video.active) clearInterval(timer)
              else ctx.drawImage(imagen,70,70,500,500)
            }, 125)
            return video
          }
        }, dibujo)
        await lector.getByRole('button', {name:'Activar cámara'}).click()
        const consultar = lector.getByRole('button', {name:'Consultar identidad'})
        await consultar.waitFor()
        await consultar.click()
        console.log('QR leído desde el gráfico con cámara simulada OK')
        console.log('Consulta de identidad completada')
        await lector
          .locator('button')
          .filter({ hasText: /^Entrada$/ })
          .first()
          .waitFor()
        if (await lector.getByRole('button', {name:'Entrada',exact:true}).isEnabled()) throw Error('Falta el control de identidad')
        await lector.locator('.qverificar input').check()
        lector.once('dialog', (d) => d.accept())
        await lector
          .locator('button')
          .filter({ hasText: /^Entrada$/ })
          .first()
          .click()
        await lector.waitForTimeout(650)
        console.log('lectura', await lector.locator('[role=alert]').count())
        await lector.setViewportSize({width:390,height:844})
        await lector.locator('.turnos-guardia tbody tr').first().locator('.sin-marca').waitFor()
        if (await lector.evaluate(() => document.documentElement.scrollWidth>innerWidth+2)) throw Error('Desborde del guardia en móvil')
        console.log('Entrada sin hora de salida ficticia OK')
        await lector.getByText('Lector USB').click()
        await lector.locator('#lector-qr').fill(qr)
        await lector.locator('#lector-qr').press('Enter')
        const salida = lector.getByRole('button', {name:'Salida',exact:true})
        await salida.waitFor()
        if (await salida.isEnabled()) throw Error('Debe verificar identidad en cada lectura')
        await lector.locator('.qverificar input').check()
        lector.once('dialog', (d) => d.accept())
        const cierre = lector.waitForResponse(r=>r.url().endsWith('/registrar'))
        await salida.click()
        if (!(await cierre).ok()) throw Error('No se confirmó la salida')
        const turnoGuardia = lector.locator('.turnos-guardia tbody tr').first()
        await turnoGuardia.locator('.hora-salida').waitFor()
        // Se lee la celda de la salida real. El fin previsto del turno también contiene una hora y
        // podría producir un falso positivo.
        const horaReal = await turnoGuardia.locator('.hora-salida').textContent()
        if (!horaReal || !/\d{1,2}:\d{2}/.test(horaReal)) throw Error('No apareció la hora de salida')
        console.log('Salida comprobada en la pantalla del guardia')
        p.once('dialog', (d) => d.accept())
        await p.getByRole('button',{name:'Reemplazar QR'}).click()
        await p.locator('.qr-ficha [role=status]').waitFor()
        const cambio = titular.waitForResponse((r) => r.url().endsWith('/credencial'))
        await titular.getByRole('button', {name:'Actualizar credencial'}).click()
        const distinto = (await (await cambio).json()).codigo
        if (!distinto || distinto===qr) throw Error('No se reemplazó la credencial')
        p.once('dialog', (d) => d.accept())
        await p.getByRole('button',{name:'Desactivar QR'}).click()
        await p.getByRole('button',{name:'Emitir QR permanente'}).waitFor()
        await titular.getByRole('button', {name:'Actualizar credencial'}).click()
        await titular.getByText(/Aún no tienes una credencial activa/).waitFor()
        await p.getByRole('button',{name:'Cerrar credencial'}).click()
        console.log('Reemplazo y revocación en las pantallas OK')
        await modulo(lector, 'Registro de entradas')
        await lector.locator('table tbody tr').first().waitFor()
        await modulo(titular, 'Mi asistencia')
        await titular.locator('.panel-reloj .reloj-personal').first().waitFor()
        await titular.locator('.panel-reloj .reloj-personal').first().click()
        await titular.getByRole('button', {name:'Actualizar credencial'}).waitFor()
        console.log('Mi asistencia y acceso directo al QR comprobados')
        await modulo(p, 'Asistencia')
        if (await p.locator('.balance-periodo').count()) throw Error('Resumen de reportes en Asistencia')
        const jornadaFiltrada = p.waitForResponse(r => r.url().includes('/api/asistencia?') && r.url().includes('estado=Salida'))
        await p.getByRole('button', {name:'Salida pendiente',exact:true}).click()
        if (!(await jornadaFiltrada).ok()) throw Error('No se pudo filtrar las salidas pendientes')
        const jornadasHoy = p.waitForResponse(r => r.url().includes('/api/asistencia?') && !r.url().includes('estado=Salida'))
        await p.getByRole('button', {name:'Hoy',exact:true}).click()
        if (!(await jornadasHoy).ok()) throw Error('No se recuperó la asistencia de hoy')
        const lista=p.locator('.reloj-lista')
        await lista.locator('.reloj-fila').first().waitFor()
        await lista.locator('.reloj-buscador input').fill('buscar sin coincidencias 001')
        await lista.getByRole('status').waitFor()
        await lista.locator('.reloj-buscador input').fill('')
        await lista.locator('.reloj-fila button').first().click()
        await lista.locator('.reloj-detalle:visible .reloj-pasos').first().waitFor()
        if (await lista.locator('.reloj-detalle:visible').count() !== 1) throw Error('Detalle duplicado')
        await lista.locator('.reloj-fila button').first().click()
        await p.locator('.reloj-historial').click()
        await lista.locator('.reloj-detalle:visible article').first().waitFor()
        if (await lista.locator('.reloj-detalle:visible .reloj-pasos div').first().count() !== 1) throw Error('Detalle de marcas vacío')
        console.log('Reloj, búsqueda y detalles por jornada OK')
        console.log('Asistencia: filtro y regreso a jornadas de hoy OK')
        await modulo(p, 'Reportes')
        await p.locator('input[type=date]').first().fill('2098-10-16')
        await p.getByRole('alert').first().waitFor()
        await p.getByText('Restablecer', { exact: true }).click()
        await p.waitForTimeout(450)
        await p.locator('.balance-periodo tbody tr').first().waitFor()
        if (await p.locator('.ux-registros').isVisible()) throw Error('El informe debe abrir con el resumen')
        await p.locator('.ux-exportar select').selectOption('servicio')
        await p.locator('.balance-periodo th').filter({hasText:'Servicio'}).first().waitFor()
        await p.locator('.detalle-periodo > summary').click()
        await p.locator('.ux-registros table tbody tr details summary').first().click()
        // Cambiar a otro informe sin un filtro de estado también invalida la exportación.
        const selector = p.getByRole('combobox', {name:'Reporte', exact:true})
        await selector.selectOption({ label: 'Historial de movimientos' })
        const excel = p.getByRole('button', {name:'Excel',exact:true})
        if (await excel.isVisible()) throw Error('Se conservó una descarga de la consulta anterior')
        await p.getByRole('button', {name:'Generar reporte', exact:true}).click()
        await p.getByRole('heading', {name:'Movimientos del período'}).waitFor()
        await p.getByRole('button', {name:'Restablecer', exact:true}).click()
        await p.locator('.balance-periodo tbody tr').first().waitFor()
        await excel.waitFor()
        console.log('Informe consultado y cambio de vista validado')
        for (const ext of ['Excel', 'PDF', 'CSV']) {
          const descarga = p.waitForEvent('download')
          await p.getByRole('button', { name: ext, exact: true }).click()
          if (await (await descarga).failure()) throw Error('Descarga fallida')
        }
        console.log('Descargas comprobadas')
        await modulo(p, 'Horarios')
        await p.getByText('Importar horarios', { exact: false }).first().click()
        const plantilla = p.waitForEvent('download')
        await p.locator('dialog button').filter({ hasText: 'Descargar Excel' }).click()
        const file = await (await plantilla).path()
        await p
          .locator('dialog input[type=file]')
          .setInputFiles({
            name: 'plantilla.xlsx',
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            buffer: require('fs').readFileSync(file),
          })
        await p.locator('dialog [role=alert]').waitFor()
        const baseDia = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Guayaquil' })
        const mes = new Date(baseDia + 'T12:00:00Z')
        mes.setUTCMonth(mes.getUTCMonth() + 1, 1)
        await p.locator('dialog input[type=month]').fill(mes.toISOString().slice(0, 7))
        console.log('Control de plantilla y usuario habilitado para el período')
        const plantillaCSV = 'cedula,1,2,3\n' + process.env.TEST_PERSON + ',GH,AH,GE'
        await p
          .locator('dialog input[type=file]')
          .setInputFiles({ name: 'ensayo.csv', mimeType: 'text/csv', buffer: Buffer.from(plantillaCSV) })
        await p.waitForTimeout(600)
        console.log(
          'Lectura de archivo',
          await p.locator('dialog [role=alert]').count(),
          await p.locator('dialog tbody tr').count(),
        )
        await p.locator('dialog tbody tr').first().waitFor()
        await p.locator('dialog tbody select').first().selectOption({ index: 2 })
        await p.locator('dialog footer button').last().click()
        await p.waitForTimeout(800)
        if (!(await p.locator('dialog [role=status]').count())) {
          console.log('Validación falló', await p.locator('dialog [role=alert]').count())
          throw new Error('Revisa la validación y los turnos')
        }
        console.log('Validación de CSV con cambio de código y rollback OK')
        const XLSX = require(require.resolve('xlsx', {paths: [path.resolve(__dirname, '../../frontend')]}))
        for (const ext of ['xls', 'xlsx']) {
          const libro = XLSX.utils.book_new()
          XLSX.utils.book_append_sheet(
            libro,
            XLSX.utils.aoa_to_sheet([
              ['cedula', '1', '2', '3'],
              [process.env.TEST_PERSON, 'AH', 'GH', 'GE'],
            ]),
            'Turnos',
          )
          const datos = XLSX.write(libro, { bookType: ext, type: 'buffer' })
          await p
            .locator('dialog input[type=file]')
            .setInputFiles({ name: 'ensayo.' + ext, mimeType: 'application/octet-stream', buffer: datos })
          await p.waitForTimeout(350)
          await p.locator('dialog footer button').last().click()
          await p.waitForTimeout(800)
          if (!(await p.locator('dialog [role=status]').count())) {
            console.log('Validación falló', await p.locator('dialog [role=alert]').count())
            throw new Error('Revisa la validación y los turnos')
          }
          console.log(ext, 'validado')
        }
        p.once('dialog', (d) => d.accept())
        await p.locator('dialog footer button').last().click()
        await p.locator('dialog').first().waitFor({ state: 'hidden' })
        await p.waitForTimeout(1000)
        await p.locator('button').filter({ hasText: 'Publicar mes' }).first().waitFor()
        console.log('Persistencia de borradores Excel OK')
        await p.waitForTimeout(1000)
        await p
          .getByRole('button', { name: /Asignar horario/ })
          .first()
          .click()
        const ventana = p.locator('dialog.ux-modal')
        await ventana.waitFor()
        const titularTurno = ventana.locator('select').first()
        const indice = await titularTurno
          .locator('option')
          .evaluateAll((opts, ced) => opts.findIndex((o) => o.text.includes(ced)), process.env.TEST_PERSON)
        if (indice < 1) throw new Error('Falta el registro de prueba')
        await titularTurno.selectOption({ index: indice })
        const mesPrueba = mes.toISOString().slice(0, 7)
        await ventana.locator('input[type=date]').fill(mesPrueba + '-06')
        const opcionesTurno = ventana.locator('select').last()
        const guardia24 = opcionesTurno.locator('option').filter({hasText: /^GH /})
        await opcionesTurno.selectOption(await guardia24.getAttribute('value'))
        if (process.env.QA_DIR)
          await p.screenshot({
            path: path.join(process.env.QA_DIR, 'Modal.png'),
            animations: 'disabled',
            mask: [ventana.locator('select').first()],
          })
        // El día elegido no se puede repetir y otro día del mes se marca y desmarca con un toque.
        await ventana.locator('.dias-extra summary').click()
        if (await ventana.getByRole('button', { name: '6', exact: true }).isEnabled()) throw Error('Se puede repetir el día elegido')
        const otroDia = ventana.getByRole('button', { name: '9', exact: true })
        await otroDia.click()
        if (await otroDia.getAttribute('aria-pressed') !== 'true') throw Error('No se marcó el día adicional')
        await otroDia.click()
        console.log(
          'Condiciones',
          await ventana.locator('form').evaluate((form) => form.checkValidity()),
          await ventana.locator('input[type=date]').evaluate((el) => el.validity.valid),
        )

        const registro = p.waitForResponse(
          (r) => r.request().method() === 'POST' && r.url().endsWith('/api/horarios'),
        )
        await ventana.locator('button[type=submit]').click()
        if ((await registro).status() !== 201) throw new Error('Fallo al guardar jornada')
        await ventana.waitFor({ state: 'hidden' })
        await p.waitForTimeout(1000)
        await p
          .getByRole('button', { name: /Asignar horario/ })
          .first()
          .click()
        await ventana.locator('select').first().selectOption({ index: indice })
        await ventana.locator('input[type=date]').fill(mesPrueba + '-06')
        await ventana.locator('button[type=submit]').click()
        await ventana.locator('[role=alert]').first().waitFor({ state: 'attached' })
        console.log('Modal validado con persistencia, días repetidos y rechazo de superposición')
        await p.keyboard.press('Escape')

        await p.keyboard.press('Escape')
        // El botón Volver conserva el turno; el retiro confirmado afecta a las dos fechas de la guardia.
        await p.getByRole('button', { name: 'Semana', exact: true }).first().click()
        // Otros ensayos dejan guardias en la misma fecha; se consulta solo a la persona de esta prueba.
        await p.getByPlaceholder('Nombre, cédula o universidad').fill(process.env.TEST_PERSON)
        await p.locator('.ux-periodo input[type=date]').fill(mesPrueba + '-06')
        const tarjeta = p.locator('.ux-jornada').filter({ hasText: 'BORRADOR' }).last()
        await tarjeta.waitFor()
        const alto = await tarjeta.evaluate(b => b.getBoundingClientRect().height)
        if (alto > 102 || alto < 32) throw Error('Tamaño incorrecto de la tarjeta')
        await tarjeta.click()
        const ficha = p.locator('dialog.detalle-horario')
        const eliminar = ficha.getByRole('button', { name: 'Eliminar horario' })
        await eliminar.click()
        await ficha.getByRole('button', { name: 'Volver' }).click()
        await eliminar.click()
        const [baja] = await Promise.all([
          p.waitForResponse(r => r.url().endsWith('/cancelar') && r.request().method() === 'POST'),
          ficha.getByRole('button', { name: 'Sí, eliminar' }).click(),
        ])
        if (!baja.ok()) throw Error('El calendario rechazó el retiro')
        await ficha.waitFor({ state: 'detached' })
        await p.getByText(/Horario eliminado del calendario/).waitFor()
        for (const dia of ['06', '07']) {
          await p.getByRole('button', { name: 'Día', exact: true }).first().click()
          await p.locator('.ux-periodo input[type=date]').fill(mesPrueba + '-' + dia)
          if (await p.locator('.ux-jornada').count()) throw Error('El turno retirado sigue visible')
        }
        console.log('Guardia de 24 h, tarjeta compacta, confirmación y retiro OK')
        console.log(
          'Roles, calendario privado, QR visual, lector USB, exportación y revisión de plantilla vacía OK',
        )
      }
      await p.close()
    }
  } finally {
    await browser.close()
  }
}
run().catch((e) => {
  console.log(e.name, String(e.message).split('\n')[0].slice(0, 89), e.stack.match(/navegacion\.cjs:\d+/g))
  process.exitCode = 1
})
