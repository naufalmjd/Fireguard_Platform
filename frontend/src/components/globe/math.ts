import { Vector3 } from "three";

const R = Math.PI / 180;
/** Same orientation as the equirectangular texture on a three.js sphere. */
export function toVector(lat: number, lon: number, r = 1, out = new Vector3()) {
  const c = Math.cos(lat * R) * r;
  return out.set(c * Math.cos(lon * R), r * Math.sin(lat * R), -c * Math.sin(lon * R));
}
export function toPosition(v: Vector3) {
  const r = v.length();
  return { latitude: Math.asin(v.y / r) / R, longitude: Math.atan2(-v.z, v.x) / R };
}
/** Point on Earth where the sun is overhead. Accurate to about one degree. */
export function subsolar(d = new Date()) {
  const n = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5, b = (2 * Math.PI * (n - 81)) / 365;
  const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b), h = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
  const lon = -15 * (h - 12 + eot / 60);
  return { latitude: 23.44 * Math.sin((2 * Math.PI * (284 + n)) / 365), longitude: ((lon + 540) % 360) - 180 };
}
