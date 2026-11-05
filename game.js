import * as THREE from 'three';

const canvas = document.querySelector('#game');
const ui = {
  overlay: document.querySelector('#overlay'),
  title: document.querySelector('#dialog-title'),
  kicker: document.querySelector('#dialog-kicker'),
  copy: document.querySelector('#dialog-copy'),
  button: document.querySelector('#dialog-button'),
  missionCount: document.querySelector('#mission-count'),
  missionName: document.querySelector('#mission-name'),
  missionHint: document.querySelector('#mission-hint'),
  location: document.querySelector('#location'),
  score: document.querySelector('#score'),
  progressFill: document.querySelector('#progress-fill'),
  progressText: document.querySelector('#progress-text'),
  objective: document.querySelector('#objective-text'),
  toast: document.querySelector('#toast'),
  minimap: document.querySelector('#minimap'),
  fullMap: document.querySelector('#full-map'),
  mapOverlay: document.querySelector('#map-overlay'),
  teleportMenu: document.querySelector('#teleport-menu'),
  shell: document.querySelector('#game-shell'),
  speed: document.querySelector('#speed'),
  speedFill: document.querySelector('#speed-fill'),
  altitude: document.querySelector('#altitude'),
  modeLabel: document.querySelector('#mode-label'),
  cameraName: document.querySelector('#camera-name'),
};

const missions = [
  { name: 'Le mécanicien du port', place: 'VIEUX-PORT · MARSEILLE', image: 'assets/vieux-port.jpg', clue: 'Samir a vu le fourgon quitter le port. Il te donne une première adresse.' },
  { name: 'La piste des hauteurs', place: 'LES HAUTEURS · MARSEILLE', image: 'assets/hauteurs-marseille.jpg', clue: 'Une voisine reconnaît le véhicule. La piste remonte vers les tours.' },
  { name: 'Le carnet du Nord', place: 'QUARTIERS NORD · MARSEILLE', image: 'assets/tours-nord.jpg', clue: 'Dans le carnet, un lieu de rendez-vous est entouré en rouge.' },
  { name: 'Le dernier rendez-vous', place: 'CENTRE-VILLE · MARSEILLE', image: 'assets/panorama-centre.jpg', clue: 'Tu retrouves ton fils. L’attente est terminée.' },
];

const destinations = [
  { name: 'Vieux-Port', sub: 'Quai du Port', x: 112, z: -2 },
  { name: 'Le Panier', sub: 'Montée des Accoules', x: 52, z: -30 },
  { name: 'Notre-Dame', sub: 'La Bonne Mère', x: -11, z: -32 },
  { name: 'Cours Julien', sub: 'La Plaine', x: 74, z: 31 },
  { name: 'La Joliette', sub: 'Les Docks', x: 35, z: -30 },
  { name: 'Les hauteurs', sub: 'Quartiers Nord', x: 106, z: 32 },
];

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x91a8a7);
scene.fog = new THREE.Fog(0x91a8a7, 55, 205);

const camera = new THREE.PerspectiveCamera(57, window.innerWidth / window.innerHeight, 0.1, 320);
camera.position.set(-8, 8, 15);

const hemi = new THREE.HemisphereLight(0xdde9e5, 0x554b3c, 2.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe3ba, 3.1);
sun.position.set(-22, 35, 27);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -55;
sun.shadow.camera.right = 55;
sun.shadow.camera.top = 48;
sun.shadow.camera.bottom = -48;
sun.shadow.bias = -0.00035;
sun.shadow.normalBias = 0.035;
scene.add(sun);
scene.add(sun.target);

const clock = new THREE.Clock();
const keyState = new Set();
const clueObjects = [];
const obstacleData = [];
const buildingBounds = [];
const trafficCars = [];
const pedestrians = [];
const wheels = [];
let district = null;
let missionIndex = 0;
let score = 0;
let active = false;
let paused = false;
let finished = false;
let dialogState = 'intro';
let toastTimer;
let gameTime = 0;
let interactionCooldown = 0;
let currentMode = 'walk';
let cameraMode = 0;
let hudHidden = false;
let soundEnabled = true;
let activeTime = 'golden';
let frameCounter = 0;
let fps = 60;
let pointerDragging = false;
let pointerX = 0;
let pointerY = 0;
let cameraYawOffset = 0;
let cameraPitchOffset = 0;
let cameraZoom = 1;

const cameraModes = [
  { name: '3e personne · poursuite', height: 7.2, back: 8.4, ahead: 7.5 },
  { name: 'Action · angle bas', height: 3.8, back: 5.3, ahead: 11 },
  { name: '1re personne · immersive', height: 1.7, back: 0.7, ahead: 10 },
  { name: 'Vue aérienne', height: 30, back: 14, ahead: 0 },
];

const player = {
  x: 0,
  z: 0,
  y: 0,
  jumpVelocity: 0,
  jumping: false,
  inCar: false,
  direction: 1,
  walkTime: 0,
  speed: 0,
};
const missionEndX = 126;
const carStart = { x: 5.4, z: 3.7 };

const playerRig = new THREE.Group();
const playerVisual = new THREE.Group();
playerRig.add(playerVisual);
scene.add(playerRig);
const vehicleRig = new THREE.Group();
scene.add(vehicleRig);
const carWheels = [];

function color(hex) { return new THREE.Color(hex); }
function box(parent, w, h, d, material, x, y, z, castShadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function makeMaterial(hex, roughness = 0.86, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: hex, roughness, ...extra });
}

function surfaceTexture(base, seed, repeatX = 10, repeatY = 3, paving = false) {
  const random = seededRandom(seed);
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const g = canvas.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  if (paving) {
    g.strokeStyle = 'rgba(66,61,52,.18)'; g.lineWidth = 3;
    for (let x = 0; x <= 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
    for (let y = 0; y <= 256; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  }
  for (let i = 0; i < 1800; i += 1) {
    const alpha = 0.025 + random() * 0.07;
    g.fillStyle = random() > 0.5 ? `rgba(255,244,220,${alpha})` : `rgba(0,0,0,${alpha})`;
    g.fillRect(random() * 256, random() * 256, 1 + random() * 3, 1 + random() * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return texture;
}

function makePerson() {
  const jacket = makeMaterial(0xb85d3f, 0.87);
  const jacketLight = makeMaterial(0xd17a53, 0.86);
  const pants = makeMaterial(0x283536, 0.92);
  const shoes = makeMaterial(0x171b1b, 0.85);
  const skin = makeMaterial(0xc9936e, 0.92);
  const hair = makeMaterial(0x29201b, 0.95);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.62, 4, 8), jacket);
  body.position.y = 1.16;
  body.castShadow = true;
  playerVisual.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12), skin);
  head.position.set(0, 1.79, 0);
  head.castShadow = true;
  playerVisual.add(head);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.236, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.57), hair);
  hairCap.position.copy(head.position);
  hairCap.castShadow = true;
  playerVisual.add(hairCap);

  const limbs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.47, 3, 7), pants);
    leg.position.set(side * 0.14, 0.48, 0);
    leg.castShadow = true;
    playerVisual.add(leg);
    limbs.push({ mesh: leg, phase: side === -1 ? 0 : Math.PI });
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.11, 0.31), shoes);
    shoe.position.set(side * 0.14, 0.09, 0.075);
    shoe.castShadow = true;
    playerVisual.add(shoe);

    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.49, 3, 7), side < 0 ? jacket : jacketLight);
    arm.position.set(side * 0.39, 1.26, 0);
    arm.rotation.z = side * -0.12;
    arm.castShadow = true;
    playerVisual.add(arm);
    limbs.push({ mesh: arm, phase: side === -1 ? Math.PI : 0 });
  }
  return limbs;
}
const characterLimbs = makePerson();

function makeCar(parent, paint = 0xd7ddd4, scale = 1) {
  const car = new THREE.Group();
  parent.add(car);
  const body = makeMaterial(paint, 0.38, { metalness: 0.18 });
  const trim = makeMaterial(0x202c2c, 0.4, { metalness: 0.12 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x466263, roughness: 0.22, metalness: 0.08 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffedbd, emissive: 0xffd369, emissiveIntensity: 1.4 });
  box(car, 4.1, 0.82, 1.82, body, 0, 0.78, 0);
  box(car, 2.2, 0.78, 1.54, body, -0.25, 1.48, 0);
  const windshield = box(car, 1.77, 0.57, 1.42, glass, -0.25, 1.51, 0, false);
  windshield.scale.set(1, 0.9, 1);
  box(car, 0.1, 0.48, 1.49, trim, -1.34, 1.52, 0, false);
  box(car, 0.08, 0.46, 1.48, trim, 0.82, 1.52, 0, false);
  box(car, 0.18, 0.13, 0.32, lamp, 2.02, 0.93, -0.51, false);
  box(car, 0.18, 0.13, 0.32, lamp, 2.02, 0.93, 0.51, false);
  box(car, 0.13, 0.12, 0.3, makeMaterial(0xa44631), -2.02, 0.89, -0.52, false);
  box(car, 0.13, 0.12, 0.3, makeMaterial(0xa44631), -2.02, 0.89, 0.52, false);
  const rubber = makeMaterial(0x191d1d, 0.95);
  const wheelGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.24, 16);
  for (const x of [-1.3, 1.34]) {
    for (const z of [-0.88, 0.88]) {
      const wheel = new THREE.Mesh(wheelGeo, rubber);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(x, 0.43, z);
      wheel.castShadow = true;
      car.add(wheel);
      if (parent === vehicleRig) carWheels.push(wheel);
    }
  }
  car.scale.setScalar(scale);
  return car;
}
makeCar(vehicleRig, 0xd8ddd3, 1);

