// La secuencia grande del despegue, para ordenador. La posición del scroll decide el instante T (0 a 9), así que funciona
// igual hacia delante y hacia atrás. Las piezas y su animación vienen de Blender (blender/saturn_v.py); aquí
// se ponen la cámara, la Tierra, el dibujo de líneas y el reparto por la página. Es una ilustración: no representa datos.
const raiz = document.documentElement;
const caja = document.getElementById('vuelo');
const ruta = (r) => new URL(r, import.meta.url).href;
const elegida = new URLSearchParams(location.search).get('vuelo') === 'animada'; // para probar: no se cambia por el pequeño aunque vaya lenta
const activa = () => raiz.dataset.vuelo === 'animada' && raiz.dataset.escena === 'grande';
let escena = null; let cargando = false; let avisar = () => {};

// ---- valores por instante: [T, valor...], con paso suave entre claves
const suave = (x) => x * x * (3 - 2 * x);
function valor(claves, t) {
  let i = 1;
  while (i < claves.length - 1 && claves[i][0] < t) i++;
  const [a, b] = [claves[i - 1], claves[i]];
  const k = suave(Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))));
  return a.slice(1).map((v, j) => v + (b[j + 1] - v) * k);
}
// centro (m sobre la base), alto y ancho que deben caber (m), giro, elevación e inclinación (grados)
const CAMARA = [
  [0, 53, 130, 42, 24, -7, 0], [0.5, 55, 124, 40, 30, -4, 0], [0.95, 56, 122, 34, 38, -2, 6], [1.4, 34, 172, 56, 44, 2, 12],
  [2, 58, 128, 48, 40, 4, 17], [2.5, 92, 88, 52, 36, 4, 20], [3, 76, 76, 34, 36, 6, 24], [3.45, 58, 118, 50, 34, 8, 28],
  [4.05, 88, 50, 26, 30, 10, 34], [4.65, 98, 64, 38, 26, 12, 36], [5.3, 85, 32, 22, 30, 20, 34], [6.1, 85, 26, 16, 40, 24, 26],
  [6.8, 85, 26, 16, 34, 16, 14], [7.3, 85, 11, 9, 28, 10, 8], [8.1, 85, 15, 17, 30, 12, -8], [9, 85, 22, 25, 38, 14, -14]];
const SIGUE = [[5.3, 0], [5.8, 1]]; // la cámara pasa del cohete al satélite
const ALTURA = [[0.03, 0], [0.3, 45], [0.6, 330], [1, 1700]];
const PAPEL = 0xffffff; const LINEA = '#1d3545'; const TENUE = '#8199a8'; const ACENTO = '#1a6b4a'; // el acento, solo para la llama y el satélite
const COTAS = [0, 42.65, 47.63, 72.68, 85.67, 94.21, 100.46, 110.62]; // separaciones y puntas, en metros (blender/MEDIDAS.md)
// Tierra: distancia al centro (radios, exagerada), altura del horizonte en pantalla (grados) y cuánto mira hacia el norte (grados)
const TIERRA = [[0.6, 1.05, -34, 0], [1.3, 1.06, -13, 0], [3, 1.12, -10, 0], [5, 1.18, -8, 0], [6.9, 1.25, -6, 0], [8.2, 1.5, 11, 18], [9, 1.5, 13, 18]];
// Órbita: 50° de inclinación, como el Skylab. Sale de Florida y, una vuelta y cuarto después, cruza el Mediterráneo hacia el sur.
const INCL = 50 * Math.PI / 180; const U0 = 38.5;
const ARGUMENTO = [[1, U0], [4, 75], [7, 420], [8.4, 482], [9, 486.5]];
function traza(t) { // latitud y longitud bajo el satélite (radianes)
  const u = valor(ARGUMENTO, t)[0]; const r = Math.PI / 180;
  const nodo = (g) => Math.atan2(Math.cos(INCL) * Math.sin(g * r), Math.cos(g * r));
  const giro = -22.9 * (u - U0) / 360; // la Tierra gira unos 23° en cada vuelta
  return [Math.asin(Math.sin(INCL) * Math.sin(u * r)), -80.6 * r + nodo(u) - nodo(U0) + giro * r];
}

