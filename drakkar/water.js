// Drakkar no Fiorde: a água. Um plano com ondas que correm, reflexo do céu frio, brilho do sol e espuma à volta do que está fixo.
import * as THREE from '../shared/vendor/three.min.js?v=4';

/** Ondulação que se repete sem costura: soma de ondas com um número inteiro de voltas. Guarda a inclinação (rg) e a altura (b). */
function ripples() {
  const N = 256, T = Math.PI * 2, h = new Float32Array(N * N), at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)]; let q = 11; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 22; k++) {
    const f = 2 + k * 0.42, a = rnd() * T, u = Math.round(Math.cos(a) * f), v = Math.round(Math.sin(a) * f), w = rnd() * T, power = 1.6 / Math.pow(1 + Math.hypot(u, v), 1.35);
    if (!u && !v) continue;
    // Cristas mais finas do que as cavas, como na água a sério.
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = Math.sin(((x * u + y * v) / N) * T + w); h[y * N + x] += power * (Math.exp(c - 1) * 1.6 - 0.75); }
  }
  const data = new Uint8Array(N * N * 4), byte = (v) => Math.max(0, Math.min(255, v * 127 + 128));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) data.set([byte((at(x - 1, y) - at(x + 1, y)) * 5), byte((at(x, y - 1) - at(x, y + 1)) * 5), byte(at(x, y) * 0.5), 255], (y * N + x) * 4);
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/**
 * Cria a água de um tabuleiro. @param {THREE.Object3D} board Mesa.
 * @returns {{pour:Function,flow:Function}} `pour(n, solids)` refaz para um nível; `flow(ms, boat)` avança as ondas
 */
export function createWater(board) {
  const uniforms = { waves: { value: ripples() }, shore: { value: null }, t: { value: 0 }, n: { value: 5 }, boat: { value: new THREE.Vector3() } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vC; uniform float n; void main(){ vC=(vec2(uv.x,1.-uv.y))*n; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
      varying vec2 vC; uniform sampler2D waves, shore; uniform float t, n; uniform vec3 boat;
      void main(){
        vec3 a=texture2D(waves,vC*.17+t*vec2(.011,.017)).rgb-.5, b=texture2D(waves,vC*.31+vec2(.37,.11)-t*vec2(.019,.008)).rgb-.5, c=texture2D(waves,vC*.6+t*vec2(-.021,.03)).rgb-.5;
        float h=a.b*1.1+b.b*.8+c.b*.4;
        vec3 N=normalize(vec3((a.rg*1.2+b.rg+c.rg*.55)*.62,1.));
        // O tabuleiro vê-se sempre do mesmo lado: chega uma direção fixa para a vista e outra para o sol.
        vec3 V=normalize(vec3(0.,.54,.84)), L=normalize(vec3(-.45,-.5,.74));
        float fres=.04+.96*pow(1.-max(dot(N,V),0.),3.5);
        vec3 col=mix(vec3(.006,.045,.085),vec3(.02,.19,.26),smoothstep(-.55,.6,h));
        vec3 R=reflect(-V,N); col=mix(col,mix(vec3(.09,.2,.3),vec3(.5,.68,.8),smoothstep(-.9,.1,R.y)),clamp(fres*1.25,0.,.75));
        float s=max(dot(reflect(-L,N),V),0.); col+=vec3(1.,.88,.7)*(pow(s,60.)*.11+pow(s,10.)*.05);
        // Casas: um xadrez leve e uma linha fina, porque é preciso contá-las para planear a jogada.
        vec2 g=floor(vC), e=abs(fract(vC)-.5); col*=mix(.86,1.1,mod(g.x+g.y,2.)); col+=vec3(.05,.09,.11)*smoothstep(.482,.497,max(e.x,e.y));
        // Espuma: ondas que se afastam das rochas e da margem, partidas pela ondulação.
        float d=texture2D(shore,vec2(vC.x,n-vC.y)/n).r, near=smoothstep(.12,.75,d);
        float lap=smoothstep(.55,.95,sin(d*17.+t*1.5+h*3.5)*.5+.5)*near*(.45+h*.7), q=d+h*.34, rim=smoothstep(.36,.5,q)*(1.-smoothstep(.5,.66,q)); // anel: por baixo da rocha a água volta a escurecer
        // E junto ao casco.
        float hull=length((vC-boat.xy)*vec2(1.,1.)); float wash=(smoothstep(.62,.4,hull+h*.12)*.5+smoothstep(.8,1.,sin(hull*15.-t*3.4)*.5+.5)*smoothstep(1.15,.45,hull)*.28)*boat.z;
        float foam=clamp(lap*.65+rim*.5+wash+smoothstep(.72,1.05,h)*.12,0.,1.); col=mix(col,vec3(.72,.85,.9),foam);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  let mesh = null;
  return {
    pour(n, solids) {
      if (mesh) { board.remove(mesh); mesh.geometry.dispose(); uniforms.shore.value.dispose(); }
      // Mapa de proximidade: 1 encostado a uma rocha, 0 em mar aberto.
      const m = 256, z = m / n, c = document.createElement('canvas'); c.width = c.height = m; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, m, m); x.globalCompositeOperation = 'lighten';
      for (const s of solids) { const u = ((s % n) + 0.5) * z, v = (Math.floor(s / n) + 0.56) * z, g = x.createRadialGradient(u, v, z * 0.2, u, v, z * 0.95); g.addColorStop(0, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(u - z, v - z, z * 2, z * 2); }
      const b = z * 0.42; for (const [x0, y0, x1, y1] of [[0, 0, 0, b], [0, m, 0, m - b], [0, 0, b, 0], [m, 0, m - b, 0]]) { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, '#b0b0b0'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, m, m); }
      uniforms.shore.value = new THREE.CanvasTexture(c); uniforms.n.value = n;
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(n + 0.06, n + 0.06).rotateX(-Math.PI / 2), material); board.add(mesh);
    },
    /** @param {number} ms Relógio. @param {number} x @param {number} z Barco, na mesa. @param {number} size 0 a 1: presença do barco. */
    flow(ms, x, z, size) { const n = uniforms.n.value; uniforms.t.value = (ms / 1000) % 10000; uniforms.boat.value.set(x + n / 2, z + n / 2, size); },
  };
}
