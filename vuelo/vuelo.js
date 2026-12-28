// Pone el vuelo en la página. En ordenador (desde 1000 px), fijo a la derecha del texto; en móvil y tablet, en tramos de una
// pantalla entre apartado y apartado. El 3D solo se descarga si se va a ver. Si falla o va lento, queda la web normal, sin tramos.
// Todo depende del scroll: en reposo no se dibuja nada.
const raiz = document.documentElement; const caja = document.getElementById('vuelo'); const boton = document.querySelector('.vuelo-boton');
const ancha = matchMedia('(min-width: 1000px)'); const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const elegida = new URLSearchParams(location.search).get('vuelo') === 'animada'; // para probar: no se quita aunque vaya lenta
const IDS = ['proyectos', 'skills', 'formacion', 'experiencia', 'contacto'];
const secciones = IDS.map((id) => document.getElementById(id)); const tramos = [...document.querySelectorAll('.tramo')];
const puesta = () => raiz.dataset.vuelo === 'animada';
const lim = (x) => Math.min(1, Math.max(0, x));
const rayas = document.createElement('canvas'); const g = rayas.getContext('2d');
let escena = null; let hacerEstelas = null; let cargando = false; let roto = false;
let cuadro = 0; let antes = 0; let ahora = null; let W = 0; let H = 0; let barra = 0; let puntos = [];

