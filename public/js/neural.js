// SABLE's AI Core: a glass sphere holding slow folding sheets of light with a fine mesh woven through them, inside a
// thin instrument ring. What moves has a meaning, set by core.state:
//   light travelling along the sheets   SABLE is working (the busier the state, the faster it runs)
//   sheets swelling                     real sound: your voice while listening, SABLE's while speaking
//   golden light, held still            waiting for your approval
//   grey and slack                      offline
// The sheets are ordinary meshes shaped in the vertex shader, so there is no per-frame work on the processor.
export const NEURAL = {
  //            light      sheets     flow  rate  swell edge  mesh
  idle:        ["#eaf7ff", "#4c9dff", 1, 0.10, 0.92, 0.85, 0.55],
  listening:   ["#e4fbff", "#27b9f5", -1, 0.34, 1.08, 1.05, 0.75],
  thinking:    ["#f0efff", "#6f8bff", 1, 0.46, 1.04, 1.0, 1.0],
  speaking:    ["#ffffff", "#41acff", 1, 0.32, 1.02, 1.15, 0.8],
  researching: ["#e6fffb", "#2fb6d6", -1, 0.52, 1.1, 1.0, 0.95],
  executing:   ["#f3f7ff", "#3f86ff", 1, 0.66, 1.06, 1.1, 0.9],
  approval:    ["#ffd98e", "#5a9df0", 0, 0.0, 0.95, 1.0, 0.7],
  completed:   ["#f0fff9", "#43c9a2", 1, 0.8, 1.1, 1.25, 0.9],
  alarm:       ["#ffffff", "#5fb8ff", 1, 0.9, 1.15, 1.35, 1.0],
  error:       ["#ffe4e0", "#cf7a74", 0, 0.05, 0.8, 0.75, 0.4],
  offline:     ["#d3dbe4", "#7d8da1", 0, 0.0, 0.6, 0.4, 0.2],
};
const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export function buildNeural(THREE, { tier = "high", density = 1, keep }) {
  const group = new THREE.Group(), R = 1.86, r = rnd(20);
  const U = { uTime: { value: 0 }, uLevel: { value: 0 }, uKey: { value: new THREE.Color(NEURAL.idle[0]).convertLinearToSRGB() }, uFil: { value: new THREE.Color(NEURAL.idle[1]).convertLinearToSRGB() }, uFlow: { value: 0 }, uHold: { value: 0 }, uReach: { value: 0.92 }, uEdge: { value: 0.85 }, uWeb: { value: 0.55 }, uTurn: { value: 0 } };
  const screen = (c, hex) => c.set(hex).convertLinearToSRGB();   // these shaders write display colours directly
  // Colours are premultiplied: light can be added (alpha 0) or can cover what is behind it (alpha 1) in the same draw.
  const mat = (o) => keep(new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, ...o }));
  const flat = "varying vec2 vUv; void main(){ vUv = uv*2.0-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }";
  const put = (m, order) => { m.renderOrder = order; m.frustumCulled = false; group.add(m); return m; };

  // Light spilling into the air around the sphere, and the instrument ring.
  put(new THREE.Mesh(keep(new THREE.PlaneGeometry(6, 6)), mat({ vertexShader: flat, fragmentShader: `uniform vec3 uKey, uFil; uniform float uEdge, uLevel, uTurn, uFlow, uWeb; varying vec2 vUv;
    float seg(float a, float c, float w){ float d = abs(mod(a - c + 3.14159, 6.28318) - 3.14159); return smoothstep(w, w - 0.03, d); }
    void main(){ vec2 p = vUv*3.0; float d = length(p), a = atan(p.y, p.x), px = fwidth(d);
      float halo = exp(-pow(max(d - ${R.toFixed(2)}, 0.0)*2.7, 1.1))*smoothstep(2.38, 1.9, d);
      vec3 c = mix(uFil, uKey, 0.35)*halo*(0.34 + uLevel*0.5)*uEdge; float al = halo*0.10;
      float line = smoothstep(px*1.3, 0.0, abs(d - 2.24) - 0.002), thick = smoothstep(px*1.3, 0.0, abs(d - 2.24) - 0.011);
      float arcs = max(max(seg(a, 0.10 + uTurn, 0.24), seg(a, 3.05 + uTurn*0.7, 0.20)), seg(a, 2.05 - uTurn*0.5, 0.22)*0.9);
      float dots = 0.0; for(int i = 0; i < 9; i++){ float q = float(i)*0.698 + 0.35 - uTurn*0.35; dots += smoothstep(0.030, 0.008, length(p - 2.36*vec2(cos(q), sin(q))))*(0.45 + 0.55*fract(float(i)*0.618)); }
      float ink = line*0.42 + thick*arcs*0.95 + dots*0.85; c += mix(uKey, vec3(1.0), 0.5)*ink*(0.55 + 0.45*uEdge); al += ink*0.6;
      gl_FragColor = vec4(c, clamp(al, 0.0, 1.0)); }` })), 0);

  // The glass itself: clear in the middle so the sheets read, deepening and then catching the light at the rim.
  put(new THREE.Mesh(keep(new THREE.PlaneGeometry(R * 2.1, R * 2.1)), mat({ vertexShader: flat, fragmentShader: `uniform vec3 uKey, uFil; uniform float uEdge, uTime, uLevel; varying vec2 vUv;
    void main(){ vec2 p = vUv*1.05; float d = length(p), px = fwidth(d); float in_ = smoothstep(1.0, 1.0 - px*1.5, d); float z = sqrt(max(0.0, 1.0 - d*d)), f = 1.0 - z;
      vec3 deep = uFil*vec3(0.17, 0.29, 0.52); vec3 c = mix(deep, uFil*0.75, pow(f, 1.8)); float al = 0.56 + 0.16*f;
      float glow = exp(-dot(p - vec2(0.05, -0.02), p - vec2(0.05, -0.02))*3.2); c += mix(uFil, uKey, 0.45)*glow*(0.20 + uLevel*0.55);
      float top = pow(max(0.0, dot(normalize(vec3(p, z)), normalize(vec3(-0.35, 0.8, 0.45)))), 14.0); c += vec3(0.16)*top;
      float rim = pow(f, 5.0), lit = 0.55 + 0.45*sin(atan(p.y, p.x)*2.0 + 0.9 + uTime*0.12); vec3 e = mix(uFil, uKey, 0.6)*rim*(0.55 + 0.65*lit)*uEdge + uKey*smoothstep(px*3.0, 0.0, abs(d - (1.0 - px*2.0)))*(0.35 + 0.5*lit)*uEdge;
      gl_FragColor = vec4((c*al + e)*in_, al*in_); }` })), 1);

  // The sheets. Each runs from one side of the sphere to the other, twisting and curling as it goes.
  const SHAPE = `uniform float uTime, uLevel, uReach; attribute float aId;
    vec3 sheet(float u, float v){ float x = u*2.0 - 1.0, env = sqrt(max(0.0, 1.0 - x*x)), k = aId*2.13, T = uTime;
      float sw = uReach*(1.0 + uLevel*0.55*sin(x*5.0 + T*2.6 + k));
      float tw = 1.25*sin(x*1.7 + T*0.21 + k) + 0.30*sin(x*3.4 - T*0.33 + k*2.0) + (aId - 1.0)*0.45;
      vec2 c = vec2(0.52*sin(x*2.0 + T*0.24 + k*1.05), 0.36*cos(x*1.75 - T*0.19 + k))*sw;
      float w = (0.60 + 0.16*sin(x*2.3 + T*0.17 + k*3.0))*mix(1.0, sw, 0.5); vec2 d = vec2(cos(tw), sin(tw)), n = vec2(-d.y, d.x);
      vec2 q = c + d*v*w + n*(v*v - 0.33)*(0.30 + 0.14*sin(T*0.23 + k + x*2.0)) + n*0.035*sin(v*7.0 + x*9.0 + T*0.8 + k)*sw;
      float l = length(q); q *= 1.0/pow(1.0 + pow(l/0.97, 8.0), 0.125);
      vec3 p = vec3(x, q*env); float ta = 0.30 + (aId - 1.0)*0.16 + 0.06*sin(T*0.11 + k), ca = cos(ta), sa = sin(ta); p.xy = mat2(ca, sa, -sa, ca)*p.xy; return p*${(R * 0.985).toFixed(3)}; }`;
  const N = Math.round((tier === "low" ? 2 : 3)), SU = tier === "high" ? 150 : tier === "medium" ? 110 : 80, SV = tier === "high" ? 44 : 30;
  for (let s = 0; s < N; s++) {
    const uv = [], id = [], idx = []; for (let i = 0; i <= SU; i++) for (let j = 0; j <= SV; j++) { uv.push(0.004 + 0.992 * i / SU, j / SV); id.push(s); if (i < SU && j < SV) { const a = i * (SV + 1) + j, b = a + SV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(uv.length / 2 * 3), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("aId", new THREE.Float32BufferAttribute(id, 1)); g.setIndex(idx);
    put(new THREE.Mesh(g, mat({ extensions: { derivatives: true },
      vertexShader: `${SHAPE} varying vec2 vQ; varying vec3 vN, vP; varying float vI;
        void main(){ float u = uv.x, v = uv.y*2.0 - 1.0, e = 0.012; vec3 p = sheet(u, v), a = sheet(min(u + e, 0.998), v) - sheet(max(u - e, 0.002), v), b = sheet(u, v + e*2.0) - sheet(u, v - e*2.0);
          vN = normalMatrix*normalize(cross(a, b) + 1e-6); vec4 mv = modelViewMatrix*vec4(p, 1.0); vP = mv.xyz; vQ = vec2(u, v); vI = aId; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 uKey, uFil; uniform float uFlow, uHold, uEdge, uWeb, uLevel, uTime; varying vec2 vQ; varying vec3 vN, vP; varying float vI;
        void main(){ vec3 n = normalize(vN), v = normalize(-vP); float f = 1.0 - abs(dot(n, v)); float ends = smoothstep(0.0, 0.07, vQ.x)*smoothstep(1.0, 0.93, vQ.x), edge = abs(vQ.y);
          float fold = pow(f, 2.4), crest = pow(f, 9.0), hem = smoothstep(0.90, 1.0, edge);
          float run = fract(vQ.x*0.9 + vI*0.37 - uFlow); float pulse = (exp(-pow((run - 0.5)/0.10, 2.0))*(1.0 - uHold) + uHold*0.45);
          vec2 cell = vec2(vQ.x*96.0, vQ.y*15.0), g = abs(fract(cell) - 0.5), fw = fwidth(cell); float fine = smoothstep(0.55, 0.15, max(fw.x, fw.y));
          float mesh = smoothstep(fw.y*1.1, 0.0, 0.5 - g.y)*0.34, dot_ = smoothstep(0.24, 0.06, length((fract(cell) - 0.5)*vec2(1.0, 1.0)))*0.75*fine;
          float depth = 0.72 + 0.28*clamp((vP.z + 7.4)/1.8, -1.0, 1.0);
          vec3 c = uFil*(0.22 + 0.62*fold) + mix(uFil, uKey, 0.8)*(crest*1.25 + 0.30*fold + hem*(0.34 + 0.5*f)) + uKey*(mesh + dot_)*uWeb*(0.35 + 0.65*pulse)*(0.4 + 0.6*f) + mix(uFil, uKey, 0.55)*pulse*(0.10 + 0.38*fold)*(0.7 + uWeb*0.5);
          c *= (0.62 + 0.42*uEdge + uLevel*0.55)*depth; float al = (0.10 + 0.34*fold + 0.25*crest)*ends;
          gl_FragColor = vec4(c*ends*(0.62 + 0.38*f), al); }` })), 2 + s);
  }

  // A little dust, so the glass has depth. It drifts; it never flickers.
  const D = Math.round((tier === "high" ? 190 : tier === "medium" ? 120 : 60) * Math.max(0.3, Math.min(1.4, density))), dp = [], ds = [];
  for (let i = 0; i < D; i++) { const th = r() * 6.2832, z = r() * 2 - 1, q = Math.sqrt(1 - z * z), d = R * (r() < 0.8 ? Math.cbrt(r()) * 0.95 : 1.02 + r() * 0.35); dp.push(Math.cos(th) * q * d, Math.sin(th) * q * d, z * d); ds.push(0.4 + r() * 1.1); }
  const dg = keep(new THREE.BufferGeometry()); dg.setAttribute("position", new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute("aSize", new THREE.Float32BufferAttribute(ds, 1));
  const DU = { ...U, uPixel: { value: 1 } };
  const dust = put(new THREE.Points(dg, mat({ uniforms: DU, vertexShader: "attribute float aSize; uniform float uPixel, uTime; void main(){ vec3 p = position + 0.05*vec3(sin(uTime*0.3 + position.y*5.0), cos(uTime*0.26 + position.x*4.0), 0.0); vec4 mv = modelViewMatrix*vec4(p, 1.0); gl_PointSize = aSize*uPixel*(19.0/-mv.z); gl_Position = projectionMatrix*mv; }",
    fragmentShader: "uniform vec3 uKey; uniform float uWeb, uEdge; void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(uKey*a*(0.25 + uWeb*0.5)*uEdge, a*0.15); }" })), 6);

  const cur = { flow: 0.1, reach: 0.92, edge: 0.85, web: 0.55, hold: 0, clock: 40 }, c1 = new THREE.Color(), c2 = new THREE.Color();
  return {
    group,
    setPixel(v) { DU.uPixel.value = v; },
    update(dt, t, level, state, boost = 1) {
      const S = NEURAL[state] || NEURAL.idle, k = 1 - Math.pow(0.012, dt);
      U.uKey.value.lerp(screen(c1, S[0]), k); U.uFil.value.lerp(screen(c2, S[1]), k);
      cur.flow += (S[2] * S[3] - cur.flow) * k; cur.reach += (S[4] - cur.reach) * k; cur.edge += (S[5] * boost - cur.edge) * k; cur.web += (S[6] - cur.web) * k; cur.hold += ((S[2] === 0 ? 1 : 0) - cur.hold) * k;
      cur.clock += dt * (0.55 + S[3] * 1.5);                                       // the folding quickens with the work
      U.uTime.value = cur.clock; U.uLevel.value = level; U.uFlow.value += dt * cur.flow * (1 + level); U.uTurn.value += dt * (0.05 + Math.abs(cur.flow) * 0.55) * (cur.flow < 0 ? -1 : 1) * (1 - cur.hold);
      U.uHold.value = cur.hold * (state === "approval" ? 0.75 + 0.25 * Math.sin(t * 1.6) : 0.25);
      U.uReach.value = cur.reach + 0.035 * Math.sin(t * 0.9) + level * 0.12; U.uEdge.value = cur.edge; U.uWeb.value = cur.web;
      group.scale.setScalar(1 + 0.008 * Math.sin(t * 0.9) + level * 0.025); dust.rotation.y += dt * 0.03;
    },
  };
}
