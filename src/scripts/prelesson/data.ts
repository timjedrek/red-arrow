// Reference data for the pre-lesson data sheet — ported verbatim from
// Red Arrow Data Sheet Rev 10 / Flight Risk Assessment Rev 1.

export type Fleet = { tail: string; model: string; type: string; env: string; maxW?: number; utilW?: number };
export const FLEET: Fleet[] = [
  { tail: 'N8182E', model: 'Cessna 172N', type: 'c172', env: 'c172mn' },
  { tail: 'N471PR', model: 'Cessna 172M', type: 'c172', env: 'c172mn' },
  { tail: 'N4909G', model: 'Cessna 172N', type: 'c172', env: 'c172npr', maxW: 2550, utilW: 2000 },
  { tail: 'N5YX', model: 'Cessna 172P', type: 'c172', env: 'c172npr', maxW: 2400, utilW: 2100 },
  { tail: 'N242TW', model: 'Cessna 172R', type: 'c172', env: 'c172npr', maxW: 2550, utilW: 2200 },
  { tail: 'N20HT', model: 'Cessna 172K', type: 'c172', env: 'c172k' },
  { tail: 'N2680M', model: 'Piper PA-28-181', type: 'pa28', env: 'pa28' },
  { tail: 'N7689F', model: 'Piper PA-28-181', type: 'pa28', env: 'pa28' }];

export type Env = {
  fwd: [number, number][]; aft: number; maxW: number; utilW: number;
  utilAft: number; minW: number; x: [number, number]; step: number;
};
export const ENVS: Record<string, Env> = {
  c172mn: { fwd: [[35, 1950], [38.5, 2300]], aft: 47.3, maxW: 2300, utilW: 2000, utilAft: 40.5, minW: 1500, x: [34, 48], step: 1 },
  c172npr: { fwd: [[35, 1950], [39.5, 2550]], aft: 47.3, maxW: 2550, utilW: 2000, utilAft: 40.5, minW: 1500, x: [34, 48], step: 1 },
  c172k: { fwd: [[35, 1950], [39.3, 2500]], aft: 47.3, maxW: 2500, utilW: 2000, utilAft: 40.8, minW: 1500, x: [34, 48], step: 1 },
  pa28: { fwd: [[82, 2050], [88.6, 2550]], aft: 93, maxW: 2550, utilW: 2130, utilAft: 93, minW: 1200, x: [81, 95], step: 2 } };

export type Station = { k: string; label: string; arm: number; max?: number };
export type ACType = { name: string; stations: Station[]; bagCombined?: number; fuelArm: number; taxi: string };
export const TYPES: Record<string, ACType> = {
  c172: {
    name: 'Cessna 172',
    stations: [
      { k: 'front', label: 'Front seats', arm: 37 },
      { k: 'rear', label: 'Rear seats', arm: 73 },
      { k: 'bag1', label: 'Baggage 1', arm: 95, max: 120 },
      { k: 'bag2', label: 'Baggage 2', arm: 123, max: 50 }],
    bagCombined: 120, fuelArm: 48, taxi: '7' },
  pa28: {
    name: 'Piper PA-28-181',
    stations: [
      { k: 'front', label: 'Front seats', arm: 80.5 },
      { k: 'rear', label: 'Rear seats', arm: 118.1 },
      { k: 'bag1', label: 'Baggage', arm: 142.8, max: 200 }],
    fuelArm: 95, taxi: '' } };

export const STEPS: [string, string][] = [
  ['flight', 'Flight'], ['risk', 'Risk assessment'], ['weather', 'Weather'],
  ['aircraft', 'Aircraft'], ['perf', 'Performance'], ['wb', 'Weight & balance'],
  ['review', 'Review & submit']];

// [key, label, far/source, optional?]
export const DOCS: [string, string, string, number?][] = [
  ['A', 'Airworthiness certificate', 'FAR 91.203'],
  ['R', 'Registration certificate', 'FAR 91.203'],
  ['R2', 'Radio station license', 'FCC · flights outside the US only', 1],
  ['O', 'Operating handbook (POH/AFM)', 'FAR 91.9'],
  ['W', 'Weight and balance', 'Official W&B in the POH/AFM'],
  ['C', 'Compass deviation card', 'FAR 23.154']];

export const WXCHK: [string, string][] = [
  ['prog', 'Prog charts'], ['afd', 'Area forecast discussion'], ['metar', 'METARs & TAFs'],
  ['airmet', 'AIRMETs / SIGMETs'], ['radar', 'Radar'], ['pirep', 'PIREPs'],
  ['notam', 'NOTAMs'], ['tfr', 'TFRs']];

// [label, sub, optional?]
export const EQD: [string, string?, number?][] = [
  ['Anti-collision light system'],
  ['Tachometer'],
  ['Oil pressure gauge', 'each engine'],
  ['Manifold pressure gauge', 'each altitude engine · n/a if not equipped', 1],
  ['Airspeed indicator'],
  ['Temperature gauge', 'each liquid-cooled engine · n/a if air-cooled', 1],
  ['Oil temperature gauge'],
  ['Fuel quantity indicator'],
  ['Landing gear position indicator', 'retractable gear only · n/a if fixed', 1],
  ['Altimeter'],
  ['Magnetic compass'],
  ['ELT'],
  ['Safety belts']];

export const EQN: [string, string?, number?][] = [
  ['All VFR day equipment'],
  ['Spare fuses', 'if the aircraft uses fuses', 1],
  ['Landing light', 'if operated for hire'],
  ['Anti-collision lights'],
  ['Position lights'],
  ['Source of electricity']];

