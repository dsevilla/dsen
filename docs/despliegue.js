// La portada es un despliegue: una figura hecha de pods que el clúster mantiene como se ha declarado.
// Un clic tira unos cuantos y el clúster los repone. Al cambiar de versión, una actualización gradual
// recorre la figura: cada pod viejo se retira y otro nuevo ocupa su sitio.
//
// Solo gasta mientras algo se mueve: en reposo, fuera de la vista o con la pestaña oculta no dibuja
// nada. Las versiones pasan solas una vez y se quedan en la primera. Con movimiento reducido, los
// cambios son instantáneos.
(() => {
  const cabecera = document.querySelector('header'), hueco = document.querySelector('.escena')
  const panel = document.querySelector('.panel'), lectura = panel.querySelector('output')
  const lienzo = document.createElement('canvas')
  const c = lienzo.getContext('2d')
  if (!c) return
  lienzo.setAttribute('aria-hidden', 'true')
  cabecera.prepend(lienzo)
  panel.hidden = false

  const { random, floor, sin, cos, min, max, abs, hypot, PI } = Math
  const FOTOGRAMA = 1000 / 24 // ms
  const INCLINACION = 0.42, GIRO = 0.36 // radianes
  const RECORRIDO = 3.4 // segundos que tarda una actualización en cruzar la figura
  const NODOS = 4, ESPERA = 18000 // ms entre versiones
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)')

  // --- Lo declarado: qué pods tiene cada versión (posición → color) ---

  const clave = (x, y, z) => `${x},${y},${z}`
  const alguno = tonos => tonos[floor(random() * tonos.length)]

  function nube() {
    const bolas = [[-8.5, 7.6, 0, 3.4], [-3.8, 10, -0.5, 4.3], [3.2, 11.6, 0, 5.3], [9, 8.4, 0.5, 3.7], [0, 7.5, 1.5, 3.8]]
    const pods = new Map()
    for (let x = -12; x <= 12; x++) for (let y = 6; y <= 17; y++) for (let z = -5; z <= 5; z++) {
      if (bolas.some(([a, b, d, r]) => hypot(x - a, y - b, z - d) < r)) {
        pods.set(clave(x, y, z), alguno(['#ffffff', '#f3f8fb', '#e3eef5', '#d3e4ef', '#bcd6e6']))
      }
    }
    return pods
  }

  function bici() {
    const pods = new Map()
    const pon = (x, y, fondo, tonos) => {
      for (let z = -fondo; z <= fondo; z++) pods.set(clave(x, y, z), alguno(tonos))
    }
    const barra = (x1, y1, x2, y2, fondo, tonos) => {
      const pasos = Math.ceil(hypot(x2 - x1, y2 - y1) * 3)
      for (let k = 0; k <= pasos; k++) {
        pon(Math.round(x1 + (x2 - x1) * k / pasos), Math.round(y1 + (y2 - y1) * k / pasos), fondo, tonos)
      }
    }
    const GOMA = ['#315a78', '#2a4f6b', '#3a6787'], CUADRO = ['#c9764f', '#bd6a44', '#d38560'], CUERO = ['#d9ab57', '#cc9c47']
    for (const eje of [-8, 8]) {
      for (let x = -6; x <= 6; x++) for (let y = -6; y <= 6; y++) {
        const r = hypot(x, y)
        if (r > 4.6 && r < 5.7) pon(eje + x, 6 + y, 0, GOMA)
      }
      pon(eje, 6, 1, GOMA)
    }
    barra(-8, 6, -1, 6, 0, CUADRO)
    barra(-8, 6, -4, 13, 0, CUADRO)
    barra(-1, 6, -4, 15, 0, CUADRO)
    barra(-4, 13, 5, 14, 0, CUADRO)
    barra(-1, 6, 5, 13, 0, CUADRO)
    barra(8, 6, 5, 16, 0, CUADRO)
    barra(-6, 16, -3, 16, 1, CUERO)
    barra(5, 17, 6, 17, 3, CUERO)
    pon(-1, 6, 2, CUERO)
    return pods
  }

  function letras() {
    const LETRAS = [
      ['11110 10001 10001 10001 10001 10001 11110', ['#3b6c90', '#315a78', '#4a7ea3']],
      ['01111 10000 10000 01110 00001 00001 11110', ['#c9764f', '#bd6a44', '#d38560']],
      ['11111 10000 10000 11110 10000 10000 11111', ['#7fa585', '#6d9574', '#90b496']],
      ['10001 11001 11001 10101 10011 10011 10001', ['#d9ab57', '#cc9c47', '#e3b968']],
    ]
    const pods = new Map()
    LETRAS.forEach(([dibujo, tonos], n) => dibujo.split(' ').forEach((fila, f) => [...fila].forEach((punto, k) => {
      if (punto === '0') return
      // Cada punto del dibujo ocupa dos pods de alto, para que las letras sean esbeltas
      for (const y of [14 - 2 * f, 15 - 2 * f]) for (let z = -1; z <= 1; z++) {
        pods.set(clave(n * 6 - 11 + k, y, z), alguno(tonos))
      }
    })))
    return pods
  }

  const VERSIONES = [['nube:v1', nube], ['bici:v2', bici], ['dsen:v3', letras]]

  // --- Lo que hay: pods en marcha, restos que caen y trabajo pendiente del clúster ---

  let version = 0, declarado = new Map(), pods = new Map(), restos = [], pendiente = [], tiempo = 0
  let giro = GIRO, destino = GIRO, automaticas = VERSIONES.length

  const luego = (cuando, haz) => pendiente.push({ cuando: tiempo + cuando, haz })

  function crea(id) {
    if (!declarado.has(id) || pods.has(id)) return
    const [x, y, z] = id.split(',').map(Number)
    pods.set(id, { id, x, y, z, tono: declarado.get(id), version, nodo: floor(random() * NODOS), listo: quieto.matches ? 1 : 0 })
  }

  /** El pod deja de existir y su cubo cae, empujado en la dirección dada */
  function tira(pod, vx = 0, vy = 0, vz = 0) {
    pods.delete(pod.id)
    if (quieto.matches) return
    const azar = fuerza => (random() - 0.5) * fuerza
    restos.push({
      x: pod.x, y: pod.y, z: pod.z, tono: pod.tono, lado: pod.listo, vida: 0.9 + random() * 0.7,
      vx: vx + azar(3), vy: vy + azar(3), vz: vz + azar(3), a: 0, b: 0, va: azar(9), vb: azar(9),
    })
  }

  /** El clúster ve que falta un pod y crea otro */
  function falta(pod) {
    luego(0.9 + random() * 1.6, () => crea(pod.id))
  }

  function despliega(siguiente) {
    version = siguiente
    declarado = VERSIONES[version][1]()
    pendiente = []
    const turno = x => quieto.matches ? 0 : (x + 13) / 26 * RECORRIDO + random() * 0.5
    for (const pod of pods.values()) luego(turno(pod.x), () => pods.get(pod.id) === pod && tira(pod))
    for (const id of declarado.keys()) luego(turno(parseInt(id)) + (pods.size ? 0.55 : 0), () => crea(id))
    anima()
  }

  function tiraNodo() {
    const nodo = floor(random() * NODOS)
    for (const pod of [...pods.values()]) if (pod.nodo === nodo) { tira(pod); falta(pod) }
    anima()
  }

  function avanza(dt) {
    tiempo += dt
    const ahora = pendiente.filter(tarea => tarea.cuando <= tiempo)
    if (ahora.length) {
      pendiente = pendiente.filter(tarea => tarea.cuando > tiempo)
      ahora.sort((a, b) => a.cuando - b.cuando).forEach(tarea => tarea.haz())
    }
    let mueve = pendiente.length > 0 || restos.length > 0
    for (const pod of pods.values()) if (pod.listo < 1) {
      pod.listo = min(1, pod.listo + dt * 2.2)
      mueve = true
    }
    for (const r of restos) {
      r.vy -= 34 * dt
      r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt
      r.a += r.va * dt; r.b += r.vb * dt
      if (r.y < 0.5 && r.vy < 0) { // rebota en el suelo
        r.y = 0.5
        r.vy *= -0.38
        r.vx *= 0.7; r.vz *= 0.7; r.va *= 0.6; r.vb *= 0.6
      }
      r.vida -= dt
      if (r.vida < 0.35) r.lado = min(r.lado, max(0, r.vida / 0.35))
    }
    restos = restos.filter(r => r.vida > 0)
    giro += (destino - giro) * min(1, dt * 5)
    if (abs(destino - giro) > 0.002) mueve = true
    return mueve
  }

  // --- Dibujo: cubos en proyección ortográfica, de atrás adelante ---

  let ancho = 0, alto = 0, escala = 1, centroX = 0, suelo = 0, u = 10, lentos = 0
  const colores = new Map()

  /** El color de una cara: cuanta menos luz recibe, más se acerca al azul marino */
  function color(tono, luz) {
    const nivel = Math.round(max(0, min(1, luz)) * 20), nombre = tono + nivel
    if (!colores.has(nombre)) {
      const mezcla = [0x18, 0x34, 0x4f].map((oscuro, k) => {
        return Math.round(oscuro + (parseInt(tono.slice(1 + 2 * k, 3 + 2 * k), 16) - oscuro) * nivel / 20)
      })
      colores.set(nombre, `rgb(${mezcla})`)
    }
    return colores.get(nombre)
  }

  function dibuja() {
    const ca = cos(giro), sa = sin(giro), cp = cos(INCLINACION), sp = sin(INCLINACION)
    const px = (x, z) => centroX + (x * ca - z * sa) * u
    const py = (x, y, z) => suelo + ((x * sa + z * ca) * sp - y * cp) * u
    const cerca = (x, y, z) => (x * sa + z * ca) * cp + y * sp

    c.clearRect(0, 0, ancho, alto)
    const cubos = []
    for (const p of pods.values()) {
      const s = p.listo
      if (s < 1) { // llega desde arriba y se pasa un poco de tamaño antes de asentarse
        const f = 1 - (1 - s) ** 3
        cubos.push({ x: p.x, y: p.y + (1 - f) * 7, z: p.z, lado: f * (1 + 0.35 * sin(s * PI)), tono: p.tono, a: 0, b: 0, pod: p })
      } else {
        // Las caras pegadas a otro pod no se ven
        const tapa = (dx, dy, dz) => pods.get(clave(p.x + dx, p.y + dy, p.z + dz))?.listo === 1
        const caras = [!tapa(1, 0, 0), !tapa(0, 1, 0), !tapa(0, 0, 1)]
        if (caras.some(Boolean)) cubos.push({ x: p.x, y: p.y, z: p.z, lado: 1, tono: p.tono, a: 0, b: 0, caras, pod: p })
      }
    }
    cubos.push(...restos)

    // La sombra es un solo trazo: donde se solapan dos cubos no se oscurece más
    c.beginPath()
    const sombras = new Set()
    for (const q of cubos) {
      const id = q.x + ',' + q.z
      if (sombras.has(id)) continue
      sombras.add(id)
      const h = q.lado / 2
      c.moveTo(px(q.x - h, q.z - h), py(q.x - h, 0, q.z - h))
      c.lineTo(px(q.x - h, q.z + h), py(q.x - h, 0, q.z + h))
      c.lineTo(px(q.x + h, q.z + h), py(q.x + h, 0, q.z + h))
      c.lineTo(px(q.x + h, q.z - h), py(q.x + h, 0, q.z - h))
      c.closePath()
    }
    c.fillStyle = 'rgb(24 52 79 / .11)'
    c.fill()

    for (const q of cubos) q.cerca = cerca(q.x, q.y, q.z)
    cubos.sort((a, b) => a.cerca - b.cerca)
    c.lineJoin = 'round'
    c.lineWidth = max(0.6, u * 0.05)
    c.strokeStyle = 'rgb(24 52 79 / .22)'
    for (const q of cubos) {
      const h = q.lado / 2, A = cos(q.a), a = sin(q.a), B = cos(q.b), b = sin(q.b)
      const ejes = [[A * B, a * B, -b], [-a, A, 0], [A * b, a * b, B]]
      const X = px(q.x, q.z), Y = py(q.x, q.y, q.z)
      // De cada eje se ve la cara que mira hacia aquí
      const enPantalla = ejes.map(([x, y, z]) => {
        const s = cerca(x, y, z) < 0 ? -h : h
        return { x: (x * ca - z * sa) * s * u, y: ((x * sa + z * ca) * sp - y * cp) * s * u, luz: (0.7 + 0.3 * y * Math.sign(s) + 0.12 * z * Math.sign(s) - 0.12 * x * Math.sign(s)) }
      })
      for (let k = 0; k < 3; k++) {
        if (q.caras && !q.caras[k]) continue
        const n = enPantalla[k], v = enPantalla[(k + 1) % 3], w = enPantalla[(k + 2) % 3]
        c.beginPath()
        c.moveTo(X + n.x + v.x + w.x, Y + n.y + v.y + w.y)
        c.lineTo(X + n.x + v.x - w.x, Y + n.y + v.y - w.y)
        c.lineTo(X + n.x - v.x - w.x, Y + n.y - v.y - w.y)
        c.lineTo(X + n.x - v.x + w.x, Y + n.y - v.y + w.y)
        c.closePath()
        c.fillStyle = color(q.tono, n.luz)
        c.fill()
        c.stroke()
      }
      q.X = X; q.Y = Y
    }
    enEscena = cubos
    const listos = [...pods.values()].filter(pod => pod.listo === 1 && pod.version === version).length
    const texto = `${VERSIONES[version][0]}  READY ${listos}/${declarado.size}`
    if (lectura.textContent !== texto) lectura.textContent = texto
  }

  let enEscena = []
  const podEn = (x, y) => enEscena.findLast(q => q.pod && hypot(q.X - x, q.Y - y) < u * 0.95)

  // --- Cuándo se anima ---

  let animando = false, ultimo = 0, visible = true, reloj = 0

  function fotograma(ahora) {
    if (!visible) { animando = false; return }
    const pasado = ahora - ultimo
    if (pasado < FOTOGRAMA - 4) return requestAnimationFrame(fotograma)
    ultimo = ahora
    const sigue = avanza(min(pasado, 80) / 1000), antes = performance.now()
    dibuja()
    // En un equipo lento se dibuja con menos resolución
    if (performance.now() - antes > 22 && escala > 1 && ++lentos > 8) mide(1)
    if (sigue) requestAnimationFrame(fotograma)
    else { animando = false; programa() }
  }

  function anima() {
    clearTimeout(reloj)
    if (animando || !visible) return
    animando = true
    ultimo = performance.now()
    requestAnimationFrame(fotograma)
  }

  /** En reposo, deja prevista la siguiente versión; tras dar una vuelta completa, ninguna más */
  function programa() {
    clearTimeout(reloj)
    if (quieto.matches || automaticas <= 0) return
    reloj = setTimeout(() => {
      if (document.hidden || !visible) return programa()
      automaticas--
      despliega((version + 1) % VERSIONES.length)
    }, ESPERA)
  }

  function mide(maxima = 2) {
    const marco = cabecera.getBoundingClientRect(), sitio = hueco.getBoundingClientRect()
    escala = min(window.devicePixelRatio || 1, maxima)
    ancho = marco.width; alto = marco.height
    lienzo.width = ancho * escala; lienzo.height = alto * escala
    c.setTransform(escala, 0, 0, escala, 0, 0)
    u = min(sitio.width / 27, sitio.height / 22)
    centroX = sitio.left - marco.left + sitio.width / 2
    suelo = sitio.bottom - marco.top - u * 4.5
    dibuja()
  }

  cabecera.addEventListener('pointermove', evento => {
    const marco = cabecera.getBoundingClientRect()
    lienzo.style.cursor = podEn(evento.clientX - marco.left, evento.clientY - marco.top) ? 'pointer' : ''
    if (quieto.matches || evento.pointerType !== 'mouse') return
    destino = GIRO + ((evento.clientX - marco.left - centroX) / ancho) * 0.7
    destino = max(0.08, min(0.85, destino))
    if (abs(destino - giro) > 0.01) anima()
  })
  lienzo.addEventListener('click', evento => {
    const marco = cabecera.getBoundingClientRect()
    const golpe = podEn(evento.clientX - marco.left, evento.clientY - marco.top)
    if (!golpe) return
    for (const pod of [...pods.values()]) {
      const x = pod.x - golpe.x, y = pod.y - golpe.y, z = pod.z - golpe.z, lejos = hypot(x, y, z)
      if (lejos > 3.2) continue
      tira(pod, x * 4, y * 3 + 7, z * 4 + 5)
      falta(pod)
    }
    anima()
  })
  panel.querySelector('[data-accion=nodo]').addEventListener('click', tiraNodo)
  panel.querySelector('[data-accion=version]').addEventListener('click', () => {
    automaticas = 0
    despliega((version + 1) % VERSIONES.length)
  })
  new ResizeObserver(() => mide()).observe(cabecera)
  new IntersectionObserver(([entrada]) => {
    visible = entrada.isIntersecting
    if (visible) anima()
  }).observe(cabecera)

  despliega(0)
})()