// ---- reparto por la página: en qué instante va la secuencia cuando cada apartado entra en pantalla
const LLEGADA = { proyectos: 0.95, skills: 2.95, formacion: 4.2, experiencia: 5.4, contacto: 6.7 };
let puntos = [[0, 0], [1, 9]];
function medir() {
  const fin = Math.max(1, raiz.scrollHeight - innerHeight);
  puntos = Object.entries(LLEGADA).map(([id, v]) => [document.getElementById(id).getBoundingClientRect().top + scrollY - innerHeight * 0.6, v]);
  const k = Math.min(1, 0.82 * fin / puntos.at(-1)[0]); // en pantallas muy altas se encoge todo para que quepa el final
  puntos = [[0, 0], ...puntos.map(([y, v]) => [Math.max(0, y * k), v]), [fin, 9]];
}
function instante() {
  const s = Math.min(Math.max(scrollY, 0), puntos.at(-1)[0]);
  let i = 1;
  while (i < puntos.length - 1 && puntos[i][0] < s) i++;
  const [a, b] = [puntos[i - 1], puntos[i]];
  return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (s - a[0]) / Math.max(1, b[0] - a[0])));
}
// Dónde se encuadra dentro de la franja: centro y tamaño en píxeles. Deja libre el borde izquierdo, que se desvanece.
const zona = (W, H) => [W * 0.54, H * 0.5, W * 0.84, H * 0.92];

