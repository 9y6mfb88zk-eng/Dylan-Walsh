// SABLE's intelligence core: a dark sphere lit along one edge, inside a web of fine connections, with long filaments
// that carry pulses of light. What moves has a meaning, set by core.state:
//   pulses outward   SABLE is working or speaking       pulses inward   it is listening or gathering information
//   pulses held      waiting for your approval (amber)   short, unlit    offline
// Filaments are ribbons built in the vertex shader, so their width and glow don't depend on the graphics driver.
export const NEURAL = {
  //            key light   filaments  flow  rate  reach edge  web
  idle:        ["#8cc4ff", "#3f7fe0", 1, 0.10, 1.0, 0.75, 0.55],
  listening:   ["#b8ecff", "#38bdf8", -1, 0.34, 1.0, 1.05, 0.7],
  thinking:    ["#cfe2ff", "#5b8df5", 1, 0.42, 1.02, 0.95, 1.0],
  speaking:    ["#dcf3ff", "#4aa8ff", 1, 0.30, 1.0, 1.2, 0.8],
  researching: ["#b9f1f0", "#2fa7c9", -1, 0.50, 1.12, 0.95, 0.9],
  executing:   ["#e6eeff", "#6a9bff", 1, 0.62, 1.05, 1.05, 0.85],
  approval:    ["#ffd08a", "#c98a2e", 0, 0.0, 0.96, 0.9, 0.5],
  completed:   ["#e8fff6", "#58c9a4", 1, 0.9, 1.1, 1.35, 0.9],
  alarm:       ["#ffffff", "#7cc4ff", 1, 0.9, 1.1, 1.5, 1.0],
  error:       ["#e7a196", "#8f5148", 0, 0.04, 0.8, 0.6, 0.35],
  offline:     ["#566272", "#2e3743", 0, 0.0, 0.55, 0.28, 0.18],
};