// qué se está leyendo y a qué altura, para no perder el sitio cuando la página cambia
const trozos = [...document.querySelectorAll('header, .tramo, section')];
const conTramos = () => 'tramos' in raiz.dataset;
function leyendo() {
  const b = trozos.filter((x) => x.offsetHeight && x.getBoundingClientRect().top < innerHeight * 0.5).pop() || trozos[0]; const c = b.getBoundingClientRect();
  return { n: trozos.indexOf(b), y: c.top, parte: c.top / c.height, arriba: scrollY <= 0, ancho: innerWidth };
}
function volver({ n, y, parte, arriba, ancho }) {
  if (arriba) return;
  let b = trozos[n]; let meta = y < 0 && ancho !== innerWidth ? parte * b.offsetHeight : y; // si cambia el ancho cambian los altos: se guarda la proporción
  if (!b.offsetHeight) { b = trozos[n + 1]; meta = parseFloat(getComputedStyle(raiz).scrollPaddingTop) || 0; } // el tramo ya no está: el apartado que lo seguía
  scrollBy({ top: b.getBoundingClientRect().top - meta, behavior: 'instant' });
}
function sinMoverse(cambio) { const antes = leyendo(); cambio(); volver(antes); }
// al girar la pantalla la página ya ha cambiado cuando llega el aviso: se vuelve a lo último que se leía.
// También se apunta en el historial, para volver al mismo sitio al recargar o con el botón de atrás
let sitio = leyendo(); let tocado = false; let apunte = 0; const guardado = history.state?.sitio;
function recordar() {
  if (innerWidth !== sitio.ancho) return;
  sitio = leyendo(); clearTimeout(apunte);
  apunte = setTimeout(() => { if (conTramos()) history.replaceState({ sitio }, ''); }, 250);
}
for (const t of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(t, () => { tocado = true; }, { once: true, passive: true });

// ---- ordenador: en qué punto del vuelo está cuando cada apartado llega arriba
const LLEGADA = [0.5, 1.5, 2.46, 3.42];
function medir() {
  const fin = Math.max(1, raiz.scrollHeight - innerHeight); const margen = parseFloat(getComputedStyle(raiz).scrollPaddingTop) || 0;
  const sube = (s) => s.getBoundingClientRect().top + scrollY - margen;
  puntos = [[0, 0.12], ...LLEGADA.map((u, i) => [sube(secciones[i]), u])];
  puntos.splice(2, 0, [Math.max(puntos[1][0] + 1, sube(secciones[1]) - innerHeight * 0.55), 1]); // el despegue dura hasta que asoma Herramientas
  const k = Math.min(1, (fin - innerHeight * 0.12) / puntos.at(-1)[0]); // en pantallas muy altas se encoge para que quepa el final
  puntos = puntos.map(([y, u]) => [y * k, u]); puntos.push([fin, 5]);
}
function instante(s) {
  let i = 1; while (i < puntos.length - 1 && puntos[i][0] < s) i++;
  const [a, b] = [puntos[i - 1], puntos[i]];
  return a[1] + (b[1] - a[1]) * lim((s - a[0]) / Math.max(1, b[0] - a[0]));
}

// ---- dibujo
function andar() { if (!cuadro && escena && puesta() && !document.hidden) cuadro = requestAnimationFrame(pintar); }
function pinta(u, s, zona, y0, y1) { // solo entre las alturas y0 e y1
  const incl = escena.pintar(u, s, zona, [y0, y1]);
  g.save(); g.beginPath(); g.rect(0, y0, W, y1 - y0); g.clip(); g.clearRect(0, y0, W, y1 - y0); hacerEstelas(g, u, s, incl, W, 0, H); g.restore();
}
const MARGEN = 100; // se pinta un poco más allá del tramo, tapado por el texto, para que al deslizar rápido ya esté
function pintar(t) {
  cuadro = 0; const ms = t - antes; antes = t; const us = [];
  if (ancha.matches) {
    const dt = Math.min(0.05, ms / 1000);
    ahora = ahora === null ? scrollY : ahora + (scrollY - ahora) * (1 - Math.exp(-dt * 9)); // la rueda del ratón va a saltos: se suaviza
    if (Math.abs(scrollY - ahora) < 0.4) ahora = scrollY;
    us.push(instante(ahora)); pinta(us[0], ahora, [W * 0.53, H * 0.5, W * 0.84, H * 0.92], 0, H);
    if (ahora !== scrollY) andar();
  } else {
    const alto = H + barra; // alto de la pantalla sin la barra del navegador: no cambia cuando se esconde
    const queda = raiz.scrollHeight - innerHeight - scrollY;
    tramos.forEach((x, i) => { // si un apartado es corto se ven dos tramos: cada uno se pinta en su sitio
      const c = x.getBoundingClientRect(); if (c.bottom < barra - MARGEN || c.top > alto + MARGEN) return;
      const p = (alto - c.top) / (H + c.height); // 0 al asomar por abajo, 1 al irse por arriba
      const fin = i === tramos.length - 1 ? Math.min(0.92, (alto - c.top + queda) / (H + c.height) - 0.02) : 0.92; // el último acaba cuando se acaba la página
      const u = i + lim((p - 0.08) / (fin - 0.08)); // cada tramo empieza donde acabó el anterior
      // cabe en lo que se ve del tramo, incluso con la barra del navegador. Si se ve poco no encoge más: entra y sale con la página
      let z0 = Math.max(c.top, barra) - barra; let z1 = Math.min(c.bottom - barra, c.height); const poco = c.height * 0.62;
      if (z1 - z0 < poco) { if (c.top > barra) z1 = z0 + poco; else z0 = z1 - poco; }
      const y0 = Math.max(0, c.top - barra - MARGEN); const y1 = Math.min(H, c.bottom - barra + MARGEN);
      if (y1 > y0) { pinta(u, scrollY, [W / 2, (z0 + z1) / 2, W * 0.86, (z1 - z0) * 0.92], y0, y1); us.push(u); }
    });
    if (!us.length) return;
  }
  raiz.dataset.instante = us.map((u) => u.toFixed(3)).join(' ');
  requestAnimationFrame((t2) => vigilar(t2 - t)); // lo que tarda en llegar el cuadro siguiente, no lo que se tarda en volver a deslizar
}
// Si de media no llega a unos 25 cuadros por segundo, primero baja la resolución y después se quita
let tiempos = [];
function vigilar(ms) {
  if (elegida || !escena || document.hidden || ms > 400) return;
  tiempos.push(ms); if (tiempos.length < 50) return;
  const media = tiempos.slice(10).sort((a, b) => a - b)[20]; tiempos = [];
  if (media > 40) { if (escena.aligerar()) andar(); else fallar(); }
}
function encajar() {
  if (!escena || !puesta()) return;
  const w = caja.clientWidth; const h = caja.clientHeight; if (!w || !h) return;
  barra = document.querySelector('nav').offsetHeight;
  if (w !== W || h !== H) { W = w; H = h; rayas.width = W; rayas.height = H; escena.encajar(); }
  if (ancha.matches) medir();
  andar();
}

// ---- móvil: el texto entra al llegar, una sola vez
const mostrar = (s) => { s.classList.remove('espera'); mirar.unobserve(s); };
const mirar = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) mostrar(e.target); }), { rootMargin: '0px 0px -12% 0px' });
const mostrarTodo = () => secciones.forEach(mostrar);
document.addEventListener('click', (e) => { // desde un enlace de la página, directo y con el texto puesto
  const s = document.getElementById(e.target.closest('a[href^="#"]')?.hash.slice(1)); if (s) { s.classList.add('ya'); mostrar(s); }
}, true);
document.addEventListener('focusin', (e) => { const s = e.target.closest('section'); if (s) mostrar(s); });

