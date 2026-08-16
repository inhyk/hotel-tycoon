import * as THREE from 'three';
import './style.css';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#scene');

const ROOM_TYPES = [
  { id: 'standard', icon: '▤', name: '스탠다드 룸', copy: '아늑한 첫 객실 · 최대 2명', cost: 350, capacity: 2, income: 18, happiness: 1, xp: 35 },
  { id: 'deluxe', icon: '♢', name: '디럭스 룸', copy: '넓은 발코니와 포근한 침대', cost: 550, capacity: 3, income: 30, happiness: 2, xp: 45 },
  { id: 'cafe', icon: '☕', name: '가든 카페', copy: '정원에서 즐기는 향긋한 커피', cost: 800, capacity: 2, income: 38, happiness: 8, xp: 55 },
  { id: 'breakfast', icon: '◒', name: '조식 레스토랑', copy: '신선한 아침 메뉴와 오픈 키친', cost: 950, capacity: 3, income: 46, happiness: 6, xp: 60 },
  { id: 'suite', icon: '◇', name: '테라스 스위트', copy: '탁 트인 전망의 프리미엄 객실', cost: 1100, capacity: 4, income: 62, happiness: 4, xp: 70 },
  { id: 'spa', icon: '≈', name: '루프탑 스파', copy: '휴식의 품격을 한 단계 높입니다', cost: 1450, capacity: 3, income: 78, happiness: 10, xp: 85 },
  { id: 'villa', icon: '⌂', name: '가든 빌라', copy: '독립 정원을 갖춘 가족형 별채', cost: 1750, capacity: 5, income: 92, happiness: 8, xp: 95 },
  { id: 'fitness', icon: '＋', name: '웰니스 센터', copy: '운동과 휴식을 위한 유리 온실', cost: 1900, capacity: 4, income: 104, happiness: 9, xp: 105 },
  { id: 'ballroom', icon: '✦', name: '그랜드 볼룸', copy: '연회와 이벤트를 여는 대형 홀', cost: 2300, capacity: 6, income: 128, happiness: 7, xp: 120 },
  { id: 'poolhouse', icon: '≋', name: '인피니티 풀', copy: '리조트의 풍경을 완성하는 수영장', cost: 2700, capacity: 5, income: 152, happiness: 14, xp: 135 },
  { id: 'skybar', icon: '▲', name: '스카이 라운지', copy: '야경과 음악을 즐기는 루프탑 바', cost: 3300, capacity: 7, income: 188, happiness: 12, xp: 155 },
  { id: 'penthouse', icon: '♛', name: '펜트하우스', copy: '라 파우즈를 완성하는 최고급 객실', cost: 4200, capacity: 8, income: 245, happiness: 15, xp: 190 },
];

const CAMPAIGNS = [
  { id: 'social', name: 'SNS 감성 여행', copy: '30초 동안 체크인 속도가 빨라지고 객실 수익이 1.5배가 됩니다.', cost: 180, boost: 1.5 },
  { id: 'weekend', name: '주말의 작은 사치', copy: '30초 동안 호텔 만족도가 12% 오르고 만실에 가까워집니다.', cost: 320, boost: 1.8 },
];

const defaultState = {
  cash: 1250,
  guests: 0,
  happiness: 72,
  xp: 0,
  level: 1,
  day: 1,
  minute: 480,
  built: [],
  upgrades: {},
  earned: 0,
  questStage: 0,
  campaignEnd: 0,
  campaignBoost: 1,
  paused: false,
  sound: true,
  claimedGoals: [],
};

let state = loadState();
let activeMode = 'build';
let started = false;
let gameAccumulator = 0;
let incomeAccumulator = 0;
let guestAccumulator = 0;
let saveAccumulator = 0;
let audioContext;

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem('la-pause-save'));
    if (!saved) return { ...defaultState };
    return { ...defaultState, ...saved, paused: false, campaignEnd: 0, campaignBoost: 1 };
  } catch {
    return { ...defaultState };
  }
}

function saveState() {
  localStorage.setItem('la-pause-save', JSON.stringify(state));
}

function formatMoney(value) {
  return Math.max(0, Math.floor(value)).toLocaleString('ko-KR');
}

function getRoom(typeId) {
  return ROOM_TYPES.find((room) => room.id === typeId);
}

function getCapacity() {
  return state.built.reduce((sum, id) => sum + getRoom(id).capacity, 0);
}

function getBaseIncome() {
  return state.built.reduce((sum, id) => {
        const room = getRoom(id);
    return sum + room.income * (state.upgrades[id] || 1);
  }, 0);
}

function currentBoost() {
  if (Date.now() < state.campaignEnd) return state.campaignBoost;
  state.campaignBoost = 1;
  return 1;
}

// ----- Three-dimensional hotel scene -----

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe9e4d8);
scene.fog = new THREE.Fog(0xe9e4d8, 31, 58);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const camera = new THREE.OrthographicCamera(-15, 15, 10, -10, 0.1, 100);
let cameraAngle = Math.PI * 0.23;
let cameraHeight = 17;
let cameraDistance = 26;
let cameraZoom = 1;
const cameraTarget = new THREE.Vector3(0, 2.1, 0);

function updateCamera() {
  camera.position.set(
    Math.sin(cameraAngle) * cameraDistance,
    cameraHeight,
    Math.cos(cameraAngle) * cameraDistance,
  );
  camera.lookAt(cameraTarget);
  camera.zoom = cameraZoom;
  camera.updateProjectionMatrix();
}
updateCamera();

function fitGrowingHotel() {
  const counts = ROOM_TYPES.map((room) => state.built.filter((id) => id === room.id).length);
  const tallestStack = Math.max(1, ...counts);
  const hasExpansion = counts.some((count) => count > 1);
  const extraFloors = Math.max(0, tallestStack - 2);
  cameraTarget.y = 2.1 + extraFloors * 1.25;
  cameraHeight = 17 + extraFloors * 1.15;
  cameraDistance = 26 + extraFloors * .65;
  cameraZoom = hasExpansion ? Math.max(.4, .78 / (1 + extraFloors * .1)) : 1;
  updateCamera();
}

