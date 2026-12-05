import * as THREE from 'three';

// Ocean: shader-driven Gerstner waves + interactive click ripples.
// MAX_RIPPLES splash events are kept alive in a uniform array.

const MAX_RIPPLES = 12;
const SIZE = 5000;
const SEGS = 300;

// Must stay in sync with the GLSL wave definition below (used for ship bobbing).
const WAVES = [
  // dirX, dirZ, steepness, wavelength, speed
  { dx: 1.0,  dz: 0.3,  steep: 0.16, len: 60.0,  speed: 7.0 },
  { dx: 0.7,  dz: -1.0, steep: 0.14, len: 34.0,  speed: 5.5 },
  { dx: -0.4, dz: 0.9,  steep: 0.10, len: 21.0,  speed: 4.2 },
];

// Global swell amount: eased between 1 (full swell) and ~0 (glassy calm).
let waveAmp = 1;
let ampTarget = 1;
let lastTime = 0;

// Approximate water height at a world position (JS mirror of the shader,
// ripples excluded — they are short-lived and localized).
export function oceanHeight(x, z, time) {
  let h = 0;
  for (const w of WAVES) {
    const inv = 1 / Math.hypot(w.dx, w.dz);
    const dx = w.dx * inv, dz = w.dz * inv;
    const k = (Math.PI * 2) / w.len;
    const c = Math.sqrt(9.8 / k);
    const f = k * (dx * x + dz * z) - c * (w.speed * 0.15 + 0.85) * time;
    h += (w.steep / k) * Math.sin(f);
  }
  return h * waveAmp;
}

