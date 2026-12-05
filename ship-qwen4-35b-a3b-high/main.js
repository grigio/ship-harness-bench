import * as THREE from 'three';
import { createSky, DAY_LENGTH } from './sky.js';
import { createOcean, oceanHeight } from './ocean.js';
import { createShip } from './ship.js';

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 9000);

// ---------- world ----------
const sky = createSky(scene);
const ocean = createOcean(scene);
const { ship, flag, lanternMat, lanternLight } = createShip(scene);

const sunLight = new THREE.DirectionalLight(0xffffff, 1.2);
scene.add(sunLight, sunLight.target);
const moonLight = new THREE.DirectionalLight(0x8fa8d8, 0.0);
scene.add(moonLight, moonLight.target);
const ambient = new THREE.AmbientLight(0xbfd4e8, 0.5);
scene.add(ambient);

scene.fog = new THREE.Fog(0x88aacc, 400, 2600);

// ---------- ship state ----------
const state = {
  heading: 0,          // radians, ship forward = +Z rotated by heading
  speed: 0,            // current forward speed
  throttle: 0,         // -0.4 .. 1
  rudder: 0,
  pos: new THREE.Vector3(0, 0, 0),
};

// ---------- input ----------
const keys = {};
let swellOn = true;
const swellBtn = document.getElementById('swellBtn');
function toggleSwell() {
  swellOn = !swellOn;
  ocean.setSwell(swellOn);
  swellBtn.textContent = swellOn ? '🌊 Swell on' : '🪞 Glass calm';
  swellBtn.classList.toggle('active', swellOn);
}
swellBtn.addEventListener('click', toggleSwell);
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyC' && !e.repeat) toggleSwell();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });

let dragging = false, lastX = 0, camOrbit = 0, camOrbitTarget = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button === 0) { dragging = true; lastX = e.clientX; downX = e.clientX; downY = e.clientY; downT = performance.now(); }
});
addEventListener('pointermove', (e) => {
  if (!dragging) return;
  camOrbitTarget += (e.clientX - lastX) * 0.005;
  camOrbitTarget = THREE.MathUtils.clamp(camOrbitTarget, -2.4, 2.4);
  lastX = e.clientX;
});
let downX = 0, downY = 0, downT = 0;
addEventListener('pointerup', (e) => {
  const wasClick = dragging && Math.hypot(e.clientX - downX, e.clientY - downY) < 6
                   && performance.now() - downT < 400;
  dragging = false;
  if (wasClick) trySplash(e);
});

// click on sea -> ripple
const raycaster = new THREE.Raycaster();
const seaPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const ndc = new THREE.Vector2();
const hit = new THREE.Vector3();

function trySplash(e) {
  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (raycaster.ray.intersectPlane(seaPlane, hit)) {
    // ignore clicks that land on the ship itself
    if (hit.distanceTo(ship.position) > 8) ocean.addRipple(hit.x, hit.z, clock.elapsedTime, 2.4);
    playSplash();
  }
}

// ---------- procedural ocean audio ----------
let audioCtx = null, waveGain = null, soundOn = false;
const soundBtn = document.getElementById('soundBtn');
soundBtn.addEventListener('click', () => {
  soundOn = !soundOn;
  soundBtn.textContent = soundOn ? '🔊 Sound on' : '🔇 Sound off';
  if (soundOn && !audioCtx) initAudio();
  if (audioCtx) waveGain.gain.linearRampToValueAtTime(soundOn ? 0.16 : 0, audioCtx.currentTime + 0.6);
});

function initAudio() {
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  // looping filtered noise = gentle surf
  const len = audioCtx.sampleRate * 4;
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {           // pinkish noise
    const white = Math.random() * 2 - 1;
    last = last * 0.97 + white * 0.03;
    data[i] = last * 3.2;
  }
  const src = audioCtx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 420;
  waveGain = audioCtx.createGain();
  waveGain.gain.value = 0;
  // slow swell on the volume
  const lfo = audioCtx.createOscillator();
  lfo.frequency.value = 0.09;
  const lfoGain = audioCtx.createGain();
  lfoGain.gain.value = 0.05;
  lfo.connect(lfoGain).connect(waveGain.gain);
  src.connect(lp).connect(waveGain).connect(audioCtx.destination);
  src.start(); lfo.start();
}

function playSplash() {
  if (!audioCtx || !soundOn) return;
  const dur = 0.7;
  const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * dur, audioCtx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) {
    const t = i / d.length;
    d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 7) * 0.8;
  }
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
  const g = audioCtx.createGain(); g.gain.value = 0.5;
  src.connect(bp).connect(g).connect(audioCtx.destination);
  src.start();
}