function beamBetween(parent, start, end, radius, material) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const direction = new THREE.Vector3().subVectors(b, a);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 8), material);
  beam.position.copy(a).add(b).multiplyScalar(0.5);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  beam.castShadow = true;
  parent.add(beam);
  return beam;
}

const cycleRig = new THREE.Group();
scene.add(cycleRig);
cycleRig.visible = false;
const cycleWheels = [];
function makeCycle() {
  const frame = makeMaterial(0xd98345, 0.43, { metalness: 0.28 });
  const rubber = makeMaterial(0x202827, 0.88);
  const wheelGeo = new THREE.TorusGeometry(0.72, 0.075, 8, 24);
  for (const x of [-0.95, 0.95]) {
    const wheel = new THREE.Mesh(wheelGeo, rubber);
    wheel.position.set(x, 0.75, 0);
    wheel.castShadow = true;
    cycleRig.add(wheel);
    cycleWheels.push(wheel);
  }
  beamBetween(cycleRig, [-0.95, 0.75, 0], [-0.26, 1.38, 0], 0.055, frame);
  beamBetween(cycleRig, [-0.26, 1.38, 0], [0.48, 0.75, 0], 0.055, frame);
  beamBetween(cycleRig, [0.48, 0.75, 0], [-0.95, 0.75, 0], 0.055, frame);
  beamBetween(cycleRig, [-0.26, 1.38, 0], [0.95, 0.75, 0], 0.055, frame);
  beamBetween(cycleRig, [0.48, 0.75, 0], [0.56, 1.45, 0], 0.05, frame);
  beamBetween(cycleRig, [0.3, 1.55, 0], [0.82, 1.55, 0], 0.07, makeMaterial(0x263431, 0.8));
  beamBetween(cycleRig, [-0.45, 1.48, 0], [-0.05, 1.48, 0], 0.08, makeMaterial(0x202826, 0.8));
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.34), makeMaterial(0x252a28, 0.8));
  seat.position.set(-0.26, 1.55, 0);
  cycleRig.add(seat);
}
makeCycle();

const helicopterRig = new THREE.Group();
scene.add(helicopterRig);
helicopterRig.visible = false;
const rotorBlades = [];
function makeHelicopter() {
  const hull = makeMaterial(0x3d5652, 0.49, { metalness: 0.18 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x71918d, roughness: 0.18, metalness: 0.1 });
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), hull);
  cockpit.scale.set(2.2, 0.88, 1.08); cockpit.position.y = 0.05; cockpit.castShadow = true; helicopterRig.add(cockpit);
  const window = new THREE.Mesh(new THREE.SphereGeometry(0.88, 16, 10), glass);
  window.scale.set(1.4, 0.65, 1.07); window.position.set(0.9, 0.2, 0); helicopterRig.add(window);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.18, 0.22), hull);
  tail.position.set(-3.1, 0.25, 0); tail.castShadow = true; helicopterRig.add(tail);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.12, 0.15), hull);
  fin.position.set(-5.0, 0.55, 0); helicopterRig.add(fin);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.52, 8), hull);
  mast.position.y = 1.0; helicopterRig.add(mast);
  for (const angle of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(angle ? 0.28 : 8, 0.06, angle ? 8 : 0.28), makeMaterial(0x26312f, 0.58));
    blade.position.y = 1.32; blade.rotation.y = angle; helicopterRig.add(blade); rotorBlades.push(blade);
  }
  const tailRotor = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.065, 6, 18), hull);
  tailRotor.position.set(-5.0, 0.62, 0); tailRotor.rotation.y = Math.PI / 2; helicopterRig.add(tailRotor);
  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.2, 8), hull);
    skid.rotation.z = Math.PI / 2; skid.position.set(0, -0.8, side * 0.8); helicopterRig.add(skid);
  }
}
makeHelicopter();

let audioContext;
let engineOscillator;
let engineGain;

function startEngineAudio() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (audioContext || !soundEnabled || !Context) return;
  audioContext = new Context();
  engineOscillator = audioContext.createOscillator();
  engineGain = audioContext.createGain();
  engineOscillator.type = 'sawtooth';
  engineOscillator.frequency.value = 48;
  engineGain.gain.value = 0;
  engineOscillator.connect(engineGain).connect(audioContext.destination);
  engineOscillator.start();
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function crossStreetsDistance(x, crossings) {
  return Math.min(...crossings.map((crossing) => Math.abs(x - crossing)));
}

function facadeTexture(baseHex, trimHex, seed) {
  const random = seededRandom(seed);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = 512; emissiveCanvas.height = 512;
  const eg = emissiveCanvas.getContext('2d');
  eg.fillStyle = '#000000'; eg.fillRect(0, 0, 512, 512);
  g.fillStyle = baseHex;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = trimHex;
  g.fillRect(0, 0, 512, 18);
  for (let y = 25; y < 512; y += 77) {
    g.fillStyle = trimHex;
    g.fillRect(0, y, 512, 5);
    for (let x = 18; x < 512; x += 63) {
      const winW = 25 + Math.floor(random() * 7);
      const winH = 40 + Math.floor(random() * 13);
      const winY = y + 14 + random() * 11;
      g.fillStyle = '#51473c';
      g.fillRect(x - 3, winY - 3, winW + 6, winH + 6);
      const glassTone = random() > 0.5 ? '#687d7d' : '#495f62';
      g.fillStyle = glassTone;
      g.fillRect(x, winY, winW, winH);
      if (random() > 0.84) {
        eg.fillStyle = random() > 0.5 ? '#e3a94f' : '#f2ca79';
        eg.fillRect(x + 4, winY + 5, winW - 8, winH - 10);
      }
      g.fillStyle = '#b9a789';
      g.fillRect(x - 3, winY + winH, winW + 6, 5);
      g.fillRect(x + winW * 0.48, winY, 3, winH);
      if (random() > 0.36) {
        g.fillStyle = '#c5b49a';
        g.fillRect(x - 5, winY + 7, 4, winH - 7);
        g.fillRect(x + winW + 1, winY + 7, 4, winH - 7);
        g.fillStyle = '#615950';
        g.fillRect(x - 7, winY + winH * 0.68, winW + 14, 3);
        g.fillRect(x - 7, winY + winH * 0.68 + 8, winW + 14, 3);
        for (let rail = 0; rail < 4; rail += 1) g.fillRect(x - 6 + rail * ((winW + 12) / 3), winY + winH * 0.68, 2, 12);
      }
    }
  }
  g.globalAlpha = 0.1;
  for (let i = 0; i < 600; i += 1) {
    g.fillStyle = random() > 0.5 ? '#fff8dc' : '#292822';
    g.fillRect(random() * 512, random() * 512, 1 + random() * 2, 1 + random() * 3);
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { texture, emissiveMap };
}

const districtPalettes = [
  [['#d5b995', '#8d7255'], ['#dbc9a9', '#9b7e5e'], ['#c9936f', '#885a43'], ['#e2cfac', '#9f7955']],
  [['#ddd8c8', '#87908c'], ['#c9d0cc', '#727d7c'], ['#e5e0d2', '#91948a'], ['#d3d0c6', '#747e7c']],
  [['#d6d4cd', '#818884'], ['#c0c9c8', '#6e7a7a'], ['#e1ded5', '#8b8e88'], ['#b9c4c4', '#667675']],
  [['#d0bca0', '#806d5b'], ['#d9c4a1', '#8c7055'], ['#c29b79', '#78583f'], ['#dbccb0', '#92816b']],
];

function addBuilding(group, random, palette, x, z, width, depth, height, style = 0) {
  const [baseHex, trimHex] = palette[style % palette.length];
  const { texture, emissiveMap } = facadeTexture(baseHex, trimHex, Math.floor(random() * 100000));
  const facade = new THREE.MeshStandardMaterial({ map: texture, emissiveMap, emissive: 0xffc67a, emissiveIntensity: activeTime === 'night' ? 0.8 : 0, roughness: 0.92 });
  const building = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), facade);
  building.position.set(x, height / 2, z);
  building.castShadow = height < 34;
  building.receiveShadow = true;
  group.add(building);
  buildingBounds.push({ x, z, width, depth });

  const roof = makeMaterial(style % 3 === 2 ? 0x9a5945 : 0x82786a, 0.92);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.26, depth + 0.3), roof);
  lip.position.set(x, height + 0.1, z);
  lip.castShadow = true;
  group.add(lip);

  if (height > 17 && random() > 0.42) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 1.2, 10), makeMaterial(0x8c938b, 0.9));
    tank.position.set(x + width * 0.21, height + 0.8, z - depth * 0.18);
    tank.castShadow = true;
    group.add(tank);
  }
}

