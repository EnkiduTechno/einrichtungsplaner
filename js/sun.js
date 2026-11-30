/* Sun position (NOAA solar calculator formulas) and a simple daylight model: how much light the sun and the sky give,
   in what colour, and what reaches a window of a given orientation. Values are plausible averages, not measurements. */
(function (root) {
'use strict';
const RP = root.RP || (root.RP = {});
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const C = () => RP.color;

/* geometric (no refraction) elevation and azimuth (from north, clockwise), degrees */
function geometric(date, lat, lon) {
  const jd = date.getTime() / 86400000 + 2440587.5, jc = (jd - 2451545) / 36525;
  const L0 = (280.46646 + jc * (36000.76983 + jc * 0.0003032)) % 360;
  const M = 357.52911 + jc * (35999.05029 - 0.0001537 * jc);
  const e = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
  const Cc = Math.sin(rad(M)) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * jc) + Math.sin(rad(3 * M)) * 0.000289;
  const lam = L0 + Cc - 0.00569 - 0.00478 * Math.sin(rad(125.04 - 1934.136 * jc));
  const eps0 = 23 + (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(rad(125.04 - 1934.136 * jc));
  const dec = Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lam)));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const eqt = 4 * deg(y * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M)) + 4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0)) - 0.5 * y * y * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
  const utcMin = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  const tst = ((utcMin + eqt + 4 * lon) % 1440 + 1440) % 1440;
  const ha = tst / 4 < 0 ? tst / 4 + 180 : tst / 4 - 180;
  const la = rad(lat);
  const cz = Math.max(-1, Math.min(1, Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(rad(ha))));
  const zen = Math.acos(cz);
  const den = Math.cos(la) * Math.sin(zen);
  let az;
  if (Math.abs(den) < 1e-9) az = 180;
  else { const a = deg(Math.acos(Math.max(-1, Math.min(1, (Math.sin(la) * Math.cos(zen) - Math.sin(dec)) / den)))); az = ha > 0 ? (a + 180) % 360 : (540 - a) % 360; }
  return { el: 90 - deg(zen), az };
}
/* apparent position (with atmospheric refraction) */
function position(date, lat, lon) {
  const g = geometric(date, lat, lon), el = g.el;
  let r = 0; const te = Math.tan(rad(el));
  if (el > 85) r = 0;
  else if (el > 5) r = 58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5;
  else if (el > -0.575) r = 1735 + el * (-518.2 + el * (103.4 + el * (-12.79 + el * 0.711)));
  else r = -20.772 / te;
  return { el: el + r / 3600, az: g.az };
}
/* unit vector in plan coordinates (x right, y down) for a compass azimuth, given where north points on the plan */
function planDir(azDeg, northDeg) { const a = rad(azDeg + northDeg); return [Math.sin(a), -Math.cos(a)]; }

/* minutes after local midnight; null when the sun does not rise or set that day */
function sunTimes(ymd, lat, lon) {
  const [y, m, d] = String(ymd).split('-').map(Number); if (!y || !m || !d) return { rise: null, set: null };
  let rise = null, set = null, prev = null;
  for (let t = 0; t <= 1440; t += 2) {
    const up = geometric(new Date(y, m - 1, d, 0, t), lat, lon).el > -0.833;
    if (prev !== null && up !== prev) { if (up && rise === null) rise = t - 1; if (!up) set = t - 1; }
    prev = up;
  }
  return { rise, set };
}

/* direct sun (normal illuminance) and diffuse sky on a horizontal surface, lux; colour temperatures in K */
function daylight(o) {
  const { el, az } = position(o.date, o.lat, o.lon), w = o.weather || 'clear';
  if (el <= -6) return { el, az, sunLux: 0, sunK: 2000, skyLux: 0.5, skyK: 12000, weather: w };
  if (el <= 0) {   // twilight: no sun, a fading blue sky
    const f = Math.pow((el + 6) / 6, 3);
    return { el, az, sunLux: 0, sunK: 2000, skyLux: (w === 'overcast' ? 150 : 400) * f, skyK: w === 'overcast' ? 8000 : 11000, weather: w };
  }
  const s = Math.sin(rad(el)), am = 1 / (s + 0.50572 * Math.pow(el + 6.07995, -1.6364));
  const sunClear = 127500 * Math.exp(-0.21 * am);
  const skyClear = 400 + 13000 * Math.pow(s, 0.85);
  const sunK = 2000 + 3700 * (1 - Math.exp(-el / 9));
  if (w === 'overcast') return { el, az, sunLux: 0, sunK, skyLux: 300 + 21000 * s, skyK: 6700, weather: w };
  if (w === 'partly') return { el, az, sunLux: sunClear * 0.55, sunK, skyLux: skyClear * 1.6, skyK: 7600, weather: w };
  return { el, az, sunLux: sunClear, sunK, skyLux: skyClear, skyK: el < 10 ? 8000 + 200 * el : 10000, weather: w };
}

/* light arriving on the outside of a glazing plane: sky (isotropic + bright patch around the sun) and ground.
   facing: outward plan unit vector; tilt: 90 = vertical window, 0 = flat skylight. Returns lux, colour (linear, Y = 1) and K. */
const GROUND = 0.12;
function surfaceSky(day, facing, tiltDeg, northDeg) {
  const t = rad(tiltDeg), ct = Math.cos(t), st = Math.sin(t);
  const svf = (1 + ct) / 2, gvf = (1 - ct) / 2;
  const n = [facing[0] * st, facing[1] * st, ct];
  const sd = planDir(day.az, northDeg || 0), ce = Math.cos(rad(day.el)), se = Math.sin(rad(day.el));
  const cosI = n[0] * sd[0] * ce + n[1] * sd[1] * ce + n[2] * se;
  const parts = [];   // [lux, K, kind]
  if (day.weather === 'overcast' || day.el <= 0) parts.push([day.skyLux * svf * (0.79 + 0.21 * ct), day.skyK]);
  else {
    const k = day.weather === 'partly' ? 0.2 : 0.35;
    parts.push([(1 - k) * day.skyLux * svf, day.skyK]);
    if (cosI > 0) parts.push([k * day.skyLux * Math.min(4, cosI / Math.max(se, 0.087)), day.sunK]);
  }
  const groundLux = GROUND * (day.sunLux * Math.max(0, se) + day.skyLux) * gvf;
  if (groundLux > 0) parts.push([groundLux, day.sunLux > 0 ? Math.max(day.sunK - 300, 2000) : day.skyK]);
  const lux = parts.reduce((a, p) => a + p[0], 0);
  if (lux <= 0) return { lux: 0, rgb: C().kelvinToLinear(day.skyK, 'daylight'), K: day.skyK, cosI };
  const rgb = [0, 0, 0]; let mired = 0;
  parts.forEach(([l, K]) => { const c = C().kelvinToLinear(K, 'daylight'); for (let i = 0; i < 3; i++) rgb[i] += c[i] * l / lux; mired += 1e6 / K * l / lux; });
  const Y = C().luminance(rgb) || 1;
  return { lux, rgb: rgb.map(v => v / Y), K: Math.round(1e6 / mired), cosI };
}

RP.sun = { position, geometric, planDir, sunTimes, daylight, surfaceSky, GROUND };
})(typeof window !== 'undefined' ? window : globalThis);
