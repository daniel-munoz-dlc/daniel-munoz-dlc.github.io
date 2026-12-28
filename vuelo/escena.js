// El vuelo en 3D, dibujado con líneas. Lo usan las dos versiones: la de ordenador y la de móvil (vuelo.js decide cuándo y dónde).
// pintar(u, s, zona): u es el punto del vuelo, de 0 a 5, y sale solo del scroll, así que va igual hacia delante y hacia atrás.
//   0-1 despegue, 1-2 en el aire, 2-3 separación de la primera fase, 3-4 cofia y satélite, 4-5 satélite sobre España.
// Las piezas vienen de Blender (blender/saturn_v.py); aquí se mueven. Es una ilustración: no representa datos.
const ruta = (r) => new URL(r, import.meta.url).href;
const suave = (x) => x * x * (3 - 2 * x);
const PAPEL = 0xffffff; const LINEA = '#1d3545'; const TENUE = '#8199a8'; const ACENTO = '#1a6b4a'; // el acento, solo para la llama y el satélite
const COTAS = [0, 42.65, 47.63, 72.68, 85.67, 94.21, 100.46, 110.62]; // separaciones y puntas, en metros (blender/MEDIDAS.md)

export async function crear() {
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
  const tierra = new THREE.Mesh(new THREE.SphereGeometry(1, 384, 192), new THREE.ShaderMaterial({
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

  // ===== el recorrido. s es el scroll: con él vibra y titila, sin reloj
  const lim = (x) => Math.min(1, Math.max(0, x)); const tramo = (u, a, b) => lim((u - a) / (b - a));
  // curva suave que pasa por todas las claves sin pararse en ellas ni pasarse
  function curva(cl, u) {
    const n = cl.length; if (u <= cl[0][0]) return cl[0].slice(1); if (u >= cl[n - 1][0]) return cl[n - 1].slice(1);
    let i = 0; while (cl[i + 1][0] < u) i++;
    const h = cl[i + 1][0] - cl[i][0]; const k = (u - cl[i][0]) / h; const k2 = k * k; const k3 = k2 * k;
    const pend = (j, c) => { if (j === 0 || j === n - 1) return 0; const a = (cl[j][c] - cl[j - 1][c]) / (cl[j][0] - cl[j - 1][0]); const b = (cl[j + 1][c] - cl[j][c]) / (cl[j + 1][0] - cl[j][0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
    return cl[i].slice(1).map((v, j) => (2 * k3 - 3 * k2 + 1) * v + (k3 - 2 * k2 + k) * h * pend(i, j + 1) + (3 * k2 - 2 * k3) * cl[i + 1][j + 1] + (k3 - k2) * h * pend(i + 1, j + 1));
  }
  // centro (m sobre la base del cohete), alto y ancho que caben, giro, elevación, inclinación
  const PLANO = [[0, 54, 178, 56, 30, -3, 0], [0.5, 44, 182, 56, 31, -3, 0.5], [1, 30, 186, 58, 34, -2, 3], [1.5, 30, 188, 60, 37, -1, 8], [2, 32, 188, 62, 39, 0, 13],
    [2.5, 30, 200, 74, 40, 1, 16], [3, 64, 126, 46, 38, 5, 20], [3.25, 83, 66, 34, 35, 11, 24], [3.5, 88, 42, 31, 32, 18, 28], [4, 98, 28, 25, 34, 18, 18], [4.5, 98, 24, 22, 34, 15, -4], [5, 98, 24, 23, 34, 14, -10]];
  // Tierra: distancia al centro (radios, exagerada), horizonte (grados en pantalla), cuánto mira al norte, y punto que se ve (lat, lon)
  const GLOBO = [[0, 1.012, -10, 0, 28.5, -80.6], [1, 1.015, -12.5, 0, 28.6, -80], [2, 1.045, -16.5, 0, 30, -76], [3, 1.11, -14, 0, 36, -62], [4, 1.24, -7, 4, 45, -34], [4.25, 1.38, 4, 12, 42, -19], [4.52, 1.5, 11.5, 18, 37.5, -5], [5, 1.5, 12.5, 18, 36.5, -3.7]];
  const SITIO = [[4, 0, 0], [4.2, -4.5, 0.5], [4.55, 1, 3.2], [5, 3, 4]]; // por dónde se desliza el satélite respecto al centro (m)
  const base = Object.fromEntries(Object.entries(pieza).map(([n, o]) => [n, o.position.clone()]));
  // la cofia, en dos mitades con la bisagra abajo
  const mitades = [1, -1].map((lado) => { const g = new THREE.Group(); g.position.set(3.1 * lado, 7.54, 0); pieza.s3.add(g); g.updateWorldMatrix(true, false);
    for (const n of lado > 0 ? [0, 3] : [1, 2]) g.attach(gltf.scene.getObjectByName('bisagra' + n)); return g; });
  const alas = [0, 1, 2].map((n) => ['alaD', 'alaI'].map((a) => gltf.scene.getObjectByName(a + n)));
  // humo: discos blancos con su borde detrás, para que se lea como una sola nube de línea
  const humo = new THREE.Group(); pieza.suelo.add(humo); const redondo = new THREE.CircleGeometry(1, 40);
  const color = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace), toneMapped: false });
  const blanco = new THREE.MeshBasicMaterial({ color: PAPEL }); const borde = color('#7d95a4');
  const nubes = Array.from({ length: 42 }, (_, i) => { const azar = (n) => { const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
    const o = { lado: i % 2 ? 1 : -1, nace: 0.03 + azar(1) * 0.3, lejos: 8 + azar(2) * 44, z: i < 21 ? -14 - azar(3) * 12 : 8 + azar(3) * 10, r: 5 + azar(4) * 8, sube: azar(5), columna: i % 3 === 0,
      cara: new THREE.Mesh(redondo, blanco), raya: new THREE.Mesh(redondo, borde) }; humo.add(o.raya, o.cara); return o; });
  const atras = new THREE.Vector3(); const der = new THREE.Vector3(); const arr = new THREE.Vector3();
  camL.near = 0.001;

  function pintar(u, s, [zx, zy, zw, zh], [y0, y1] = [0, H]) { // zona: centro y tamaño, en píxeles, donde tiene que caber; y de qué altura a qué altura se pinta
    const pon = (n, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const b = base[n]; pieza[n].position.set(b.x + x, b.y + y, b.z + z); pieza[n].rotation.set(rx, ry, rz); };
    const arranque = tramo(u, 0.04, 0.2); const alto = 330 * tramo(u, 0.2, 1) ** 2.3; // despacio al principio
    const tiembla = arranque * (1 - tramo(u, 0.7, 1.6)); const vx = tiembla * 0.35 * Math.sin(s * 0.83); const vy = tiembla * 0.2 * Math.sin(s * 1.37);
    const titila = 1 + 0.05 * Math.sin(s * 0.31) + 0.04 * Math.sin(s * 0.53);

    // etapas
    const c1 = tramo(u, 2.18, 2.95); pon('s1', vx - 20 * c1, vy - 190 * c1 ** 1.7, 0, 0.3 * c1, 0.9 * c1, 1.9 * c1 ** 1.25); pieza.s1.visible = u < 2.95;
    const ca = tramo(u, 2.7, 3.02); pon('anillo', vx + 7 * ca, vy - 110 * ca ** 1.8, 0, 0, 0, -0.5 * ca); pieza.anillo.visible = u < 3.02;
    const c2 = tramo(u, 3.03, 3.34); pon('s2', vx + 10 * c2, vy - 95 * c2 ** 1.7, 0, 0, 0.4 * c2, -0.8 * c2); pieza.s2.visible = u < 3.34;
    const cl = tramo(u, 2.8, 3.1); pon('les', vx + 34 * cl ** 2, vy + 95 * cl ** 1.6, 0, 0, 0, -0.8 * cl); pieza.les.visible = u < 3.1;
    const cc = tramo(u, 3.23, 3.49); pon('csm', vx - 14 * cc, vy + 52 * cc ** 1.6, 5 * cc, 0, 0, 0.35 * cc); pieza.csm.visible = u < 3.49;
    const c3 = tramo(u, 3.75, 4.3); pon('s3', vx, vy - 60 * c3 ** 1.6, 0, 0, 0, 0.35 * c3); pieza.s3.visible = u < 4.3;
    // cofia: primero se abre y después cada mitad se aleja
    const abre = suave(tramo(u, 3.3, 3.52)); const va = tramo(u, 3.46, 3.86);
    mitades.forEach((g, i) => { const l = i ? -1 : 1; g.position.set((3.1 + 34 * va ** 1.4) * l, 7.54 - 9 * va ** 2, 0); g.rotation.set(0, 0, -l * (0.75 * abre + 1.3 * va)); g.visible = u < 3.86; });
    // satélite: sale, se gira hacia la Tierra y abre los paneles, de dentro afuera
    pon('sat', vx, vy + 17 * suave(tramo(u, 3.4, 4)), 0, -2.27 * suave(tramo(u, 3.85, 4.5))); pieza.sat.visible = u > 3.1;
    const r90 = Math.PI / 2; [[3.62, 3.74, r90], [3.69, 3.83, -2 * r90], [3.78, 3.93, 2 * r90]].forEach(([a, b, g], n) => alas[n].forEach((o) => o.rotation.set(0, g * (1 - suave(tramo(u, a, b))), 0)));

    // llamas: crecen al encender y, con la altura, se ensanchan
    const fuego = (o, k, ancho, largo) => { o.visible = k > 0.01; if (o.visible) o.scale.set(ancho, k * largo * titila, ancho); };
    const altura = tramo(u, 0.9, 2.05); const sitio = Math.min(1, (alto + 6) / 52); // en la rampa no atraviesa el suelo
    fuego(pieza.llama1, arranque * (1 - tramo(u, 2.06, 2.16)), 1 + 0.9 * altura, Math.min(sitio, 1 - 0.3 * altura));
    fuego(pieza.llama2, tramo(u, 2.42, 2.56) * (1 - tramo(u, 2.98, 3.03)), 1.25, 1);
    fuego(pieza.llama3, tramo(u, 3.08, 3.13) * (1 - tramo(u, 3.18, 3.22)), 1.2, 0.8); // se apaga antes de soltar la nave Apolo
    fuego(pieza.llama4, tramo(u, 2.79, 2.82) * (1 - tramo(u, 2.98, 3.08)), 1, 1);
    pieza.suelo.visible = u < 1; pieza.suelo.position.y = -alto;

    // cámara de cerca
    const [cy, h, w, az, el, incl] = curva(PLANO, u);
    pieza.sat.getWorldPosition(psat); const sigue = suave(tramo(u, 3.55, 4)); foco.set(0, cy, 0).lerp(psat, sigue);
    const tg = 2 * Math.tan(cam.fov * r / 2); const dist = Math.max(h * H / (zh * tg), w * H / (zw * tg));
    dir.set(Math.sin(az * r) * Math.cos(el * r), Math.sin(el * r), Math.cos(az * r) * Math.cos(el * r));
    cam.up.set(0, 1, 0); cam.position.copy(foco).addScaledVector(dir, dist); if (pieza.suelo.visible) cam.position.y = Math.max(cam.position.y, 4 - alto);
    cam.lookAt(foco); cam.rotateZ(incl * r); cam.updateMatrixWorld();
    const [sx, sy] = curva(SITIO, u); der.setFromMatrixColumn(cam.matrixWorld, 0); arr.setFromMatrixColumn(cam.matrixWorld, 1);
    cam.position.addScaledVector(der, -sx).addScaledVector(arr, -sy);
    cam.setViewOffset(W, H, W / 2 - zx, H / 2 - zy, W, H);

    humo.visible = pieza.suelo.visible && u > 0.05;
    if (humo.visible) {
      const px = dist * tg / H; atras.set(0, 0, 1).applyQuaternion(cam.quaternion);
      for (const n of nubes) {
        const q = tramo(u, n.nace, n.nace + 0.6); const v = q > 0; n.cara.visible = n.raya.visible = v; if (!v) continue;
        const e = 1 - (1 - q) ** 2; const rad = (n.r * 0.35 + n.r * e) * (n.columna ? 0.6 : 1);
        if (n.columna) n.cara.position.set(n.lado * (2 + 3 * n.sube), -8 + Math.min(alto * 0.8, 80) * n.sube * e, -10 - n.sube * 3);
        else n.cara.position.set(n.lado * (7 + n.lejos * e), -13 + rad * (0.35 + 0.45 * n.sube * e), n.z);
        n.cara.quaternion.copy(cam.quaternion); n.cara.scale.setScalar(rad);
        n.raya.quaternion.copy(cam.quaternion); n.raya.scale.setScalar(rad + 1.5 * px); n.raya.position.copy(n.cara.position).addScaledVector(atras, -4);
      }
    }

    // cámara de lejos
    const [d, hz, sur, la, lo] = curva(GLOBO, u); const lat = (la - sur) * r; const lon = lo * r;
    dir.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
    norte.set(-Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon));
    const cab = Math.asin(1 / d) - hz * r;
    camL.position.copy(dir).multiplyScalar(d); camL.up.copy(dir).addScaledVector(norte, 0.5);
    camL.lookAt(mira.copy(camL.position).addScaledVector(dir, -Math.cos(cab)).addScaledVector(norte, Math.sin(cab)));
    const e = Math.max(0.2, Math.max(h * H / (H * 0.92 * tg), w * H / (W * 0.86 * tg)) / dist); // se encoge a la vez que el cohete
    camL.setViewOffset(W * e, H * e, W * e / 2 - zx, H * e / 2 - zy, W, H);
    renderer.setScissorTest(true); renderer.setScissor(0, H - y1, W, y1 - y0);
    renderer.clear(); renderer.render(lejos, camL); renderer.clearDepth(); renderer.render(cerca, cam);
    return incl;
  }
  function encajar() {
    W = lienzo.parentElement?.clientWidth; H = lienzo.parentElement?.clientHeight; if (!W || !H) return;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    cam.aspect = camL.aspect = W / H;
    ajustar(W, H, dpr);
  }
  return { lienzo, pintar, encajar, aligerar() { if (dpr <= 1) return false; dpr = 1; encajar(); return true; } };
}

// Estelas de velocidad, en un lienzo 2D encima: más, más largas y más marcadas cuanto más corre. Se mueven solo con el scroll
export function estelas(g, u, s, incl, W, y0, y1) {
  const corre = Math.min(1, Math.max(0, (u - 0.75) / 1.1)) * Math.min(1, Math.max(0, (2.3 - u) / 0.25));
  if (corre <= 0) return;
  const cuantas = 48 * corre; const cae = Math.tan((incl + 1) * Math.PI / 180); g.lineWidth = 1.2 + 0.8 * corre;
  for (let n = 0; n < cuantas; n++) {
    const largo = (10 + (n * 31) % 26) * (0.5 + 2.4 * corre); const alto = y1 - y0 + largo;
    const y = y0 - largo + ((n * 137 + s * (1.2 + (n % 3) * 0.5)) % alto);
    const x = (((n * 97) % 100) / 100 * 0.36 + (n % 2 ? 0.66 : 0)) * W;
    g.globalAlpha = Math.min(1, cuantas - n) * (0.45 + 0.55 * corre); g.strokeStyle = n % 3 ? TENUE : ACENTO;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - largo * cae, y + largo); g.stroke();
  }
  g.globalAlpha = 1;
}