async function crear() {
  const THREE = await import('three');
  const { GLTFLoader } = await import('./vendor/three/loaders/GLTFLoader.js');
  const { mergeVertices } = await import('./vendor/three/utils/BufferGeometryUtils.js');
  const { trazos, silueta, ajustar } = (await import('./lineas.js')).lapiz(THREE, mergeVertices);
  const texturas = new THREE.TextureLoader();
  const [gltf, mundo, medi] = await Promise.all([new GLTFLoader().loadAsync(ruta('modelo/vuelo.glb')),
    texturas.loadAsync(ruta('img/tierra.webp')), texturas.loadAsync(ruta('img/mediterraneo.webp'))]);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.autoClear = false; renderer.setClearColor(PAPEL);
  let dpr = Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.5 : 2);
  const lienzo = renderer.domElement;

  // --- fondo: papel y Tierra, con su propia cámara
  const lejos = new THREE.Scene(); const camL = new THREE.PerspectiveCamera(40, 1, 0.01, 60);
  for (const x of [mundo, medi]) { x.format = THREE.RedFormat; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; } // un solo canal: ocupa la cuarta parte
  const r = Math.PI / 180;
  const tierra = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 96), new THREE.ShaderMaterial({
    toneMapped: false, uniforms: { mundo: { value: mundo }, medi: { value: medi } },
    vertexShader: 'varying vec3 p, w; void main(){ p = position; w = cameraPosition - position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // costa donde la lámina vale la mitad, retícula cada 10 grados y borde del planeta
    fragmentShader: `varying vec3 p, w; uniform sampler2D mundo, medi;
      float reticula(float x){ return 1.0 - smoothstep(0.0, 1.0, abs(fract(x / 10.0 - 0.5) - 0.5) * 10.0 / fwidth(x) - 0.25); }
      void main(){
        vec3 n = normalize(p); float lat = degrees(asin(n.y)); float lon = degrees(atan(-n.z, n.x));
        vec2 a = vec2((lon + 25.0) / 75.0, (lat - 20.0) / 40.0);
        float dentro = step(0.0, a.x) * step(a.x, 1.0) * step(0.0, a.y) * step(a.y, 1.0);
        float m = mix(textureLod(mundo, vec2(lon / 360.0 + 0.5, lat / 180.0 + 0.5), 0.0).r, textureLod(medi, a, 0.0).r, dentro);
        float vista = max(dot(n, normalize(w)), 0.0);
        float costa = (1.0 - smoothstep(0.6, 1.6, abs(m - 0.5) / max(fwidth(m), 0.02) / 1.1)) * smoothstep(0.03, 0.2, vista) * step(abs(m - 0.5), 0.42);
        float malla = max(reticula(lat), reticula(lon)) * smoothstep(0.08, 0.4, vista) * step(abs(lat), 80.0);
        float limbo = 1.0 - smoothstep(0.0, 1.4, vista / max(fwidth(vista), 0.0005) / 14.0);
        vec3 c = mix(vec3(0.957, 0.973, 0.980), vec3(0.875, 0.918, 0.902), smoothstep(0.45, 0.55, m));
        c = mix(c, vec3(0.45, 0.58, 0.66), malla * 0.3);
        gl_FragColor = vec4(mix(c, vec3(0.30, 0.44, 0.52), max(costa, limbo) * 0.9), 1.0);
      }`,
  }));
  lejos.add(tierra);

  // --- primer plano: cohete, satélite y torre, en metros
  const cerca = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(28, 1, 4, 6000);
  cerca.add(gltf.scene);
  const pieza = Object.fromEntries(['s1', 'anillo', 's2', 's3', 'csm', 'les', 'sat', 'suelo', 'llama1', 'llama2', 'llama3', 'llama4'].map((n) => [n, gltf.scene.getObjectByName(n)]));
  const mezclador = new THREE.AnimationMixer(gltf.scene); const dura = gltf.animations[0].duration;
  gltf.animations.forEach((a) => mezclador.clipAction(a).play());
  const mallas = []; gltf.scene.traverse((o) => { if (o.isMesh) mallas.push(o); });
  const cuelga = (o, ...nombres) => { for (let x = o; x; x = x.parent) if (nombres.some((n) => x.name.startsWith(n))) return true; return false; };
  const RELLENO = { negro: 0x2b4557, panel: 0xcfe4da };
  for (const o of mallas) {
    const tipo = o.material.name;
    if (tipo === 'fuego' || tipo === 'hidrogeno') {
      o.add(trazos(new THREE.EdgesGeometry(o.geometry, 1), ACENTO, 0.75, 0.8));
      o.material = new THREE.MeshBasicMaterial({ color: ACENTO, transparent: true, opacity: 0.1, depthWrite: false });
      continue;
    }
    const sat = cuelga(o, 'sat', 'ala'); const torre = cuelga(o, 'suelo'); const color = sat ? ACENTO : torre ? TENUE : LINEA;
    // el relleno tapa las líneas de detrás
    o.material = new THREE.MeshBasicMaterial({ color: (!sat || tipo === 'panel') && RELLENO[tipo] || PAPEL, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    o.add(trazos(new THREE.EdgesGeometry(o.geometry, 24), color, torre ? 0.6 : 0.9, torre ? 0.7 : 0.9));
    if (!torre) o.add(silueta(o.geometry, color));
  }
  const plano = [-4000, -14, 0, 4000, -14, 0, -17, 0, 0, -17, 110.62, 0]; // línea de tierra y escala de alturas
  for (const z of COTAS) plano.push(-19, z, 0, -15, z, 0);
  pieza.suelo.add(trazos(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(plano, 3)), '#5d7787', 0.75, 0.7));
  const foco = new THREE.Vector3(); const psat = new THREE.Vector3(); const dir = new THREE.Vector3();
  const norte = new THREE.Vector3(); const mira = new THREE.Vector3(); let W = 1; let H = 1;

  function pintar(t, reloj) {
    mezclador.setTime(Math.min(t, dura - 0.001));
    const parpadeo = 1 + 0.05 * Math.sin(reloj * 31) + 0.04 * Math.sin(reloj * 47);
    const llama = (o, a, b) => { const k = Math.min(1, (t - a) / 0.08 + 0.35, (b - t) / 0.06); o.visible = t >= a && k > 0; if (o.visible) o.scale.set(1, k * parpadeo, 1); };
    llama(pieza.llama1, 0, 0.98); llama(pieza.llama2, 1.3, 2.96); llama(pieza.llama3, 3.4, 4.02); llama(pieza.llama4, 2.2, 2.75);
    pieza.s1.visible = t < 1.8; pieza.anillo.visible = t < 2.12; pieza.les.visible = t < 2.85; pieza.s2.visible = t < 3.82;
    pieza.csm.visible = t < 5.35; pieza.s3.visible = t < 7.25; pieza.sat.visible = t > 4.1;
    const alto = valor(ALTURA, t)[0];
    pieza.suelo.visible = t < 1; pieza.suelo.position.y = -alto;

    // cámara de cerca: lo que importa en cada fase cabe en la zona libre de texto
    const [cy, h, w, az, el, incl] = valor(CAMARA, t); const [zx, zy, zw, zh] = zona(W, H);
    pieza.sat.getWorldPosition(psat); foco.set(0, cy, 0).lerp(psat, valor(SIGUE, t)[0]);
    const tg = 2 * Math.tan(cam.fov * r / 2); const dist = Math.max(h * H / (zh * tg), w * H / (zw * tg));
    dir.set(Math.sin(az * r) * Math.cos(el * r), Math.sin(el * r), Math.cos(az * r) * Math.cos(el * r));
    cam.position.copy(foco).addScaledVector(dir, dist);
    if (pieza.suelo.visible) cam.position.y = Math.max(cam.position.y, 4 - alto); // nunca bajo el suelo
    cam.up.set(0, 1, 0); cam.lookAt(foco); cam.rotateZ(incl * r);
    cam.setViewOffset(W, H, W / 2 - zx, H / 2 - zy, W, H);

    // cámara de lejos: sobre la traza de la órbita, mirando hacia el norte
    const [d, hz, sur] = valor(TIERRA, t); const [la, lo] = traza(t); const lat = la - sur * r;
    dir.set(Math.cos(lat) * Math.cos(lo), Math.sin(lat), -Math.cos(lat) * Math.sin(lo));
    norte.set(-Math.sin(lat) * Math.cos(lo), Math.cos(lat), Math.sin(lat) * Math.sin(lo));
    const cab = Math.asin(1 / d) - hz * r;
    camL.position.copy(dir).multiplyScalar(d); camL.up.copy(dir).addScaledVector(norte, 0.5);
    camL.lookAt(mira.copy(camL.position).addScaledVector(dir, -Math.cos(cab)).addScaledVector(norte, Math.sin(cab)));
    camL.setViewOffset(W, H, (W / 2 - zx) * 0.9, H / 2 - zy, W, H);
    tierra.visible = t > 0.6;
    renderer.clear(); renderer.render(lejos, camL); renderer.clearDepth(); renderer.render(cerca, cam);
  }
  function encajar() {
    W = caja.clientWidth; H = caja.clientHeight; if (!W || !H) return;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    cam.aspect = camL.aspect = W / H;
    ajustar(W, H, dpr);
  }
  return { lienzo, pintar, encajar, aligerar() { if (dpr <= 1) return false; dpr = 1; encajar(); return true; } };
}

