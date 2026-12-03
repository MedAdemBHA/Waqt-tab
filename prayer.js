/* Prayer time calculation, offline. Classic PrayTimes formulas. Shared by the new tab page and the background worker. */
(function (root) {
  const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
  const dsin = d => Math.sin(rad(d)), dcos = d => Math.cos(rad(d)), dtan = d => Math.tan(rad(d));
  const darcsin = x => deg(Math.asin(x)), darccos = x => deg(Math.acos(x)), darctan2 = (y, x) => deg(Math.atan2(y, x)), darccot = x => deg(Math.atan(1 / x));
  const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };
  const METHODS = {
    mwl: { name: "Muslim World League", fajr: 18, isha: 17 },
    tunisia: { name: "Tunisia", fajr: 18, isha: 18 },
    morocco: { name: "Morocco", fajr: 19, isha: 17 },
    algeria: { name: "Algeria", fajr: 18, isha: 17 },
    egypt: { name: "Egyptian Authority", fajr: 19.5, isha: 17.5 },
    makkah: { name: "Umm al-Qura, Makkah", fajr: 18.5, ishaMin: 90 },
    gulf: { name: "Gulf region (Qatar, UAE, Kuwait)", fajr: 18, ishaMin: 90 },
    turkey: { name: "Turkey (Diyanet)", fajr: 18, isha: 17 },
    karachi: { name: "Karachi (South Asia)", fajr: 18, isha: 18 },
    sea: { name: "Malaysia, Indonesia, Singapore", fajr: 20, isha: 18 },
    isna: { name: "ISNA (North America)", fajr: 15, isha: 15 },
    france: { name: "France (12°)", fajr: 12, isha: 12 },
  };
  const CITIES = [
    ["Tunis", 36.8065, 10.1815, "tunisia"], ["Sfax", 34.7406, 10.7603, "tunisia"], ["Sousse", 35.8256, 10.6084, "tunisia"],
    ["Algiers", 36.7538, 3.0588, "algeria"], ["Casablanca", 33.5731, -7.5898, "morocco"], ["Rabat", 34.0209, -6.8416, "morocco"],
    ["Cairo", 30.0444, 31.2357, "egypt"], ["Makkah", 21.3891, 39.8579, "makkah"], ["Madinah", 24.5247, 39.5692, "makkah"],
    ["Riyadh", 24.7136, 46.6753, "makkah"], ["Doha", 25.2854, 51.531, "gulf"], ["Dubai", 25.2048, 55.2708, "gulf"],
    ["Kuwait City", 29.3759, 47.9774, "gulf"], ["Amman", 31.9539, 35.9106, "mwl"], ["Istanbul", 41.0082, 28.9784, "turkey"],
    ["London", 51.5074, -0.1278, "mwl"], ["Paris", 48.8566, 2.3522, "france"], ["Berlin", 52.52, 13.405, "mwl"],
    ["Brussels", 50.8503, 4.3517, "mwl"], ["New York", 40.7128, -74.006, "isna"], ["Toronto", 43.6532, -79.3832, "isna"],
    ["Karachi", 24.8607, 67.0011, "karachi"], ["Lahore", 31.5204, 74.3587, "karachi"], ["Dhaka", 23.8103, 90.4125, "karachi"],
    ["Jakarta", -6.2088, 106.8456, "sea"], ["Kuala Lumpur", 3.139, 101.6869, "sea"],
  ];
  function julian(y, m, d) { if (m <= 2) { y -= 1; m += 12; } const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4); return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5; }
  function sunPos(jd) {
    const D = jd - 2451545.0;
    const g = fix(357.529 + 0.98560028 * D, 360), q = fix(280.459 + 0.98564736 * D, 360);
    const L = fix(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g), 360), e = 23.439 - 0.00000036 * D;
    const RA = fix(darctan2(dcos(e) * dsin(L), dcos(L)) / 15, 24);
    return { decl: darcsin(dsin(e) * dsin(L)), eqt: q / 15 - RA };
  }
  function compute(date, lat, lng, methodKey, asrFactor, offsets) {
    const m = METHODS[methodKey] || METHODS.mwl;
    const y = date.getFullYear(), mo = date.getMonth() + 1, d = date.getDate();
    const tz = -new Date(y, mo - 1, d, 12).getTimezoneOffset() / 60;
    const jd = julian(y, mo, d) - lng / (15 * 24);
    const midDay = t => fix(12 - sunPos(jd + t).eqt, 24);
    const angleTime = (angle, t, ccw) => { const decl = sunPos(jd + t).decl, noon = midDay(t); const T = darccos((-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat))) / 15; return noon + (ccw ? -T : T); };
    const asrT = (f, t) => { const decl = sunPos(jd + t).decl; return angleTime(-darccot(f + dtan(Math.abs(lat - decl))), t); };
    let t = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, sunset: 18, isha: 18 };
    for (let i = 0; i < 2; i++) {
      const p = k => t[k] / 24;
      const n = { fajr: angleTime(m.fajr, p("fajr"), true), sunrise: angleTime(0.833, p("sunrise"), true), dhuhr: midDay(p("dhuhr")), asr: asrT(asrFactor || 1, p("asr")), sunset: angleTime(0.833, p("sunset")) };
      n.isha = m.ishaMin ? n.sunset + m.ishaMin / 60 : angleTime(m.isha, p("isha"));
      t = n;
    }
    const off = offsets || {};
    const base = new Date(y, mo - 1, d, 0, 0, 0, 0).getTime();
    const at = (h, k) => new Date(base + (Math.round((h + tz - lng / 15) * 60) + (Number(off[k]) || 0)) * 60000);
    return { fajr: at(t.fajr, "fajr"), sunrise: at(t.sunrise, "sunrise"), dhuhr: at(t.dhuhr, "dhuhr"), asr: at(t.asr, "asr"), maghrib: at(t.sunset, "maghrib"), isha: at(t.isha, "isha") };
  }
  const PRAYERS = [["fajr", "Fajr", "الفجر"], ["dhuhr", "Dhuhr", "الظهر"], ["asr", "Asr", "العصر"], ["maghrib", "Maghrib", "المغرب"], ["isha", "Isha", "العشاء"]];
  root.PrayCalc = { compute, METHODS, CITIES, PRAYERS };
})(typeof self !== "undefined" ? self : this);