function collidesBuilding(x, z, radius = 0.7) {
  return buildingBounds.some((building) => Math.abs(x - building.x) < building.width * 0.5 + radius && Math.abs(z - building.z) < building.depth * 0.5 + radius);
}

function addTree(group, x, z, scale = 1) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, 2.5 * scale, 8), makeMaterial(0x70533b, 0.92));
  trunk.position.set(x, 1.2 * scale, z);
  trunk.castShadow = true;
  group.add(trunk);
  const foliage = makeMaterial(0x435d48, 0.98);
  const crown = new THREE.Mesh(new THREE.SphereGeometry(1.65 * scale, 12, 10), foliage);
  crown.scale.y = 1.18;
  crown.position.set(x, 3.05 * scale, z);
  crown.castShadow = true;
  group.add(crown);
  const crown2 = new THREE.Mesh(new THREE.SphereGeometry(1.12 * scale, 10, 8), makeMaterial(0x52694e, 0.98));
  crown2.position.set(x + 0.75 * scale, 3.15 * scale, z - 0.25 * scale);
  crown2.castShadow = true;
  group.add(crown2);
}

function addStreetLamp(group, x, z) {
  const metal = makeMaterial(0x303a37, 0.68, { metalness: 0.35 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 8), metal);
  pole.position.set(x, 3.1, z);
  pole.castShadow = true;
  group.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.08, 0.08), metal);
  arm.position.set(x + 0.42, 6.05, z);
  group.add(arm);
  const shade = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.16, 0.33), makeMaterial(0xd5c59d, 0.46, { emissive: 0x77603a, emissiveIntensity: 0.16 }));
  shade.position.set(x + 0.98, 5.95, z);
  group.add(shade);
}

function makeChurch(group) {
  const stone = makeMaterial(0xc1a783, 0.94);
  const shadowStone = makeMaterial(0x967d62, 0.95);
  const base = new THREE.Mesh(new THREE.BoxGeometry(9, 13, 7), stone);
  base.position.set(92, 6.5, -28);
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3.2, 17, 12), stone);
  tower.position.set(92, 21, -28);
  tower.castShadow = true;
  group.add(tower);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3.4, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), shadowStone);
  dome.scale.y = 0.85;
  dome.position.set(92, 29, -28);
  dome.castShadow = true;
  group.add(dome);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.15, 2.8, 10), stone);
  lantern.position.set(92, 32.5, -28);
  group.add(lantern);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.1, 8), shadowStone);
  spire.position.set(92, 35, -28);
  group.add(spire);
  for (const offset of [-3.4, 3.4]) {
    const crenel = new THREE.Mesh(new THREE.BoxGeometry(1.6, 8, 5), shadowStone);
    crenel.position.set(92 + offset, 18, -35);
    crenel.castShadow = true;
    group.add(crenel);
  }
}

function makePhotoBackdrop(group, mission) {
  const texture = new THREE.TextureLoader().load(mission.image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, fog: false, toneMapped: false });
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(184, 120), material);
  photo.name = 'district-photo';
  photo.rotation.y = Math.PI / 2;
  photo.position.set(185, 53, 0);
  photo.renderOrder = -2;
  group.add(photo);
}

function addWater(group, random) {
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x3f7e88, roughness: 0.24, metalness: 0.08, transparent: true, opacity: 0.94 });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(300, 96), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(65, -0.16, -61);
  water.receiveShadow = true;
  group.add(water);
  const waveMat = makeMaterial(0x9fc1b5, 0.36, { transparent: true, opacity: 0.32 });
  for (let i = 0; i < 90; i += 1) {
    const wave = new THREE.Mesh(new THREE.BoxGeometry(1.5 + random() * 4.5, 0.018, 0.06), waveMat);
    wave.position.set(random() * 230 - 40, -0.11, -20 - random() * 75);
    group.add(wave);
  }
  const quay = makeMaterial(0xb9a88d, 0.95);
  box(group, 275, 0.7, 5, quay, 70, 0.22, -12, false);
  const wall = makeMaterial(0x88775f, 0.96);
  box(group, 265, 1.9, 0.8, wall, 70, -0.1, -15, false);
}

function addHills(group, random, theme) {
  const count = theme === 1 ? 13 : 9;
  for (let i = 0; i < count; i += 1) {
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      makeMaterial(theme === 1 ? (i % 2 ? 0x777d63 : 0x8a896d) : 0x68765e, 1),
    );
    hill.scale.set(10 + random() * 16, 12 + random() * 18, 8 + random() * 8);
    hill.position.set(5 + i * 14, -1.6, -54 - random() * 20);
    hill.receiveShadow = true;
    group.add(hill);
  }
}

function addMissionMarker(group, mission) {
  const marker = new THREE.Group();
  marker.position.set(missionEndX, 0, 0);
  group.add(marker);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.4, 0.22, 32), makeMaterial(0x755c33, 0.54, { metalness: 0.3 }));
  base.position.y = 0.12;
  marker.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.12, 8, 32), new THREE.MeshStandardMaterial({ color: 0xf5c363, emissive: 0x9e641c, emissiveIntensity: 0.75, roughness: 0.4 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.34;
  marker.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 1.1, 10, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd16a, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 5.1;
  marker.add(beam);
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), new THREE.MeshStandardMaterial({ color: 0xffda83, emissive: 0xf5a52c, emissiveIntensity: 1.8, roughness: 0.28 }));
  beacon.position.y = 9.8;
  beacon.castShadow = true;
  marker.add(beacon);
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 512; labelCanvas.height = 96;
  const g = labelCanvas.getContext('2d');
  g.fillStyle = 'rgba(15, 34, 32, .88)';
  g.beginPath(); g.roundRect(4, 4, 504, 88, 24); g.fill();
  g.strokeStyle = '#edbd5e'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#ffe8b2'; g.font = 'bold 32px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('POINT DE RENDEZ-VOUS', 256, 48);
  const labelTexture = new THREE.CanvasTexture(labelCanvas);
  labelTexture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture, transparent: true, depthWrite: false }));
  label.position.set(0, 12, 0);
  label.scale.set(7.4, 1.4, 1);
  marker.add(label);
  return { marker, ring, beacon, beam };
}

function addClue(group, x, z, index) {
  const clue = new THREE.Group();
  clue.position.set(x, 0, z);
  group.add(clue);
  const glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.57, 1), new THREE.MeshStandardMaterial({ color: 0xffcf68, emissive: 0xb8711c, emissiveIntensity: 1.35, roughness: 0.35 }));
  glow.position.y = 1.4;
  glow.castShadow = true;
  clue.add(glow);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.83, 0.055, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffd777, transparent: true, opacity: 0.8 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.18;
  clue.add(ring);
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.5, 0.06), makeMaterial(index === 0 ? 0xf0c765 : 0xd8e2d3, 0.7));
  card.position.set(0, 0.52, 0);
  clue.add(card);
  clueObjects.push({ x, z, group: clue, found: false });
}

function addObstacle(group, x, z, kind) {
  const obstacle = new THREE.Group();
  obstacle.position.set(x, 0, z);
  group.add(obstacle);
  if (kind === 'crate') {
    const wood = makeMaterial(0x986542, 0.95);
    box(obstacle, 1.9, 1.45, 1.7, wood, 0, 0.75, 0);
    const slat = makeMaterial(0x69472f, 0.94);
    for (const y of [0.22, 0.7, 1.22]) box(obstacle, 1.94, 0.09, 1.74, slat, 0, y, 0, false);
  } else {
    const orange = makeMaterial(0xd5a945, 0.75);
    const white = makeMaterial(0xe8dfc8, 0.74);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.42, 0.5), orange);
    beam.position.set(0, 0.95, 0);
    beam.castShadow = true;
    obstacle.add(beam);
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.96, 0.55), white);
      leg.position.set(side * 0.93, 0.48, 0);
      leg.castShadow = true;
      obstacle.add(leg);
    }
  }
  obstacleData.push({ x, z, kind });
}

