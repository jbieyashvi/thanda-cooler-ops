import type { Cooler } from './types';

/** Approximate locality centres for the demo areas. Cooler pins are spread around these — not real shop addresses. */
export const AREA_LL: Record<string, [number, number]> = {
  'Lajpat Nagar': [28.5677, 77.2433],
  'Karol Bagh': [28.6519, 77.1909],
  Rohini: [28.7383, 77.0822],
  'Sector 18': [28.5708, 77.326],
  Jayanagar: [12.9299, 77.5838],
  Koramangala: [12.9352, 77.6245],
  Indiranagar: [12.9784, 77.6408],
  'T. Nagar': [13.0418, 80.2341],
  'Salt Lake': [22.58, 88.415],
  'Park Street': [22.5535, 88.352],
  Howrah: [22.5958, 88.2636],
  'Saheed Nagar': [20.288, 85.844],
  Navrangpura: [23.0365, 72.5611],
  Maninagar: [22.9962, 72.6031],
  Andheri: [19.1136, 72.8697],
  Dadar: [19.0178, 72.8478],
};

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

/** Deterministic pin position: same cooler always lands in the same spot, within ~1.2 km of its area centre. */
export function coolerLL(c: Cooler): [number, number] {
  const [lat, lng] = AREA_LL[c.area] ?? [22.5, 79];
  const r = 0.011 * Math.sqrt(hash(c.id + ':r'));
  const t = 2 * Math.PI * hash(c.id + ':t');
  return [lat + r * Math.sin(t), lng + (r * Math.cos(t)) / Math.cos((lat * Math.PI) / 180)];
}
