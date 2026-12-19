// Emerald Canyon Courier — mission tuning and shared constants.
// One courier route: thread the glowing rings down a river canyon, drop a
// parcel over the village, then land on the strip before the light goes.

export const WORLD = {
  routeLength: 9200,        // metres from takeoff to the far end of the strip
  runwayStart: 8200,
  runwayEnd: 9050,
  runwayHalfWidth: 26,
  valleyHalfWidth: 540,     // flat-ish floor either side of the river
  ceiling: 620,             // soft altitude cap in metres
  startAltitude: 210,
  startSpeed: 62,           // metres per second
};

export const PLANE = {
  minSpeed: 34,
  maxSpeed: 118,
  cruiseSpeed: 66,
  maxBank: 1.05,            // radians of roll
  maxPitch: 0.52,
  climbRate: 26,            // m/s at full pitch and cruise
  turnRate: 0.62,           // heading radians per second at full bank
  stallSpeed: 38,
};

export const SCORING = {
  ringPoints: 250,
  ringCentreBonus: 150,
  parcelPoints: 600,
  landingPoints: 800,
  smoothLandingBonus: 400,
  hullPenaltyPerHit: 120,
  timeBonusPerSecond: 4,
};

// The three legs of the route, shown on the HUD as the active objective.
export const LEGS = [
  { id: 'rings', label: 'Thread the canyon rings' },
  { id: 'parcel', label: 'Drop the parcel on the village pad' },
  { id: 'landing', label: 'Land on the home strip' },
];

// Time-of-day palettes. The route starts in late morning; the screenshot
// scenes and the final approach reuse dusk and night.
export const SKIES = {
  day: {
    top: '#2e6fd8', horizon: '#bfe3f2', sun: '#fff3c4',
    fog: 'rgba(191,227,242,', cloud: 'rgba(255,255,255,0.92)',
    hillFar: '#7fa8c9', hillNear: '#4d7a52',
  },
  dusk: {
    top: '#3b3f7d', horizon: '#ff9e5e', sun: '#ffd9a0',
    fog: 'rgba(255,158,94,', cloud: 'rgba(255,205,170,0.9)',
    hillFar: '#6b5b8f', hillNear: '#3f5a44',
  },
  night: {
    top: '#060d24', horizon: '#1c3358', sun: '#e8efff',
    fog: 'rgba(28,51,88,', cloud: 'rgba(120,150,200,0.55)',
    hillFar: '#22355c', hillNear: '#16281f',
  },
};

export const KEYS_HELP = [
  ['← → / A D', 'bank and turn'],
  ['↑ ↓ / W S', 'climb and descend'],
  ['Shift / Ctrl', 'throttle up / down'],
  ['Mouse', 'steer toward the pointer'],
  ['Space', 'drop the parcel'],
  ['C', 'chase / cockpit camera'],
  ['P', 'pause'],
  ['R', 'restart the route'],
  ['M', 'mute'],
];