export type Insp = { k: string; label: string; far: string; rule: 'm12' | 'm24' | 'd30' | 'exp' | 'tach'; inLabel: string; ifr?: number };
export const INSP: Insp[] = [
  { k: 'annual', label: 'Annual', far: '91.409(a)', rule: 'm12', inLabel: 'Most recent' },
  { k: 'hundred', label: '100-hour', far: '91.409(b)', rule: 'tach', inLabel: 'Tach at last 100-hr' },
  { k: 'elt', label: 'ELT', far: '91.207(d)', rule: 'm12', inLabel: 'Most recent' },
  { k: 'eltBatt', label: 'ELT battery', far: '91.207(c)', rule: 'exp', inLabel: 'Battery expires' },
  { k: 'xpdr', label: 'Transponder', far: '91.413', rule: 'm24', inLabel: 'Most recent' },
  { k: 'alt', label: 'Altimeter*', far: '91.411', rule: 'm24', ifr: 1, inLabel: 'Most recent' },
  { k: 'static', label: 'Static system*', far: '91.411', rule: 'm24', ifr: 1, inLabel: 'Most recent' },
  { k: 'vor', label: 'VOR check*', far: '91.171', rule: 'd30', ifr: 1, inLabel: 'Most recent' }];

export type FratRow = { k: string; label: string; sub?: string; o: (string | null)[]; star?: number; auto?: number };
export const FRAT: FratRow[] = [
  { k: 'dualSolo', label: 'Dual / solo', o: ['Dual', 'Solo', null] },
  { k: 'illness', label: 'Illness or injury', o: ['No symptoms or effects', 'Symptoms with minor effect', 'Moderate or greater effects'] },
  { k: 'meds', label: 'Medication', sub: 'Prescribed & OTC', o: ['None or AME approved', null, 'Prohibited medication*'], star: 1 },
  { k: 'stress', label: 'Stress', o: ['Normal', 'Elevated', 'Overwhelming'] },
  { k: 'alcohol', label: 'Alcohol consumption', o: ['More than 12 hours ago', null, 'Within 12 hours*'], star: 1 },
  { k: 'rest', label: 'Rest in past 24 hours', o: ['8 hours or more', '5–8 hours', 'Less than 5 hours'] },
  { k: 'duty', label: 'Time on duty', o: ['Less than 5 hours', '5–12 hours', 'More than 12 hours*'], star: 1 },
  { k: 'hydration', label: 'Hydration', o: ['Well hydrated', 'Mild dehydration', 'Moderate or greater dehydration'] },
  { k: 'hours90', label: 'Hours in last 90 days', o: ['More than 15', '5–15', 'Fewer than 5'] },
  { k: 'dayNight', label: 'Day / night', o: ['Day', 'Night or twilight', null] },
  { k: 'ceilVis', label: 'Ceiling / visibility', o: ['Above 3,000 ft and 5 sm', '1,000–3,000 ft or 3–5 sm', 'Below 1,000 ft or 3 sm'], auto: 1 },
  { k: 'wxStab', label: 'Weather stability', o: ['Stable', 'Slow deterioration', 'Rapid deterioration'] },
  { k: 'xwind', label: 'Crosswind', o: ['Under 5 kt', '5–15 kt', 'Over 15 kt'], auto: 1 },
  { k: 'turb', label: 'Turbulence or wind shear', o: ['None', 'Light to moderate', 'Severe or greater'] },
  { k: 'da', label: 'Density altitude', o: ['Below 6,000 ft', '6,000–8,000 ft', 'Above 8,000 ft'], auto: 1 }];

export const LV = ['Low', 'Moderate', 'High'];

export const COLS: [string, string][] = [['dep', 'Departure'], ['enr', 'Enroute'], ['dst', 'Destination']];

export type WxRow = { k: string; label: string; unit?: string; cols?: string[]; ph?: string | Record<string, string>; text?: number };
export const WXROWS: WxRow[] = [
  { k: 'apt', label: 'Airport', cols: ['dep', 'dst'], ph: 'KELP', text: 1 },
  { k: 'rwy', label: 'Runway / course', ph: { dep: '22', enr: '045', dst: '08' }, text: 1 },
  { k: 'elev', label: 'Elevation', unit: 'ft', ph: { enr: 'cruise alt' } },
  { k: 'wdir', label: 'Wind direction', unit: '°', text: 1 },
  { k: 'wspd', label: 'Wind speed', unit: 'kt' },
  { k: 'wgst', label: 'Gusts', unit: 'kt' },
  { k: 'vis', label: 'Visibility', unit: 'sm', cols: ['dep', 'dst'], text: 1 },
  { k: 'clouds', label: 'Clouds', cols: ['dep', 'dst'], ph: 'SCT045 BKN120', text: 1 },
  { k: 'temp', label: 'Temperature', unit: '°C' },
  { k: 'dew', label: 'Dew point', unit: '°C' },
  { k: 'altim', label: 'Altimeter', unit: 'inHg', ph: '30.02' }];

export const CALCROWS: [string, string, string][] = [
  ['hw', 'Headwind', 'kt'], ['xw', 'Crosswind', 'kt'],
  ['pa', 'Pressure altitude', 'ft'], ['da', 'Density altitude', 'ft']];

// How far a student's own calculation may be from the app's before instructors see it flagged.
export const CALC_TOL: Record<string, number> = { hw: 2, xw: 2, pa: 50, da: 200 };