export function createOcean(scene) {
  const rippleData = [];
  for (let i = 0; i < MAX_RIPPLES; i++) rippleData.push(new THREE.Vector4(0, 0, -1000, 0));

  const uniforms = {
    uTime:    { value: 0 },
    uSunDir:  { value: new THREE.Vector3(0, 1, 0) },
    uDayF:    { value: 1 },
    uDuskF:   { value: 0 },
    uDeep:    { value: new THREE.Color(0.02, 0.10, 0.18) },
    uShallow: { value: new THREE.Color(0.05, 0.35, 0.45) },
    uSkyCol:  { value: new THREE.Color(0.66, 0.82, 0.94) },
    uCamPos:  { value: new THREE.Vector3() },
    uRipples: { value: rippleData },
    uAmp:     { value: 1 },
  };

  const vert = /* glsl */`
    uniform float uTime;
    uniform float uAmp;
    uniform vec4 uRipples[${MAX_RIPPLES}];
    varying vec3 vWorld;
    varying vec3 vNormal;
    varying float vCrest;

    // Gerstner wave: returns displacement, accumulates tangent/binormal.
    vec3 gerstner(vec2 p, vec2 dir, float steep, float wl, float speed,
                  inout vec3 tangent, inout vec3 binormal) {
      float k = 6.2831853 / wl;
      float c = sqrt(9.8 / k);
      float f = k * dot(dir, p) - c * speed * uTime * 0.15 - c * uTime * 0.85;
      float a = (steep / k) * uAmp;
      float cf = cos(f), sf = sin(f);

      tangent += vec3(-dir.x * dir.x * steep * sf, dir.x * steep * cf, -dir.x * dir.y * steep * sf);
      binormal += vec3(-dir.x * dir.y * steep * sf, dir.y * steep * cf, -dir.y * dir.y * steep * sf);
      return vec3(dir.x * a * cf, a * sf, dir.y * a * cf);
    }

    // Expanding ripple from a click: ring-shaped, fades with time and distance.
    float ripple(vec2 p) {
      float h = 0.0;
      for (int i = 0; i < ${MAX_RIPPLES}; i++) {
        vec4 r = uRipples[i];
        float age = uTime - r.z;
        if (r.w <= 0.0 || age < 0.0 || age > 9.0) continue;
        float d = distance(p, r.xy);
        float radius = age * 14.0;
        float ring = smoothstep(radius + 4.0, radius, d) * smoothstep(radius - 14.0, radius - 4.0, d);
        float fade = exp(-age * 0.55) * exp(-d * 0.045);
        h += r.w * ring * fade * sin(d * 0.9 - age * 9.0);
      }
      return h;
    }

    float heightAt(vec2 p, out float rippleTerm) {
      vec3 tangent = vec3(1.0, 0.0, 0.0);
      vec3 binormal = vec3(0.0, 0.0, 1.0);
      vec3 disp = vec3(0.0);
      disp += gerstner(p, normalize(vec2( 1.0,  0.3)), 0.16, 60.0, 7.0, tangent, binormal);
      disp += gerstner(p, normalize(vec2( 0.7, -1.0)), 0.14, 34.0, 5.5, tangent, binormal);
      disp += gerstner(p, normalize(vec2(-0.4,  0.9)), 0.10, 21.0, 4.2, tangent, binormal);
      rippleTerm = ripple(p);
      return disp.y + rippleTerm;
    }

    void main() {
      vec3 pos = position;
      vec2 p = pos.xz;
      float rt;
      float h = heightAt(p, rt);
      pos.y += h;
      vCrest = clamp(h * 0.55 + rt * 1.5, 0.0, 1.0);

      // numeric normal from the height field
      float eps = 1.2;
      float hx, hz;
      float dummy;
      hz = heightAt(p + vec2(eps, 0.0), dummy);
      hx = heightAt(p + vec2(0.0, eps), dummy);
      float h0 = h;
      vNormal = normalize(vec3(h0 - hx, eps, h0 - hz));

      vec4 world = modelMatrix * vec4(pos, 1.0);
      vWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `;

  const frag = /* glsl */`
    uniform vec3 uSunDir;
    uniform float uDayF;
    uniform float uDuskF;
    uniform vec3 uDeep;
    uniform vec3 uShallow;
    uniform vec3 uSkyCol;
    uniform vec3 uCamPos;
    varying vec3 vWorld;
    varying vec3 vNormal;
    varying float vCrest;

    void main() {
      vec3 N = normalize(vNormal);
      vec3 V = normalize(uCamPos - vWorld);
      vec3 L = normalize(uSunDir);

      // base water color by depth-ish gradient + wave crests
      vec3 col = mix(uDeep, uShallow, clamp(vCrest * 0.8 + N.y * 0.25, 0.0, 1.0));
      col *= mix(0.25, 1.0, uDayF);

      // sun specular (long glitter path toward the sun)
      vec3 R = reflect(-L, N);
      float spec = pow(max(dot(R, V), 0.0), 180.0);
      float glitter = pow(max(dot(R, V), 0.0), 28.0) * 0.25;
      vec3 sunCol = mix(vec3(1.0, 0.5, 0.2), vec3(1.0, 0.96, 0.85), uDayF);
      col += sunCol * (spec * 2.4 + glitter) * smoothstep(-0.1, 0.15, L.y);

      // fresnel sky reflection
      float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      col = mix(col, uSkyCol, fres * 0.55);

      // foam on high crests and ripple rings
      float foam = smoothstep(0.75, 1.0, vCrest);
      col = mix(col, mix(vec3(0.75, 0.85, 0.9), vec3(0.2, 0.25, 0.35), 1.0 - uDayF), foam * 0.7);

      // distance haze toward horizon color
      float dist = length(uCamPos.xz - vWorld.xz);
      float haze = smoothstep(300.0, 2200.0, dist);
      col = mix(col, uSkyCol, haze * 0.9);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEGS, SEGS);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  let nextRipple = 0;
  function addRipple(x, z, time, strength = 2.2) {
    rippleData[nextRipple].set(x, z, time, strength);
    nextRipple = (nextRipple + 1) % MAX_RIPPLES;
  }

  function setSwell(on) { ampTarget = on ? 1 : 0.03; }

  function update(time, camera, sunDir, pal) {
    // ease the swell amount toward its target (~1.2s transitions)
    const dt = THREE.MathUtils.clamp(time - lastTime, 0, 0.05);
    lastTime = time;
    waveAmp += (ampTarget - waveAmp) * Math.min(dt * 1.2, 1);
    uniforms.uAmp.value = waveAmp;

    uniforms.uTime.value = time;
    uniforms.uSunDir.value.copy(sunDir);
    uniforms.uDayF.value = pal.dayF;
    uniforms.uDuskF.value = pal.duskF;
    uniforms.uCamPos.value.copy(camera.position);
    uniforms.uSkyCol.value.copy(pal.horizon);
    // keep the grid centered under the camera for endless ocean
    mesh.position.set(
      Math.round(camera.position.x / 8) * 8, 0,
      Math.round(camera.position.z / 8) * 8
    );
  }

  return { mesh, update, addRipple, setSwell };
}