scene.add(new THREE.HemisphereLight(0xfff7df, 0x71877a, 2.4));
const sun = new THREE.DirectionalLight(0xffe4bd, 4.2);
sun.position.set(-12, 22, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -22;
sun.shadow.camera.right = 22;
sun.shadow.camera.top = 22;
sun.shadow.camera.bottom = -22;
sun.shadow.bias = -0.0005;
scene.add(sun);

const palette = {
  wall: new THREE.MeshStandardMaterial({ color: 0xf1e6d2, roughness: 0.88 }),
  wallLight: new THREE.MeshStandardMaterial({ color: 0xf8efe0, roughness: 0.9 }),
  green: new THREE.MeshStandardMaterial({ color: 0x315f4c, roughness: 0.75 }),
  darkGreen: new THREE.MeshStandardMaterial({ color: 0x203e33, roughness: 0.8 }),
  coral: new THREE.MeshStandardMaterial({ color: 0xcf725d, roughness: 0.76 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x9b6d45, roughness: 0.85 }),
  darkWood: new THREE.MeshStandardMaterial({ color: 0x5e4332, roughness: 0.9 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x4e6257, roughness: 0.87 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xc6bcaa, roughness: 1 }),
  path: new THREE.MeshStandardMaterial({ color: 0xd8ccba, roughness: 1 }),
  soil: new THREE.MeshStandardMaterial({ color: 0x92725a, roughness: 1 }),
  grass: new THREE.MeshStandardMaterial({ color: 0x7c9678, roughness: 1 }),
  grassLight: new THREE.MeshStandardMaterial({ color: 0x93a887, roughness: 1 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x8dafaa, metalness: 0, roughness: 0.16, transmission: 0.15, transparent: true, opacity: 0.78 }),
  water: new THREE.MeshPhysicalMaterial({ color: 0x6ab4b5, roughness: 0.12, transmission: 0.1, transparent: true, opacity: 0.84 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc59b51, metalness: 0.15, roughness: 0.6 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf8f4e9, roughness: 0.7 }),
};

function mesh(geometry, material, position, shadows = true) {
  const item = new THREE.Mesh(geometry, material);
  if (position) item.position.set(...position);
  item.castShadow = shadows;
  item.receiveShadow = shadows;
  return item;
}

function box(width, height, depth, material, position, radius = 0) {
  if (radius <= 0) return mesh(new THREE.BoxGeometry(width, height, depth), material, position);
  const shape = new THREE.Shape();
  const x = -width / 2, y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geometry.center();
  return mesh(geometry, material, position);
}

const world = new THREE.Group();
scene.add(world);

// Island and grounds.
const island = mesh(new THREE.CylinderGeometry(21, 21.7, 1.2, 8), palette.stone, [0, -0.72, 0]);
island.rotation.y = Math.PI / 8;
world.add(island);
const lawn = mesh(new THREE.CylinderGeometry(20.7, 20.8, .45, 8), palette.grassLight, [0, 0, 0]);
lawn.rotation.y = Math.PI / 8;
world.add(lawn);

// Curved-looking layered entry road.
world.add(box(5.4, .12, 14.8, palette.path, [0, .29, 8.2]));
for (let i = -2; i <= 2; i += 1) {
  const stone = box(.8, .08, .28, palette.stone, [i * 1.05, .39, 5.9 + Math.sin(i) * .15]);
  stone.rotation.y = Math.sin(i) * .1;
  world.add(stone);
}

const hotel = new THREE.Group();
world.add(hotel);
const buildPads = [];
const builtGroups = new Map();

function makeWindow(parent, x, y, z, width = .82, height = 1.05, side = 'front') {
  const frame = box(width + .13, height + .13, .09, palette.green, [x, y, z]);
  const pane = box(width, height, .12, palette.glass, [x, y, z + (side === 'front' ? .035 : 0)]);
  parent.add(frame, pane);
  const mullion = box(.045, height, .16, palette.green, [x, y, z + .07]);
  parent.add(mullion);
}

function makePlanter(parent, x, y, z, scale = 1) {
  const pot = mesh(new THREE.CylinderGeometry(.24 * scale, .31 * scale, .42 * scale, 6), palette.coral, [x, y + .21 * scale, z]);
  parent.add(pot);
  const crown = mesh(new THREE.IcosahedronGeometry(.38 * scale, 1), palette.green, [x, y + .62 * scale, z]);
  crown.scale.set(1, 1.25, 1);
  parent.add(crown);
}

function makeLamp(parent, x, z) {
  const pole = mesh(new THREE.CylinderGeometry(.045, .06, 1.7, 8), palette.darkGreen, [x, 1.15, z]);
  const head = mesh(new THREE.SphereGeometry(.16, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffd997, emissive: 0xd28d3f, emissiveIntensity: .8 }), [x, 1.98, z]);
  parent.add(pole, head);
}

function makeTree(parent, x, z, scale = 1) {
  const trunk = mesh(new THREE.CylinderGeometry(.13 * scale, .19 * scale, 1.35 * scale, 7), palette.wood, [x, .8 * scale, z]);
  const crownMat = Math.random() > .45 ? palette.green : palette.grass;
  const crown = mesh(new THREE.IcosahedronGeometry(.72 * scale, 1), crownMat, [x, 1.85 * scale, z]);
  crown.scale.set(.9, 1.2, .9);
  parent.add(trunk, crown);
}

[
  [-14, 3, 1.4], [-12, 1, 1.1], [14, 2, 1.35], [13, -1, 1.05],
  [-12, 8, 1.15], [11.5, 8, 1.2], [-8.5, -8, 1.25], [6.5, -11, 1.4],
  [-14, -5, .9], [14, 5, .95],
].forEach(([x, z, s]) => makeTree(world, x, z, s));
[-2.4, 2.4].forEach((x) => makeLamp(world, x, 6));