function addStreetSign(group, x, z, side) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.8, 8), makeMaterial(0x535b53, 0.8));
  pole.position.set(x, 1.4, z);
  group.add(pole);
  const boardMat = makeMaterial(0x245b50, 0.65);
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.72, 0.12), boardMat);
  board.position.set(x + 0.35, 2.65, z + side * 0.08);
  board.castShadow = true;
  group.add(board);
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512; signCanvas.height = 144;
  const context = signCanvas.getContext('2d');
  context.fillStyle = '#245b50'; context.fillRect(0, 0, 512, 144);
  context.fillStyle = '#f2ead6'; context.font = 'bold 52px sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle';
  context.fillText(missions[missionIndex].place.split(' · ')[0], 256, 72);
  const texture = new THREE.CanvasTexture(signCanvas); texture.colorSpace = THREE.SRGBColorSpace;
  board.material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
}

function addPedestrian(group, x, z, shirtColor, speed, phase) {
  const person = new THREE.Group();
  const shirt = makeMaterial(shirtColor, 0.9);
  const trousers = makeMaterial(0x323b39, 0.95);
  const skin = makeMaterial(0xb98768, 0.93);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.48, 3, 7), shirt);
  torso.position.y = 0.98; torso.castShadow = true; person.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 9), skin);
  head.position.y = 1.54; head.castShadow = true; person.add(head);
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.4, 3, 6), trousers);
    leg.position.set(side * 0.105, 0.42, 0); leg.castShadow = true; person.add(leg);
    legs.push({ mesh: leg, phase: side === -1 ? 0 : Math.PI });
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.38, 3, 6), shirt);
    arm.position.set(side * 0.29, 1.0, 0); arm.rotation.z = side * -0.1; arm.castShadow = true; person.add(arm);
  }
  person.position.set(x, 0, z);
  group.add(person);
  pedestrians.push({ group: person, originX: x, z, speed, phase, legs });
}

function addTrafficCar(group, x, z, paint, direction, speed) {
  const traffic = makeCar(group, paint, 0.78);
  traffic.position.set(x, 0, z);
  if (direction < 0) traffic.rotation.y = Math.PI;
  trafficCars.push({ group: traffic, speed, direction });
}

function addShopfront(group, x, z, width, depth, side, label, accent) {
  const frontZ = z - side * (depth * 0.5 + 0.16);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(Math.min(width - 1, 8.5), 0.22, 1.15), makeMaterial(accent, 0.78));
  awning.position.set(x, 2.8, frontZ - side * 0.36);
  awning.castShadow = true;
  group.add(awning);
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 600; signCanvas.height = 120;
  const g = signCanvas.getContext('2d');
  g.fillStyle = accent; g.fillRect(0, 0, 600, 120);
  g.fillStyle = '#fff4dc'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, 300, 62);
  const texture = new THREE.CanvasTexture(signCanvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(width - 1.5, 8), 1.15), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
  sign.position.set(x, 3.8, frontZ);
  sign.rotation.y = side > 0 ? Math.PI : 0;
  group.add(sign);
}

function buildDistrict(index) {
  const mission = missions[index];
  const random = seededRandom(415 + index * 9753);
  const group = new THREE.Group();
  const palette = districtPalettes[index];
  const ground = new THREE.MeshStandardMaterial({ color: index === 0 ? 0x9d927e : 0x888b7e, map: surfaceTexture('#88867c', 90 + index, 32, 16, true), roughness: 1 });
  const groundPlane = new THREE.Mesh(new THREE.PlaneGeometry(330, 240), ground);
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.position.set(55, -0.28, -4);
  groundPlane.receiveShadow = true;
  group.add(groundPlane);

  const asphalt = new THREE.MeshStandardMaterial({ color: 0x68706c, map: surfaceTexture('#343b39', 140 + index, 24, 5), roughness: 0.98 });
  const sidewalk = new THREE.MeshStandardMaterial({ color: 0xd2c7b2, map: surfaceTexture('#c2b7a1', 190 + index, 22, 3, true), roughness: 0.95 });
  const curb = makeMaterial(0x6c6d64, 0.95);
  const laneLine = makeMaterial(0xd5cba8, 0.88);
  const crosswalkMat = makeMaterial(0xe5dfcc, 0.91);
  const roadRows = [0, -32, 32];
  for (const roadZ of roadRows) {
    const roadWidth = roadZ === 0 ? 17.5 : 11.5;
    box(group, 325, 0.32, roadWidth, asphalt, 57, -0.04, roadZ, false);
    for (const side of [-1, 1]) {
      const edge = roadZ + side * (roadWidth * 0.5 + 1.95);
      box(group, 325, 0.36, 3.1, sidewalk, 57, 0.03, edge, false);
      box(group, 325, 0.32, 0.34, curb, 57, 0.12, roadZ + side * (roadWidth * 0.5 - 0.1), false);
    }
    for (let x = -31; x < 155; x += 8) box(group, 3.5, 0.025, 0.12, laneLine, x, 0.13, roadZ, false);
  }

  const crossStreets = [29, 63, 97, 131];
  for (const crossX of crossStreets) {
    box(group, 11.5, 0.32, 240, asphalt, crossX, -0.035, 0, false);
    for (const side of [-1, 1]) {
      const edge = crossX + side * 7.5;
      box(group, 3.0, 0.36, 240, sidewalk, edge, 0.035, 0, false);
      box(group, 0.34, 0.32, 240, curb, crossX + side * 5.8, 0.13, 0, false);
    }
    for (let z = -55; z < 58; z += 8) box(group, 0.12, 0.025, 3.5, laneLine, crossX, 0.14, z, false);
    for (const end of [-1, 1]) {
      for (let z = -7.3; z <= 7.3; z += 2.0) {
        box(group, 0.63, 0.035, 1.16, crosswalkMat, crossX + end * 7.6, 0.145, z, false);
      }
    }
  }

  makePhotoBackdrop(group, mission);
  if (index === 0) addWater(group, random);
  if (index === 1 || index === 2) addHills(group, random, index);

  const xBands = [[-30, 23], [37, 57], [71, 91], [105, 125], [139, 158]];
  const zRows = [{ center: -49, depth: 17 }, { center: -18.2, depth: 14 }, { center: 18.2, depth: 14 }, { center: 49, depth: 17 }];
  const shopNames = ['BISTROT', 'BOULANGERIE', 'ÉPICERIE', 'CAFÉ DU PORT', 'TABAC', 'MARCHÉ'];
  const shopAccents = ['#315e56', '#a8543e', '#c18c43', '#3b5261'];
  for (const [bandStart, bandEnd] of xBands) {
    const span = bandEnd - bandStart;
    const pieces = span > 34 ? 2 : 1;
    const pieceWidth = span / pieces;
    for (let piece = 0; piece < pieces; piece += 1) {
      const buildingX = bandStart + pieceWidth * (piece + 0.5);
      const width = pieceWidth - 1.5 - random() * 1.5;
      for (const row of zRows) {
        const depth = row.depth - random() * 1.7;
        const z = row.center + (random() - 0.5) * 0.8;
        let height = index === 0 ? 15 + random() * 16 : index === 1 ? 20 + random() * 25 : index === 2 ? 27 + random() * 34 : 18 + random() * 23;
        if (index === 1 && random() > 0.48) height = 39 + random() * 24;
        if (index === 2 && random() > 0.35) height = 46 + random() * 28;
        if (index === 3 && random() > 0.62) height = 31 + random() * 25;
        addBuilding(group, random, palette, buildingX, z, width, depth, height, Math.floor(random() * palette.length));
        if (Math.abs(row.center) < 22 && random() > 0.2) {
          const side = Math.sign(z);
          addShopfront(group, buildingX, z, width, depth, side, shopNames[Math.floor(random() * shopNames.length)], shopAccents[Math.floor(random() * shopAccents.length)]);
          if (random() > 0.52) addTree(group, buildingX + width * 0.36, side * 12.7, 0.76 + random() * 0.2);
        }
      }
    }
  }

  for (let lampX = -18; lampX < 145; lampX += 19) {
    if (crossStreetsDistance(lampX, [29, 63, 97, 131]) > 7) {
      addStreetLamp(group, lampX, -11.8);
      addStreetLamp(group, lampX + 8, 11.8);
    }
  }

  if (index === 0) makeChurch(group);
  if (index === 3) {
    for (let i = 0; i < 5; i += 1) {
      const steeple = new THREE.Mesh(new THREE.ConeGeometry(2.4 - i * 0.2, 11 + i * 2, 8), makeMaterial(0xb7a286, 0.96));
      steeple.position.set(75 + i * 10, 7 + (i % 2) * 2, -34 - i * 4);
      steeple.castShadow = true;
      group.add(steeple);
    }
  }

  if (index === 0) {
    const fortStone = makeMaterial(0x9b8769, 0.97);
    const fort = new THREE.Mesh(new THREE.BoxGeometry(21, 12, 8), fortStone);
    fort.position.set(111, 5.9, -22);
    fort.castShadow = true;
    group.add(fort);
    for (const offset of [-8, 8]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.8, 18, 12), fortStone);
      tower.position.set(111 + offset, 8.8, -26);
      tower.castShadow = true;
      group.add(tower);
    }
  }

  for (let parkedX = 17; parkedX < 125; parkedX += 27) {
    makeCar(group, [0xc8cec8, 0x9eab9e, 0xc89a78, 0x485d5d][Math.floor(random() * 4)], 0.68).position.set(parkedX, 0, random() > 0.5 ? 6.8 : -6.8);
  }

  for (let i = 0; i < 5; i += 1) {
    const direction = i % 2 === 0 ? 1 : -1;
    const trafficZ = i % 2 === 0 ? -5.4 : 5.4;
    addTrafficCar(group, -24 + i * 36, trafficZ, [0x687c77, 0xb0b5aa, 0x52666a, 0xa66b4d][i % 4], direction, 5.5 + random() * 2.2);
  }

  const pedestrianColors = [0x52726d, 0xc17452, 0x485a6b, 0xc4a256, 0x64734f, 0x864d47, 0x6d6880, 0xb5b09f];
  for (let i = 0; i < 8; i += 1) {
    const px = -12 + i * 20 + random() * 5;
    const pz = i % 2 === 0 ? 11.3 : -11.3;
    if (crossStreetsDistance(px, [29, 63, 97, 131]) > 5) addPedestrian(group, px, pz, pedestrianColors[i], 0.6 + random() * 0.45, random() * Math.PI * 2);
  }

  addStreetSign(group, 13, 9.1, 1);
  addObstacle(group, 49, 0, 'crate');
  addObstacle(group, 82, 3.25, 'barrier');
  addClue(group, 30, -2.7, 0);
  addClue(group, 69, 3.1, 1);
  const goal = addMissionMarker(group, mission);
  scene.add(group);
  return { group, goal };
}