// ---- bucle: solo dibuja si algo cambia. La llama parpadea mientras se baja y un momento después; en reposo, nada
let t = null; let cuadro = 0; let antes = 0; let sucio = true; let tiempos = []; let movido = 0;
function andar() { if (!cuadro && escena && activa() && !document.hidden) cuadro = requestAnimationFrame(dibujar); }
function dibujar(ahora) {
  cuadro = 0;
  const dt = Math.min(0.1, (ahora - antes) / 1000); const seguido = antes && ahora - antes < 400; antes = ahora;
  const meta = instante();
  t = t === null ? meta : t + (meta - t) * (1 - Math.exp(-dt * 7));
  if (t !== meta && Math.abs(meta - t) < 0.0005) { t = meta; sucio = true; } // el último cuadro también se pinta
  if (t !== meta || sucio) movido = ahora;
  const encendido = t < 4.05 && ahora - movido < 600;
  if (sucio || t !== meta || encendido) { escena.pintar(t, ahora / 1000); sucio = false; if (seguido) vigilar(ahora - vigilar.antes); vigilar.antes = ahora; }
  raiz.dataset.instante = t.toFixed(2);
  if (t !== meta || encendido) andar(); else antes = 0;
}
// Si de media no llega a unos 25 cuadros por segundo, primero baja la resolución y después deja el cohete pequeño.
function vigilar(ms) {
  if (elegida || !(ms > 0 && ms < 400)) return;
  tiempos.push(ms);
  if (tiempos.length < 50) return;
  const media = tiempos.slice(10).sort((a, b) => a - b)[20]; tiempos = [];
  if (media > 40 && !escena.aligerar()) fallar();
}
function fallar() { parar(); avisar(); }
function parar() { cancelAnimationFrame(cuadro); cuadro = 0; antes = 0; tiempos = []; }
function recolocar() { if (!activa()) return; medir(); escena?.encajar(); sucio = true; andar(); }

export async function arrancar(alFallar) {
  avisar = alFallar;
  if (escena) { t = null; recolocar(); return; }
  if (cargando) return;
  cargando = true;
  try {
    const nueva = await crear();
    nueva.lienzo.addEventListener('webglcontextlost', () => { parar(); escena = null; nueva.lienzo.remove(); fallar(); });
    caja.append(nueva.lienzo); escena = nueva;
    new ResizeObserver(recolocar).observe(document.body); // idioma, letras, imágenes o ventana
    recolocar(); requestAnimationFrame(() => caja.classList.add('lista'));
  } catch (e) { console.warn(e); fallar(); }
  cargando = false;
}
addEventListener('scroll', andar, { passive: true });
addEventListener('resize', recolocar);
document.addEventListener('visibilitychange', () => { antes = 0; tiempos = []; andar(); });