// Pool and leisure deck.
world.add(box(5.6, .24, 3.3, palette.white, [9.2, .38, -3.8], .35));
const pool = box(4.9, .26, 2.6, palette.water, [9.2, .52, -3.8], .3);
world.add(pool);
for (let i = 0; i < 3; i += 1) {
  const chair = new THREE.Group();
  chair.add(box(1.2, .12, .45, palette.white, [0, .15, 0]));
  const back = box(.12, .65, .45, palette.white, [-.52, .48, 0]);
  back.rotation.z = -.25;
  chair.add(back);
  chair.position.set(6.6 + i * 1.35, .42, -6.15);
  world.add(chair);
}

// Lobby — the permanent heart of the hotel.
function createLobby() {
  const group = new THREE.Group();
  group.add(box(6.4, 2.8, 4.2, palette.wall, [0, 1.7, 0], .18));
  group.add(box(6.7, .24, 4.45, palette.green, [0, 3.13, 0], .08));
  const entrance = box(1.65, 2.18, .13, palette.glass, [0, 1.34, 2.13]);
  group.add(entrance);
  group.add(box(.08, 2.18, .18, palette.gold, [0, 1.34, 2.21]));
  group.add(box(2.45, .18, .85, palette.coral, [0, 2.66, 2.48], .08));
  group.add(box(.12, .5, .12, palette.darkWood, [-1, 2.35, 2.3]));
  group.add(box(.12, .5, .12, palette.darkWood, [1, 2.35, 2.3]));
  [-2.15, 2.15].forEach((x) => makeWindow(group, x, 1.7, 2.13, 1.25, 1.08));
  makePlanter(group, -1.38, .3, 2.55, .8);
  makePlanter(group, 1.38, .3, 2.55, .8);
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  const context = signCanvas.getContext('2d');
  context.fillStyle = '#315f4c';
  context.fillRect(0, 0, 512, 128);
  context.fillStyle = '#f7efdf';
  context.font = '54px Georgia';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('LA PAUSE', 256, 68);
  const texture = new THREE.CanvasTexture(signCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sign = mesh(new THREE.PlaneGeometry(2.7, .67), new THREE.MeshBasicMaterial({ map: texture }), [0, 3.58, 2.05], false);
  group.add(sign);
  return group;
}
hotel.add(createLobby());

const slots = {
  standard: { pos: [-5.15, 1.68, 0], size: [3.8, 2.75, 4.05], floor: 0 },
  deluxe: { pos: [5.15, 1.68, 0], size: [3.8, 2.75, 4.05], floor: 0 },
  cafe: { pos: [-5.15, 1.54, -4.12], size: [3.8, 2.5, 3.6], floor: 0 },
  breakfast: { pos: [5.15, 1.54, -4.12], size: [3.8, 2.5, 3.6], floor: 0 },
  suite: { pos: [-2.25, 4.66, 0], size: [4.35, 2.7, 4.05], floor: 1 },
  spa: { pos: [2.25, 4.66, 0], size: [4.35, 2.7, 4.05], floor: 1 },
  villa: { pos: [-10.4, 1.58, -2.8], size: [4.4, 2.55, 3.75], floor: 0 },
  fitness: { pos: [-10.3, 1.63, 3.35], size: [4.5, 2.65, 3.8], floor: 0 },
  ballroom: { pos: [10.25, 1.76, 2.35], size: [4.8, 2.9, 4.15], floor: 0 },
  poolhouse: { pos: [10.25, 1.48, -7.1], size: [4.9, 2.35, 3.65], floor: 0 },
  skybar: { pos: [10.25, 4.72, 2.35], size: [4.8, 2.65, 4.15], floor: 1 },
  penthouse: { pos: [0, 7.62, 0], size: [5.7, 2.68, 3.9], floor: 2 },
};

function getRoomCount(roomId) {
  return state.built.filter((id) => id === roomId).length;
}

function getInstanceSlot(roomId, occurrence) {
  const base = slots[roomId];
  if (occurrence === 0) return base;
  const expansionSites = [
    [-15, -8], [-9, -13], [-3, -15], [3, -15], [9, -13], [15, -8],
    [-15, 7], [-10, 12], [-5, 15], [5, 15], [10, 12], [15, 7],
  ];
  const typeIndex = ROOM_TYPES.findIndex((room) => room.id === roomId);
  const [x, z] = expansionSites[typeIndex];
  const towerFloor = occurrence - 1;
  return {
    ...base,
    pos: [x, .32 + base.size[1] / 2 + towerFloor * (base.size[1] + .24), z],
    floor: towerFloor,
  };
}

function addBalcony(parent, x, y, z, width) {
  parent.add(box(width, .12, .85, palette.stone, [x, y, z + .4]));
  const railMaterial = palette.darkGreen;
  parent.add(box(width, .07, .07, railMaterial, [x, y + .62, z + .81]));
  for (let i = -width / 2 + .15; i <= width / 2; i += .42) {
    parent.add(box(.035, .62, .035, railMaterial, [x + i, y + .31, z + .81]));
  }
}

function createRoomModule(room, occurrence = 0) {
  const slot = getInstanceSlot(room.id, occurrence);
  const [width, height, depth] = slot.size;
  const group = new THREE.Group();
  group.position.set(...slot.pos);
  const accent = ['deluxe', 'spa', 'fitness', 'poolhouse'].includes(room.id) ? palette.green : ['cafe', 'breakfast', 'ballroom'].includes(room.id) ? palette.coral : palette.wallLight;
  const body = box(width, height, depth, palette.wallLight, [0, 0, 0], .14);
  group.add(body);
  group.add(box(width + .18, .19, depth + .18, accent, [0, height / 2 + .08, 0]));

  if (room.id === 'cafe' || room.id === 'breakfast') {
    group.add(box(width - .5, 1.5, .12, palette.glass, [0, -.28, depth / 2 + .04]));
    const awningMaterial = room.id === 'breakfast' ? palette.gold : palette.coral;
    const awning = box(width - .25, .15, .78, awningMaterial, [0, .68, depth / 2 + .38], .06);
    awning.rotation.x = -.08;
    group.add(awning);
    [-1.25, 0, 1.25].forEach((x) => {
      const table = mesh(new THREE.CylinderGeometry(.34, .34, .08, 16), palette.wood, [x, -height / 2 + .48, depth / 2 + 1.05]);
      const leg = mesh(new THREE.CylinderGeometry(.04, .05, .42, 8), palette.darkWood, [x, -height / 2 + .25, depth / 2 + 1.05]);
      group.add(table, leg);
    });
  } else if (room.id === 'spa' || room.id === 'poolhouse') {
    [-1.25, 0, 1.25].forEach((x) => makeWindow(group, x, .12, depth / 2 + .03, .82, 1.15));
    const spaPool = box(width - .9, .23, depth - 1.15, palette.water, [0, height / 2 + .27, 0], .25);
    group.add(spaPool);
    makePlanter(group, -width / 2 + .28, height / 2 + .2, -depth / 2 + .3, .65);
    makePlanter(group, width / 2 - .28, height / 2 + .2, -depth / 2 + .3, .65);
  } else if (room.id === 'penthouse' || room.id === 'skybar') {
    [-1.75, 0, 1.75].forEach((x) => makeWindow(group, x, .05, depth / 2 + .03, 1.1, 1.25));
    addBalcony(group, 0, -.7, depth / 2 + .05, width - .35);
    group.add(box(width - 2, .16, 2.1, palette.green, [0, height / 2 + .2, 0]));
    group.add(box(.13, 1.4, .13, palette.green, [-width / 2 + .55, height / 2 + .85, -.82]));
    group.add(box(.13, 1.4, .13, palette.green, [width / 2 - .55, height / 2 + .85, -.82]));
  } else if (room.id === 'fitness') {
    [-1.45, -.48, .48, 1.45].forEach((x) => makeWindow(group, x, 0, depth / 2 + .03, .78, 1.55));
    group.add(box(width - .55, .16, .8, palette.green, [0, height / 2 + .16, depth / 2 - .2]));
  } else if (room.id === 'ballroom') {
    [-1.55, -.52, .52, 1.55].forEach((x) => makeWindow(group, x, .08, depth / 2 + .03, .72, 1.45));
    group.add(box(width - .35, .22, .7, palette.coral, [0, height / 2 + .12, depth / 2 + .25], .08));
  } else if (room.id === 'villa') {
    [-1.15, 1.15].forEach((x) => makeWindow(group, x, .08, depth / 2 + .03, 1.15, 1.18));
    group.add(box(1.05, 2, .14, palette.darkGreen, [0, -.28, depth / 2 + .08]));
    [-1.65, 1.65].forEach((x) => makePlanter(group, x, -height / 2, depth / 2 + .58, .75));
  } else {
    const count = width > 4 ? 3 : 2;
    for (let i = 0; i < count; i += 1) {
      const x = count === 2 ? (i === 0 ? -.95 : .95) : -1.3 + i * 1.3;
      makeWindow(group, x, .12, depth / 2 + .03, .92, 1.15);
    }
    if (room.id === 'deluxe' || room.id === 'suite') addBalcony(group, 0, -.68, depth / 2 + .03, width - .38);
  }

  group.scale.set(.01, .01, .01);
  group.userData.targetScale = 1;
  group.userData.building = true;
  return group;
}

function createBuildPad(room) {
  const slot = getInstanceSlot(room.id, getRoomCount(room.id));
  const geometry = new THREE.BoxGeometry(slot.size[0] * .9, .12, slot.size[2] * .88);
  const material = new THREE.MeshStandardMaterial({ color: 0xe6c778, transparent: true, opacity: .2, emissive: 0xd8a943, emissiveIntensity: .2 });
  const padY = slot.pos[1] - slot.size[1] / 2 + .12;
  const pad = mesh(geometry, material, [slot.pos[0], padY, slot.pos[2]], false);
  pad.userData.roomId = room.id;
  pad.userData.baseY = padY;
  pad.visible = true;
  buildPads.push(pad);
  hotel.add(pad);
}
ROOM_TYPES.forEach(createBuildPad);

function refreshBuildPad(roomId) {
  const pad = buildPads.find((item) => item.userData.roomId === roomId);
  if (!pad) return;
  const slot = getInstanceSlot(roomId, getRoomCount(roomId));
  const padY = slot.pos[1] - slot.size[1] / 2 + .12;
  pad.position.set(slot.pos[0], padY, slot.pos[2]);
  pad.userData.baseY = padY;
  pad.visible = true;
}

function addBuiltRoom(roomId, animate = true) {
  const room = getRoom(roomId);
  const occurrence = [...builtGroups.values()].filter((group) => group.userData.roomId === roomId).length;
  const group = createRoomModule(room, occurrence);
  if (!animate) group.scale.setScalar(1);
  group.userData.roomId = roomId;
  group.userData.occurrence = occurrence;
  builtGroups.set(`${roomId}:${occurrence}`, group);
  hotel.add(group);
  refreshBuildPad(roomId);
}
state.built.forEach((id) => addBuiltRoom(id, false));
fitGrowingHotel();

// Small hotel staff and guests.
const peopleGroup = new THREE.Group();
world.add(peopleGroup);
const walkers = [];

function createPerson(index) {
  const group = new THREE.Group();
  const colors = [0xcf725d, 0x315f4c, 0xd4a853, 0x748e9b, 0x9c6b50];
  const shirt = new THREE.MeshStandardMaterial({ color: colors[index % colors.length], roughness: .9 });
  group.add(mesh(new THREE.CapsuleGeometry(.15, .38, 4, 8), shirt, [0, .58, 0]));
  group.add(mesh(new THREE.SphereGeometry(.15, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc99370, roughness: .9 }), [0, 1.03, 0]));
  group.scale.setScalar(.85);
  group.visible = false;
  const walker = { group, offset: Math.random() * 1, lane: index % 3, speed: .035 + Math.random() * .018 };
  walkers.push(walker);
  peopleGroup.add(group);
}
for (let i = 0; i < 18; i += 1) createPerson(i);

