// El Saturn V en líneas: de fondo en móvil y tablet, y en un lateral en ordenador cuando no va la secuencia grande.
// Hace de barra de progreso. Sube mientras se baja por la página, suelta sus etapas por el camino
// y despliega el satélite al llegar a contacto. Todo depende solo de la posición del scroll, así que va igual hacia atrás.
// En ordenador deja su sitio a la secuencia grande (vuelo/vuelo.js), que solo se descarga allí.
// Medidas en metros, de vuelo/blender/MEDIDAS.md. Es ambientación: no representa datos.
const raiz = document.documentElement;
const caja = document.getElementById('riel');
const boton = document.querySelector('.vuelo-boton');
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const ancha = matchMedia('(min-width: 1000px)');
const SVG = 'http://www.w3.org/2000/svg';

// ---- dibujo. Cada pieza en metros sobre la base del cohete, con y hacia arriba
const poli = (clase, ...p) => `<polygon class="${clase}" points="${p.map(([x, y]) => `${x},${-y}`).join(' ')}"/>`;
const tramo = (y0, r0, y1, r1, clase = '') => poli(clase, [-r0, y0], [r0, y0], [r1, y1], [-r1, y1]);
const tobera = (x, y, alto, r) => poli('', [x - r, y - alto], [x + r, y - alto], [x + r * 0.35, y], [x - r * 0.35, y]);
const paño = (x0, x1, y0, y1) => poli('negro', [x0, y0], [x1, y0], [x1, y1], [x0, y1]);
const llama = (y, r, largo) => `<path class="fuego" d="M${-r} ${-y}Q${-r} ${-y + largo * 0.5} 0 ${-y + largo}Q${r} ${-y + largo * 0.5} ${r} ${-y}Z"/>`;
const aleta = (s) => poli('', [s * 5.03, 2.6], [s * 9.6, 1.2], [s * 9.6, 3.2], [s * 5.03, 7.4]);
const ala = (s) => [0, 1, 2].map((k) => poli('', [s * 2 * k, -1.4], [s * 2 * (k + 1), -1.4], [s * 2 * (k + 1), 1.4], [s * 2 * k, 1.4])).join('');
const PIEZAS = { // de atrás a delante
  llama1: llama(0.5, 4.2, 34), llama2: llama(45, 3.2, 20), llama3: llama(70.2, 1, 11),
  s1: [-4.6, 0, 4.6].map((x) => tobera(x, 3.6, 3.6, 1.8)).join('') + tramo(3, 5.03, 42.65, 5.03) + aleta(1) + aleta(-1) + paño(-2.4, 2.4, 3, 11) + tramo(21, 5.03, 27.5, 5.03) + paño(-5.03, -2, 39, 42.65) + paño(2, 5.03, 39, 42.65),
  s2: [-2.7, 0, 2.7].map((x) => tobera(x, 47.6, 2.6, 1)).join('') + tramo(47.63, 5.03, 66.9, 5.03) + tramo(66.9, 5.03, 72.68, 3.3) + poli('negro', [-2, 66.9], [2, 66.9], [1.3, 72.2], [-1.3, 72.2]),
  anillo: tramo(42.65, 5.03, 47.63, 5.03) + paño(-2, 2, 42.65, 47.63),
  les: poli('', [-0.86, 100.46], [0.86, 100.46], [0.42, 103.5], [-0.42, 103.5]) + tramo(103.5, 0.4, 109.6, 0.4) + poli('', [-0.4, 109.6], [0.4, 109.6], [0, 110.62]),
  csm: tobera(0, 94.21, 2.8, 1.2) + tramo(94.21, 1.955, 98.73, 1.955) + tramo(98.73, 1.955, 101.58, 0.15),
  sat: `<g class="ala">${ala(1)}</g><g class="ala">${ala(-1)}</g>` + tramo(1.5, 0.72, 3.1, 0.8) + tramo(-1.5, 1.1, 1.5, 1.1),
  s3: tobera(0, 72.68, 2.6, 1) + tramo(72.68, 3.3, 84.76, 3.3) + tramo(84.76, 3.3, 85.67, 3.3, 'negro') + tramo(85.67, 3.3, 87.75, 2.97),
  tapa: tramo(87.75, 2.97, 94.21, 1.955),
  hojaI: poli('', [0, 0], [0.5, 0], [1.4, 6.46], [1, 6.46]), hojaD: poli('', [0, 0], [-0.5, 0], [-1.4, 6.46], [-1, 6.46]),
};
let o = null; let lienzo = null; let via = null; let hecho = null; let marcas = null;
function dibujar() {
  caja.innerHTML = `<svg xmlns="${SVG}"><line class="via"/><g class="via"></g><line class="hecho"/><g>${
    Object.entries(PIEZAS).map(([n, d]) => `<g class="pieza${n === 'sat' ? ' vivo' : ''}" data-p="${n}">${d}</g>`).join('')}</g></svg>`;
  lienzo = caja.firstChild; [via, hecho] = lienzo.querySelectorAll('line'); marcas = lienzo.querySelector('g.via');
  o = Object.fromEntries([...lienzo.querySelectorAll('[data-p]')].map((g) => [g.dataset.p, g]));
}