function disposeDistrict() {
  if (!district) return;
  scene.remove(district.group);
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  district.group.traverse((object) => {
    if (!object.isMesh) return;
    if (object.geometry) geometries.add(object.geometry);
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    objectMaterials.forEach((material) => {
      if (material) {
        materials.add(material);
        if (material.map) textures.add(material.map);
        if (material.emissiveMap) textures.add(material.emissiveMap);
      }
    });
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => texture.dispose());
  district = null;
}

function loadDistrict(index) {
  disposeDistrict();
  clueObjects.length = 0;
  obstacleData.length = 0;
  buildingBounds.length = 0;
  trafficCars.length = 0;
  pedestrians.length = 0;
  district = buildDistrict(index);
  player.x = 0;
  player.z = 0;
  player.y = 0;
  player.jumpVelocity = 0;
  player.jumping = false;
  player.inCar = false;
  player.speed = 0;
  player.heading = Math.PI / 2;
  player.walkTime = 0;
  currentMode = 'walk';
  cameraYawOffset = 0; cameraPitchOffset = 0; cameraZoom = 1;
  vehicleRig.position.set(carStart.x, 0, carStart.z);
  vehicleRig.rotation.set(0, 0, 0);
  playerRig.position.set(player.x, player.y, player.z);
  playerRig.rotation.set(0, 0, 0);
  playerVisual.rotation.y = Math.PI / 2;
  playerRig.visible = cameraMode !== 2;
  vehicleRig.visible = true;
  cycleRig.visible = false;
  helicopterRig.visible = false;
  ui.speed.textContent = '0';
  ui.speedFill.style.width = '0%';
  ui.altitude.textContent = '0';
  keyState.clear();
  updateMissionUI();
  updateModeUI();
  drawCityMap(ui.minimap, false);
}

function updateMissionUI() {
  const mission = missions[missionIndex];
  ui.missionCount.textContent = `MISSION ${missionIndex + 1} / ${missions.length}`;
  ui.missionName.textContent = mission.name;
  ui.missionHint.textContent = player.inCar ? 'Conduis jusqu’au point de rendez-vous' : 'Rejoins le point de rendez-vous';
  ui.location.textContent = locationForPlayer();
  ui.progressText.textContent = `${missionIndex} / ${missions.length}`;
  ui.progressFill.style.width = `${(missionIndex / missions.length) * 100}%`;
  ui.objective.textContent = currentMode === 'fly' ? 'Suis le marqueur doré depuis le ciel' : player.inCar ? 'Conduis jusqu’au marqueur doré' : 'Rejoins le marqueur doré · indices sur la route';
  ui.score.textContent = String(score).padStart(4, '0');
}

const mapBounds = { minX: -35, maxX: 160, minZ: -60, maxZ: 60 };
const streetXs = [29, 63, 97, 131];

function mapPoint(ctx, x, z, margin = 12) {
  const w = ctx.canvas.width - margin * 2;
  const h = ctx.canvas.height - margin * 2;
  return [margin + (x - mapBounds.minX) / (mapBounds.maxX - mapBounds.minX) * w,
    margin + (z - mapBounds.minZ) / (mapBounds.maxZ - mapBounds.minZ) * h];
}

function drawCityMap(canvasElement, large = false) {
  if (!canvasElement) return;
  const ctx = canvasElement.getContext('2d');
  const w = canvasElement.width;
  const h = canvasElement.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#202b2c';
  ctx.fillRect(0, 0, w, h);
  const margin = large ? 26 : 10;
  const xSpan = (w - margin * 2) / (mapBounds.maxX - mapBounds.minX);
  const zSpan = (h - margin * 2) / (mapBounds.maxZ - mapBounds.minZ);
  const toX = (x) => margin + (x - mapBounds.minX) * xSpan;
  const toY = (z) => margin + (z - mapBounds.minZ) * zSpan;

  ctx.fillStyle = '#34413e';
  for (const [x1, x2] of [[-30, 23], [37, 57], [71, 91], [105, 125], [139, 158]]) {
    for (const [z1, z2] of [[-58, -40], [-25, -10], [10, 25], [40, 58]]) {
      ctx.fillRect(toX(x1), toY(z1), (x2 - x1) * xSpan, (z2 - z1) * zSpan);
    }
  }
  ctx.fillStyle = '#59625e';
  for (const z of [0, -32, 32]) {
    const half = z === 0 ? 8.75 : 5.75;
    ctx.fillRect(toX(mapBounds.minX), toY(z - half), w - margin * 2, half * 2 * zSpan);
  }
  for (const x of streetXs) ctx.fillRect(toX(x - 5.75), toY(mapBounds.minZ), 11.5 * xSpan, h - margin * 2);

  ctx.strokeStyle = '#86918a';
  ctx.lineWidth = large ? 1.6 : 0.8;
  ctx.setLineDash([large ? 7 : 3, large ? 6 : 3]);
  for (const z of [0, -32, 32]) {
    const [x1, y] = mapPoint(ctx, mapBounds.minX, z, margin);
    const [x2] = mapPoint(ctx, mapBounds.maxX, z, margin);
    ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
  }
  for (const x of streetXs) {
    const [, y1] = mapPoint(ctx, x, mapBounds.minZ, margin);
    const [, y2] = mapPoint(ctx, x, mapBounds.maxZ, margin);
    const [px] = mapPoint(ctx, x, 0, margin);
    ctx.beginPath(); ctx.moveTo(px, y1); ctx.lineTo(px, y2); ctx.stroke();
  }
  ctx.setLineDash([]);

  const goal = mapPoint(ctx, missionEndX, 0, margin);
  ctx.fillStyle = '#f0c260';
  ctx.shadowColor = '#f0c260'; ctx.shadowBlur = large ? 14 : 7;
  ctx.beginPath(); ctx.arc(goal[0], goal[1], large ? 7 : 4, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  if (large) {
    ctx.fillStyle = '#ffe8ad'; ctx.font = '600 13px Manrope, sans-serif';
    ctx.fillText('RENDEZ-VOUS', goal[0] - 55, goal[1] - 12);
  }

  for (const destination of destinations) {
    const [x, y] = mapPoint(ctx, destination.x, destination.z, margin);
    ctx.fillStyle = '#e8b953';
    ctx.beginPath(); ctx.arc(x, y, large ? 4.5 : 2.6, 0, Math.PI * 2); ctx.fill();
    if (large) {
      ctx.fillStyle = '#d7ded4'; ctx.font = '11px Manrope, sans-serif';
      ctx.fillText(destination.name, x + 7, y + 4);
    }
  }
  for (const clue of clueObjects) {
    if (clue.found) continue;
    const [x, y] = mapPoint(ctx, clue.x, clue.z, margin);
    ctx.fillStyle = '#f5e49e'; ctx.beginPath(); ctx.arc(x, y, large ? 3 : 2, 0, Math.PI * 2); ctx.fill();
  }

  const position = currentMode === 'drive' ? vehicleRig.position : currentMode === 'cycle' ? cycleRig.position : currentMode === 'fly' ? helicopterRig.position : player;
  const [px, py] = mapPoint(ctx, position.x, position.z, margin);
  ctx.fillStyle = '#78e1d3'; ctx.shadowColor = '#66e4d4'; ctx.shadowBlur = large ? 15 : 8;
  ctx.beginPath(); ctx.arc(px, py, large ? 6 : 4, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  if (large) {
    ctx.fillStyle = '#d7e6dc'; ctx.font = '11px Manrope, sans-serif';
    ctx.fillText('TA POSITION', px + 10, py - 8);
    ctx.fillStyle = '#a7b4aa'; ctx.font = '9px DM Mono, monospace';
    ctx.fillText('MARSEILLE · PLAN DE JEU', margin + 2, h - 9);
  }
}

function locationForPlayer() {
  const labels = [
    { name: 'VIEUX-PORT', x: 105, z: 0 },
    { name: 'LE PANIER', x: 50, z: -30 },
    { name: 'NOTRE-DAME', x: -10, z: -32 },
    { name: 'COURS JULIEN', x: 75, z: 31 },
    { name: 'LA JOLIETTE', x: 35, z: -30 },
    { name: 'QUARTIERS NORD', x: 110, z: 32 },
  ];
  const nearest = labels.sort((a, b) => Math.hypot(player.x - a.x, player.z - a.z) - Math.hypot(player.x - b.x, player.z - b.z))[0];
  return `${nearest.name} · MARSEILLE`;
}

function setTimeOfDay(name) {
  const presets = {
    golden: { sky: 0x91a8a7, hemi: 0xdde9e5, sun: 0xffe3ba, ambient: 2.0, intensity: 3.1, exposure: 1.12, glow: 0 },
    midday: { sky: 0x9fc3d2, hemi: 0xeaf4f2, sun: 0xffffff, ambient: 2.15, intensity: 3.7, exposure: 1.25, glow: 0 },
    blue: { sky: 0x344b62, hemi: 0x8399bd, sun: 0x8ba9ee, ambient: 0.95, intensity: 0.85, exposure: 0.92, glow: 0.25 },
    night: { sky: 0x111c2b, hemi: 0x536587, sun: 0x7189bd, ambient: 0.65, intensity: 0.18, exposure: 0.76, glow: 0.85 },
  };
  const preset = presets[name] || presets.golden;
  activeTime = name;
  scene.background.setHex(preset.sky);
  scene.fog.color.setHex(preset.sky);
  hemi.color.setHex(preset.hemi); hemi.intensity = preset.ambient;
  sun.color.setHex(preset.sun); sun.intensity = preset.intensity;
  renderer.toneMappingExposure = preset.exposure;
  if (district) district.group.traverse((object) => {
    if (object.isMesh && object.material && object.material.emissiveMap) object.material.emissiveIntensity = preset.glow;
    if (object.name === 'district-photo') object.material.color.setHex(name === 'night' ? 0x677c9b : name === 'blue' ? 0xb3c4df : 0xffffff);
  });
  document.querySelectorAll('[data-time]').forEach((button) => button.classList.toggle('active', button.dataset.time === name));
}

function setMode(mode) {
  if (mode === currentMode) return;
  const oldMode = currentMode;
  if (oldMode === 'drive') {
    player.x = vehicleRig.position.x - 2.8;
    player.z = vehicleRig.position.z + 1.6;
    player.heading = Math.PI / 2;
  } else if (oldMode === 'cycle') {
    player.x = cycleRig.position.x;
    player.z = cycleRig.position.z;
    player.heading = Math.PI / 2;
  } else if (oldMode === 'fly') {
    player.x = helicopterRig.position.x;
    player.z = helicopterRig.position.z;
    player.y = 0;
    player.heading = Math.PI / 2;
  }
  player.inCar = false;
  player.speed = 0;
  currentMode = mode;
  if (mode === 'drive') {
    if (Math.hypot(player.x - vehicleRig.position.x, player.z - vehicleRig.position.z) > 11) vehicleRig.position.set(player.x, 0, player.z);
    player.x = vehicleRig.position.x; player.z = vehicleRig.position.z; player.inCar = true;
    player.heading = 0;
  } else if (mode === 'cycle') {
    cycleRig.position.set(player.x, 0, player.z);
    player.heading = 0;
  } else if (mode === 'fly') {
    helicopterRig.position.set(player.x, 7, player.z);
    player.y = 7;
    player.heading = 0;
  }
  playerRig.position.set(player.x, mode === 'cycle' ? 0.72 : player.y, player.z);
  playerRig.visible = (mode === 'walk' || mode === 'cycle') && cameraMode !== 2;
  vehicleRig.visible = mode === 'drive' || mode === 'walk';
  cycleRig.visible = mode === 'cycle';
  helicopterRig.visible = mode === 'fly';
  updateModeUI();
  updateMissionUI();
  startEngineAudio();
  showToast(mode === 'walk' ? 'Mode exploration à pied' : mode === 'drive' ? 'Mode conduite · flèches ↑ ↓ / ZQSD' : mode === 'cycle' ? 'Mode vélo · traverse la ville' : 'Mode vol libre · espace pour monter');
}

function updateModeUI() {
  document.querySelectorAll('[data-mode]').forEach((button) => button.classList.toggle('active', button.dataset.mode === currentMode));
  const labels = { walk: 'EXPLORATION À PIED', drive: 'MARSEILLE · VOITURE', cycle: 'MARSEILLE · VÉLO', fly: 'VOL LIBRE' };
  ui.modeLabel.textContent = labels[currentMode];
  drawCityMap(ui.minimap, false);
  if (!ui.mapOverlay.hidden) drawCityMap(ui.fullMap, true);
}

function teleportTo(x, z, name = 'Destination') {
  player.x = THREE.MathUtils.clamp(x, mapBounds.minX + 2, mapBounds.maxX - 2);
  player.z = THREE.MathUtils.clamp(z, mapBounds.minZ + 2, mapBounds.maxZ - 2);
  player.y = currentMode === 'fly' ? Math.max(5, helicopterRig.position.y) : 0;
  player.jumpVelocity = 0; player.jumping = false;
  if (currentMode === 'drive') vehicleRig.position.set(player.x, 0, player.z);
  else if (currentMode === 'cycle') cycleRig.position.set(player.x, 0, player.z);
  else if (currentMode === 'fly') helicopterRig.position.set(player.x, player.y, player.z);
  playerRig.position.set(player.x, player.y, player.z);
  ui.teleportMenu.hidden = true;
  ui.mapOverlay.hidden = true;
  ui.location.textContent = locationForPlayer();
  drawCityMap(ui.minimap, false);
  showToast(`Tu es arrivé à ${name}.`);
}

function toggleMap(open = ui.mapOverlay.hidden) {
  ui.mapOverlay.hidden = !open;
  ui.teleportMenu.hidden = true;
  if (open) drawCityMap(ui.fullMap, true);
}

canvas.addEventListener('pointerdown', (event) => {
  pointerDragging = true;
  pointerX = event.clientX;
  pointerY = event.clientY;
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (!pointerDragging) return;
  const dx = event.clientX - pointerX;
  const dy = event.clientY - pointerY;
  pointerX = event.clientX;
  pointerY = event.clientY;
  cameraYawOffset = THREE.MathUtils.clamp(cameraYawOffset - dx * 0.0045, -2.25, 2.25);
  cameraPitchOffset = THREE.MathUtils.clamp(cameraPitchOffset + dy * 0.0022, -0.22, 0.38);
});
canvas.addEventListener('pointerup', () => { pointerDragging = false; });
canvas.addEventListener('pointercancel', () => { pointerDragging = false; });
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  cameraZoom = THREE.MathUtils.clamp(cameraZoom + Math.sign(event.deltaY) * 0.08, 0.68, 1.85);
}, { passive: false });

function showToast(message) {
  ui.toast.textContent = message;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2200);
}