const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export function buildNeural(THREE, { tier = "high", density = 1, keep }) {
  const group = new THREE.Group(), R = 0.92, r = rnd(20);
  const U = { uTime: { value: 0 }, uLevel: { value: 0 }, uKey: { value: new THREE.Color(NEURAL.idle[0]).convertLinearToSRGB() }, uFil: { value: new THREE.Color(NEURAL.idle[1]).convertLinearToSRGB() }, uFlow: { value: 0 }, uHold: { value: 0 }, uReach: { value: 1 }, uEdge: { value: 0.75 }, uWeb: { value: 0.55 }, uAngle: { value: 0 }, uPx: { value: 1 } };
  // Light is added with zero alpha, so the canvas stays transparent and the page shows through it.
  const add = { uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true };
  const screen = (c, hex) => c.set(hex).convertLinearToSRGB();   // these shaders write display colours directly

  // The sphere: nearly black, with a soft blue body and one bright limb that wanders slowly and swells with real sound.
  const orbMat = keep(new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: true,
    vertexShader: "varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vP = mv.xyz; gl_Position = projectionMatrix*mv; }",
    fragmentShader: `uniform vec3 uKey, uFil; uniform float uEdge, uAngle, uLevel; varying vec3 vN; varying vec3 vP;
      void main(){ vec3 n = normalize(vN), v = normalize(-vP); float f = 1.0 - max(dot(n,v),0.0);
        vec2 L = vec2(cos(uAngle), sin(uAngle)); float side = dot(n.xy, L);
        // A crescent: the band where the surface turns towards the light, narrower than a plain rim so the sphere stays dark.
        // It follows a meridian, so it curves with the sphere and tapers towards both poles.
        float m = atan(side, max(n.z, 0.0)), c = 0.80 + 0.16*sin(uAngle*1.7); float pole = abs(dot(n.xy, vec2(-L.y, L.x)));
        float taper = 1.0 - smoothstep(0.55, 1.0, pole)*0.75; float band = exp(-pow((m - c)/((0.10 + uLevel*0.06)*taper), 2.0)) * (1.0 - smoothstep(0.86, 1.0, pole));
        float halo = exp(-pow((m - c)/0.42, 2.0)) * (1.0 - 0.6*pole);
        vec3 body = vec3(0.012,0.018,0.032) + uFil*(0.03 + 0.10*pow(f, 2.2) + 0.12*max(side,0.0));
        vec3 col = body + uFil*halo*0.42*uEdge + mix(uKey, vec3(1.0), 0.55)*band*(1.05 + uLevel*1.3)*uEdge + uKey*pow(f, 5.0)*0.35*uEdge;
        gl_FragColor = vec4(col, 0.96); }` }));
  const orb = new THREE.Mesh(keep(new THREE.SphereGeometry(R, 72, 48)), orbMat); orb.renderOrder = 2; group.add(orb);
  // Soft light spilling off the lit edge, behind the sphere.
  const haloMat = keep(new THREE.ShaderMaterial({ ...add,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv*2.0-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: `uniform vec3 uFil; uniform float uEdge, uAngle, uLevel; varying vec2 vUv; void main(){ float d = length(vUv); vec2 L = vec2(cos(uAngle), sin(uAngle));
      float g = exp(-pow(max(d-0.36,0.0)*4.2, 1.35)); float s = 0.35 + 0.65*max(dot(normalize(vUv+1e-4), L), 0.0); gl_FragColor = vec4(uFil*g*s*(0.40+uLevel*0.45)*uEdge*smoothstep(1.0,0.6,d), 0.0); }` }));
  const halo = new THREE.Mesh(keep(new THREE.PlaneGeometry(R * 5.2, R * 5.2)), haloMat); halo.position.z = -0.6; group.add(halo);

  // Filaments: 40–74 curves leaving the surface in loose bundles, as nerve fibres do, rather than evenly like a star.
  const F = Math.round((tier === "high" ? 74 : tier === "medium" ? 56 : 38) * Math.max(0.5, Math.min(1.3, density))), SEG = tier === "low" ? 22 : 34;
  const pos = [], tan = [], side = [], u = [], seed = [], idx = [];
  const bundles = Array.from({ length: 11 }, () => { const th = r() * Math.PI * 2, z = (r() - 0.5) * 1.1, k = Math.sqrt(1 - z * z); return new THREE.Vector3(Math.cos(th) * k, Math.sin(th) * k, z); });
  const lean0 = bundles.map(() => (r() - 0.5) * 1.7);   // each bundle curves its own way
  for (let i = 0; i < F; i++) {
    const dir = bundles[i % bundles.length].clone().add(new THREE.Vector3((r() - 0.5) * 0.55, (r() - 0.5) * 0.55, (r() - 0.5) * 0.6)).normalize();
    const len = 0.7 + r() ** 1.5 * 2.0, lean = lean0[i % bundles.length], bend = new THREE.Vector3(-dir.y, dir.x, 0).multiplyScalar(lean).add(new THREE.Vector3(r() - 0.5, r() - 0.5, (r() - 0.5) * 0.6).multiplyScalar(0.7));
    const p0 = dir.clone().multiplyScalar(R * 0.97), p1 = dir.clone().multiplyScalar(R + len * 0.35).addScaledVector(bend, 0.18), p2 = dir.clone().multiplyScalar(R + len * 0.7).addScaledVector(bend, 0.75), p3 = dir.clone().multiplyScalar(R + len).addScaledVector(bend, 1.15);
    const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3), sd = r(), base = pos.length / 3;
    for (let k = 0; k <= SEG; k++) { const a = k / SEG, p = curve.getPoint(a), t = curve.getTangent(a); for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); tan.push(t.x, t.y, t.z); side.push(s); u.push(a); seed.push(sd); } if (k < SEG) { const b = base + k * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
  }
  const fg = keep(new THREE.BufferGeometry());
  for (const [n, a, s] of [["position", pos, 3], ["aTan", tan, 3], ["aSide", side, 1], ["aU", u, 1], ["aSeed", seed, 1]]) fg.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  fg.setIndex(idx);
  const filMat = keep(new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aTan; attribute float aSide, aU, aSeed; uniform float uTime, uReach, uLevel, uPx; varying float vU, vS, vSeed;
      void main(){ vec3 p = position; float w = aU*aU; float a = aSeed*40.0;
        p += w*0.13*vec3(sin(uTime*0.55 + a + aU*2.2), cos(uTime*0.47 + a*1.3 + aU*1.8), sin(uTime*0.38 + a*0.7))*(1.0 + uLevel*1.6);
        p = normalize(p)*(${R.toFixed(2)} + (length(p) - ${R.toFixed(2)})*uReach);
        vec4 mv = modelViewMatrix*vec4(p,1.0); vec3 t = normalize((modelViewMatrix*vec4(aTan,0.0)).xyz); vec2 n = normalize(vec2(-t.y, t.x) + 1e-5);
        mv.xy += n*aSide*(0.017 + 0.012*fract(aSeed*7.0))*(1.0 - aU*0.45)*uPx; vU = aU; vS = aSide; vSeed = aSeed; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uKey, uFil; uniform float uFlow, uHold, uLevel, uWeb; varying float vU, vS, vSeed;
      float pulse(float at){ float d = abs(vU - at); return exp(-pow(d/0.022, 2.0)) + 0.35*exp(-pow(d/0.085, 2.0)); }
      void main(){ float core = exp(-vS*vS*9.0), soft = exp(-vS*vS*2.6)*0.28; float fade = smoothstep(1.0, 0.45, vU)*smoothstep(0.0, 0.05, vU);
        float a1 = fract(uFlow*(0.7 + vSeed*0.6) + vSeed*13.7), a2 = fract(uFlow*(0.5 + vSeed*0.5) + vSeed*5.1 + 0.5);
        float p = (pulse(a1) + 0.7*step(0.45, vSeed)*pulse(a2))*(1.0 - uHold) + uHold*0.55*pulse(0.30 + 0.38*vSeed);
        vec3 c = uFil*(core*(0.34 + 0.24*uWeb) + soft*0.5)*fade + mix(uKey, vec3(1.0), 0.4)*p*(core + soft)*fade*(0.95 + uLevel*0.8);
        gl_FragColor = vec4(c, 0.0); }` }));
  const fil = new THREE.Mesh(fg, filMat); fil.frustumCulled = false; group.add(fil);

  // The web: short branching connections close to the surface, denser in a few regions.
  const W = Math.round((tier === "high" ? 900 : tier === "medium" ? 560 : 300) * density), nodes = [], wp = [], ws = [], np = [], nsz = [];
  for (let i = 0; i < W; i++) { const b = bundles[Math.floor(r() ** 1.5 * bundles.length)], d = b.clone().add(new THREE.Vector3((r() - 0.5) * 1.5, (r() - 0.5) * 1.5, (r() - 0.5) * 1.3)).normalize(); nodes.push(d.multiplyScalar(R * (1.04 + r() ** 2.2 * 0.95))); }
  for (let i = 0; i < W; i++) {
    const near = []; for (let k = 0; k < 26; k++) { const j = Math.floor(r() * W); if (j !== i) near.push([nodes[i].distanceToSquared(nodes[j]), j]); }
    near.sort((a, b) => a[0] - b[0]);
    for (const [d, j] of near.slice(0, 2)) if (d < 0.2) { wp.push(nodes[i].x, nodes[i].y, nodes[i].z, nodes[j].x, nodes[j].y, nodes[j].z); const s = r(); ws.push(s, s); }
    if (i % 2 === 0) { np.push(nodes[i].x, nodes[i].y, nodes[i].z); nsz.push(0.5 + r() * 1.3); }
  }
  const wg = keep(new THREE.BufferGeometry()); wg.setAttribute("position", new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute("aSeed", new THREE.Float32BufferAttribute(ws, 1));
  const webMat = keep(new THREE.ShaderMaterial({ ...add,
    vertexShader: "attribute float aSeed; uniform float uTime, uReach; varying float vA; void main(){ vA = 0.45 + 0.55*pow(0.5+0.5*sin(uTime*1.1 + aSeed*60.0), 3.0); vec3 p = position*mix(0.93, 1.0, clamp(uReach,0.0,1.0)); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0); }",
    fragmentShader: "uniform vec3 uFil; uniform float uWeb; varying float vA; void main(){ gl_FragColor = vec4(uFil*vA*uWeb*0.42, 0.0); }" }));
  const web = new THREE.LineSegments(wg, webMat); group.add(web);
  const ng = keep(new THREE.BufferGeometry()); ng.setAttribute("position", new THREE.Float32BufferAttribute(np, 3)); ng.setAttribute("aSize", new THREE.Float32BufferAttribute(nsz, 1));
  const nodeUni = { ...U, uPixel: { value: 1 } };
  const nodeMat = keep(new THREE.ShaderMaterial({ ...add, uniforms: nodeUni,
    vertexShader: "attribute float aSize; uniform float uPixel; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = aSize*uPixel*(16.0/-mv.z); gl_Position = projectionMatrix*mv; }",
    fragmentShader: "uniform vec3 uKey; uniform float uWeb; void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord-0.5)); gl_FragColor = vec4(uKey*a*uWeb*0.7, 0.0); }" }));
  const pts = new THREE.Points(ng, nodeMat); group.add(pts);

  const cur = { flow: 0.1, reach: 1, edge: 0.75, web: 0.55, hold: 0 }, c1 = new THREE.Color(), c2 = new THREE.Color();
  return {
    group,
    setPixel(v) { nodeUni.uPixel.value = v; U.uPx.value = Math.max(0.8, Math.min(2.2, 0.9 / Math.max(0.4, v))); },
    update(dt, t, level, state, boost = 1) {
      const S = NEURAL[state] || NEURAL.idle, k = 1 - Math.pow(0.004, dt);
      U.uKey.value.lerp(screen(c1, S[0]), k); U.uFil.value.lerp(screen(c2, S[1]), k);
      cur.flow += (S[2] * S[3] - cur.flow) * k; cur.reach += (S[4] - cur.reach) * k; cur.edge += (S[5] * boost - cur.edge) * k; cur.web += (S[6] - cur.web) * k; cur.hold += ((S[2] === 0 ? 1 : 0) - cur.hold) * k;
      U.uTime.value = t; U.uLevel.value = level; U.uFlow.value += dt * cur.flow * (1 + level); U.uHold.value = cur.hold * (state === "approval" ? 0.75 + 0.25 * Math.sin(t * 1.6) : 0.25);
      U.uReach.value = cur.reach + level * 0.08; U.uEdge.value = cur.edge; U.uWeb.value = cur.web;
      U.uAngle.value = 2.75 + 0.5 * Math.sin(t * 0.21) + 0.22 * Math.sin(t * 0.53) + level * 0.5 * Math.sin(t * 2.3);
      group.rotation.z = 0.05 * Math.sin(t * 0.13); fil.rotation.y = web.rotation.y = pts.rotation.y = 0.28 * Math.sin(t * 0.09); fil.rotation.x = web.rotation.x = pts.rotation.x = 0.12 * Math.sin(t * 0.07);
    },
  };
}