// Tiny parked vehicles to make the hotel feel situated in a living diorama.
function createCar(color, x, z, rotation = 0) {
  const group = new THREE.Group();
  const carMat = new THREE.MeshStandardMaterial({ color, roughness: .55 });
  group.add(box(1.4, .38, .75, carMat, [0, .35, 0], .16));
  group.add(box(.72, .32, .68, palette.glass, [-.1, .66, 0], .12));
  [-.45, .45].forEach((wheelX) => [-.39, .39].forEach((wheelZ) => {
    const wheel = mesh(new THREE.CylinderGeometry(.14, .14, .08, 10), palette.darkWood, [wheelX, .22, wheelZ]);
    wheel.rotation.x = Math.PI / 2;
    group.add(wheel);
  }));
  group.position.set(x, .28, z);
  group.rotation.y = rotation;
  world.add(group);
}
createCar(0xd2735d, -4.3, 8.7, Math.PI / 2);
createCar(0x436856, 4.1, 10.1, Math.PI / 2);

// Input: orbit, zoom, and build-pad picking.
let isDragging = false;
let dragged = false;
let previousX = 0;
let pointerDownX = 0;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

canvas.addEventListener('pointerdown', (event) => {
  isDragging = true;
  dragged = false;
  previousX = event.clientX;
  pointerDownX = event.clientX;
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener('pointermove', (event) => {
  if (!isDragging) return;
  const delta = event.clientX - previousX;
  if (Math.abs(event.clientX - pointerDownX) > 4) dragged = true;
  cameraAngle -= delta * .006;
  previousX = event.clientX;
  updateCamera();
});

canvas.addEventListener('pointerup', (event) => {
  isDragging = false;
  if (!dragged && started) pickBuildPad(event);
});

canvas.addEventListener('wheel', (event) => {
  cameraZoom = THREE.MathUtils.clamp(cameraZoom - event.deltaY * .0008, .4, 1.55);
  updateCamera();
}, { passive: true });

function pickBuildPad(event) {
  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(buildPads.filter((pad) => pad.visible), false)[0];
  if (!hit) return;
  activeMode = 'build';
  openPanel();
  updateDock();
  renderPanel(hit.object.userData.roomId);
  sound('tap');
}

function rotateCamera(amount) {
  cameraAngle += amount;
  updateCamera();
}

$('#rotate-left').addEventListener('click', () => rotateCamera(-Math.PI / 8));
$('#rotate-right').addEventListener('click', () => rotateCamera(Math.PI / 8));
$('#home-camera').addEventListener('click', () => {
  cameraAngle = Math.PI * .23;
  fitGrowingHotel();
});
$('#zoom-in').addEventListener('click', () => { cameraZoom = Math.min(1.55, cameraZoom + .12); updateCamera(); });
$('#zoom-out').addEventListener('click', () => { cameraZoom = Math.max(.4, cameraZoom - .12); updateCamera(); });

// ----- Game interface and economy -----

function updateUI() {
  const capacity = getCapacity();
  $('#cash-value').textContent = formatMoney(state.cash);
  $('#guest-value').textContent = state.guests;
  $('#capacity-value').textContent = ` / ${capacity}`;
  $('#happy-value').textContent = Math.round(Math.min(100, state.happiness));
  $('#level-value').textContent = state.level;
  const xpNeeded = state.level * 100;
  $('#xp-text').textContent = `${state.xp} / ${xpNeeded} XP`;
  $('#xp-bar').style.width = `${Math.min(100, state.xp / xpNeeded * 100)}%`;
  const filled = Math.min(5, Math.max(1, Math.ceil(state.level / 2)));
  $('#star-row').innerHTML = `${'★'.repeat(filled)}<span>${'☆'.repeat(5 - filled)}</span>`;
  $('#day-label').textContent = `DAY ${state.day}`;
  const hour = Math.floor(state.minute / 60) % 24;
  const minute = Math.floor(state.minute % 60);
  $('#time-label').textContent = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  $('#pause-button').textContent = state.paused ? '▶' : 'Ⅱ';
  $('#sound-button').textContent = state.sound ? '♪' : '×';
  $('#sound-button').classList.toggle('sound-on', state.sound);
  updateQuest();
  ROOM_TYPES.forEach((room) => refreshBuildPad(room.id));
}

function getQuest() {
  if (state.questStage === 0) {
    return { title: '첫 객실 열기', desc: '객실 두 곳을 지어 첫 손님들을 맞이하세요.', progress: state.built.length, target: 2, reward: 300 };
  }
  if (state.questStage === 1) {
    return { title: '첫 흑자 달성', desc: '호텔 운영으로 누적 수익 ₩500을 달성하세요.', progress: state.earned, target: 500, reward: 450 };
  }
  if (state.questStage === 2) {
    return { title: '완벽한 휴식', desc: '시설과 캠페인으로 만족도 90%를 달성하세요.', progress: Math.floor(state.happiness), target: 90, reward: 650 };
  }
  const milestone = Math.max(5, (state.questStage - 2) * 5);
  return { title: `명성 LEVEL ${milestone}`, desc: '레벨 제한 없이 성장해 다음 명성 단계에 도전하세요.', progress: state.level, target: milestone, reward: milestone * 300 };
}

let previousQuestTitle = '';
function updateQuest() {
  const quest = getQuest();
  $('#quest-title').textContent = quest.title;
  $('#quest-desc').textContent = quest.desc;
  $('#quest-count').textContent = `${Math.min(quest.progress, quest.target)} / ${quest.target}`;
  $('#quest-bar').style.width = `${Math.min(100, quest.progress / quest.target * 100)}%`;
  $('#reward-value').textContent = formatMoney(quest.reward);
  previousQuestTitle = quest.title;
}

function buildRoom(roomId) {
  const room = getRoom(roomId);
  if (state.cash < room.cost) {
    toast(`자금이 ₩${formatMoney(room.cost - state.cash)} 부족해요`);
    sound('error');
    return;
  }
  state.cash -= room.cost;
  state.built.push(roomId);
  state.upgrades[roomId] ||= 1;
  state.happiness = Math.min(100, state.happiness + room.happiness);
  addXP(room.xp);
  addBuiltRoom(roomId, true);
  fitGrowingHotel();
  sound('build');
  toast(`${room.name} ${getRoomCount(roomId)}동 건설!`, 'reward-toast');
  checkQuestCompletion();
  updateUI();
  renderPanel();
  saveState();
}

function addXP(amount) {
  state.xp += amount;
  let needed = state.level * 100;
  while (state.xp >= needed) {
    state.xp -= needed;
    state.level += 1;
    needed = state.level * 100;
    toast(`호텔이 LEVEL ${state.level}이 되었어요!`, 'reward-toast');
    celebrate();
    sound('level');
  }
}

function checkQuestCompletion() {
  const quest = getQuest();
  if (quest.progress < quest.target) return;
  const key = quest.title;
  const claimKey = `quest:${key}`;
  if (state.claimedGoals.includes(claimKey)) return;
  state.claimedGoals.push(claimKey);
  state.questStage += 1;
  state.cash += quest.reward;
  addXP(30);
  $('#quest-card').classList.add('complete');
  setTimeout(() => $('#quest-card').classList.remove('complete'), 700);
  toast(`목표 달성 · 보상 ₩${formatMoney(quest.reward)}`, 'reward-toast');
  celebrate();
  sound('level');
}

function upgradeRoom(roomId) {
  const room = getRoom(roomId);
  const currentLevel = state.upgrades[roomId] || 1;
  const cost = Math.floor(room.cost * (.55 + currentLevel * .25) * Math.max(1, getRoomCount(roomId)));
  if (state.cash < cost) {
    toast(`업그레이드 자금이 ₩${formatMoney(cost - state.cash)} 부족해요`);
    return;
  }
  state.cash -= cost;
  state.upgrades[roomId] = currentLevel + 1;
  state.happiness = Math.min(100, state.happiness + 2);
  addXP(25);
  sound('build');
  toast(`${room.name}이 ${currentLevel + 1}단계로 업그레이드됐어요`);
  updateUI();
  renderPanel();
  saveState();
}

function runCampaign(campaignId) {
  const campaign = CAMPAIGNS.find((item) => item.id === campaignId);
  if (state.cash < campaign.cost) {
    toast('캠페인을 시작할 자금이 부족해요');
    return;
  }
  if (Date.now() < state.campaignEnd) {
    toast('이미 캠페인이 진행 중이에요');
    return;
  }
  state.cash -= campaign.cost;
  state.campaignBoost = campaign.boost;
  state.campaignEnd = Date.now() + 30000;
  if (campaign.id === 'weekend') state.happiness = Math.min(100, state.happiness + 12);
  sound('level');
  toast(`${campaign.name} 캠페인 시작!`);
  updateUI();
  renderPanel();
}

function renderPanel(focusRoomId) {
  const content = $('#panel-content');
  if (activeMode === 'build') {
    $('#panel-eyebrow').textContent = 'CONSTRUCTION';
    $('#panel-title').textContent = '호텔 확장';
    $('#panel-copy').textContent = '같은 시설도 제한 없이 계속 건설하고 위층으로 확장할 수 있어요.';
    content.innerHTML = ROOM_TYPES.map((room) => {
      const count = getRoomCount(room.id);
      return `
        <article class="build-card" data-build="${room.id}" ${focusRoomId === room.id ? 'style="border-color:#c07a5f;box-shadow:0 0 0 2px rgba(192,122,95,.15)"' : ''}>
          <div class="room-thumb ${room.id}">${room.icon}</div>
          <div class="room-info">
            <h3>${room.name}</h3>
            <p>${room.copy}</p>
            <div class="room-meta"><b>+₩${room.income} / 5초</b><span>₩${formatMoney(room.cost)}</span></div>
          </div>
          ${count ? `<span class="count-pill">${count}동</span>` : ''}
        </article>`;
    }).join('');
    content.querySelectorAll('[data-build]').forEach((card) => {
      card.addEventListener('click', () => buildRoom(card.dataset.build));
    });
  } else if (activeMode === 'manage') {
    const income = getBaseIncome();
    $('#panel-eyebrow').textContent = 'OPERATIONS';
    $('#panel-title').textContent = '호텔 운영';
    $('#panel-copy').textContent = '객실을 관리하고 서비스 품질을 높이세요.';
    content.innerHTML = `
      <div class="stat-grid">
        <div class="stat-box"><small>5초당 수익</small><strong>₩${formatMoney(income)}</strong></div>
        <div class="stat-box"><small>객실 점유율</small><strong>${getCapacity() ? Math.round(state.guests / getCapacity() * 100) : 0}<em>%</em></strong></div>
        <div class="stat-box"><small>건설한 시설</small><strong>${state.built.length}<em>동</em></strong></div>
        <div class="stat-box"><small>누적 수익</small><strong>₩${formatMoney(state.earned)}</strong></div>
      </div>
      <p class="section-title">ROOM UPGRADES</p>
      ${state.built.length ? ROOM_TYPES.filter((room) => getRoomCount(room.id) > 0).map((room) => {
        const level = state.upgrades[room.id] || 1;
        const count = getRoomCount(room.id);
        const cost = Math.floor(room.cost * (.55 + level * .25) * count);
        return `<div class="room-row"><div><b>${room.name} ${count}동 · LV.${level}</b><small>합계 수익 ₩${room.income * level * count} / 5초</small></div><button class="upgrade-button" data-upgrade="${room.id}">₩${formatMoney(cost)}</button></div>`;
      }).join('') : '<p class="panel-copy">먼저 객실을 건설해 주세요.</p>'}`;
    content.querySelectorAll('[data-upgrade]').forEach((button) => button.addEventListener('click', () => upgradeRoom(button.dataset.upgrade)));
  } else if (activeMode === 'marketing') {
    const active = Date.now() < state.campaignEnd;
    $('#panel-eyebrow').textContent = 'MARKETING';
    $('#panel-title').textContent = '마케팅';
    $('#panel-copy').textContent = active ? '캠페인 진행 중 · 수익과 체크인이 증가합니다.' : '새로운 손님에게 라 파우즈를 소개하세요.';
    content.innerHTML = `${CAMPAIGNS.map((campaign) => `
      <article class="campaign-card">
        <h3>${campaign.name}</h3><p>${campaign.copy}</p>
        <footer><b>₩${formatMoney(campaign.cost)}</b><button class="campaign-button" data-campaign="${campaign.id}" ${active ? 'disabled' : ''}>${active ? '진행 중' : '시작하기'}</button></footer>
      </article>`).join('')}
      <p class="section-title">HOTEL REPUTATION</p>
      <div class="stat-grid"><div class="stat-box"><small>현재 만족도</small><strong>${Math.round(state.happiness)}<em>%</em></strong></div><div class="stat-box"><small>캠페인 배율</small><strong>×${currentBoost().toFixed(1)}</strong></div></div>`;
    content.querySelectorAll('[data-campaign]').forEach((button) => button.addEventListener('click', () => runCampaign(button.dataset.campaign)));
  } else {
    $('#panel-eyebrow').textContent = 'ACHIEVEMENTS';
    $('#panel-title').textContent = '도전 과제';
    $('#panel-copy').textContent = '호텔리어의 발자취를 하나씩 완성해 보세요.';
    const goals = [
      { key: 'builder', name: '건축가의 첫걸음', copy: '시설 3곳 완공', done: state.built.length >= 3, reward: 250 },
      { key: 'fullhouse', name: '오늘은 만실', copy: '객실 점유율 100% 달성', done: getCapacity() > 0 && state.guests >= getCapacity(), reward: 350 },
      { key: 'popular', name: '사랑받는 호텔', copy: '만족도 90% 달성', done: state.happiness >= 90, reward: 500 },
      { key: 'landmark', name: '도시의 랜드마크', copy: 'LEVEL 10 달성', done: state.level >= 10, reward: 1500 },
      { key: 'legend', name: '전설의 호텔리어', copy: 'LEVEL 25 달성', done: state.level >= 25, reward: 5000 },
    ];
    content.innerHTML = goals.map((goal) => {
      const claimed = state.claimedGoals.includes(goal.key);
      return `<div class="goal-row"><span class="goal-check ${goal.done ? 'done' : ''}">${goal.done ? '✓' : '·'}</span><div><b>${goal.name}</b><small>${goal.copy}</small></div>${goal.done && !claimed ? `<button class="claim-button" data-claim="${goal.key}" data-reward="${goal.reward}">받기</button>` : `<span class="goal-reward">${claimed ? '완료' : `₩${goal.reward}`}</span>`}</div>`;
    }).join('') + `<div class="reset-zone"><div><b>새 호텔 시작</b><small>현재 진행 상황과 저장된 호텔을 초기화합니다.</small></div><button class="reset-button" id="reset-game">진행 초기화</button></div>`;
    content.querySelectorAll('[data-claim]').forEach((button) => button.addEventListener('click', () => {
      state.claimedGoals.push(button.dataset.claim);
      state.cash += Number(button.dataset.reward);
      addXP(25);
      sound('level');
      toast(`도전 보상 ₩${formatMoney(button.dataset.reward)}`, 'reward-toast');
      celebrate();
      updateUI();
      renderPanel();
      saveState();
    }));
    $('#reset-game').addEventListener('click', resetGame);
  }
}

function openPanel() { $('#right-panel').classList.remove('closed'); }
function updateDock() {
  document.querySelectorAll('.dock-button').forEach((button) => button.classList.toggle('active', button.dataset.mode === activeMode));
}

function resetGame() {
  const confirmed = window.confirm('현재 호텔과 모든 진행 상황을 지우고 처음부터 다시 시작할까요?');
  if (!confirmed) return;

  builtGroups.forEach((group) => hotel.remove(group));
  builtGroups.clear();
  state = {
    ...defaultState,
    built: [],
    upgrades: {},
    claimedGoals: [],
  };
  gameAccumulator = 0;
  incomeAccumulator = 0;
  guestAccumulator = 0;
  saveAccumulator = 0;
  activeMode = 'build';
  localStorage.removeItem('la-pause-save');
  walkers.forEach((walker) => { walker.group.visible = false; });
  updateDock();
  fitGrowingHotel();
  updateUI();
  renderPanel();
  openPanel();
  saveState();
  sound('level');
  toast('호텔을 새로 시작했어요', 'reward-toast');
}

document.querySelectorAll('.dock-button').forEach((button) => {
  button.addEventListener('click', () => {
    const requestedMode = button.dataset.mode;
    if (activeMode === requestedMode && !$('#right-panel').classList.contains('closed')) {
      $('#right-panel').classList.add('closed');
      return;
    }
    activeMode = requestedMode;
    updateDock();
    renderPanel();
    openPanel();
    sound('tap');
  });
});
$('#close-panel').addEventListener('click', () => $('#right-panel').classList.add('closed'));

$('#pause-button').addEventListener('click', () => {
  state.paused = !state.paused;
  updateUI();
  toast(state.paused ? '운영을 잠시 멈췄어요' : '호텔 운영을 다시 시작해요');
});

$('#sound-button').addEventListener('click', () => {
  state.sound = !state.sound;
  if (state.sound) sound('tap');
  updateUI();
});

$('#start-button').addEventListener('click', () => {
  started = true;
  $('#welcome-overlay').classList.add('hidden');
  openPanel();
  sound('level');
  setTimeout(() => toast(state.built.length ? '다시 오신 것을 환영해요, 매니저님' : '객실 두 곳을 지어 호텔을 시작해 보세요'), 450);
});

// Handy for automated visual checks without changing the normal welcome flow.
if (new URLSearchParams(window.location.search).has('play')) {
  requestAnimationFrame(() => $('#start-button').click());
}

function toast(message, className = '') {
  const item = document.createElement('div');
  item.className = `toast ${className}`;
  item.textContent = message;
  $('#toast-stack').append(item);
  setTimeout(() => item.remove(), 3000);
}

function celebrate() {
  const colors = ['#d16f59', '#315f4c', '#d3a84f', '#f5ede0', '#6e9b8a'];
  for (let i = 0; i < 34; i += 1) {
    const piece = document.createElement('i');
    piece.style.left = `${20 + Math.random() * 60}%`;
    piece.style.background = colors[i % colors.length];
    piece.style.setProperty('--drift', `${-120 + Math.random() * 240}px`);
    piece.style.animationDelay = `${Math.random() * .25}s`;
    $('#confetti').append(piece);
    setTimeout(() => piece.remove(), 2400);
  }
}

function sound(type) {
  if (!state.sound) return;
  try {
    audioContext ||= new AudioContext();
    const now = audioContext.currentTime;
    const notes = type === 'level' ? [523, 659, 784] : type === 'build' ? [190, 260] : type === 'error' ? [150, 130] : [440];
    notes.forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = type === 'build' ? 'triangle' : 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.0001, now + index * .08);
      gain.gain.exponentialRampToValueAtTime(.045, now + index * .08 + .015);
      gain.gain.exponentialRampToValueAtTime(.0001, now + index * .08 + .18);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(now + index * .08);
      oscillator.stop(now + index * .08 + .2);
    });
  } catch { /* Audio is a progressive enhancement. */ }
}