function showDialog(state, kicker, title, copy, buttonText) {
  dialogState = state;
  ui.kicker.textContent = kicker;
  ui.title.innerHTML = title;
  ui.copy.textContent = copy;
  ui.button.innerHTML = `${buttonText} <span>→</span>`;
  ui.overlay.classList.remove('hidden');
}

function beginMission() {
  paused = false;
  active = true;
  ui.overlay.classList.add('hidden');
  keyState.clear();
  clock.getDelta();
  startEngineAudio();
}

function togglePause() {
  if (!active || finished) return;
  paused = !paused;
  if (paused) {
    showDialog('pause', 'PAUSE', 'On reprend<br /><em>la route ?</em>', 'La piste est toujours là. Reprends quand tu es prêt.', 'Reprendre');
  } else {
    ui.overlay.classList.add('hidden');
    keyState.clear();
    clock.getDelta();
  }
}

function completeMission() {
  if (!active) return;
  active = false;
  score += 100;
  ui.score.textContent = String(score).padStart(4, '0');
  const completed = missions[missionIndex];
  if (missionIndex === missions.length - 1) {
    finished = true;
    ui.progressText.textContent = `${missions.length} / ${missions.length}`;
    ui.progressFill.style.width = '100%';
    showDialog('complete', 'MISSION ACCOMPLIE · +100 POINTS', 'Retrouvé<br /><em>à Marseille</em>', `${completed.clue} Tu as terminé cette première aventure.`, 'Rejouer l’aventure');
    return;
  }
  missionIndex += 1;
  loadDistrict(missionIndex);
  showDialog('between', 'MISSION ACCOMPLIE · +100 POINTS', 'Une nouvelle<br /><em>piste s’ouvre</em>', completed.clue, 'Continuer');
}