// ---------- HUD clock ----------
const phaseEl = document.querySelector('#clock .phase');
const timeEl = document.querySelector('#clock .time');
function updateClock(t01) {
  const hours = t01 * 24;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  timeEl.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  let phase;
  if (hours < 5) phase = 'Night';
  else if (hours < 7.5) phase = 'Sunrise';
  else if (hours < 17) phase = 'Day';
  else if (hours < 19.5) phase = 'Sunset';
  else phase = 'Night';
  phaseEl.textContent = phase;
}

// ---------- main loop ----------
const clock = new THREE.Clock();
const tmpV = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  // day / night
  const { t, sunDir, elevation } = sky.update(time, camera);
  const pal = sky.palette(elevation);
  ocean.update(time, camera, sunDir, pal);
  updateClock(t);

  // lighting
  sunLight.position.copy(sunDir).multiplyScalar(1000).add(ship.position);
  sunLight.target.position.copy(ship.position);
  sunLight.intensity = Math.max(elevation, 0) * 1.6;
  sunLight.color.setHSL(0.1, THREE.MathUtils.clamp(1 - elevation * 3, 0, 0.55), 0.62 + elevation * 0.3);
  moonLight.position.copy(sunDir).multiplyScalar(-1000).add(ship.position);
  moonLight.intensity = Math.max(-elevation, 0) * 0.35 * THREE.MathUtils.smoothstep(-elevation, 0, 0.25);
  ambient.intensity = 0.12 + pal.dayF * 0.45;
  scene.fog.color.copy(pal.horizon);
  renderer.setClearColor(pal.horizon);

  // lantern glows at night
  const nightF = 1 - pal.dayF;
  lanternMat.emissive.setRGB(nightF, nightF * 0.85, nightF * 0.5);
  lanternLight.intensity = nightF * 2.2;

  // --- ship controls ---
  const fwd = (keys.KeyW || keys.ArrowUp) ? 1 : (keys.KeyS || keys.ArrowDown) ? -0.4 : 0;
  const steer = (keys.KeyA || keys.ArrowLeft) ? 1 : (keys.KeyD || keys.ArrowRight) ? -1 : 0;
  state.throttle += (fwd - state.throttle) * dt * 0.8;
  state.rudder += (steer * 0.9 - state.rudder) * dt * 2.5;

  const targetSpeed = state.throttle * 9;
  state.speed += (targetSpeed - state.speed) * dt * 0.5;
  state.heading += state.rudder * dt * 0.35 * THREE.MathUtils.clamp(Math.abs(state.speed) / 3, 0.15, 1) * Math.sign(state.speed || 1);

  state.pos.x += Math.sin(state.heading) * state.speed * dt;
  state.pos.z += Math.cos(state.heading) * state.speed * dt;

  // bob on the waves: sample height + slope at bow & stern
  const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
  const hC = oceanHeight(state.pos.x, state.pos.z, time);
  const hB = oceanHeight(state.pos.x + fx * 5, state.pos.z + fz * 5, time);
  const hS = oceanHeight(state.pos.x - fx * 5, state.pos.z - fz * 5, time);
  const hR = oceanHeight(state.pos.x + fz * 2.4, state.pos.z - fx * 2.4, time);
  const hL = oceanHeight(state.pos.x - fz * 2.4, state.pos.z + fx * 2.4, time);

  ship.position.set(state.pos.x, hC - 0.35, state.pos.z);
  ship.rotation.order = 'YXZ';
  ship.rotation.y = state.heading;
  ship.rotation.x = Math.atan2(hS - hB, 10) * 0.9 - state.speed * 0.012; // pitch
  ship.rotation.z = Math.atan2(hR - hL, 4.8) * 0.9 + state.rudder * state.speed * 0.01; // roll

  // flag flutter
  flag.rotation.y = Math.sin(time * 6) * 0.25;

  // --- camera: smooth follow with orbit ---
  camOrbit += (camOrbitTarget - camOrbit) * dt * 4;
  if (!dragging) camOrbitTarget *= 1 - dt * 0.4; // drift back behind the ship
  const camDist = 26, camHeight = 9;
  const ang = state.heading + Math.PI + camOrbit;
  tmpV.set(
    ship.position.x + Math.sin(ang) * camDist,
    0,
    ship.position.z + Math.cos(ang) * camDist
  );
  tmpV.y = oceanHeight(tmpV.x, tmpV.z, time) + camHeight;
  camera.position.lerp(tmpV, 1 - Math.pow(0.001, dt));
  const lookAt = ship.position.clone();
  lookAt.y += 4;
  camera.lookAt(lookAt);

  renderer.render(scene, camera);
}
animate();

addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});