// Dibujo de líneas finas para el fondo. WebGL solo traza líneas de un píxel, así que aquí cada segmento es una tira
// orientada a la pantalla con el grosor que se pida. grosor y tam se comparten: cambian con la ventana.
export function lapiz(THREE, mergeVertices) {
  const grosor = { value: 1 }; const tam = { value: new THREE.Vector2(1, 1) };
  const tinta = (c) => ({ value: new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace) }); // el color va directo a la pantalla

  // segmentos: geometría con pares de puntos (como la que da EdgesGeometry)
  function trazos(segmentos, color, opacidad = 1, ancho = 1) {
    const e = segmentos.attributes.position; const n = e.count / 2;
    const p = new Float32Array(n * 12); const otro = new Float32Array(n * 12); const lado = new Float32Array(n * 4); const indice = [];
    for (let i = 0; i < n; i++) {
      const a = [e.getX(2 * i), e.getY(2 * i), e.getZ(2 * i)]; const b = [e.getX(2 * i + 1), e.getY(2 * i + 1), e.getZ(2 * i + 1)];
      p.set([...a, ...a, ...b, ...b], i * 12); otro.set([...b, ...b, ...a, ...a], i * 12); lado.set([1, -1, -1, 1], i * 4);
      indice.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 2, 4 * i + 1, 4 * i + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('otro', new THREE.BufferAttribute(otro, 3));
    geo.setAttribute('lado', new THREE.BufferAttribute(lado, 1)); geo.setIndex(indice);
    const malla = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, uniforms: { color: tinta(color), opacidad: { value: opacidad }, ancho: { value: ancho }, grosor, tam },
      vertexShader: `attribute vec3 otro; attribute float lado; uniform float grosor, ancho; uniform vec2 tam;
        void main(){
          vec4 a = modelViewMatrix * vec4(position, 1.0); a.xyz *= 0.9994; a = projectionMatrix * a; // un pelo por delante de su cara
          vec4 b = projectionMatrix * modelViewMatrix * vec4(otro, 1.0);
          vec2 d = normalize((b.xy / b.w - a.xy / a.w) * tam + 1e-6);
          a.xy += vec2(-d.y, d.x) * lado * grosor * ancho / tam * a.w; gl_Position = a;
        }`,
      fragmentShader: 'uniform vec3 color; uniform float opacidad; void main(){ gl_FragColor = vec4(color, opacidad); }',
    }));
    malla.frustumCulled = false; malla.renderOrder = 3;
    return malla;
  }

  // silueta: la misma pieza, un poco mayor en pantalla y vista por detrás
  function silueta(pieza, color) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', pieza.attributes.position); g.setIndex(pieza.index);
    const unida = mergeVertices(g, 0.001); unida.computeVertexNormals();
    return new THREE.Mesh(unida, new THREE.ShaderMaterial({
      side: THREE.BackSide, toneMapped: false, uniforms: { color: tinta(color), grosor, tam },
      vertexShader: `uniform float grosor; uniform vec2 tam;
        void main(){
          vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec2 n = (projectionMatrix * vec4(normalMatrix * normal, 0.0)).xy;
          a.xy += normalize(n * tam + 1e-6) * grosor * 1.6 / tam * a.w; gl_Position = a;
        }`,
      fragmentShader: 'uniform vec3 color; void main(){ gl_FragColor = vec4(color, 1.0); }',
    }));
  }
  return { trazos, silueta, ajustar(w, h, dpr) { tam.value.set(w * dpr, h * dpr); grosor.value = 1.15 * dpr; } };
}