ui.button.addEventListener('click', () => {
  if (dialogState === 'complete') {
    missionIndex = 0;
    score = 0;
    finished = false;
    loadDistrict(0);
    beginMission();
    return;
  }
  if (dialogState === 'pause') {
    paused = false;
    ui.overlay.classList.add('hidden');
    keyState.clear();
    clock.getDelta();
    return;
  }
  beginMission();
});

document.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => setMode(button.dataset.mode)));
document.querySelectorAll('[data-time]').forEach((button) => button.addEventListener('click', () => setTimeOfDay(button.dataset.time)));

document.querySelectorAll('[data-x][data-z]').forEach((button) => button.addEventListener('click', () => {
  teleportTo(Number(button.dataset.x), Number(button.dataset.z), button.querySelector('span')?.firstChild?.textContent?.trim() || 'ta destination');
}));

document.querySelector('#teleport-toggle').addEventListener('click', () => {
  ui.teleportMenu.hidden = !ui.teleportMenu.hidden;
  ui.mapOverlay.hidden = true;
});
document.querySelector('#teleport-close').addEventListener('click', () => { ui.teleportMenu.hidden = true; });
document.querySelector('#map-toggle').addEventListener('click', () => toggleMap());
document.querySelector('#minimap-open').addEventListener('click', () => toggleMap(true));
document.querySelector('#map-close').addEventListener('click', () => toggleMap(false));
document.querySelector('#full-map').addEventListener('click', (event) => {
  const bounds = event.currentTarget.getBoundingClientRect();
  const nx = (event.clientX - bounds.left) / bounds.width;
  const nz = (event.clientY - bounds.top) / bounds.height;
  const x = mapBounds.minX + nx * (mapBounds.maxX - mapBounds.minX);
  const z = mapBounds.minZ + nz * (mapBounds.maxZ - mapBounds.minZ);
  teleportTo(x, z, 'ce point de la carte');
});

document.querySelector('#hud-toggle').addEventListener('click', () => {
  hudHidden = !hudHidden;
  ui.shell.classList.toggle('hud-hidden', hudHidden);
});
document.querySelector('#sound-toggle').addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  if (soundEnabled) startEngineAudio();
  if (audioContext && engineGain) engineGain.gain.setTargetAtTime(soundEnabled && currentMode === 'drive' ? 0.035 : 0, audioContext.currentTime, 0.12);
  document.querySelector('#sound-toggle').textContent = soundEnabled ? '♫' : '×';
  showToast(soundEnabled ? 'Son activé' : 'Son coupé');
});

function changeCamera(step = 1) {
  cameraMode = (cameraMode + step + cameraModes.length) % cameraModes.length;
  cameraYawOffset = 0; cameraPitchOffset = 0; cameraZoom = 1;
  ui.cameraName.innerHTML = `${cameraModes[cameraMode].name} <kbd>V</kbd>`;
  playerRig.visible = (currentMode === 'walk' || currentMode === 'cycle') && cameraMode !== 2;
}
document.querySelector('#camera-prev').addEventListener('click', () => changeCamera(-1));
document.querySelector('#camera-next').addEventListener('click', () => changeCamera(1));
ui.cameraName.addEventListener('click', () => changeCamera(1));

function keyCode(event) { return event.key.toLowerCase(); }
function isRight(key) { return key === 'arrowright' || key === 'd'; }
function isLeft(key) { return key === 'arrowleft' || key === 'q'; }
function isUp(key) { return key === 'arrowup' || key === 'z'; }
function isDown(key) { return key === 'arrowdown' || key === 's'; }

function interactVehicle() {
  if (currentMode === 'drive') { setMode('walk'); return; }
  const dx = player.x - vehicleRig.position.x;
  const dz = player.z - vehicleRig.position.z;
  if (Math.hypot(dx, dz) > 6) {
    showToast('Approche-toi de la voiture pour monter.');
    return;
  }
  setMode('drive');
}

window.addEventListener('keydown', (event) => {
  const key = keyCode(event);
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(key)) event.preventDefault();
  if (key === 'escape') {
    if (!ui.mapOverlay.hidden) toggleMap(false);
    else if (!ui.teleportMenu.hidden) ui.teleportMenu.hidden = true;
    else togglePause();
    return;
  }
  if (key === 'p' && !event.repeat) { togglePause(); return; }
  if (key === 'm' && !event.repeat) { toggleMap(); return; }
  if (key === 'v' && !event.repeat) { changeCamera(1); return; }
  if (key === 'h' && !event.repeat) { hudHidden = !hudHidden; ui.shell.classList.toggle('hud-hidden', hudHidden); return; }
  if (['1', '2', '3', '4'].includes(key) && !event.repeat) { setMode(['walk', 'drive', 'cycle', 'fly'][Number(key) - 1]); return; }
  if (key === 'e' && !event.repeat && active) { interactVehicle(); return; }
  if ((key === ' ' || key === 'spacebar') && !event.repeat && active && currentMode === 'walk' && !player.jumping) {
    player.jumpVelocity = 8.8;
    player.jumping = true;
  }
  if (key === 'enter' && !active && !finished && dialogState === 'intro') beginMission();
  keyState.add(key);
});
window.addEventListener('keyup', (event) => keyState.delete(keyCode(event)));
window.addEventListener('blur', () => keyState.clear());

