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

// cambia algo de la página sin que se mueva lo que se está leyendo
const leyendo = () => { const b = [...document.querySelectorAll('header, section')].findLast((x) => x.getBoundingClientRect().top < innerHeight * 0.5); return { b, y: b.getBoundingClientRect().top, arriba: scrollY <= 0, ancho: innerWidth }; };
const volver = ({ b, y, arriba }) => { if (!arriba) scrollBy({ top: b.getBoundingClientRect().top - y, behavior: 'instant' }); };
function sinMoverse(cambio) { const sitio = leyendo(); cambio(); volver(sitio); }
// al girar la tablet la página ya ha cambiado cuando llega el aviso: se vuelve a lo último que se leía
let sitio = leyendo(); let tocado = false;
const recordar = () => { if (innerWidth === sitio.ancho) sitio = leyendo(); };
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
function pinta(u, s, zona, y0, y1) {
  const incl = escena.pintar(u, s, zona); raiz.dataset.instante = u.toFixed(3);
  g.clearRect(0, 0, W, H); hacerEstelas(g, u, s, incl, W, y0, y1);
}
function pintar(t) {
  cuadro = 0; const ms = t - antes; antes = t;
  if (ancha.matches) {
    const dt = Math.min(0.05, ms / 1000);
    ahora = ahora === null ? scrollY : ahora + (scrollY - ahora) * (1 - Math.exp(-dt * 9)); // la rueda del ratón va a saltos: se suaviza
    if (Math.abs(scrollY - ahora) < 0.4) ahora = scrollY;
    pinta(instante(ahora), ahora, [W * 0.53, H * 0.5, W * 0.84, H * 0.92], 0, H);
    if (ahora !== scrollY) andar();
  } else {
    const alto = H + barra; // alto de la pantalla sin la barra del navegador: no cambia cuando se esconde
    const i = tramos.findIndex((x) => { const c = x.getBoundingClientRect(); return c.bottom > barra + 60 && c.top < alto - 60; });
    if (i < 0) return;
    const c = tramos[i].getBoundingClientRect(); const y0 = Math.max(c.top, barra) - barra; const y1 = Math.min(c.bottom, alto) - barra;
    const p = (alto - c.top) / (H + c.height); // 0 al asomar por abajo, 1 al irse por arriba
    pinta(i + lim((p - 0.08) / 0.84), scrollY, [W / 2, (y0 + y1) / 2, W * 0.86, (y1 - y0) * 0.92], y0, y1); // cada tramo empieza donde acabó el anterior
  }
  vigilar(ms);
}
// Si de media no llega a unos 25 cuadros por segundo, primero baja la resolución y después se quita
let tiempos = [];
function vigilar(ms) {
  if (elegida || !(ms > 0 && ms < 400)) return;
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
function colocar(cambiaAncho) { // los tramos solo ocupan sitio cuando hay algo que enseñar
  const conTramos = puesta() && !!escena && !ancha.matches;
  if (conTramos !== ('tramos' in raiz.dataset)) {
    sinMoverse(() => { if (conTramos) raiz.dataset.tramos = ''; else delete raiz.dataset.tramos; });
    if (cambiaAncho) volver(sitio);
    mostrarTodo();
    if (conTramos) secciones.forEach((s) => { if (s.getBoundingClientRect().top > innerHeight) { s.classList.add('espera'); mirar.observe(s); } });
  }
  ahora = null; tiempos = []; encajar();
}
function fallar() {
  roto = true; escena = null; cancelAnimationFrame(cuadro); cuadro = 0; caja.replaceChildren(); boton.hidden = true;
  sinMoverse(() => { raiz.dataset.vuelo = 'sin'; delete raiz.dataset.tramos; }); mostrarTodo();
}
async function arrancar() {
  if (escena || cargando || roto || !puesta()) return colocar();
  cargando = true;
  try {
    const m = await import('./escena.js'); const nueva = await m.crear();
    nueva.lienzo.addEventListener('webglcontextlost', () => { if (escena === nueva) fallar(); });
    caja.append(nueva.lienzo, rayas); escena = nueva; hacerEstelas = m.estelas; W = 0; colocar();
    const destino = !tocado && location.hash && document.getElementById(location.hash.slice(1)); // enlace directo a un apartado
    if (destino) { destino.classList.add('ya'); if (secciones.includes(destino)) mostrar(destino); destino.scrollIntoView({ behavior: 'instant' }); }
    if (W) for (const u of [0.4, 1.5, 2.5, 3.5, 5]) escena.pintar(u, 0, [W / 2, H / 2, W, H]); // primer dibujo ahora, para que no dé un tirón al bajar
    andar(); requestAnimationFrame(() => caja.classList.add('lista'));
    new ResizeObserver(encajar).observe(document.body); // idioma, letras, imágenes o ventana
  } catch (e) { console.warn(e); fallar(); }
  cargando = false;
}
boton.hidden = quieto.matches;
boton.addEventListener('click', () => {
  const poner = !puesta();
  try { if (poner) localStorage.removeItem('cv-vuelo'); else localStorage.setItem('cv-vuelo', 'no'); } catch { /* sin memoria */ }
  sinMoverse(() => { raiz.dataset.vuelo = poner ? 'animada' : 'sin'; if (!poner) delete raiz.dataset.tramos; });
  mostrarTodo(); arrancar();
});
quieto.addEventListener('change', () => { boton.hidden = quieto.matches || roto; if (quieto.matches && puesta()) { sinMoverse(() => { raiz.dataset.vuelo = 'sin'; delete raiz.dataset.tramos; }); mostrarTodo(); } });
ancha.addEventListener('change', () => { colocar(true); sitio = leyendo(); });
addEventListener('scroll', () => { recordar(); andar(); }, { passive: true });
addEventListener('resize', () => { encajar(); if (innerWidth !== sitio.ancho) requestAnimationFrame(() => { sitio = leyendo(); }); });
document.addEventListener('visibilitychange', () => { antes = 0; tiempos = []; andar(); });
if (document.readyState === 'complete') arrancar(); else addEventListener('load', arrancar, { once: true }); // primero el texto