// ---- encender y apagar
let habia = false;
function colocar(cambiaAncho) { // los tramos ocupan sitio desde el principio (index.html) o cuando ya hay algo que enseñar
  const hay = puesta() && !ancha.matches && (!!escena || conTramos());
  if (hay !== conTramos()) sinMoverse(() => { if (hay) raiz.dataset.tramos = ''; else delete raiz.dataset.tramos; });
  if (cambiaAncho) volver(sitio);
  if (hay !== habia) {
    habia = hay; mostrarTodo();
    if (hay) secciones.forEach((s) => { if (s.getBoundingClientRect().top > innerHeight) { s.classList.add('espera'); mirar.observe(s); } });
  }
  ahora = null; tiempos = []; encajar();
}
function sinTramos(cambio) { sinMoverse(() => { cambio?.(); delete raiz.dataset.tramos; }); habia = false; mostrarTodo(); }
function fallar() {
  roto = true; escena = null; cancelAnimationFrame(cuadro); cuadro = 0; caja.replaceChildren(); boton.hidden = true;
  sinTramos(() => { raiz.dataset.vuelo = 'sin'; });
}
async function arrancar() {
  if (escena || cargando || roto || !puesta()) return colocar();
  cargando = true;
  try {
    const m = await import('./escena.js'); const nueva = await m.crear();
    nueva.lienzo.addEventListener('webglcontextlost', () => { if (escena === nueva) fallar(); });
    caja.append(nueva.lienzo, rayas); escena = nueva; hacerEstelas = m.estelas; W = 0; colocar();
    const vuelta = !tocado && guardado && conTramos(); if (vuelta) volver(guardado);
    const destino = !tocado && !vuelta && location.hash && document.getElementById(location.hash.slice(1)); // enlace directo a un apartado
    if (destino) { destino.classList.add('ya'); if (secciones.includes(destino)) mostrar(destino); destino.scrollIntoView({ behavior: 'instant' }); }
    if (W) for (const u of [0.4, 1.5, 2.5, 3.5, 5]) escena.pintar(u, 0, [W / 2, H / 2, W, H]); // primer dibujo ahora, para que no dé un tirón al bajar
    andar(); requestAnimationFrame(() => caja.classList.add('lista'));
    new ResizeObserver(encajar).observe(document.body); // idioma, letras, imágenes o ventana
  } catch (e) { console.warn(e); fallar(); }
  cargando = false;
}
boton.hidden = quieto.matches;
for (const b of document.querySelectorAll('.vuelo-boton')) b.addEventListener('click', () => {
  const poner = !puesta();
  try { if (poner) localStorage.removeItem('cv-vuelo'); else localStorage.setItem('cv-vuelo', 'no'); } catch { /* sin memoria */ }
  if (poner) { raiz.dataset.vuelo = 'animada'; arrancar(); } else sinTramos(() => { raiz.dataset.vuelo = 'sin'; });
});
quieto.addEventListener('change', () => { boton.hidden = quieto.matches || roto; if (quieto.matches && puesta()) sinTramos(() => { raiz.dataset.vuelo = 'sin'; }); });
ancha.addEventListener('change', () => { colocar(true); sitio = leyendo(); });
addEventListener('scroll', () => { recordar(); andar(); }, { passive: true });
addEventListener('resize', () => {
  if (innerWidth !== sitio.ancho) { const antes = sitio; if (conTramos()) volver(antes); requestAnimationFrame(() => { if (conTramos()) volver(antes); sitio = leyendo(); }); }
  encajar();
});
document.addEventListener('visibilitychange', () => { antes = 0; tiempos = []; andar(); });
colocar();
setTimeout(() => { if (!escena && conTramos()) sinTramos(); }, 6000); // si el 3D tarda, mientras tanto la web normal
if (document.readyState === 'complete') arrancar(); else addEventListener('load', arrancar, { once: true }); // primero el texto