function updatePlayer(dt) {
  const right = [...keyState].some(isRight);
  const left = [...keyState].some(isLeft);
  const up = [...keyState].some(isUp);
  const down = [...keyState].some(isDown);
  const forward = Number(up) - Number(down);
  const lateral = Number(right) - Number(left);

  if (currentMode === 'drive') {
    if (forward > 0) player.speed = Math.min(20, player.speed + 19 * dt);
    else if (forward < 0) player.speed = Math.max(-5, player.speed - 24 * dt);
    else player.speed = THREE.MathUtils.damp(player.speed, 0, 0.74, dt);
    player.heading += lateral * Math.sign(player.speed || 1) * 1.35 * dt;
    const nextX = THREE.MathUtils.clamp(vehicleRig.position.x + Math.cos(player.heading) * player.speed * dt, mapBounds.minX, mapBounds.maxX);
    const nextZ = THREE.MathUtils.clamp(vehicleRig.position.z + Math.sin(player.heading) * player.speed * dt, mapBounds.minZ, mapBounds.maxZ);
    const hit = obstacleData.find((obstacle) => Math.hypot(nextX - obstacle.x, nextZ - obstacle.z) < 2.7);
    if ((hit || collidesBuilding(nextX, nextZ, 1.1)) && player.speed > 0) {
      player.speed = 0;
      interactionCooldown -= dt;
      if (interactionCooldown <= 0) { showToast(hit ? 'Obstacle devant toi — contourne-le avec Q ou D.' : 'Fin de rue — tourne avec Q ou D.'); interactionCooldown = 2.2; }
    } else vehicleRig.position.set(nextX, 0, nextZ);
    player.x = vehicleRig.position.x; player.z = vehicleRig.position.z;
    vehicleRig.rotation.y = -player.heading;
    carWheels.forEach((wheel) => wheel.rotateZ(-player.speed * dt * 1.7));
  } else if (currentMode === 'cycle') {
    if (forward > 0) player.speed = Math.min(11, player.speed + 8 * dt);
    else if (forward < 0) player.speed = Math.max(0, player.speed - 14 * dt);
    else player.speed = THREE.MathUtils.damp(player.speed, 0, 1.1, dt);
    player.heading += lateral * Math.sign(player.speed || 1) * 1.65 * dt;
    const cycleX = THREE.MathUtils.clamp(cycleRig.position.x + Math.cos(player.heading) * player.speed * dt, mapBounds.minX, mapBounds.maxX);
    const cycleZ = THREE.MathUtils.clamp(cycleRig.position.z + Math.sin(player.heading) * player.speed * dt, mapBounds.minZ, mapBounds.maxZ);
    if (!collidesBuilding(cycleX, cycleZ, 0.85)) cycleRig.position.set(cycleX, 0, cycleZ);
    else player.speed = 0;
    cycleRig.rotation.y = -player.heading;
    cycleWheels.forEach((wheel) => wheel.rotateZ(-player.speed * dt * 1.8));
    player.x = cycleRig.position.x; player.z = cycleRig.position.z;
    playerRig.position.set(player.x, 0.72, player.z);
    playerRig.rotation.y = -player.heading + Math.PI / 2;
    player.walkTime += player.speed * dt * 0.8;
  } else if (currentMode === 'fly') {
    const flySpeed = 20;
    helicopterRig.position.x = THREE.MathUtils.clamp(helicopterRig.position.x + forward * flySpeed * dt, mapBounds.minX, mapBounds.maxX);
    helicopterRig.position.z = THREE.MathUtils.clamp(helicopterRig.position.z + lateral * flySpeed * dt, mapBounds.minZ, mapBounds.maxZ);
    const rise = Number(keyState.has(' ')) - Number(keyState.has('shift'));
    helicopterRig.position.y = THREE.MathUtils.clamp(helicopterRig.position.y + rise * 12 * dt, 4, 50);
    helicopterRig.rotation.y = lateral === 0 ? helicopterRig.rotation.y : THREE.MathUtils.damp(helicopterRig.rotation.y, -lateral * 0.12, 3, dt);
    rotorBlades.forEach((blade) => { blade.rotation.y += dt * 15; });
    player.x = helicopterRig.position.x; player.z = helicopterRig.position.z; player.y = helicopterRig.position.y;
    player.speed = Math.hypot(forward, lateral, rise) * flySpeed;
  } else {
    const speed = 5.8;
    let dx = forward * speed * dt;
    let dz = lateral * speed * dt;
    const length = Math.hypot(dx, dz);
    if (length > speed * dt) { dx *= speed * dt / length; dz *= speed * dt / length; }
    let nextX = THREE.MathUtils.clamp(player.x + dx, mapBounds.minX, mapBounds.maxX);
    let nextZ = THREE.MathUtils.clamp(player.z + dz, mapBounds.minZ, mapBounds.maxZ);
    if (collidesBuilding(nextX, nextZ, 0.62)) {
      if (!collidesBuilding(nextX, player.z, 0.62)) nextZ = player.z;
      else if (!collidesBuilding(player.x, nextZ, 0.62)) nextX = player.x;
      else { nextX = player.x; nextZ = player.z; }
    }
    const hit = obstacleData.find((obstacle) => Math.hypot(nextX - obstacle.x, nextZ - obstacle.z) < 1.6 && player.y < 1.25);
    if (hit && forward > 0) {
      player.x = hit.x - 1.7;
      interactionCooldown -= dt;
      if (interactionCooldown <= 0) { showToast('Obstacle sur la route — saute avec ESPACE.'); interactionCooldown = 1.8; }
    } else { player.x = nextX; player.z = nextZ; }
    if (player.jumping) {
      player.y += player.jumpVelocity * dt;
      player.jumpVelocity -= 18.5 * dt;
      if (player.y <= 0) { player.y = 0; player.jumpVelocity = 0; player.jumping = false; }
    }
    if (forward || lateral) {
      const yaw = Math.atan2(dx, dz);
      player.heading = THREE.MathUtils.damp(player.heading, yaw, 12, dt);
    }
    player.walkTime += (Math.abs(forward) + Math.abs(lateral)) * dt * 8;
    playerVisual.rotation.y = player.heading;
    characterLimbs.forEach(({ mesh, phase }) => {
      const swing = forward || lateral ? Math.sin(player.walkTime + phase) * 0.62 : 0;
      mesh.rotation.x = THREE.MathUtils.damp(mesh.rotation.x, swing, 10, dt);
    });
    playerRig.position.set(player.x, player.y, player.z);
    player.speed = (forward || lateral) ? speed : 0;
  }

  trafficCars.forEach((traffic) => {
    traffic.group.position.x += traffic.speed * traffic.direction * dt;
    if (traffic.direction > 0 && traffic.group.position.x > 150) traffic.group.position.x = -35;
    if (traffic.direction < 0 && traffic.group.position.x < -35) traffic.group.position.x = 150;
  });
  pedestrians.forEach((ped) => {
    ped.group.position.x = ped.originX + Math.sin(gameTime * ped.speed + ped.phase) * 1.4;
    ped.legs.forEach(({ mesh, phase }) => { mesh.rotation.x = Math.sin(gameTime * 3 + ped.phase + phase) * 0.18; });
  });

  for (const clue of clueObjects) {
    if (clue.found) continue;
    if (Math.hypot(player.x - clue.x, player.z - clue.z) < (currentMode === 'drive' ? 2.7 : 2.15)) {
      clue.found = true;
      clue.group.visible = false;
      score += 25;
      ui.score.textContent = String(score).padStart(4, '0');
      showToast('Indice récupéré · +25 points');
    }
  }

  if (player.x > missionEndX - 2.1 && Math.abs(player.z) < 6.8) completeMission();
  ui.speed.textContent = String(Math.round(Math.abs(player.speed) * 3.6));
  ui.speedFill.style.width = `${Math.min(100, Math.abs(player.speed) / 20 * 100)}%`;
  ui.altitude.textContent = currentMode === 'fly' ? String(Math.round(player.y)) : '0';
  ui.location.textContent = locationForPlayer();
  if (audioContext && engineGain && soundEnabled) {
    engineOscillator.frequency.setTargetAtTime(42 + Math.abs(player.speed) * 6, audioContext.currentTime, 0.08);
    engineGain.gain.setTargetAtTime(currentMode === 'drive' ? 0.015 + Math.abs(player.speed) * 0.0012 : currentMode === 'fly' ? 0.012 : 0, audioContext.currentTime, 0.14);
  }
  if (++frameCounter % 6 === 0) drawCityMap(ui.minimap, false);
  if (!ui.mapOverlay.hidden && frameCounter % 12 === 0) drawCityMap(ui.fullMap, true);
}

function updateCamera(dt) {
  const mode = cameraModes[cameraMode];
  const heading = player.heading + cameraYawOffset;
  let forwardX; let forwardZ;
  if (currentMode === 'drive' || currentMode === 'cycle' || currentMode === 'fly') { forwardX = Math.cos(heading); forwardZ = Math.sin(heading); }
  else { forwardX = Math.sin(heading); forwardZ = Math.cos(heading); }
  const sideX = forwardZ;
  const sideZ = -forwardX;
  const back = mode.back * cameraZoom;
  const side = (cameraMode === 2 || cameraMode === 3 ? 0 : 5.4) * cameraZoom;
  const desired = new THREE.Vector3(
    player.x - forwardX * back + sideX * side,
    Math.max(1.4, player.y + mode.height * cameraZoom + cameraPitchOffset * 15),
    player.z - forwardZ * back + sideZ * side,
  );
  const look = new THREE.Vector3(player.x + forwardX * mode.ahead, player.y + (cameraMode === 3 ? 0 : 1.55) - cameraPitchOffset * 8, player.z + forwardZ * mode.ahead);
  if (currentMode === 'fly' && cameraMode !== 2) { desired.y = helicopterRig.position.y + mode.height * 0.4 * cameraZoom + cameraPitchOffset * 15; }
  sun.position.set(player.x - 22, 35, player.z + 27);
  sun.target.position.set(player.x + 10, 0, player.z - 4);
  sun.target.updateMatrixWorld();
  camera.position.lerp(desired, 1 - Math.exp(-4.5 * dt));
  camera.lookAt(look);
}

function updateScene(dt) {
  if (district) {
    district.goal.ring.rotation.z += dt * 0.72;
    district.goal.beacon.rotation.y += dt * 0.9;
    district.goal.beam.material.opacity = 0.1 + (Math.sin(gameTime * 2.3) + 1) * 0.035;
  }
  for (const clue of clueObjects) {
    if (!clue.found) {
      clue.group.children[0].position.y = 1.4 + Math.sin(gameTime * 2.4 + clue.x) * 0.14;
      clue.group.children[0].rotation.y += dt * 0.8;
    }
  }
  if (currentMode === 'walk' && !player.jumping) playerRig.position.y = Math.max(0, Math.sin(player.walkTime * 2) * 0.025);
  updateCamera(dt);
}

function render() {
  requestAnimationFrame(render);
  const dt = Math.min(clock.getDelta(), 0.045);
  gameTime += dt;
  if (active && !paused) updatePlayer(dt);
  updateScene(dt);
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

loadDistrict(0);
ui.score.textContent = '0000';
render();
