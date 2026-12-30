export const RISK = ["Low", "Moderate", "High", "Very High"] as const;
export const NONE = "No data";

export const number = (v: number | null | undefined, digits = 0) =>
  v == null || !isFinite(v) ? NONE : v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
export const compact = (v: number | null | undefined) => (v == null ? NONE : v.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 }));
export const percent = (v: number | null | undefined, digits = 0) => (v == null ? NONE : v < 1 && +(100 * v).toFixed(digits) >= 100 ? `>${number(100 - 10 ** -digits, digits)}%` : `${number(100 * v, digits)}%`);

const utc = { timeZone: "UTC" } as const;
export const month = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("en-GB", { month: "long", year: "numeric", ...utc }) : NONE);
export const monthShort = (s: string) => new Date(s).toLocaleDateString("en-GB", { month: "short", year: "numeric", ...utc });
export const day = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", ...utc }) : NONE);
export const stamp = (s: string | null | undefined) =>
  s ? `${new Date(s).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", ...utc })} UTC` : NONE;
export const period = (s: string | null | undefined) => (!s ? NONE : s.length > 10 ? stamp(s) : s.endsWith("-01") ? month(s) : day(s));

export const latitude = (v: number, d = 3) => `${Math.abs(v).toFixed(d)}° ${v < 0 ? "S" : "N"}`;
export const longitude = (v: number, d = 3) => `${Math.abs(v).toFixed(d)}° ${v < 0 ? "W" : "E"}`;
export const position = (lat: number, lon: number, d = 2) => `${latitude(lat, d)}, ${longitude(lon, d)}`;
export const confidence = (v: string) => ({ nominal: "Nominal", high: "High", nominal_high: "Nominal or high" })[v] ?? v;
export const bytes = (v: number) => (v > 1e6 ? `${(v / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(v / 1e3))} KB`);

export function intensity(frp: number | null) {
  if (frp == null) return "Not measured";
  return frp >= 200 ? "Extreme" : frp >= 50 ? "High" : frp >= 10 ? "Medium" : "Low";
}