function generateIncome() {
  const capacity = getCapacity();
  if (!capacity || !state.guests) return;
  const occupancy = state.guests / capacity;
  const income = Math.max(1, Math.round(getBaseIncome() * occupancy * currentBoost()));
  state.cash += income;
  state.earned += income;
  $('#income-tick').textContent = `+${formatMoney(income)}`;
  $('#income-tick').classList.remove('pop');
  void $('#income-tick').offsetWidth;
  $('#income-tick').classList.add('pop');
  addXP(Math.max(1, Math.floor(income / 70)));
  checkQuestCompletion();
}

function updateGuests() {
  const capacity = getCapacity();
  if (!capacity) {
    state.guests = 0;
    return;
  }
  const targetRatio = Math.min(.98, .5 + (state.happiness - 60) / 100 + (currentBoost() - 1) * .65);
  const target = Math.max(1, Math.round(capacity * targetRatio));
  if (state.guests < target) state.guests += 1;
  else if (state.guests > target) state.guests -= 1;
  if (state.guests === capacity && !state.claimedGoals.includes('fullhouse-seen')) {
    state.claimedGoals.push('fullhouse-seen');
    toast('만실 달성! 모든 객실에 불이 켜졌어요');
  }
}

function updateWalkers(elapsed) {
  walkers.forEach((walker, index) => {
    walker.group.visible = index < Math.min(walkers.length, state.guests + (state.built.includes('cafe') ? 3 : 0));
    if (!walker.group.visible) return;
    walker.offset = (walker.offset + elapsed * walker.speed) % 1;
    const t = walker.offset;
    const laneOffset = (walker.lane - 1) * .55;
    if (index % 2 === 0) {
      walker.group.position.set(laneOffset, .3, 13 - t * 10.2);
      walker.group.rotation.y = Math.PI;
    } else {
      const angle = t * Math.PI * 2;
      walker.group.position.set(Math.cos(angle) * (6.8 + walker.lane * .35), .3, Math.sin(angle) * 4.9);
      walker.group.rotation.y = -angle;
    }
    walker.group.position.y += Math.abs(Math.sin(t * Math.PI * 24)) * .03;
  });
}

