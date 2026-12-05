import * as THREE from 'three';

// Sky dome with sun, moon and stars. Also provides the day/night palette
// used by the ocean, fog and lighting.
//
// Day/night cycle: one full day lasts DAY_LENGTH seconds.

export const DAY_LENGTH = 150; // seconds for a full day

export function createSky(scene) {
  const uniforms = {
    uSunDir:   { value: new THREE.Vector3(0, 1, 0) },
    uTime:     { value: 0 },
  };

  const vert = /* glsl */`
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_Position.z = gl_Position.w; // push to far plane
    }
  `;

  const frag = /* glsl */`
    varying vec3 vDir;
    uniform vec3 uSunDir;
    uniform float uTime;

    float hash(vec2 p) {
      p = fract(p * vec2(234.34, 435.345));
      p += dot(p, p + 34.23);
      return fract(p.x * p.y);
    }

    void main() {
      vec3 dir = normalize(vDir);
      float e = uSunDir.y;                       // sun elevation -1..1
      float dayF = smoothstep(-0.14, 0.28, e);  // 0 = night, 1 = day
      float duskF = exp(-pow(e / 0.20, 2.0));   // peaks at sunrise/sunset

      // --- palettes ---
      vec3 zenithDay   = vec3(0.19, 0.42, 0.78);
      vec3 horizonDay  = vec3(0.66, 0.82, 0.94);
      vec3 zenithNight = vec3(0.012, 0.02, 0.06);
      vec3 horizonNight= vec3(0.05, 0.07, 0.14);
      vec3 duskCol     = vec3(1.00, 0.45, 0.16);

      float h = clamp(dir.y, 0.0, 1.0);
      vec3 zenith  = mix(zenithNight, zenithDay, dayF);
      vec3 horizon = mix(horizonNight, horizonDay, dayF);
      vec3 col = mix(horizon, zenith, pow(h, 0.55));

      // warm sunset band near the horizon, strongest toward the sun
      float towardSun = pow(max(dot(normalize(vec3(dir.x, 0.0, dir.z)),
                                    normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 2.5);
      col += duskCol * duskF * (1.0 - h) * (0.25 + 0.75 * towardSun) * 0.85;

      // --- sun disc + glow ---
      float sunCos = dot(dir, normalize(uSunDir));
      float disc = smoothstep(0.99930, 0.99975, sunCos);
      float glow = pow(max(sunCos, 0.0), 220.0) * 0.9 + pow(max(sunCos, 0.0), 24.0) * 0.18;
      vec3 sunCol = mix(vec3(1.0, 0.45, 0.15), vec3(1.0, 0.95, 0.82), dayF);
      col += sunCol * (disc * 2.2 + glow) * smoothstep(-0.22, 0.0, e + 0.22);

      // --- moon (opposite the sun) ---
      vec3 moonDir = normalize(-uSunDir + vec3(0.0, 0.25, 0.0));
      float moonCos = dot(dir, moonDir);
      float moonDisc = smoothstep(0.99955, 0.99985, moonCos);
      float moonGlow = pow(max(moonCos, 0.0), 90.0) * 0.25;
      col += vec3(0.85, 0.9, 1.0) * (moonDisc * 1.4 + moonGlow) * (1.0 - dayF);

      // --- stars ---
      if (dir.y > 0.0) {
        vec2 sp = floor(dir.xz / (dir.y + 0.35) * 160.0);
        float rnd = hash(sp);
        float star = step(0.994, rnd);
        float tw = 0.6 + 0.4 * sin(uTime * (2.0 + rnd * 6.0) + rnd * 40.0);
        col += vec3(0.9, 0.95, 1.0) * star * tw * (1.0 - dayF) * smoothstep(0.0, 0.25, dir.y);
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: vert, fragmentShader: frag,
    side: THREE.BackSide, depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  // ---- palette helpers shared with ocean/lighting ----

  const c = {
    zenithDay:   new THREE.Color(0.19, 0.42, 0.78),
    horizonDay:  new THREE.Color(0.66, 0.82, 0.94),
    zenithNight: new THREE.Color(0.012, 0.02, 0.06),
    horizonNight:new THREE.Color(0.05, 0.07, 0.14),
    dusk:        new THREE.Color(1.0, 0.45, 0.16),
  };

  // Given sun elevation, return { horizon, zenith, dayF, duskF }
  function palette(elevation) {
    const dayF = THREE.MathUtils.smoothstep(elevation, -0.14, 0.28);
    const duskF = Math.exp(-Math.pow(elevation / 0.20, 2.0));
    const horizon = c.horizonNight.clone().lerp(c.horizonDay, dayF);
    const zenith = c.zenithNight.clone().lerp(c.zenithDay, dayF);
    horizon.lerp(c.dusk, duskF * 0.55);
    zenith.lerp(c.dusk, duskF * 0.18);
    return { horizon, zenith, dayF, duskF };
  }

  // Sun direction for a normalized time 0..1 (0 = midnight).
  function sunDirection(t) {
    const ang = (t - 0.25) * Math.PI * 2; // 0.25 -> sunrise on +x
    return new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0.35).normalize();
  }

  function update(timeSec, camera) {
    const t = (timeSec % DAY_LENGTH) / DAY_LENGTH;
    const sunDir = sunDirection(t);
    uniforms.uSunDir.value.copy(sunDir);
    uniforms.uTime.value = timeSec;
    mesh.position.copy(camera.position);
    return { t, sunDir, elevation: sunDir.y };
  }

  return { mesh, update, palette, sunDirection };
}