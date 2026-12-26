import * as THREE from 'three';

const MAX = 700;
/** Dust, smoke, spray and chips: one draw call, every puff is an instance. */
export class Particles {
  constructor(scene, theme) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); // xyz, size
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); // rgb, alpha
    this.kind = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage); // turn, hardness
    g.setAttribute('at', this.at);
    g.setAttribute('col', this.col);
    g.setAttribute('kind', this.kind);
    const lit = theme.night ? 0.2 : theme.sunI > 2.5 ? 1 : 0.8;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { lit: { value: lit } }]),
      vertexShader: `attribute vec4 at, col; attribute vec2 kind; varying vec2 vUv; varying vec4 vCol; varying float vHard;
      #include <fog_pars_vertex>
      void main(){ vUv = position.xy; vCol = col; vHard = kind.y; float c = cos(kind.x), s = sin(kind.x);
        vec4 mvPosition = viewMatrix * vec4(at.xyz, 1.); mvPosition.xy += mat2(c, s, -s, c) * position.xy * at.w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vCol; varying float vHard; uniform float lit;
      #include <fog_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.98,78.23))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){ float r = length(vUv); float puff = smoothstep(1., .15, r + n(vUv * 2.3 + vCol.a * 3.) * .45 - .1);
        float a = mix(puff, step(max(abs(vUv.x), abs(vUv.y) * 1.3), .7), vHard) * vCol.a; if (a < .004) discard;
        gl_FragColor = vec4(vCol.rgb * lit * (.86 + .22 * vUv.y), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
    this.list = [];
    this.c = new THREE.Color();
  }

  /** o: { x,y,z, vx,vy,vz, size, grow, life, color, alpha, drag, fall, hard } */
  add(o) {
    if (this.list.length >= MAX) this.list.shift();
    this.c.set(o.color || '#cbb893');
    this.list.push({ vx: 0, vy: 0, vz: 0, size: 0.4, grow: 1, life: 1, alpha: 0.4, drag: 1.5, fall: 0, hard: 0, turn: Math.random() * 6.28, spin: (Math.random() - 0.5) * (o.hard ? 9 : 0.8), t: 0, ...o, r: this.c.r, g: this.c.g, b: this.c.b });
  }

  puff(p, n, spread, o) {
    for (let i = 0; i < n; i++) {
      const r = () => (Math.random() - 0.5) * 2;
      this.add({ ...o, x: p.x + r() * spread, y: p.y + r() * spread * 0.4, z: p.z + r() * spread, vx: (o.vx || 0) + r() * (o.burst ?? 1), vy: (o.vy || 0) + Math.random() * (o.lift ?? 0.8), vz: (o.vz || 0) + r() * (o.burst ?? 1), size: (o.size ?? 0.4) * (0.6 + Math.random() * 0.8), life: (o.life ?? 1) * (0.7 + Math.random() * 0.6) });
    }
  }

  update(dt) {
    const L = this.list;
    let k = 0;
    for (let i = 0; i < L.length; i++) {
      const q = L[i];
      q.t += dt;
      if (q.t >= q.life) continue;
      const d = Math.exp(-q.drag * dt);
      q.vx *= d; q.vz *= d; q.vy = q.vy * d - q.fall * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.size += q.grow * dt; q.turn += q.spin * dt;
      L[k++] = q;
    }
    L.length = k;
    const at = this.at.array, col = this.col.array, kind = this.kind.array;
    for (let i = 0; i < k; i++) {
      const q = L[i], f = q.t / q.life, a = q.hard ? Math.min(1, (1 - f) * 4) : Math.min(1, f * 7) * (1 - f) ** 1.3;
      at[i * 4] = q.x; at[i * 4 + 1] = q.y; at[i * 4 + 2] = q.z; at[i * 4 + 3] = q.size;
      col[i * 4] = q.r; col[i * 4 + 1] = q.g; col[i * 4 + 2] = q.b; col[i * 4 + 3] = q.alpha * a;
      kind[i * 2] = q.turn; kind[i * 2 + 1] = q.hard;
    }
    for (const b of [this.at, this.col, this.kind]) { b.clearUpdateRanges(); b.addUpdateRange(0, k * b.itemSize); b.needsUpdate = true; }
    this.mesh.geometry.instanceCount = k;
  }
}

/** Falling rain or snow that follows the camera. */
export class Weather {
  constructor(scene, { rain = 0, snow = 0 }) {
    const snowy = snow > 0, n = Math.round(snowy ? 900 * snow : 2600 * rain);
    if (!n) return;
    const pos = new Float32Array(n * 6), end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = Math.random(), y = Math.random(), z = Math.random();
      pos.set([x, y, z, x, y, z], i * 6);
      end[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('end', new THREE.BufferAttribute(end, 1));
    this.u = { t: { value: 0 }, c: { value: new THREE.Vector3() }, col: { value: new THREE.Color(snowy ? '#ffffff' : '#c9d6dc') }, len: { value: snowy ? 0.03 : 0.75 }, speed: { value: snowy ? 1.6 : 21 }, box: { value: new THREE.Vector3(34, 22, 34) }, al: { value: snowy ? 0.85 : 0.3 } };
    this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `attribute float end; uniform float t, len, speed; uniform vec3 c, box; varying float a;
        void main(){ vec3 p = position * box; p.y -= t * speed * (.8 + .4 * position.x); p.x += t * 1.6 ${snowy ? '+ sin(t * .9 + position.z * 40.) * .8' : ''};
          p = mod(p - c, box) - box * .5 + c; p.y += end * len; p.x -= end * len * .08; a = 1. - end * .7; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: 'uniform vec3 col; uniform float al; varying float a; void main(){ gl_FragColor = vec4(col, al * a); }',
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    scene.add(this.mesh);
  }
  update(t, cam) { if (this.mesh) { this.u.t.value = t; this.u.c.value.copy(cam); } }
}