// ---- valores por instante, con paso suave
const suave = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const paso = (t, a, b) => suave((t - a) / (b - a));
const mezcla = (a, b, k) => a + (b - a) * k;
function valor(claves, t) {
  let i = 1; while (i < claves.length - 1 && claves[i][0] < t) i++;
  return mezcla(claves[i - 1][1], claves[i][1], paso(t, claves[i - 1][0], claves[i][0]));
}
// T: 0 inicio, 1 proyectos, 2 herramientas, 3 formación, 4 experiencia, 5 contacto, 6 final
const CENTRO = [[0, 55], [1, 55], [1.6, 78], [2.2, 74], [2.8, 87], [4.1, 88], [4.8, 102.6]];
const AUMENTO = [[0, 1], [1, 1], [1.7, 1.45], [2.2, 1.5], [2.9, 2.1], [4.8, 2.3]];
const ALA = 7.4; // del centro a la punta del ala, en metros

let W = 0; let H = 0; let puntos = [];
function medir() {
  W = caja.clientWidth; H = caja.clientHeight;
  const fin = Math.max(1, raiz.scrollHeight - innerHeight);
  puntos = [[0, 0]];
  ['proyectos', 'skills', 'formacion', 'experiencia', 'contacto'].forEach((id, i) => puntos.push([document.getElementById(id).getBoundingClientRect().top + scrollY - innerHeight * 0.6, i + 1]));
  const k = Math.min(1, 0.86 * fin / puntos.at(-1)[0]); puntos.forEach((p) => { p[0] = Math.max(0, p[0] * k); }); // el final siempre cabe
  puntos.push([fin, 6]);
  lienzo.setAttribute('viewBox', `0 0 ${W} ${H}`);
  marcas.innerHTML = puntos.slice(1, -1).map(([s]) => { const y = altura(s / fin); return `<line x1="${W / 2 - 5}" x2="${W / 2 + 5}" y1="${y}" y2="${y}"/>`; }).join('');
}
// en móvil y tablet va de fondo y ocupa casi toda la pantalla; en ordenador cabe en su franja
const escala = () => (ancha.matches ? Math.min(H * 0.3, W * 3.1) : H * 0.72) / 110.62; // píxeles por metro con el cohete entero
const altura = (p) => mezcla(H - 14 - 55 * escala(), ancha.matches ? W * 0.55 + 14 : H * 0.42, p); // por dónde va el centro del cohete
function instante(s) {
  let i = 1; while (i < puntos.length - 1 && puntos[i][0] < s) i++;
  const [a, b] = [puntos[i - 1], puntos[i]];
  return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (s - a[0]) / Math.max(1, b[0] - a[0])));
}