function updateBuildings(elapsed) {
  builtGroups.forEach((group) => {
    if (group.scale.x >= .999) return;
    const next = Math.min(1, group.scale.x + elapsed * 1.8);
    const eased = 1 - Math.pow(1 - next, 3);
    group.scale.setScalar(eased);
  });
  buildPads.forEach((pad, index) => {
    if (!pad.visible) return;
    pad.position.y = pad.userData.baseY + Math.sin(performance.now() * .002 + index) * .05;
    pad.material.opacity = .16 + Math.sin(performance.now() * .003 + index) * .07;
  });
}

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  const aspect = window.innerWidth / window.innerHeight;
  const viewHeight = window.innerWidth < 720 ? 24 : 20;
  camera.left = -viewHeight * aspect / 2;
  camera.right = viewHeight * aspect / 2;
  camera.top = viewHeight / 2;
  camera.bottom = -viewHeight / 2;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const elapsed = Math.min(clock.getDelta(), .05);
  updateBuildings(elapsed);
  updateWalkers(elapsed);

  if (started && !state.paused) {
    gameAccumulator += elapsed;
    incomeAccumulator += elapsed;
    guestAccumulator += elapsed;
    saveAccumulator += elapsed;
    if (gameAccumulator >= 1) {
      state.minute += 12;
      if (state.minute >= 1440) {
        state.minute -= 1440;
        state.day += 1;
        state.happiness = Math.max(55, state.happiness - 1);
        toast(`DAY ${state.day} · 새로운 아침이 밝았어요`);
      }
      gameAccumulator -= 1;
      updateUI();
    }
    if (incomeAccumulator >= 5) {
      generateIncome();
      incomeAccumulator -= 5;
      updateUI();
      if (activeMode === 'manage') renderPanel();
    }
    if (guestAccumulator >= 3) {
      updateGuests();
      guestAccumulator -= 3;
      updateUI();
    }
    if (saveAccumulator >= 10) {
      saveState();
      saveAccumulator = 0;
    }
  }

  pool.material.opacity = .8 + Math.sin(performance.now() * .0014) * .06;
  renderer.render(scene, camera);
}

document.addEventListener('visibilitychange', () => { if (document.hidden) saveState(); });
window.addEventListener('beforeunload', saveState);
renderPanel();
updateUI();
animate();