function pintar(s) {
  const fin = puntos.at(-1)[0]; const t = instante(s); const y = altura(Math.min(1, s / fin)); const base = escala();
  const e = mezcla(base * valor(AUMENTO, t), W * 0.46 / ALA, paso(t, 4.7, 5.3)); const c = valor(CENTRO, t);
  // coloca una pieza: desplazada (metros), girada sobre un punto y con su opacidad
  const pon = (n, dx = 0, dy = 0, giro = 0, eje = 0, opaca = 1) => {
    o[n].style.display = opaca > 0.01 ? '' : 'none'; o[n].style.opacity = opaca;
    o[n].setAttribute('transform', `translate(${W / 2} ${y}) scale(${e}) translate(${dx} ${c - dy}) rotate(${giro} 0 ${-eje})`);
  };
  const cae = (n, a, b, dy, giro, eje, dx = 0) => { const k = paso(t, a, b); pon(n, dx * k, dy * k, giro * k, eje, 1 - paso(t, a + (b - a) * 0.55, b)); };
  cae('s1', 1, 1.5, -60, -14, 21); cae('anillo', 1.35, 1.75, -42, 25, 45); cae('les', 1.8, 2.15, 26, 35, 105, 4); cae('s2', 2.25, 2.8, -45, 12, 60);
  cae('csm', 3, 3.55, 24, -22, 97, -3);
  const abre = paso(t, 3.6, 4); const lejos = paso(t, 4.3, 4.9); const queda = 1 - paso(t, 4.5, 4.9);
  pon('s3', 0, -18 * lejos, 0, 0, queda); pon('tapa', 0, 0, 0, 0, 1 - abre);
  for (const [n, l] of [['hojaI', -1], ['hojaD', 1]]) { pon(n, l * 2.97, 87.75 - 18 * lejos, 0, 0, abre > 0 ? queda : 0); o[n].setAttribute('transform', `${o[n].getAttribute('transform')} rotate(${l * 45 * abre})`); }
  pon('sat', 0, 88.6 + 14 * paso(t, 4.1, 4.8), 0, 0, abre > 0 ? 1 : 0);
  const alas = mezcla(0.05, 1, paso(t, 5.05, 5.85)); // en acordeón: de lado se ven estrechas y se estiran
  o.sat.querySelectorAll('.ala').forEach((g, i) => g.setAttribute('transform', `translate(${i ? -1.1 : 1.1} 0) scale(${alas} 1)`));
  pon('llama1', 0, 0, 0, 0, t > 0.02 && t < 1 ? 1 : 0); pon('llama2', 0, 0, 0, 0, t > 1.4 && t < 2.2 ? 1 : 0); pon('llama3', 0, 0, 0, 0, t > 2.6 && t < 2.98 ? 1 : 0);
  const linea = (l, a, b) => { l.setAttribute('x1', W / 2); l.setAttribute('x2', W / 2); l.setAttribute('y1', a); l.setAttribute('y2', b); };
  const abajo = y + 24 * e; linea(via, 0, H); linea(hecho, Math.min(H, abajo + (t < 1 ? 60 * base : 0)), H);
  raiz.dataset.instante = t.toFixed(2);
}

// ---- bucle: solo dibuja mientras algo cambia
let ahora = null; let cuadro = 0; let antes = 0;
const puesta = () => raiz.dataset.vuelo === 'animada';
const activo = () => puesta() && raiz.dataset.escena === 'riel';
function andar() { if (!cuadro && lienzo && activo()) cuadro = requestAnimationFrame(paso1); }
function paso1(t) {
  cuadro = 0;
  const meta = Math.min(Math.max(scrollY, 0), puntos.at(-1)[0]); const dt = Math.min(0.05, (t - antes) / 1000 || 0.016); antes = t;
  ahora = ahora === null ? meta : ahora + (meta - ahora) * (1 - Math.exp(-dt * 12));
  if (Math.abs(meta - ahora) < 0.5) ahora = meta;
  pintar(ahora);
  if (ahora !== meta) andar();
}
// ---- grande o pequeño. Si la grande falla o va lenta, se queda el pequeño
let grande = null; let falla = false;
function fallo() { falla = true; elegir(); }
function elegir() {
  raiz.dataset.escena = ancha.matches && !quieto.matches && !navigator.connection?.saveData && !falla ? 'grande' : 'riel';
  ahora = null; colocar();
  if (!puesta() || raiz.dataset.escena !== 'grande') return;
  grande ??= import('./vuelo/vuelo.js');
  grande.then((m) => m.arrancar(fallo)).catch(fallo);
}
function colocar() {
  if (!activo()) return;
  if (!lienzo) dibujar();
  medir();
  if (quieto.matches) pintar(0); else andar(); // con movimiento reducido, el cohete se queda quieto en la rampa
}
addEventListener('scroll', () => { if (!quieto.matches) andar(); }, { passive: true });
quieto.addEventListener('change', elegir);
ancha.addEventListener('change', elegir);
new ResizeObserver(colocar).observe(document.body);
addEventListener('resize', colocar);

boton.hidden = false;
boton.addEventListener('click', () => {
  const poner = !puesta();
  try { if (poner) localStorage.removeItem('cv-vuelo'); else localStorage.setItem('cv-vuelo', 'no'); } catch { /* sin memoria */ }
  const bloque = [...document.querySelectorAll('header, section')].findLast((b) => b.getBoundingClientRect().top < innerHeight * 0.5);
  const y = bloque.getBoundingClientRect().top;
  raiz.dataset.vuelo = poner ? 'animada' : 'sin';
  if (scrollY > 0) scrollBy({ top: bloque.getBoundingClientRect().top - y, behavior: 'instant' }); // no se pierde el sitio
  elegir();
});
// primero se pinta el CV; el 3D viene después
colocar();
const luego = () => ('requestIdleCallback' in window ? requestIdleCallback(elegir, { timeout: 1500 }) : setTimeout(elegir, 200));
if (document.readyState === 'complete') luego(); else addEventListener('load', luego, { once: true });
