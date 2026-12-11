/* ============================================================================
   PANCHANG MODULE — sections of this file, in order (search for the heading):
     • Small astronomy toolkit          Meeus low-precision Sun/Moon longitudes, Moon rise/set
     • Time helpers                     fmtTime, local-time conversion
     • Panchang element names (Hindi)   Tithi / Nakshatra / Yoga / Karana / Rashi / Ritu / Ayan / Masa
     • Next-transition finders          findNextChange and its two callers
     • Rahu Kaal / Yamagandam / Gulika, Abhijit, Brahma Muhurt, Bhadra
     • Choghadiya
     • Location handling                PCH state, profile/birth storage, Chandrabal / Tarabal
     • GPS location: due-process flow, geocoding, sun-times fetch
     • VRAT / TYOHAR and PUBLIC HOLIDAYS modules
     • pchRunCalculation                the one render pipeline
     • ELEMENT DETAIL PAGE              tap-for-timeline
     • (outside the IIFE) page switching, profile modal + photo crop, settings, footers
   ============================================================================ */


(function(){

  /* ── Small astronomy toolkit (Meeus low-precision Sun/Moon) ── */
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  function norm360(x) { x = x % 360; return x < 0 ? x + 360 : x; }
  function julianDay(date) {
    // date is a JS Date in UTC
    return date.getTime() / 86400000 + 2440587.5;
  }
  function T_fromJD(jd) { return (jd - 2451545.0) / 36525; }

  // Apparent geocentric ecliptic longitude of the Sun (degrees)
  function sunLongitude(jd) {
    const T = T_fromJD(jd);
    const L0 = norm360(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
    const M  = norm360(357.52911 + 35999.05029 * T - 0.0001537 * T * T);
    const Mr = M * D2R;
    const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(Mr)
            + (0.019993 - 0.000101 * T) * Math.sin(2 * Mr)
            + 0.000289 * Math.sin(3 * Mr);
    const trueLong = L0 + C;
    const omega = 125.04 - 1934.136 * T;
    // Empirical correction for the terms the low-precision (Meeus ch.25)
    // formula omits — Venus/Mars/Jupiter/Moon perturbations and a small
    // constant bias. Coefficients were least-squares fitted against the Swiss
    // Ephemeris apparent Sun over 1950-2100 (residual: 1.6 min std, 5 min max
    // of Sun motion, vs ~14 min max before). Keeps Sankranti / Rashi-change
    // timings from drifting by several minutes with the season.
    const pA = (153.23 + 22518.7541 * T) * D2R;
    const pB = (216.57 + 45037.5082 * T) * D2R;
    const pC = (312.69 + 32964.3577 * T) * D2R;
    const pD = (350.74 + 445267.1142 * T - 0.00144 * T * T) * D2R;
    const pH = (353.40 + 65928.7155 * T) * D2R;
    const corr = -0.00157
      + 0.00042 * Math.sin(pA) - 0.00128 * Math.cos(pA)
      - 0.00091 * Math.sin(pB) + 0.00123 * Math.cos(pB)
      + 0.00083 * Math.sin(pC) - 0.00178 * Math.cos(pC)
      + 0.00108 * Math.sin(pD) - 0.00143 * Math.cos(pD)
      - 0.00057 * Math.sin(pH) + 0.00050 * Math.cos(pH)
      + 0.00014 * Math.sin(L0 * D2R);
    const appLong = trueLong - 0.00569 - 0.00478 * Math.sin(omega * D2R) + corr;
    return norm360(appLong);
  }

  // Approximate ΔT = TT − UT in seconds (quadratic fit to Swiss Ephemeris ΔT, 2000-2050)
  function deltaTSeconds(jd) {
    let t = (jd - 2451545.0) / 365.25;
    t = Math.max(-30, Math.min(100, t));
    return 64.0 + 0.1528 * t + 0.001225 * t * t;
  }

  // Meeus ch.47 Table 47.A — periodic terms for Moon longitude, FULL 59-term set.
  // [D, M, M', F, coefficient in 1e-6 deg]
  const MOON_LON_TERMS = [
    [0,0,1,0,6288774],[2,0,-1,0,1274027],[2,0,0,0,658314],[0,0,2,0,213618],
    [0,1,0,0,-185116],[0,0,0,2,-114332],[2,0,-2,0,58793],[2,-1,-1,0,57066],
    [2,0,1,0,53322],[2,-1,0,0,45758],[0,1,-1,0,-40923],[1,0,0,0,-34720],
    [0,1,1,0,-30383],[2,0,0,-2,15327],[0,0,1,2,-12528],[0,0,1,-2,10980],
    [4,0,-1,0,10675],[0,0,3,0,10034],[4,0,-2,0,8548],[2,1,-1,0,-7888],
    [2,1,0,0,-6766],[1,0,-1,0,-5163],[1,1,0,0,4987],[2,-1,1,0,4036],
    [2,0,2,0,3994],[4,0,0,0,3861],[2,0,-3,0,3665],[0,1,-2,0,-2689],
    [2,0,-1,2,-2602],[2,-1,-2,0,2390],[1,0,1,0,-2348],[2,-2,0,0,2236],
    [0,1,2,0,-2120],[0,2,0,0,-2069],[2,-2,-1,0,2048],[2,0,1,-2,-1773],
    [2,0,0,2,-1595],[4,-1,-1,0,1215],[0,0,2,2,-1110],[3,0,-1,0,-892],
    [2,1,1,0,-810],[4,-1,-2,0,759],[0,2,-1,0,-713],[2,2,-1,0,-700],
    [2,1,-2,0,691],[2,-1,0,-2,596],[4,0,1,0,549],[0,0,4,0,537],
    [4,-1,0,0,520],[1,0,-2,0,-487],[2,1,0,-2,-399],[0,0,2,-2,-381],
    [1,1,1,0,351],[3,0,-2,0,-340],[4,0,-3,0,330],[2,-1,2,0,327],
    [0,2,1,0,-323],[1,1,-1,0,299],[2,0,3,0,294]
  ];

  // Geocentric apparent ecliptic longitude of the Moon (degrees) — full Meeus ch.47
  // series + ΔT (UT→TT) + nutation in longitude, so it is consistent with the
  // apparent Sun above (tithi = Moon − Sun).
  function moonLongitude(jd) {
    const jde = jd + deltaTSeconds(jd) / 86400;   // TT
    const T = T_fromJD(jde);
    const T2 = T*T, T3 = T2*T, T4 = T3*T;
    const Lp = norm360(218.3164477 + 481267.88123421 * T - 0.0015786*T2 + T3/538841 - T4/65194000);
    const D  = norm360(297.8501921 + 445267.1114034 * T - 0.0018819*T2 + T3/545868 - T4/113065000);
    const M  = norm360(357.5291092 + 35999.0502909 * T - 0.0001536*T2 + T3/24490000);
    const Mp = norm360(134.9633964 + 477198.8675055 * T + 0.0087414*T2 + T3/69699 - T4/14712000);
    const F  = norm360(93.2720950 + 483202.0175233 * T - 0.0036539*T2 - T3/3526000 + T4/863310000);
    const Dr = D*D2R, Mr = M*D2R, Mpr = Mp*D2R, Fr = F*D2R;
    const E = 1 - 0.002516 * T - 0.0000074 * T2;
    let dL = 0;
    for (let i = 0; i < MOON_LON_TERMS.length; i++) {
      const t = MOON_LON_TERMS[i];
      let c = t[4];
      const am = Math.abs(t[1]);
      if (am === 1) c *= E; else if (am === 2) c *= E * E;
      dL += c * Math.sin(t[0]*Dr + t[1]*Mr + t[2]*Mpr + t[3]*Fr);
    }
    // Additive terms (Venus, Jupiter, flattening)
    const A1 = (119.75 + 131.849 * T) * D2R;
    const A2 = (53.09 + 479264.290 * T) * D2R;
    dL += 3958 * Math.sin(A1) + 1962 * Math.sin(Lp * D2R - Fr) + 318 * Math.sin(A2);
    // Nutation in longitude (arcsec → deg), main terms
    const Om = (125.04452 - 1934.136261 * T) * D2R;
    const Ls = (280.4665 + 36000.7698 * T) * D2R;
    const dpsi = (-17.20 * Math.sin(Om) - 1.32 * Math.sin(2*Ls) - 0.23 * Math.sin(2*Lp*D2R) + 0.21 * Math.sin(2*Om)) / 3600;
    return norm360(Lp + dL / 1000000 + dpsi);
  }

  function sunMoonLongitudes(jd) {
    return { sun: sunLongitude(jd), moon: moonLongitude(jd) };
  }

  /* ── Local mean solar time helpers ── */
  function toDate(jd) { return new Date((jd - 2440587.5) * 86400000); }
  function fmtTime(date, tzOffsetMin) {
    if (!date) return '—';
    const local = new Date(date.getTime() + tzOffsetMin * 60000);
    let h = local.getUTCHours(), m = local.getUTCMinutes();
    const ampm = h >= 12 ? 'PM' : 'AM';
    let h12 = h % 12; if (h12 === 0) h12 = 12;
    return h12 + ':' + String(m).padStart(2,'0') + ' ' + ampm;
  }
  function addMinutes(date, mins) { return new Date(date.getTime() + mins * 60000); }
  // Converts a timezone-less local ISO string ("YYYY-MM-DDTHH:MM") that
  // represents wall-clock time AT tzOffsetMin (minutes east of UTC) into a
  // Date object holding the correct absolute UTC instant.
  function parseLocalISOToUTCDate(isoStr, tzOffsetMin) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(isoStr);
    if (!m) return null;
    const [, y, mo, d, h, mi] = m.map(Number);
    return new Date(Date.UTC(y, mo - 1, d, h, mi) - tzOffsetMin * 60000);
  }

  /* ── Rise/set search for the Moon (Sun rise/set comes from Open-Meteo) ──
     Standard altitude-crossing search using topocentric-ish geocentric
     approximation (adequate for a best-effort Panchang display). ── */
  function moonEquatorial(jd) {
    const T = T_fromJD(jd);
    const lambda = moonLongitude(jd) * D2R;
    // approximate ecliptic latitude of Moon (short series, few terms)
    const D  = norm360(297.8501921 + 445267.1114034 * T) * D2R;
    const M  = norm360(357.5291092 + 35999.0502909 * T) * D2R;
    const Mp = norm360(134.9633964 + 477198.8675055 * T) * D2R;
    const F  = norm360(93.2720950 + 483202.0175233 * T) * D2R;
    let beta = 5128122 * Math.sin(F) + 280602 * Math.sin(Mp + F) + 277693 * Math.sin(Mp - F)
             + 173237 * Math.sin(2*D - F) + 55413 * Math.sin(2*D - Mp + F) + 45115 * Math.sin(2*D - Mp - F);
    beta = (beta / 1000000) * D2R;
    const eps = (23.4392911 - 0.0130042 * T) * D2R;
    const ra = Math.atan2(Math.sin(lambda)*Math.cos(eps) - Math.tan(beta)*Math.sin(eps), Math.cos(lambda));
    const dec = Math.asin(Math.sin(beta)*Math.cos(eps) + Math.cos(beta)*Math.sin(eps)*Math.sin(lambda));
    return { ra: norm360(ra*R2D), dec: dec*R2D };
  }
  /* ── Moon image on the चंद्रोदय tile ──
     One static photo (images/moon.webp, north up) + an SVG shadow. From the Sun's and Moon's RA/Dec:
       k  = illuminated fraction = (1 − cos ψ) / 2, ψ = Sun–Moon elongation
       χ  = position angle of the bright limb (Meeus 48.5), measured from celestial north towards east
       q  = parallactic angle of the Moon at this place and time (Meeus 14.1)
     The whole disc is turned by q (celestial north relative to the zenith) and the shadow by −χ inside it, so the
     lit side and the tilt match what an observer at this place sees (the image's "up" is the zenith). */
  function pchMoonPhaseGeom(jd, lat, lon) {
    const T = T_fromJD(jd), eps = (23.4392911 - 0.0130042 * T) * D2R, ls = sunLongitude(jd) * D2R;
    const as = Math.atan2(Math.cos(eps) * Math.sin(ls), Math.cos(ls)), ds = Math.asin(Math.sin(eps) * Math.sin(ls));
    const m = moonEquatorial(jd), am = m.ra * D2R, dm = m.dec * D2R;
    const cosPsi = Math.sin(ds) * Math.sin(dm) + Math.cos(ds) * Math.cos(dm) * Math.cos(as - am);
    const k = (1 - cosPsi) / 2;
    const chi = Math.atan2(Math.cos(ds) * Math.sin(as - am), Math.sin(ds) * Math.cos(dm) - Math.cos(ds) * Math.sin(dm) * Math.cos(as - am)) * R2D;
    const H = (gmst(jd) + lon - m.ra) * D2R, ph = lat * D2R;
    const q = Math.atan2(Math.sin(H), Math.tan(ph) * Math.cos(dm) - Math.sin(dm) * Math.cos(H)) * R2D;
    const waxing = norm360(moonLongitude(jd) - sunLongitude(jd)) < 180;
    return { k: k, chi: chi, q: q, waxing: waxing };
  }
  function pchPaintMoon(jd, lat, lon) {
    const box = document.getElementById('pch-moon-svg');
    if (!box || lat === null || lon === null) return;
    const g = pchMoonPhaseGeom(jd, lat, lon), k = g.k, t = Math.abs(1 - 2 * k).toFixed(4);
    // dark part with the bright limb "up": lower half-disc + terminator half-ellipse (crescent: bulges up; gibbous: down)
    const d = k > 0.995 ? '' : k < 0.005 ? 'M-1 0A1 1 0 1 0 1 0A1 1 0 1 0 -1 0Z' : 'M-1 0A1 1 0 0 0 1 0A1 ' + t + ' 0 0 ' + (k < 0.5 ? 0 : 1) + ' -1 0Z';
    document.getElementById('pch-moon-turn').setAttribute('transform', 'rotate(' + g.q.toFixed(1) + ')');
    const sh = document.getElementById('pch-moon-shadow');
    sh.setAttribute('d', d); sh.setAttribute('transform', 'rotate(' + (-g.chi).toFixed(1) + ')');
    const pct = Math.round(k * 100);
    box.setAttribute('aria-label', 'चंद्रमा ' + pct + '% प्रकाशित, ' + (g.waxing ? 'शुक्ल' : 'कृष्ण') + ' पक्ष');
    // the same moon (turn + shadow) is shown in the running Chandra hora: keep every copy in step with the tile
    PCH_MOON_LOOK.turn = 'rotate(' + g.q.toFixed(1) + ')'; PCH_MOON_LOOK.d = d; PCH_MOON_LOOK.shadowTurn = 'rotate(' + (-g.chi).toFixed(1) + ')';
    document.querySelectorAll('svg.pch-moon-copy').forEach(function (c) {
      const t = c.querySelector('.pch-moon-copy-turn'), s2 = c.querySelector('.pch-moon-shadow');
      if (t) t.setAttribute('transform', PCH_MOON_LOOK.turn);
      if (s2) { s2.setAttribute('d', PCH_MOON_LOOK.d); s2.setAttribute('transform', PCH_MOON_LOOK.shadowTurn); }
    });
  }
  // Last painted look of the Moon tile (rotation by the parallactic angle, phase shadow), reused by pchMoonCopySVG
  const PCH_MOON_LOOK = { turn: '', d: '', shadowTurn: '' };
  let pchMoonCopySeq = 0;
  function pchMoonCopySVG(cls) {
    const id = 'pch-moon-clip-c' + (++pchMoonCopySeq);
    return '<svg class="pch-moon-copy ' + (cls || '') + '" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="-1.02 -1.02 2.04 2.04" aria-hidden="true" focusable="false">'
      + '<defs><clipPath id="' + id + '"><circle r="1"/></clipPath></defs>'
      + '<g class="pch-moon-copy-turn" clip-path="url(#' + id + ')"' + (PCH_MOON_LOOK.turn ? ' transform="' + PCH_MOON_LOOK.turn + '"' : '') + '>'
      + '<image href="' + PCH_MOON_IMG + '" xlink:href="' + PCH_MOON_IMG + '" x="-1" y="-1" width="2" height="2" preserveAspectRatio="none"/>'
      + '<path class="pch-moon-shadow" d="' + PCH_MOON_LOOK.d + '"' + (PCH_MOON_LOOK.shadowTurn ? ' transform="' + PCH_MOON_LOOK.shadowTurn + '"' : '') + '/></g>'
      + '<circle class="pch-moon-rim" r="0.99"/></svg>';
  }
  const PCH_MOON_IMG = 'images/moon.webp?v=4';
  function gmst(jd) {
    const T = T_fromJD(jd);
    let g = 280.46061837 + 360.98564736629*(jd-2451545.0) + 0.000387933*T*T - T*T*T/38710000;
    return norm360(g);
  }
  function moonAltitude(jd, lat, lon) {
    const eq = moonEquatorial(jd);
    const lst = norm360(gmst(jd) + lon);
    let ha = norm360(lst - eq.ra);
    if (ha > 180) ha -= 360;
    const har = ha * D2R, decr = eq.dec * D2R, latr = lat * D2R;
    const alt = Math.asin(Math.sin(latr)*Math.sin(decr) + Math.cos(latr)*Math.cos(decr)*Math.cos(har));
    return alt * R2D;
  }
  // Moonrise / moonset. moonAltitude() is the GEOCENTRIC altitude of the Moon's centre, so
  // (Meeus ch.15) the Moon's upper limb touches the refracted horizon when that altitude
  // is +0.125 deg (= 0.7275 * horizontal parallax - 34' refraction). Scan in 10-min steps
  // for the sign change of (altitude - 0.125), then bisect each crossing to well under a
  // second. The window extends up to 48h past the start because the Moon rises ~50 min
  // later each day, so a rise late in the day often doesn't set until after the next
  // midnight - a 24h window would miss that set and show N/A.
  function findMoonRiseSet(jdStartUTC, lat, lon) {
    const H0 = 0.125;
    const f = function (jd) { return moonAltitude(jd, lat, lon) - H0; };
    // exact time of the sign change of f inside [lo, hi]
    const crossing = function (lo, hi) {
      const negLo = f(lo) < 0;
      for (let i = 0; i < 14; i++) {               // 10 min / 2^14 = 0.04 s
        const mid = (lo + hi) / 2;
        if ((f(mid) < 0) === negLo) lo = mid; else hi = mid;
      }
      return (lo + hi) / 2;
    };
    const stepMin = 10;
    const maxMin = 2880; // 48h
    let prevJD = jdStartUTC, prevAlt = f(prevJD);
    let rise = null, set = null;
    for (let m = stepMin; m <= maxMin; m += stepMin) {
      const jd = jdStartUTC + m / 1440;
      const alt = f(jd);
      if (!rise && prevAlt < 0 && alt >= 0) rise = crossing(prevJD, jd);
      if (!set && prevAlt >= 0 && alt < 0) set = crossing(prevJD, jd);
      prevJD = jd; prevAlt = alt;
      if (rise && set) break;
    }
    return { riseJD: rise, setJD: set };
  }
  // JD (UTC) of the most recent LOCAL midnight at or before `date`, for a zone `tzMin`
  // minutes east of UTC. (A plain Math.floor(julianDay(..)) would start the window at
  // 12:00 UTC, i.e. the evening before in India, and could return yesterday's event.)
  function localMidnightJD(date, tzMin) {
    const localMs = date.getTime() + tzMin * 60000;
    return julianDay(new Date(Math.floor(localMs / 86400000) * 86400000 - tzMin * 60000));
  }

  /* ── Panchang element names (Hindi) ── */
  const TITHI_NAMES = ['प्रतिपदा','द्वितीया','तृतीया','चतुर्थी','पंचमी','षष्ठी','सप्तमी','अष्टमी','नवमी','दशमी','एकादशी','द्वादशी','त्रयोदशी','चतुर्दशी','पूर्णिमा','प्रतिपदा','द्वितीया','तृतीया','चतुर्थी','पंचमी','षष्ठी','सप्तमी','अष्टमी','नवमी','दशमी','एकादशी','द्वादशी','त्रयोदशी','चतुर्दशी','अमावस्या'];
  const NAKSHATRA_NAMES = ['अश्विनी','भरणी','कृत्तिका','रोहिणी','मृगशिरा','आर्द्रा','पुनर्वसु','पुष्य','आश्लेषा','मघा','पूर्वा फाल्गुनी','उत्तरा फाल्गुनी','हस्त','चित्रा','स्वाति','विशाखा','अनुराधा','ज्येष्ठा','मूल','पूर्वाषाढ़ा','उत्तराषाढ़ा','श्रवण','धनिष्ठा','शतभिषा','पूर्वाभाद्रपद','उत्तराभाद्रपद','रेवती'];
  const YOGA_NAMES = ['विष्कुंभ','प्रीति','आयुष्मान','सौभाग्य','शोभन','अतिगंड','सुकर्मा','धृति','शूल','गंड','वृद्धि','ध्रुव','व्याघात','हर्षण','वज्र','सिद्धि','व्यतीपात','वरीयान','परिघ','शिव','सिद्ध','साध्य','शुभ','शुक्ल','ब्रह्म','ऐंद्र','वैधृति'];
  const KARANA_NAMES = ['किंस्तुघ्न','बव','बालव','कौलव','तैतिल','गरज','वणिज','विष्टि (भद्रा)','शकुनि','चतुष्पद','नाग'];
  const WEEKDAY_NAMES = ['रविवार','सोमवार','मंगलवार','बुधवार','गुरुवार','शुक्रवार','शनिवार'];
  const RASHI_NAMES = ['मेष','वृषभ','मिथुन','कर्क','सिंह','कन्या','तुला','वृश्चिक','धनु','मकर','कुंभ','मीन'];
  // Traditional 6 Hindu Vaidik Ritus (seasons), each spanning 60° of the
  // Sun's sidereal (nirayana) longitude starting from Mesha (Aries) 0°.
  const RITU_NAMES = ['वसंत ऋतु','ग्रीष्म ऋतु','वर्षा ऋतु','शरद ऋतु','हेमंत ऋतु','शिशिर ऋतु'];

  // Lahiri (Chitrapaksha) mean ayanamsa, degrees — fitted to the Swiss
  // Ephemeris Lahiri value over 1900-2100 (max error < 0.001 s of arc; the
  // true curve is essentially linear, ~50.27"/yr, with a tiny quadratic term).
  // The previous fit ran ~0.017° low in 2026 (and drifted to ~0.085° by 2100),
  // which made every Sankranti / Rashi change fire ~25-30 min too EARLY.
  // The Sun's apparent longitude below already includes nutation, so the MEAN
  // ayanamsa is the correct one to subtract.
  // The constant term carries a +0.0061° (~9 min of Sun motion) calibration to
  // the published Drik Panchang Sankranti moments (Makar 2025/26/27/28, Kark
  // 2026/27): with it the app agrees with Drik to within ~2 min, including
  // for years that were not used for the calibration.
  function ayanamsa(jd) {
    const x = (jd - 2451545.0) / 365.25 + 100; // years since 1900
    return 22.46661 + 0.01396274 * x + 0.0000000307 * x * x;
  }
  function siderealLongitude(tropicalLong, jd) {
    return norm360(tropicalLong - ayanamsa(jd));
  }
  function getChandraRashi(moonTropicalLong, jd) {
    const sidereal = siderealLongitude(moonTropicalLong, jd);
    return RASHI_NAMES[Math.floor(sidereal / 30)];
  }
  // Drik Ritu (matches drikpanchang.com's "Indian Seasons"): unlike Rashi/
  // Nakshatra, which are sidereal (nirayana), the 6 Ritus are pinned to the
  // Sun's TROPICAL (sayana) longitude — i.e. to the real solstices/equinox,
  // not to the precessing sidereal zodiac. Confirmed against drikpanchang's
  // published cut points: Grishma begins when the Sun enters tropical
  // Vrishabha (~Apr 20), Varsha at the Summer Solstice/tropical Karka
  // (~Jun 21), Sharad at tropical Kanya (~Aug 23), Hemant at tropical
  // Vrishchika (~Oct 23), Shishir at the Winter Solstice/tropical Makara
  // (~Dec 22), and Vasant at tropical Meena (~Feb 19) — i.e. Ritu boundaries
  // sit exactly 30° "behind" the sidereal Rashi boundaries, at Sun tropical
  // longitude 30/90/150/210/270/330. This never drifts with ayanamsa (the
  // sidereal-based scheme did, and the old civil-calendar-month
  // approximation was off by ~3 weeks from the real dates above).
  function drikRituIndexAt(jd) {
    return Math.floor(norm360(sunLongitude(jd) + 30) / 60);
  }
  function getDrikRitu(jd) {
    return RITU_NAMES[drikRituIndexAt(jd)];
  }
  // Ayan (half-year), on the traditional NIRAYANA (sidereal) basis — unlike
  // the Ritus above, Ayan is tied to Sankranti, not to the real solstice:
  // Uttarayan  = Makar Sankranti -> Karka Sankranti (sidereal Sun 270° -> 90°,
  //              starts ~14/15 Jan),
  // Dakshinayan = Karka Sankranti -> Makar Sankranti (sidereal 90° -> 270°,
  //              starts ~16/17 Jul, ends ~14/15 Jan).
  // (The old tropical 90°/270° test ended Dakshinayan on ~22 Dec, which
  // contradicted the Sankranti dates shown elsewhere in the app.)
  function ayanIndexAt(jd) {
    const lon = siderealLongitude(sunLongitude(jd), jd);
    return (lon >= 90 && lon < 270) ? 1 : 0;
  }
  function getAyan(jd) {
    return ayanIndexAt(jd) === 1 ? 'दक्षिणायन' : 'उत्तरायण';
  }

  function getTithi(sun, moon) {
    const diff = norm360(moon - sun);
    const idx = Math.floor(diff / 12);
    const paksha = idx < 15 ? 'शुक्ल पक्ष' : 'कृष्ण पक्ष';
    return { name: TITHI_NAMES[idx], index: idx, paksha: paksha };
  }
  // Nakshatra and Yoga are sidereal (nirayana) divisions — both need the
  // ayanamsa subtracted, unlike Tithi/Karana whose ayanamsa terms cancel
  // out because they're computed from a Moon-minus-Sun difference.
  function getNakshatra(moonTropicalLong, jd) {
    const sidereal = siderealLongitude(moonTropicalLong, jd);
    const idx = Math.floor(sidereal / (360/27));
    return NAKSHATRA_NAMES[idx];
  }
  function getYoga(sunTropicalLong, moonTropicalLong, jd) {
    const siderealSun = siderealLongitude(sunTropicalLong, jd);
    const siderealMoon = siderealLongitude(moonTropicalLong, jd);
    const idx = Math.floor(norm360(siderealSun + siderealMoon) / (360/27));
    return YOGA_NAMES[idx];
  }
  function karanaName(idx) {            // karana-index (0–59) → name
    if (idx === 0) return KARANA_NAMES[0];
    if (idx === 57) return KARANA_NAMES[8];
    if (idx === 58) return KARANA_NAMES[9];
    if (idx === 59) return KARANA_NAMES[10];
    return KARANA_NAMES[1 + ((idx - 1) % 7)];
  }
  function getKarana(sun, moon) { return karanaName(Math.floor(norm360(moon - sun) / 6)); }
  function vikramSamvat(date) {
    const y = date.getFullYear(), m = date.getMonth() + 1;
    return (m >= 4 ? y + 57 : y + 56);
  }
  // Vikram Samvat in force at an instant (JD). The new year starts at Chaitra
  // Shukla Pratipada — the New Moon that opens the Chaitra amanta month (mid
  // March to mid April) — not on 1 April, so the year flips on that exact instant.
  // Amanta month index 0 = Chaitra … 11 = Phalguna. Chaitra..Margashirsha (0-8)
  // always fall after the new year within the same Gregorian year; Paush (9) spans
  // Dec–Jan; Magha/Phalguna (10, 11) fall in Jan–Mar, i.e. before the new year.
  function vikramSamvatAt(jd) {
    const tz = (PCH && PCH.tzOffsetMin) || 330;
    const local = toDate(jd + tz / 1440);
    const y = local.getUTCFullYear(), mo = local.getUTCMonth() + 1;
    const m = amantaMasaIndexFixed(jd);
    // Margashirsha (8) can spill into early January, which is still the old year — so months 0-8 only count as the new year from March on.
    const newYear = (m <= 8) ? (mo >= 3) : (m === 9 && mo >= 6);
    return newYear ? y + 57 : y + 56;
  }

  const MASA_NAMES = ['चैत्र','वैशाख','ज्येष्ठ','आषाढ़','श्रावण','भाद्रपद','आश्विन','कार्तिक','मार्गशीर्ष','पौष','माघ','फाल्गुन'];
  function getSuryaRashi(sunTropicalLong, jd) {
    const sidereal = siderealLongitude(sunTropicalLong, jd);
    return RASHI_NAMES[Math.floor(sidereal / 30)];
  }
  // Index-at helpers for locating the next Rashi transition (Sankranti for
  // the Sun, ~once a month; Rashi change for the Moon, roughly every 2.25
  // days) via findNextTransitionSlow's coarse-scan-then-bisect approach.
  function suryaRashiIndexAt(jd) {
    return Math.floor(siderealLongitude(sunLongitude(jd), jd) / 30);
  }
  function chandraRashiIndexAt(jd) {
    return Math.floor(siderealLongitude(moonLongitude(jd), jd) / 30);
  }
  // A lunar (Amanta) month's name must stay fixed for its whole span — it
  // is only allowed to change at the Amavasya that starts the next month,
  // never mid-month. So we anchor the masa to the Sun's sidereal rashi AT
  // THE START of the current Amanta month (the most recent New Moon), not
  // to the Sun's live position "right now". Using the live position was a
  // bug: whenever a Sankranti (Sun changing sidereal rashi) fell partway
  // through an ongoing lunar month, the displayed masa would silently jump
  // to the next name mid-month even though no Amavasya/Purnima had passed.
  //
  // findAmantaMasaStartJD scans backward until it finds the tail of the
  // *previous* month (tithi index 29, Krishna Chaturdashi/Amavasya), then
  // reuses findNextTransition to bisect the precise Amavasya-end instant —
  // i.e. the moment the current Amanta month began.
  function findAmantaMasaStartJD(jd) {
    const stepDays = 0.25; // 6-hour steps, back up to 40 days
    // If jd itself falls on tithi index 29 (the Amavasya day), step back
    // 1.5 days first — more than a tithi's max duration (~26h) — so the
    // scan starts strictly *after* exiting that occurrence. Otherwise the
    // very first check would self-match jd's own Amavasya and hand off to
    // findNextTransition, which searches *forward* from there and would
    // return the *upcoming* month-start (hours away) instead of the
    // current month's actual start (~29.5 days earlier) — making the
    // Amavasya day itself look like it already belonged to the next
    // amanta month (e.g. 12 Aug 2026, Shravan/Hariyali Amavasya, was
    // showing as "Bhadrapad" instead of "Shravan").
    //
    // For every other tithi, jd itself is the correct starting point —
    // unconditionally offsetting would skip past any transition that
    // falls between (jd - 1.5) and jd (e.g. jd on tithi 0, the day right
    // after Amavasya, needs that very transition, not one further back).
    let cur = (tithiIndexAt(jd) === 29) ? jd - 1.5 : jd;
    for (let i = 0; i < 160; i++) {
      if (tithiIndexAt(cur) === 29) return findNextTransition(cur, tithiIndexAt);
      cur -= stepDays;
    }
    return jd; // fallback (should not happen — no lunar month exceeds ~30 days)
  }
  // Forward counterpart of findAmantaMasaStartJD: finds the NEXT Amavasya
  // boundary (tithi 29→0 crossing) strictly after afterJD, i.e. the end of
  // the Amanta month that starts at afterJD.
  function findNextAmavasyaJD(afterJD) {
    const stepDays = 0.25;
    let cur = afterJD + 0.01;
    for (let i = 0; i < 160; i++) {
      if (tithiIndexAt(cur) === 29) return findNextTransition(cur, tithiIndexAt);
      cur += stepDays;
    }
    return afterJD; // fallback
  }
  // A month's masa is named after the rashi the Sun ENTERS via Sankranti
  // during that lunar month (not the rashi it was in at the start) — e.g.
  // if the Sun crosses into Karka partway through a lunar month, that whole
  // month is Ashadh, even though it began while the Sun was still in
  // Mithuna. If NO Sankranti falls inside the month (rashi at start ==
  // rashi at end), the month has no solar transit of its own — that makes
  // it Adhik (intercalary) Masa, which by convention borrows the name of
  // the following (regular) month, found by recursing forward.
  function amantaMasaIndexForMonth(startJD, endJD, depth) {
    depth = depth || 0;
    const rStart = Math.floor(siderealLongitude(sunLongitude(startJD), startJD) / 30);
    const rEnd = Math.floor(siderealLongitude(sunLongitude(endJD), endJD) / 30);
    if (rStart !== rEnd || depth > 3) return rEnd;
    const nextEndJD = findNextAmavasyaJD(endJD);
    return amantaMasaIndexForMonth(endJD, nextEndJD, depth + 1);
  }
  // amantaMasaIndexFixed is called for many nearby `jd` values in quick
  // succession — once per day when building the Vrat/Tyohar list (up to
  // ~365 calls per render), and again at every coarse-scan step when
  // findNextTransitionSlow hunts for the next Purnimant Masa boundary.
  // Each *uncached* call independently re-scans up to 40 days backward and
  // forward (findAmantaMasaStartJD / findNextAmavasyaJD) to relocate the
  // current Amanta month — expensive, and almost always redundant, since
  // the Amanta month a given jd falls in changes only once every ~29.5
  // days. Caching the last-resolved [startJD, endJD) window turns the
  // overwhelmingly common case (the next jd asked about is still inside
  // that same window) into an O(1) lookup instead of a fresh ~40-day scan.
  // A handful of recent windows (most-recent-first) rather than just one: anything that looks at
  // neighbouring months — the Masa/Paksha timeline looks back to the previous month and ahead to
  // the next — would otherwise evict and recompute (~2,000 Sun/Moon evaluations each) in a loop.
  const _AMANTA_WINDOW_SLOTS = 6;
  const _amantaMasaWindows = []; // [{ startJD, endJD, idx }, …]
  function amantaMasaIndexFixed(jd) {
    for (let i = 0; i < _amantaMasaWindows.length; i++) {
      const w = _amantaMasaWindows[i];
      if (jd >= w.startJD && jd < w.endJD) {
        if (i > 0) { _amantaMasaWindows.splice(i, 1); _amantaMasaWindows.unshift(w); }
        return w.idx;
      }
    }
    const startJD = findAmantaMasaStartJD(jd);
    const endJD = findNextAmavasyaJD(startJD);
    const idx = amantaMasaIndexForMonth(startJD, endJD);
    _amantaMasaWindows.unshift({ startJD: startJD, endJD: endJD, idx: idx });
    if (_amantaMasaWindows.length > _AMANTA_WINDOW_SLOTS) _amantaMasaWindows.pop();
    return idx;
  }
  // Purnimant masa: the fixed Amanta-month index (see above), shifted
  // forward by one month during Krishna Paksha, since in the Purnimanta
  // scheme the month name carries over from the preceding Purnima until
  // the next one (e.g. Amanta Ashwin Krishna Paksha = Purnimanta Kartik
  // Krishna Paksha, as with Diwali).
  function getPurnimantMasa(jd, tithiIndex) {
    let idx = amantaMasaIndexFixed(jd);
    if (tithiIndex >= 15) idx = (idx + 1) % 12;
    return MASA_NAMES[idx];
  }
  // Disha Shool: the direction one should avoid traveling towards on a given
  // weekday, per traditional Vaidik Panchang convention.
  // रविवार-पश्चिम, सोमवार-पूर्व, मंगलवार-उत्तर, बुधवार-उत्तर,
  // गुरुवार-दक्षिण, शुक्रवार-पश्चिम, शनिवार-पूर्व
  const DISHA_SHOOL_NAMES = ['पश्चिम','पूर्व','उत्तर','उत्तर','दक्षिण','पश्चिम','पूर्व'];
  function getDishaShool(weekdayIdx) {
    return DISHA_SHOOL_NAMES[weekdayIdx];
  }

  /* ── Next-transition finder for Tithi/Nakshatra/Yoga/Karana ──
     Scans forward in 5-min steps (up to ~2 days) for the index (as returned
     by indexFn(jd)) to change, then bisects to refine the crossing time. */
  function findNextChange(jdNow, indexFn, stepDays, maxIter) {
    const startIdx = indexFn(jdNow);
    let jd = jdNow;
    for (let i = 0; i < maxIter; i++) {
      jd += stepDays;
      if (indexFn(jd) !== startIdx) {
        let lo = jd - stepDays, hi = jd;
        for (let b = 0; b < 20; b++) {
          const mid = (lo + hi) / 2;
          if (indexFn(mid) === startIdx) lo = mid; else hi = mid;
        }
        return hi;
      }
    }
    return null;
  }
  function findNextTransition(jdNow, indexFn) { return findNextChange(jdNow, indexFn, 5 / 1440, 600); }
  function tithiIndexAt(jd) {
    const { sun, moon } = sunMoonLongitudes(jd);
    return Math.floor(norm360(moon - sun) / 12);
  }
  function nakshatraIndexAt(jd) {
    const moon = moonLongitude(jd);
    return Math.floor(siderealLongitude(moon, jd) / (360 / 27));
  }
  function yogaIndexAt(jd) {
    const sun = sunLongitude(jd), moon = moonLongitude(jd);
    const s = siderealLongitude(sun, jd), m = siderealLongitude(moon, jd);
    return Math.floor(norm360(s + m) / (360 / 27));
  }
  function karanaIndexAt(jd) {
    const { sun, moon } = sunMoonLongitudes(jd);
    return Math.floor(norm360(moon - sun) / 6);
  }
  function purnimantMasaIndexAt(jd) {
    const { sun, moon } = sunMoonLongitudes(jd);
    const tIdx = Math.floor(norm360(moon - sun) / 12);
    let idx = amantaMasaIndexFixed(jd);
    if (tIdx >= 15) idx = (idx + 1) % 12;
    return idx;
  }
  // Coarser-step counterpart of findNextTransition, for quantities that can
  // stay unchanged for many days (Paksha: up to ~15 days; Purnimant Masa:
  // also changes only at a Paksha boundary, so ~15 days max) — scans in
  // 6-hour steps up to maxDays out, then bisects for a precise crossing.
  function findNextTransitionSlow(jdNow, indexFn, maxDays) {
    return findNextChange(jdNow, indexFn, 0.25, Math.ceil((maxDays || 20) / 0.25));
  }
  // Next Ritu transition: the Sun's tropical longitude next crosses one of
  // the six 30°/90°/150°/210°/270°/330° boundaries (see drikRituIndexAt).
  // Each Ritu spans ~61 days, so 65 is a safe search window.
  function findRituTransitionJD(jdNow) {
    return findNextTransitionSlow(jdNow, drikRituIndexAt, 65);
  }

  /* ── Rahu Kaal / Yamagandam / Gulika Kaal — divide sunrise→sunset into 8 equal parts ── */
  const RAHU_SLOT   = [8,2,7,5,6,4,3]; // Sun..Sat -> slot index (1-8), classic table
  const YAMA_SLOT    = [5,4,3,2,1,7,6];
  const GULIKA_SLOT  = [7,6,5,4,3,2,1];
  function kaalWindow(sunrise, sunset, weekdayIdx, slotTable) {
    const totalMin = (sunset - sunrise) / 60000;
    const part = totalMin / 8;
    const slot = slotTable[weekdayIdx]; // 1-indexed
    const start = addMinutes(sunrise, (slot - 1) * part);
    const end = addMinutes(sunrise, slot * part);
    return { start, end };
  }
  function abhijitWindow(sunrise, sunset) {
    // 8th of the 15 day-muhurtas (sunrise→sunset ÷ 15), centred on local midday — so it is ~48 min only at the
    // equinox and shorter in winter / longer in summer (Drik Panchang, Muhurta Chintamani).
    const noon = new Date((sunrise.getTime() + sunset.getTime()) / 2);
    const half = (sunset - sunrise) / 60000 / 15 / 2;
    return { start: addMinutes(noon, -half), end: addMinutes(noon, half) };
  }
  // Brahma Muhurt: the 48-minute window ending 48 minutes before sunrise
  // (i.e. starting 1h36m before sunrise) — the traditional pre-dawn period
  // considered most auspicious for waking, meditation and study.
  function brahmaMuhurtWindow(sunrise) {
    return { start: addMinutes(sunrise, -96), end: addMinutes(sunrise, -48) };
  }
  // Bhadra Kaal: the span(s) of the day governed by the Vishti karana —
  // traditionally considered inauspicious for starting new/auspicious work.
  // Karana index (0-59, per karanaIndexAt) maps to Vishti when it falls on
  // one of the 7 repeating movable karanas at cycle-position 7 (Bava,
  // Balava, Kaulava, Taitila, Garija, Vanija, Vishti), i.e. indices
  // 7,14,21,28,35,42,49,56 — matching the same mapping used by getKarana().
  function isVishtiKaranaIdx(idx) {
    if (idx < 1 || idx > 56) return false; // excludes fixed karanas (0, 57-59)
    return ((idx - 1) % 7) === 6;
  }
  // Scans the local calendar day (00:00–24:00) in 5-min steps for Vishti
  // karana runs, then bisects each run's edges for a precise start/end.
  function findBhadraKaalToday(jdMidnightUTC) {
    const stepMin = 5;
    const runsRaw = [];
    let runStart = null;
    for (let m = 0; m <= 1440; m += stepMin) {
      const jd = jdMidnightUTC + m / 1440;
      const vishti = isVishtiKaranaIdx(karanaIndexAt(jd));
      if (vishti && runStart === null) runStart = jd;
      if (!vishti && runStart !== null) { runsRaw.push([runStart, jd]); runStart = null; }
    }
    if (runStart !== null) runsRaw.push([runStart, jdMidnightUTC + 1]);
    if (!runsRaw.length) return null;
    const refine = (jd, wasVishtiBefore) => {
      let lo = jd - stepMin/1440, hi = jd;
      for (let b = 0; b < 20; b++) {
        const mid = (lo + hi) / 2;
        const v = isVishtiKaranaIdx(karanaIndexAt(mid));
        if (v === wasVishtiBefore) lo = mid; else hi = mid;
      }
      return hi;
    };
    const [rs, re] = runsRaw[0];
    const start = rs === jdMidnightUTC ? rs : refine(rs, false);
    const end = re === jdMidnightUTC + 1 ? re : refine(re, true);
    return { start: toDate(start), end: toDate(end) };
  }

  /* ── Choghadiya ── */
  const CHOGH_DAY_SEQ = {
    0: ['उद्वेग','चर','लाभ','अमृत','काल','शुभ','रोग','उद्वेग'], // Sun
    1: ['अमृत','काल','शुभ','रोग','उद्वेग','चर','लाभ','अमृत'],   // Mon
    2: ['रोग','उद्वेग','चर','लाभ','अमृत','काल','शुभ','रोग'],   // Tue
    3: ['लाभ','अमृत','काल','शुभ','रोग','उद्वेग','चर','लाभ'],   // Wed
    4: ['शुभ','रोग','उद्वेग','चर','लाभ','अमृत','काल','शुभ'],   // Thu
    5: ['चर','लाभ','अमृत','काल','शुभ','रोग','उद्वेग','चर'],    // Fri
    6: ['काल','शुभ','रोग','उद्वेग','चर','लाभ','अमृत','काल']    // Sat
  };
  const CHOGH_NIGHT_SEQ = {
    0: ['शुभ','अमृत','चर','रोग','काल','लाभ','उद्वेग','शुभ'],
    1: ['चर','रोग','काल','लाभ','उद्वेग','शुभ','अमृत','चर'],
    2: ['काल','लाभ','उद्वेग','शुभ','अमृत','चर','रोग','काल'],
    3: ['उद्वेग','शुभ','अमृत','चर','रोग','काल','लाभ','उद्वेग'],
    4: ['अमृत','चर','रोग','काल','लाभ','उद्वेग','शुभ','अमृत'],
    5: ['रोग','काल','लाभ','उद्वेग','शुभ','अमृत','चर','रोग'],
    6: ['लाभ','उद्वेग','शुभ','अमृत','चर','रोग','काल','लाभ']
  };
  const CHOGH_TYPE = { 'अमृत':'good','शुभ':'good','लाभ':'good','चर':'neutral','उद्वेग':'bad','रोग':'bad','काल':'bad' };

  // The Choghadiya in force between local midnight and sunrise belongs to the
  // PREVIOUS day's night (it runs from yesterday's sunset to today's sunrise and
  // follows yesterday's weekday sequence), so a calendar day is really covered
  // by three spans: prevNight (yesterday's sunset -> today's sunrise), day, night.
  function choghSlots(seq, from, to) {
    const part = (to - from) / 8;
    return seq.map((name, i) => ({
      name,
      start: new Date(from.getTime() + i * part),
      end: new Date(from.getTime() + (i + 1) * part)
    }));
  }
  function buildChoghadiya(sunrise, sunset, nextSunrise, weekdayIdx, prevSunset) {
    const prevWeekdayIdx = (weekdayIdx + 6) % 7;
    return {
      prevNightRows: (prevSunset && prevSunset < sunrise) ? choghSlots(CHOGH_NIGHT_SEQ[prevWeekdayIdx], prevSunset, sunrise) : [],
      dayRows: choghSlots(CHOGH_DAY_SEQ[weekdayIdx], sunrise, sunset),
      nightRows: choghSlots(CHOGH_NIGHT_SEQ[weekdayIdx], sunset, nextSunrise)
    };
  }

  /* ── Location handling ── */
  let PCH = { lat: null, lon: null, name: '', place: '', state: '', tzOffsetMin: 330, iana: '', customDateTime: null }; // default IST offset fallback; customDateTime null = live "now"


  /* ── Busy overlay (glass blur + animated icon) ──
     Shown only for user-initiated work: GPS lookup, city search and the
     calculation that follows. Silent 60-second background refreshes never
     show it. Overlay appears instantly, stays at least MIN_MS so a cached
     (instant) calculation doesn't flash, then fades out. */
  const pchBusy = (function () {
    const MIN_MS = 420, FAILSAFE_MS = 30000;
    const STAGES = {
      gps:    { icon: 'gps',    title: 'आपका स्थान पता किया जा रहा है',   sub: 'GPS से लोकेशन ली जा रही है…' },
      search: { icon: 'search', title: 'स्थान खोजा जा रहा है',            sub: 'कृपया प्रतीक्षा करें…' },
      sun:    { icon: 'sun',    title: 'पंचांग तैयार हो रहा है',           sub: 'सूर्योदय / सूर्यास्त का समय लिया जा रहा है…' },
      calc:   { icon: 'moon',   title: 'पंचांग की गणना हो रही है',         sub: 'तिथि, नक्षत्र, योग व करण निकाले जा रहे हैं…' }
    };
    const ICONS = (window.SP_ART && window.SP_ART.busy) || {};   // loading-overlay artwork: images/art.js
    let el = null, shownAt = 0, active = false, stage = '', hideTimer = null, failsafe = null;

    function build() {
      if (el) return el;
      el = document.createElement('div');
      el.id = 'pch-busy';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.innerHTML = '<div class="pchb-card"><div class="pchb-icon"></div>' +
        '<div class="pchb-title"></div><div class="pchb-sub"></div>' +
        '<div class="pchb-bar"><i></i></div></div>';
      document.body.appendChild(el);
      return el;
    }
    function paint(name, titleOverride) {
      const st = STAGES[name]; if (!st) return;
      build();
      if (stage !== name) {
        stage = name;
        el.querySelector('.pchb-icon').innerHTML = ICONS[st.icon];
      }
      el.querySelector('.pchb-title').textContent = titleOverride || st.title;
      el.querySelector('.pchb-sub').textContent = st.sub;
    }
    return {
      isActive: function () { return active; },
      show: function (name, titleOverride) {
        build();
        clearTimeout(hideTimer);
        paint(name, titleOverride);
        if (!active) { active = true; shownAt = Date.now(); el.classList.remove('out'); void el.offsetWidth; el.classList.add('on'); }
        clearTimeout(failsafe);
        failsafe = setTimeout(function () { pchBusy.hide(true); }, FAILSAFE_MS);
      },
      set: function (name) { if (active) paint(name); },
      hide: function (now) {
        if (!active) return;
        clearTimeout(failsafe);
        const wait = now ? 0 : Math.max(0, MIN_MS - (Date.now() - shownAt));
        clearTimeout(hideTimer);
        hideTimer = setTimeout(function () {
          active = false;
          el.classList.remove('on'); el.classList.add('out');
        }, wait);
      }
    };
  })();
  let pchLastChogh = null; // { prevNightRows, dayRows, nightRows } from the most recent calculation

  // Pill-shaped live tag: blinking dot + text ("अभी" / "आज"). tone: good | bad | neutral | hora | '' (default red)
  function pchLivePill(text, tone) {
    return '<span class="pch-live-pill' + (tone ? ' pch-live-pill--' + tone : '') + '"><span class="pch-live-dot" aria-hidden="true"></span>' + text + '</span>';
  }
  // Home card: the Choghadiya running right now plus the next three.
  // Day and night slots are chained (day 1-8, then night 1-8) so the window
  // rolls over from day into night naturally.
  function pchChoghRowHTML(r, tz, isNow) {
    return '<div class="pch-chogh-row' + (isNow ? ' is-live is-' + (CHOGH_TYPE[r.name]||'neutral') : '') + '"><span class="pch-chogh-name ' + (CHOGH_TYPE[r.name]||'neutral') + '">' + r.name + '</span><span class="pch-chogh-time">' + (isNow ? pchLivePill('अभी', CHOGH_TYPE[r.name]||'neutral') : '') + fmtTime(r.start, tz) + ' – ' + fmtTime(r.end, tz) + '</span></div>';
  }
  function pchChoghNowIndex(all) {
    const now = PCH.customDateTime ? new Date(PCH.customDateTime) : new Date();
    for (let i = 0; i < all.length; i++) {
      if (now >= all[i].start && now < all[i].end) return i;
    }
    return -1; // outside every known slot (e.g. yesterday's sunset could not be resolved)
  }
  // Chronological chain: previous night (midnight -> sunrise part), day, night.
  function pchChoghAll() {
    return pchLastChogh.prevNightRows.concat(pchLastChogh.dayRows, pchLastChogh.nightRows);
  }
  function pchRenderChoghadiya() {
    if (!pchLastChogh) return;
    const tz = PCH.tzOffsetMin || 330;
    const all = pchChoghAll();
    const cur = pchChoghNowIndex(all);
    // no running slot found: start the list from today's first day slot
    const from = cur < 0 ? pchLastChogh.prevNightRows.length : cur;
    const html = all.slice(from, from + 4).map((r, k) => pchChoghRowHTML(r, tz, cur >= 0 && k === 0)).join('');
    document.getElementById('pch-choghadiya-list').innerHTML = html;
    document.getElementById('pch-chogh-title').textContent = 'चौघड़िया';
  }
  /* Date switcher on the full Choghadiya page: one control (above the day Choghadiya) moves BOTH the day and the
     night lists to the previous / next date. ymd === null (or equal to the app's own date) = the app's data. */
  const pchChoghView = { ymd: null, data: null, gen: 0 };
  let pchChoghBaseYmd = null;   // local date (YYYY-MM-DD) the app is currently calculated for
  function pchChoghActive() { return (pchChoghView.ymd && pchChoghView.ymd !== pchChoghBaseYmd && pchChoghView.data) ? pchChoghView.data : pchLastChogh; }
  function pchChoghShiftYmd(ymd, dir) {
    const p = ymd.split('-').map(Number), t = Date.UTC(p[0], p[1] - 1, p[2] + dir);
    return new Date(t).toISOString().slice(0, 10);
  }
  async function pchChoghComputeFor(ymd) {
    const p = ymd.split('-').map(Number);
    const res = await Promise.all([
      pchSunTimesWithFallback(ymd), pchSunTimesWithFallback(pchChoghShiftYmd(ymd, 1)),
      pchSunTimesWithFallback(pchChoghShiftYmd(ymd, -1)).catch(function () { return null; })
    ]);
    const day = res[0], next = res[1], prev = res[2];
    const wd = new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
    return buildChoghadiya(day.sunrise, day.sunset, (next && next.sunrise) || addMinutes(day.sunrise, 1440), wd,
      (prev && prev.sunset) || addMinutes(day.sunset, -1440));
  }
  // Swipe carousel: the days on both sides are fetched in advance (sun times are cached), so the next day is ready under the finger.
  function pchDayPrefetch(ymd, pageId) {
    const pg = document.getElementById(pageId);
    if (!ymd || !pg || pg.style.display === 'none') return;
    [-1, 1].forEach(function (d) { pchChoghComputeFor(pchChoghShiftYmd(ymd, d)).catch(function () {}); });
  }
  function pchChoghUpdateDateNav() {
    const ymd = pchChoghView.ymd || pchChoghBaseYmd;
    const lab = document.getElementById('chogh-date-label');
    if (!lab || !ymd) return;
    pchDayPrefetch(ymd, 'page-choghadiya');
    const p = ymd.split('-').map(Number);
    lab.textContent = p[2] + ' ' + MONTH_NAMES_HI[p[1] - 1] + ' ' + p[0] + ', ' + WEEKDAY_NAMES[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()];
    // short Hindi date on every card title (e.g. "02 दिस"); the previous-night card belongs to the day before
    const SHORT = ['जन','फ़र','मार्च','अप्रै','मई','जून','जुल','अग','सित','अक्टू','नव','दिस'];
    const shortOf = function (dayOff) { const q = new Date(Date.UTC(p[0], p[1] - 1, p[2] + dayOff)); return pad2(q.getUTCDate()) + ' ' + SHORT[q.getUTCMonth()]; };
    // card dates act as a day indicator, so they show only while the previous night's card is on screen too
    const ps = document.getElementById('chogh-full-prev-section'), showDates = !!ps && ps.style.display !== 'none';
    [['prev', -1], ['day', 0], ['night', 0]].forEach(function (x) { const el = document.getElementById('chogh-card-date-' + x[0]); if (el) { el.textContent = shortOf(x[1]); el.style.display = showDates ? '' : 'none'; } });
    const prevB = document.getElementById('chogh-date-prev'), nextB = document.getElementById('chogh-date-next');
    if (prevB) prevB.disabled = Date.UTC(p[0], p[1] - 1, p[2] - 1) < pchCalMinUTC();
    if (nextB) nextB.disabled = Date.UTC(p[0], p[1] - 1, p[2] + 1) > pchCalMaxUTC();
  }
  window.pchChoghDateNav = async function (dir) {
    const cur = pchChoghView.ymd || pchChoghBaseYmd;
    if (!cur) return;
    const nxt = pchChoghShiftYmd(cur, dir), p = nxt.split('-').map(Number), u = Date.UTC(p[0], p[1] - 1, p[2]);
    if (u < pchCalMinUTC() || u > pchCalMaxUTC()) return;
    pchChoghView.ymd = nxt;
    const myGen = ++pchChoghView.gen;
    if (nxt === pchChoghBaseYmd) { pchChoghView.data = null; }
    else {
      try { const d = await pchChoghComputeFor(nxt); if (myGen !== pchChoghView.gen) return; pchChoghView.data = d; }
      catch (e) { if (myGen === pchChoghView.gen) { pchChoghView.ymd = cur; } return; }
    }
    pchRenderChoghadiyaFull();
  };
  function pchChoghResetView() { pchChoghView.ymd = null; pchChoghView.data = null; pchChoghView.gen++; }
  // After the app recalculates (location / date change, 60 s refresh): keep the viewed date if the user moved it.
  function pchChoghAfterCalc() {
    if (pchChoghView.ymd && pchChoghView.ymd !== pchChoghBaseYmd) {
      const ymd = pchChoghView.ymd, myGen = ++pchChoghView.gen;
      pchChoghComputeFor(ymd).then(function (d) { if (myGen === pchChoghView.gen) { pchChoghView.data = d; pchRenderChoghadiyaFull(); } }).catch(function () {});
    } else { pchChoghView.ymd = null; pchChoghView.data = null; }
  }
  function pchRenderChoghadiyaFull() {
    const D = pchChoghActive();
    if (!D) return;
    const tz = PCH.tzOffsetMin || 330;
    const all = D.prevNightRows.concat(D.dayRows, D.nightRows);
    const cur = pchChoghNowIndex(all);
    const nowRow = cur >= 0 ? all[cur] : null;
    const prevEl = document.getElementById('chogh-full-prev');
    const prevSec = document.getElementById('chogh-full-prev-section');
    const dayEl = document.getElementById('chogh-full-day');
    const nightEl = document.getElementById('chogh-full-night');
    // Previous night's slots are only shown while the selected time is still
    // before today's sunrise; after that they are history and just add clutter.
    const beforeSunrise = !!nowRow && D.prevNightRows.indexOf(nowRow) !== -1;
    if (prevSec) prevSec.style.display = beforeSunrise ? '' : 'none';
    if (prevEl) prevEl.innerHTML = beforeSunrise ? D.prevNightRows.map(r => pchChoghRowHTML(r, tz, r === nowRow)).join('') : '';
    if (dayEl) dayEl.innerHTML = D.dayRows.map(r => pchChoghRowHTML(r, tz, r === nowRow)).join('');
    if (nightEl) nightEl.innerHTML = D.nightRows.map(r => pchChoghRowHTML(r, tz, r === nowRow)).join('');
    pchChoghUpdateDateNav();
  }

  /* ── Hora (होरा) ──
     Independent of Choghadiya (own data, own calculation, own render). Day: sunrise → sunset in 12 equal parts;
     night: sunset → next sunrise in 12 equal parts (so a hora is NOT always 60 minutes). Planets follow the Chaldean
     order, and the first hora of a day belongs to that weekday's lord; the night continues the same cycle.
     To change wording or tasks later, edit HORA_INFO only (short = one line for the home card, tasks = full list for
     the detail page). To change the calculation, edit buildHora() only. */
  const HORA_CHALDEAN = ['शनि', 'गुरु', 'मंगल', 'सूर्य', 'शुक्र', 'बुध', 'चंद्र'];   // Chaldean planetary order
  const HORA_DAY_LORD = [3, 6, 2, 5, 1, 4, 0];   // index into HORA_CHALDEAN, by weekday (0 = Sunday … 6 = Saturday)
  const HORA_INFO = {
    'सूर्य': { short: 'सरकारी एवं प्रशासनिक कार्य, सरकारी अधिकारियों से मुलाकात।',
      tasks: ['सरकारी काम', 'प्रशासनिक कार्य', 'सरकारी अधिकारियों से मिलना', 'सरकारी मामलों से संबंधित कार्य'] },
    'चंद्र': { short: 'यात्रा, पारिवारिक एवं सामाजिक कार्य, लोगों से मेल-मिलाप।',
      tasks: ['यात्रा करना', 'परिवार से जुड़े कार्य', 'सामाजिक कार्य', 'लोगों से मेल-मिलाप'] },
    'मंगल': { short: 'तकनीकी, परिश्रम, ज़मीन-प्रॉपर्टी, निर्माण एवं साहसिक कार्य।',
      tasks: ['तकनीकी कार्य', 'मेहनत और परिश्रम वाले काम', 'ज़मीन और प्रॉपर्टी से जुड़े कार्य', 'निर्माण एवं साहसिक कार्य'] },
    'बुध': { short: 'व्यापार, पढ़ाई, लिखने-पढ़ने के कार्य, बातचीत एवं लेन-देन।',
      tasks: ['व्यापार और बिज़नेस', 'पढ़ाई और शिक्षा', 'लिखने-पढ़ने के कार्य', 'बातचीत और कम्युनिकेशन', 'लेन-देन एवं व्यावसायिक चर्चा'] },
    'गुरु': { short: 'शिक्षा, धार्मिक कार्य, सलाह एवं नए कार्यों की शुरुआत।',
      tasks: ['शिक्षा और ज्ञान प्राप्ति', 'धार्मिक कार्य एवं पूजा-पाठ', 'महत्त्वपूर्ण सलाह लेना या देना', 'किसी नए कार्य की शुरुआत', 'शुभ एवं मांगलिक कार्य'] },
    'शुक्र': { short: 'कलाकारी, रचनात्मक कार्य, कपड़ों की खरीदारी, शॉपिंग एवं सुख-सुविधा के कार्य।',
      tasks: ['कलाकारी एवं रचनात्मक कार्य', 'कपड़ों की खरीदारी', 'शॉपिंग', 'सुख-सुविधाओं से जुड़े कार्य', 'सौंदर्य एवं विलासिता से संबंधित कार्य'] },
    'शनि': { short: 'मशीनरी, निर्माण, औद्योगिक एवं लंबे समय तक चलने वाले कार्य।',
      tasks: ['मशीनरी से जुड़े कार्य', 'निर्माण (Construction)', 'लंबे समय तक चलने वाले कार्य', 'औद्योगिक एवं मेहनत वाले कार्य'] }
  };
  function horaSlots(lordIdx, from, to) {
    const part = (to - from) / 12;
    const out = [];
    for (let i = 0; i < 12; i++) {
      out.push({ planet: HORA_CHALDEAN[(lordIdx + i) % 7], start: new Date(from.getTime() + i * part), end: new Date(from.getTime() + (i + 1) * part) });
    }
    return out;
  }
  // Like Choghadiya, a calendar day is covered by three spans: previous night (yesterday's sunset → today's sunrise,
  // continuing yesterday's cycle), day, night. The night's first hora is the 13th of its weekday's cycle (lord + 12).
  function buildHora(sunrise, sunset, nextSunrise, weekdayIdx, prevSunset) {
    const lord = HORA_DAY_LORD[weekdayIdx], prevLord = HORA_DAY_LORD[(weekdayIdx + 6) % 7];
    return {
      prevNightRows: (prevSunset && prevSunset < sunrise) ? horaSlots(prevLord + 12, prevSunset, sunrise) : [],
      dayRows: horaSlots(lord, sunrise, sunset),
      nightRows: horaSlots(lord + 12, sunset, nextSunrise)
    };
  }
  let pchLastHora = null;   // { prevNightRows, dayRows, nightRows } from the most recent calculation
  function pchHoraAll() { return pchLastHora.prevNightRows.concat(pchLastHora.dayRows, pchLastHora.nightRows); }
  function pchHoraNowDate() { return PCH.customDateTime ? new Date(PCH.customDateTime) : new Date(); }
  function pchHoraNowIndex(all) {
    const now = pchHoraNowDate();
    for (let i = 0; i < all.length; i++) if (now >= all[i].start && now < all[i].end) return i;
    return -1;
  }
  function pchHoraTime(r, tz) { return fmtTime(r.start, tz) + ' – ' + fmtTime(r.end, tz); }
  const PCH_HORA_LIVE = pchLivePill('अभी', 'hora');   // tag for the running hora (card and detail page)
  // Home card row: time, planet, one-line tasks. The running hora is highlighted and carries the LIVE tag.
  function pchHoraCardRowHTML(r, tz, isNow) {
    const info = HORA_INFO[r.planet];
    return '<div class="pch-hora-row' + (isNow ? ' is-live' : '') + '">'
      + '<div class="pch-hora-line"><div class="pch-hora-name">' + r.planet + ' होरा</div>'
      + '<div class="pch-hora-time">' + (isNow ? PCH_HORA_LIVE : '') + '<span>' + pchHoraTime(r, tz) + '</span></div></div>'
      + (isNow ? '<div class="pch-hora-short">' + info.short + '</div>' : '') + '</div>';   // task line only for the running hora; upcoming ones show name + time
  }
  // Planet pictures for the running hora on the Hora page (images/ — Solar System Scope). Chandra = the Moon tile's own moon.
  const PCH_HORA_IMG = { 'सूर्य': 'surya', 'मंगल': 'mangal', 'बुध': 'budh', 'गुरु': 'guru', 'शुक्र': 'shukra', 'शनि': 'shani' };
  let pchHoraArtShown = '';   // the list is rebuilt often: the fade-in plays only when the running hora's planet changes
  function pchHoraPlanetArt(planet) {
    const cls = 'pch-hora-planet' + (planet !== pchHoraArtShown ? ' is-new' : '');
    pchHoraArtShown = planet;
    if (planet === 'चंद्र') return '<div class="' + cls + ' pch-hora-planet--moon">' + pchMoonCopySVG() + '</div>';
    const f = PCH_HORA_IMG[planet];
    return f ? '<div class="' + cls + '"><img src="images/' + f + '.webp?v=1" alt="" width="80" height="80" decoding="async" onerror="this.parentNode.remove()"></div>' : '';
  }
  // Detail page row: time, status (LIVE / समाप्त / आगामी), planet, full task list.
  function pchHoraFullRowHTML(r, tz, isNow, nowDate) {
    const info = HORA_INFO[r.planet];
    const state = isNow ? 'live' : (r.end <= nowDate ? 'past' : 'next');
    const tag = state === 'live' ? PCH_HORA_LIVE : '<span class="pch-hora-st pch-hora-st--' + state + '">' + (state === 'past' ? 'समाप्त' : 'आगामी') + '</span>';
    return '<div class="pch-hora-row pch-hora-row--full is-' + state + '">'
      + '<div class="pch-hora-top"><div class="pch-hora-name">' + r.planet + ' होरा</div>' + tag
      + '<div class="pch-hora-time"><span>' + pchHoraTime(r, tz) + '</span></div></div>'
      + (isNow ? '<div class="pch-hora-body">' : '')
      + '<ul class="pch-hora-tasks">' + info.tasks.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>'
      + (isNow ? pchHoraPlanetArt(r.planet) + '</div>' : '') + '</div>';
  }
  function pchRenderHora() {
    const el = document.getElementById('pch-hora-list');
    if (!pchLastHora || !el) return;
    const tz = PCH.tzOffsetMin || 330;
    const all = pchHoraAll();
    const cur = pchHoraNowIndex(all);
    const from = cur < 0 ? pchLastHora.prevNightRows.length : cur;   // no running slot found: start from today's first day hora
    el.innerHTML = all.slice(from, from + 4).map(function (r, k) { return pchHoraCardRowHTML(r, tz, cur >= 0 && k === 0); }).join('');
  }
  /* Date switcher on the full Hora page (same behaviour as the Choghadiya page): one control above the day Hora
     moves BOTH the day and the night lists to the previous / next date. */
  const pchHoraView = { ymd: null, data: null, gen: 0 };
  let pchHoraBaseYmd = null;   // local date (YYYY-MM-DD) the app is currently calculated for
  function pchHoraActive() { return (pchHoraView.ymd && pchHoraView.ymd !== pchHoraBaseYmd && pchHoraView.data) ? pchHoraView.data : pchLastHora; }
  async function pchHoraComputeFor(ymd) {
    const p = ymd.split('-').map(Number);
    const res = await Promise.all([
      pchSunTimesWithFallback(ymd), pchSunTimesWithFallback(pchChoghShiftYmd(ymd, 1)),
      pchSunTimesWithFallback(pchChoghShiftYmd(ymd, -1)).catch(function () { return null; })
    ]);
    const day = res[0], next = res[1], prev = res[2];
    const wd = new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
    return buildHora(day.sunrise, day.sunset, (next && next.sunrise) || addMinutes(day.sunrise, 1440), wd,
      (prev && prev.sunset) || addMinutes(day.sunset, -1440));
  }
  function pchHoraUpdateDateNav() {
    const ymd = pchHoraView.ymd || pchHoraBaseYmd;
    const lab = document.getElementById('hora-date-label');
    if (!lab || !ymd) return;
    pchDayPrefetch(ymd, 'page-hora');
    const p = ymd.split('-').map(Number);
    lab.textContent = p[2] + ' ' + MONTH_NAMES_HI[p[1] - 1] + ' ' + p[0] + ', ' + WEEKDAY_NAMES[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()];
    const SHORT = ['जन','फ़र','मार्च','अप्रै','मई','जून','जुल','अग','सित','अक्टू','नव','दिस'];
    const shortOf = function (dayOff) { const q = new Date(Date.UTC(p[0], p[1] - 1, p[2] + dayOff)); return pad2(q.getUTCDate()) + ' ' + SHORT[q.getUTCMonth()]; };
    // card dates act as a day indicator, so they show only while the previous night's card is on screen too
    const ps = document.getElementById('hora-full-prev-section'), showDates = !!ps && ps.style.display !== 'none';
    [['prev', -1], ['day', 0], ['night', 0]].forEach(function (x) { const el = document.getElementById('hora-card-date-' + x[0]); if (el) { el.textContent = shortOf(x[1]); el.style.display = showDates ? '' : 'none'; } });
    const prevB = document.getElementById('hora-date-prev'), nextB = document.getElementById('hora-date-next');
    if (prevB) prevB.disabled = Date.UTC(p[0], p[1] - 1, p[2] - 1) < pchCalMinUTC();
    if (nextB) nextB.disabled = Date.UTC(p[0], p[1] - 1, p[2] + 1) > pchCalMaxUTC();
  }
  window.pchHoraDateNav = async function (dir) {
    const cur = pchHoraView.ymd || pchHoraBaseYmd;
    if (!cur) return;
    const nxt = pchChoghShiftYmd(cur, dir), p = nxt.split('-').map(Number), u = Date.UTC(p[0], p[1] - 1, p[2]);
    if (u < pchCalMinUTC() || u > pchCalMaxUTC()) return;
    pchHoraView.ymd = nxt;
    const myGen = ++pchHoraView.gen;
    if (nxt === pchHoraBaseYmd) { pchHoraView.data = null; }
    else {
      try { const d = await pchHoraComputeFor(nxt); if (myGen !== pchHoraView.gen) return; pchHoraView.data = d; }
      catch (e) { if (myGen === pchHoraView.gen) { pchHoraView.ymd = cur; } return; }
    }
    pchRenderHoraFull();
  };
  function pchHoraResetView() { pchHoraView.ymd = null; pchHoraView.data = null; pchHoraView.gen++; }
  function pchHoraAfterCalc() {
    if (pchHoraView.ymd && pchHoraView.ymd !== pchHoraBaseYmd) {
      const ymd = pchHoraView.ymd, myGen = ++pchHoraView.gen;
      pchHoraComputeFor(ymd).then(function (d) { if (myGen === pchHoraView.gen) { pchHoraView.data = d; pchRenderHoraFull(); } }).catch(function () {});
    } else { pchHoraView.ymd = null; pchHoraView.data = null; }
  }
  function pchRenderHoraFull() {
    const D = pchHoraActive();
    if (!D) return;
    const tz = PCH.tzOffsetMin || 330;
    const all = D.prevNightRows.concat(D.dayRows, D.nightRows);
    const cur = pchHoraNowIndex(all);
    const nowRow = cur >= 0 ? all[cur] : null, nowDate = pchHoraNowDate();
    const row = function (r) { return pchHoraFullRowHTML(r, tz, r === nowRow, nowDate); };
    const prevEl = document.getElementById('hora-full-prev'), prevSec = document.getElementById('hora-full-prev-section');
    const dayEl = document.getElementById('hora-full-day'), nightEl = document.getElementById('hora-full-night');
    const beforeSunrise = !!nowRow && D.prevNightRows.indexOf(nowRow) !== -1;   // previous night only matters before today's sunrise
    if (prevSec) prevSec.style.display = beforeSunrise ? '' : 'none';
    if (prevEl) prevEl.innerHTML = beforeSunrise ? D.prevNightRows.map(row).join('') : '';
    if (dayEl) dayEl.innerHTML = D.dayRows.map(row).join('');
    if (nightEl) nightEl.innerHTML = D.nightRows.map(row).join('');
    pchHoraUpdateDateNav();
  }
  // ── Muhurt: auspicious dates of the month for particular works ──
  // Keyed by 'YYYY-MM'. To add a month, add another key. A work with no date that month can be left out, or given days: [] and a note.
  const PCH_MUHURT_LABELS = ['शुभ विवाह मुहूर्त', 'नींव (गृहारंभ) मुहूर्त', 'जीर्णोद्धार गृह प्रवेश मुहूर्त', 'देव प्रतिष्ठा मुहूर्त', 'व्यापार प्रारंभ मुहूर्त'];
  const PCH_MUHURT_DATES = {
    '2026-11': [
      { label: 'शुभ विवाह मुहूर्त',          days: [21, 22, 24, 25, 26, 30] },
      { label: 'नींव (गृहारंभ) मुहूर्त',  days: [1, 2, 4, 11, 12, 14, 20, 21, 25, 26, 28, 29, 30] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त',     days: [4, 6, 7, 11, 12, 14, 20, 21, 25, 26, 28] },
      { label: 'देव प्रतिष्ठा मुहूर्त',        days: [1, 11, 14, 15, 20, 25, 26, 28, 29] },
      { label: 'व्यापार प्रारंभ मुहूर्त',      days: [1, 4, 6, 7, 11, 15, 20, 21, 25, 26, 28, 29] }
    ],
    '2026-12': [
      { label: 'शुभ विवाह मुहूर्त',          days: [2, 3, 4, 5, 11, 12] },
      { label: 'नींव (गृहारंभ) मुहूर्त',  days: [2, 3, 4, 5, 10, 11, 14] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त',     days: [2, 3, 4, 5, 10, 11, 12, 14] },
      { label: 'देव प्रतिष्ठा मुहूर्त',        days: [2, 3, 11, 12, 13, 14] },
      { label: 'व्यापार प्रारंभ मुहूर्त',      days: [2, 3, 4, 5, 11, 12] }
    ],
    '2027-01': [
      { label: 'शुभ विवाह मुहूर्त', days: [15, 20, 24, 30, 31] },
      { label: 'नींव (गृहारंभ) मुहूर्त', days: [28, 29] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त', days: [15, 20, 22, 27, 28] },
      { label: 'देव प्रतिष्ठा मुहूर्त', days: [15, 20, 28, 29] },
      { label: 'व्यापार प्रारंभ मुहूर्त', days: [16, 20, 22, 27, 28, 29] }
    ],
    '2027-02': [
      { label: 'शुभ विवाह मुहूर्त', days: [10, 11, 21, 22, 25] },
      { label: 'नींव (गृहारंभ) मुहूर्त', days: [8, 18, 19, 22, 25] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त', days: [8, 10, 11, 15, 18, 22, 24, 25, 27] },
      { label: 'देव प्रतिष्ठा मुहूर्त', days: [11, 15, 18, 19, 22, 25] },
      { label: 'व्यापार प्रारंभ मुहूर्त', days: [8, 11, 12, 18, 19, 22, 25, 26] }
    ],
    '2027-03': [
      { label: 'शुभ विवाह मुहूर्त', days: [1, 2, 3, 4, 9, 10, 14] },
      { label: 'नींव (गृहारंभ) मुहूर्त', days: [10, 11] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त', days: [10, 11, 15] },
      { label: 'देव प्रतिष्ठा मुहूर्त', days: [10, 11, 14] },
      { label: 'व्यापार प्रारंभ मुहूर्त', days: [4, 5, 6, 10, 11, 14] }
    ],
    '2027-04': [
      { label: 'शुभ विवाह मुहूर्त', days: [18, 21, 23, 25, 26, 28] },
      { label: 'नींव (गृहारंभ) मुहूर्त', days: [19, 23, 28] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त', days: [19] },
      { label: 'देव प्रतिष्ठा मुहूर्त', days: [18, 19, 23, 28] },
      { label: 'व्यापार प्रारंभ मुहूर्त', days: [18, 23, 28, 29] }
    ],
    '2027-05': [
      { label: 'शुभ विवाह मुहूर्त', days: [7, 8, 9, 15, 20, 21, 22, 23, 24, 30] },
      { label: 'नींव (गृहारंभ) मुहूर्त', days: [12, 17, 21, 26] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त', days: [12, 17] },
      { label: 'देव प्रतिष्ठा मुहूर्त', days: [12, 17, 21, 26, 30] },
      { label: 'व्यापार प्रारंभ मुहूर्त', days: [3, 8, 9, 12, 17, 26, 28, 31] }
    ],
    '2027-06': [
      { label: 'शुभ विवाह मुहूर्त', days: [1, 4, 5, 10, 13, 16, 19, 20, 21, 26] },
      { label: 'नींव (गृहारंभ) मुहूर्त', days: [14, 16, 21] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त', days: [14] },
      { label: 'देव प्रतिष्ठा मुहूर्त', days: [10, 14, 16, 21] },
      { label: 'व्यापार प्रारंभ मुहूर्त', days: [2, 7, 13, 14, 21, 24, 25, 27] }
    ],
    '2027-07': [
      { label: 'शुभ विवाह मुहूर्त', days: [7, 9, 12, 14, 15, 16] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त', days: [5] },
      { label: 'व्यापार प्रारंभ मुहूर्त', days: [2, 5, 9, 11, 14, 21, 24, 26, 30] }
    ],
    '2027-08': [
      { label: 'शुभ विवाह मुहूर्त', days: [], note: 'कोई मुहूर्त नहीं (चातुर्मास)' },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त', days: [], note: 'कोई मुहूर्त नहीं (चातुर्मास)' },
      { label: 'व्यापार प्रारंभ मुहूर्त', days: [6, 8, 11, 15, 22, 27, 29] }
    ],
    '2027-09': [
      { label: 'शुभ विवाह मुहूर्त', days: [], note: 'कोई मुहूर्त नहीं (चातुर्मास)' },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त', days: [], note: 'कोई मुहूर्त नहीं (चातुर्मास)' },
      { label: 'व्यापार प्रारंभ मुहूर्त', days: [2, 3, 5, 11, 13] }
    ],
    '2027-10': [
      { label: 'शुभ विवाह मुहूर्त', days: [], note: 'कोई मुहूर्त नहीं (चातुर्मास)' },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त', days: [], note: 'कोई मुहूर्त नहीं (चातुर्मास)' },
      { label: 'व्यापार प्रारंभ मुहूर्त', days: [1, 2, 4, 8, 10, 15, 20, 22, 27] }
    ],
    '2027-11': [
      { label: 'शुभ विवाह मुहूर्त', days: [11, 15, 22, 23, 24, 28, 29, 30] },
      { label: 'नींव (गृहारंभ) मुहूर्त', days: [10, 11, 12, 24] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त', days: [10, 11, 12] },
      { label: 'व्यापार प्रारंभ मुहूर्त', days: [1, 5, 8, 10, 12, 18, 24, 26] }
    ],
    '2027-12': [
      { label: 'शुभ विवाह मुहूर्त', days: [2, 8, 9, 13] },
      { label: 'नींव (गृहारंभ) मुहूर्त', days: [2, 3, 9] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्त', days: [2, 3, 9] },
      { label: 'व्यापार प्रारंभ मुहूर्त', days: [3, 4, 5, 8, 10] }
    ]
  };
  const PCH_MUHURT_MONTHS_HI = ['जनवरी','फ़रवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'];
  let pchMuhurtDatesKey = '';
  let pchMuhurtSelYmd = '';   // selected local date 'YYYY-MM-DD' (its day gets the blue square)
  let pchMuhurtViewYm = '';   // month currently shown 'YYYY-MM' (user can move it with the ‹ › buttons)
  function pchMuhurtShiftYm(ym, dir) {
    let y = parseInt(ym.slice(0, 4), 10), m = parseInt(ym.slice(5, 7), 10) + dir;
    if (m < 1) { m = 12; y--; } else if (m > 12) { m = 1; y++; }
    return y + '-' + (m < 10 ? '0' : '') + m;
  }
  function pchMuhurtDraw() {
    const listEl = document.getElementById('pch-muhurt-dates-list');
    if (!listEl) return;
    const ym = pchMuhurtViewYm;
    const rows = PCH_MUHURT_DATES[ym];
    const day = (pchMuhurtSelYmd.slice(0, 7) === ym) ? parseInt(pchMuhurtSelYmd.slice(8, 10), 10) : 0;
    // all dates (before or after the selected date) share one style: regular weight, standard text colour; only the selected day (.is-today) is highlighted
    const mi = parseInt(ym.slice(5, 7), 10) - 1;
    document.getElementById('pch-muhurt-dates-month').textContent = PCH_MUHURT_MONTHS_HI[mi] + ' ' + ym.slice(0, 4);
    const prevB = document.getElementById('pch-muhurt-prev'), nextB = document.getElementById('pch-muhurt-next');
    if (prevB) prevB.disabled = !PCH_MUHURT_DATES[pchMuhurtShiftYm(ym, -1)];
    if (nextB) nextB.disabled = !PCH_MUHURT_DATES[pchMuhurtShiftYm(ym, 1)];
    // Every work is always listed: one with no date this month (row left out, or days: []) reads "इस माह मुहूर्त नहीं" in regular weight.
    const byLabel = {};
    rows.forEach(function (r) { byLabel[r.label] = r; });
    const allRows = PCH_MUHURT_LABELS.map(function (l) { return byLabel[l] || { label: l, days: [] }; });
    listEl.innerHTML = allRows.map(function (r) {
      return '<div class="pch-mdate-row"><span class="pch-mdate-label">' + r.label + '</span> ' +
        '<span class="pch-mdate-days">' +
        (r.days.length
          ? r.days.map(function (d) { return '<span class="pch-mdate-day' + (d === day ? ' is-today' : '') + '">' + d + '</span>'; }).join(', ')
          : '<span class="pch-mdate-none">इस माह मुहूर्त नहीं</span>') +
        '</span></div>';
    }).join('');
  }
  window.pchMuhurtNav = function (dir) {
    const next = pchMuhurtShiftYm(pchMuhurtViewYm, dir);
    if (!PCH_MUHURT_DATES[next]) return;
    pchMuhurtViewYm = next;
    pchMuhurtDraw();
  };
  // ymd = 'YYYY-MM-DD' of the selected local date; its month is shown first and the selected day is highlighted.
  function pchRenderMuhurtDates(ymd) {
    if (ymd === pchMuhurtDatesKey) return;
    const sec = document.getElementById('pch-muhurt-dates-section');
    const listEl = document.getElementById('pch-muhurt-dates-list');
    if (!sec || !listEl) return;
    pchMuhurtDatesKey = ymd;
    pchMuhurtSelYmd = ymd;
    const ym = ymd.slice(0, 7);
    if (!PCH_MUHURT_DATES[ym]) { sec.style.display = 'none'; return; }
    pchMuhurtViewYm = ym;   // selecting another date always brings back that date's month
    pchMuhurtDraw();
    sec.style.display = '';
  }
  // Dedicated Panchang page: static markup in index.html, kept current by the shared calculation.
  window.showFullPanchang = function showFullPanchang() {
    spDetailOpening('page-fullpanchang');
    showSecondaryPage('page-fullpanchang');
    spDetailOpened();
  };
  /* Auto smooth-scroll to the live Hora when the full Hora page is opened (once per opening, never again while the page stays open),
     but only if the live item is not already fully visible in the viewport.
     The live row is found from the rendered list (class is-live, set by pchHoraFullRowHTML from the real Hora data), so nothing is hardcoded.
     Any touch / wheel / key / mouse press by the person cancels the animation at once, so manual scrolling is never fought. */
  let pchHoraScrollToken = 0;
  // Generic: pageId = page to watch, findLive(page) = returns the live element (or null). Used by Hora, Choghadiya, Vrat-Tyohar and Holidays.
  function pchScrollToLive(pageId, findLive) {
    const token = ++pchHoraScrollToken;                      // a newer opening (or a cancel) invalidates this run
    const page = document.getElementById(pageId);
    const EVENTS = ['wheel', 'touchstart', 'mousedown', 'keydown'];
    let raf = 0, tries = 0;
    const stop = function () {
      pchHoraScrollToken++; cancelAnimationFrame(raf);
      EVENTS.forEach(function (ev) { window.removeEventListener(ev, stop, true); });
    };
    EVENTS.forEach(function (ev) { window.addEventListener(ev, stop, { capture: true, passive: true }); });
    const alive = function () { return token === pchHoraScrollToken && page && page.classList.contains('active'); };
    const animate = function (row) {
      const TOP_GAP = 16;                                    // used only when the item is taller than the screen
      const from = window.pageYOffset;
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      // The active item stops in the middle of the screen (the top bar hides while scrolling down, so the whole height counts).
      // An item taller than the screen keeps its top 16px from the top instead, so its start is never cut off.
      const rr = row.getBoundingClientRect(), vh = window.innerHeight;
      const off = rr.height + 2 * TOP_GAP < vh ? (vh - rr.height) / 2 : TOP_GAP;
      const to = Math.max(0, Math.min(maxY, Math.round(rr.top + from - off)));
      const dist = Math.abs(to - from);
      if (dist < 4) { stop(); return; }
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { window.scrollTo(0, to); stop(); return; }
      const dur = Math.min(1700, Math.max(900, 700 + dist * 0.5));    // slow and gentle; longer trips take a little longer
      const t0 = performance.now();
      const ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };   // ease-in-out cubic
      const step = function (now) {
        if (!alive()) { stop(); return; }
        const k = Math.min(1, (now - t0) / dur);
        window.scrollTo(0, from + (to - from) * ease(k));
        if (k < 1) raf = requestAnimationFrame(step); else stop();
      };
      raf = requestAnimationFrame(step);
    };
    // Wait until the list is really on screen: the page is displayed and the live row exists
    // (the calculation may still be finishing when the page is opened), then a short beat so the opening is seen first.
    const find = function () {
      if (!alive()) { stop(); return; }
      const row = findLive(page);
      if (row && row.offsetParent) {
        // Only scroll when the whole live item is NOT already on screen (below, partly cut off, or above); otherwise leave the page exactly where it is.
        const r = row.getBoundingClientRect();
        if (r.top >= 0 && r.bottom <= window.innerHeight) { stop(); return; }
        setTimeout(function () { if (alive()) animate(row); }, 350); return;
      }
      if (++tries > 25) { stop(); return; }                  // no live row (e.g. outside every slot): leave the page as it is
      setTimeout(find, 150);
    };
    requestAnimationFrame(function () { requestAnimationFrame(find); });
  }
  // The date the app is set to (the picked date, or today when none is picked), as a local calendar day.
  function pchSelDay() {
    if (PCH && PCH.customDateTime) {
      const t = new Date(PCH.customDateTime.getTime() + ((PCH.tzOffsetMin) || 330) * 60000);
      return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
    }
    return pchCalToday();
  }
  // Month to open a list page on: the selected date's month, kept inside the lists' navigable range.
  function pchSelMonthInRange() {
    const s = pchSelDay(), u = Date.UTC(s.y, s.m, 1);
    const lo = new Date(pchCalMinUTC()), hi = new Date(pchCalMaxUTC());
    if (u < pchCalMinUTC()) return { y: lo.getUTCFullYear(), m: lo.getUTCMonth() };
    if (u > Date.UTC(hi.getUTCFullYear(), hi.getUTCMonth(), 1)) return { y: hi.getUTCFullYear(), m: hi.getUTCMonth() };
    return { y: s.y, m: s.m };
  }
  // Vrat-Tyohar / Holidays: the item of the selected date, or the first one after it in the shown month (null if none).
  function pchItemForSelDay(sel, mon) {
    return function (page) {
      const s = pchSelDay();
      if (s.y !== mon.y || s.m !== mon.m) return null;
      const items = page.querySelectorAll(sel + '[data-day]');
      for (let i = 0; i < items.length; i++) if (Number(items[i].getAttribute('data-day')) >= s.d) return items[i];
      return null;
    };
  }
  function pchHoraScrollToLive() { pchScrollToLive('page-hora', function (page) { return page.querySelector('.pch-hora-row.is-live'); }); }
  window.showHoraFull = function showHoraFull() {
    spDetailOpening('page-hora');
    pchHoraResetView();
    spAccCloseAll(document.getElementById('page-hora'));   // explainers start closed every time
    pchRenderHoraFull();
    showSecondaryPage('page-hora');
    spDetailOpened();
    pchDayPrefetch(pchHoraView.ymd || pchHoraBaseYmd, 'page-hora');   // the page was drawn while hidden: get its neighbour days ready now
    pchHoraScrollToLive();
  };
  window.showChoghadiyaFull = function showChoghadiyaFull() {
    spDetailOpening('page-choghadiya');
    pchChoghResetView();
    spAccCloseAll(document.getElementById('page-choghadiya'));   // explainer starts closed every time
    pchRenderChoghadiyaFull();
    showSecondaryPage('page-choghadiya');
    spDetailOpened();
    pchDayPrefetch(pchChoghView.ymd || pchChoghBaseYmd, 'page-choghadiya');   // the page was drawn while hidden: get its neighbour days ready now
    pchScrollToLive('page-choghadiya', function (page) { return page.querySelector('.pch-chogh-row.is-live'); });
  };

  // ── चंद्रबल / ताराबल ──
  // Both need the person's own Janma Rashi (Moon sign) / Janma Nakshatra.
  // Rather than ask for those directly, we ask for birth date + time (which
  // people actually know) and derive Rashi/Nakshatra the same way "today's"
  // values are derived — via the Moon's sidereal longitude at that instant.
  // Birth details are stored only in localStorage (no user account).
  const CHANDRABALAM_GOOD_HOUSES = [1,3,6,7,10,11]; // house-from-janma-rashi considered auspicious
  const TARA_NAMES = ['जन्म','संपत','विपत','क्षेम','प्रत्यरि','साधक','वध (नैधन)','मित्र','परम मित्र'];
  const TARA_GOOD  = [false, true, false, true, false, true, false, true, true];
  function balamHouse(rashiIdx, birthRashiIdx) { return ((rashiIdx - birthRashiIdx + 12) % 12) + 1; }
  function isGoodHouse(house) { return CHANDRABALAM_GOOD_HOUSES.indexOf(house) !== -1; }
  function taraIndex(nakIdx, birthNakIdx) { return (nakIdx - birthNakIdx + 27) % 9; }   // 27 is a multiple of 9

  function pchBirthStorageKey() {
    return 'pch_birth_panchang-user';
  }
  function pchProfileStorageKey() {
    return 'pch_profile_panchang-user';
  }

  // Older profiles stored one fullName; split it at the last space (first name, last name).
  function pchSplitName(full) {
    full = String(full || '').trim();
    const i = full.lastIndexOf(' ');
    return i === -1 ? { firstName: full, lastName: '' } : { firstName: full.slice(0, i).trim(), lastName: full.slice(i + 1).trim() };
  }

  // Unified local-only profile (name, photo, birth). Migrates legacy birth key.
  function pchGetProfile() {
    try {
      const raw = localStorage.getItem(pchProfileStorageKey());
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          const legacyName = (p.firstName == null && p.lastName == null) ? pchSplitName(p.fullName) : null;
          return {
            firstName: legacyName ? legacyName.firstName : (p.firstName || ''),
            lastName: legacyName ? legacyName.lastName : (p.lastName || ''),
            photo: (typeof p.photo === 'string' && p.photo.indexOf('data:image/') === 0) ? p.photo : '',   // stored data may be edited by hand: accept only an inline image
            birthDate: p.birthDate || '',
            birthTime: p.birthTime || '12:00',
            gender: (p.gender === 'm' || p.gender === 'f') ? p.gender : ''   // '' = not given: the app keeps both forms (देता/देती)
          };
        }
      }
    } catch (e) { /* ignore */ }
    // Migrate from legacy birth-only key
    try {
      const legacy = localStorage.getItem(pchBirthStorageKey());
      if (legacy) {
        const saved = JSON.parse(legacy);
        if (saved && saved.birthDate) {
          return {
            firstName: '',
            lastName: '',
            photo: '',
            birthDate: saved.birthDate,
            birthTime: saved.birthTime || '12:00',
            gender: ''
          };
        }
      }
    } catch (e) { /* ignore */ }
    return { firstName: '', lastName: '', photo: '', birthDate: '', birthTime: '12:00', gender: '' };
  }

  function pchSaveProfile(profile) {
    try {
      const prev = pchGetProfile();
      const next = {
        firstName: profile.firstName != null ? profile.firstName : prev.firstName,
        lastName: profile.lastName != null ? profile.lastName : prev.lastName,
        photo: profile.photo != null ? profile.photo : prev.photo,
        birthDate: profile.birthDate != null ? profile.birthDate : prev.birthDate,
        birthTime: profile.birthTime != null ? profile.birthTime : prev.birthTime,
        gender: profile.gender != null ? profile.gender : prev.gender
      };
      localStorage.setItem(pchProfileStorageKey(), JSON.stringify(next));
      // Keep legacy birth key in sync for any older code paths
      if (next.birthDate) {
        localStorage.setItem(pchBirthStorageKey(), JSON.stringify({
          birthDate: next.birthDate,
          birthTime: next.birthTime || '12:00'
        }));
      }
      return next;
    } catch (e) { /* storage unavailable */ return null; }
  }

  // Reads birth details from unified profile (localStorage only).
  function pchGetBirthDetails() {
    const p = pchGetProfile();
    if (p && p.birthDate) {
      return { birthDate: p.birthDate, birthTime: p.birthTime || '12:00' };
    }
    return null;
  }

  window.pchGetProfile = pchGetProfile;
  window.pchSaveProfile = pchSaveProfile;

  // First-person wording by the profile's gender. Any element with data-g-m / data-g-f shows the male or female form;
  // with no gender saved it shows both ("देता/देती"). Also usable from code: pchG('देता', 'देती').
  function pchGender() { try { return pchGetProfile().gender || ''; } catch (e) { return ''; } }
  function pchG(m, f) { const g = pchGender(); return g === 'm' ? m : g === 'f' ? f : m + '/' + f; }
  function pchApplyGender(root) {
    const els = (root || document).querySelectorAll('[data-g-m][data-g-f]');
    for (let i = 0; i < els.length; i++) els[i].textContent = pchG(els[i].getAttribute('data-g-m'), els[i].getAttribute('data-g-f'));
  }
  window.pchG = pchG;
  window.pchApplyGender = pchApplyGender;

  // Derives { rashiIdx, nakshatraIdx } (0-based) from a birth date/time
  // string pair, assuming Indian Standard Time (the vast majority of
  // members' birth records will be IST; this matches the tzOffsetMin
  // fallback used throughout the rest of the Panchang).
  // Returns { rashiIdx, nakshatraIdx }, or null when the saved birth details are
  // unusable (corrupt storage, hand-edited profile…) so callers can ask again
  // instead of rendering NaN-derived garbage.
  function pchBirthIndices(birthDate, birthTime) {
    const [y, mo, d] = String(birthDate).split('-').map(Number);
    const [hh, mm] = String(birthTime || '12:00').split(':').map(Number);
    if (![y, mo, d, hh, mm].every(Number.isFinite)) return null;
    const istMinutes = hh * 60 + mm;
    const utcDate = new Date(Date.UTC(y, mo - 1, d, 0, 0, 0) + (istMinutes - 330) * 60000);
    const jdBirth = julianDay(utcDate);
    const rashiIdx = chandraRashiIndexAt(jdBirth);
    const nakshatraIdx = nakshatraIndexAt(jdBirth);
    if (!Number.isInteger(rashiIdx) || !Number.isInteger(nakshatraIdx)) return null;
    return { rashiIdx: rashiIdx, nakshatraIdx: nakshatraIdx };
  }

  function pchRenderBalam(chandraRashiIdx, currentNakshatraIdx, chandTak, taraTak) {
    const chandEl = pchOut('pch-chandrabalam');
    const taraEl = pchOut('pch-tarabalam');
    if (!chandEl || !taraEl) return;

    const birth = pchGetBirthDetails();
    const idx = birth ? pchBirthIndices(birth.birthDate, birth.birthTime) : null;
    if (!idx) {   // nothing saved, or what is saved can't be used → ask (again)
      const prompt = '<a href="javascript:void(0)" onclick="openProfileModal()" style="color:var(--violet,#B8860B); text-decoration:underline;">जन्म विवरण दर्ज करें</a>';
      chandEl.innerHTML = prompt;
      taraEl.innerHTML = prompt;
      return;
    }

    const house = balamHouse(chandraRashiIdx, idx.rashiIdx);
    const chandGood = isGoodHouse(house);
    chandEl.innerHTML = '<span style="color:' + (chandGood ? '#1E7A4A' : '#B23A2E') + ';">' +
      (chandGood ? 'शुभ' : 'अशुभ') + '</span> (' + house + 'वाँ भाव)' + (chandTak || '');

    const taraIdx = taraIndex(currentNakshatraIdx, idx.nakshatraIdx);
    const taraGood = TARA_GOOD[taraIdx];
    taraEl.innerHTML = TARA_NAMES[taraIdx] + ' <span style="color:' + (taraGood ? '#1E7A4A' : '#B23A2E') + ';">(' +
      (taraGood ? 'शुभ' : 'अशुभ') + ')</span>' + (taraTak || '');
  }

  let pchRefreshTimer = null;
  let pchTransTimer = null;     // fires ~1.5 s after the next Panchang change, so the toast is not left waiting for the minute tick
  let pchKaalBounds = [];       // start / end instants (ms) of today's kaal / muhurat windows
  function pchScheduleTransition(boundsMs) {
    if (pchTransTimer) { clearTimeout(pchTransTimer); pchTransTimer = null; }
    if (PCH.lat === null || (PCH.customDateTime && !pchCal.followNow)) return;   // live mode only
    const nowMs = Date.now();
    let next = Infinity;
    boundsMs.forEach(function (ms) { if (ms > nowMs && ms < next) next = ms; });
    if (next - nowMs > 61000) return;      // later ones are picked up by the next minute's calculation, which re-arms this
    pchTransTimer = setTimeout(function () {
      pchTransTimer = null;
      if (document.hidden || PCH.lat === null) return;
      if (pchCal.followNow) pchCalApplyNow(false);
      else if (!PCH.customDateTime) pchRunCalculation();
    }, next - nowMs + 1500);
  }
  let pchPageObserver = null;
  let pchWasVisible = false;

  function pchIsPageVisible() {
    const el = document.getElementById('page-panchang');
    if (!el) return false;
    if (el.style.display === 'none') return false;
    const cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
    if (cs && cs.display === 'none') return false;
    return true;
  }

  function pchStopTimers() {
    if (pchRefreshTimer) { clearTimeout(pchRefreshTimer); pchRefreshTimer = null; }
  }

  function pchStartTimers() {
    pchStopTimers();
    // Full recompute (Tithi/Nakshatra/Yoga/Karana/Choghadiya etc.) exactly
    // when the current minute changes — skipped while a custom timestamp
    // override is active, since the result for a fixed instant doesn't
    // change. Scheduled with a one-off timeout to the next minute boundary,
    // then re-armed after each recompute, so it stays aligned indefinitely.
    function scheduleNextMinuteTick() {
      const now = new Date();
      const msToNextMinute = 60000 - (now.getSeconds() * 1000 + now.getMilliseconds());
      pchRefreshTimer = setTimeout(() => {
        // keeps running on every page (full lists, timeline, settings…), not only the main one,
        // so the change toast works wherever the person is; only a hidden tab skips the work
        if (PCH.lat !== null && !PCH.customDateTime && !document.hidden) pchRunCalculation();
        scheduleNextMinuteTick();
      }, msToNextMinute);
    }
    scheduleNextMinuteTick();
  }

  // Any code path that makes #page-panchang visible (button click, back
  // navigation, deep link, etc.) is caught here and forces a fresh
  // recalculation — this does not depend on showPanchang() being the only
  // entry point.
  function pchInitVisibilityWatch() {
    const el = document.getElementById('page-panchang');
    if (!el || pchPageObserver) return;
    pchPageObserver = new MutationObserver(() => {
      const visibleNow = pchIsPageVisible();
      if (visibleNow && !pchWasVisible) {
        if (PCH.lat !== null) pchRunCalculation();
        pchStartTimers();
      }
      // leaving the main page no longer stops the minute timer (see pchStartTimers)
      pchWasVisible = visibleNow;
    });
    pchPageObserver.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
    // Also recompute whenever the browser tab/app regains focus or visibility
    // while the Panchang page happens to be open.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && PCH.lat !== null) pchRunCalculation();
    });
    window.addEventListener('focus', () => {
      if (PCH.lat !== null) pchRunCalculation();
    });
  }

  // Re-run the calculation if a location is already chosen. Exposed because the
  // profile code below lives outside this closure and cannot see PCH.
  window.pchRecalcIfReady = function() {
    if (PCH.lat !== null) pchRunCalculation();
  };

  window.showPanchang = function() {
    showSecondaryPage('page-panchang');
    spDropHistory();                                          // coming home from a page with a history entry: drop it
    pchInitVisibilityWatch();
    if (PCH.lat === null) {
      document.getElementById('pch-content').style.display = 'none';
      pchHideLocationSection();
      pchNetStart();                                          // connectivity gate, then the normal pchBootLocation()
    } else {
      pchRunCalculation();
    }
    pchWasVisible = true;
    pchStartTimers();
  };

  // Hides the location section and, if it was open as the popup, closes the popup and unlocks page scrolling.
  function pchHideLocationSection() {
    const sec = document.getElementById('pch-location-section');
    const wasPopup = !!(sec && sec.classList.contains('is-popup'));
    if (wasPopup) spModalClosed('pch-location-section');   // its Back entry goes with it
    if (sec) { sec.style.display = 'none'; sec.classList.remove('is-popup'); }
    if (wasPopup) spAnimOut(sec, 'sp-pop-closing');       // closed at once; its picture fades out
    document.body.style.overflow = '';
    lmReset();
  }
  // Cancel: outside tap, × or Esc. Whatever was picked in the popup is discarded.
  window.pchCloseLocationPopup = function () {
    pchHideLocationSection();
    pchSetStatus('');
  };
  function pchShowLocationBar() {
    const bar = document.getElementById('pch-badle-bar');
    if (bar) bar.style.display = 'flex';
    // A silent background refresh (every minute) must not close the picker while someone is
    // choosing in it; the popup closes only through OK / cancel. The first-open inline
    // variant still hides as soon as a calculation starts.
    const sec = document.getElementById('pch-location-section');
    if (!(sec && sec.classList.contains('is-popup'))) pchHideLocationSection();
    pchShowGpsLoading(false);
  }

  // "अभी (Live)" — clear any custom override and go back to live time.
  window.pchResetToLiveDateTime = function() {
    PCH.customDateTime = null;
    if (PCH.lat !== null) { pchBusy.show('calc'); pchRunCalculation(); }
  };

  // Opens the location · date · time picker as a popup over the panchang (like the profile popup).
  // The panchang stays visible behind it. Nothing is applied until OK; outside tap / × / Esc cancels.
  window.pchOpenLocationSelector = function() {
    pchTourCancel();
    const sec = document.getElementById('pch-location-section');
    if (sec) sec.classList.add('is-popup');
    document.body.style.overflow = 'hidden';
    spModalOpened('pch-location-section', function () { window.pchCloseLocationPopup(); });   // Back = cancel
    pchRevealLocationSection();
    pchSetStatus('');
    const sheet = sec && sec.querySelector('.pch-loc-sheet');
    if (sheet) sheet.scrollTop = 0;
  };

  function pchSetStatus(msg, isError) {
    const el = document.getElementById('pch-location-status');
    el.textContent = msg;
    el.style.color = isError ? '#B23A2E' : 'var(--ink-soft)';
  }

  function pchShowGpsLoading(show) {
    const el = document.getElementById('pch-gps-loading');
    if (el) el.style.display = show ? 'flex' : 'none';
  }

  function pchRevealLocationSection() {
    const sec = document.getElementById('pch-location-section');
    if (sec) sec.style.display = '';
    lmInit();
  }

  /* ══════════════════════════════════════════════════════════════════
     LOCATION STATE · GPS SUCCESS · LAUNCH ACCOUNTING · INFORMATIVE POPUP

     Start-up never waits for GPS: the Panchang is calculated at once for the saved
     location (GPS coordinates saved earlier, a manual city, or the default Beawar).
     The OS location dialog is requested only after the person picks GPS in the
     Change card, ticks the consent box and confirms.

     "GPS successfully used" is saved only when consent, permission, valid coordinates,
     reverse geocoding and a successful Panchang calculation all happened.

     GPS reminder popup (pchGpsPopupCount):
       First open: the Panchang is shown for the default Beawar, with no GPS question, so the
       person can explore the app first.
       Place on screen is NOT the GPS place (default Beawar or a manual city)
                                          -> once after every 5th Panchang calculation
                                             (counter 1-4 silent; 5 schedules the popup)
       Place on screen is the GPS place   -> never (counter back to 0)
       GPS consent withdrawn in Account Settings -> treated like any other non-GPS place (every 5th)
     A "calculation" here is one the person starts: opening the app, OK in the Change card, a
     calendar date, a time, सूर्योदय / अभी — exactly the calls that show the busy overlay. The
     silent per-minute / resume refreshes are not counted. The counter is kept in localStorage,
     so it carries across launches; it restarts at 0 once the popup has actually been shown.
     ══════════════════════════════════════════════════════════════════ */
  const PCH_LOC_KEY = 'pch_location_state_v1';
  const PCH_POPUP_EVERY = 5;
  const PCH_IST = 'Asia/Kolkata';
  const PCH_DEFAULT_LOC = {
    lat: 26.1011, lon: 74.3200,                       // Beawar's real coordinates (the PIN code 305901 is not a coordinate)
    name: 'Beawar', district: 'Beawar', state: 'Rajasthan', country: 'India', pin: '305901',
    iana: PCH_IST, tz: 330
  };

  let pchLocMem = null;   // fallback when localStorage is unavailable (private mode / blocked)
  function pchLocRead() {
    const s = {
      gps_location_successfully_used: false,
      current_location_source: 'default',            // 'default' | 'manual' | 'gps'
      gps_permission_status: 'unknown',              // 'unknown' | 'granted' | 'denied' | 'unavailable'
      last_successful_gps_coordinates: null,         // { lat, lon, state, iana, tz, ts }
      gps_popup_calc_counter: 0,                     // user-started Panchang calculations on a non-GPS place since the last popup
      last_manual_location: null,                    // { lat, lon, name, state, iana }
      gps_consent_withdrawn: false                   // true after the person withdrew GPS consent in Account Settings
    };
    let o = null;
    try { o = JSON.parse(localStorage.getItem(PCH_LOC_KEY) || 'null'); } catch (e) { o = null; }
    if (!o && pchLocMem) o = pchLocMem;
    if (o && typeof o === 'object') {
      s.gps_location_successfully_used = o.gps_location_successfully_used === true;
      s.gps_consent_withdrawn = o.gps_consent_withdrawn === true;
      if (o.current_location_source === 'manual' || o.current_location_source === 'gps') s.current_location_source = o.current_location_source;
      if (typeof o.gps_permission_status === 'string') s.gps_permission_status = o.gps_permission_status;
      const g = o.last_successful_gps_coordinates;
      if (g && pchValidCoords(+g.lat, +g.lon)) {
        s.last_successful_gps_coordinates = { lat: +g.lat, lon: +g.lon, state: String(g.state || ''), iana: String(g.iana || ''), tz: isFinite(+g.tz) ? +g.tz : 330, ts: +g.ts || 0 };
      }
      const c = parseInt(o.gps_popup_calc_counter, 10);
      s.gps_popup_calc_counter = c > 0 ? c : 0;
      const m = o.last_manual_location;
      if (m && pchValidCoords(+m.lat, +m.lon) && m.name) {
        s.last_manual_location = { lat: +m.lat, lon: +m.lon, name: String(m.name), state: String(m.state || ''), iana: String(m.iana || '') };
      }
    }
    if (s.current_location_source === 'gps' && !s.last_successful_gps_coordinates) s.current_location_source = s.last_manual_location ? 'manual' : 'default';
    if (s.current_location_source === 'manual' && !s.last_manual_location) s.current_location_source = 'default';
    return s;
  }
  // read-modify-write in one synchronous step: increments and resets are atomic within the page
  function pchLocWrite(patch) {
    const s = Object.assign(pchLocRead(), patch);
    pchLocMem = s;
    try { localStorage.setItem(PCH_LOC_KEY, JSON.stringify(s)); } catch (e) { /* kept in memory for this launch */ }
    return s;
  }

  function pchValidCoords(lat, lon) {
    return typeof lat === 'number' && typeof lon === 'number' && isFinite(lat) && isFinite(lon)
      && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
  }

  /* ── GPS reminder: counted per user-started calculation (see the header above) ── */
  let pchInfoShown = false;                                 // true while the popup is on screen
  function pchGpsPopupCount() {
    if (PCH.lat === null || PCH.name === LM_GPS_NAME) return;   // the GPS place is on screen: nothing to remind
    const s = pchLocRead();                                 // consent withdrawn in Account Settings is counted like any other non-GPS place
    const n = s.gps_popup_calc_counter + 1;
    pchLocWrite({ gps_popup_calc_counter: n });
    if (n >= PCH_POPUP_EVERY) pchScheduleInfoPopup();       // stays >= 5 until it is really shown, so a skipped popup comes back next time
  }

  /* Guided tour popup. Scheduled once the Panchang is on screen (never at launch itself), shown after PCH_TOUR_DELAY_MS.
     It blurs the screen, spotlights only the page's Change button (a live copy sits exactly over it) and has an OK button. */
  const PCH_TOUR_DELAY_MS = 5000;
  let pchTourTimer = null;
  function pchTourCancel() { clearTimeout(pchTourTimer); pchTourTimer = null; }
  function pchTourPlace() {
    const el = document.getElementById('pch-info-popup'), spot = document.getElementById('pch-info-spot'), btn = document.getElementById('pch-badle-btn');
    if (!el || el.hidden || !spot || !btn) return;
    const r = btn.getBoundingClientRect();
    spot.style.left = r.left + 'px'; spot.style.top = r.top + 'px';
    spot.style.width = r.width + 'px'; spot.style.height = r.height + 'px';
    // card sits directly above the button (below it only when there is no room above), with a pointer toward it
    const card = el.querySelector('.pch-info-card');
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const w = card.offsetWidth, h = card.offsetHeight, gap = 12;
    let left = Math.round((vw - w) / 2);
    let top = r.top - gap - h;
    const below = top < 8;
    if (below) top = Math.min(r.bottom + gap, vh - h - 8);
    card.style.left = left + 'px'; card.style.top = Math.max(8, top) + 'px';
    card.style.setProperty('--tour-arrow-x', Math.max(24, Math.min(w - 24, r.left + r.width / 2 - left)) + 'px');
    el.classList.toggle('is-below', below);
  }
  /* Example in the popup text: next day's sunrise in two far-apart cities (Kolkata, Jaisalmer), fetched from Open-Meteo.
     If the request fails the example sentence simply stays hidden. */
  function pchTourFetchExample() {
    const ist = new Date(Date.now() + 330 * 60000 + 86400000);          // tomorrow, India date
    const day = ist.toISOString().slice(0, 10);
    const fmt = function (iso) {                                          // "2026-11-30T06:01" -> "6:01"
      const m = /T(\d{2}):(\d{2})/.exec(iso || ''); if (!m) return '';
      const h = +m[1] % 12 || 12; return h + ':' + m[2];
    };
    return fetch('https://api.open-meteo.com/v1/forecast?latitude=22.5726,26.9157&longitude=88.3639,70.9083&daily=sunrise&timezone=Asia%2FKolkata&start_date=' + day + '&end_date=' + day, { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!Array.isArray(d) || d.length < 2) return;
        const k = fmt(d[0].daily && d[0].daily.sunrise && d[0].daily.sunrise[0]), j = fmt(d[1].daily && d[1].daily.sunrise && d[1].daily.sunrise[0]);
        if (!k || !j) return;
        document.getElementById('pch-eg-kol').textContent = k;
        document.getElementById('pch-eg-jsm').textContent = j;
        document.getElementById('pch-info-eg').hidden = false;
      })
      .catch(function () { /* offline: no example sentence */ });
  }
  function pchScheduleInfoPopup() {
    if (pchInfoShown || pchTourTimer) return;               // already on screen / already scheduled
    const sun = pchTourFetchExample();                       // fetched during the wait
    pchTourTimer = setTimeout(async function () {
      pchTourTimer = null;
      await Promise.race([sun, new Promise(function (res) { setTimeout(res, 2500); })]);   // never hold the popup back for long
      pchShowInfoPopup();
    }, PCH_TOUR_DELAY_MS);
  }
  /* Soft scroll for the tour popup, timed exactly like the Hora page's scroll-to-live-item (ease-in-out cubic, 0.9–1.7 s by
     distance). It never fights the user: while a finger is down / the wheel or a key is in use the animation waits,
     then carries on from wherever the user left the page. getTarget() is re-read every frame (the button may move while
     the page settles). Resolves when it arrives (or after maxMs). */
  let pchSoftToken = 0;
  function pchSoftScroll(getTarget, maxMs) {
    const token = ++pchSoftToken;
    const jump = function (y) { try { window.scrollTo({ top: y, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, y); } };
    const clampT = function () { return Math.max(0, Math.min(Math.max(0, document.documentElement.scrollHeight - window.innerHeight), Math.round(getTarget()))); };
    return new Promise(function (resolve) {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { jump(clampT()); resolve(); return; }
      let touching = false, lastUser = 0, raf = 0;
      const mark = function () { lastUser = performance.now(); };
      const tStart = function () { touching = true; mark(); }, tEnd = function () { touching = false; mark(); };
      const L = [['touchstart', tStart], ['touchend', tEnd], ['touchcancel', tEnd], ['wheel', mark], ['keydown', mark]];
      L.forEach(function (x) { window.addEventListener(x[0], x[1], { passive: true, capture: true }); });
      const done = function () { cancelAnimationFrame(raf); L.forEach(function (x) { window.removeEventListener(x[0], x[1], true); }); resolve(); };
      // Same speed and curve as the Hora page's scroll-to-live-item: ease-in-out cubic, 0.9–1.7 s depending on the distance.
      const ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
      const durFor = function (dist) { return Math.min(1700, Math.max(900, 700 + dist * 0.5)); };
      const tAll = performance.now();
      let from = window.pageYOffset, segStart = tAll, dur = durFor(Math.abs(clampT() - from)), paused = false;
      const step = function (now) {
        if (token !== pchSoftToken) { done(); return; }                 // a newer soft scroll took over
        if (now - tAll > (maxMs || 4000)) { jump(clampT()); done(); return; }
        const userBusy = touching || now - lastUser < 140;
        if (userBusy) { paused = true; raf = requestAnimationFrame(step); return; }   // user is scrolling: leave the page alone
        const to = clampT();
        if (paused) {                                                    // user let go: carry on from where they left the page
          paused = false; from = window.pageYOffset; segStart = now; dur = durFor(Math.abs(to - from));
        }
        const k = Math.min(1, (now - segStart) / dur);
        jump(from + (to - from) * ease(k));
        if (k >= 1) { done(); return; }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });
  }
  let pchTourReturnY = null;   // where the page was before the tour scrolled it; null = nothing to go back to

  async function pchShowInfoPopup() {
    if (pchInfoShown) return;
    const el = document.getElementById('pch-info-popup');
    const btn = document.getElementById('pch-badle-btn');
    if (!el || !btn || !btn.offsetParent) return;           // Panchang page not showing: skip this launch, nothing counted
    if (document.body.style.overflow === 'hidden') return;  // another popup / the location picker is open
    pchInfoShown = true;
    const savedY = window.pageYOffset;
    const br = btn.getBoundingClientRect();
    if (br.top < 0 || br.bottom > window.innerHeight) {      // moved off-screen meanwhile: glide the button to the middle first
      await pchSoftScroll(function () { const r = btn.getBoundingClientRect(); return window.pageYOffset + r.top + r.height / 2 - window.innerHeight / 2; }, 3000);
      if (!btn.offsetParent || document.body.style.overflow === 'hidden') { pchInfoShown = false; return; }   // page changed / another popup opened meanwhile
    }
    pchTourReturnY = Math.abs(window.pageYOffset - savedY) > 4 ? savedY : null;   // remember the user's place only if we moved them
    const placeEl = document.getElementById('pch-info-place');
    if (placeEl) placeEl.textContent = PCH.name || PCH_DEFAULT_LOC.name;
    el.hidden = false;
    el.classList.add('is-tour');
    document.body.style.overflow = 'hidden';
    spModalOpened('pch-info-popup', function () { window.pchCloseInfoPopup(); });   // Back = Ok
    pchTourPlace();
    // Phase B: the cycle restarts once the popup has actually been shown
    pchLocWrite({ gps_popup_calc_counter: 0 });            // a new cycle of 5 starts once the popup has actually been shown
  }
  window.addEventListener('resize', pchTourPlace);
  // OK or Esc: closes the popup only (never asks for GPS). A tap on the blurred area does nothing.
  window.pchCloseInfoPopup = function (stayHere) {
    pchTourCancel();
    const el = document.getElementById('pch-info-popup');
    if (el && !el.hidden) {
      el.hidden = true; document.body.style.overflow = '';
      spAnimOut(el, 'sp-out', function () { if (el.hidden) el.classList.remove('is-tour', 'is-below'); });   // keeps its place while it fades
      spModalClosed('pch-info-popup');
      pchInfoShown = false;                                 // the next cycle of 5 may show it again
      // glide back to where the user was before the tour moved the page (not when the location picker is opening)
      const y = pchTourReturnY; pchTourReturnY = null;
      if (y !== null && stayHere !== true) pchSoftScroll(function () { return y; }, 3000);
    }
  };
  // the highlighted Change button: close the tour, then open the location picker
  window.pchTourChange = function () {
    window.pchCloseInfoPopup(true);
    window.pchOpenLocationSelector();
  };
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    const el = document.getElementById('pch-info-popup');
    if (el && !el.hidden) window.pchCloseInfoPopup();
  });

  /* ── start-up ──
     Four independent pieces of state (kept apart on purpose):
       permission  : 'granted' | 'denied' | 'prompt' | 'unknown'   (Permissions API, never prompts)
       GPS fix     : pchGpsLocState  idle | loading | available | timeout | unavailable | error
       source      : current_location_source  gps | manual | default   (saved in localStorage)
       experience  : gps_location_successfully_used / launch counter  (decides the reminder popup)
     A failed fix with permission granted only sets pchGpsFailed (retry + notice); it never touches the others. */
  let pchBootStarted = false;
  async function pchGpsPermState() {
    try {
      if (navigator.permissions && navigator.permissions.query) {
        const st = await navigator.permissions.query({ name: 'geolocation' });
        return st.state;
      }
    } catch (e) { /* unsupported (older Safari) */ }
    return 'unknown';
  }
  function pchAcquireGpsWithin(ms) {                        // a slow fix must not hold the first screen hostage
    return Promise.race([pchAcquireGps(), new Promise(function (_, rej) { setTimeout(function () { rej({ kind: 'position', code: 3 }); }, ms); })]);
  }
  async function pchBootLocation() {
    if (pchBootStarted) return;
    pchBootStarted = true;
    const s = pchLocRead();
    const perm = await pchGpsPermState();
    const granted = perm === 'granted';
    const autoGps = granted && !s.gps_consent_withdrawn;     // consent withdrawn: never read GPS on its own
    if (perm !== 'unknown' && s.gps_permission_status !== perm) pchLocWrite({ gps_permission_status: perm });
    pchGpsBindTriggers();
    PCH.customDateTime = null;                                // the device's current date & time
    const src = s.current_location_source;
    let loc = null, gpsDone = false, calcOk = false;          // calcOk: returned to the offline gate (see OFFLINE SCREEN)
    if (src === 'gps') {
      const g = s.last_successful_gps_coordinates;
      loc = { lat: g.lat, lon: g.lon, name: LM_GPS_NAME, place: g.place || '', state: g.state, iana: g.iana, tz: g.tz };
    } else if (src === 'manual') {
      const m = s.last_manual_location;
      loc = { lat: m.lat, lon: m.lon, name: m.name, state: m.state, iana: m.iana, tz: 330 };
    } else if (autoGps) {
      // Returning / installed-PWA user whose permission is already granted but who has no saved GPS state yet:
      // go straight to the current GPS place (no Beawar first, no dialog - permission is already given).
      pchBusy.show('gps');
      pchGpsLocState = 'loading';
      try {
        const g = await pchAcquireGpsWithin(16000);
        gpsDone = await pchApplyGpsLocation(g);
        pchGpsLocState = gpsDone ? 'available' : 'error';
      } catch (e) { pchGpsNoteError(e); }
      if (!gpsDone) {                                         // temporary fallback: a saved place if any, else Beawar
        const m = s.last_manual_location;
        loc = m ? { lat: m.lat, lon: m.lon, name: m.name, state: m.state, iana: m.iana, tz: 330 } : PCH_DEFAULT_LOC;
      }
    } else {
      loc = PCH_DEFAULT_LOC;                                  // first-time / denied / not asked: no dialog, Beawar
    }
    if (loc) {
      PCH.lat = loc.lat; PCH.lon = loc.lon; PCH.name = loc.name; PCH.place = loc.name === LM_GPS_NAME ? (loc.place || '') : loc.name; PCH.state = loc.state || '';
      PCH.iana = loc.iana === PCH_IST ? PCH_IST : '';
      PCH.tzOffsetMin = PCH.iana ? 330 : (loc.tz || 330);     // refined by the sun-times fetch for places outside India
      pchBusy.show('sun', (loc.name === LM_GPS_NAME ? 'वर्तमान GPS स्थान' : loc.name) + ' के लिए पंचांग तैयार हो रहा है');
      try { calcOk = (await pchRunCalculation()) === true; } catch (e) { /* the page shows its own error status */ }
    }
    if (autoGps && src !== 'manual' && !gpsDone) {            // permission fine, fix missing or stale: keep trying quietly
      pchGpsPending = true;
      pchGpsFailed = src !== 'gps';                           // a saved GPS fix is a normal view; only a fallback place needs the notice
      if (src === 'gps') pchGpsTry(); else pchGpsRetryArm();
      pchGpsNoticeRefresh();
    }
    return loc ? calcOk : gpsDone;                            // true = the first Panchang was calculated and painted
  }

  /* ── GPS: permission, coordinates, reverse geocoding, time zone ── */
  const PCH_GPS_DENIED_MSG_POPUP = 'GPS location की अनुमति अवरुद्ध है। कृपया मोबाइल/ब्राउज़र की सेटिंग्स में जाकर इस एप्लिकेशन को GPS location की अनुमति दें, अथवा शहर का नाम मैन्युअल रूप से खोजें।';
  function pchGpsFailMsg(e) {
    const tail = ' आप शहर मैन्युअल रूप से भी चुन सकते हैं।';
    const k = e && e.kind, c = e && e.code;
    if (k === 'unavailable') return 'इस डिवाइस/ब्राउज़र पर GPS उपलब्ध नहीं है।' + tail;
    if (k === 'insecure') return 'GPS केवल सुरक्षित (HTTPS) पेज पर काम करता है।' + tail;
    if (k === 'position') {
      if (c === 1) return PCH_GPS_DENIED_MSG_POPUP;
      if (c === 2) return 'स्थान की जानकारी नहीं मिल पाई। कृपया अपने डिवाइस की लोकेशन सेवा (GPS) चालू करें और दोबारा प्रयास करें।' + tail;
      if (c === 3) return 'स्थान पता करने में अधिक समय लग रहा है। कृपया दोबारा प्रयास करें।' + tail;
    }
    if (k === 'invalid') return 'GPS से मिले निर्देशांक मान्य नहीं हैं। कृपया दोबारा प्रयास करें।' + tail;
    if (k === 'geocode') return 'आपके स्थान की पहचान नहीं हो सकी। कृपया इंटरनेट जाँचकर दोबारा प्रयास करें।' + tail;
    if (k === 'calc') return 'GPS स्थान के लिए पंचांग लोड नहीं हो सका। कृपया दोबारा प्रयास करें।' + tail;
    return 'GPS स्थान प्राप्त नहीं हो सका।' + tail;
  }

  function pchGetPosition() {
    return new Promise(function (resolve, reject) {
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    });
  }
  // Country + state from the coordinates. A GPS fix must never be thrown away just because ONE lookup service is
  // unreachable (iPhone home-screen apps often have no network for the first second after launch, and content blockers /
  // iCloud Private Relay / a provider's fair-use block can stop a single host). So: BigDataCloud, one quick retry,
  // then OpenStreetMap Nominatim, and finally the device's own time zone (Asia/Kolkata = India) with no place name.
  async function pchFetchJson(url, ms) {
    const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const to = ctl ? setTimeout(function () { ctl.abort(); }, ms) : null;
    try {
      const res = await fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
      if (!res.ok) throw new Error('geocode http ' + res.status);
      return await res.json();
    } finally { if (to) clearTimeout(to); }
  }
  async function pchGeoBigDataCloud(lat, lon) {
    const d = await pchFetchJson('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon + '&localityLanguage=en', 5000);
    const country = String((d && d.countryCode) || '').trim().toUpperCase();
    if (!country) throw new Error('geocode: no country');
    return { country: country, state: String((d && d.principalSubdivision) || '').trim(), place: String((d && (d.city || d.locality)) || '').trim() };
  }
  async function pchGeoNominatim(lat, lon) {
    const d = await pchFetchJson('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&addressdetails=1&accept-language=en&lat=' + lat + '&lon=' + lon, 5000);
    const a = (d && d.address) || {};
    const country = String(a.country_code || '').trim().toUpperCase();
    if (!country) throw new Error('geocode: no country');
    return { country: country, state: String(a.state || '').trim(), place: String(a.city || a.town || a.village || a.county || '').trim() };
  }
  function pchGeoFromDeviceZone() {
    let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { tz = ''; }
    if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return { country: 'IN', state: '', place: '' };
    throw new Error('geocode: no fallback');
  }
  async function pchReverseGeocode(lat, lon) {
    try { return await pchGeoBigDataCloud(lat, lon); } catch (e1) { /* try again below */ }
    await new Promise(function (r) { setTimeout(r, 900); });                      // the network may simply not be ready yet
    try { return await pchGeoBigDataCloud(lat, lon); } catch (e2) { /* next provider */ }
    try { return await pchGeoNominatim(lat, lon); } catch (e3) { /* last resort */ }
    return pchGeoFromDeviceZone();
  }
  // Steps 1-4 of a GPS fix: coordinates -> validation -> place identification -> time zone.
  // Throws { kind, code? } on any failure; the OS permission dialog (if still needed) appears inside getCurrentPosition.
  // Place/time-zone fields of a GPS loc from the reverse-geocode result (shared by the normal and the fast path).
  function pchGpsLocFrom(lat, lon, geo) {
    const india = geo.country === 'IN';                        // every Indian location uses IST
    let iana = india ? PCH_IST : '';
    if (!iana) { try { iana = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { iana = ''; } }
    return { lat: lat, lon: lon, name: LM_GPS_NAME, place: geo.place, state: geo.state, mode: 'gps', iana: iana, tz: india ? 330 : -new Date().getTimezoneOffset(), country: geo.country };
  }
  // opts.fast (user just gave consent: toggle / Change card): don't wait for the place-name lookup. The Panchang only
  // needs the coordinates and the time zone, which come from the device clock (same result as the lookup gives for
  // India); the lookup runs in the background as loc.geoP and pchGpsRefine fills in the place name / state afterwards.
  async function pchAcquireGps(opts) {
    if (!navigator.geolocation) throw { kind: 'unavailable' };
    if (window.isSecureContext === false) throw { kind: 'insecure' };
    let pos;
    try { pos = await pchGetPosition(); } catch (err) { throw { kind: 'position', code: err && err.code }; }
    const lat = pos && pos.coords ? pos.coords.latitude : NaN, lon = pos && pos.coords ? pos.coords.longitude : NaN;
    if (!pchValidCoords(lat, lon)) throw { kind: 'invalid' };
    if (opts && opts.fast) {
      let zoneIN = false; try { zoneIN = !!pchGeoFromDeviceZone(); } catch (e) { zoneIN = false; }
      const loc = pchGpsLocFrom(lat, lon, { country: zoneIN ? 'IN' : '', state: '', place: '' });
      loc.geoP = pchReverseGeocode(lat, lon).then(function (g) { return pchGpsLocFrom(lat, lon, g); }).catch(function () { return null; });
      return loc;
    }
    let geo;
    try { geo = await pchReverseGeocode(lat, lon); } catch (err) { throw { kind: 'geocode' }; }
    return pchGpsLocFrom(lat, lon, geo);
  }

  // After a fast GPS apply: once the place lookup answers, add the place name / state (and correct the time zone if the
  // lookup disagrees with the device clock) — silently, and only if that same GPS fix is still the one on screen.
  function pchGpsRefine(loc) {
    if (!loc || !loc.geoP) return;
    loc.geoP.then(function (full) {
      if (!full || PCH.name !== LM_GPS_NAME || PCH.lat !== loc.lat || PCH.lon !== loc.lon) return;
      if (full.place === (PCH.place || '') && full.state === (PCH.state || '') && full.tz === PCH.tzOffsetMin) return;
      pchApplyGpsLocation(full);                              // re-saves the fix with the place and recalculates
    });
  }

  // Step 5-8: make the GPS place current, calculate and verify the Panchang loaded, then save the success.
  // On failure the previous place is restored and nothing about GPS success is saved.
  async function pchApplyGpsLocation(loc) {
    const prev = { lat: PCH.lat, lon: PCH.lon, name: PCH.name, place: PCH.place, state: PCH.state, tz: PCH.tzOffsetMin, iana: PCH.iana };
    PCH.lat = loc.lat; PCH.lon = loc.lon; PCH.name = LM_GPS_NAME; PCH.place = loc.place || ''; PCH.state = loc.state || '';
    PCH.iana = loc.iana === PCH_IST ? PCH_IST : '';
    PCH.tzOffsetMin = loc.tz || 330;
    let ok = false;
    try { ok = await pchRunCalculation(); } catch (e) { ok = false; }
    if (!ok) {
      PCH.lat = prev.lat; PCH.lon = prev.lon; PCH.name = prev.name; PCH.place = prev.place; PCH.state = prev.state; PCH.tzOffsetMin = prev.tz; PCH.iana = prev.iana;
      if (prev.lat !== null) pchRunCalculation();             // put the previous place's Panchang back on screen
      return false;
    }
    pchSaveGpsFix(loc);
    return true;
  }
  // Save a GPS fix as the current place (PCH must already hold it).
  function pchSaveGpsFix(loc) {
    pchLocWrite({
      gps_location_successfully_used: true,
      gps_consent_withdrawn: false,                           // consent given again (Change card: ticked box + OK)
      current_location_source: 'gps',
      gps_permission_status: 'granted',
      last_successful_gps_coordinates: { lat: loc.lat, lon: loc.lon, place: loc.place || '', state: loc.state || '', iana: PCH.iana || loc.iana || '', tz: PCH.tzOffsetMin, ts: Date.now() },
      gps_popup_calc_counter: 0                               // back on GPS: the reminder stops (a new cycle starts if GPS is left)
    });
    pchGpsRetryStop();                                        // a real fix is on screen: nothing left to retry
    pchGpsLocState = 'available';
  }

  /* ── GPS consent (Account Settings → Data & Privacy toggle) ──
     On  = consent given and a GPS place saved. Turning it on never reads GPS directly: it opens the Change card with
           GPS picked, where the person ticks the consent box and taps OK (the same path as everywhere else).
     Off = withdraw: stop all background GPS, delete the saved GPS coordinates from this device, and move the Panchang
           to the last manual place (or the default, Beawar). The OS / browser permission itself can only be revoked
           in the device settings. */
  window.pchGpsConsentOn = function () {
    const s = pchLocRead();
    return !s.gps_consent_withdrawn && !!s.last_successful_gps_coordinates;
  };
  window.pchGpsConsentWithdraw = async function () {
    pchGpsRetryStop();
    pchGpsLocState = 'idle';
    const m = pchLocRead().last_manual_location;
    pchLocWrite({ gps_consent_withdrawn: true, last_successful_gps_coordinates: null, current_location_source: m ? 'manual' : 'default', gps_popup_calc_counter: 0 });
    const loc = m ? { lat: m.lat, lon: m.lon, name: m.name, state: m.state, iana: m.iana, tz: 330 } : PCH_DEFAULT_LOC;
    if (PCH.name === LM_GPS_NAME || PCH.lat === null) {
      PCH.lat = loc.lat; PCH.lon = loc.lon; PCH.name = loc.name; PCH.place = loc.name; PCH.state = loc.state || '';
      PCH.iana = loc.iana === PCH_IST ? PCH_IST : '';
      PCH.tzOffsetMin = PCH.iana ? 330 : (loc.tz || 330);
      try { await pchRunCalculation(); } catch (e) { /* the page shows its own error status */ }
    }
    return PCH.name;
  };
  // Toggle turned on with the consent box ticked: read GPS now (the OS dialog may appear) and switch the Panchang to it.
  // Resolves { ok: true, place } or { ok: false, msg }. Nothing is saved unless the whole GPS flow succeeds.
  window.pchGpsConsentGrant = async function () {
    let loc;
    try {
      loc = await pchAcquireGps({ fast: true });
    } catch (e) {
      if (e && e.kind === 'position' && e.code === 1) pchLocWrite({ gps_permission_status: 'denied' });
      else if (e && e.kind === 'unavailable') pchLocWrite({ gps_permission_status: 'unavailable' });
      return { ok: false, msg: pchGpsFailMsg(e) };
    }
    pchBusy.show('sun', 'वर्तमान GPS स्थान के लिए पंचांग तैयार हो रहा है');
    const ok = await pchApplyGpsLocation(loc);               // saves the fix and clears gps_consent_withdrawn
    if (!ok) { pchBusy.hide(true); return { ok: false, msg: pchGpsFailMsg({ kind: 'calc' }) }; }
    pchGpsRefine(loc);                                        // place name / state follow in the background
    return { ok: true, place: loc.place || '' };
  };

  /* ── GPS retry (permission granted, but no fix yet or a stale one) ──
     Never opens a permission dialog; only runs while the Permissions API says "granted". It retries with growing
     gaps, and again on resume / back online / the permission turning to "granted" later (e.g. enabled in settings).
     Stops once a fix is applied, the person picks a manual place, or permission is denied. */
  let pchGpsPending = false, pchGpsFailed = false, pchGpsTrying = false, pchGpsRetryN = 0, pchGpsRetryTimer = null, pchGpsLocState = 'idle', pchGpsBound = false;
  const PCH_GPS_RETRY_MS = [15000, 30000, 60000, 120000, 300000, 600000];
  function pchGpsRetryStop() {
    clearTimeout(pchGpsRetryTimer); pchGpsRetryTimer = null;
    pchGpsPending = false; pchGpsFailed = false; pchGpsRetryN = 0;
  }
  function pchGpsRetryArm() {
    clearTimeout(pchGpsRetryTimer); pchGpsRetryTimer = null;
    if (!pchGpsPending || pchGpsRetryN >= PCH_GPS_RETRY_MS.length) return;
    pchGpsRetryTimer = setTimeout(pchGpsTry, PCH_GPS_RETRY_MS[pchGpsRetryN++]);
  }
  function pchGpsKick() {                                     // resume / online / permission change: try now, restart the back-off
    if (!pchGpsPending || pchGpsTrying) return;
    clearTimeout(pchGpsRetryTimer); pchGpsRetryTimer = null; pchGpsRetryN = 0;
    pchGpsTry();
  }
  function pchGpsNoticeText() {
    if (!pchGpsPending || !pchGpsFailed) return '';
    return PCH.name === LM_GPS_NAME
      ? 'वर्तमान लोकेशन अभी प्राप्त नहीं हुई; पंचांग पिछली सहेजी गई GPS लोकेशन के अनुसार है। पुनः प्रयास जारी है।'
      : 'वर्तमान लोकेशन प्राप्त नहीं हो सकी; पंचांग फ़िलहाल ' + PCH.name + ' के अनुसार दिखाया जा रहा है। पुनः प्रयास जारी है।';
  }
  function pchGpsNoticeRefresh() { try { pchCalUpdateInfo(); } catch (e) { /* calendar not ready yet */ } }
  function pchGpsNoteError(e) {
    pchGpsLocState = (e && e.kind === 'position') ? (e.code === 3 ? 'timeout' : 'unavailable') : 'error';
    if (e && e.kind === 'position' && e.code === 1) pchLocWrite({ gps_permission_status: 'denied' });
  }
  async function pchGpsTry() {
    pchGpsRetryTimer = null;
    if (!pchGpsPending || pchGpsTrying || document.hidden) return;   // hidden: the visibility trigger resumes it
    if (pchLocRead().gps_consent_withdrawn) { pchGpsRetryStop(); return; }   // consent withdrawn: no background GPS
    pchGpsTrying = true; pchGpsLocState = 'loading';
    try {
      const perm = await pchGpsPermState();
      if (perm === 'denied') { pchLocWrite({ gps_permission_status: 'denied' }); pchGpsRetryStop(); pchGpsLocState = 'idle'; return; }
      const loc = await pchAcquireGps();
      if (!pchGpsPending) return;
      if (LM.d || LM.gpsBusy) { pchGpsRetryArm(); return; }   // the Change card is open / a manual GPS pick is running: leave it alone
      if (pchLocRead().current_location_source === 'manual') { pchGpsRetryStop(); return; }   // the person chose a place meanwhile
      if (PCH.name === LM_GPS_NAME && PCH.lat !== null) {
        const dy = (loc.lat - PCH.lat) * 111.2, dx = (loc.lon - PCH.lon) * 111.2 * Math.cos(PCH.lat * Math.PI / 180);
        if (Math.sqrt(dx * dx + dy * dy) < 0.5) { pchGpsRetryStop(); pchGpsLocState = 'available'; return; }   // same place: nothing to update
      }
      const ok = await pchApplyGpsLocation(loc);              // recalculates the Panchang for the real place
      if (!ok) { pchGpsFailed = true; pchGpsLocState = 'error'; pchGpsRetryArm(); }
    } catch (e) {
      pchGpsNoteError(e);
      if (e && e.kind === 'position' && e.code === 1) pchGpsRetryStop();
      else { pchGpsFailed = true; pchGpsRetryArm(); }
    } finally {
      pchGpsTrying = false;
      pchGpsNoticeRefresh();
    }
  }
  // Triggers (bound once): back to the tab, back online, and the permission itself changing (e.g. allowed later in settings).
  async function pchGpsBindTriggers() {
    if (pchGpsBound) return;
    pchGpsBound = true;
    document.addEventListener('visibilitychange', function () { if (!document.hidden) pchGpsKick(); });
    window.addEventListener('online', pchGpsKick);
    try {
      if (!navigator.permissions || !navigator.permissions.query) return;
      const st = await navigator.permissions.query({ name: 'geolocation' });
      st.onchange = function () {
        pchLocWrite({ gps_permission_status: st.state });
        if (st.state === 'granted') {
          const ls = pchLocRead();
          if (ls.current_location_source !== 'manual' && !ls.gps_consent_withdrawn && !LM.gpsBusy) { pchGpsPending = true; pchGpsFailed = false; pchGpsKick(); }
        } else if (st.state === 'denied') pchGpsRetryStop();
      };
    } catch (e) { /* ignore */ }
  }

  /* ══════════════════════════════════════════════════════════════════
     LOCATION · DATE · TIME PICKER  (the "Change Location & Time" popup)
     Three divided parts + OK. Every choice only edits a draft (LM.d);
     PCH / the calendar are touched only when OK is tapped. Outside tap,
     × and Esc cancel and drop the draft.
       d.loc  { lat, lon, name, state, mode:'gps'|'manual', iana?, tz? } | null
       d.date 'YYYY-MM-DD' (the place's own calendar day)
       d.mode 'now' | 'sunrise' | 'custom'     d.time 'HH:MM' (custom only)
     ══════════════════════════════════════════════════════════════════ */
  const LM = { d: null, initSig: '', initDT: '', bound: false, gpsBusy: false, gpsSel: false, consent: false, gpsTok: 0, searchTok: 0, searchTimer: null,
               results: [], hot: -1, selLabel: '', sunCache: new Map(), sun: null };
  const LM_GPS_NAME = 'वर्तमान GPS स्थान';
  const lmEl = function (id) { return document.getElementById(id); };

  // Offset (minutes east of UTC) of an IANA zone at an instant; null if the zone is unknown.
  function lmIanaOffset(iana, utcMs) {
    try {
      const p = {};
      new Intl.DateTimeFormat('en-US', { timeZone: iana, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
        .formatToParts(new Date(utcMs)).forEach(function (x) { p[x.type] = x.value; });
      const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
      return Math.round((asUTC - Math.floor(utcMs / 1000) * 1000) / 60000);
    } catch (e) { return null; }
  }
  // The draft place's UTC offset for a given day (its own zone, not the browser's).
  function lmTzFor(dateStr) {
    const l = LM.d && LM.d.loc;
    if (l && l.iana) {
      let ms = Date.now();
      if (dateStr) { const p = dateStr.split('-').map(Number); ms = Date.UTC(p[0], p[1] - 1, p[2], 12); }
      const o = lmIanaOffset(l.iana, ms);
      if (o !== null) return o;
    }
    if (l && typeof l.tz === 'number') return l.tz;
    return (PCH && PCH.tzOffsetMin) || 330;
  }
  function lmTodayS() { return ymdAtOffset(new Date(), lmTzFor(null)); }
  function lmHM(date, tz) {
    const l = new Date(date.getTime() + tz * 60000);
    return pad2(l.getUTCHours()) + ':' + pad2(l.getUTCMinutes());
  }
  function lmFmt12(hm) {
    const p = hm.split(':').map(Number);
    return fmtTime(new Date(Date.UTC(2000, 0, 1, p[0], p[1])), 0);
  }
  function lmSig() {
    const d = LM.d;
    return [d.loc ? d.loc.lat + ',' + d.loc.lon : '', d.date, d.mode, d.mode === 'custom' ? d.time : ''].join('|');
  }
  function lmDTSig() {
    const d = LM.d;
    return d ? [d.date, d.mode, d.mode === 'custom' ? d.time : ''].join('|') : '';
  }
  function lmPlaceLabel(loc) {
    if (loc.mode === 'gps') return LM_GPS_NAME + (loc.state ? ', ' + loc.state : ' (' + loc.lat.toFixed(3) + ', ' + loc.lon.toFixed(3) + ')');
    return loc.name + (loc.state ? ', ' + loc.state : '');
  }
  function lmSetOn(el, on) { el.classList.toggle('is-active', !!on); if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', on ? 'true' : 'false'); }

  // Forget the draft (popup closed / calculation took over).
  function lmReset() {
    LM.d = null; LM.gpsBusy = false; LM.gpsTok++; LM.searchTok++;
    clearTimeout(LM.searchTimer); LM.results = []; LM.hot = -1; LM.selLabel = '';
    LM.gpsSel = false; LM.consent = false;
    clearTimeout(LM.scrollTimer);
    const cs = lmEl('lm-consent'), ck = lmEl('lm-consent-check');
    if (cs) { cs.classList.remove('is-open'); cs.setAttribute('inert', ''); cs.setAttribute('aria-hidden', 'true'); }
    if (ck) ck.checked = false;
  }

  // Fresh draft from what is currently applied (or an empty one on the very first open).
  function lmInit() {
    lmBind();
    lmReset();
    const has = PCH.lat !== null, tz = PCH.tzOffsetMin || 330;
    const loc = has ? { lat: PCH.lat, lon: PCH.lon, name: PCH.name, place: PCH.place || '', state: PCH.state || '', mode: PCH.name === LM_GPS_NAME ? 'gps' : 'manual', iana: PCH.iana || '', tz: tz } : null;
    let date = ymdAtOffset(new Date(), tz), mode = 'now', time = '';
    if (has && PCH.customDateTime) {
      date = ymdAtOffset(PCH.customDateTime, tz);
      const si = pchCal.sunInfo;
      if (pchCal.followNow) mode = 'now';
      else if (si && si.sunrise && Math.abs(si.sunrise.getTime() - PCH.customDateTime.getTime()) < 60000) mode = 'sunrise';
      else { mode = 'custom'; time = lmHM(PCH.customDateTime, tz); }
    }
    LM.d = { loc: loc, date: date, mode: mode, time: time };
    LM.initSig = lmSig();
    LM.initDT = lmDTSig();
    const inp = lmEl('lm-search-input');
    LM.selLabel = (loc && loc.mode === 'manual') ? lmPlaceLabel(loc) : '';
    inp.value = LM.selLabel;
    lmHideResults();
    lmRender();
    lmEnsureSunrise();
  }

  function lmRender() {
    const d = LM.d; if (!d) return;
    const loc = d.loc;
    // ── 1 · place
    const lv = lmEl('lm-loc-val');
    lv.textContent = loc ? lmPlaceLabel(loc) : 'अभी चुना नहीं गया';
    lv.classList.toggle('is-empty', !loc);
    const gps = lmEl('lm-gps');
    lmSetOn(gps, LM.gpsSel || (!!loc && loc.mode === 'gps' && !LM.gpsBusy));
    gps.classList.toggle('is-busy', LM.gpsBusy);
    const picked = !LM.gpsSel && !!loc && loc.mode === 'manual' && lmEl('lm-search-input').value.trim() === LM.selLabel && !!LM.selLabel;
    lmEl('lm-search').classList.toggle('is-selected', picked);
    // ── 2 · date
    const tz = lmTzFor(d.date), today = lmTodayS(), isToday = d.date === today;
    const dEl = lmEl('lm-date');
    dEl.min = new Date(pchCalMinUTC()).toISOString().slice(0, 10);
    dEl.max = new Date(pchCalMaxUTC()).toISOString().slice(0, 10);
    dEl.value = d.date;
    lmSetOn(lmEl('lm-today'), isToday);
    lmSetOn(dEl, !isToday);
    const dp = d.date.split('-').map(Number);
    lmEl('lm-date-val').textContent = dp[2] + ' ' + MONTH_NAMES_HI[dp[1] - 1] + ' ' + dp[0] + ', ' + WEEKDAY_NAMES[new Date(Date.UTC(dp[0], dp[1] - 1, dp[2])).getUTCDay()];
    // ── 3 · time
    let shown = '—', hm = '';
    if (d.mode === 'now') { const n = new Date(); shown = fmtTime(n, tz); hm = lmHM(n, tz); }
    else if (d.mode === 'sunrise') {
      const s = LM.sun;
      if (s && s.sunrise) { shown = fmtTime(s.sunrise, s.tz); hm = lmHM(s.sunrise, s.tz); }
      else shown = (s === null) ? '…' : '—';
    } else if (d.time) { shown = lmFmt12(d.time); hm = d.time; }
    lmEl('lm-time-val').textContent = shown;
    lmEl('lm-time').value = hm;
    lmSetOn(lmEl('lm-now'), d.mode === 'now');
    lmSetOn(lmEl('lm-sunrise'), d.mode === 'sunrise');
    lmSetOn(lmEl('lm-time'), d.mode === 'custom');
    const okBtn = lmEl('lm-ok');
    okBtn.textContent = LM.gpsBusy ? 'स्थान पता किया जा रहा है…' : (LM.gpsSel ? 'हाँ, सटीक पंचांग दिखाएँ' : 'OK');
    okBtn.classList.toggle('is-gps', LM.gpsSel || LM.gpsBusy);
    okBtn.disabled = LM.gpsBusy || (LM.gpsSel ? !LM.consent : !loc);
  }

  // Sunrise for the draft place + day (shown as the time while "सूर्योदय" is chosen).
  // Own request on purpose: the draft place is not PCH yet.
  async function lmEnsureSunrise() {
    const d = LM.d;
    if (!d || d.mode !== 'sunrise' || !d.loc) return;
    const key = d.loc.lat + ',' + d.loc.lon + ',' + d.date;
    if (LM.sunCache.has(key)) { LM.sun = LM.sunCache.get(key); lmRender(); return; }
    LM.sun = null; lmRender();
    let out = false;
    try {
      const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + d.loc.lat + '&longitude=' + d.loc.lon + '&daily=sunrise&timezone=auto&start_date=' + d.date + '&end_date=' + d.date, { cache: 'no-store' });
      const data = await res.json();
      if (data && data.daily && data.daily.sunrise) {
        const tz = typeof data.utc_offset_seconds === 'number' ? data.utc_offset_seconds / 60 : lmTzFor(d.date);
        out = { sunrise: parseLocalISOToUTCDate(data.daily.sunrise[0], tz), tz: tz };
        LM.sunCache.set(key, out);
      }
    } catch (e) { /* offline / out of range: show — (OK still falls back to the offline estimate) */ }
    const nd = LM.d;
    if (!nd || !nd.loc || nd.mode !== 'sunrise' || (nd.loc.lat + ',' + nd.loc.lon + ',' + nd.date) !== key) return;   // changed meanwhile
    LM.sun = out; lmRender();
  }

  /* ── events ── */
  function lmBind() {
    if (LM.bound) return;
    LM.bound = true;
    const dEl = lmEl('lm-date'), tEl = lmEl('lm-time'), sEl = lmEl('lm-search-input');
    [dEl, tEl].forEach(function (el) {                       // the whole box opens the picker, not only its icon
      el.addEventListener('click', function () { try { if (typeof el.showPicker === 'function') el.showPicker(); } catch (e) { /* needs a user gesture / unsupported */ } });
    });
    function dateChosen() {
      if (!LM.d || !dEl.value) return;
      let v = dEl.value;
      if (dEl.min && v < dEl.min) v = dEl.min;
      if (dEl.max && v > dEl.max) v = dEl.max;
      LM.d.date = v; lmRender(); lmEnsureSunrise();
    }
    dEl.addEventListener('change', dateChosen);               // 'change' only: 'input' would fire while a year is still being typed
    function timeChosen() {
      if (!LM.d || !tEl.value) return;
      LM.d.mode = 'custom'; LM.d.time = tEl.value; lmRender();
    }
    tEl.addEventListener('change', timeChosen);
    tEl.addEventListener('input', timeChosen);
    sEl.addEventListener('input', lmOnSearchInput);
    lmEl('lm-consent-check').addEventListener('change', function (e) {
      if (!LM.d || !LM.gpsSel) return;
      LM.consent = !!e.target.checked; lmRender();
    });
    sEl.addEventListener('keydown', lmOnSearchKey);
    lmEl('lm-results').addEventListener('click', function (e) {
      const li = e.target.closest('.lm-res'); if (li) lmChoose(+li.getAttribute('data-i'));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !LM.d) return;
      const sec = lmEl('pch-location-section');
      if (!sec || !sec.classList.contains('is-popup')) return;
      if (!lmEl('lm-results').hidden) { lmHideResults(); return; }   // first Esc closes the list, second cancels
      pchCloseLocationPopup();
    });
  }

  window.lmPickToday = function () { if (!LM.d) return; LM.d.date = lmTodayS(); lmRender(); lmEnsureSunrise(); };
  window.lmPickNow = function () { if (!LM.d) return; LM.d.mode = 'now'; lmRender(); };
  window.lmPickSunrise = function () { if (!LM.d) return; LM.d.mode = 'sunrise'; lmRender(); lmEnsureSunrise(); };

  /* ── GPS: select -> consent section expands -> tick -> confirm -> only then the OS dialog ── */
  function lmSetGpsSel(on, scroll) {
    if (!LM.d || LM.gpsBusy) return;
    on = !!on;
    if (LM.gpsSel === on) return;
    LM.gpsSel = on;
    LM.consent = false;                                       // always starts (and restarts) unchecked
    const cs = lmEl('lm-consent'), ck = lmEl('lm-consent-check');
    ck.checked = false;
    cs.classList.toggle('is-open', on);
    cs.setAttribute('aria-hidden', on ? 'false' : 'true');
    if (on) cs.removeAttribute('inert'); else cs.setAttribute('inert', '');
    lmRender();
    if (on && scroll) {
      // the section grows smoothly and pushes what is below it down; once it has grown, bring the
      // checkbox and the confirm button into view if the sheet now overflows
      clearTimeout(LM.scrollTimer);
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      LM.scrollTimer = setTimeout(function () {
        const ok = lmEl('lm-ok');
        if (ok && LM.d) ok.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
      }, reduce ? 0 : 300);
    }
  }
  window.lmUseGPS = function () {
    if (!LM.d || LM.gpsBusy) return;
    pchSetStatus('');
    lmHideResults();
    lmSetGpsSel(!LM.gpsSel, true);
  };

  // Confirm in GPS mode. Success needs: consent (the ticked box) + OS permission + valid coordinates
  // + place identification + a successful Panchang calculation for those coordinates.
  async function lmConfirmGps() {
    const d = LM.d;
    if (!d || !LM.gpsSel || !LM.consent || LM.gpsBusy) return;
    pchSetStatus('');
    LM.gpsBusy = true;
    const tok = ++LM.gpsTok;
    lmRender();
    let loc;
    try {
      loc = await pchAcquireGps({ fast: true });
    } catch (e) {
      if (e && e.kind === 'position' && e.code === 1) pchLocWrite({ gps_permission_status: 'denied' });
      else if (e && e.kind === 'unavailable') pchLocWrite({ gps_permission_status: 'unavailable' });
      if (tok !== LM.gpsTok || !LM.d) return;                 // popup closed meanwhile
      LM.gpsBusy = false;
      lmRender();
      pchSetStatus(pchGpsFailMsg(e), true);
      return;
    }
    if (tok !== LM.gpsTok || !LM.d) return;
    const dtChanged = lmDTSig() !== LM.initDT;
    if (dtChanged && pchCal.open) {
      // A date / time was also picked in this card: switch to the GPS place WITHOUT calculating, then apply the picked
      // date & time, which runs the one calculation for both together (the same way a manually chosen city is applied).
      // So the Panchang never shows the GPS place with the old date / time in between.
      const draft = LM.d;
      LM.gpsBusy = false;
      PCH.lat = loc.lat; PCH.lon = loc.lon; PCH.name = LM_GPS_NAME; PCH.place = loc.place || ''; PCH.state = loc.state || '';
      PCH.iana = loc.iana === PCH_IST ? PCH_IST : '';
      PCH.tzOffsetMin = loc.tz || 330;
      pchSaveGpsFix(loc);
      pchHideLocationSection();                               // closes the card and drops the draft
      pchSetStatus('');
      lmApplyDateTime(draft);
      pchGpsRefine(loc);                                      // place name / state follow in the background
      return;
    }
    pchBusy.show('sun', 'वर्तमान GPS स्थान के लिए पंचांग तैयार हो रहा है');
    const ok = await pchApplyGpsLocation(loc);
    if (tok !== LM.gpsTok || !LM.d) return;
    LM.gpsBusy = false;
    if (!ok) {
      pchBusy.hide(true);
      lmRender();
      pchSetStatus(pchGpsFailMsg({ kind: 'calc' }), true);
      return;
    }
    pchGpsRefine(loc);                                        // place name / state follow in the background
    pchHideLocationSection();                                 // closes the card and drops the draft
    pchSetStatus('');
  }

  /* ── manual search (Open-Meteo geocoding) ── */
  function lmHideResults() {
    const ul = lmEl('lm-results'); ul.hidden = true; ul.innerHTML = ''; LM.results = []; LM.hot = -1;
    lmEl('lm-search-input').setAttribute('aria-expanded', 'false');
  }
  function lmShowNote(text) {
    const ul = lmEl('lm-results');
    ul.innerHTML = ''; const li = document.createElement('li'); li.className = 'lm-res lm-res-note'; li.textContent = text; ul.appendChild(li);
    ul.hidden = false; LM.results = []; LM.hot = -1;
  }
  function lmRenderResults() {
    const ul = lmEl('lm-results'); ul.innerHTML = '';
    LM.results.forEach(function (r, i) {
      const sub = [r.admin2, r.admin1, r.country].filter(function (v, k, a) { return v && a.indexOf(v) === k; }).join(', ');
      const li = document.createElement('li');
      li.className = 'lm-res'; li.setAttribute('role', 'option'); li.setAttribute('data-i', i);
      const n = document.createElement('div'); n.className = 'lm-res-name'; n.textContent = r.name;
      const s = document.createElement('div'); s.className = 'lm-res-sub'; s.textContent = sub;
      li.appendChild(n); if (sub) li.appendChild(s); ul.appendChild(li);
    });
    ul.hidden = false;
    lmEl('lm-search-input').setAttribute('aria-expanded', 'true');
    LM.hot = -1;
  }
  function lmOnSearchInput() {
    if (LM.gpsSel) lmSetGpsSel(false);
    const v = lmEl('lm-search-input').value.trim();
    lmEl('lm-search').classList.toggle('is-selected', !!LM.d && !!LM.d.loc && LM.d.loc.mode === 'manual' && v === LM.selLabel && !!v);
    clearTimeout(LM.searchTimer);
    pchSetStatus('');
    if (v.length < 2) { LM.searchTok++; lmHideResults(); return; }
    if (v === LM.selLabel) { LM.searchTok++; lmHideResults(); return; }
    LM.searchTimer = setTimeout(function () { lmSearch(v); }, 450);
  }
  async function lmSearch(q) {
    const tok = ++LM.searchTok;
    clearTimeout(LM.searchTimer);
    lmShowNote('खोजा जा रहा है…');
    try {
      const res = await fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=10&language=en&format=json', { cache: 'no-store' });
      const data = await res.json();
      if (tok !== LM.searchTok || !LM.d) return;              // newer query / popup closed
      const rs = data.results || [];
      if (!rs.length) { lmShowNote('“' + q + '” के लिए कोई स्थान नहीं मिला। कृपया दूसरा नाम आज़माएँ।'); return; }
      LM.results = rs; lmRenderResults();
    } catch (e) {
      if (tok === LM.searchTok && LM.d) lmShowNote('स्थान खोजने में त्रुटि हुई। कृपया इंटरनेट कनेक्शन जाँचें।');
    }
  }
  function lmOnSearchKey(e) {
    const n = LM.results.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!n) return;
      e.preventDefault();
      LM.hot = (LM.hot + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      const items = lmEl('lm-results').querySelectorAll('.lm-res');
      items.forEach(function (li, i) { li.classList.toggle('is-hot', i === LM.hot); });
      if (items[LM.hot]) items[LM.hot].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (LM.hot >= 0) lmChoose(LM.hot);
      else if (n === 1) lmChoose(0);
      else { const v = lmEl('lm-search-input').value.trim(); if (v.length >= 2) lmSearch(v); }
    }
  }
  function lmChoose(i) {
    const r = LM.results[i]; if (!r || !LM.d) return;
    if (LM.gpsSel) lmSetGpsSel(false);
    LM.d.loc = { lat: r.latitude, lon: r.longitude, name: r.name, state: r.admin1 || '', mode: 'manual', iana: (r.country_code === 'IN') ? PCH_IST : (r.timezone || '') };
    LM.selLabel = lmPlaceLabel(LM.d.loc);
    const inp = lmEl('lm-search-input'); inp.value = LM.selLabel; inp.blur();
    LM.searchTok++; clearTimeout(LM.searchTimer);
    lmHideResults(); pchSetStatus('');
    lmRender(); lmEnsureSunrise();
  }

  /* ── OK ── */
  // Day / time part of the draft, applied through the calendar (the place is already current).
  function lmApplyDateTime(d) {
    const mode = d.mode, time = d.time;
    let p = d.date.split('-').map(Number), y = p[0], m = p[1] - 1, day = p[2];
    pchBusy.show('calc');
    const u = Date.UTC(y, m, day), lo = pchCalMinUTC(), hi = pchCalMaxUTC();
    if (u < lo || u > hi) { const c = new Date(Math.min(Math.max(u, lo), hi)); y = c.getUTCFullYear(); m = c.getUTCMonth(); day = c.getUTCDate(); }
    const isToday = pchCalIsToday({ y: y, m: m, d: day });
    if (mode === 'sunrise') {
      window.pchCalSelect(y, m, day, true);
    } else if (mode === 'now' && isToday) {
      window.pchCalSelect(y, m, day);
    } else {
      pchCal.sel = { y: y, m: m, d: day }; pchCal.y = y; pchCal.m = m; pchCal.sunInfo = null; pchCalRender();
      if (mode === 'custom') window.pchCalTimeChanged(time);
      else window.pchCalLive();
    }
  }
  // Remember a manually chosen place. (The GPS reminder counter keeps running: default and manual places count alike.)
  function pchPersistManual(loc) {
    const s = pchLocRead();
    pchGpsRetryStop();                                        // a deliberate manual place beats background GPS retries
    const patch = { current_location_source: 'manual', last_manual_location: { lat: loc.lat, lon: loc.lon, name: loc.name, state: loc.state || '', iana: loc.iana || '' } };
    pchLocWrite(patch);
  }

  window.lmConfirm = function () {
    const d = LM.d;
    if (d && LM.gpsSel) { lmConfirmGps(); return; }
    if (!d || !d.loc || LM.gpsBusy) return;
    // text typed in the search box but no place picked from the list yet
    const typed = lmEl('lm-search-input').value.trim();
    if (typed && (d.loc.mode === 'gps' || typed !== LM.selLabel)) {
      pchSetStatus('कृपया सूची में से अपना स्थान चुनें।', true);
      if (lmEl('lm-results').hidden && typed.length >= 2) lmSearch(typed);
      return;
    }
    const first = PCH.lat === null;
    if (!first && lmSig() === LM.initSig) { pchCloseLocationPopup(); return; }   // nothing changed
    const loc = d.loc, mode = d.mode, time = d.time, tz = lmTzFor(d.date);
    const locChanged = first || loc.lat !== PCH.lat || loc.lon !== PCH.lon || (loc.mode === 'gps') !== (PCH.name === LM_GPS_NAME);
    let p = d.date.split('-').map(Number), y = p[0], m = p[1] - 1, day = p[2];
    pchHideLocationSection();                                // closes the popup and drops the draft
    pchSetStatus('');
    if (locChanged) {
      PCH.lat = loc.lat; PCH.lon = loc.lon; PCH.name = loc.name; PCH.place = loc.name === LM_GPS_NAME ? (loc.place || '') : loc.name; PCH.state = loc.state || '';
      PCH.iana = loc.iana === PCH_IST ? PCH_IST : '';
      PCH.tzOffsetMin = PCH.iana ? 330 : tz;                 // refined by the sun-times fetch that follows
      if (loc.mode === 'manual') pchPersistManual(loc);
    }
    if (first || !pchCal.open) {                             // nothing to anchor a date to yet: plain calculation
      PCH.customDateTime = null;
      pchBusy.show('sun', loc.name + ' के लिए पंचांग तैयार हो रहा है');
      pchRunCalculation();
      return;
    }
    pchBusy.show('calc');
    // keep the day inside the calendar window
    const u = Date.UTC(y, m, day), lo = pchCalMinUTC(), hi = pchCalMaxUTC();
    if (u < lo || u > hi) { const c = new Date(Math.min(Math.max(u, lo), hi)); y = c.getUTCFullYear(); m = c.getUTCMonth(); day = c.getUTCDate(); }
    const isToday = pchCalIsToday({ y: y, m: m, d: day });
    if (mode === 'sunrise') {
      window.pchCalSelect(y, m, day, true);                  // sunrise of that day (Open-Meteo, offline fallback)
    } else if (mode === 'now' && isToday) {
      window.pchCalSelect(y, m, day);                        // today + now = back to live
    } else {
      pchCal.sel = { y: y, m: m, d: day }; pchCal.y = y; pchCal.m = m; pchCal.sunInfo = null; pchCalRender();
      if (mode === 'custom') window.pchCalTimeChanged(time);
      else window.pchCalLive();                              // another day, running at the current time of day
    }
  };

  // Sunrise/sunset for a given location+date never changes, but
  // pchRunCalculation() re-runs every minute the page is open (to keep
  // Tithi/Nakshatra/Yoga/Karana live) and, until this cache existed, that
  // meant re-fetching both today's and tomorrow's sun times from the
  // Open-Meteo API over the network every 60 seconds indefinitely — pure
  // waste of battery/data, and needless load on the API. Caching by
  // "lat,lon,date" makes every call after the first same-day one instant
  // and offline-safe, with zero risk of staleness (the underlying value is
  // fixed once the day/location are fixed).
  const _sunTimesCache = new Map();
  async function pchFetchSunTimes(dateStr) {
    const cacheKey = PCH.lat + ',' + PCH.lon + ',' + dateStr;
    if (_sunTimesCache.has(cacheKey)) return _sunTimesCache.get(cacheKey);
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + PCH.lat + '&longitude=' + PCH.lon
      + '&daily=sunrise,sunset&timezone=' + (PCH.iana ? encodeURIComponent(PCH.iana) : 'auto') + '&start_date=' + dateStr + '&end_date=' + dateStr;
    const res = await fetch(url, { cache: 'no-store' });
    const data = await res.json();
    // Out-of-range dates / API errors come back without `daily` — throw so the
    // failure is NOT cached as an empty result (callers may fall back).
    if (!data || !data.daily || !data.daily.sunrise) throw new Error('sun data unavailable');
    // Open-Meteo returns utc_offset_seconds for the queried location, and
    // sunrise/sunset as timezone-less local ISO strings (e.g. "2026-07-11T06:10").
    // We must resolve the offset FIRST, then convert those local strings into
    // true UTC instants ourselves — letting `new Date(...)` parse a
    // timezone-less string directly would use the *browser's* local time
    // zone instead of the location's, corrupting every downstream time.
    const tzOffsetMin = (typeof data.utc_offset_seconds === 'number') ? data.utc_offset_seconds / 60 : (PCH.tzOffsetMin || 330);
    PCH.tzOffsetMin = tzOffsetMin;
    const result = {
      sunrise: data.daily && data.daily.sunrise ? parseLocalISOToUTCDate(data.daily.sunrise[0], tzOffsetMin) : null,
      sunset: data.daily && data.daily.sunset ? parseLocalISOToUTCDate(data.daily.sunset[0], tzOffsetMin) : null
    };
    _sunTimesCache.set(cacheKey, result);
    return result;
  }

  // Offline sunrise/sunset for a "YYYY-MM-DD" date at the current location.
  function pchApproxSunTimes(dateStr) {
    const p = dateStr.split('-').map(Number), tz = PCH.tzOffsetMin || 330;
    const r = pchApproxSunriseSetMin(p[0], p[1] - 1, p[2], tz);
    const base = Date.UTC(p[0], p[1] - 1, p[2]);
    return { sunrise: new Date(base + (r.rise - tz) * 60000), sunset: new Date(base + (r.set - tz) * 60000), approx: true };
  }
  // Open-Meteo first; if it can't answer (offline, or a date beyond its
  // forecast window) use the offline approximation, flagged `approx: true`.
  // A failed date is not re-requested for 10 minutes so the per-minute
  // refresh doesn't hammer the API.
  const _sunFailAt = new Map();
  async function pchSunTimesWithFallback(dateStr) {
    const key = PCH.lat + ',' + PCH.lon + ',' + dateStr;
    if (!_sunTimesCache.has(key)) {
      const f = _sunFailAt.get(key);
      if (f && Date.now() - f < 600000) return pchApproxSunTimes(dateStr);
    }
    try {
      const r = await pchFetchSunTimes(dateStr);
      if (r && r.sunrise && r.sunset) return r;
      throw new Error('empty');
    } catch (e) {
      _sunFailAt.set(key, Date.now());
      return pchApproxSunTimes(dateStr);
    }
  }

  function pad2(n){ return String(n).padStart(2,'0'); }
  // Calendar date at a given UTC offset (minutes east of UTC), read via the
  // same "shift the instant, then read UTC getters" trick used everywhere
  // else in this module. ymd() above reads the *browser's* local date,
  // which is only correct when the browser happens to be in the same time
  // zone as the Panchang location being viewed — for a location in a
  // different zone (e.g. checking Panchang for a city back home while
  // travelling abroad), ymd() can name the wrong calendar day for a few
  // hours around either midnight, fetching sunrise/sunset for the wrong
  // date. ymdAtOffset fixes that by deriving the date at the *location's*
  // own offset instead of the browser's.
  function ymdAtOffset(date, tzOffsetMin) {
    const local = new Date(date.getTime() + tzOffsetMin * 60000);
    return local.getUTCFullYear() + '-' + pad2(local.getUTCMonth() + 1) + '-' + pad2(local.getUTCDate());
  }

  /* ══════════════════════════════════════════════════════════════════
     VRAT / TYOHAR MODULE — Hindu fasts (Ekadashi/Gyaras, Purnima,
     Amavasya, Pradosh, Sankashti/Vinayaka Chaturthi) & major festivals.
     Computed by scanning Purnimant masa + paksha + tithi day-by-day
     using the same Sun/Moon longitude engine as the rest of Panchang,
     then matched against a curated festival table (North-Indian /
     Purnimant convention). Solar (Sankranti) festivals are detected
     separately via the Sun's sidereal Rashi. ── */
  const MONTH_NAMES_HI = ['जनवरी','फ़रवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'];

  const VRAT_TYOHAR_MAP = {
    'चैत्र|शुक्ल|1': 'चैत्र नवरात्रि प्रारंभ / गुड़ी पड़वा (नव संवत्सर)',
    'चैत्र|शुक्ल|2': 'चेटीचंड (सिंधी नववर्ष)',
    'चैत्र|शुक्ल|9': 'राम नवमी',
    'चैत्र|शुक्ल|11': 'कामदा एकादशी',
    'चैत्र|शुक्ल|13': 'महावीर जयंती',
    'चैत्र|शुक्ल|15': 'हनुमान जयंती (चैत्र पूर्णिमा)',
    'चैत्र|कृष्ण|1': 'होली (धुलंडी / रंगों वाली होली)',
    'चैत्र|कृष्ण|5': 'रंग पंचमी',
    'चैत्र|कृष्ण|11': 'पापमोचिनी एकादशी',
    'पौष|कृष्ण|11': 'सफला एकादशी',
    'पौष|शुक्ल|11': 'पौष पुत्रदा एकादशी',
    'वैशाख|शुक्ल|3': 'अक्षय तृतीया',
    'वैशाख|शुक्ल|11': 'मोहिनी एकादशी',
    'वैशाख|कृष्ण|11': 'वरुथिनी एकादशी',
    'ज्येष्ठ|शुक्ल|10': 'गंगा दशहरा',
    'ज्येष्ठ|शुक्ल|11': 'निर्जला एकादशी',
    'ज्येष्ठ|शुक्ल|15': 'ज्येष्ठ पूर्णिमा (वट सावित्री)',
    'ज्येष्ठ|कृष्ण|11': 'अपरा एकादशी',
    'आषाढ़|शुक्ल|2': 'जगन्नाथ रथ यात्रा',
    'आषाढ़|शुक्ल|11': 'देवशयनी एकादशी',
    'आषाढ़|शुक्ल|15': 'गुरु पूर्णिमा',
    'आषाढ़|कृष्ण|11': 'योगिनी एकादशी',
    'श्रावण|शुक्ल|3': 'हरियाली तीज',
    'श्रावण|शुक्ल|5': 'नाग पंचमी',
    'श्रावण|शुक्ल|11': 'श्रावण पुत्रदा एकादशी',
    'श्रावण|शुक्ल|15': 'रक्षाबंधन (श्रावणी पूर्णिमा)',
    'श्रावण|कृष्ण|11': 'कामिका एकादशी',
    'भाद्रपद|कृष्ण|3': 'कजरी तीज',
    'भाद्रपद|कृष्ण|8': 'श्री कृष्ण जन्माष्टमी',
    'भाद्रपद|कृष्ण|11': 'अजा एकादशी',
    'भाद्रपद|शुक्ल|3': 'हरतालिका तीज',
    'भाद्रपद|शुक्ल|4': 'गणेश चतुर्थी',
    'भाद्रपद|शुक्ल|11': 'परिवर्तिनी एकादशी',
    'भाद्रपद|शुक्ल|15': 'भाद्रपद पूर्णिमा / श्राद्ध पक्ष प्रारंभ (पितृ पक्ष)',
    'आश्विन|शुक्ल|1': 'शारदीय नवरात्रि प्रारंभ',
    'आश्विन|शुक्ल|6': 'कल्पारंभ (दुर्गा पूजा)',
    'आश्विन|शुक्ल|7': 'नवपत्रिका पूजा (दुर्गा पूजा)',
    'आश्विन|शुक्ल|8': 'महाअष्टमी (दुर्गाष्टमी)',
    'आश्विन|शुक्ल|9': 'महानवमी',
    'आश्विन|शुक्ल|10': 'विजयादशमी (दशहरा)',
    'आश्विन|शुक्ल|11': 'पापांकुशा एकादशी',
    'आश्विन|कृष्ण|11': 'इंदिरा एकादशी',
    'कार्तिक|कृष्ण|4': 'करवा चौथ',
    'कार्तिक|कृष्ण|11': 'रमा एकादशी',
    'कार्तिक|कृष्ण|13': 'धनतेरस',
    'कार्तिक|कृष्ण|14': 'नरक चतुर्दशी (छोटी दीपावली)',
    'कार्तिक|कृष्ण|15': 'दीपावली (अमावस्या)',
    'कार्तिक|शुक्ल|1': 'गोवर्धन पूजा',
    'कार्तिक|शुक्ल|2': 'भाई दूज',
    'कार्तिक|शुक्ल|6': 'छठ पूजा',
    'कार्तिक|शुक्ल|11': 'देवउठनी एकादशी',
    'कार्तिक|शुक्ल|15': 'कार्तिक पूर्णिमा / देव दीपावली',
    'मार्गशीर्ष|शुक्ल|11': 'मोक्षदा एकादशी',
    'मार्गशीर्ष|कृष्ण|11': 'उत्पन्ना एकादशी',
    'माघ|शुक्ल|5': 'वसंत पंचमी (सरस्वती पूजा)',
    'माघ|शुक्ल|11': 'जया एकादशी',
    'माघ|शुक्ल|15': 'माघी पूर्णिमा',
    'माघ|कृष्ण|11': 'षटतिला एकादशी',
    'फाल्गुन|शुक्ल|11': 'आमलकी एकादशी',
    'फाल्गुन|शुक्ल|15': 'होलिका दहन (फाल्गुन पूर्णिमा)',
    'फाल्गुन|कृष्ण|11': 'विजया एकादशी',
    'फाल्गुन|कृष्ण|14': 'महाशिवरात्रि'
  };

  // ── Extra observances (from the Vrat/Tyohar master list Nov 2026 – Dec 2027) ──
  // Names that ride along on a masa|paksha|tithi key (same day-picking rule as that key).
  const PCH_VRAT_EXTRA = {
    'कार्तिक|कृष्ण|13': ['धन्वंतरि जयंती', 'यम दीपम'],
    'कार्तिक|कृष्ण|15': ['लक्ष्मी पूजा', 'काली पूजा (पश्चिम बंगाल)'],
    'कार्तिक|शुक्ल|1': ['अन्नकूट', 'बलि प्रतिपदा', 'गुजराती नववर्ष', 'जैन नववर्ष (वीर निर्वाण संवत {VNS})'],
    'कार्तिक|शुक्ल|2': ['यम द्वितीया', 'चित्रगुप्त पूजा'],
    'कार्तिक|शुक्ल|5': ['लाभ पंचमी'],
    'कार्तिक|शुक्ल|6': ['स्कंद षष्ठी'],
    'कार्तिक|शुक्ल|8': ['गोपाष्टमी'],
    'कार्तिक|शुक्ल|9': ['अक्षय नवमी', 'जगद्धात्री पूजा'],
    'कार्तिक|शुक्ल|11': ['भीष्म पंचक प्रारंभ'],
    'कार्तिक|शुक्ल|12': ['तुलसी विवाह'],
    'कार्तिक|शुक्ल|14': ['वैकुंठ चतुर्दशी'],
    'कार्तिक|शुक्ल|15': ['गुरु नानक जयंती', 'पुष्कर मेला (मुख्य स्नान)', 'सोनपुर मेला प्रारंभ (बिहार)', 'गढ़मुक्तेश्वर गंगा मेला (उत्तर प्रदेश)'],
    'मार्गशीर्ष|शुक्ल|5': ['विवाह पंचमी'],
    'मार्गशीर्ष|शुक्ल|6': ['चंपा षष्ठी', 'स्कंद षष्ठी'],
    'मार्गशीर्ष|शुक्ल|11': ['गीता जयंती'],
    'मार्गशीर्ष|शुक्ल|12': ['मत्स्य द्वादशी'],
    'मार्गशीर्ष|शुक्ल|15': ['दत्तात्रेय जयंती', 'अन्नपूर्णा जयंती'],
    'पौष|शुक्ल|7': ['गुरु गोबिंद सिंह जयंती'],
    'पौष|शुक्ल|15': ['शाकंभरी पूर्णिमा', 'माघ मेला प्रारंभ (प्रयागराज)'],
    'माघ|कृष्ण|4': ['सकट चौथ'],
    'माघ|कृष्ण|15': ['मौनी अमावस्या'],
    'माघ|शुक्ल|1': ['माघ गुप्त नवरात्रि प्रारंभ'],
    'माघ|शुक्ल|4': ['माघी गणेश जयंती'],
    'माघ|शुक्ल|7': ['रथ सप्तमी', 'नर्मदा जयंती', 'माँ दधिमती प्राकट्य दिवस'],
    'माघ|शुक्ल|8': ['भीष्म अष्टमी'],
    'माघ|शुक्ल|15': ['गुरु रविदास जयंती', 'बाणेश्वर मेला (डूँगरपुर, राजस्थान)'],
    'फाल्गुन|कृष्ण|8': ['जानकी जयंती'],
    'फाल्गुन|शुक्ल|2': ['फुलेरा दूज'],
    'फाल्गुन|शुक्ल|8': ['अन्नपूर्णा अष्टमी', 'होलाष्टक प्रारंभ'],
    'फाल्गुन|शुक्ल|12': ['नृसिंह द्वादशी'],
    'फाल्गुन|शुक्ल|11': ['रंगभरी एकादशी', 'खाटू श्याम लक्खी मेला (मुख्य दिन)'],
    'फाल्गुन|शुक्ल|9': ['लठमार होली (बरसाना, मथुरा)'],
    'फाल्गुन|शुक्ल|15': ['लक्ष्मी जयंती'],
    'चैत्र|शुक्ल|1': ['उगादी', 'हिंदू नववर्ष (विक्रम संवत {SAMVAT})'],
    'चैत्र|शुक्ल|3': ['गौरी पूजा', 'गणगौर', 'मत्स्य जयंती'],
    'चैत्र|शुक्ल|8': ['महाअष्टमी (दुर्गा अष्टमी)', 'कैला देवी लक्खी मेला (करौली, राजस्थान)'],
    'चैत्र|शुक्ल|9': ['स्वामीनारायण जयंती'],
    'चैत्र|कृष्ण|7': ['शीतला सप्तमी'],
    'चैत्र|कृष्ण|8': ['शीतला अष्टमी', 'बसोड़ा'],
    'वैशाख|शुक्ल|3': ['मातंगी जयंती'],
    'वैशाख|शुक्ल|5': ['शंकराचार्य जयंती', 'सूरदास जयंती'],
    'वैशाख|शुक्ल|7': ['गंगा सप्तमी'],
    'वैशाख|शुक्ल|8': ['बगलामुखी जयंती'],
    'वैशाख|शुक्ल|9': ['सीता नवमी'],
    'वैशाख|शुक्ल|15': ['बुद्ध पूर्णिमा', 'कूर्म जयंती'],
    'ज्येष्ठ|कृष्ण|1': ['नारद जयंती'],
    'ज्येष्ठ|कृष्ण|15': ['वट सावित्री व्रत', 'शनि जयंती'],
    'ज्येष्ठ|शुक्ल|15': ['कबीरदास जयंती', 'देव स्नान पूर्णिमा (पुरी, ओडिशा)'],
    'आषाढ़|शुक्ल|1': ['आषाढ़ गुप्त नवरात्रि प्रारंभ'],
    'आषाढ़|शुक्ल|11': ['चातुर्मास प्रारंभ'],
    'आषाढ़|शुक्ल|15': ['व्यास पूजा'],
    'श्रावण|कृष्ण|15': ['हरियाली अमावस्या'],
    'श्रावण|शुक्ल|7': ['तुलसीदास जयंती'],
    'श्रावण|शुक्ल|15': ['गायत्री जयंती'],
    'भाद्रपद|कृष्ण|4': ['बहुला चौथ'],
    'भाद्रपद|कृष्ण|15': ['पोला', 'पिठोरी अमावस्या'],
    'भाद्रपद|शुक्ल|3': ['वराह जयंती'],
    'भाद्रपद|शुक्ल|2': ['बाबा रामदेव जयंती', 'रामदेवरा मेला प्रारंभ'],
    'भाद्रपद|शुक्ल|5': ['ऋषि पंचमी'],
    'भाद्रपद|शुक्ल|10': ['तेजा दशमी (राजस्थान)'],
    'भाद्रपद|शुक्ल|8': ['राधा अष्टमी', 'महालक्ष्मी व्रत प्रारंभ', 'महर्षि दधीचि जयंती'],
    'भाद्रपद|शुक्ल|12': ['वामन जयंती'],
    'भाद्रपद|शुक्ल|14': ['अनंत चतुर्दशी', 'गणेश विसर्जन'],
    'आश्विन|कृष्ण|1': ['प्रतिपदा श्राद्ध'],
    'आश्विन|कृष्ण|8': ['जीवित्पुत्रिका व्रत (जितिया)'],
    'आश्विन|शुक्ल|1': ['घटस्थापना'],
    'आश्विन|शुक्ल|5': ['उपांग ललिता व्रत'],
    'आश्विन|शुक्ल|10': ['शारदीय नवरात्रि पारण'],
    'आश्विन|शुक्ल|8': ['सद्दुला बतुकम्मा (तेलंगाना)'],
    'आश्विन|शुक्ल|15': ['वाल्मीकि जयंती'],
    'चैत्र|शुक्ल|6': ['यमुना छठ'],
    'ज्येष्ठ|शुक्ल|9': ['महेश नवमी'],
    'कार्तिक|शुक्ल|10': ['कंस वध']
  };
  // Sankashti Chaturthi has a different name in each (purnimanta) month.
  const PCH_SANKASHTI = {
    'कार्तिक': 'वक्रतुंड', 'मार्गशीर्ष': 'गणाधिप', 'पौष': 'अखुरथ', 'माघ': 'लंबोदर', 'फाल्गुन': 'द्विजप्रिय', 'चैत्र': 'भालचंद्र',
    'वैशाख': 'विकट', 'ज्येष्ठ': 'एकदंत', 'आषाढ़': 'कृष्णपिंगल', 'श्रावण': 'गजानन', 'भाद्रपद': 'हेरंब', 'आश्विन': 'विघ्नराज'
  };
  // Observances that are judged by a DIFFERENT part of the day than the tithi's own key rule, or that
  // recur every month: each gets its own day-pick (rule) and merges onto the same date as the others.
  //   pri: 0 = festival, 1 = named vrat, 2 = monthly minor vrat (decides which name leads a day's list)
  // Festival IDs kept separate: Masik Shivratri (every Krishna Chaturdashi, adhik months included — each lunar
  // month is its own cluster) and Maha Shivratri (the Phalguna one, key 'फाल्गुन|कृष्ण|14' in VRAT_TYOHAR_MAP).
  const PCH_ID_MASIK_SHIVRATRI = 'MASIK_SHIVRATRI', PCH_ID_MAHA_SHIVRATRI = 'MAHA_SHIVRATRI';
  const PCH_SHIVRATRI_NAME = { MAHA_SHIVRATRI: 'महाशिवरात्रि', MASIK_SHIVRATRI: 'मासिक शिवरात्रि' };
  /* ══════════════════════════════════════════════════════════════════════════
     PCH_FESTIVAL_RULES — festival-wise calculation rules (single source of truth)
     Every festival whose date is NOT simply "tithi at sunrise" is declared here once; the day-picking
     tables below (PCH_VRAT_SEP, PCH_VRAT_RULE_BY_KEY, PCH_VRAT_LATE_TIE) are DERIVED from it, so a rule
     changes in one place and applies to every year and every location (no dates are stored anywhere).
     Fields
       name      – festival name (shown)              masa / paksha / tithi – required lunar month ('*' = every month), paksha, tithi 1–15
       basis     – which part of the day decides the date:
                   udaya (tithi at sunrise; kshaya/vriddhi → the day that holds it, tie → earlier day)
                   purvahna (first 2/5 of daylight) · madhyahna (40–60 %) · aparahna (60–80 %)
                   pradosh (sunset + 2h24m) · nishita (midnight ±24 min) · moonrise (tithi at moonrise)
                   arunodaya (96 min before sunrise)
       kaal      – the same kaal in words              vyapti – tithi-vyapti condition used          nakshatra / yogaKarana – required nakshatra / yoga / karana (null = none)
       dosha     – restriction that only moves the PUJA TIME (never the base date): Bhadra, Dashami-vedha …
       special   – festival-specific rule            select – how the day is chosen when the tithi touches two days
       puja      – puja-muhurat logic                parana – parana logic (Ekadashi)
       lateTie   – on an exact tie take the LATER day (Diwali family)   pri – list ordering (0 festival … 2 monthly minor vrat)
     Unknown / disputed rule → leave the festival on 'udaya' and mention it in the audit report
     ("Manual Verification Required"); never guess a rule.
     ══════════════════════════════════════════════════════════════════════════ */
  const PCH_R = function (o) { return Object.assign({ nakshatra: null, yogaKarana: null, dosha: null, special: null, parana: null, lateTie: false, firstTouch: false, sep: false, generic: false, pri: 1 }, o); };
  const PCH_FESTIVAL_RULES = [
    // ── key-based: the festival owns its masa|paksha|tithi ──────────────────────────────────────────
    PCH_R({ id: 'DHANTERAS', name: 'धनतेरस', masa: 'कार्तिक', paksha: 'कृष्ण', tithi: 13, basis: 'pradosh', kaal: 'प्रदोष काल', vyapti: 'त्रयोदशी प्रदोष में', select: 'अधिक प्रदोष-व्याप्ति; बराबरी पर बाद का दिन', puja: 'प्रदोष ∩ तिथि', lateTie: true }),
    PCH_R({ id: 'NARAK_CHATURDASHI', name: 'नरक चतुर्दशी (छोटी दीपावली)', masa: 'कार्तिक', paksha: 'कृष्ण', tithi: 14, basis: 'arunodaya', kaal: 'अरुणोदय (सूर्योदय से 96 मिनट पहले)', vyapti: 'चतुर्दशी अरुणोदय पर (अभ्यंग स्नान)', special: 'चतुर्दशी अरुणोदय पर और अमावस्या सायं हो तो नरक चतुर्दशी व लक्ष्मी पूजा एक ही दिन', select: 'अरुणोदय-व्याप्ति; बराबरी पर बाद का दिन', puja: 'अरुणोदय → सूर्योदय ∩ तिथि', lateTie: true }),
    PCH_R({ id: 'DIWALI', name: 'दीपावली (अमावस्या)', masa: 'कार्तिक', paksha: 'कृष्ण', tithi: 15, basis: 'pradosh', kaal: 'प्रदोष काल', vyapti: 'अमावस्या प्रदोष में', select: 'अधिक प्रदोष-व्याप्ति; बराबरी पर बाद का दिन', puja: 'प्रदोष ∩ तिथि', lateTie: true }),
    PCH_R({ id: 'HOLIKA', name: 'होलिका दहन', masa: 'फाल्गुन', paksha: 'शुक्ल', tithi: 15, basis: 'pradosh', kaal: 'प्रदोष काल', vyapti: 'पूर्णिमा प्रदोष में', dosha: 'भद्रा — दहन भद्रा-मुख में नहीं', special: 'भद्रा पुच्छ / भद्रा समाप्ति के बाद दहन; आधार तिथि भद्रा से नहीं बदलती', select: 'अधिक प्रदोष-व्याप्ति', puja: 'pchHolikaBhadraShift' }),
    PCH_R({ id: 'JANMASHTAMI', name: 'श्री कृष्ण जन्माष्टमी', masa: 'भाद्रपद', paksha: 'कृष्ण', tithi: 8, basis: 'nishita', kaal: 'निशीथ काल', vyapti: 'अष्टमी मध्यरात्रि में', special: 'वैष्णव जन्माष्टमी: जिस दिन सूर्योदय पर अष्टमी हो', select: 'अधिक निशीथ-व्याप्ति', puja: 'निशीथ ±24 मिनट' }),
    PCH_R({ id: 'MAHASHIVRATRI', name: 'महाशिवरात्रि', masa: 'फाल्गुन', paksha: 'कृष्ण', tithi: 14, basis: 'nishita', kaal: 'निशीथ काल', vyapti: 'चतुर्दशी मध्यरात्रि में', select: 'अधिक निशीथ-व्याप्ति', puja: 'निशीथ ±24 मिनट' }),
    PCH_R({ id: 'KARVA_CHAUTH', name: 'करवा चौथ', masa: 'कार्तिक', paksha: 'कृष्ण', tithi: 4, basis: 'moonrise', kaal: 'चंद्रोदय', vyapti: 'चतुर्थी चंद्रोदय पर', select: 'चंद्रोदय पर तिथि वाला दिन', puja: 'चंद्रोदय क्षण' }),
    PCH_R({ id: 'RAM_NAVAMI', name: 'राम नवमी', masa: 'चैत्र', paksha: 'शुक्ल', tithi: 9, basis: 'madhyahna', kaal: 'मध्याह्न काल', vyapti: 'नवमी मध्याह्न में', select: 'अधिक मध्याह्न-व्याप्ति', puja: 'मध्याह्न ∩ तिथि' }),
    PCH_R({ id: 'RANG_PANCHAMI', name: 'रंग पंचमी', masa: 'चैत्र', paksha: 'कृष्ण', tithi: 5, basis: 'madhyahna', kaal: 'मध्याह्न काल', vyapti: 'पंचमी मध्याह्न में', select: 'अधिक मध्याह्न-व्याप्ति', puja: 'मध्याह्न ∩ तिथि' }),
    PCH_R({ id: 'AKSHAYA_TRITIYA', name: 'अक्षय तृतीया', masa: 'वैशाख', paksha: 'शुक्ल', tithi: 3, basis: 'purvahna', kaal: 'पूर्वाह्न काल (सूर्योदय → दोपहर)', vyapti: 'तृतीया पूर्वाह्न (दिन के पहले 2/5) में', special: 'तृतीया पहले दिन के पूर्वाह्न में हो तो पहला दिन, अन्यथा जिस दिन पूर्वाह्न में मिले', select: 'पूर्वाह्न में तिथि वाला पहला दिन', puja: 'सूर्योदय → मध्याह्न ∩ तिथि', firstTouch: true }),
    PCH_R({ id: 'GANESH_CHATURTHI', name: 'गणेश चतुर्थी', masa: 'भाद्रपद', paksha: 'शुक्ल', tithi: 4, basis: 'madhyahna', kaal: 'मध्याह्न काल', vyapti: 'चतुर्थी मध्याह्न में', special: 'मध्याह्न गणेश पूजा; चंद्र-दर्शन निषेध', select: 'अधिक मध्याह्न-व्याप्ति', puja: 'मध्याह्न ∩ तिथि' }),
    PCH_R({ id: 'VIJAYADASHAMI', name: 'विजयादशमी (दशहरा)', masa: 'आश्विन', paksha: 'शुक्ल', tithi: 10, basis: 'aparahna', kaal: 'अपराह्न काल', vyapti: 'दशमी अपराह्न में', select: 'अधिक अपराह्न-व्याप्ति', puja: 'अपराह्न ∩ तिथि' }),
    PCH_R({ id: 'RAKSHA_BANDHAN', name: 'रक्षाबंधन', masa: 'श्रावण', paksha: 'शुक्ल', tithi: 15, basis: 'udaya', kaal: 'अपराह्न (भद्रा रहित)', vyapti: 'पूर्णिमा सूर्योदय/अपराह्न पर', dosha: 'भद्रा (विष्टि करण) — राखी भद्रा में नहीं बाँधी जाती', special: 'भद्रा केवल राखी का समय बदलती है; आधार तिथि नहीं', select: 'सूर्योदय पर पूर्णिमा', puja: 'पूर्णिमा ∩ दिन − भद्रा; भद्रा पूरे दिन हो तो भद्रा के बाद प्रदोष' }),
    // ── separate entries: observances judged by a different kaal than the tithi's own day-pick, or monthly ──
    PCH_R({ id: 'अहोई', sep: true, name: 'अहोई अष्टमी', masa: 'कार्तिक', paksha: 'कृष्ण', tithi: 8, basis: 'pradosh', kaal: 'प्रदोष काल', vyapti: 'अष्टमी प्रदोष में', pri: 0, puja: 'प्रदोष ∩ तिथि' }),
    PCH_R({ id: 'गोवत्स', sep: true, name: 'गोवत्स द्वादशी', masa: 'कार्तिक', paksha: 'कृष्ण', tithi: 12, basis: 'pradosh', kaal: 'प्रदोष काल', vyapti: 'द्वादशी प्रदोष में', pri: 1, puja: 'प्रदोष ∩ तिथि' }),
    PCH_R({ id: 'परशुराम', sep: true, name: 'परशुराम जयंती', masa: 'वैशाख', paksha: 'शुक्ल', tithi: 3, basis: 'pradosh', kaal: 'प्रदोष काल', vyapti: 'तृतीया प्रदोष में', pri: 0, puja: 'प्रदोष ∩ तिथि' }),
    PCH_R({ id: 'नृसिंह', sep: true, name: 'नृसिंह जयंती', masa: 'वैशाख', paksha: 'शुक्ल', tithi: 14, basis: 'pradosh', kaal: 'प्रदोष काल (सायंकाल)', vyapti: 'चतुर्दशी प्रदोष/सायं में', pri: 0, puja: 'प्रदोष ∩ तिथि' }),
    PCH_R({ id: 'कालाष्टमी', sep: true, name: 'कालाष्टमी', masa: '*', paksha: 'कृष्ण', tithi: 8, basis: 'nishita', kaal: 'निशीथ काल', vyapti: 'अष्टमी मध्यरात्रि में', pri: 2, puja: 'निशीथ ±24 मिनट' }),
    PCH_R({ id: PCH_ID_MASIK_SHIVRATRI, sep: true, name: 'मासिक शिवरात्रि', masa: '*', paksha: 'कृष्ण', tithi: 14, basis: 'nishita', kaal: 'निशीथ काल', vyapti: 'चतुर्दशी मध्यरात्रि में', pri: 2, puja: 'निशीथ ±24 मिनट' }),
    PCH_R({ id: 'मासिक-दुर्गाष्टमी', sep: true, name: 'मासिक दुर्गाष्टमी', masa: '*', paksha: 'शुक्ल', tithi: 8, basis: 'udaya', kaal: 'सूर्योदय', vyapti: 'अष्टमी सूर्योदय पर', pri: 2 }),
    PCH_R({ id: 'काली-चौदस', sep: true, name: 'काली चौदस', masa: 'कार्तिक', paksha: 'कृष्ण', tithi: 14, basis: 'nishita', kaal: 'महानिशीथ काल', vyapti: 'चतुर्दशी मध्यरात्रि में', special: 'नरक चतुर्दशी / रूप चौदस से अलग; हनुमान पूजा इसी रात', select: 'अधिक निशीथ-व्याप्ति', pri: 1, puja: 'निशीथ ±24 मिनट' }),
    PCH_R({ id: 'कालभैरव', sep: true, name: 'कालभैरव जयंती', masa: 'मार्गशीर्ष', paksha: 'कृष्ण', tithi: 8, basis: 'pradosh', kaal: 'प्रदोष काल', vyapti: 'अष्टमी प्रदोष में', select: 'दोनों दिन प्रदोष में अष्टमी हो तो पहला दिन', pri: 0, puja: 'प्रदोष ∩ तिथि', firstTouch: true }),
    PCH_R({ id: 'शरद-कोजागरी', sep: true, name: 'शरद पूर्णिमा, कोजागरी पूजा', masa: 'आश्विन', paksha: 'शुक्ल', tithi: 15, basis: 'nishita', kaal: 'निशीथ काल (रात्रि)', vyapti: 'पूर्णिमा मध्यरात्रि में (कोजागर व्रत / खीर चाँदनी में)', special: 'वाल्मीकि जयंती / आश्विन पूर्णिमा (स्नान-दान) अलग — सूर्योदय आधारित, इसलिए अगले दिन भी हो सकती है', select: 'अधिक निशीथ-व्याप्ति', pri: 0, puja: 'निशीथ ±24 मिनट' }),
    PCH_R({ id: 'सर्वपितृ', sep: true, name: 'सर्वपितृ अमावस्या, महालया अमावस्या, बतुकम्मा प्रारंभ (तेलंगाना)', masa: 'आश्विन', paksha: 'कृष्ण', tithi: 15, basis: 'aparahna', kaal: 'अपराह्न काल (श्राद्ध)', vyapti: 'अमावस्या अपराह्न में', special: 'श्राद्ध: कुतुप / रौहिण मुहूर्त → अपराह्न', select: 'अधिक अपराह्न-व्याप्ति', pri: 0, puja: 'अपराह्न ∩ तिथि' }),
    PCH_R({ id: 'दर्श', sep: true, name: 'दर्श अमावस्या', masa: '*', paksha: 'कृष्ण', tithi: 15, basis: 'aparahna', kaal: 'अपराह्न काल (पितृ तर्पण)', vyapti: 'अमावस्या अपराह्न में', special: 'सूर्योदय-अमावस्या (स्नान/दान) से अलग दिन हो सकता है; दीपावली-अमावस्या अलग नियम से', select: 'अधिक अपराह्न-व्याप्ति', pri: 2, puja: 'अपराह्न ∩ तिथि', exclude: function (st) { return !!VRAT_TYOHAR_MAP[st.masa + '|कृष्ण|15']; } }),
    // ── generic rule records (parameters used by the engine; not day-pickers) ─────────────────────────
    PCH_R({ id: 'EKADASHI', generic: true, name: 'एकादशी (सभी)', masa: '*', paksha: '*', tithi: 11, basis: 'udaya', kaal: 'सूर्योदय', vyapti: 'एकादशी सूर्योदय पर (स्मार्त: दोनों दिन हो तो पहला दिन)',
      dosha: 'दशमी वेध — अरुणोदय (सूर्योदय से 96 मिनट पहले) पर दशमी हो तो केवल सूचना; आधार तिथि नहीं बदलती',
      parana: 'अगले दिन सूर्योदय के बाद, द्वादशी में, हरि वासर (द्वादशी का पहला चौथाई) समाप्त होने पर; प्रातःकाल (दिन का पहला 1/5) में, न मिले तो मध्याह्न से पहले',
      params: { arunodayaMin: 96, hariVasaraFrac: 0.25, pratahFrac: 0.2, madhyahnaFrac: 0.4 } }),
    PCH_R({ id: 'PRADOSH_VRAT', generic: true, name: 'प्रदोष व्रत', masa: '*', paksha: '*', tithi: 13, basis: 'pradosh', kaal: 'प्रदोष काल', vyapti: 'त्रयोदशी प्रदोष में', puja: 'प्रदोष ∩ तिथि' }),
    PCH_R({ id: 'SANKASHTI', generic: true, name: 'संकष्टी चतुर्थी', masa: '*', paksha: 'कृष्ण', tithi: 4, basis: 'moonrise', kaal: 'चंद्रोदय', vyapti: 'चतुर्थी चंद्रोदय पर', puja: 'चंद्रोदय क्षण' }),
    PCH_R({ id: 'VINAYAKA', generic: true, name: 'विनायक चतुर्थी', masa: '*', paksha: 'शुक्ल', tithi: 4, basis: 'madhyahna', kaal: 'मध्याह्न काल', vyapti: 'चतुर्थी मध्याह्न में', puja: 'मध्याह्न ∩ तिथि' }),
    PCH_R({ id: 'SARASWATI_AVAHAN', generic: true, name: 'सरस्वती आवाहन (मूल नक्षत्र)', masa: 'आश्विन', paksha: 'शुक्ल', tithi: 0, basis: 'aparahna', kaal: 'अपराह्न काल', vyapti: 'आश्विन शुक्ल प्रतिपदा–दशमी में, अपराह्न में मूल नक्षत्र', nakshatra: 'मूल', special: 'नक्षत्र-आधारित: आवाहन मूल, पूजा पूर्वाषाढ़ा (अगला दिन)', select: 'अपराह्न में नक्षत्र वाला पहला दिन', puja: 'नक्षत्र का आरंभ–अंत' })
  ];
  const PCH_VRAT_SEP = PCH_FESTIVAL_RULES.filter(function (r) { return r.sep; }).map(function (r) {
    return { id: r.id, label: r.name, rule: r.basis, pri: r.pri,
      test: function (st) { return (r.masa === '*' || st.masa === r.masa) && st.pakshaShort === r.paksha && st.tithiNum === r.tithi && (!r.exclude || !r.exclude(st)); } };
  });
  const PCH_EKADASHI_RULE = PCH_FESTIVAL_RULES.filter(function (r) { return r.id === 'EKADASHI'; })[0];
  const PCH_VRAT_RULE_DYN = {};            // pseudo-key -> rule (filled as SEP entries register)
  const PCH_PRADOSH_WD = ['रवि', 'सोम', 'भौम', 'बुध', 'गुरु', 'शुक्र', 'शनि'];
  const PCH_SANKRANTI = [
    ['मेष', 'मेष संक्रांति, बैसाखी'], ['वृषभ', 'वृषभ संक्रांति'], ['मिथुन', 'मिथुन संक्रांति'], ['कर्क', 'कर्क संक्रांति'],
    ['सिंह', 'सिंह संक्रांति'], ['कन्या', 'कन्या संक्रांति, विश्वकर्मा पूजा'], ['तुला', 'तुला संक्रांति'], ['वृश्चिक', 'वृश्चिक संक्रांति'],
    ['धनु', 'धनु संक्रांति'], ['मकर', 'मकर संक्रांति (पोंगल, उत्तरायण, माघ बिहू), गंगासागर मेला'], ['कुंभ', 'कुंभ संक्रांति'], ['मीन', 'मीन संक्रांति']
  ];
  // Fixed civil-date observances (month, day, name)
  const PCH_FIXED_DAYS = [
    [1, 12, 'स्वामी विवेकानंद जयंती, राष्ट्रीय युवा दिवस'], [1, 26, 'गणतंत्र दिवस'], [2, 19, 'छत्रपति शिवाजी महाराज जयंती'],
    [4, 14, 'डॉ. अंबेडकर जयंती'], [8, 15, 'स्वतंत्रता दिवस'], [10, 2, 'गांधी जयंती'], [12, 25, 'क्रिसमस']
  ];
  // Eclipses: instant of greatest eclipse (UTC). The civil date shown is that instant in the user's own
  // time zone. Whether it is visible from a given place is not worked out here.
  // Simhastha Kumbh 2027, Nashik–Trimbakeshwar (Maharashtra govt schedule; flag hoisting 31 Oct 2026, ends 24 Jul 2028).
  const PCH_KUMBH_SNAN = [
    [2027, 8, 2, 'सिंहस्थ कुंभ — प्रथम अमृत स्नान (नासिक-त्र्यंबकेश्वर)'],
    [2027, 8, 31, 'सिंहस्थ कुंभ — द्वितीय अमृत स्नान (नासिक-त्र्यंबकेश्वर)'],
    [2027, 9, 11, 'सिंहस्थ कुंभ — तृतीय अमृत स्नान (नासिक)'],
    [2027, 9, 12, 'सिंहस्थ कुंभ — तृतीय अमृत स्नान (त्र्यंबकेश्वर)']
  ];
  const PCH_ECLIPSES = [
    // Solar rows carry a 3rd item: rough geographic zone [lonW, lonE, latS, latN] where at least a partial eclipse is seen
    // (NASA maps: 6 Feb 2027 – S. America / S. Atlantic / W & S Africa / Antarctica; 2 Aug 2027 – Europe, Africa, Middle East; India is outside).
    // Lunar rows are checked live: the Moon must be above the horizon at the viewer's place during the eclipse.
    ['2027-02-06T16:00:00Z', 'सूर्य ग्रहण (कंकणाकृति)', [-90, 45, -90, 15]], ['2027-02-20T23:13:00Z', 'चंद्र ग्रहण (उपच्छाया)'],
    ['2027-07-18T16:03:00Z', 'चंद्र ग्रहण (उपच्छाया)'], ['2027-08-02T10:07:00Z', 'सूर्य ग्रहण (पूर्ण)', [-30, 65, -35, 70]],
    ['2027-08-17T07:14:00Z', 'चंद्र ग्रहण (उपच्छाया)']
  ];
  // true / false: is this eclipse visible from the selected location (PCH)? null when no location is set.
  function pchEclipseVisibleHere(ec, t, tz) {
    if (!PCH || PCH.lat == null || PCH.lon == null) return null;
    if (ec[1].indexOf('सूर्य') === 0) {
      const z = ec[2];
      if (!z) return null;
      const lon = ((PCH.lon + 180) % 360 + 360) % 360 - 180;
      if (lon < z[0] || lon > z[1] || PCH.lat < z[2] || PCH.lat > z[3]) return false;
      const l = new Date(t.getTime() + tz * 60000);                       // the Sun must be up at the time of greatest eclipse
      const sr = pchApproxSunriseSetMin(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate(), tz);
      const min = l.getUTCHours() * 60 + l.getUTCMinutes();
      return min >= sr.rise && min <= sr.set;
    }
    const j0 = julianDay(t);
    for (let k = -8; k <= 8; k++) if (moonAltitude(j0 + k * 15 / 1440, PCH.lat, PCH.lon) > 0) return true;   // ±2 h around greatest
    return false;
  }

  // Returns { sun, moon, tithi, masa, pakshaShort, tithiNum } for a given JD
  function pchPanchangSnapshotAt(jd) {
    const { sun, moon } = sunMoonLongitudes(jd);
    const tithi = getTithi(sun, moon);
    const masa = getPurnimantMasa(jd, tithi.index);
    const pakshaShort = tithi.paksha.replace(' पक्ष', '');
    const tithiNum = (tithi.index % 15) + 1; // 1-15 within the paksha
    return { sun, moon, tithi, masa, pakshaShort, tithiNum, jd };
  }

  // Comma-separated names for a masa|paksha|tithi key (festival first, then extras, then the generic
  // vrat name for that tithi); null when the tithi carries nothing.
  function pchVratLabelFor(masa, pakshaShort, tithiNum) {
    const key = masa + '|' + pakshaShort + '|' + tithiNum;
    const base = VRAT_TYOHAR_MAP[key];
    const out = [];
    if (base) out.push(base);
    (PCH_VRAT_EXTRA[key] || []).forEach(function (x) { out.push(x); });
    if (tithiNum === 11 && !base) out.push('एकादशी (ग्यारस) व्रत');
    if (tithiNum === 15 && pakshaShort === 'शुक्ल' && !base) out.push(masa + ' पूर्णिमा');
    if (tithiNum === 15 && pakshaShort === 'कृष्ण' && !base) { out.push(masa + ' अमावस्या'); }
    if (tithiNum === 13) out.push('प्रदोष व्रत');                       // weekday name added once the date is known
    if (tithiNum === 4 && pakshaShort === 'कृष्ण') out.push((PCH_SANKASHTI[masa] ? PCH_SANKASHTI[masa] + ' ' : '') + 'संकष्टी चतुर्थी');
    if (tithiNum === 4 && pakshaShort === 'शुक्ल' && masa !== 'भाद्रपद' && masa !== 'माघ') out.push('विनायक चतुर्थी');   // monthly; Bhadrapada & Magha have their own festival names
    return out.length ? out.join(', ') : null;
  }

  // Scans forward `daysAhead` calendar days (local, using PCH.tzOffsetMin —
  // defaults to IST 330 if location/tz hasn't resolved yet) and returns a
  // sorted array of upcoming vrat/tyohar events: { dateObj, label, masa, paksha, windows }
  // windows = [{ name, kind, start, end }] – the time window for each label (end null = a single instant)
  // (dateObj = UTC midnight of the local civil date, like the holiday events)
  // ── Sankranti helpers ──────────────────────────────────────────────────
  // Approximate local sunrise/sunset (minutes after local midnight) for a
  // local calendar date, from PCH.lat/lon. Falls back to 06:00 / 18:00 when
  // no location is set or the sun doesn't rise/set (polar).
  function pchApproxSunriseSetMin(y, m, d, tz) {
    if (!PCH || PCH.lat === null || PCH.lon === null) return { rise: 360, set: 1080 };
    const jd = julianDay(new Date(Date.UTC(y, m, d, 12, 0, 0) - tz * 60000)); // ~local noon
    const T = T_fromJD(jd);
    const L0 = norm360(280.46646 + 36000.76983 * T);
    const lam = sunLongitude(jd) * D2R, eps = 23.4393 * D2R;
    const ra = norm360(Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) * R2D);
    let eot = L0 - 0.0057183 - ra; eot = ((eot + 540) % 360) - 180; // degrees
    const dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    const latr = PCH.lat * D2R;
    const cosH = (Math.sin(-0.833 * D2R) - Math.sin(latr) * Math.sin(dec)) / (Math.cos(latr) * Math.cos(dec));
    if (cosH > 1 || cosH < -1) return { rise: 360, set: 1080 };
    const H = Math.acos(cosH) * R2D;
    const noon = 720 - 4 * PCH.lon - 4 * eot + tz; // local solar noon, minutes
    return { rise: noon - 4 * H, set: noon + 4 * H };
  }
  // Exact JD at which the Sun enters sidereal मकर or कर्क in the given
  // Gregorian year (null if not found).
  // Every instant in [fromJD, toJD) at which the Sun enters sidereal `rashi`
  // (1-day scan, then 40-round bisection of each crossing).
  function pchSankrantiCrossings(rashi, fromJD, toJD) {
    const found = [];
    let cur = fromJD;
    let prevR = getSuryaRashi(sunLongitude(cur), cur);
    while (cur < toJD) {
      const next = cur + 1;
      const curR = getSuryaRashi(sunLongitude(next), next);
      if (curR === rashi && prevR !== rashi) {
        let lo = cur, hi = next;
        for (let b = 0; b < 40; b++) {
          const mid = (lo + hi) / 2;
          if (getSuryaRashi(sunLongitude(mid), mid) === rashi) hi = mid; else lo = mid;
        }
        found.push(hi);
      }
      prevR = curR; cur = next;
    }
    return found;
  }
  function pchFindSankrantiJD(year, rashi) {
    const from = julianDay(new Date(Date.UTC(year, rashi === 'मकर' ? 0 : 5, rashi === 'मकर' ? 1 : 25)));
    const found = pchSankrantiCrossings(rashi, from, from + 45);
    return found.length ? found[0] : null;
  }
  // Panchang observance day for a Sankranti instant (jd), as a local {y,m,d}:
  //  • मकर: Punya Kaal runs FORWARD from the moment, so if the Sun enters
  //    after local sunset the observance moves to the next day (e.g. 2027:
  //    moment 21:1x IST on 14 Jan -> observed Fri 15 Jan).
  //  • कर्क: Punya Kaal is the period BEFORE the moment, so if the Sun enters
  //    before local sunrise the observance is the previous day.
  function pchSankrantiObservedDay(jd, rashi, tz) {
    const loc = new Date(toDate(jd).getTime() + tz * 60000);
    const y = loc.getUTCFullYear(), m = loc.getUTCMonth(), d = loc.getUTCDate();
    const minOfDay = loc.getUTCHours() * 60 + loc.getUTCMinutes() + loc.getUTCSeconds() / 60;
    const sr = pchApproxSunriseSetMin(y, m, d, tz);
    let shift = 0;
    if (rashi === 'मकर' && minOfDay >= sr.set) shift = 1;
    else if (rashi === 'कर्क' && minOfDay < sr.rise) shift = -1;
    const dt = new Date(Date.UTC(y, m, d + shift));
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth(), d: dt.getUTCDate() };
  }

  /* ── Which part of the day decides the date of each observance ──────────
     A tithi can span two civil days, so "which day?" depends on the observance:
       udaya     – tithi at sunrise (most vrats; Ekadashi, Purnima, Navratri …)
       pradosh   – tithi during Pradosh (sunset → +2h24m): Dhanteras, Choti
                   Diwali, Diwali (Lakshmi Pujan), Pradosh Vrat
       nishita   – tithi at midnight: Janmashtami, Mahashivratri
     Holika Dahan is a Pradosh festival with an extra Bhadra check (see
     pchHolikaBhadraShift); Holi (Dhulandi) is simply the day after Dahan. */
  const PCH_VRAT_RULE_BY_KEY = {};          // masa|paksha|tithi -> basis (derived from PCH_FESTIVAL_RULES)
  // If the tithi covers the observance window on two consecutive days, the later
  // day is taken for these (Diwali family); everything else takes the earlier day.
  const PCH_VRAT_LATE_TIE = {};
  // 'first touch': if the tithi touches the rule's kaal on two days, the FIRST day wins (not the one with more coverage)
  const PCH_VRAT_FIRST_TOUCH = {};
  PCH_FESTIVAL_RULES.forEach(function (r) {
    if (r.firstTouch) PCH_VRAT_FIRST_TOUCH[r.sep ? r.id : r.masa + '|' + r.paksha + '|' + r.tithi] = 1;
    if (r.sep || r.generic || r.masa === '*') return;
    const k = r.masa + '|' + r.paksha + '|' + r.tithi;
    PCH_VRAT_RULE_BY_KEY[k] = r.basis;
    if (r.lateTie) PCH_VRAT_LATE_TIE[k] = 1;
  });

  function pchVratRuleFor(key, pakshaShort, tithiNum) {
    if (PCH_VRAT_RULE_DYN[key]) return PCH_VRAT_RULE_DYN[key];
    if (PCH_VRAT_RULE_BY_KEY[key]) return PCH_VRAT_RULE_BY_KEY[key];
    if (VRAT_TYOHAR_MAP[key]) return 'udaya';                       // named festival without a special rule
    if (tithiNum === 13) return 'pradosh';                          // generic प्रदोष व्रत
    if (tithiNum === 4) return pakshaShort === 'कृष्ण' ? 'moonrise' : 'madhyahna';   // संकष्टी / विनायक
    return 'udaya';
  }

  // Vishti-karana (Bhadra) runs that overlap [jdFrom, jdTo], as [{ start, end }] (JD).
  // The scan is widened by 14 h each side (a Vishti karana lasts ≤ ~14 h) so a run that
  // is already on, or still on, at the edge of the window is returned whole.
  function pchVishtiRunsBetween(jdFrom, jdTo) {
    const step = 10 / 1440, a = jdFrom - 14 / 24, b = jdTo + 14 / 24;
    const isV = function (jd) { return isVishtiKaranaIdx(karanaIndexAt(jd)); };
    const edge = function (outJD, inJD) {            // bisect the instant the state flips
      let lo = outJD, hi = inJD;
      const inState = isV(inJD);
      for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (isV(mid) === inState) hi = mid; else lo = mid; }
      return (lo + hi) / 2;
    };
    const runs = [];
    let prevJD = a, prevV = isV(a), start = prevV ? a : null;
    for (let jd = a + step; jd <= b + 1e-9; jd += step) {
      const v = isV(jd);
      if (v && !prevV) start = edge(prevJD, jd);
      if (!v && prevV) { runs.push({ start: start, end: edge(jd, prevJD) }); start = null; }
      prevJD = jd; prevV = v;
    }
    return runs.filter(function (r) { return r.end > jdFrom && r.start < jdTo; });
  }

  // Holika Dahan must not be lit in Bhadra. For the civil day D that has Purnima at
  // Pradosh, returns 0 if Dahan stays on D, or 1 if it moves to the next evening:
  //   • no Bhadra during Pradosh                       → D
  //   • Bhadra over before midnight                    → D (lit after Bhadra ends)
  //   • Bhadra runs past midnight but its Punchha
  //     (65–75 % of the Bhadra span) falls between
  //     sunset and midnight                            → D (lit in Bhadra Punchha)
  //   • otherwise (Bhadra blocks the whole first night, Punchha only after midnight) → still D, in Pradosh
  //     (Bhadra Mukha avoided) — Dahan is never pushed to a day without Purnima at Pradosh (2026, 2027).
  // Also returns the Dahan time window { kind, start, end } (JD):
  //   no Bhadra → Pradosh (caller clips it to Purnima); after Bhadra → Bhadra end to
  //   midnight (to Pradosh end if Bhadra ends inside Pradosh); Punchha → the Punchha
  //   span inside sunset–midnight; Punchha unavailable → this evening's Pradosh (clipped to Purnima).
  function pchHolikaBhadraShift(y, m, D, tz) {
    const sr = pchApproxSunriseSetMin(y, m, D, tz), sn = pchApproxSunriseSetMin(y, m, D + 1, tz);
    const jdAt = function (min) { return julianDay(new Date(Date.UTC(y, m, D) + (min - tz) * 60000)); };
    const pStart = jdAt(sr.set), pEnd = jdAt(sr.set + 144), midnight = jdAt((sr.set + 1440 + sn.rise) / 2);
    let run = null;
    pchVishtiRunsBetween(pStart, midnight + 0.2).forEach(function (r) {
      if (r.end > pStart && r.start < pEnd) run = r;
    });
    const KIND = 'दहन मुहूर्त';
    if (!run) return { shift: 0, plain: true, win: { kind: KIND, start: pStart, end: pEnd } };
    if (run.end <= midnight) {
      return { shift: 0, win: { kind: KIND + ' (भद्रा समाप्त होने पर)', start: run.end, end: run.end < pEnd ? pEnd : midnight } };
    }
    const len = run.end - run.start;
    const punchhaStart = run.start + 0.65 * len, punchhaEnd = run.start + 0.75 * len;
    if (punchhaEnd > pStart && punchhaStart < midnight) {
      return { shift: 0, win: { kind: KIND + ' (भद्रा पुच्छ)', start: Math.max(punchhaStart, pStart), end: Math.min(punchhaEnd, midnight) } };
    }
    // Bhadra covers the whole Pradosh, runs past midnight and its Punchha is not available before midnight.
    // Classical fallback (Drik / Dharmasindhu): do NOT postpone to a day on which Purnima is absent at Pradosh —
    // light the fire in this evening's Pradosh while Purnima lasts, keeping clear of Bhadra Mukha (which comes
    // only after midnight here). Caller clips the window to Purnima.
    return { shift: 0, clip: true, win: { kind: KIND + ' (प्रदोष, भद्रा मुख से बचें)', start: pStart, end: pEnd } };
  }

  // Start/end JD of the tithi that is running at jd (30-min walk, then bisection).
  function pchTithiSpanAround(jd) {
    const idx = tithiIndexAt(jd), step = 30 / 1440;
    const edge = function (inJD, outJD) {
      let lo = inJD, hi = outJD;
      for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (tithiIndexAt(mid) === idx) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    };
    let start = jd - 1, end = jd + 1, a = jd;
    for (let i = 0; i < 60; i++) { const n = a - step; if (tithiIndexAt(n) !== idx) { start = edge(a, n); break; } a = n; }
    a = jd;
    for (let i = 0; i < 60; i++) { const n = a + step; if (tithiIndexAt(n) !== idx) { end = edge(a, n); break; } a = n; }
    return { start: start, end: end };
  }
  // Same for the nakshatra running at a JD (≤ ~27 h long).
  function pchNakshatraSpanAround(jd) {
    const idx = nakshatraIndexAt(jd), step = 30 / 1440;
    const edge = function (inJD, outJD) {
      let lo = inJD, hi = outJD;
      for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (nakshatraIndexAt(mid) === idx) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    };
    let start = jd - 1, end = jd + 1, a = jd;
    for (let i = 0; i < 90; i++) { const n = a - step; if (nakshatraIndexAt(n) !== idx) { start = edge(a, n); break; } a = n; }
    a = jd;
    for (let i = 0; i < 90; i++) { const n = a + step; if (nakshatraIndexAt(n) !== idx) { end = edge(a, n); break; } a = n; }
    return { start: start, end: end };
  }

  // Raksha Bandhan thread-tying window for the observance day: Purnima ∩ daylight, minus every Bhadra
  // (Vishti-karana) run. Bhadra only trims the TIME, never the day. Longest Bhadra-free stretch is shown;
  // if Bhadra covers all of the day's Purnima, the Pradosh after Bhadra is used. null → caller falls back to the tithi span.
  function pchRakhiWindow(span, riseJD, setJD, pradoshEndJD) {
    const t0 = Math.max(span.start, riseJD), t1 = Math.min(span.end, setJD);
    const runs = t1 > t0 ? pchVishtiRunsBetween(t0, t1).sort(function (a, b) { return a.start - b.start; }) : [];
    const free = []; let cur = t0;
    runs.forEach(function (r) { if (r.start > cur) free.push([cur, Math.min(r.start, t1)]); cur = Math.max(cur, r.end); });
    if (t1 > t0 && cur < t1) free.push([cur, t1]);
    const ok = free.filter(function (f) { return f[1] - f[0] > 10 / 1440; });
    if (ok.length) {
      let best = ok[0]; ok.forEach(function (f) { if (f[1] - f[0] >= best[1] - best[0]) best = f; });
      return { kind: runs.length ? 'राखी बाँधने का समय (भद्रा रहित)' : 'राखी बाँधने का समय', start: best[0], end: best[1] };
    }
    const bhEnd = runs.length ? runs[runs.length - 1].end : setJD;
    const p0 = Math.max(setJD, bhEnd), p1 = Math.min(span.end, pradoshEndJD);
    return p1 > p0 ? { kind: 'राखी (भद्रा के बाद प्रदोष)', start: p0, end: p1 } : null;
  }

  // Ekadashi extras for an observance on civil day `civil`: (1) Dashami-vedha note when Dashami still runs at
  // Arunodaya (information only — the date is NOT moved by a dosha); (2) Parana window: after sunrise of the first
  // day following Ekadashi's end, inside Dwadashi, once Hari Vasara (first quarter of Dwadashi) is over, in Pratahkal
  // (else before Madhyahna). Pure panchang arithmetic for the chosen location — no dates stored.
  function pchAddEkadashiWindows(e, name, ref, civil, tz) {
    const P = (PCH_EKADASHI_RULE && PCH_EKADASHI_RULE.params) || { arunodayaMin: 96, hariVasaraFrac: 0.25, pratahFrac: 0.2, madhyahnaFrac: 0.4 };
    const y = civil.getUTCFullYear(), m = civil.getUTCMonth(), d = civil.getUTCDate();
    const jdAt = function (off, min) { return julianDay(new Date(Date.UTC(y, m, d + off) + (min - tz) * 60000)); };
    const sr0 = pchApproxSunriseSetMin(y, m, d, tz);
    const arun = jdAt(0, sr0.rise - P.arunodayaMin), rise0 = jdAt(0, sr0.rise);
    const di = tithiIndexAt(arun);
    if (tithiIndexAt(rise0) % 15 === 10 && (di === 9 || di === 24)) {
      e.windows.push({ name: name, kind: 'दशमी वेध (अरुणोदय पर दशमी — स्थानीय पंचांग से मिलान करें)', start: toDate(arun), end: toDate(rise0) });
    }
    const sp = pchTithiSpanAround(ref);
    let off = 1; const sr1 = pchApproxSunriseSetMin(y, m, d + 1, tz);
    if (sp.end > jdAt(1, sr1.rise)) off = 2;                              // Ekadashi still running at next sunrise → parana the day after
    const srK = pchApproxSunriseSetMin(y, m, d + off, tz), riseK = jdAt(off, srK.rise), dayK = (srK.set - srK.rise) / 1440;
    const dw = pchTithiSpanAround(sp.end + 1 / 1440);                    // the Dwadashi that follows
    const hv = dw.start + (dw.end - dw.start) * P.hariVasaraFrac;       // Hari Vasara ends
    let start = Math.max(riseK, hv), kind = 'पारण समय';
    let end = Math.min(dw.end, riseK + dayK * (start <= riseK + dayK * P.pratahFrac ? P.pratahFrac : P.madhyahnaFrac));
    if (dw.end <= riseK) { kind = 'पारण (द्वादशी सूर्योदय से पहले समाप्त — स्थानीय पंचांग देखें)'; start = riseK; end = riseK + dayK * P.pratahFrac; }
    else if (end <= start) return;
    e.windows.push({ name: name, kind: kind, start: toDate(start), end: toDate(end) });
  }

  // The time window that matters for a picked festival, by its rule:
  //   udaya → the tithi's own span;  pradosh / madhyahna / aparahna → that part of the
  //   day clipped to the tithi;  nishita → ±24 min around midnight;  moonrise → the
  //   moonrise instant. Falls back to the tithi span if the window and tithi don't overlap.
  function pchVratWindowFor(h, y, m, baseDay, tz) {
    if (h.win) return h.win;
    if (h.ref === undefined) return null;
    const rule = pchVratRuleFor(h.key, h.snap.pakshaShort, h.snap.tithiNum);
    const D = baseDay + h.d;
    const sr = pchApproxSunriseSetMin(y, m, D, tz), sn = pchApproxSunriseSetMin(y, m, D + 1, tz);
    const jdAt = function (min) { return julianDay(new Date(Date.UTC(y, m, D) + (min - tz) * 60000)); };
    const span = pchTithiSpanAround(h.ref), day = sr.set - sr.rise;
    const clip = function (a, b, kind) {
      const st = Math.max(a, span.start), en = Math.min(b, span.end);
      return en > st ? { kind: kind, start: st, end: en } : null;
    };
    let w = null;
    if (h.key === 'श्रावण|शुक्ल|15') w = pchRakhiWindow(span, jdAt(sr.rise), jdAt(sr.set), jdAt(sr.set + 144));   // भद्रा-रहित राखी समय
    if (w) return w;
    if (rule === 'pradosh') w = clip(jdAt(sr.set), jdAt(sr.set + 144), 'प्रदोष काल');
    else if (rule === 'madhyahna') w = clip(jdAt(sr.rise + day * 0.4), jdAt(sr.rise + day * 0.6), 'मध्याह्न काल');
    else if (rule === 'purvahna') w = clip(jdAt(sr.rise), jdAt(sr.rise + day * 0.5), 'पूर्वाह्न काल');
    else if (rule === 'arunodaya') w = clip(jdAt(sr.rise - 96), jdAt(sr.rise), 'अरुणोदय काल (अभ्यंग स्नान)');
    else if (rule === 'aparahna') w = clip(jdAt(sr.rise + day * 0.6), jdAt(sr.rise + day * 0.8), 'अपराह्न काल');
    else if (rule === 'nishita') { const mid = (sr.set + 1440 + sn.rise) / 2; w = { kind: 'निशीथ काल', start: jdAt(mid - 24), end: jdAt(mid + 24) }; }
    else if (rule === 'moonrise') w = { kind: 'चंद्रोदय', start: h.ref, end: null };
    return w || { kind: 'तिथि', start: span.start, end: span.end };
  }

  // Moonrise (minutes after local midnight) for a local civil date, or null.
  function pchMoonriseLocalMin(y, m, d, tz) {
    if (!PCH || PCH.lat === null || PCH.lon === null) return null;
    const jdMid = julianDay(new Date(Date.UTC(y, m, d) - tz * 60000));
    const r = findMoonRiseSet(jdMid, PCH.lat, PCH.lon);
    return r && r.riseJD ? (r.riseJD - jdMid) * 1440 : null;
  }

  // Tithi the observance is based on: the snapshot's tithi when we have one, else derived from the
  // festival key ("masa|paksha|number"), e.g. the derived Holi (Dhulandi) entry.
  function pchVratTithiName(h) {
    if (h.snap && h.snap.tithi) return h.snap.tithi.name;
    const parts = String(h.key).split('|');
    return TITHI_NAMES[(parts[1] === 'कृष्ण' ? 15 : 0) + (+parts[2]) - 1] || '';
  }

  // Tithi Begins / Ends (exact instants, for the location in PCH) of the tithi that is running at a JD.
  function pchTithiInfoAt(jd) {
    const sp = pchTithiSpanAround(jd), i = tithiIndexAt(jd);
    return { idx: i, name: TITHI_NAMES[i], start: toDate(sp.start), end: toDate(sp.end) };
  }
  // JD of local sunrise on a civil date (civil = UTC midnight of the local date).
  function pchSunriseJDOn(civil, tz) {
    const sr = pchApproxSunriseSetMin(civil.getUTCFullYear(), civil.getUTCMonth(), civil.getUTCDate(), tz);
    return julianDay(new Date(civil.getTime() + (sr.rise - tz) * 60000));
  }
  function pchAddTithi(e, name, jd) {
    const t = pchTithiInfoAt(jd); t.of = name;
    (e.tithis = e.tithis || []).push(t);
  }

  function pchBuildVratTyoharList(daysAhead, startYMD) { // startYMD (optional): local {y,m,d} to start from instead of today
    const tz = (PCH && PCH.tzOffsetMin) || 330;
    const now = (PCH && PCH.customDateTime) || new Date();
    const localNow = new Date(now.getTime() + tz * 60000);
    const y = startYMD ? startYMD.y : localNow.getUTCFullYear(), m = startYMD ? startYMD.m : localNow.getUTCMonth(), baseDay = startYMD ? startYMD.d : localNow.getUTCDate();

    // Keyed by local "y-m-d" so a Sankranti and a Tithi-based Vrat/Tyohar
    // that land on the same calendar day get merged into one entry
    // (e.g. "जगन्नाथ रथ यात्रा, कर्क संक्रांति") instead of two list items.
    const byDate = {};

    // For every civil day, sample the panchang at the moments that matter for each rule
    // (sunrise/midday, Pradosh, midnight, moonrise, afternoon) using the location's real
    // sunrise/sunset — not a fixed 06:00 — and score each festival key per day.
    // Scan 2 days before the range and 1 after it so a tithi straddling the edge is
    // judged against the same neighbouring days as everywhere else.
    const hits = {};   // key -> [{ d, score, snap, label }]
    const NO_FAINT = { purvahna: 1, arunodaya: 1 };   // newer rules: no faint fallback presence (keeps every older rule's scores exactly as before)
    const register = function (key, label, r, pri, d, snap, rule, weight, jd, noFaint, faint) {
      // A key sampled by the wrong rule only registers a faint fallback presence
      // (used when its own window is skipped entirely by a very short tithi).
      if (r !== rule && (noFaint || NO_FAINT[rule])) return;
      const w = (r === rule) ? weight : (faint || 0.01);
      const arr = hits[key] || (hits[key] = []);
      let h = null;
      for (let i = 0; i < arr.length; i++) if (arr[i].d === d) { h = arr[i]; break; }
      if (!h) { h = { d: d, score: 0, own: 0, snap: snap, label: label, key: key, pri: pri }; arr.push(h); }
      h.score += w;
      if (r === rule) h.own += w;                    // presence from the festival's OWN kaal only (faint fallbacks excluded)
      if (h.refW === undefined || w > h.refW) { h.refW = w; h.ref = jd; }   // instant used later to find the tithi span / window
    };
    const addHit = function (d, snap, rule, weight, jd, noFaint, faint) {
      const key = snap.masa + '|' + snap.pakshaShort + '|' + snap.tithiNum;
      const label = pchVratLabelFor(snap.masa, snap.pakshaShort, snap.tithiNum);
      if (label) register(key, label, pchVratRuleFor(key, snap.pakshaShort, snap.tithiNum), undefined, d, snap, rule, weight, jd, noFaint, faint);
      PCH_VRAT_SEP.forEach(function (sp) {
        if (!sp.test(snap)) return;
        const pk = sp.id + '#' + snap.masa;                 // one cluster per month for the monthly ones
        PCH_VRAT_RULE_DYN[pk] = sp.rule;
        register(pk, sp.label, sp.rule, sp.pri, d, snap, rule, weight, jd, noFaint, faint);
      });
    };
    const nakDays = [];                                      // nakshatra-based observances (Thai Pusam, Onam, Saraswati Avahan/Puja)
    const saraAv = [], saraPu = [];                          // Ashwin-Shukla days whose AFTERNOON nakshatra is Mula / Purva Ashadha

    for (let d = -2; d <= daysAhead + 8; d++) {
      const D = baseDay + d;
      const sr = pchApproxSunriseSetMin(y, m, D, tz);
      const sn = pchApproxSunriseSetMin(y, m, D + 1, tz);
      const span = sr.set - sr.rise;
      const sample = function (rule, mins, weight, noFaint, faint) {
        mins.forEach(function (min) {
          const jd = julianDay(new Date(Date.UTC(y, m, D) + (min - tz) * 60000));
          addHit(d, pchPanchangSnapshotAt(jd), rule, weight, jd, noFaint, faint);
        });
      };

      // udaya: sunrise counts fully, midday half (rescues a tithi that never touches a sunrise)
      sample('udaya', [sr.rise], 1);
      sample('udaya', [sr.rise + span * 0.5], 0.5);
      // nakshatra at sunrise: Thai Pusam (Pushya, Sun in Makara, near Purnima) and Onam (Shravana, Sun in Simha, Bhadrapada Shukla)
      if (d >= 0 && d <= daysAhead) {
        const jdSr = julianDay(new Date(Date.UTC(y, m, D) + (sr.rise - tz) * 60000));
        const nk = nakshatraIndexAt(jdSr);
        if (nk === 7 || nk === 21) {
          const ri = suryaRashiIndexAt(jdSr), sn0 = pchPanchangSnapshotAt(jdSr), ti = tithiIndexAt(jdSr);
          if (nk === 7 && ri === 9 && ti >= 11 && ti <= 17) nakDays.push({ d: d, label: 'थाई पूसम', snap: sn0 });
          if (nk === 21 && ri === 4 && sn0.masa === 'भाद्रपद' && sn0.pakshaShort === 'शुक्ल') nakDays.push({ d: d, label: 'ओणम (थिरुवोणम)', snap: sn0 });
        }
      }
      if (d >= 0 && d <= daysAhead) {                        // Saraswati Avahan (Mula) / Puja (Purva Ashadha) during Sharad Navratri — nakshatra at aparahna
        const jdAp = julianDay(new Date(Date.UTC(y, m, D) + (sr.rise + span * 0.7 - tz) * 60000));
        const nA = nakshatraIndexAt(jdAp);
        if (nA === 18 || nA === 19) {
          const sA = pchPanchangSnapshotAt(jdAp);
          if (sA.masa === 'आश्विन' && sA.pakshaShort === 'शुक्ल' && sA.tithiNum <= 10) (nA === 18 ? saraAv : saraPu).push({ d: d, snap: sA, jd: jdAp });
        }
      }
      // madhyahna / aparahna: 40–60% / 60–80% of the daylight
      // five points (weight 0.6 each = the same total as before) so a tithi that covers MORE of the madhyahna window wins
      // when it touches the window on two days (e.g. Rang Panchami 2027 in Mumbai: 27th, not the 26th)
      sample('madhyahna', [sr.rise + span * 0.4, sr.rise + span * 0.45, sr.rise + span * 0.5, sr.rise + span * 0.55, sr.rise + span * 0.6], 0.6);
      sample('aparahna', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map(function (i) { return sr.rise + span * (0.6 + 0.01 * i); }), 1 / 7, false, 0.03 / 21);   // 21 points (same total weight 3): the tithi that covers MORE of the aparahna wins
      // purvahna (first 2/5 of the daylight; Akshaya Tritiya) and arunodaya (96 min before sunrise; Narak Chaturdashi)
      sample('purvahna', [0, 0.1, 0.2, 0.3, 0.4].map(function (f) { return sr.rise + span * f; }), 0.2);
      sample('arunodaya', [sr.rise - 96, sr.rise - 72, sr.rise - 48, sr.rise - 24], 0.25);
      // pradosh: from sunset for 2h24m
      sample('pradosh', [sr.set + 1, sr.set + 36, sr.set + 72, sr.set + 108, sr.set + 143], 1);
      // nishita: around the middle of the night
      const mid = (sr.set + 1440 + sn.rise) / 2;
      sample('nishita', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map(function (i) { return mid - 24 + 2.4 * i; }), 1 / 7, false, 0.03 / 21);   // 21 points (same total weight 3): more midnight coverage wins
      // moonrise: only worth locating when Krishna Chaturthi is possible that evening
      const ti = function (min) { return tithiIndexAt(julianDay(new Date(Date.UTC(y, m, D) + (min - tz) * 60000))); };
      if (ti(sr.set) === 18 || ti(sr.set + 300) === 18) {
        const mr = pchMoonriseLocalMin(y, m, D, tz);
        sample('moonrise', [mr !== null ? mr + 1 : sr.set + 150], 1);
        // Chaturthi begins only after tonight's moonrise and has ended before tomorrow's: the night of that
        // evening is the Sankashti night (fainter than a true moonrise-in-Chaturthi hit, so that one still wins).
        if (mr !== null && ti(mr + 1) === 17 && ti(mr + 240) === 18) {
          const jdMr = julianDay(new Date(Date.UTC(y, m, D) + (mr + 1 - tz) * 60000));
          const snC = pchPanchangSnapshotAt(julianDay(new Date(Date.UTC(y, m, D) + (mr + 240 - tz) * 60000)));
          addHit(d, snC, 'moonrise', 0.6, jdMr);
        }
      }
    }

    // One date per occurrence: group consecutive days of the same key, keep the best-scoring day.
    const picked = [];
    const HOLIKA_KEY = 'फाल्गुन|शुक्ल|15', HOLI_KEY = 'चैत्र|कृष्ण|1';
    const holikaDays = [];                       // every Holika Dahan in range (a long range spans two years)
    delete hits[HOLI_KEY];                       // Holi is derived from Dahan below, not from its own tithi
    Object.keys(hits).forEach(function (key) {
      const arr = hits[key].sort(function (a, b) { return a.d - b.d; });
      const lateTie = !!PCH_VRAT_LATE_TIE[key];
      let cluster = [];
      const flush = function () {
        if (!cluster.length) return;
        let best = cluster[0];
        cluster.forEach(function (h) {           // more coverage of the festival's OWN kaal wins; faint fallbacks / tie rules only break exact ties
          const dOwn = h.own - best.own;
          if (dOwn > 1e-9 || (Math.abs(dOwn) <= 1e-9 && (h.score > best.score + 1e-9 || (lateTie && Math.abs(h.score - best.score) <= 1e-9 && h.d > best.d)))) best = h;
        });
        if (PCH_VRAT_FIRST_TOUCH[key] || PCH_VRAT_FIRST_TOUCH[String(key).split('#')[0]]) {   // any presence in the festival's own kaal counts → the FIRST such day
          const inK = cluster.filter(function (h) { return h.own > 0; });
          if (inK.length) best = inK[0];
        }
        if (key === HOLIKA_KEY && best.score >= 1) {       // Purnima really is at Pradosh → run the Bhadra check
          const info = pchHolikaBhadraShift(y, m, baseDay + best.d, tz);
          const win = { kind: info.win.kind, start: info.win.start, end: info.win.end };
          if (info.plain || info.clip) {                   // no Bhadra / Bhadra-Punchha unavailable: Dahan in Pradosh, only while Purnima lasts
            const sp = pchTithiSpanAround(best.ref);
            win.start = Math.max(win.start, sp.start); win.end = Math.min(win.end, sp.end);
          }
          best = { d: best.d + info.shift, score: best.score, snap: best.snap, label: best.label, key: best.key, ref: best.ref, win: win };
        }
        if (key === HOLIKA_KEY) holikaDays.push(best.d);
        let purnimaDay = null;                             // Dahan evening and Purnima-at-sunrise can be different days (2027: 21 vs 22 Mar)
        if (key === HOLIKA_KEY) {
          const dahanDay = best.d;
          for (let q = dahanDay - 1; q <= dahanDay + 1 && purnimaDay === null; q++) {
            const sq = pchApproxSunriseSetMin(y, m, baseDay + q, tz);
            if (tithiIndexAt(julianDay(new Date(Date.UTC(y, m, baseDay + q) + (sq.rise - tz) * 60000))) === 14) purnimaDay = q;
          }
          if (purnimaDay !== null && purnimaDay !== dahanDay) {
            best = { d: best.d, score: best.score, snap: best.snap, label: 'होलिका दहन (फाल्गुन पूर्णिमा)', key: best.key, ref: best.ref, win: best.win };
          }
        }
        const pushIf = function (o) { if (o.d >= 0 && o.d <= daysAhead) picked.push(o); };
        const snapOnDay = function (dd) {
          const sr = pchApproxSunriseSetMin(y, m, baseDay + dd, tz);
          return pchPanchangSnapshotAt(julianDay(new Date(Date.UTC(y, m, baseDay + dd) + (sr.rise - tz) * 60000)));
        };
        const dowOf = function (dd) { return new Date(Date.UTC(y, m, baseDay + dd)).getUTCDay(); };
        if (best.score >= 0.5) {
          // Varalakshmi Vratam: the Friday on/before Shravana Purnima
          if (key === 'श्रावण|शुक्ल|15') { const dd = best.d - ((dowOf(best.d) - 5 + 7) % 7); pushIf({ d: dd, score: 1, key: key + '@वरलक्ष्मी', label: 'वरलक्ष्मी व्रत', snap: snapOnDay(dd), pri: 0 }); }
          // Vaishnava Janmashtami: the day on which Ashtami also holds at sunrise (Udaya Ashtami)
          if (key === 'भाद्रपद|कृष्ण|8') {
            const srN = pchApproxSunriseSetMin(y, m, baseDay + best.d + 1, tz);
            const jdN = julianDay(new Date(Date.UTC(y, m, baseDay + best.d + 1) + (srN.rise - tz) * 60000));
            if (tithiIndexAt(jdN) === 22) { const dd = best.d + 1; pushIf({ d: dd, score: 1, key: key + '@वैष्णव', label: 'वैष्णव श्री कृष्ण जन्माष्टमी', snap: snapOnDay(dd), pri: 0 }); }
          }
          // Dahi Handi: the day after Janmashtami
          if (key === 'भाद्रपद|कृष्ण|8') { const dd = best.d + 1; pushIf({ d: dd, score: 1, key: key + '@दही-हाँडी', label: 'दही हाँडी', snap: snapOnDay(dd), pri: 1 }); }
          // Vaishnava Ekadashi (separate next-day entry) intentionally NOT shown: each Ekadashi appears once, on the
          // Smarta/udaya day. (Vaishnava Janmashtami above is kept.)
        }
        pushIf(best);
        if (key === HOLIKA_KEY && purnimaDay !== null && purnimaDay !== best.d) {
          pushIf({ d: purnimaDay, score: 1, key: key + '@पूर्णिमा', label: 'फाल्गुन पूर्णिमा, लक्ष्मी जयंती', snap: snapOnDay(purnimaDay), pri: 1 });
        }
        cluster = [];
      };
      arr.forEach(function (h) {
        if (cluster.length && h.d - cluster[cluster.length - 1].d > 2) flush();
        cluster.push(h);
      });
      flush();
    });
    // Saraswati Avahan = first day of a Mula-afternoon run; Puja = the Purva-Ashadha day that follows it within 2 days
    const runStarts = function (arr) { return arr.filter(function (x, i) { return i === 0 || x.d - arr[i - 1].d > 1; }); };
    const sarAvDays = runStarts(saraAv);
    sarAvDays.forEach(function (a) {
      const nkWin = function (x, label) { const sp = pchNakshatraSpanAround(x.jd); nakDays.push({ d: x.d, label: label, snap: x.snap, win: { kind: label.indexOf('आवाहन') >= 0 ? 'मूल नक्षत्र' : 'पूर्वाषाढ़ा नक्षत्र', start: sp.start, end: sp.end } }); };
      nkWin(a, 'सरस्वती आवाहन');
      const pu = runStarts(saraPu).filter(function (x) { return x.d > a.d && x.d - a.d <= 2; })[0];
      if (pu) nkWin(pu, 'सरस्वती पूजा');
    });
    nakDays.forEach(function (n) { picked.push({ d: n.d, score: 1, key: 'नक्षत्र@' + n.label, label: n.label, snap: n.snap, pri: 0, win: n.win }); });
    // Holi (Dhulandi / रंगों वाली होली) is the day after Holika Dahan
    holikaDays.forEach(function (hd) {
      if (hd + 1 >= 0 && hd + 1 <= daysAhead) {
        const srH = pchApproxSunriseSetMin(y, m, baseDay + hd + 1, tz);      // real panchang at Dhulandi's sunrise (Purnima may still run)
        const snH = pchPanchangSnapshotAt(julianDay(new Date(Date.UTC(y, m, baseDay + hd + 1) + (srH.rise - tz) * 60000)));
        picked.push({ d: hd + 1, score: 1, key: HOLI_KEY, label: VRAT_TYOHAR_MAP[HOLI_KEY], snap: snH });
      }
    });
    picked.sort(function (a, b) { return a.d - b.d || (a.key < b.key ? -1 : 1); });
    picked.forEach(function (h) {
      // dateObj = UTC midnight of the LOCAL civil date, so getUTCDate()/getUTCMonth()/getUTCDay()
      // read the right day for any time zone (the old "local 06:00 instant" named the wrong
      // day for zones ahead of UTC+6 / behind UTC-18, e.g. Singapore).
      const civil = new Date(Date.UTC(y, m, baseDay + h.d));
      const dateKey = civil.getUTCFullYear() + '-' + civil.getUTCMonth() + '-' + civil.getUTCDate();
      byDate[dateKey] = byDate[dateKey] || { dateObj: civil, labels: [], pris: [], windows: [], masa: h.snap.masa, paksha: h.snap.pakshaShort, tithi: pchVratTithiName(h) };
      // final text: weekday-named Pradosh, Somvati Amavasya, Vikram Samvat year
      const dow = civil.getUTCDay();
      let text = h.label.replace('{SAMVAT}', String(civil.getUTCFullYear() + 57)).replace('{VNS}', String(civil.getUTCFullYear() + 527));
      text = text.replace(/(^|, )प्रदोष व्रत/, '$1' + PCH_PRADOSH_WD[dow] + ' प्रदोष व्रत');
      const plainKey = String(h.key).indexOf('#') < 0 && String(h.key).indexOf('@') < 0;
      if (plainKey && h.snap && h.snap.pakshaShort === 'कृष्ण' && h.snap.tithiNum === 15 && dow === 1) text += ', सोमवती अमावस्या';
      // वैकुंठ एकादशी (South India): the Shukla Ekadashi that falls while the Sun is in sidereal धनु (Dhanurmasa) — usually Mokshada or Pausha Putrada
      if (plainKey && h.snap && h.snap.pakshaShort === 'शुक्ल' && h.snap.tithiNum === 11 && h.snap.sun !== undefined && getSuryaRashi(h.snap.sun, h.snap.jd) === 'धनु') text += ', वैकुंठ एकादशी';
      // lead name: festivals (0) first, then named vrats (1), then monthly minor vrats (2)
      const tn = h.snap && h.snap.tithiNum;
      const pri = h.pri !== undefined ? h.pri
        : ((VRAT_TYOHAR_MAP[h.key] || PCH_VRAT_EXTRA[h.key]) && tn !== 11 ? 0 : ((tn === 11 || tn === 15 || tn === 4) ? 1 : 2));
      if (byDate[dateKey].leadPri === undefined || pri < byDate[dateKey].leadPri) {
        byDate[dateKey].leadPri = pri;
        byDate[dateKey].masa = h.snap.masa; byDate[dateKey].paksha = h.snap.pakshaShort; byDate[dateKey].tithi = pchVratTithiName(h);
      }
      byDate[dateKey].labels.push(text);
      byDate[dateKey].pris.push(pri);
      const w = pchVratWindowFor(h, y, m, baseDay, tz);
      if (w) byDate[dateKey].windows.push({ name: text.split(', ')[0], kind: w.kind, start: toDate(w.start), end: w.end ? toDate(w.end) : null });
      if (plainKey && h.snap && h.snap.tithiNum === 11 && h.ref !== undefined) pchAddEkadashiWindows(byDate[dateKey], text.split(', ')[0], h.ref, civil, tz);
      // Tithi Begins / Ends of the observance's own tithi (the instant the day-rule used, else local sunrise)
      pchAddTithi(byDate[dateKey], text.split(', ')[0], (h.snap && h.snap.jd !== undefined) ? h.snap.jd : (h.ref !== undefined ? h.ref : pchSunriseJDOn(civil, tz)));
    });

    // Solar Sankranti — Sun entering sidereal मकर or कर्क rashi. Found via
    // precise bisection of the exact crossing instant (rather than a fixed
    // 06:00 daily sample), then attributed to whichever local calendar date
    // that instant actually falls on, then shifted by the Panchang
    // sunrise/sunset rule in pchSankrantiObservedDay (मकर after sunset ->
    // next day; कर्क before sunrise -> previous day).
    const jdRangeStart = julianDay(new Date(Date.UTC(y, m, baseDay, 6, 0, 0) - tz * 60000)) - 1;
    const jdRangeEnd = jdRangeStart + daysAhead + 2;
    const rangeStartUTC = Date.UTC(y, m, baseDay);
    const inRange = function (utcMidnight) { const n = Math.round((utcMidnight - rangeStartUTC) / 86400000); return n >= 0 && n <= daysAhead; };
    const entryFor = function (civil) {              // civil = UTC midnight of the local date
      const dk = civil.getUTCFullYear() + '-' + civil.getUTCMonth() + '-' + civil.getUTCDate();
      if (!byDate[dk]) {
        const sr = pchApproxSunriseSetMin(civil.getUTCFullYear(), civil.getUTCMonth(), civil.getUTCDate(), tz);
        const sn = pchPanchangSnapshotAt(julianDay(new Date(civil.getTime() + (sr.rise - tz) * 60000)));
        byDate[dk] = { dateObj: civil, labels: [], pris: [], windows: [], masa: sn.masa, paksha: sn.pakshaShort, tithi: sn.tithi.name };
      }
      return byDate[dk];
    };
    PCH_SANKRANTI.forEach(function (entry) {
      const rashi = entry[0], label = entry[1];
      const spri = (rashi === 'मकर' || rashi === 'मेष') ? -1 : 1;
      const seen = {};
      pchSankrantiCrossings(rashi, jdRangeStart, jdRangeEnd).forEach(function (hi) {
        const crossLocal = new Date(toDate(hi).getTime() + tz * 60000);
        const yr = crossLocal.getUTCFullYear();
        if (seen[yr]) return;
        seen[yr] = true;
        const obs = pchSankrantiObservedDay(hi, rashi, tz);   // मकर after sunset -> next day; कर्क before sunrise -> previous day
        const dateOnly = new Date(Date.UTC(obs.y, obs.m, obs.d));
        if (!inRange(dateOnly.getTime())) return;
        const e = entryFor(dateOnly);
        e.labels.push(label); e.pris.push(spri); pchAddTithi(e, label.split(', ')[0].replace(/\s*\(.*$/, ''), pchSunriseJDOn(dateOnly, tz));
        e.windows.push({ name: label.split(', ')[0].replace(/\s*\(.*$/, ''), kind: 'संक्रमण', start: toDate(hi), end: null });
        if (rashi === 'मकर') {                                 // Lohri / Bhogi Pongal the day before, Mattu Pongal the day after
          [[-1, 'लोहड़ी, भोगी पोंगल'], [1, 'मट्टू पोंगल']].forEach(function (dv) {
            const c = new Date(Date.UTC(obs.y, obs.m, obs.d + dv[0]));
            if (!inRange(c.getTime())) return;
            const e2 = entryFor(c); e2.labels.push(dv[1]); e2.pris.push(0); pchAddTithi(e2, dv[1].split(', ')[0], pchSunriseJDOn(c, tz));
          });
        }
      });
    });
    // Fixed civil-date observances
    for (let d = 0; d <= daysAhead; d++) {
      const c = new Date(Date.UTC(y, m, baseDay + d));
      PCH_FIXED_DAYS.forEach(function (f) {
        if (c.getUTCMonth() + 1 === f[0] && c.getUTCDate() === f[1]) { const e = entryFor(c); e.labels.push(f[2]); e.pris.push(0); }   // civil-date event: no Tithi line of its own (shown only if a tithi-based event shares the day)
      });
    }
    // Nanakshahi New Year (1 Chet) — its own calendar, NOT the Hindu panchang. Date per year from
    // PCH_NANAKSHAHI; years not listed fall back to the Nanakshahi default (14 March) and are Provisional.
    for (let d = 0; d <= daysAhead; d++) {
      const c = new Date(Date.UTC(y, m, baseDay + d));
      const ny = pchNanakshahiDate(c.getUTCFullYear());
      if (c.getUTCMonth() + 1 === ny[0] && c.getUTCDate() === ny[1]) {
        const e = entryFor(c); e.labels.push('नानकशाही नववर्ष संवत ' + (c.getUTCFullYear() - 1468) + ' (सिख)'); e.pris.push(0);   // own calendar: no Tithi line of its own
      }
    }
    // श्रावण सोमवार / मंगला गौरी व्रत — every Monday / Tuesday of (Purnimant) Shravan, numbered within the month.
    // The month is read at local sunrise of each day, the same way the rest of the list reads it.
    const shravanAt = function (c) {
      const sr = pchApproxSunriseSetMin(c.getUTCFullYear(), c.getUTCMonth(), c.getUTCDate(), tz);
      return pchPanchangSnapshotAt(julianDay(new Date(c.getTime() + (sr.rise - tz) * 60000))).masa === 'श्रावण';
    };
    for (let d = 0; d <= daysAhead; d++) {
      const c = new Date(Date.UTC(y, m, baseDay + d)), dow = c.getUTCDay();
      if ((dow !== 1 && dow !== 2) || !shravanAt(c)) continue;
      let n = 1;
      for (let k = 7; k <= 35 && shravanAt(new Date(c.getTime() - k * 86400000)); k += 7) n++;
      const ord = ['पहला', 'दूसरा', 'तीसरा', 'चौथा', 'पाँचवाँ', 'छठा'][n - 1] || (n + 'वाँ');
      const name = dow === 1 ? 'श्रावण सोमवार व्रत' : 'मंगला गौरी व्रत';
      const e = entryFor(c); e.labels.push(name + ' (' + ord + ')'); e.pris.push(1);
      if (!(e.tithis && e.tithis.length)) pchAddTithi(e, name, pchSunriseJDOn(c, tz));   // weekday vrat: the day's tithi only if no other event shows one
    }
    // लठमार होली, नंदगाँव — always the day after Barsana's (a short Dashami can otherwise land on the same civil day).
    Object.keys(byDate).forEach(function (k) {
      const e0 = byDate[k];
      if (!e0.labels.some(function (t) { return t.indexOf('लठमार होली (बरसाना') >= 0; })) return;
      const c = new Date(e0.dateObj.getTime() + 86400000);
      if (!inRange(c.getTime())) return;
      const e = entryFor(c); e.labels.push('लठमार होली (नंदगाँव, मथुरा)'); e.pris.push(0); pchAddTithi(e, 'लठमार होली (नंदगाँव)', pchSunriseJDOn(c, tz));
    });
    // सिंहस्थ कुंभ (Nashik–Trimbakeshwar) — Amrit Snan dates as announced by the Maharashtra government (hand-entered).
    PCH_KUMBH_SNAN.forEach(function (k) {
      const c = new Date(Date.UTC(k[0], k[1] - 1, k[2]));
      if (!inRange(c.getTime())) return;
      const e = entryFor(c); e.labels.push(k[3]); e.pris.push(0); pchAddTithi(e, 'सिंहस्थ कुंभ', pchSunriseJDOn(c, tz));
    });
    // Eclipses — civil date of the greatest-eclipse instant in the user's own time zone
    PCH_ECLIPSES.forEach(function (ec) {
      const t = new Date(ec[0]);
      const l = new Date(t.getTime() + tz * 60000);
      const c = new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate()));
      if (!inRange(c.getTime())) return;
      const e = entryFor(c);
      const vis = pchEclipseVisibleHere(ec, t, tz);
      const where = (PCH.name === 'वर्तमान GPS स्थान' ? PCH.place : PCH.name) || 'यहाँ';          // selected place's name (manual or GPS)
      const ecLabel = vis === null ? ec[1]
        : (/\)\s*$/.test(ec[1]) ? ec[1].replace(/\)\s*$/, ' · ' + (vis ? where + ' से दिखेगा' : where + ' से नहीं दिखेगा') + ')')
          : ec[1] + ' (' + (vis ? where + ' से दिखेगा' : where + ' से नहीं दिखेगा') + ')');
      e.labels.push(ecLabel); e.pris.push(1); (function () {                                   // an eclipse always sits on Amavasya (solar) / Purnima (lunar); nudge off a few-minute engine offset
        const want = ec[1].indexOf('सूर्य') === 0 ? 29 : 14, j0 = julianDay(t);
        let jj = j0;
        for (let k = 0; k <= 12 && tithiIndexAt(jj) !== want; k++) jj = j0 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 10 / 1440;
        pchAddTithi(e, ec[1].replace(/\s*\(.*$/, ''), tithiIndexAt(jj) === want ? jj : j0);
      })();
      e.windows.push({ name: ec[1].replace(/\s*\(.*$/, ''), kind: 'ग्रहण मध्य', start: t, end: null });
    });

    const events = Object.keys(byDate).map(function (k) {
      const e = byDate[k];
      // Maha Shivratri day: the monthly Shivratri is the same observance — show only Mahashivratri.
      if (e.labels.some(function (t) { return t.indexOf(PCH_SHIVRATRI_NAME[PCH_ID_MAHA_SHIVRATRI]) >= 0; })) {
        for (let i = e.labels.length - 1; i >= 0; i--) if (e.labels[i].indexOf(PCH_SHIVRATRI_NAME[PCH_ID_MASIK_SHIVRATRI]) >= 0) { e.labels.splice(i, 1); e.pris.splice(i, 1); }
      }
      const order = e.labels.map(function (t, i) { return i; }).sort(function (a, b) { return (e.pris[a] - e.pris[b]) || (a - b); });
      return { dateObj: e.dateObj, label: order.map(function (i) { return e.labels[i]; }).join(', '), masa: e.masa, paksha: e.paksha, tithi: e.tithi, windows: e.windows, tithis: (function () {
        const seen = {}, out = [];
        (e.tithis || []).forEach(function (t) { const k = +t.start; if (seen[k]) { seen[k].of.push(t.of); } else { t.of = [t.of]; seen[k] = t; out.push(t); } });
        return out;
      })() };
    });
    events.sort((a, b) => a.dateObj - b.dateObj);
    return events;
  }

  // Nanakshahi 1 Chet per CE year: [month, day, verified]. verified=true only when confirmed from the
  // SGPC jantri; anything else (incl. years not listed → default 14 March) is shown as Provisional.
  // To update: add/replace a row once SGPC publishes the jantri for that year.
  const PCH_NANAKSHAHI = { 2026: [3, 14, true], 2027: [3, 14, false] };
  function pchNanakshahiDate(year) { return PCH_NANAKSHAHI[year] || [3, 14, false]; }

  // Details shown when a New-Year event is clicked (single source: matched on the event label).
  const PCH_NEWYEAR_INFO = [
    { key: 'हिंदू नववर्ष', religion: 'हिंदू', cal: 'विक्रम संवत / हिंदू पंचांग', tithi: 'चैत्र शुक्ल प्रतिपदा', yr: function (y) { return 'विक्रम संवत ' + (y + 57); } },
    { key: 'जैन नववर्ष', religion: 'जैन', cal: 'जैन कैलेंडर (वीर निर्वाण संवत)', tithi: 'कार्तिक शुक्ल प्रतिपदा (दीपावली के अगले दिन)', yr: function (y) { return 'वीर निर्वाण संवत ' + (y + 527); } },
    { key: 'चेटीचंड (सिंधी नववर्ष)', religion: 'सिंधी समुदाय', cal: 'सिंधी पंचांग', tithi: 'चैत्र शुक्ल द्वितीया (दूज)', yr: function (y) { return 'विक्रम संवत ' + (y + 57); } },
    { key: 'नानकशाही नववर्ष', religion: 'सिख', cal: 'नानकशाही कैलेंडर', tithi: '1 चेत (1 Chet)', yr: function (y) { return 'नानकशाही संवत ' + (y - 1468); }, nanak: true }
  ];
  function pchNewYearDetails(ev) {
    const info = PCH_NEWYEAR_INFO.filter(function (i) { return ev.label.indexOf(i.key) >= 0; })[0];
    if (!info) return null;
    const d = ev.dateObj, y = d.getUTCFullYear();
    const rows = [['धर्म / समुदाय', info.religion], ['कैलेंडर', info.cal], ['धार्मिक तिथि', info.tithi],
      ['अंग्रेज़ी तारीख', d.getUTCDate() + ' ' + MONTH_NAMES_HI[d.getUTCMonth()] + ' ' + y + ' (' + WEEKDAY_NAMES[d.getUTCDay()] + ')'], ['संवत', info.yr(y)]];
    let note = '';
    if (info.nanak) {
      const ok = pchNanakshahiDate(y)[2];
      note = ok ? 'SGPC नानकशाही जंतरी के अनुसार।' : 'Provisional — इस वर्ष की SGPC जंतरी से सत्यापन बाकी है; 14 मार्च (1 चेत) का मानक नानकशाही नियम लिया गया है।';
    }
    return '<div class="vrat-meta"><div class="vrat-meta-title">' + info.key + '</div>' + rows.map(function (r) { return '<div><b>' + r[0] + ':</b> ' + r[1] + '</div>'; }).join('')
      + (note ? '<div class="vrat-meta-note">' + note + '</div>' : '') + '</div>';
  }

  // "प्रदोष काल: 5:42 PM – 8:06 PM" lines for an event; endpoints on another civil day get a date prefix.
  function pchVratWinHTML(ev) {
    // plain 'तिथि' span windows are shown by the separate Tithi Begins/Ends line (pchVratTithiHTML); keep only the special kaals here,
    // and drop exact duplicates (two names on one day sharing the same kaal).
    const seenW = {};
    const wins = (ev.windows || []).filter(function (w) {
      if (!w || w.kind === 'तिथि') return false;
      const k = w.kind + '|' + +w.start + '|' + (w.end ? +w.end : '');
      if (seenW[k]) return false;
      return (seenW[k] = true);
    });
    if (!wins.length) return '';
    const tz = (PCH && PCH.tzOffsetMin) || 330, civil = ev.dateObj;
    const loc = function (date) { return new Date(date.getTime() + tz * 60000); };
    const sameDay = function (a, b) { return a.getUTCDate() === b.getUTCDate() && a.getUTCMonth() === b.getUTCMonth(); };
    const hm = function (l) { const h = l.getUTCHours(); return ((h % 12) || 12) + ':' + pad2(l.getUTCMinutes()) + (h >= 12 ? ' PM' : ' AM'); };
    const dm = function (l) { return l.getUTCDate() + ' ' + MONTH_NAMES_HI[l.getUTCMonth()].slice(0, 3) + ' '; };
    // start gets a date only if it is not on the festival's own day; end only if it is not on the start's day
    const text = function (w) {
      const a = loc(w.start);
      let t = (sameDay(a, civil) ? '' : dm(a)) + hm(a);
      if (w.end) { const b = loc(w.end); t += ' – ' + (sameDay(b, a) ? '' : dm(b)) + hm(b); }
      return t;
    };
    return wins.map(function (w) {
      const who = wins.length > 1 ? w.name.replace(/\s*\([^)]*\)/g, '') + ' · ' : '';
      return '<div class="vrat-win"><span class="vrat-win-ico" aria-hidden="true">⏱</span><span>' + who + w.kind + ': ' + text(w) + '</span></div>';
    }).join('');
  }

  // Short tithi for the brackets after event names: "शु. द्वा.", "कृ. च."; पूर्णिमा / अमावस्या need no paksha ("पू.", "अमा.").
  const PCH_TITHI_SHORT = ['प्र.','द्वि.','तृ.','च.','पं.','ष.','स.','अ.','न.','द.','ए.','द्वा.','त्र.','चतु.'];
  function pchTithiShort(idx) {
    if (idx === 14) return 'पू.';
    if (idx === 29) return 'अमा.';
    return (idx < 15 ? 'शु. ' : 'कृ. ') + PCH_TITHI_SHORT[idx % 15];
  }

  // "20 दिस 8:15 PM - 21 दिस 5:36 PM" (tithi begins - tithi ends) — base tithi span, shown apart from the special kaals above.
  function pchVratTithiHTML(ev) {
    const ts = ev.tithis || [];
    if (!ts.length) return '';
    const tz = (PCH && PCH.tzOffsetMin) || 330;
    const fmt = function (date) {
      const l = new Date(date.getTime() + tz * 60000), h = l.getUTCHours();
      return l.getUTCDate() + ' ' + MONTH_NAMES_HI[l.getUTCMonth()].slice(0, 3) + ' ' + ((h % 12) || 12) + ':' + pad2(l.getUTCMinutes()) + (h >= 12 ? ' PM' : ' AM');
    };
    return ts.map(function (t) {
      const who = ts.length > 1 ? t.of.join(', ') + ' (' + pchTithiShort(t.idx) + ') · ' : '';
      return '<div class="vrat-tithi"><span class="vrat-tithi-ico" aria-hidden="true">☾</span><span>' + who
        + 'तिथि: ' + fmt(t.start) + ' - ' + fmt(t.end) + '</span></div>';
    }).join('');
  }

  // Tag for a Vrat/Tyohar or holiday item:
  //   "अभी" – the viewed instant (selected date/time, else live now) lies inside one of the event's time windows
  //           (e.g. प्रदोष काल, निशीथ काल, दहन मुहूर्त);
  //   "आज"  – the event is on the viewed civil date but its window has not started / has ended, or it has no
  //           window (all-day holidays, single-instant events such as Sankranti or moonrise).
  // ev.dateObj = UTC midnight of the event's local civil date.
  function pchEvTag(ev) {
    const tz = (PCH && PCH.tzOffsetMin) || 330;
    const now = (PCH && PCH.customDateTime) ? PCH.customDateTime : new Date();
    const l = new Date(now.getTime() + tz * 60000);
    const d = ev.dateObj;
    if (d.getUTCFullYear() !== l.getUTCFullYear() || d.getUTCMonth() !== l.getUTCMonth() || d.getUTCDate() !== l.getUTCDate()) return '';
    const live = (ev.windows || []).some(function (w) { return w && w.end && now >= w.start && now < w.end; });
    return pchLivePill(live ? 'अभी' : 'आज', '');
  }

  // Fairs and regional observances: place + a short note, shown when the item is tapped (same panel as New Year).
  // key = text matched in the item's label; one item can carry several (e.g. Kartik Purnima's three fairs).
  const PCH_EVENT_INFO = [
    { key: 'पुष्कर मेला', title: 'पुष्कर मेला', place: 'पुष्कर, अजमेर (राजस्थान)', note: 'कार्तिक शुक्ल एकादशी से कार्तिक पूर्णिमा तक चलने वाला मेला। पूर्णिमा पर पुष्कर सरोवर का स्नान सबसे प्रमुख है; ब्रह्मा मंदिर के दर्शन और साथ में ऊँट व पशु मेला भी लगता है।' },
    { key: 'सोनपुर मेला', title: 'सोनपुर (हरिहर क्षेत्र) मेला', place: 'सोनपुर, सारण (बिहार) — गंगा-गंडक संगम', note: 'कार्तिक पूर्णिमा के स्नान से शुरू होकर लगभग एक माह चलता है। हरिहरनाथ मंदिर के दर्शन होते हैं; यह एशिया के सबसे बड़े पशु मेलों में गिना जाता है।' },
    { key: 'गढ़मुक्तेश्वर', title: 'गढ़मुक्तेश्वर गंगा मेला', place: 'गढ़मुक्तेश्वर, हापुड़ (उत्तर प्रदेश) — गंगा तट', note: 'कार्तिक पूर्णिमा पर गंगा स्नान का बड़ा मेला; इससे पहले के कुछ दिनों में श्रद्धालु गंगा तट पर डेरा डालते हैं और दीपदान करते हैं।' },
    { key: 'गंगासागर मेला', title: 'गंगासागर मेला', place: 'सागर द्वीप, दक्षिण 24 परगना (पश्चिम बंगाल) — गंगा और बंगाल की खाड़ी का संगम', note: 'मकर संक्रांति पर संगम में स्नान और कपिल मुनि आश्रम के दर्शन होते हैं। कुंभ के बाद देश के सबसे बड़े स्नान-मेलों में से एक।' },
    { key: 'माघ मेला', title: 'माघ मेला', place: 'त्रिवेणी संगम, प्रयागराज (उत्तर प्रदेश)', note: 'पौष पूर्णिमा से महाशिवरात्रि तक चलता है; इस अवधि में श्रद्धालु संगम तट पर कल्पवास करते हैं। मुख्य स्नान: मकर संक्रांति, मौनी अमावस्या, वसंत पंचमी और माघी पूर्णिमा।' },
    { key: 'बाणेश्वर मेला', title: 'बाणेश्वर मेला', place: 'बाणेश्वर धाम, डूँगरपुर (राजस्थान) — सोम, माही व जाखम नदियों का संगम', note: 'माघ शुक्ल एकादशी से माघ पूर्णिमा तक; पूर्णिमा मुख्य दिन है। भील व अन्य आदिवासी समुदायों का सबसे बड़ा मेला, संगम स्नान और बाणेश्वर महादेव की पूजा।' },
    { key: 'खाटू श्याम', title: 'खाटू श्याम लक्खी मेला', place: 'खाटू, सीकर (राजस्थान)', note: 'फाल्गुन शुक्ल पक्ष में कई दिन चलता है; एकादशी मुख्य दिन है। श्रद्धालु निशान लेकर पैदल यात्रा करते हैं और बाबा श्याम के दर्शन करते हैं।' },
    { key: 'रामदेवरा मेला', title: 'रामदेवरा मेला', place: 'रामदेवरा (रुणिचा), जैसलमेर (राजस्थान)', note: 'भाद्रपद शुक्ल द्वितीया (बाबा रामदेव जयंती) से एकादशी तक। बाबा रामदेव की समाधि के दर्शन के लिए लाखों पदयात्री आते हैं; सभी समुदायों में पूजनीय लोकदेवता।' },
    { key: 'तेजा दशमी', title: 'तेजा दशमी', place: 'राजस्थान (मुख्य मेले: खरनाल व परबतसर, नागौर)', note: 'लोकदेवता वीर तेजाजी की पूजा का दिन। गाँव-गाँव तेजाजी के थान पर मेले लगते हैं; सर्पदंश से रक्षा की मान्यता है।' },
    { key: 'कैला देवी', title: 'कैला देवी लक्खी मेला', place: 'कैला देवी मंदिर, करौली (राजस्थान)', note: 'चैत्र नवरात्रि में लगने वाला बड़ा मेला; अष्टमी मुख्य दिन है। श्रद्धालु दूर-दूर से पैदल आते हैं और लांगुरिया गीत गाते हैं।' },
    { key: 'लठमार होली (बरसाना', title: 'लठमार होली — बरसाना', place: 'बरसाना, मथुरा (उत्तर प्रदेश)', note: 'नंदगाँव के पुरुष बरसाना आते हैं और वहाँ की महिलाएँ लाठियों से उनका स्वागत करती हैं; पुरुष ढाल से बचाव करते हैं। अगले दिन यही उत्सव नंदगाँव में होता है।' },
    { key: 'लठमार होली (नंदगाँव', title: 'लठमार होली — नंदगाँव', place: 'नंदगाँव, मथुरा (उत्तर प्रदेश)', note: 'बरसाना की लठमार होली के अगले दिन; अब बरसाना के पुरुष नंदगाँव आते हैं और नंदगाँव की महिलाएँ लाठियों से होली खेलती हैं।' },
    { key: 'काली पूजा', title: 'काली पूजा', place: 'पश्चिम बंगाल, ओडिशा, असम, त्रिपुरा', note: 'कार्तिक अमावस्या की रात (निशीथ काल) में माँ काली की पूजा। प्रायः दीपावली वाले दिन ही होती है; जिस वर्ष अमावस्या निशीथ में अगले दिन पड़े, स्थानीय पंचांग से मिलान करें।' },
    { key: 'स्नान पूर्णिमा', title: 'देव स्नान पूर्णिमा', place: 'श्री जगन्नाथ मंदिर, पुरी (ओडिशा)', note: 'भगवान जगन्नाथ, बलभद्र व सुभद्रा को स्नान मंडप पर 108 घड़ों के जल से स्नान कराया जाता है। इसके बाद लगभग 15 दिन अनवसर (दर्शन बंद) रहता है, फिर रथ यात्रा होती है।' },
    { key: 'बतुकम्मा प्रारंभ', title: 'बतुकम्मा', place: 'तेलंगाना', note: 'महालया अमावस्या से दुर्गाष्टमी तक नौ दिन का पुष्प-उत्सव। महिलाएँ मौसमी फूलों से शंकु के आकार का बतुकम्मा सजाती हैं, गोल घेरे में गीत गाती हैं और अंत में उसे जल में प्रवाहित करती हैं।' },
    { key: 'सद्दुला बतुकम्मा', title: 'सद्दुला बतुकम्मा', place: 'तेलंगाना', note: 'बतुकम्मा उत्सव का अंतिम और सबसे बड़ा दिन (दुर्गाष्टमी)। सबसे बड़ा बतुकम्मा सजाकर जल में प्रवाहित किया जाता है।' },
    { key: 'सिंहस्थ कुंभ', title: 'सिंहस्थ कुंभ 2027', place: 'रामकुंड, नासिक व कुशावर्त कुंड, त्र्यंबकेश्वर (महाराष्ट्र) — गोदावरी तट', note: 'गुरु के सिंह राशि में होने पर हर 12 वर्ष में होता है। 31 अक्टूबर 2026 को ध्वजारोहण से शुरू होकर 24 जुलाई 2028 तक; अमृत स्नान 2 अगस्त, 31 अगस्त और 11 सितंबर 2027 (त्र्यंबकेश्वर में तृतीय स्नान 12 सितंबर) — महाराष्ट्र सरकार की घोषित तिथियाँ।' },
    { key: 'श्रावण सोमवार', title: 'श्रावण सोमवार व्रत', place: 'पूरे भारत में', note: 'श्रावण मास के हर सोमवार भगवान शिव का व्रत, जलाभिषेक व पूजा। यहाँ पूर्णिमांत (उत्तर भारतीय) श्रावण माना गया है; अमांत पद्धति वाले क्षेत्रों (महाराष्ट्र, गुजरात, दक्षिण भारत) में श्रावण लगभग 15 दिन बाद शुरू होता है।' },
    { key: 'मंगला गौरी', title: 'मंगला गौरी व्रत', place: 'पूरे भारत में', note: 'श्रावण मास के हर मंगलवार माँ पार्वती (मंगला गौरी) की पूजा, अखंड सौभाग्य की कामना से। परंपरा से नवविवाहित स्त्रियाँ विवाह के पहले पाँच वर्ष यह व्रत करती हैं।' },
    { key: 'वैकुंठ एकादशी', title: 'वैकुंठ एकादशी', place: 'दक्षिण भारत (तिरुपति, श्रीरंगम आदि वैष्णव मंदिर)', note: 'धनु सौर मास (धनुर्मास) की शुक्ल एकादशी। मंदिरों में वैकुंठ द्वार (स्वर्ग वासल) खोला जाता है और दर्शन होते हैं; प्रायः यही दिन मोक्षदा या पौष पुत्रदा एकादशी होता है।' }
  ];
  function pchEventDetails(ev) {
    const hits = PCH_EVENT_INFO.filter(function (i) { return ev.label.indexOf(i.key) >= 0; });
    if (!hits.length) return '';
    return hits.map(function (i) {
      return '<div class="vrat-meta"><div class="vrat-meta-title">' + i.title + '</div>'   // always named: the item can carry several events
        + '<div><b>स्थान:</b> ' + i.place + '</div><div><b>विवरण:</b> ' + i.note + '</div></div>';
    }).join('');
  }

  // noWin = true: the Panchang-page card omits the काल / समय line (the full Vrat-Tyohar list page keeps it).
  function pchVratItemHTML(ev, noWin) {
    const d = ev.dateObj;
    const dayNum = d.getUTCDate();
    const monthShort = MONTH_NAMES_HI[d.getUTCMonth()].slice(0, 3);
    const weekday = WEEKDAY_NAMES[d.getUTCDay()];
    // Home card (noWin): a short preview, so no "विवरण देखें" line and no tap-to-open details; the full page keeps them.
    const meta = noWin === true ? null : (((pchNewYearDetails(ev) || '') + pchEventDetails(ev)) || null);
    return '<div class="vrat-item' + (meta ? ' vrat-has-meta' : '') + '" data-day="' + dayNum + '"' + (meta ? ' tabindex="0" role="button" aria-expanded="false"' : '') + '>'
      + '<div class="vrat-date-badge"><span class="vrat-date-num">' + dayNum + '</span><span class="vrat-date-mon">' + monthShort + '</span></div>'
      + '<div class="vrat-info"><div class="vrat-head"><div class="vrat-name">' + ev.label + pchEvTag(ev) + '</div>'
      + '<div class="vrat-sub">' + weekday + ' · ' + ev.masa + ' ' + ev.paksha + ' पक्ष' + (ev.tithi ? ' · ' + ev.tithi : '') + '</div></div>' + (noWin === true ? '' : pchVratTithiHTML(ev) + pchVratWinHTML(ev)) + (meta ? '<div class="vrat-more" aria-hidden="true"><span class="vm-show">विवरण देखें ▾</span><span class="vm-hide">विवरण छिपाएँ ▴</span></div><div class="vrat-meta-wrap"><div class="vrat-meta-inner">' + meta + '</div></div>' : '') + '</div>'
      + '</div>';
  }

  // Vrat/Tyohar and holiday lists run up to this date (inclusive); after it they
  // fall back to the end of the current year. It tracks how far the hand-entered
  // HOL_* tables further down (India Post, Islamic, state festivals) reach —
  // add the next year's rows to those tables BEFORE moving this date, or the
  // later part of the list will silently be missing those holidays.
  // Calendar / Vrat-Tyohar / Public-Holiday lists always cover a rolling window:
  // the current month + the next two months (last day of month+2 is the end).
  function pchWindowEndUTC(y, m) { return Date.UTC(y, m + 3, 0); }
  function pchVratDaysAhead(localNow) {
    const todayUtc = Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate());
    const endUtc = pchWindowEndUTC(localNow.getUTCFullYear(), localNow.getUTCMonth());
    return Math.max(1, Math.round((endUtc - todayUtc) / 86400000));
  }

  // Click / Enter on a New-Year item toggles its details panel (works in every list that uses pchVratItemHTML).
  document.addEventListener('click', function (e) {
    const it = e.target.closest && e.target.closest('.vrat-has-meta');
    if (!it) return;
    const open = it.classList.toggle('open');
    it.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('vrat-has-meta')) { e.preventDefault(); e.target.click(); }
  });

  let PCH_VRAT_EVENTS = [];
  let pchVratRenderedKey = null;   // see the cache check in pchRunCalculation

  window.pchRenderVratTyohar = function pchRenderVratTyohar() {
    const tz = (PCH && PCH.tzOffsetMin) || 330;
    const nowBase = (PCH && PCH.customDateTime) ? PCH.customDateTime.getTime() : Date.now();
    const localNow = new Date(nowBase + tz * 60000);
    const daysAhead = Math.max(45, pchVratDaysAhead(localNow)); // always enough runway for at least 5 upcoming events
    PCH_VRAT_EVENTS = pchBuildVratTyoharList(daysAhead);
    const listEl = document.getElementById('pch-vrat-list');
    if (!listEl) return;
    const upcoming = PCH_VRAT_EVENTS.slice(0, 3);
    listEl.innerHTML = upcoming.length
      ? upcoming.map(function (ev) { return pchVratItemHTML(ev, true); }).join('')
      : '<div style="padding:10px 2px; color:var(--ink-soft); font-size:13px;">कोई आगामी व्रत-त्योहार नहीं मिला।</div>';
  };

  // Full list shows ONE calendar month at a time (1st .. last day), starting with the
  // current month. Navigation bounds are the same as the calendar's.
  const pchVratMon = { y: 0, m: 0, swipeBound: false };

  const pchVratMonthMemo = {};
  function pchVratMonthEventsCached(y, m) {
    const now = (PCH && PCH.customDateTime) || new Date(), tz = (PCH && PCH.tzOffsetMin) || 330;
    const key = y + '-' + m + '|' + PCH.lat + ',' + PCH.lon + '|' + (PCH.state || '') + '|' + tz + '|' + new Date(now.getTime() + tz * 60000).toISOString().slice(0, 10);
    if (!pchVratMonthMemo[key]) pchVratMonthMemo[key] = pchVratMonthEvents(y, m);
    return pchVratMonthMemo[key].map(function (ev) { return Object.assign({}, ev); });   // fresh copies: callers may add fields
  }
  function pchVratMonthEvents(y, m) {
    const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const prev = new Date(Date.UTC(y, m, 0));   // start one day early, same as the calendar's builder
    return pchBuildVratTyoharList(dim + 1, { y: prev.getUTCFullYear(), m: prev.getUTCMonth(), d: prev.getUTCDate() })
      .filter(function (ev) { return ev.dateObj.getUTCFullYear() === y && ev.dateObj.getUTCMonth() === m; });
  }

  function pchRenderVratTyoharFull(dir) {
    const listEl = document.getElementById('vrat-full-list');
    if (!listEl) return;
    const y = pchVratMon.y, m = pchVratMon.m;
    const events = pchVratMonthEventsCached(y, m);
    const titleEl = document.getElementById('vrat-month-title');
    if (titleEl) titleEl.textContent = MONTH_NAMES_HI[m] + ' ' + y;
    const prevB = document.getElementById('vrat-month-prev'), nextB = document.getElementById('vrat-month-next');
    if (prevB) prevB.disabled = Date.UTC(y, m, 1) <= pchCalMinUTC();
    if (nextB) nextB.disabled = Date.UTC(y, m + 1, 1) > pchCalMaxUTC();
    listEl.innerHTML = events.length
      ? events.map(function (ev) { return pchVratItemHTML(ev); }).join('')
      : '<div style="padding:10px 2px; color:var(--ink-soft); font-size:13px;">इस माह कोई व्रत-त्योहार नहीं मिला।</div>';
    if (dir) {
      listEl.classList.remove('pch-cal-in-next', 'pch-cal-in-prev');
      void listEl.offsetWidth;
      listEl.classList.add(dir > 0 ? 'pch-cal-in-next' : 'pch-cal-in-prev');
    }
  }

  window.pchVratNav = function (dir) {
    let y = pchVratMon.y, m = pchVratMon.m + dir;
    if (m < 0) { m = 11; y--; } else if (m > 11) { m = 0; y++; }
    if (Date.UTC(y, m + 1, 0) < pchCalMinUTC() || Date.UTC(y, m, 1) > pchCalMaxUTC()) return;
    pchVratMon.y = y; pchVratMon.m = m;
    pchRenderVratTyoharFull(dir);
  };

  // Swipe left → next month, right → previous (same gesture rules as the calendar).
  function pchVratBindSwipe() {
    return;   // replaced by the finger-following carousel (spSwipeSetup 'vrat', end of file)
    if (pchVratMon.swipeBound) return;
    const el = document.getElementById('page-vrattyohar');
    if (!el) return;
    pchVratMon.swipeBound = true;
    let sx = 0, sy = 0, st = 0;
    el.addEventListener('touchstart', function (e) { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); }, { passive: true });
    el.addEventListener('touchend', function (e) {
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - st < 700) window.pchVratNav(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  const HOL_STATE_CODE_MAP = {
    'andhra pradesh': 'AP', 'arunachal pradesh': 'AR', 'assam': 'AS', 'bihar': 'BR',
    'chhattisgarh': 'CG', 'goa': 'GA', 'gujarat': 'GJ', 'haryana': 'HR',
    'himachal pradesh': 'HP', 'jharkhand': 'JH', 'karnataka': 'KA', 'kerala': 'KL',
    'madhya pradesh': 'MP', 'maharashtra': 'MH', 'manipur': 'MN', 'meghalaya': 'ML',
    'mizoram': 'MZ', 'nagaland': 'NL', 'odisha': 'OD', 'orissa': 'OD', 'punjab': 'PB',
    'rajasthan': 'RJ', 'sikkim': 'SK', 'tamil nadu': 'TN', 'telangana': 'TG',
    'tripura': 'TR', 'uttar pradesh': 'UP', 'uttarakhand': 'UK', 'west bengal': 'WB',
    'andaman and nicobar islands': 'AN', 'chandigarh': 'CH',
    'dadra and nagar haveli and daman and diu': 'DN', 'delhi': 'DL', 'nct of delhi': 'DL',
    'national capital territory of delhi': 'DL', 'nct': 'DL', 'andaman & nicobar islands': 'AN', 'andaman and nicobar': 'AN', 'dadra and nagar haveli': 'DN', 'daman and diu': 'DN', 'jammu & kashmir': 'JK', 'uttaranchal': 'UK',
    'jammu and kashmir': 'JK', 'ladakh': 'LA', 'lakshadweep': 'LD', 'puducherry': 'PY'
  };
  function pchStateCode(stateName) {
    if (!stateName) return '';
    const code = HOL_STATE_CODE_MAP[String(stateName).trim().toLowerCase()];
    return code || '';
  }

  window.showVratTyoharFull = function showVratTyoharFull() {
    const t = pchSelMonthInRange();
    pchVratMon.y = t.y; pchVratMon.m = t.m;     // open on the selected date's month
    pchVratBindSwipe();
    spDetailOpening('page-vrattyohar');
    pchRenderVratTyoharFull();
    showSecondaryPage('page-vrattyohar');
    spDetailOpened();
    pchScrollToLive('page-vrattyohar', pchItemForSelDay('#vrat-full-list .vrat-item', { y: t.y, m: t.m }));   // same rule as Hora, target = selected date
  };

  /* ══════════════════════════════════════════════════════════════════
     PUBLIC HOLIDAYS MODULE
     Combines: (a) fixed-date national holidays, (b) Good Friday (exact,
     via the Gauss/Meeus Easter algorithm), and (c) lunar/Hindu-calendar
     government holidays re-derived from the Vrat/Tyohar tithi scan
     above (so Holi, Diwali, Dussehra, Janmashtami, Guru Nanak Jayanti,
     Buddha Purnima, Mahavir Jayanti, Mahashivratri etc. land on the
     astronomically-correct date rather than a guessed one).
     Central/State Government & Bank dates are generally reliable;
     CBSE / State Education Board / High Court / District Court dates
     (esp. summer & winter vacations) are indicative approximations —
     clearly disclaimed in the UI — since those are set by yearly
     administrative notification, not astronomy. ── */
  // (India Post now follows each state's Central Government list — see HOL_CENTRAL and HOL_DB[code].c.)

  /* ── Holiday categories ──
     NATIONAL categories (central, bank, post) come from the national lists below and are shown for every location.
     Every other category (state government, school boards, courts, restricted/optional lists — and a state's own
     central-office extras) comes from that state's lists (HOL_STATE_SOURCES / HOL_DB) and is shown only when the
     selected Panchang location is in that state. A list without an official 2027 source is marked est and its chips
     carry "(अनुमानित)".
     (The former generic tables — HOL_FIXED and HOL_STATE_LUNAR_2026 — were unverified estimates for other states and
     have been removed; HOL_LUNAR_RULES below is still used, but only to align calendar dates with the Panchang.) */
  const HOL_CAT_LABEL = { central: 'केंद्र सरकार', state: 'राज्य सरकार', bank: 'बैंक', post: 'भारतीय डाक', cbse: 'CBSE Schools', edu: 'राज्य शिक्षा बोर्ड', hc: 'उच्च न्यायालय', cc: 'ज़िला न्यायालय', rhc: 'केंद्र — प्रतिबंधित', rhs: 'राज्य — ऐच्छिक' };
  const HOL_CAT_ORDER = ['central', 'state', 'bank', 'post', 'cbse', 'edu', 'hc', 'cc', 'rhc', 'rhs'];
  // Restricted / optional holidays: offices stay open (an employee may choose a few), so they never mark a date red
  // and never appear alone in the home page's "upcoming holidays".
  const HOL_RESTRICTED_CATS = { rhc: 1, rhs: 1 };
  const HOL_NATIONAL_CATS = { central: 1, bank: 1, post: 1 };

  // Regional groupings used by the `states` whitelist of HOL_LUNAR_RULES (2-letter codes match HOL_STATE_CODE_MAP).
  const HOL_REGION_MAHA_GOA = ['MH', 'GA'];
  const HOL_REGION_HINDI_BELT = ['UP', 'UK', 'HR', 'PB', 'HP', 'DL', 'RJ', 'BR', 'JH', 'MP', 'CG'];

  // Rajasthan state-government holiday list (official dates): the 'state' category for a Rajasthan location
  // (registered in HOL_STATE_SOURCES.RJ). Names match the national lists so they merge with central/bank chips.
  // Eid-ul-Fitr, Bakrid, Muharram and Id-e-Milad dates are tentative (moon sighting).
  const HOL_RAJASTHAN = [
    { y: 2026, m: 11, d: 8,  name: 'दीपावली' },
    { y: 2026, m: 11, d: 9,  name: 'गोवर्धन पूजा' },
    { y: 2026, m: 11, d: 11, name: 'भाई दूज' },
    { y: 2026, m: 11, d: 24, name: 'गुरु नानक जयंती' },
    { y: 2026, m: 12, d: 25, name: 'क्रिसमस' },
    { y: 2027, m: 1,  d: 26, name: 'गणतंत्र दिवस' },
    { y: 2027, m: 2,  d: 13, name: 'देवनारायण जयंती' },
    { y: 2027, m: 3,  d: 6,  name: 'महाशिवरात्रि' },
    { y: 2027, m: 3,  d: 10, name: 'ईद-उल-फ़ितर' },
    { y: 2027, m: 3,  d: 22, name: 'होली' },
    { y: 2027, m: 3,  d: 23, name: 'होली' },
    { y: 2027, m: 3,  d: 26, name: 'गुड फ़्राइडे' },
    { y: 2027, m: 4,  d: 14, name: 'डॉ. भीमराव अंबेडकर जयंती' },
    { y: 2027, m: 4,  d: 15, name: 'राम नवमी' },
    { y: 2027, m: 4,  d: 19, name: 'महावीर जयंती' },
    { y: 2027, m: 5,  d: 17, name: 'ईद-उल-ज़ुहा (बकरीद)' },
    { y: 2027, m: 6,  d: 7,  name: 'महाराणा प्रताप जयंती' },
    { y: 2027, m: 6,  d: 15, name: 'मुहर्रम' },
    { y: 2027, m: 6,  d: 16, name: 'मुहर्रम' },
    { y: 2027, m: 8,  d: 15, name: 'स्वतंत्रता दिवस' },
    { y: 2027, m: 8,  d: 15, name: 'ईद-ए-मिलाद (पैगंबर मोहम्मद जन्मदिवस)' },
    { y: 2027, m: 8,  d: 17, name: 'रक्षाबंधन' },
    { y: 2027, m: 8,  d: 25, name: 'जन्माष्टमी' },
    { y: 2027, m: 9,  d: 10, name: 'रामदेव जयंती व तेजा दशमी' },
    { y: 2027, m: 10, d: 2,  name: 'गांधी जयंती' },
    { y: 2027, m: 10, d: 7,  name: 'दुर्गा अष्टमी' },
    { y: 2027, m: 10, d: 9,  name: 'दशहरा (विजयादशमी)' },
    { y: 2027, m: 10, d: 29, name: 'दीपावली' },
    { y: 2027, m: 10, d: 30, name: 'गोवर्धन पूजा' },
    { y: 2027, m: 12, d: 25, name: 'क्रिसमस' }
  ];

  // District / Civil (subordinate) court holiday list, Nov 2026 – Dec 2027 (official list, Rajasthan).
  // This is the ONLY source of the 'cc' category — generic/computed entries no longer carry 'cc'.
  // Single days: [y, m, d, name]; vacation spans: [y, m, dayFrom, dayTo, name] (within one month).
  // 28 Nov 2026 (4th Sat) is a WORKING day for subordinate courts. Kota district also gets the day
  // after Janmashtami off (not modelled — location is state-level only).
  const HOL_CIVILCOURT = [
    [2026, 11, 24, 'गुरु नानक जयंती'],
    [2026, 12, 25, 'क्रिसमस'],
    [2027, 1, 1, 'नववर्ष'],
    [2027, 1, 26, 'गणतंत्र दिवस'],
    [2027, 3, 6, 'महाशिवरात्रि'],
    [2027, 3, 10, 'ईद-उल-फ़ितर'],
    [2027, 3, 21, 'होली'],
    [2027, 3, 22, 'होली'],
    [2027, 3, 26, 'गुड फ़्राइडे'],
    [2027, 4, 14, 'डॉ. भीमराव अंबेडकर जयंती'],
    [2027, 4, 15, 'राम नवमी'],
    [2027, 4, 19, 'महावीर जयंती'],
    [2027, 5, 17, 'ईद-उल-ज़ुहा (बकरीद)'],
    [2027, 6, 7, 'महाराणा प्रताप जयंती'],
    [2027, 6, 16, 'मुहर्रम'],
    [2027, 8, 15, 'स्वतंत्रता दिवस'],
    [2027, 8, 15, 'ईद-ए-मिलाद (पैगंबर मोहम्मद जन्मदिवस)'],
    [2027, 8, 17, 'रक्षाबंधन'],
    [2027, 8, 25, 'जन्माष्टमी'],
    [2027, 9, 10, 'रामदेव जयंती व तेजा दशमी'],
    [2027, 10, 2, 'गांधी जयंती'],
    [2027, 11, 14, 'गुरु नानक जयंती'],
    [2027, 12, 25, 'क्रिसमस'],
    [2026, 11, 14, 'द्वितीय शनिवार'],
    [2026, 12, 12, 'द्वितीय शनिवार'],
    [2027, 1, 9, 'द्वितीय शनिवार'],
    [2027, 2, 13, 'द्वितीय शनिवार'],
    [2027, 3, 13, 'द्वितीय शनिवार'],
    [2027, 4, 10, 'द्वितीय शनिवार'],
    [2027, 5, 8, 'द्वितीय शनिवार'],
    [2027, 6, 12, 'द्वितीय शनिवार'],
    [2027, 7, 10, 'द्वितीय शनिवार'],
    [2027, 8, 14, 'द्वितीय शनिवार'],
    [2027, 9, 11, 'द्वितीय शनिवार'],
    [2027, 10, 9, 'द्वितीय शनिवार'],
    [2027, 11, 13, 'द्वितीय शनिवार'],
    [2027, 12, 11, 'द्वितीय शनिवार'],
    [2026, 12, 26, 'चतुर्थ शनिवार'],
    [2027, 1, 23, 'चतुर्थ शनिवार'],
    [2027, 2, 27, 'चतुर्थ शनिवार'],
    [2027, 3, 27, 'चतुर्थ शनिवार'],
    [2027, 4, 24, 'चतुर्थ शनिवार'],
    [2027, 5, 22, 'चतुर्थ शनिवार'],
    [2027, 6, 26, 'चतुर्थ शनिवार'],
    [2027, 7, 24, 'चतुर्थ शनिवार'],
    [2027, 8, 28, 'चतुर्थ शनिवार'],
    [2027, 9, 25, 'चतुर्थ शनिवार'],
    [2027, 10, 23, 'चतुर्थ शनिवार'],
    [2027, 11, 27, 'चतुर्थ शनिवार']
  ];
  const HOL_CIVILCOURT_RANGES = [
    [2026, 11, 7, 13, 'दीपावली अवकाश'],
    [2026, 12, 25, 31, 'शीतकालीन अवकाश'],
    [2027, 5, 31, 31, 'ग्रीष्मावकाश'],
    [2027, 6, 1, 27, 'ग्रीष्मावकाश'],
    [2027, 10, 7, 9, 'दशहरा अवकाश'],
    [2027, 10, 27, 31, 'दीपावली अवकाश'],
    [2027, 12, 25, 31, 'शीतकालीन अवकाश']
  ];

  // Rajasthan High Court holiday list, Nov 2026 – Dec 2027 (official list).
  // This is the ONLY source of the 'hc' category — generic/computed entries no longer carry 'hc'.
  // Same format as HOL_CIVILCOURT above. Weekly Sundays are intentionally not listed;
  // 28 Nov 2026 (4th Sat) is a WORKING day for the High Court.
  const HOL_HIGHCOURT = [
    [2026, 11, 24, 'गुरु नानक जयंती'],
    [2026, 12, 25, 'क्रिसमस'],
    [2027, 1, 1, 'नववर्ष'],
    [2027, 1, 26, 'गणतंत्र दिवस'],
    [2027, 3, 6, 'महाशिवरात्रि'],
    [2027, 3, 10, 'ईद-उल-फ़ितर'],
    [2027, 3, 22, 'होली'],
    [2027, 3, 23, 'होली'],
    [2027, 3, 26, 'गुड फ़्राइडे'],
    [2027, 4, 8, 'चेटीचंड'],
    [2027, 4, 14, 'डॉ. भीमराव अंबेडकर जयंती'],
    [2027, 4, 15, 'राम नवमी'],
    [2027, 4, 19, 'महावीर जयंती'],
    [2027, 5, 17, 'ईद-उल-ज़ुहा (बकरीद)'],
    [2027, 6, 7, 'महाराणा प्रताप जयंती'],
    [2027, 6, 16, 'मुहर्रम'],
    [2027, 8, 9, 'विश्व आदिवासी दिवस'],
    [2027, 8, 15, 'स्वतंत्रता दिवस'],
    [2027, 8, 15, 'ईद-ए-मिलाद (पैगंबर मोहम्मद जन्मदिवस)'],
    [2027, 8, 17, 'रक्षाबंधन'],
    [2027, 8, 25, 'जन्माष्टमी'],
    [2027, 9, 10, 'रामदेव जयंती व तेजा दशमी'],
    [2027, 10, 1, 'नवरात्र स्थापना'],
    [2027, 10, 2, 'गांधी जयंती'],
    [2027, 11, 14, 'गुरु नानक जयंती'],
    [2027, 12, 25, 'क्रिसमस'],
    [2026, 11, 14, 'द्वितीय शनिवार'],
    [2026, 12, 12, 'द्वितीय शनिवार'],
    [2027, 1, 9, 'द्वितीय शनिवार'],
    [2027, 2, 13, 'द्वितीय शनिवार'],
    [2027, 3, 13, 'द्वितीय शनिवार'],
    [2027, 4, 10, 'द्वितीय शनिवार'],
    [2027, 5, 8, 'द्वितीय शनिवार'],
    [2027, 6, 12, 'द्वितीय शनिवार'],
    [2027, 7, 10, 'द्वितीय शनिवार'],
    [2027, 8, 14, 'द्वितीय शनिवार'],
    [2027, 9, 11, 'द्वितीय शनिवार'],
    [2027, 10, 9, 'द्वितीय शनिवार'],
    [2027, 11, 13, 'द्वितीय शनिवार'],
    [2027, 12, 11, 'द्वितीय शनिवार'],
    [2026, 12, 26, 'चतुर्थ शनिवार'],
    [2027, 1, 23, 'चतुर्थ शनिवार'],
    [2027, 2, 27, 'चतुर्थ शनिवार'],
    [2027, 3, 27, 'चतुर्थ शनिवार'],
    [2027, 4, 24, 'चतुर्थ शनिवार'],
    [2027, 5, 22, 'चतुर्थ शनिवार'],
    [2027, 6, 26, 'चतुर्थ शनिवार'],
    [2027, 7, 24, 'चतुर्थ शनिवार'],
    [2027, 8, 28, 'चतुर्थ शनिवार'],
    [2027, 9, 25, 'चतुर्थ शनिवार'],
    [2027, 10, 23, 'चतुर्थ शनिवार'],
    [2027, 11, 27, 'चतुर्थ शनिवार']
  ];
  const HOL_HIGHCOURT_RANGES = [
    [2026, 11, 7, 13, 'दीपावली अवकाश'],
    [2026, 12, 24, 31, 'शीतकालीन अवकाश'],
    [2027, 5, 31, 31, 'ग्रीष्मावकाश'],
    [2027, 6, 1, 27, 'ग्रीष्मावकाश'],
    [2027, 10, 7, 9, 'दशहरा अवकाश'],
    [2027, 10, 27, 31, 'दीपावली अवकाश'],
    [2027, 12, 25, 31, 'शीतकालीन अवकाश']
  ];

  // CBSE / Kendriya Vidyalaya (Jaipur region) holiday list, Nov 2026 – Dec 2027.
  // This is the ONLY source of the 'cbse' category — generic/computed entries no longer carry 'cbse'.
  // Same format as HOL_CIVILCOURT above. Long vacations follow the usual KVS/CBSE pattern and are
  // approximate (private CBSE schools often differ, e.g. winter break 31 Dec – 10 Jan).
  const HOL_CBSE = [
    [2026, 11, 8, 'दीपावली'],
    [2026, 11, 9, 'गोवर्धन पूजा'],
    [2026, 11, 11, 'भाई दूज'],
    [2026, 11, 24, 'गुरु नानक जयंती'],
    [2026, 12, 25, 'क्रिसमस'],
    [2027, 1, 1, 'नववर्ष'],
    [2027, 1, 14, 'मकर संक्रांति'],
    [2027, 1, 26, 'गणतंत्र दिवस'],
    [2027, 3, 6, 'महाशिवरात्रि'],
    [2027, 3, 10, 'ईद-उल-फ़ितर'],
    [2027, 3, 22, 'होलिका दहन'],
    [2027, 3, 23, 'होली'],
    [2027, 3, 26, 'गुड फ़्राइडे'],
    [2027, 4, 8, 'चेटीचंड'],
    [2027, 4, 14, 'डॉ. भीमराव अंबेडकर जयंती'],
    [2027, 4, 15, 'राम नवमी'],
    [2027, 4, 19, 'महावीर जयंती'],
    [2027, 5, 17, 'ईद-उल-ज़ुहा (बकरीद)'],
    [2027, 5, 20, 'बुद्ध पूर्णिमा'],
    [2027, 6, 7, 'महाराणा प्रताप जयंती'],
    [2027, 6, 16, 'मुहर्रम'],
    [2027, 8, 4, 'हरियाली तीज'],
    [2027, 8, 15, 'स्वतंत्रता दिवस'],
    [2027, 8, 15, 'ईद-ए-मिलाद (पैगंबर मोहम्मद जन्मदिवस)'],
    [2027, 8, 17, 'रक्षाबंधन'],
    [2027, 8, 25, 'जन्माष्टमी'],
    [2027, 10, 2, 'गांधी जयंती'],
    [2027, 10, 9, 'दशहरा (विजयादशमी)'],
    [2027, 10, 29, 'दीपावली'],
    [2027, 11, 14, 'गुरु नानक जयंती'],
    [2027, 12, 25, 'क्रिसमस']
  ];
  const HOL_CBSE_RANGES = [
    [2026, 12, 31, 31, 'शीतकालीन अवकाश'],
    [2027, 1, 1, 10, 'शीतकालीन अवकाश'],
    [2027, 5, 3, 31, 'ग्रीष्मावकाश (अनुमानित)'],
    [2027, 6, 1, 20, 'ग्रीष्मावकाश (अनुमानित)'],
    [2027, 10, 7, 16, 'शरदकालीन / दशहरा अवकाश (अनुमानित)'],
    [2027, 10, 27, 31, 'दीपावली अवकाश (निजी CBSE स्कूल, अनुमानित)'],
    [2027, 11, 1, 2, 'दीपावली अवकाश (निजी CBSE स्कूल, अनुमानित)'],
    [2027, 12, 23, 31, 'शीतकालीन अवकाश'],
    [2028, 1, 1, 2, 'शीतकालीन अवकाश']
  ];

  // Rajasthan Education Department (Shivira Panchang) school holiday list, Nov 2026 – Dec 2027.
  // This is the ONLY source of the 'edu' category — generic/computed entries no longer carry 'edu'.
  // Same format as HOL_CIVILCOURT above. 26 Jan, 15 Aug and 2 Oct are celebration days in schools
  // (no holiday) and are labelled so. Long vacations (summer, Diwali 2027, winter 2027-28) are approximate.
  const HOL_EDU = [
    [2026, 11, 8, 'दीपावली'],
    [2026, 11, 9, 'गोवर्धन पूजा'],
    [2026, 11, 11, 'भाई दूज'],
    [2026, 11, 24, 'गुरु नानक जयंती'],
    [2026, 12, 25, 'क्रिसमस'],
    [2027, 1, 26, 'गणतंत्र दिवस (उत्सव दिवस — अवकाश नहीं)'],
    [2027, 2, 13, 'देवनारायण जयंती'],
    [2027, 3, 6, 'महाशिवरात्रि'],
    [2027, 3, 10, 'ईद-उल-फ़ितर'],
    [2027, 3, 22, 'होलिका दहन'],
    [2027, 3, 23, 'होली'],
    [2027, 3, 26, 'गुड फ़्राइडे'],
    [2027, 4, 8, 'चेटीचंड'],
    [2027, 4, 11, 'महात्मा ज्योतिबा फुले जयंती'],
    [2027, 4, 14, 'डॉ. भीमराव अंबेडकर जयंती'],
    [2027, 4, 15, 'राम नवमी'],
    [2027, 4, 19, 'महावीर जयंती'],
    [2027, 5, 8, 'महर्षि परशुराम जयंती'],
    [2027, 5, 17, 'ईद-उल-ज़ुहा (बकरीद)'],
    [2027, 5, 20, 'बुद्ध पूर्णिमा'],
    [2027, 6, 7, 'महाराणा प्रताप जयंती'],
    [2027, 6, 16, 'मुहर्रम'],
    [2027, 8, 9, 'विश्व आदिवासी दिवस'],
    [2027, 8, 15, 'स्वतंत्रता दिवस (उत्सव दिवस — अवकाश नहीं)'],
    [2027, 8, 15, 'ईद-ए-मिलाद (पैगंबर मोहम्मद जन्मदिवस)'],
    [2027, 8, 17, 'रक्षाबंधन'],
    [2027, 8, 25, 'जन्माष्टमी'],
    [2027, 9, 10, 'रामदेव जयंती व तेजा दशमी'],
    [2027, 9, 30, 'नवरात्र स्थापना'],
    [2027, 10, 2, 'गांधी जयंती (उत्सव दिवस — अवकाश नहीं)'],
    [2027, 10, 7, 'दुर्गाष्टमी'],
    [2027, 10, 8, 'महानवमी'],
    [2027, 10, 9, 'दशहरा (विजयादशमी)'],
    [2027, 10, 29, 'दीपावली'],
    [2027, 10, 30, 'गोवर्धन पूजा'],
    [2027, 10, 31, 'भाई दूज'],
    [2027, 11, 14, 'गुरु नानक जयंती'],
    [2027, 12, 25, 'क्रिसमस']
  ];
  const HOL_EDU_RANGES = [
    [2026, 11, 4, 15, 'दीपावली अवकाश'],
    [2026, 12, 31, 31, 'शीतकालीन अवकाश'],
    [2027, 1, 1, 10, 'शीतकालीन अवकाश'],
    [2027, 5, 17, 31, 'ग्रीष्मावकाश (अनुमानित)'],
    [2027, 6, 1, 20, 'ग्रीष्मावकाश (अनुमानित)'],
    [2027, 10, 25, 31, 'दीपावली अवकाश (अनुमानित)'],
    [2027, 11, 1, 5, 'दीपावली अवकाश (अनुमानित)'],
    [2027, 12, 25, 31, 'शीतकालीन अवकाश (अनुमानित)'],
    [2028, 1, 1, 5, 'शीतकालीन अवकाश (अनुमानित)']
  ];

  // Bank holiday list, Nov 2026 – Dec 2027 (national / Rajasthan; festival dates are indicative and
  // subject to the state RBI notification). Source of the nationwide 'bank' entries — the generic
  // entries no longer carry 'bank'. State-specific bank rules (gated by `states`) are unchanged.
  // Same format as HOL_CIVILCOURT above.  Weekly Sundays are intentionally not listed.
  // Bank holidays that apply in EVERY state (2nd/4th Saturdays and the national days under the NI Act) — the national
  // 'bank' list. Festival bank holidays differ by state and come from each state's list (HOL_STATE_SOURCES / HOL_DB).
  const HOL_BANK = [
    [2026, 12, 25, 'क्रिसमस'],
    [2027, 1, 26, 'गणतंत्र दिवस'],
    [2027, 8, 15, 'स्वतंत्रता दिवस'],
    [2027, 10, 2, 'गांधी जयंती'],
    [2027, 12, 25, 'क्रिसमस'],
    [2026, 12, 12, 'द्वितीय शनिवार'],
    [2027, 1, 9, 'द्वितीय शनिवार'],
    [2027, 2, 13, 'द्वितीय शनिवार'],
    [2027, 3, 13, 'द्वितीय शनिवार'],
    [2027, 4, 10, 'द्वितीय शनिवार'],
    [2027, 5, 8, 'द्वितीय शनिवार'],
    [2027, 6, 12, 'द्वितीय शनिवार'],
    [2027, 7, 10, 'द्वितीय शनिवार'],
    [2027, 8, 14, 'द्वितीय शनिवार'],
    [2027, 9, 11, 'द्वितीय शनिवार'],
    [2027, 10, 9, 'द्वितीय शनिवार'],
    [2027, 11, 13, 'द्वितीय शनिवार'],
    [2027, 12, 11, 'द्वितीय शनिवार'],
    [2026, 11, 28, 'चतुर्थ शनिवार'],
    [2026, 12, 26, 'चतुर्थ शनिवार'],
    [2027, 1, 23, 'चतुर्थ शनिवार'],
    [2027, 2, 27, 'चतुर्थ शनिवार'],
    [2027, 3, 27, 'चतुर्थ शनिवार'],
    [2027, 4, 24, 'चतुर्थ शनिवार'],
    [2027, 5, 22, 'चतुर्थ शनिवार'],
    [2027, 6, 26, 'चतुर्थ शनिवार'],
    [2027, 7, 24, 'चतुर्थ शनिवार'],
    [2027, 8, 28, 'चतुर्थ शनिवार'],
    [2027, 9, 25, 'चतुर्थ शनिवार'],
    [2027, 10, 23, 'चतुर्थ शनिवार'],
    [2027, 11, 27, 'चतुर्थ शनिवार'],
    [2027, 12, 25, 'चतुर्थ शनिवार']
  ];
  // Rajasthan festival bank holidays (as before; shown only for a Rajasthan location).
  const HOL_BANK_RJ = [
    [2026, 11, 24, 'गुरु नानक जयंती'],
    [2027, 3, 10, 'ईद-उल-फ़ितर'],
    [2027, 3, 23, 'होली'],
    [2027, 3, 26, 'गुड फ़्राइडे'],
    [2027, 4, 1, 'बैंक खातों का वार्षिक समापन (जनता के लिए लेन-देन बंद)'],
    [2027, 4, 15, 'राम नवमी'],
    [2027, 4, 19, 'महावीर जयंती'],
    [2027, 5, 17, 'ईद-उल-ज़ुहा (बकरीद)'],
    [2027, 5, 20, 'बुद्ध पूर्णिमा'],
    [2027, 6, 16, 'मुहर्रम'],
    [2027, 8, 25, 'जन्माष्टमी'],
    [2027, 10, 9, 'दशहरा (विजयादशमी)'],
    [2027, 10, 29, 'दीपावली'],
    [2027, 11, 14, 'गुरु नानक जयंती']
  ];

  // Central Government offices (DoPT 2027 order), Nov 2026 – Dec 2027: the 14 COMPULSORY gazetted holidays, the same
  // in every state — the national source of the 'central' category. The 3 holidays each state's Central Government
  // Employees Welfare Coordination Committee adds are state-specific: Rajasthan's are in HOL_CENTRAL_RJ.
  // Gazetted holidays only (they mark the date red in the calendar). Restricted/optional holidays are intentionally not listed.
  // Moon-sighting dates (Eid, Bakrid, Muharram) may shift by a day.
  const HOL_CENTRAL = [
    [2026, 11, 8, 'दीपावली'],
    [2026, 11, 24, 'गुरु नानक जयंती'],
    [2026, 12, 25, 'क्रिसमस'],
    [2027, 1, 26, 'गणतंत्र दिवस'],
    [2027, 3, 10, 'ईद-उल-फ़ितर'],
    [2027, 3, 26, 'गुड फ़्राइडे'],
    [2027, 4, 19, 'महावीर जयंती'],
    [2027, 5, 17, 'ईद-उल-ज़ुहा (बकरीद)'],
    [2027, 5, 20, 'बुद्ध पूर्णिमा'],
    [2027, 6, 16, 'मुहर्रम'],
    [2027, 8, 15, 'स्वतंत्रता दिवस'],
    [2027, 8, 15, 'ईद-ए-मिलाद (पैगंबर मोहम्मद जन्मदिवस)'],
    [2027, 10, 2, 'गांधी जयंती'],
    [2027, 10, 9, 'दशहरा (विजयादशमी)'],
    [2027, 10, 29, 'दीपावली'],
    [2027, 11, 14, 'गुरु नानक जयंती'],
    [2027, 12, 25, 'क्रिसमस']
  ];
  // Central Government offices in Rajasthan: the 3 additional holidays chosen by CGEWCC Jaipur for 2027.
  const HOL_CENTRAL_RJ = [
    [2027, 3, 23, 'होली'],
    [2027, 4, 15, 'राम नवमी'],
    [2027, 8, 25, 'जन्माष्टमी']
  ];

  /* ── Verified state-specific holiday lists, by state code (HOL_STATE_CODE_MAP) ──
     Shown only when the selected Panchang location is in that state; every other state currently gets the national
     categories only. Each entry: { cat, label? (chip text for this state, else HOL_CAT_LABEL), days: [[y, m, d, name]],
     ranges: [[y, m, dayFrom, dayTo, name]] }. To add a state later, add its code here with its official lists —
     nothing else in the holiday code needs to change. (List order breaks ties when a date's title is chosen.) */
  const HOL_STATE_SOURCES = {
    RJ: [
      { cat: 'state', days: HOL_RAJASTHAN.map(function (h) { return [h.y, h.m, h.d, h.name]; }) },
      { cat: 'cc', label: 'ज़िला न्यायालय', days: HOL_CIVILCOURT, ranges: HOL_CIVILCOURT_RANGES },
      { cat: 'hc', label: 'उच्च न्यायालय', days: HOL_HIGHCOURT, ranges: HOL_HIGHCOURT_RANGES },
      { cat: 'cbse', label: 'CBSE Schools', days: HOL_CBSE, ranges: HOL_CBSE_RANGES },
      { cat: 'edu', label: 'RBSE Schools', days: HOL_EDU, ranges: HOL_EDU_RANGES },
      { cat: 'bank', days: HOL_BANK_RJ },
      { cat: 'central', days: HOL_CENTRAL_RJ }
    ]
  };

  /* ── Holiday data for every state / UT, 2027 (generated from the research notes; see the comment at each key) ──
     HOL_DB[code] = { s: state-govt holidays [m,d,name] (sv=1: from the state's 2027 notification, 0: estimated),
       b: bank holidays from the state's NI-Act notification (bv=1), so: state optional/restricted (sov=1: published),
       c: the 3 holidays the state's Central Govt Employees Welfare Coordination Committee adds to the 14 compulsory
       ones (cv=1: published), rh: central restricted list for the state (rhv=1: published), edu/eduR: the state school
       calendar (ev=1: published), reg: region whose usual vacation pattern is used for estimates (HOL_VAC).
     Sources: DoPT OM 12/2/2023-JCA (16.07.2026); CGEWCC Kolkata, Hyderabad, Dehradun, Assam and MP Postal Circle lists;
     state notifications for 2027 (UP, KA, TG, AP, TN, WB, KL, GJ) and the Bihar school calendar 2027.
     Everything else is an estimate from the 2027 festival dates and the state's usual holiday pattern, and is shown
     with the tag "(अनुमानित)" until the official list is added. Year = 2027. */
  const HOL_DB = {"AP":{"s":[[1,14,"भोगी"],[1,15,"मकर संक्रांति"],[1,16,"कनुमा"],[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,22,"होली"],[3,26,"गुड फ़्राइडे"],[4,5,"बाबू जगजीवन राम जयंती"],[4,7,"उगादि"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[8,13,"वरलक्ष्मी व्रतम्"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,24,"श्रीकृष्ण अष्टमी"],[9,4,"विनायक चविथि (गणेश चतुर्थी)"],[10,2,"गांधी जयंती"],[10,7,"दुर्गाष्टमी"],[10,9,"विजयादशमी (दशहरा)"],[10,29,"दीपावली"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,6,"शब-ए-मेराज"],[1,24,"शब-ए-बरात"],[2,11,"श्री पंचमी"],[2,13,"रथ सप्तमी"],[2,17,"भीष्म एकादशी"],[3,1,"शहादत हज़रत अली"],[3,5,"जमात-उल-विदा"],[3,7,"शब-ए-क़द्र"],[4,19,"महावीर जयंती"],[5,9,"बसव जयंती"],[5,11,"शंकराचार्य जयंती"],[5,18,"नृसिंह जयंती"],[5,20,"बुद्ध पूर्णिमा"],[5,25,"ईद-ए-ग़दीर"],[5,30,"हनुमान जयंती"],[6,15,"मुहर्रम (9वीं)"],[7,5,"रथ यात्रा"],[7,14,"तोली एकादशी"],[7,25,"अरबईन (चेहल्लुम)"],[8,17,"रक्षाबंधन"],[9,13,"याज़ दहुम शरीफ़"],[9,29,"महालया अमावस्या"],[10,8,"महानवमी"],[10,15,"सैयद मोहम्मद जौनपुरी महदी जयंती"],[11,2,"नागुल चविथि"],[11,13,"कार्तिक पूर्णिमा, गुरु नानक जयंती"],[12,4,"सुब्रह्मण्य षष्ठी"],[12,9,"वैकुंठ एकादशी"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"],[12,26,"बॉक्सिंग डे"]],"b":[[1,14,"भोगी"],[1,15,"मकर संक्रांति"],[1,16,"कनुमा"],[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,22,"होली"],[3,26,"गुड फ़्राइडे"],[4,1,"बैंक खातों का वार्षिक समापन"],[4,5,"बाबू जगजीवन राम जयंती"],[4,7,"उगादि"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[8,13,"वरलक्ष्मी व्रतम्"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,24,"श्रीकृष्ण अष्टमी"],[9,4,"विनायक चविथि (गणेश चतुर्थी)"],[10,2,"गांधी जयंती"],[10,7,"दुर्गाष्टमी"],[10,9,"विजयादशमी (दशहरा)"],[10,29,"दीपावली"],[12,25,"क्रिसमस"]],"edu":[],"eduR":[],"sv":1,"bv":1,"reg":"S","c":[[1,15,"मकर संक्रांति"],[4,7,"उगादि"],[9,4,"गणेश चतुर्थी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":1,"ev":0},"AR":{"s":[[1,6,"सी-दोन्यी"],[1,26,"गणतंत्र दिवस"],[2,20,"अरुणाचल राज्य स्थापना दिवस"],[2,26,"न्योकुम"],[3,26,"गुड फ़्राइडे"],[4,5,"मोपिन"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[9,1,"सोलुंग"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"E","c":[[1,14,"मकर संक्रांति"],[3,23,"होली"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"AS":{"s":[[1,14,"माघ बिहू"],[1,15,"माघ बिहू"],[1,23,"नेताजी सुभाष चंद्र बोस जयंती"],[1,26,"गणतंत्र दिवस"],[1,31,"मे-डाम-मे-फी"],[3,10,"ईद-उल-फ़ितर"],[3,22,"दोलयात्रा"],[3,26,"गुड फ़्राइडे"],[4,14,"बोहाग बिहू"],[4,15,"बोहाग बिहू"],[4,16,"बोहाग बिहू"],[5,1,"मई दिवस"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[11,14,"गुरु नानक जयंती"],[11,24,"लाचित दिवस"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,23,"होली"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"E","c":[[1,14,"माघ बिहू / मकर संक्रांति"],[4,15,"राम नवमी / बोहाग बिहू"],[10,8,"महानवमी"]],"cv":1,"rh":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,23,"होली"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":1,"sov":0,"ev":0},"BR":{"s":[[1,26,"गणतंत्र दिवस"],[2,11,"बसंत पंचमी"],[2,20,"संत रविदास जयंती"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,22,"बिहार दिवस"],[3,23,"होली"],[3,24,"होली"],[3,26,"गुड फ़्राइडे"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,17,"रक्षाबंधन"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,7,"दुर्गा पूजा (महाअष्टमी)"],[10,8,"दुर्गा पूजा (महानवमी)"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[10,31,"चित्रगुप्त पूजा, भाई दूज"],[11,4,"छठ पूजा"],[11,5,"छठ पूजा (पारण)"],[11,14,"गुरु नानक जयंती, कार्तिक पूर्णिमा"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,19,"शिवाजी जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[[1,15,"गुरु गोविंद सिंह जयंती"],[1,24,"शब-ए-बरात"],[1,26,"गणतंत्र दिवस"],[2,11,"बसंत पंचमी"],[2,20,"संत रविदास जयंती"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,22,"बिहार दिवस"],[3,26,"गुड फ़्राइडे"],[4,14,"सम्राट अशोक व डॉ. अंबेडकर जयंती"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[4,23,"वीर कुंवर सिंह जयंती"],[5,1,"मई दिवस"],[5,14,"जानकी नवमी"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[7,25,"चेहल्लुम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,16,"अंतिम श्रावण सोमवार"],[8,17,"रक्षाबंधन"],[8,25,"जन्माष्टमी"],[9,3,"हरितालिका तीज"],[9,14,"अनंत चतुर्दशी"],[9,23,"जीवित्पुत्रिका व्रत (जितिया)"],[10,1,"दुर्गा पूजा (कलश स्थापना)"],[10,2,"गांधी जयंती"],[11,14,"गुरु नानक जयंती, कार्तिक पूर्णिमा"]],"eduR":[[3,23,24,"होली"],[6,2,21,"ग्रीष्मावकाश"],[10,6,9,"दुर्गा पूजा"],[10,29,31,"दीपावली, चित्रगुप्त पूजा, भाई दूज, छठ पूजा"],[11,1,5,"दीपावली, चित्रगुप्त पूजा, भाई दूज, छठ पूजा"],[12,25,31,"शीतकालीन अवकाश"]],"sv":0,"bv":0,"reg":"N","c":[[3,23,"होली"],[4,15,"राम नवमी"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":1},"CG":{"s":[[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,17,"रक्षाबंधन"],[8,25,"जन्माष्टमी"],[9,3,"तीजा पर्व"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,1,"छत्तीसगढ़ राज्योत्सव"],[11,14,"गुरु नानक जयंती"],[12,18,"गुरु घासीदास जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"N","c":[[3,23,"होली"],[4,15,"राम नवमी"],[8,25,"जन्माष्टमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"GA":{"s":[[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,7,"गुड़ी पड़वा"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,30,"गोवा राज्य स्थापना दिवस"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[9,4,"गणेश चतुर्थी"],[9,5,"गणेश चतुर्थी (दूसरा दिन)"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,28,"नरक चतुर्दशी"],[11,14,"गुरु नानक जयंती"],[12,3,"संत फ़्रांसिस ज़ेवियर पर्व"],[12,19,"गोवा मुक्ति दिवस"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"W","c":[[3,23,"होली"],[4,7,"गुड़ी पड़वा"],[9,4,"गणेश चतुर्थी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"GJ":{"s":[[1,14,"मकर संक्रांति (उत्तरायण)"],[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,23,"धुलेटी (होली)"],[4,7,"चेटी चंड"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[4,19,"महावीर जन्म कल्याणक"],[5,8,"परशुराम जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद, पारसी नववर्ष"],[8,17,"रक्षाबंधन"],[8,25,"जन्माष्टमी"],[9,4,"संवत्सरी"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[10,30,"विक्रम संवत नववर्ष"],[10,31,"भाई बीज, सरदार पटेल जयंती"],[11,14,"गुरु नानक जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,15,"वासी उत्तरायण"],[1,24,"शब-ए-बरात"],[2,19,"विश्वकर्मा जयंती"],[2,20,"संत रविदास जयंती"],[2,23,"धणी मातंग देव जयंती"],[3,1,"शहादत-ए-हज़रत अली"],[3,11,"रमज़ान ईद (दूसरा दिन)"],[3,21,"जमशेदी नवरोज़"],[3,22,"होली (होलिका दहन)"],[3,26,"गुड फ़्राइडे"],[4,20,"हनुमान जयंती"],[5,2,"वल्लभाचार्य जयंती"],[5,10,"शंकराचार्य जयंती"],[5,20,"बुद्ध पूर्णिमा"],[6,8,"गुरु अर्जुन देव शहीदी दिवस"],[6,15,"मुहर्रम (9वीं)"],[7,5,"रथ यात्रा (आषाढ़ी बीज)"],[8,9,"विश्व आदिवासी दिवस"],[8,26,"नंद उत्सव"],[8,28,"पर्युषण (प्रथम दिन)"],[9,1,"महावीर स्वामी जन्म वाचन"],[9,5,"संवत्सरी (पंचमी पक्ष)"],[9,12,"ओणम"],[10,27,"धनतेरस"],[10,28,"काली चौदस"],[12,9,"गीता जयंती"],[12,26,"बॉक्सिंग डे"]],"b":[],"edu":[],"eduR":[],"sv":1,"bv":0,"reg":"W","c":[[1,14,"मकर संक्रांति"],[3,23,"होली"],[8,25,"जन्माष्टमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":1,"ev":0},"HR":{"s":[[1,26,"गणतंत्र दिवस"],[2,11,"बसंत पंचमी"],[2,11,"सर छोटू राम जयंती"],[2,20,"संत रविदास जयंती"],[3,6,"महाशिवरात्रि"],[3,23,"शहीदी दिवस"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,14,"वैसाखी"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,8,"परशुराम जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,17,"रक्षाबंधन"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,29,"दीपावली"],[10,30,"गोवर्धन पूजा"],[11,1,"हरियाणा दिवस"],[11,14,"गुरु नानक जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,19,"शिवाजी जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"N","c":[[3,23,"होली"],[4,15,"राम नवमी"],[8,25,"जन्माष्टमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"HP":{"s":[[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,14,"वैसाखी"],[4,15,"राम नवमी"],[4,15,"हिमाचल दिवस"],[4,19,"महावीर जयंती"],[5,8,"परशुराम जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,17,"रक्षाबंधन"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,29,"दीपावली"],[10,30,"गोवर्धन पूजा"],[11,14,"गुरु नानक जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"HP","c":[[3,23,"होली"],[4,15,"राम नवमी"],[8,25,"जन्माष्टमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"JH":{"s":[[1,26,"गणतंत्र दिवस"],[2,11,"बसंत पंचमी"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,9,"सरहुल"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,17,"रक्षाबंधन"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,5,"छठ पूजा (पारण)"],[11,14,"गुरु नानक जयंती"],[11,15,"बिरसा मुंडा जयंती, झारखंड स्थापना दिवस"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"N","c":[[3,23,"होली"],[4,15,"राम नवमी"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"KA":{"s":[[1,15,"मकर संक्रांति"],[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,26,"गुड फ़्राइडे"],[4,7,"उगादि"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[5,1,"मज़दूर दिवस"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[9,4,"वरसिद्धि विनायक व्रत (गणेश चतुर्थी)"],[9,29,"महालया अमावस्या"],[10,2,"गांधी जयंती"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,28,"नरक चतुर्दशी"],[10,30,"दीपावली (बलि पाड्यमी)"],[11,1,"कन्नड़ राज्योत्सव"],[11,16,"कनकदास जयंती"]],"so":[[1,1,"नववर्ष दिवस"],[2,15,"मध्व नवमी"],[3,5,"जमात-उल-विदा"],[4,15,"राम नवमी"],[5,10,"रामानुजाचार्य जयंती"],[5,11,"शंकराचार्य जयंती"],[5,20,"बुद्ध पूर्णिमा"],[8,13,"वरमहालक्ष्मी व्रत"],[8,16,"ऋग् उपाकर्म"],[8,17,"यजुर् उपाकर्म"],[8,24,"जन्माष्टमी"],[9,3,"स्वर्ण गौरी व्रत"],[9,8,"नेटिविटी फ़ीस्ट"],[9,14,"अनंत पद्मनाभ व्रत"],[9,15,"नारायण गुरु जयंती"],[9,17,"विश्वकर्मा जयंती"],[10,18,"तुला संक्रमण"],[12,13,"हुत्तरी पर्व"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[[1,15,"मकर संक्रांति"],[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,26,"गुड फ़्राइडे"],[4,1,"बैंक खातों का वार्षिक समापन"],[4,7,"उगादि"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[5,1,"मज़दूर दिवस"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[9,4,"वरसिद्धि विनायक व्रत (गणेश चतुर्थी)"],[9,29,"महालया अमावस्या"],[10,2,"गांधी जयंती"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,28,"नरक चतुर्दशी"],[10,30,"दीपावली (बलि पाड्यमी)"],[11,1,"कन्नड़ राज्योत्सव"],[11,16,"कनकदास जयंती"]],"edu":[],"eduR":[],"sv":1,"bv":1,"reg":"S","c":[[1,15,"मकर संक्रांति"],[4,7,"उगादि"],[9,4,"गणेश चतुर्थी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":1,"ev":0},"KL":{"s":[[1,2,"मन्नम जयंती"],[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,25,"मौंडी गुरुवार"],[3,26,"गुड फ़्राइडे"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"विशु"],[5,1,"मई दिवस"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[8,2,"कर्किडक वावु"],[8,15,"स्वतंत्रता दिवस"],[8,25,"श्रीकृष्ण जयंती"],[9,11,"प्रथम ओणम"],[9,12,"तिरुवोणम"],[9,13,"तीसरा ओणम"],[9,14,"चौथा ओणम"],[9,21,"श्री नारायण गुरु समाधि"],[10,2,"गांधी जयंती"],[10,8,"महानवमी"],[10,9,"विजयादशमी"],[10,29,"दीपावली"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[[1,2,"मन्नम जयंती"],[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,26,"गुड फ़्राइडे"],[4,1,"बैंक खातों का वार्षिक समापन"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"विशु"],[5,1,"मई दिवस"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[8,2,"कर्किडक वावु"],[8,15,"स्वतंत्रता दिवस"],[8,25,"श्रीकृष्ण जयंती"],[9,11,"प्रथम ओणम"],[9,12,"तिरुवोणम"],[9,13,"तीसरा ओणम"],[9,21,"श्री नारायण गुरु समाधि"],[10,2,"गांधी जयंती"],[10,8,"महानवमी"],[10,9,"विजयादशमी"],[10,29,"दीपावली"],[12,25,"क्रिसमस"]],"edu":[],"eduR":[],"sv":1,"bv":1,"reg":"S","c":[[4,15,"विशु"],[9,12,"ओणम"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"MP":{"s":[[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,7,"गुड़ी पड़वा"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,8,"परशुराम जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,17,"रक्षाबंधन"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,1,"मध्य प्रदेश स्थापना दिवस"],[11,14,"गुरु नानक जयंती"],[11,15,"बिरसा मुंडा जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"N","c":[[3,23,"होली"],[4,15,"राम नवमी"],[8,25,"जन्माष्टमी"]],"cv":1,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":1,"sov":0,"ev":0},"MH":{"s":[[1,26,"गणतंत्र दिवस"],[2,19,"छत्रपति शिवाजी महाराज जयंती"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,7,"गुड़ी पड़वा"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,1,"मई दिवस"],[5,1,"महाराष्ट्र दिवस"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[8,15,"पारसी नववर्ष"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[9,4,"गणेश चतुर्थी"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[10,30,"गोवर्धन पूजा"],[11,14,"गुरु नानक जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"W","c":[[3,23,"होली"],[4,7,"गुड़ी पड़वा"],[9,4,"गणेश चतुर्थी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"MN":{"s":[[1,21,"मणिपुर राज्य स्थापना दिवस"],[1,26,"गणतंत्र दिवस"],[3,10,"ईद-उल-फ़ितर"],[3,23,"याओसांग"],[3,26,"गुड फ़्राइडे"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[7,5,"कांग (रथ यात्रा)"],[8,13,"देशभक्त दिवस"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[11,1,"कुट"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"E","c":[[3,23,"होली"],[7,5,"रथ यात्रा"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"ML":{"s":[[1,1,"नववर्ष दिवस"],[1,21,"मेघालय राज्य स्थापना दिवस"],[1,26,"गणतंत्र दिवस"],[3,10,"ईद-उल-फ़ितर"],[3,26,"गुड फ़्राइडे"],[3,29,"ईस्टर सोमवार"],[5,1,"मई दिवस"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[7,17,"यू तिरोत सिंह दिवस"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[12,18,"यू सोसो थाम पुण्यतिथि"],[12,24,"क्रिसमस की पूर्व संध्या"],[12,25,"क्रिसमस"],[12,26,"क्रिसमस का अगला दिन"]],"so":[[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"E","c":[[1,14,"मकर संक्रांति"],[3,23,"होली"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"MZ":{"s":[[1,1,"नववर्ष दिवस"],[1,11,"मिशनरी दिवस"],[1,26,"गणतंत्र दिवस"],[2,20,"मिज़ोरम राज्य स्थापना दिवस"],[3,26,"गुड फ़्राइडे"],[3,29,"ईस्टर सोमवार"],[6,15,"वाईएमए दिवस"],[6,30,"रेमना नी"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[10,2,"गांधी जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"],[12,25,"क्रिसमस"],[12,26,"क्रिसमस का अगला दिन"]],"so":[[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"E","c":[[1,14,"मकर संक्रांति"],[3,23,"होली"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"NL":{"s":[[1,1,"नववर्ष दिवस"],[1,26,"गणतंत्र दिवस"],[3,26,"गुड फ़्राइडे"],[3,29,"ईस्टर सोमवार"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[10,2,"गांधी जयंती"],[12,1,"नागालैंड राज्य स्थापना दिवस"],[12,24,"क्रिसमस की पूर्व संध्या"],[12,25,"क्रिसमस"],[12,26,"क्रिसमस का अगला दिन"]],"so":[[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"E","c":[[1,14,"मकर संक्रांति"],[3,23,"होली"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"OD":{"s":[[1,14,"मकर संक्रांति"],[1,26,"गणतंत्र दिवस"],[2,11,"बसंत पंचमी"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,22,"दोल पूर्णिमा"],[3,23,"होली"],[4,1,"उत्कल दिवस"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,14,"महाविषुव संक्रांति"],[4,15,"राम नवमी"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,4,"सावित्री अमावस्या"],[6,14,"पहिली रज"],[6,15,"रज संक्रांति"],[6,16,"मुहर्रम"],[7,5,"रथ यात्रा"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,25,"जन्माष्टमी"],[9,4,"गणेश चतुर्थी"],[10,2,"गांधी जयंती"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[11,14,"गुरु नानक जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[8,17,"रक्षाबंधन"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"E","c":[[3,23,"होली"],[7,5,"रथ यात्रा"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"PB":{"s":[[1,15,"गुरु गोविंद सिंह जयंती"],[1,26,"गणतंत्र दिवस"],[2,20,"संत रविदास जयंती"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,23,"शहीद भगत सिंह शहीदी दिवस"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,14,"वैसाखी"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,8,"परशुराम जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,8,"गुरु अर्जुन देव शहीदी दिवस"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,29,"दीपावली"],[10,30,"विश्वकर्मा दिवस"],[11,14,"गुरु नानक जयंती"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"N","c":[[3,23,"होली"],[4,14,"वैसाखी"],[8,25,"जन्माष्टमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"RJ":{"s":[],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"N","c":[[3,23,"होली"],[4,15,"राम नवमी"],[8,25,"जन्माष्टमी"]],"cv":1,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"SK":{"s":[[1,14,"माघे संक्रांति"],[1,26,"गणतंत्र दिवस"],[5,16,"सिक्किम राज्य दिवस"],[5,20,"बुद्ध पूर्णिमा"],[7,13,"भानु जयंती"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[10,2,"गांधी जयंती"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[10,30,"तिहार (लक्ष्मी पूजा)"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"E","c":[[1,14,"मकर संक्रांति"],[3,23,"होली"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"TN":{"s":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल"],[1,16,"तिरुवल्लुवर दिवस"],[1,17,"उझवर तिरुनाल"],[1,22,"थाईपूसम"],[1,26,"गणतंत्र दिवस"],[3,10,"ईद-उल-फ़ितर"],[3,26,"गुड फ़्राइडे"],[4,7,"तेलुगु नववर्ष"],[4,14,"तमिल नववर्ष, डॉ. भीमराव अंबेडकर जयंती"],[4,19,"महावीर जयंती"],[5,1,"मई दिवस"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,15,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,25,"कृष्ण जयंती"],[9,4,"विनायक चतुर्थी"],[10,2,"गांधी जयंती"],[10,8,"आयुध पूजा"],[10,9,"विजयादशमी"],[10,28,"दीपावली"],[12,25,"क्रिसमस"]],"so":[[1,14,"मकर संक्रांति / माघ बिहू"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल"],[1,16,"तिरुवल्लुवर दिवस"],[1,17,"उझवर तिरुनाल"],[1,22,"थाईपूसम"],[1,26,"गणतंत्र दिवस"],[3,10,"ईद-उल-फ़ितर"],[3,26,"गुड फ़्राइडे"],[4,1,"बैंक खातों का वार्षिक समापन"],[4,7,"तेलुगु नववर्ष"],[4,14,"तमिल नववर्ष, डॉ. भीमराव अंबेडकर जयंती"],[4,19,"महावीर जयंती"],[5,1,"मई दिवस"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,15,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,25,"कृष्ण जयंती"],[9,4,"विनायक चतुर्थी"],[10,2,"गांधी जयंती"],[10,8,"आयुध पूजा"],[10,9,"विजयादशमी"],[10,28,"दीपावली"],[12,25,"क्रिसमस"]],"edu":[],"eduR":[],"sv":1,"bv":1,"reg":"S","c":[[1,15,"मकर संक्रांति"],[9,4,"गणेश चतुर्थी"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"TG":{"s":[[1,14,"भोगी"],[1,15,"संक्रांति"],[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,11,"रमज़ान का अगला दिन"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,5,"बाबू जगजीवन राम जयंती"],[4,7,"उगादि"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[8,2,"बोनालु"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,26,"जन्माष्टमी"],[9,4,"विनायक चविथि (गणेश चतुर्थी)"],[10,7,"सद्दुला बतुकम्मा, दुर्गाष्टमी"],[10,9,"विजयादशमी (दशहरा)"],[10,10,"विजयादशमी का अगला दिन"],[10,29,"दीपावली"],[11,14,"कार्तिक पूर्णिमा, गुरु नानक जयंती"],[12,25,"क्रिसमस"],[12,26,"क्रिसमस का अगला दिन"]],"so":[[1,1,"नववर्ष दिवस"],[1,6,"शब-ए-मेराज"],[1,16,"कनुमु"],[1,24,"शब-ए-बरात"],[2,11,"श्री पंचमी"],[2,28,"शहादत हज़रत अली"],[3,5,"जुमातुल विदा"],[3,7,"शब-ए-क़द्र"],[4,14,"तमिल नववर्ष"],[4,19,"महावीर जयंती"],[5,9,"बसव जयंती"],[5,20,"बुद्ध पूर्णिमा"],[5,25,"ईद-ए-ग़दीर"],[6,14,"9वीं मुहर्रम"],[7,5,"रथ यात्रा"],[7,25,"अरबईन"],[8,13,"वरलक्ष्मी व्रतम्"],[8,15,"पारसी नववर्ष"],[8,17,"रक्षाबंधन (श्रावण पूर्णिमा)"],[9,13,"याज़ दहुम शरीफ़"],[10,8,"महानवमी"],[10,15,"सैयद मोहम्मद जौनपुरी महदी जयंती"],[10,28,"नरक चतुर्दशी"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[[1,14,"भोगी"],[1,15,"संक्रांति"],[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,1,"बैंक खातों का वार्षिक समापन"],[4,5,"बाबू जगजीवन राम जयंती"],[4,7,"उगादि"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[8,2,"बोनालु"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,26,"जन्माष्टमी"],[9,4,"विनायक चविथि (गणेश चतुर्थी)"],[10,7,"सद्दुला बतुकम्मा, दुर्गाष्टमी"],[10,9,"विजयादशमी (दशहरा)"],[10,29,"दीपावली"],[11,14,"कार्तिक पूर्णिमा, गुरु नानक जयंती"],[12,25,"क्रिसमस"]],"edu":[],"eduR":[],"sv":1,"bv":1,"reg":"S","c":[[1,15,"पोंगल / संक्रांति"],[4,7,"उगादि"],[4,15,"राम नवमी"]],"cv":1,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,13,"वरलक्ष्मी व्रतम्"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"बतुकम्मा"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":1,"sov":1,"ev":0},"TR":{"s":[[1,21,"त्रिपुरा राज्य स्थापना दिवस"],[1,23,"नेताजी सुभाष चंद्र बोस जयंती"],[1,26,"गणतंत्र दिवस"],[3,10,"ईद-उल-फ़ितर"],[3,22,"दोलयात्रा"],[3,26,"गुड फ़्राइडे"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"बांग्ला नववर्ष"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,6,"दुर्गा पूजा (महासप्तमी)"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,9,"दशहरा (विजयादशमी)"],[10,15,"लक्ष्मी पूजा"],[10,28,"काली पूजा (दीपावली)"],[10,31,"भाई फोंटा"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,18,"करवा चौथ"],[10,30,"गोवर्धन पूजा"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"E","c":[[1,14,"मकर संक्रांति"],[3,23,"होली"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"UP":{"s":[[1,14,"मकर संक्रांति"],[1,26,"गणतंत्र दिवस"],[2,20,"संत रविदास जयंती"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,22,"होलिका दहन"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद / बारावफ़ात"],[8,17,"रक्षाबंधन"],[8,24,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,8,"दशहरा (महानवमी)"],[10,9,"दशहरा (विजयादशमी)"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,29,"दीपावली"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज, चित्रगुप्त जयंती"],[11,14,"गुरु नानक जयंती, कार्तिक पूर्णिमा"],[12,12,"हज़रत अली जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,24,"शब-ए-बरात, कर्पूरी ठाकुर जयंती"],[2,11,"बसंत पंचमी"],[3,5,"जमात-उल-विदा"],[3,11,"ईद-उल-फ़ितर (दूसरा दिन)"],[3,24,"होली (तीसरा दिन)"],[3,27,"ईस्टर शनिवार"],[3,29,"ईस्टर सोमवार"],[4,5,"महर्षि कश्यप व निषादराज गुह्य जयंती"],[4,7,"चेटी चंड"],[4,17,"चंद्रशेखर आज़ाद जयंती"],[5,8,"परशुराम जयंती"],[5,9,"महाराणा प्रताप जयंती"],[5,18,"ईद-उल-ज़ुहा (दूसरा दिन)"],[6,15,"मुहर्रम (9वीं)"],[7,25,"चेहल्लुम"],[9,14,"अनंत चतुर्दशी"],[9,17,"विश्वकर्मा पूजा"],[9,30,"महाराजा अग्रसेन जयंती"],[10,7,"दशहरा (महाअष्टमी)"],[10,28,"नरक चतुर्दशी"],[10,31,"सरदार पटेल व आचार्य नरेंद्र देव जयंती"],[11,4,"छठ पूजा"],[11,16,"वीरांगना ऊदा देवी शहीदी दिवस"],[12,5,"ख़्वाजा मोइनुद्दीन चिश्ती उर्स"],[12,23,"चौधरी चरण सिंह जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[[1,14,"मकर संक्रांति"],[1,26,"गणतंत्र दिवस"],[2,20,"संत रविदास जयंती"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,22,"होलिका दहन"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,1,"बैंक खातों का वार्षिक समापन"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद / बारावफ़ात"],[8,17,"रक्षाबंधन"],[8,24,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,8,"दशहरा (महानवमी)"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज, चित्रगुप्त जयंती"],[11,14,"गुरु नानक जयंती, कार्तिक पूर्णिमा"],[12,12,"हज़रत अली जयंती"],[12,25,"क्रिसमस"]],"edu":[],"eduR":[],"sv":1,"bv":1,"reg":"N","c":[[3,23,"होली"],[4,15,"राम नवमी"],[8,25,"जन्माष्टमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":1,"ev":0},"UK":{"s":[[1,26,"गणतंत्र दिवस"],[2,11,"बसंत पंचमी"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,17,"रक्षाबंधन"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,9,"उत्तराखंड स्थापना दिवस"],[11,14,"गुरु नानक जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,22,"होलिका दहन / डोलयात्रा"],[3,27,"झंडा आरोहण (देहरादून)"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"N","c":[[3,23,"होली"],[4,15,"राम नवमी"],[8,25,"जन्माष्टमी"]],"cv":1,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,27,"झंडा आरोहण (देहरादून)"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":1,"sov":0,"ev":0},"WB":{"s":[[1,1,"नववर्ष दिवस"],[1,12,"स्वामी विवेकानंद जयंती"],[1,23,"नेताजी सुभाष चंद्र बोस जयंती"],[1,26,"गणतंत्र दिवस"],[2,11,"सरस्वती पूजा (श्री पंचमी)"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,22,"दोलयात्रा"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"बांग्ला नववर्ष, राम नवमी"],[4,19,"महावीर जयंती"],[5,1,"मई दिवस"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[7,5,"रथ यात्रा"],[7,6,"डॉ. श्यामा प्रसाद मुखर्जी जयंती"],[8,17,"रक्षाबंधन"],[8,25,"जन्माष्टमी"],[9,17,"विश्वकर्मा पूजा"],[9,29,"महालया"],[10,2,"गांधी जयंती"],[10,5,"दुर्गा पूजा (महाषष्ठी)"],[10,6,"दुर्गा पूजा (महासप्तमी)"],[10,7,"दुर्गा पूजा (महाअष्टमी)"],[10,8,"दुर्गा पूजा (महानवमी)"],[10,9,"दुर्गा पूजा (विजयादशमी)"],[10,11,"दुर्गा पूजा (अतिरिक्त दिन)"],[10,15,"लक्ष्मी पूजा"],[10,28,"काली पूजा"],[10,29,"काली पूजा (अतिरिक्त दिन)"],[11,4,"छठ पूजा"],[11,5,"छठ पूजा (अतिरिक्त दिन)"],[11,15,"बिरसा मुंडा जयंती"],[12,25,"क्रिसमस"]],"so":[[1,15,"गुरु गोविंद सिंह प्रकाश पर्व"],[2,20,"गुरु रविदास जयंती"],[2,20,"बीर चिलाराय जयंती (उत्तर बंगाल)"],[3,27,"ईस्टर शनिवार"],[6,30,"हूल दिवस"],[7,13,"भानुभक्त जयंती (दार्जिलिंग, कालिम्पोंग)"]],"b":[[1,1,"नववर्ष दिवस"],[1,12,"स्वामी विवेकानंद जयंती"],[1,23,"नेताजी सुभाष चंद्र बोस जयंती"],[1,26,"गणतंत्र दिवस"],[2,11,"सरस्वती पूजा (श्री पंचमी)"],[3,10,"ईद-उल-फ़ितर"],[3,22,"दोलयात्रा"],[3,26,"गुड फ़्राइडे"],[4,1,"बैंक खातों का वार्षिक समापन"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,15,"बांग्ला नववर्ष, राम नवमी"],[4,19,"महावीर जयंती"],[5,1,"मई दिवस"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[7,6,"डॉ. श्यामा प्रसाद मुखर्जी जयंती"],[8,25,"जन्माष्टमी"],[9,29,"महालया"],[10,2,"गांधी जयंती"],[10,6,"दुर्गा पूजा (महासप्तमी)"],[10,7,"दुर्गा पूजा (महाअष्टमी)"],[10,8,"दुर्गा पूजा (महानवमी)"],[10,9,"दुर्गा पूजा (विजयादशमी)"],[10,15,"लक्ष्मी पूजा"],[10,28,"काली पूजा"],[11,4,"छठ पूजा"],[12,25,"क्रिसमस"]],"edu":[],"eduR":[],"sv":1,"bv":1,"reg":"E","c":[[2,11,"सरस्वती पूजा (श्री पंचमी)"],[3,23,"होली"],[10,7,"दुर्गा अष्टमी"]],"cv":1,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[1,23,"नेताजी सुभाष चंद्र बोस जयंती"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,5,"जगद्धात्री पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":1,"sov":1,"ev":0},"AN":{"s":[[1,23,"नेताजी सुभाष चंद्र बोस जयंती"],[1,26,"गणतंत्र दिवस"],[3,10,"ईद-उल-फ़ितर"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[11,14,"गुरु नानक जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"E","c":[[3,23,"होली"],[8,25,"जन्माष्टमी"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"CH":{"s":[[1,15,"गुरु गोविंद सिंह जयंती"],[1,26,"गणतंत्र दिवस"],[2,20,"संत रविदास जयंती"],[3,10,"ईद-उल-फ़ितर"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,14,"वैसाखी"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,29,"दीपावली"],[11,14,"गुरु नानक जयंती"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"N","c":[[3,23,"होली"],[4,14,"वैसाखी"],[8,25,"जन्माष्टमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"DN":{"s":[[1,26,"गणतंत्र दिवस"],[3,10,"ईद-उल-फ़ितर"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,19,"महावीर जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[8,2,"दादरा नगर हवेली मुक्ति दिवस"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,17,"रक्षाबंधन"],[8,25,"जन्माष्टमी"],[9,4,"गणेश चतुर्थी"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[10,30,"विक्रम संवत नववर्ष"],[10,31,"भाई दूज"],[11,14,"गुरु नानक जयंती"],[12,19,"दमण-दीव मुक्ति दिवस"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"W","c":[[3,23,"होली"],[8,25,"जन्माष्टमी"],[9,4,"गणेश चतुर्थी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"DL":{"s":[[1,26,"गणतंत्र दिवस"],[3,10,"ईद-उल-फ़ितर"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,15,"राम नवमी"],[4,19,"महावीर जयंती"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,25,"जन्माष्टमी"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[11,14,"गुरु नानक जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"N","c":[[3,23,"होली"],[4,15,"राम नवमी"],[8,25,"जन्माष्टमी"]],"cv":1,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":1,"sov":0,"ev":0},"JK":{"s":[[1,26,"गणतंत्र दिवस"],[3,6,"महाशिवरात्रि"],[3,10,"ईद-उल-फ़ितर"],[3,11,"ईद-उल-फ़ितर (दूसरा दिन)"],[3,23,"होली"],[3,26,"गुड फ़्राइडे"],[4,14,"डॉ. भीमराव अंबेडकर जयंती"],[4,14,"वैसाखी"],[4,15,"राम नवमी"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,25,"जन्माष्टमी"],[9,23,"महाराजा हरि सिंह जयंती"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,26,"विलय दिवस"],[10,29,"दीपावली"],[11,14,"गुरु नानक जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"JK","c":[[3,23,"होली"],[4,15,"राम नवमी"],[8,25,"जन्माष्टमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"LA":{"s":[[1,26,"गणतंत्र दिवस"],[3,10,"ईद-उल-फ़ितर"],[3,11,"ईद-उल-फ़ितर (दूसरा दिन)"],[3,26,"गुड फ़्राइडे"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[5,20,"बुद्ध पूर्णिमा"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[10,2,"गांधी जयंती"],[10,9,"दशहरा (विजयादशमी)"],[10,29,"दीपावली"],[11,14,"गुरु नानक जयंती"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"JK","c":[[3,23,"होली"],[4,15,"राम नवमी"],[8,25,"जन्माष्टमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,8,"महानवमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"LD":{"s":[[1,26,"गणतंत्र दिवस"],[3,10,"ईद-उल-फ़ितर"],[3,11,"ईद-उल-फ़ितर (दूसरा दिन)"],[3,26,"गुड फ़्राइडे"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[10,2,"गांधी जयंती"],[10,29,"दीपावली"],[11,1,"लक्षद्वीप दिवस"],[12,25,"क्रिसमस"]],"so":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"S","c":[[3,23,"होली"],[8,25,"जन्माष्टमी"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[1,15,"पोंगल, गुरु गोविंद सिंह जयंती"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,4,"गणेश चतुर्थी"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0},"PY":{"s":[[1,1,"नववर्ष दिवस"],[1,15,"पोंगल"],[1,16,"तिरुवल्लुवर दिवस"],[1,26,"गणतंत्र दिवस"],[3,10,"ईद-उल-फ़ितर"],[3,26,"गुड फ़्राइडे"],[4,14,"तमिल नववर्ष"],[5,1,"मई दिवस"],[5,17,"ईद-उल-ज़ुहा (बकरीद)"],[6,16,"मुहर्रम"],[8,15,"स्वतंत्रता दिवस, ईद-ए-मिलाद"],[8,16,"पुडुचेरी विलय (दी ज्यूर) दिवस"],[9,4,"गणेश चतुर्थी"],[10,2,"गांधी जयंती"],[10,8,"आयुध पूजा"],[10,9,"दशहरा (विजयादशमी)"],[10,28,"दीपावली"],[11,1,"पुडुचेरी मुक्ति दिवस"],[12,25,"क्रिसमस"]],"so":[[1,14,"मकर संक्रांति / माघ बिहू"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,17,"रक्षाबंधन"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"b":[],"edu":[],"eduR":[],"sv":0,"bv":0,"reg":"S","c":[[1,15,"मकर संक्रांति"],[9,4,"गणेश चतुर्थी"],[10,8,"महानवमी"]],"cv":0,"rh":[[1,1,"नववर्ष दिवस"],[1,14,"मकर संक्रांति / माघ बिहू"],[2,11,"बसंत पंचमी"],[2,19,"शिवाजी जयंती"],[2,20,"गुरु रविदास जयंती"],[3,2,"स्वामी दयानंद सरस्वती जयंती"],[3,5,"जमात-उल-विदा"],[3,6,"महाशिवरात्रि"],[3,22,"होलिका दहन / डोलयात्रा"],[3,28,"ईस्टर संडे"],[4,7,"चैत्र शुक्लादि / गुड़ी पड़वा / उगादि / चेटी चंड"],[4,14,"वैसाखी / विशु / तमिल नववर्ष"],[4,15,"वैसाखादि (बंगाल) / बोहाग बिहू"],[5,9,"रवींद्रनाथ टैगोर जयंती"],[7,5,"रथ यात्रा"],[8,15,"पारसी नववर्ष (नवरोज़)"],[8,17,"रक्षाबंधन"],[9,12,"ओणम"],[10,6,"दुर्गा सप्तमी"],[10,7,"दुर्गा अष्टमी"],[10,15,"महर्षि वाल्मीकि जयंती"],[10,18,"करवा चौथ"],[10,28,"नरक चतुर्दशी"],[10,30,"गोवर्धन पूजा"],[10,31,"भाई दूज"],[11,4,"छठ पूजा"],[11,24,"गुरु तेग बहादुर शहीदी दिवस"],[12,12,"हज़रत अली जयंती"],[12,24,"क्रिसमस की पूर्व संध्या"]],"rhv":0,"sov":0,"ev":0}};
  const HOL_VAC = {"N":{"edu":[[1,1,14,"शीतकालीन अवकाश"],[5,17,31,"ग्रीष्मावकाश"],[6,1,30,"ग्रीष्मावकाश"],[12,25,31,"शीतकालीन अवकाश"]],"cbse":[[1,1,10,"शीतकालीन अवकाश"],[6,1,30,"ग्रीष्मावकाश"],[12,25,31,"शीतकालीन अवकाश"]],"hc":[[6,1,30,"ग्रीष्मकालीन अवकाश"],[12,25,31,"शीतकालीन अवकाश"]],"cc":[[6,1,30,"ग्रीष्मकालीन अवकाश (सिविल न्यायालय)"]]},"HP":{"edu":[[1,1,31,"शीतकालीन अवकाश (शीत क्षेत्र)"],[2,1,12,"शीतकालीन अवकाश (शीत क्षेत्र)"],[6,22,30,"ग्रीष्म/मानसून अवकाश"],[7,1,28,"ग्रीष्म/मानसून अवकाश"],[12,25,31,"शीतकालीन अवकाश"]],"cbse":[[1,1,10,"शीतकालीन अवकाश"],[6,1,30,"ग्रीष्मावकाश"]],"hc":[[6,1,30,"ग्रीष्मकालीन अवकाश"],[12,25,31,"शीतकालीन अवकाश"]],"cc":[[1,1,31,"शीतकालीन अवकाश (शीत क्षेत्र)"]]},"JK":{"edu":[[1,1,31,"शीतकालीन अवकाश"],[2,1,28,"शीतकालीन अवकाश"],[12,15,31,"शीतकालीन अवकाश"]],"cbse":[[1,1,31,"शीतकालीन अवकाश"],[2,1,28,"शीतकालीन अवकाश"],[12,15,31,"शीतकालीन अवकाश"]],"hc":[[1,1,31,"शीतकालीन अवकाश"],[2,1,15,"शीतकालीन अवकाश"],[12,20,31,"शीतकालीन अवकाश"]],"cc":[[1,1,31,"शीतकालीन अवकाश"]]},"W":{"edu":[[5,1,31,"ग्रीष्मावकाश"],[6,1,13,"ग्रीष्मावकाश"],[10,25,31,"दीपावली अवकाश"],[11,1,7,"दीपावली अवकाश"]],"cbse":[[5,1,31,"ग्रीष्मावकाश"],[6,1,6,"ग्रीष्मावकाश"],[10,27,31,"दीपावली अवकाश"],[11,1,3,"दीपावली अवकाश"]],"hc":[[5,10,31,"ग्रीष्मकालीन अवकाश"],[6,1,6,"ग्रीष्मकालीन अवकाश"],[10,25,31,"दीपावली अवकाश"],[11,1,7,"दीपावली अवकाश"],[12,25,31,"क्रिसमस अवकाश"]],"cc":[[5,10,31,"ग्रीष्मकालीन अवकाश"],[6,1,6,"ग्रीष्मकालीन अवकाश"]]},"S":{"edu":[[4,24,30,"ग्रीष्मावकाश"],[5,1,31,"ग्रीष्मावकाश"],[10,2,10,"दशहरा अवकाश"]],"cbse":[[4,17,30,"ग्रीष्मावकाश"],[5,1,31,"ग्रीष्मावकाश"],[10,6,10,"दशहरा अवकाश"]],"hc":[[5,1,31,"ग्रीष्मकालीन अवकाश"],[12,25,31,"क्रिसमस अवकाश"]],"cc":[[5,1,31,"ग्रीष्मकालीन अवकाश"]]},"E":{"edu":[[5,15,31,"ग्रीष्मावकाश"],[6,1,10,"ग्रीष्मावकाश"],[10,5,16,"पूजा अवकाश"],[12,24,31,"शीतकालीन अवकाश"]],"cbse":[[5,15,31,"ग्रीष्मावकाश"],[6,1,15,"ग्रीष्मावकाश"],[10,5,12,"पूजा अवकाश"],[12,25,31,"शीतकालीन अवकाश"]],"hc":[[5,22,31,"ग्रीष्मकालीन अवकाश"],[6,1,6,"ग्रीष्मकालीन अवकाश"],[10,2,31,"पूजा अवकाश"],[12,25,31,"शीतकालीन अवकाश"]],"cc":[[10,5,16,"पूजा अवकाश"]]}};
  const HOL_DB_YEAR = 2027;
  const pchHolSrcCache = { code: null, list: [] };
  function pchHolBuildSources(code) {
    const r = HOL_DB[code];
    if (!r) return HOL_STATE_SOURCES[code] || [];
    const Y = HOL_DB_YEAR;
    const days = rows => (rows || []).map(x => [Y, x[0], x[1], x[2]]);
    const vac = HOL_VAC[r.reg] || {};
    const vr = cat => (vac[cat] || []).map(x => [Y, x[0], x[1], x[2], x[3]]);
    const out = [];
    if (HOL_STATE_SOURCES[code]) HOL_STATE_SOURCES[code].forEach(src => out.push(src));   // verified tables kept as they are
    else {
      const S = [[2026, 12, 25, 'क्रिसमस']].concat(days(r.s));   // the data year is 2027; Christmas closes every state's offices
      out.push({ cat: 'state', days: S, est: !r.sv });
      out.push({ cat: 'cc', days: S, ranges: vr('cc'), est: true });
      out.push({ cat: 'hc', days: S, ranges: vr('hc'), est: true });
      out.push({ cat: 'cbse', days: S, ranges: vr('cbse'), est: true });
      if (r.ev) out.push({ cat: 'edu', days: days(r.edu), ranges: (r.eduR || []).map(x => [Y, x[0], x[1], x[2], x[3]]) });
      else out.push({ cat: 'edu', days: S, ranges: vr('edu'), est: true });
      out.push({ cat: 'bank', days: r.bv ? days(r.b) : S.concat([[Y, 4, 1, 'बैंक खातों का वार्षिक समापन']]), est: !r.bv });
      out.push({ cat: 'central', days: days(r.c), est: !r.cv });
    }
    // India Post observes the Central Government list of its state (14 compulsory + the state's 3)
    out.push({ cat: 'post', days: days(r.c), est: !r.cv });
    out.push({ cat: 'rhc', days: days(r.rh), est: !r.rhv });
    out.push({ cat: 'rhs', days: days(r.so), est: !r.sov });
    return out;
  }
  function pchHolStateSources() {
    const code = pchStateCode(PCH.state);
    if (pchHolSrcCache.code !== code) { pchHolSrcCache.code = code; pchHolSrcCache.list = code ? pchHolBuildSources(code) : []; }
    return pchHolSrcCache.list;
  }
  // Categories of the selected state whose dates are estimates (no official 2027 list found yet)
  function pchHolEstCats() {
    const est = {}, real = {};
    pchHolStateSources().forEach(src => { if (src.est) est[src.cat] = 1; else real[src.cat] = 1; });
    return HOL_CAT_ORDER.filter(c => est[c] && !real[c]);
  }
  // Categories available for the selected location (national + those of its state's lists), in display order.
  function pchHolCatsHere() {
    const here = {};
    pchHolStateSources().forEach(function (src) { here[src.cat] = 1; });
    return HOL_CAT_ORDER.filter(function (c) { return HOL_NATIONAL_CATS[c] || here[c]; });
  }
  // Chip text: the state's own name for a category (e.g. RBSE for Rajasthan's education board), else the generic one.
  function pchHolCatLabel(c) {
    const src = pchHolStateSources().filter(function (x) { return x.cat === c && x.label; })[0];
    return src ? src.label : HOL_CAT_LABEL[c];
  }

  // Lunar/Hindu-calendar holidays, matched off the already-computed
  // Vrat/Tyohar events by label text (and masa/paksha where the label
  // is a generic one reused across months, e.g. "पूर्णिमा व्रत").
  // `states`, where present, limits the rule to those states.
  // Never shown as holidays themselves: in CALENDAR mode they only tell the builder which published-list
  // dates the Panchang places one day apart (see computedLunar in pchBuildPublicHolidays).
  // Dates (UTC-midnight ms) that carry Vaishnava Janmashtami in the current build: the day before such a
  // date is not listed as the Janmashtami holiday (the government list follows the Vaishnava day).
  let pchHolVaishnavJanm = {};
  const HOL_LUNAR_RULES = [
    { test: ev => ev.label.indexOf('होली (धुलंडी') !== -1, name: 'होली', cats: ['state'] },
    { test: ev => ev.label.indexOf('राम नवमी') !== -1, name: 'राम नवमी', cats: ['state'] },
    { test: ev => ev.label.indexOf('महावीर जयंती') !== -1, name: 'महावीर जयंती', cats: ['state'] },
    { test: ev => ev.label.indexOf('बुद्ध पूर्णिमा') !== -1, name: 'बुद्ध पूर्णिमा', cats: ['state'] },
    { test: ev => ev.label.indexOf('श्री कृष्ण जन्माष्टमी') !== -1 && !pchHolVaishnavJanm[+ev.dateObj + 86400000], name: 'जन्माष्टमी', cats: ['state'] },
    { test: ev => (ev.label.indexOf('गणेश चतुर्थी') !== -1 || ev.label.indexOf('विनायक चतुर्थी') !== -1) && ev.masa === 'भाद्रपद', name: 'गणेश चतुर्थी', cats: ['state'], states: HOL_REGION_MAHA_GOA },
    { test: ev => ev.label.indexOf('विजयादशमी') !== -1, name: 'दशहरा (विजयादशमी)', cats: ['state'] },
    { test: ev => ev.label.indexOf('दीपावली (अमावस्या)') !== -1, name: 'दीपावली', cats: ['state'] },
    { test: ev => ev.label.indexOf('नरक चतुर्दशी') !== -1, name: 'नरक चतुर्दशी (छोटी दीपावली)', cats: ['bank'], states: HOL_REGION_HINDI_BELT },
    { test: ev => ev.label.indexOf('गोवर्धन पूजा') !== -1, name: 'गोवर्धन पूजा', cats: ['bank', 'state'], states: HOL_REGION_HINDI_BELT },
    { test: ev => ev.label.indexOf('भाई दूज') !== -1, name: 'भाई दूज', cats: ['bank', 'state'], states: HOL_REGION_HINDI_BELT },
    { test: ev => ev.label.indexOf('महाशिवरात्रि') !== -1, name: 'महाशिवरात्रि', cats: ['state'] },
    { test: ev => ev.label.indexOf('कार्तिक पूर्णिमा') !== -1, name: 'गुरु नानक जयंती', cats: ['state'] },
    { test: ev => ev.label.indexOf('रक्षाबंधन') !== -1, name: 'रक्षाबंधन', cats: ['bank'], states: HOL_REGION_HINDI_BELT }
  ];

  // Single gate used everywhere a rule may carry a `states` whitelist.
  // No `states` field => nationwide => always allowed.
  function pchStateAllowed(rule) {
    if (!rule.states) return true;
    const code = pchStateCode(PCH.state);
    return !!code && rule.states.indexOf(code) !== -1;
  }

  function pchBuildPublicHolidays(daysAhead, startYMD, vratEvents, opts) { // optional: local {y,m,d} start + the vrat events to derive lunar holidays from; opts.calc = true -> CALENDAR mode: tithi-based dates follow the Panchang calculation (the Vrat/Tyohar list); default = HOLIDAY LIST mode: dates follow the published lists
    const tz = (PCH && PCH.tzOffsetMin) || 330;
    const nowBase = (PCH && PCH.customDateTime) ? PCH.customDateTime.getTime() : Date.now();
    const localNow = new Date(nowBase + tz * 60000);
    const y = startYMD ? startYMD.y : localNow.getUTCFullYear(), m = startYMD ? startYMD.m : localNow.getUTCMonth(), d = startYMD ? startYMD.d : localNow.getUTCDate();
    const todayUTC = Date.UTC(y, m, d);
    const cutoffUTC = todayUTC + daysAhead * 86400000;
    const merged = {}; // key: 'YYYY-M-D' -> { dateObj, name (display title), cats:Set (every body that declared a holiday), entries:[{name,cats}], ruleLabels:[] }

    const calcMode = !!(opts && opts.calc);
    const computedLunar = []; // [{ ms, name }] — tithi-computed holidays (used in calc mode to out-rank published-list dates one day off)
    if (calcMode) {
      pchHolVaishnavJanm = {};
      (vratEvents || PCH_VRAT_EVENTS || []).forEach(ev => { if (ev.label.indexOf('वैष्णव श्री कृष्ण जन्माष्टमी') !== -1) pchHolVaishnavJanm[+ev.dateObj] = true; });
      (vratEvents || PCH_VRAT_EVENTS || []).forEach(ev => {
        for (let i = 0; i < HOL_LUNAR_RULES.length; i++) {
          const rule = HOL_LUNAR_RULES[i];
          if (rule.test(ev) && pchStateAllowed(rule)) computedLunar.push({ ms: Date.UTC(ev.dateObj.getUTCFullYear(), ev.dateObj.getUTCMonth(), ev.dateObj.getUTCDate()), name: rule.name });
        }
      });
    }
    // fromState = true: the row comes from the selected state's own verified list (HOL_STATE_SOURCES), which may carry
    // any category. National lists may only carry the national categories (central / bank / post), so a 'state' tag in
    // a national table never shows a state holiday outside that state.
    function addEvent(dateUTCms, name, cats, fromState, est) {
      if (dateUTCms < todayUTC || dateUTCms > cutoffUTC) return;
      if (calcMode && name === 'दीपावली अवकाश') return; // Diwali vacation spans are shown in the Holiday list only, not in the calendar
      if (calcMode && computedLunar.some(c => c.name === name && Math.abs(c.ms - dateUTCms) === 86400000)) return;
      cats = cats.filter(c => fromState || HOL_NATIONAL_CATS[c]);
      if (!cats.length) return;
      const dObj = new Date(dateUTCms);
      const key = dObj.getUTCFullYear() + '-' + dObj.getUTCMonth() + '-' + dObj.getUTCDate(); // ONE row per date
      if (!merged[key]) merged[key] = { dateObj: dObj, name: name, cats: new Set(), catEst: {}, entries: [], ruleLabels: [] };
      cats.forEach(c => { merged[key].cats.add(c); merged[key].catEst[c] = (c in merged[key].catEst) ? (merged[key].catEst[c] && !!est) : !!est; });
      merged[key].entries.push({ name: name, ncats: cats.length, cats: cats.slice() });
    }

    // National lists (every location) and the selected state's own verified lists (state government, school boards,
    // courts, state-chosen central holidays). The order of the calls is kept as it was, because it breaks ties when a
    // date's title is chosen below.
    const addList = (rows, cats, fromState, est) => rows.forEach(h => addEvent(Date.UTC(h[0], h[1] - 1, h[2]), h[3], cats, fromState, est));
    const addRanges = (ranges, cats, fromState, est) => ranges.forEach(r => { for (let dd = r[2]; dd <= r[3]; dd++) addEvent(Date.UTC(r[0], r[1] - 1, dd), r[4], cats, fromState, est); });
    const stateSources = pchHolStateSources();
    // The state's lists (except its central-office extras, which follow the national central list)
    stateSources.forEach(src => { if (src.cat === 'central') return; addList(src.days || [], [src.cat], true, src.est); addRanges(src.ranges || [], [src.cat], true, src.est); });
    // Banks — holidays common to every state (2nd/4th Saturdays, national days)
    addList(HOL_BANK, ['bank']);
    // Central Government offices — the 14 compulsory gazetted holidays (India Post observes them too), then the state's own additional ones
    addList(HOL_CENTRAL, ['central', 'post']);
    stateSources.forEach(src => { if (src.cat === 'central') { addList(src.days || [], ['central'], true, src.est); addRanges(src.ranges || [], ['central'], true, src.est); } });

    // One row per date. Title = the Panchang's own Vrat/Tyohar title for that day; the chips list every body
    // (court, bank, school board…) that declared a holiday, whatever name it used for it.
    const vr = vratEvents || PCH_VRAT_EVENTS || [];
    const vrByDate = {};
    vr.forEach(ev => {
      const dd = ev.dateObj, k = dd.getUTCFullYear() + '-' + dd.getUTCMonth() + '-' + dd.getUTCDate();
      (vrByDate[k] = vrByDate[k] || []).push(ev.label);
    });
    const HOL_STOP = { 'अवकाश': 1, 'ऐच्छिक': 1, 'प्रतिबंधित': 1, 'ग्रीष्मावकाश': 1, 'ग्रीष्मकालीन': 1, 'पूर्व': 1, 'संध्या': 1, 'जयंती': 1, 'दिवस': 1, 'पूजा': 1, 'व्रत': 1, 'अनुमानित': 1, 'शनिवार': 1, 'रविवार': 1, 'साप्ताहिक': 1,
      'द्वितीय': 1, 'चतुर्थ': 1, 'प्रथम': 1, 'शीतकालीन': 1, 'मध्यावधि': 1, 'उत्सव': 1, 'नहीं': 1, 'शरदकालीन': 1 };
    const tokensOf = n => n.replace(/[()\/\-—,.।]/g, ' ').split(/\s+/).filter(t => t.length > 2 && !HOL_STOP[t]);
    const isWeekend = n => n.indexOf('शनिवार') !== -1 || n.indexOf('रविवार') !== -1;
    const list = Object.keys(merged).map(k => {
      const ev = merged[k];
      let title = ev.ruleLabels[0] || '';
      if (!title) {
        const toks = [];
        ev.entries.forEach(e => tokensOf(e.name).forEach(t => toks.push(t)));
        title = (vrByDate[k] || []).filter(l => toks.some(t => l.indexOf(t) !== -1))[0] || '';
      }
      if (!title) {
        const best = ev.entries.slice().sort((a, b) => {
          const sa = (isWeekend(a.name) ? 0 : 4) + (a.name.indexOf('प्रतिबंधित') === -1 ? 2 : 0) + (a.name.indexOf('अवकाश') === -1 || a.name.indexOf('प्रतिबंधित') !== -1 ? 1 : 0);
          const sb = (isWeekend(b.name) ? 0 : 4) + (b.name.indexOf('प्रतिबंधित') === -1 ? 2 : 0) + (b.name.indexOf('अवकाश') === -1 || b.name.indexOf('प्रतिबंधित') !== -1 ? 1 : 0);
          const ra = a.cats.every(c => HOL_RESTRICTED_CATS[c]) ? 0 : 8, rb = b.cats.every(c => HOL_RESTRICTED_CATS[c]) ? 0 : 8;
          return (rb + sb) - (ra + sa) || b.ncats - a.ncats;
        })[0];
        title = best.name;
      }
      ev.name = title;
      // Second / fourth Saturday: if it is not already the row's title, keep it as a note (with the bodies that observe it)
      const sat = {};
      ev.entries.forEach(e => {
        if (e.name.indexOf('शनिवार') === -1 || title.indexOf(e.name) !== -1) return;
        const s = sat[e.name] = sat[e.name] || new Set();
        (e.cats || []).forEach(c => s.add(c));
      });
      ev.satNotes = Object.keys(sat).map(n => ({ name: n, cats: sat[n] }));
      return ev;
    });
    list.sort((a, b) => a.dateObj - b.dateObj);
    return list;
  }

  // activeCat: the filter chosen on the Public Holidays page; that institution's chip in each row looks like the active filter chip
  function pchHolidayChipsHTML(catsSet, catEst, activeCat) {
    return HOL_CAT_ORDER.filter(c => catsSet.has(c)).map(c => '<span class="hol-chip' + (HOL_RESTRICTED_CATS[c] ? ' hol-chip--rh' : '') + (catEst && catEst[c] ? ' hol-chip--est' : '') + (activeCat && activeCat !== 'all' && c === activeCat ? ' hol-chip--active' : '') + '">'
      + pchHolCatLabel(c) + (catEst && catEst[c] ? ' (अनुमानित)' : '') + '</span>').join('');
  }

  // Title shown in the holiday list: the row's title, then ", द्वितीय शनिवार" when a 2nd/4th Saturday holiday falls on the same date
  function pchHolidayTitle(ev) {
    return ev.name + (ev.satNotes || []).map(n => ', ' + n.name).join('');
  }

  function pchHolidayItemHTML(ev, activeCat) {
    const dObj = ev.dateObj;
    const dayNum = dObj.getUTCDate();
    const monthShort = MONTH_NAMES_HI[dObj.getUTCMonth()].slice(0, 3);
    return '<div class="hol-item" data-day="' + dayNum + '">'
      + '<div class="hol-date-badge"><span class="vrat-date-num">' + dayNum + '</span><span class="vrat-date-mon">' + monthShort + '</span></div>'
      + '<div class="hol-info"><div class="hol-name">' + pchHolidayTitle(ev) + pchEvTag(ev) + '</div><div class="hol-chips">' + pchHolidayChipsHTML(ev.cats, ev.catEst, activeCat) + '</div></div>'
      + '</div>';
  }

  let PCH_HOLIDAY_EVENTS = [];

  window.pchRenderHolidays = function pchRenderHolidays() {
    const tz = (PCH && PCH.tzOffsetMin) || 330;
    const nowBase = (PCH && PCH.customDateTime) ? PCH.customDateTime.getTime() : Date.now();
    const localNow = new Date(nowBase + tz * 60000);
    const daysAhead = Math.max(60, pchVratDaysAhead(localNow));
    if (!PCH_VRAT_EVENTS.length) PCH_VRAT_EVENTS = pchBuildVratTyoharList(pchVratDaysAhead(localNow));
    PCH_HOLIDAY_EVENTS = pchBuildPublicHolidays(daysAhead);
    const listEl = document.getElementById('pch-holiday-list');
    if (!listEl) return;
    const upcoming = PCH_HOLIDAY_EVENTS.filter(ev => Array.from(ev.cats).some(c => !HOL_RESTRICTED_CATS[c])).slice(0, 3);
    listEl.innerHTML = upcoming.length
      ? upcoming.map(ev => pchHolidayItemHTML(ev)).join('')   // home card: no filter, no active chip
      : '<div style="padding:10px 2px; color:var(--ink-soft); font-size:13px;">कोई आगामी अवकाश नहीं मिला।</div>';
  };

  let pchHolFilter = 'all';

  // Full holiday list: one calendar month at a time (current month first), same bounds as the calendar.
  const pchHolMon = { y: 0, m: 0, swipeBound: false };

  function pchRenderHolidaysFull(dir) {
    const y = pchHolMon.y, m = pchHolMon.m;
    const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const events = pchBuildPublicHolidays(dim - 1, { y: y, m: m, d: 1 }, pchVratMonthEventsCached(y, m));

    const titleEl = document.getElementById('hol-month-title');
    if (titleEl) titleEl.textContent = MONTH_NAMES_HI[m] + ' ' + y;
    const prevB = document.getElementById('hol-month-prev'), nextB = document.getElementById('hol-month-next');
    if (prevB) prevB.disabled = Date.UTC(y, m, 1) <= pchCalMinUTC();
    if (nextB) nextB.disabled = Date.UTC(y, m + 1, 1) > pchCalMaxUTC();

    // Filter chips row: only the categories that exist for the selected location
    const catsHere = pchHolCatsHere();
    if (pchHolFilter !== 'all' && catsHere.indexOf(pchHolFilter) === -1) pchHolFilter = 'all';   // e.g. the place moved to another state
    const filterRow = document.getElementById('hol-filter-row');
    if (filterRow) {
      const chips = [{ id: 'all', label: 'सभी' }].concat(catsHere.map(c => ({ id: c, label: pchHolCatLabel(c) })));
      filterRow.innerHTML = chips.map(c => '<button class="hol-filter-btn' + (pchHolFilter === c.id ? ' active' : '') + '" onclick="pchSetHolFilter(\'' + c.id + '\')">' + c.label + '</button>').join('');
    }

    const scopeNote = document.getElementById('hol-scope-note');
    if (scopeNote) {
      const hasState = pchHolStateSources().length > 0;
      const estAll = hasState ? pchHolEstCats() : [];
      const estCats = estAll.filter(c => c !== 'central' && c !== 'post');
      scopeNote.textContent = !hasState
        ? 'आपके चयनित स्थान' + (PCH.state ? ' (' + PCH.state + ')' : '') + ' का राज्य पहचाना नहीं जा सका, इसलिए केवल राष्ट्रीय स्तर के अवकाश दिखाए जा रहे हैं।'
        : (estCats.length ? '"(अनुमानित)" वाली श्रेणियों (' + estCats.map(pchHolCatLabel).join(', ') + ') की 2027 की आधिकारिक सूची अभी उपलब्ध नहीं है; इनकी तिथियाँ 2027 के त्योहारों और राज्य के सामान्य अवकाश-क्रम से अनुमानित हैं।' : '')
        + (estAll.indexOf('central') !== -1 ? ' केंद्र सरकार के 14 अनिवार्य अवकाश आधिकारिक हैं; राज्य के लिए चुने गए 3 अतिरिक्त अवकाश अनुमानित हैं।' : '')
        + (hasState ? ' प्रतिबंधित/ऐच्छिक अवकाश के दिन दफ़्तर खुले रहते हैं।' : '');
      scopeNote.textContent = scopeNote.textContent.trim();
      scopeNote.hidden = !scopeNote.textContent;
    }
    const filtered = pchHolFilter === 'all' ? events : events.filter(ev => ev.cats.has(pchHolFilter));
    const listEl = document.getElementById('hol-full-list');
    if (!listEl) return;
    listEl.innerHTML = filtered.length
      ? filtered.map(ev => pchHolidayItemHTML(ev, pchHolFilter)).join('')
      : '<div style="padding:10px 2px; color:var(--ink-soft); font-size:13px;">इस माह इस श्रेणी में कोई अवकाश नहीं मिला।</div>';
    if (dir) {
      listEl.classList.remove('pch-cal-in-next', 'pch-cal-in-prev');
      void listEl.offsetWidth;
      listEl.classList.add(dir > 0 ? 'pch-cal-in-next' : 'pch-cal-in-prev');
    }
  }

  window.pchHolNav = function (dir) {
    let y = pchHolMon.y, m = pchHolMon.m + dir;
    if (m < 0) { m = 11; y--; } else if (m > 11) { m = 0; y++; }
    if (Date.UTC(y, m + 1, 0) < pchCalMinUTC() || Date.UTC(y, m, 1) > pchCalMaxUTC()) return;
    pchHolMon.y = y; pchHolMon.m = m;
    pchRenderHolidaysFull(dir);
  };

  function pchHolBindSwipe() {
    return;   // replaced by the finger-following carousel (spSwipeSetup 'hol', end of file)
    if (pchHolMon.swipeBound) return;
    const el = document.getElementById('page-holidays');
    if (!el) return;
    pchHolMon.swipeBound = true;
    let sx = 0, sy = 0, st = 0;
    el.addEventListener('touchstart', function (e) { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); }, { passive: true });
    el.addEventListener('touchend', function (e) {
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - st < 700) window.pchHolNav(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  window.pchSetHolFilter = function pchSetHolFilter(id) {
    pchHolFilter = id;
    pchRenderHolidaysFull();
    spAnimIn(document.getElementById('hol-full-list'), 'sp-list-in');
  };

  window.showHolidaysFull = function showHolidaysFull() {
    pchHolFilter = 'all';
    const t = pchSelMonthInRange();
    pchHolMon.y = t.y; pchHolMon.m = t.m;       // open on the selected date's month
    pchHolBindSwipe();
    spDetailOpening('page-holidays');
    pchRenderHolidaysFull();
    showSecondaryPage('page-holidays');
    spDetailOpened();
    pchScrollToLive('page-holidays', pchItemForSelDay('#hol-full-list .hol-item', { y: t.y, m: t.m }));   // same rule as Hora, target = selected date
  };

  /* ══════════════════════════════════════════════════════════════════
     PANCHANG CALENDAR MODULE (Phase 1)
     Month grid shown at the very top of the Panchang page. Selectable
     range: first day of the current month … last day of the month after
     next (rolling window shared with the Vrat/Holiday lists).
     Per-day tithi in the grid is computed OFFLINE at an approximate local
     sunrise (pchApproxSunriseSetMin) — no network call per cell. ── */
  const PCH_CAL_DOW = ['रवि','सोम','मंगल','बुध','गुरु','शुक्र','शनि'];
  const pchCal = { open: false, y: 0, m: 0, sel: null, cache: {}, monthCache: {}, sig: '', token: 0, loading: false, sunInfo: null, swipeBound: false, locKey: '', followNow: false, nowStamp: 0, nowTimer: null };

  function pchCalTz() { return (PCH && PCH.tzOffsetMin) || 330; }
  function pchCalToday() {
    const t = new Date(Date.now() + pchCalTz() * 60000);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
  }
  function pchCalMinUTC() { const t = pchCalToday(); return Date.UTC(t.y, t.m - 1, 1); }   // one month back from the current month
  function pchCalMaxUTC() {
    // Month navigation runs to the end of December 2027 (or the rolling window, if that ever reaches further).
    const t = pchCalToday();
    return Math.max(Date.UTC(2027, 12, 0), pchWindowEndUTC(t.y, t.m));
  }
  function pchCalSunriseJD(y, m, d) {
    const tz = pchCalTz();
    const sr = pchApproxSunriseSetMin(y, m, d, tz);
    return julianDay(new Date(Date.UTC(y, m, d) + (sr.rise - tz) * 60000));
  }
  function pchCalDayInfo(y, m, d) {
    const key = y + '-' + m + '-' + d + '|' + PCH.lat + ',' + PCH.lon + '|' + pchCalTz();
    if (pchCal.cache[key]) return pchCal.cache[key];
    const jd = pchCalSunriseJD(y, m, d);
    const lon = sunMoonLongitudes(jd);
    const t = getTithi(lon.sun, lon.moon);
    // Special rule (Purnima / Amavasya only): if the tithi at this day's sunrise is the one BEFORE
    // Purnima (13) / Amavasya (28) and at the next sunrise it is already the one AFTER (15 / 0), then
    // Purnima / Amavasya started after this sunrise and ended before the next one, so it never shows
    // as a tithi name on any date. Mark this day (the day it started) so the moon icon is drawn here.
    let skipped = '';
    if (t.index === 13 || t.index === 28) {
      const lon2 = sunMoonLongitudes(pchCalSunriseJD(y, m, d + 1));
      const nextIdx = getTithi(lon2.sun, lon2.moon).index;
      if (t.index === 13 && nextIdx === 15) skipped = 'purnima';
      else if (t.index === 28 && nextIdx === 0) skipped = 'amavasya';
    }
    return (pchCal.cache[key] = { name: t.name, idx: t.index, krishna: t.index >= 15, nak: getNakshatra(lon.moon, jd), skipped: skipped });
  }
  // Purnimant masa for every day of a month, looked up per day with the app's
  // own getPurnimantMasa (so it matches the Vrat list / header in every year,
  // including adhik-masa years). Cached per month; costs well under 1 ms/month.
  function pchCalMonthMasa(y, m) {
    const key = 'masa|' + y + '-' + m + '|' + PCH.lat + ',' + PCH.lon + '|' + pchCalTz();
    if (pchCal.cache[key]) return pchCal.cache[key];
    const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), out = [];
    for (let d = 1; d <= dim; d++) out.push(getPurnimantMasa(pchCalSunriseJD(y, m, d), pchCalDayInfo(y, m, d).idx));
    return (pchCal.cache[key] = out);
  }
  // ── Phase 3: vrat / tyohar / holiday data for the visible month ──
  // Uses the SAME builders as the home-page lists (so both always agree),
  // pointed at an explicit month via their optional start argument.
  // Neighbour months are prepared in small pieces while the phone is idle — never during a swipe or a page slide —
  // so a later swipe finds them ready and nothing steals a frame from an animation.
  const pchIdleQ = []; let pchIdleOn = false;
  function pchIdleBusy() { return !!(window.spSwipeBusy || (typeof spNavAnim !== 'undefined' && spNavAnim)); }
  function pchIdleRun(dl) {
    while (pchIdleQ.length && !pchIdleBusy() && dl.timeRemaining() > 4) { const f = pchIdleQ.shift(); try { f(); } catch (e) { /* ignore */ } }
    pchIdleOn = false;
    if (pchIdleQ.length) pchIdleKick(pchIdleBusy() ? 400 : 0);
  }
  function pchIdleKick(wait) {
    if (pchIdleOn) return; pchIdleOn = true;
    setTimeout(function () {
      if (window.requestIdleCallback) window.requestIdleCallback(pchIdleRun);
      else pchIdleRun({ timeRemaining: function () { return 8; } });
    }, wait || 0);
  }
  function pchCalPrefetchAround(y, m) {
    pchIdleQ.push(function () { pchVratMonthEventsCached(y, m); });   // this month's Vrat list too (the Vrat page opens on it)
    [1, -1].forEach(function (d) {
      const t = new Date(Date.UTC(y, m + d, 1)), yy = t.getUTCFullYear(), mm = t.getUTCMonth();
      if (Date.UTC(yy, mm + 1, 0) < pchCalMinUTC() || Date.UTC(yy, mm, 1) > pchCalMaxUTC()) return;
      const dim = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
      for (let day = 1; day <= dim; day++) pchIdleQ.push(function () { pchCalDayInfo(yy, mm, day); });   // one date at a time
      pchIdleQ.push(function () { pchCalMonthData(yy, mm); });
      pchIdleQ.push(function () { pchVratMonthEventsCached(yy, mm); });
    });
    pchIdleKick(300);
  }
  function pchCalMonthData(y, m) {
    const key = y + '-' + m + '|' + PCH.lat + ',' + PCH.lon + '|' + (PCH.state || '') + '|' + pchCalTz();
    if (pchCal.monthCache[key]) return pchCal.monthCache[key];
    const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const days = {}; // day-of-month -> { vrat: label|'', govt: bool, hol: [{name, cats}] }
    const slot = function (d) { return days[d] || (days[d] = { vrat: '', govt: false, hol: [] }); };
    // start one day early so the builder sees the previous day's tithi when judging a festival at the month edge
    // (2 days early / 2 days late, so a festival just outside the month can still be matched against a holiday on the edge)
    const prev = new Date(Date.UTC(y, m, -1));
    const vrat = pchBuildVratTyoharList(dim + 3, { y: prev.getUTCFullYear(), m: prev.getUTCMonth(), d: prev.getUTCDate() });
    vrat.forEach(function (ev) {
      const l = ev.dateObj;                                  // vrat dateObj = UTC midnight of the local date
      if (l.getUTCFullYear() !== y || l.getUTCMonth() !== m) return;
      const s = slot(l.getUTCDate());
      s.vrat = ev.label;
    });
    // holiday dateObj = UTC midnight of the local date (same convention)
    pchBuildPublicHolidays(dim - 1, { y: y, m: m, d: 1 }, vrat).forEach(function (ev) { // published-list dates (red marks); tithi festival names still come from the Panchang (s.vrat)
      const s = slot(ev.dateObj.getUTCDate());
      // Calendar shows ONLY Central / State government holidays (other bodies' holidays stay in the Holiday list)
      if (!(ev.cats.has('central') || ev.cats.has('state'))) return;
      // Panchang is the authority for festival dates: if the same festival is dated on a different day by the
      // Panchang (within ±2 days), this day stays red (govt holiday) but does NOT carry the festival's label.
      const hd = ev.dateObj.getTime();
      const hidden = ev.entries.length > 0 && ev.entries.every(function (en) {
        const toks = pchCalHolTokens(en.name);
        if (!toks.length) return false;
        return vrat.some(function (v) {
          const diff = Math.round((v.dateObj.getTime() - hd) / 86400000);
          return diff !== 0 && Math.abs(diff) <= 2 && toks.some(function (t) { return v.label.indexOf(t) !== -1; });
        });
      });
      s.hol.push({ name: ev.name, hidden: hidden, cats: new Set(['central', 'state'].filter(c => ev.cats.has(c))) });
      s.govt = true; // central / state govt holiday → red date, like Sunday
    });
    return (pchCal.monthCache[key] = { days: days });
  }
  // Significant words of a holiday name, used to find the same festival in the Panchang's own list.
  const PCH_CAL_HOL_STOP = { 'अवकाश':1, 'जयंती':1, 'दिवस':1, 'पूजा':1, 'व्रत':1, 'गुरु':1, 'शनिवार':1, 'रविवार':1, 'द्वितीय':1, 'चतुर्थ':1, 'अनुमानित':1, 'उत्सव':1, 'नहीं':1 };
  function pchCalHolTokens(name) {
    return String(name).replace(/[()\/\-—,.।]/g, ' ').split(/\s+/).filter(function (t) { return t.length > 2 && !PCH_CAL_HOL_STOP[t]; });
  }
  // Short festival text for a cell: the vrat/tyohar if any, else the first holiday whose date agrees with the Panchang.
  function pchCalFestText(s) {
    if (!s) return '';
    const shown = s.hol.filter(function (h) { return !h.hidden; });
    const t = s.vrat || (shown.length ? shown[0].name : '');
    // New-Year events (those with a details panel in PCH_NEWYEAR_INFO) win the cell text
    const ny = t.split(', ').filter(function (x) { return PCH_NEWYEAR_INFO.some(function (i) { return x.indexOf(i.key) >= 0; }); })[0];
    return (ny || t).replace(/\s*\([^)]*\)/g, '').split(', ')[0] || '';
  }
  // Short masa names for the calendar cells
  const MASA_SHORT = {
    'चैत्र':'चै.', 'वैशाख':'वै.', 'ज्येष्ठ':'ज्ये.', 'आषाढ़':'आषा.',
    'श्रावण':'श्रा.', 'भाद्रपद':'भा.', 'आश्विन':'आश्वि.', 'कार्तिक':'का.',
    'मार्गशीर्ष':'मार्ग.', 'पौष':'पौ.', 'माघ':'मा.', 'फाल्गुन':'फा.'
  };
  // "कार्तिक कृष्ण पक्ष"  →  "का. कृ. प."
  function pchCalPakshaForms(masa, krishna) {
    const abbr = krishna ? 'कृ.' : 'शु.';
    return [(MASA_SHORT[masa] || masa) + ' ' + abbr + ' प.'];
  }
  // Pick, per cell, the longest form that fits that cell's real width (so it
  // adapts to phone/tablet/desktop). If even the shortest overflows (a long
  // masa name such as मार्गशीर्ष on a narrow phone) it wraps onto two lines
  // instead of being cut off with "…". A hidden/not-yet-laid-out calendar
  // (width 0) keeps the full form and is re-fitted when it gets a size.
  function pchCalFitPaksha() {
    // Same result as fitting cell by cell, but in rounds: write every cell, then read every cell (one layout per round,
    // not one per cell). The swipe's moving picture (.sp-swipe-ghost) is left alone.
    const els = Array.prototype.slice.call(document.querySelectorAll('#pch-cal-grid:not(.sp-swipe-ghost) .pch-cal-paksha'));
    const forms = els.map(function (el) { return el.getAttribute('data-p').split('|'); });
    const idx = els.map(function () { return 0; });
    els.forEach(function (el, k) { el.classList.remove('wrap'); el.textContent = forms[k][0]; });
    let todo = els.map(function (el, k) { return k; });
    while (todo.length) {
      const over = todo.filter(function (k) { const el = els[k]; return el.clientWidth && el.scrollWidth > el.clientWidth + 1; });   // reads
      todo = [];
      over.forEach(function (k) {                                                                                                 // writes
        if (idx[k] < forms[k].length - 1) { els[k].textContent = forms[k][++idx[k]]; todo.push(k); } else els[k].classList.add('wrap');
      });
    }
  }
  function pchCalBindFit() {
    let t = 0;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(pchCalFitPaksha, 120); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(pchCalFitPaksha); // web-font widths differ from the fallback
  }
  function pchCalAnimate(dir) {
    const g = document.getElementById('pch-cal-grid');
    g.classList.remove('pch-cal-in-next', 'pch-cal-in-prev');
    void g.offsetWidth;
    g.classList.add(dir > 0 ? 'pch-cal-in-next' : 'pch-cal-in-prev');
  }
  // Swipe left → next month, right → previous (mostly-horizontal, quick gestures only).
  function pchCalBindSwipe() {
    return;   // replaced by the finger-following carousel (spSwipeSetup 'cal', end of file)
    if (pchCal.swipeBound) return;
    const card = document.getElementById('pch-cal-grid').closest('.pch-cal-card');
    if (!card) return;
    pchCal.swipeBound = true;
    let sx = 0, sy = 0, st = 0;
    card.addEventListener('touchstart', function (e) { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); }, { passive: true });
    card.addEventListener('touchend', function (e) {
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - st < 700) window.pchCalNav(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  function pchCalIsToday(s) { const t = pchCalToday(); return s.y === t.y && s.m === t.m && s.d === t.d; }

  function pchCalRender() {
    const grid = document.getElementById('pch-cal-grid');
    if (!grid) return;
    const y = pchCal.y, m = pchCal.m;
    const today = pchCalToday(), minU = pchCalMinUTC(), maxU = pchCalMaxUTC();
    // weekday header of the selected date lights up like the selected date box (only while that date is on screen)
    const selDow = (pchCal.sel && pchCal.sel.y === y && pchCal.sel.m === m) ? new Date(Date.UTC(y, m, pchCal.sel.d)).getUTCDay() : -1;
    document.getElementById('pch-cal-dow').innerHTML = PCH_CAL_DOW.map(function (n, i) { return '<span' + (i === selDow ? ' class="is-sel"' : '') + '>' + n + '</span>'; }).join('');
    document.getElementById('pch-cal-month').textContent = MONTH_NAMES_HI[m] + ' ' + y;
    let md = null;
    try { md = pchCalMonthData(y, m); } catch (e) { console.error('Calendar vrat/holiday data failed:', e); }

    // Masa shown under the month name (first → last day; "A – B" if it changes mid-month)
    const dimM = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const masaOf = pchCalMonthMasa(y, m), ma = masaOf[0], mb = masaOf[dimM - 1];
    document.getElementById('pch-cal-sub').textContent = (ma === mb ? ma : ma + ' – ' + mb) + ' (पूर्णिमांत)';

    const lead = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    let html = '';
    for (let i = 0; i < lead; i++) html += '<div class="pch-cal-cell pch-cal-empty"></div>';
    for (let d = 1; d <= dim; d++) {
      const u = Date.UTC(y, m, d), info = pchCalDayInfo(y, m, d);
      const dow = (lead + d - 1) % 7;
      const isSel = pchCal.sel && pchCal.sel.y === y && pchCal.sel.m === m && pchCal.sel.d === d;
      const isToday = today.y === y && today.m === m && today.d === d;
      const cls = 'pch-cal-cell' + (dow === 0 ? ' is-sun' : '') + (isToday ? ' is-today' : '') + (isSel ? ' is-sel' : '') + (md && md.days[d] && md.days[d].govt ? ' is-hol' : '') + ((u < minU || u > maxU) ? ' is-dis' : '');
      const pk = pchCalPakshaForms(masaOf[d - 1], info.krishna), paksha = pk[0];
      const pakshaFull = masaOf[d - 1] + ' ' + (info.krishna ? 'कृष्ण' : 'शुक्ल') + ' पक्ष';
      html += '<button type="button" class="' + cls + '" onclick="pchCalSelect(' + y + ',' + m + ',' + d + ')" aria-label="' + d + ' ' + MONTH_NAMES_HI[m] + ' ' + pakshaFull + ' ' + info.name + '"'
            + (isSel ? ' aria-pressed="true"' : '') + '>'
            // Purnima / Amavasya: the moon gets its own grid column beside the date number (see .pch-cal-num.has-moon in styles.css)
            + (function () {
                const mk = (info.idx === 14 || info.skipped === 'purnima') ? 'is-purnima' : ((info.idx === 29 || info.skipped === 'amavasya') ? 'is-amavasya' : '');
                return mk ? '<span class="pch-cal-num has-moon"><span class="pch-cal-d">' + d + '</span><i class="pch-cal-moon ' + mk + '" aria-hidden="true"></i></span>'
                          : '<span class="pch-cal-num">' + d + '</span>';
              })()
            + '<span class="pch-cal-tithi' + (info.idx === 14 ? ' is-purnima' : (info.idx === 29 ? ' is-amavasya' : '')) + '">' + info.name + '</span><span class="pch-cal-paksha" data-p="' + pk.join('|') + '">' + paksha + '</span>'
            + '<span class="pch-cal-nak">' + info.nak + '</span><span class="pch-cal-fest">' + pchCalFestText(md && md.days[d]) + '</span></button>';
    }
    grid.innerHTML = html;
    pchCalFitPaksha();
    pchCalPrefetchAround(y, m);
    document.getElementById('pch-cal-prev').disabled = Date.UTC(y, m, 1) <= minU;
    document.getElementById('pch-cal-next').disabled = Date.UTC(y, m + 1, 1) > maxU;
    pchCal.sig = y + '-' + m + '|' + PCH.lat + ',' + PCH.lon + '|' + pchCalTz() + '|' + today.d;
  }

  // Location in the Geo card stays on ONE line. When it is wider than the room it has, it glides
  // sideways (ping-pong, pausing at both ends) so the whole name can be read. The slide distance and
  // speed are CSS variables read by the .is-sliding animation in styles.css.
  let pchGtFitKey = '', pchGtFitBound = false;
  function pchGtFitLoc() {
    const box = document.querySelector('.pch-gt-placeval'), el = document.getElementById('pch-cal-loc');
    if (!box || !el) return;
    if (!pchGtFitBound && typeof ResizeObserver !== 'undefined') {   // room changes (time text, rotation, resize)
      pchGtFitBound = true;
      new ResizeObserver(function () { pchGtFitLoc(); }).observe(box);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { pchGtFitKey = ''; pchGtFitLoc(); });
    }
    const room = box.clientWidth, full = el.offsetWidth;
    if (!room) return;                                   // hidden / not laid out yet; observer calls again
    const key = el.textContent + '|' + room + '|' + full;
    if (key === pchGtFitKey) return;                     // nothing changed: don't restart the animation
    pchGtFitKey = key;
    const over = full - room;
    box.classList.remove('is-sliding');
    if (over > 1) {
      box.style.setProperty('--pch-slide', '-' + Math.ceil(over + 2) + 'px');
      box.style.setProperty('--pch-slide-dur', Math.max(4, 3 + over / 25).toFixed(1) + 's');
      void box.offsetWidth;                              // restart the animation from the beginning
      box.classList.add('is-sliding');
    }
  }

  function pchCalUpdateInfo() {
    if (!pchCal.open || !pchCal.sel) return;
    const s = pchCal.sel, tz = pchCalTz(), wd = WEEKDAY_NAMES[new Date(Date.UTC(s.y, s.m, s.d)).getUTCDay()];
    document.getElementById('pch-cal-date').textContent = s.d + ' ' + MONTH_NAMES_HI[s.m] + ' ' + s.y + ', ' + wd;
    const inp = document.getElementById('pch-cal-time-input');
    let base = null, note = '', isSunrise = false, isLive = false;
    if (pchCal.loading) {
      note = 'सूर्योदय की पुष्टि हो रही है…';
    } else if (PCH.customDateTime) {
      base = PCH.customDateTime;
      const si = pchCal.sunInfo;
      if (pchCal.followNow) {
        isLive = true;
      } else if (si && Math.abs(si.sunrise.getTime() - base.getTime()) < 60000) {
        isSunrise = true;
        note = si.approx ? 'अनुमानित सूर्योदय' : '';
      }
    } else { base = new Date(); isLive = true; }
    if (base) inp.textContent = fmtTime(base, tz);   // read-only text, e.g. 8:15 AM
    document.getElementById('pch-cal-time-note').textContent = note || pchGpsNoticeText();
    [['pch-cal-btn-sunrise', isSunrise], ['pch-cal-btn-live', isLive]].forEach(function (p) {
      const b = document.getElementById(p[0]);
      if (b) { b.classList.toggle('is-active', p[1]); b.setAttribute('aria-pressed', p[1] ? 'true' : 'false'); }
    });
    const isGps = PCH.name === 'वर्तमान GPS स्थान';
    // GPS: show only the label (no place name). Manual: place name (+ state).
    // one line only: place name + two-letter state code (full state name only if no code is known);
    // too long for the space -> pchGtFitLoc() slides it
    const locText = isGps ? 'Current Location' : (PCH.name || '—') + (PCH.state ? ', ' + (pchStateCode(PCH.state) || PCH.state) : '');
    const locEl = document.getElementById('pch-cal-loc');
    if (locEl.textContent !== locText) locEl.textContent = locText;
    pchGtFitLoc();
  }

  // Tap on a date: today → back to Live; any other date → confirm that
  // day's sunrise from Open-Meteo (offline fallback if it can't answer),
  // set time = sunrise and recalculate the whole panchang.
  window.pchCalSelect = async function (y, m, d, forceSunrise) {
    if (Date.UTC(y, m, d) < pchCalMinUTC() || Date.UTC(y, m, d) > pchCalMaxUTC()) return;
    pchCalBlurTime();
    pchCal.followNow = false;
    pchCal.sel = { y: y, m: m, d: d };
    const token = ++pchCal.token;
    if (pchCalIsToday(pchCal.sel) && !forceSunrise) {
      pchCal.loading = false; pchCal.sunInfo = null;
      pchCalRender();
      window.pchResetToLiveDateTime();
      pchCalUpdateInfo();
      return;
    }
    pchCal.loading = true;
    pchCalRender(); pchCalUpdateInfo();
    const ds = y + '-' + pad2(m + 1) + '-' + pad2(d);
    const r = await pchSunTimesWithFallback(ds);
    if (token !== pchCal.token) return; // user tapped another date meanwhile
    pchCal.loading = false;
    pchCal.sunInfo = { sunrise: r.sunrise, approx: !!r.approx };
    PCH.customDateTime = r.sunrise;
    pchBusy.show('calc');
    pchCalUpdateInfo();
    pchRunCalculation();
  };
  // Time picker: any time on the selected date (location's own clock).
  window.pchCalTimeChanged = function (v) {
    if (!v || !pchCal.sel || PCH.lat === null) return;
    pchCal.followNow = false;
    const hm = v.split(':').map(Number), s = pchCal.sel;
    PCH.customDateTime = new Date(Date.UTC(s.y, s.m, s.d, hm[0], hm[1]) - pchCalTz() * 60000);
    pchBusy.show('calc');
    pchCalUpdateInfo();
    pchRunCalculation();
  };
  window.pchCalSetSunrise = function () {
    if (pchCal.sel) window.pchCalSelect(pchCal.sel.y, pchCal.sel.m, pchCal.sel.d, true);
  };
  // Release focus from the time box so the field can show the new auto-selected time
  function pchCalBlurTime() {
    const inp = document.getElementById('pch-cal-time-input');
    if (inp && document.activeElement === inp) inp.blur();
  }
  window.pchCalScrollToCalendar = function () {
    const el = document.querySelector('#pch-cal-block .pch-cal-card');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  window.pchCalOpenTimePicker = function (inp) {
    try { if (inp && typeof inp.showPicker === 'function') inp.showPicker(); } catch (e) {}
  };
  window.pchCalLive = function () {
    pchCalBlurTime();
    pchCal.token++; pchCal.loading = false; pchCal.sunInfo = null;
    if (!pchCal.sel || pchCalIsToday(pchCal.sel)) {
      pchCal.followNow = false;
      if (!pchCal.sel) window.pchCalGoToday();
      window.pchResetToLiveDateTime();
      pchCalUpdateInfo();
      return;
    }
    // Another date is selected: keep that date, run the clock at the current time of day.
    pchCal.followNow = true;
    pchCalApplyNow(true);
    pchCalScheduleNow();
  };
  // Selected date + current time-of-day (location clock) as the calculation instant.
  function pchCalApplyNow(showBusy) {
    if (!pchCal.sel || PCH.lat === null) return;
    const s = pchCal.sel, tz = pchCalTz(), l = new Date(Date.now() + tz * 60000);
    const dt = new Date(Date.UTC(s.y, s.m, s.d, l.getUTCHours(), l.getUTCMinutes(), l.getUTCSeconds()) - tz * 60000);
    PCH.customDateTime = dt;
    pchCal.nowStamp = dt.getTime();
    if (showBusy) pchBusy.show('calc');
    pchCalUpdateInfo();
    pchRunCalculation();
  }
  function pchCalScheduleNow() {
    if (pchCal.nowTimer) { clearTimeout(pchCal.nowTimer); pchCal.nowTimer = null; }
    if (!pchCal.followNow) return;
    pchCal.nowTimer = setTimeout(function () {
      pchCal.nowTimer = null;
      if (!pchCal.followNow) return;
      // something else (e.g. the location selector) changed the instant → stop following the clock
      if (!PCH.customDateTime || PCH.customDateTime.getTime() !== pchCal.nowStamp) { pchCal.followNow = false; pchCalUpdateInfo(); return; }
      pchCalApplyNow(false);
      pchCalScheduleNow();
    }, 60000 - (Date.now() % 60000) + 50);
  }
  window.pchCalNav = function (dir) {
    let y = pchCal.y, m = pchCal.m + dir;
    if (m < 0) { m = 11; y--; } else if (m > 11) { m = 0; y++; }
    if (Date.UTC(y, m + 1, 0) < pchCalMinUTC() || Date.UTC(y, m, 1) > pchCalMaxUTC()) return;
    pchCal.y = y; pchCal.m = m;
    pchCalRender();
    pchCalAnimate(dir);
  };
  window.pchCalGoToday = function () {
    const t = pchCalToday();
    pchCal.y = t.y; pchCal.m = t.m; pchCal.sel = t;
    pchCalRender(); pchCalUpdateInfo();
  };
  // Called after every pchRunCalculation (every minute / location change):
  // keeps the time + location rows fresh; re-draws the grid only if the
  // visible month's inputs (location, timezone, today) changed.
  window.pchCalOnCalc = function () {
    if (!pchCal.open) { // first calculation (location is known now): start the calendar, selected = today
      pchCal.open = true;
      pchCalBindSwipe();
      pchCalBindFit();
      window.pchCalGoToday();
    }
    const lk = PCH.lat + ',' + PCH.lon + '|' + (PCH.state || '') + '|' + pchCalTz();
    if (pchCal.locKey && pchCal.locKey !== lk) { pchCal.cache = {}; pchCal.monthCache = {}; pchCal.sig = ''; }
    pchCal.locKey = lk;
    if (PCH.customDateTime && !pchCal.loading) { // e.g. set via the location selector
      const l = new Date(PCH.customDateTime.getTime() + pchCalTz() * 60000);
      const y = l.getUTCFullYear(), m = l.getUTCMonth(), d = l.getUTCDate(), s = pchCal.sel;
      if (!s || s.y !== y || s.m !== m || s.d !== d) { pchCal.sel = { y: y, m: m, d: d }; pchCal.y = y; pchCal.m = m; pchCal.sunInfo = null; pchCalRender(); }
    }
    const today = pchCalToday();
    if (pchCal.sig !== pchCal.y + '-' + pchCal.m + '|' + PCH.lat + ',' + PCH.lon + '|' + pchCalTz() + '|' + today.d) pchCalRender();
    pchCalUpdateInfo();
  };

  /* ── Change toast ──
     A short notice when the clock moves a Panchang element on to its next value while the page is
     live (tithi, nakshatra, yoga, karana, rashi, choghadiya, hora, and kaal / muhurat windows starting or
     ending). Shown only when two consecutive LIVE calculations (same place, ≤ 5 min apart) differ,
     so it never fires on first load, a place / date / time change made by the user, or after the
     tab was hidden for a long time. Several changes in the same minute share one toast. */
  let pchToastPrev = null;
  const PCH_TOAST_MAX = 5, PCH_TOAST_MS = 6000, PCH_TOAST_MS_LONG = 8000;   // < 3 lines: 6 s · 3 or more lines: 8 s (time to read)
  const PCH_TOAST_HOLD_MS = 150;   // a press must last this long to count as "hold" (a quick tap still dismisses the toast)
  const PCH_TONE_LABEL = { good: 'शुभ', bad: 'अशुभ', neutral: 'सामान्य' };

  /* ── Transition timestamp text (single source of truth for every "… तक" label) ──
     Compares the transition's LOCAL calendar day (location timezone offset tzMin) with the local day of nowDate:
       • same day      → "7:00 PM तक"
       • next day      → "5:21 PM कल तक"
       • 2+ days ahead → "7 अप्रैल 2027 तक"  (full date, no time) */
  function pchTakText(endDate, nowDate, tzMin) {
    const e = new Date(endDate.getTime() + tzMin * 60000), n = new Date(nowDate.getTime() + tzMin * 60000);
    const dayNo = function (d) { return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 86400000); };
    const diff = dayNo(e) - dayNo(n);
    if (diff <= 0) return fmtTime(endDate, tzMin) + ' तक';
    if (diff === 1) return fmtTime(endDate, tzMin) + ' कल तक';
    // year only when the transition falls in another year than the viewed date
    return e.getUTCDate() + ' ' + MONTH_NAMES_HI[e.getUTCMonth()] + (e.getUTCFullYear() !== n.getUTCFullYear() ? ' ' + e.getUTCFullYear() : '') + ' तक';
  }
  function pchToastTak(jd, s) {
    return pchTakText(toDate(jd), s.now, s.tz);
  }
  /* Auto-dismiss clock for the toast: one timer + a progress bar that can be paused and resumed without losing time.
     Remaining time is tracked in `left` (ms); the bar is repainted from it on every animation frame while running. */
  const pchToastClock = {
    total: 0, left: 0, t0: 0, tid: null, raf: 0, bar: null, active: false, paused: false,
    progress: function () {
      const left = this.paused ? this.left : Math.max(0, this.left - (performance.now() - this.t0));
      return this.total ? Math.min(1, Math.max(0, 1 - left / this.total)) : 0;
    },
    paint: function () { if (this.bar) this.bar.style.transform = 'scaleX(' + this.progress().toFixed(4) + ')'; },
    loop: function () {
      const c = pchToastClock;
      c.paint();
      c.raf = c.active && !c.paused ? requestAnimationFrame(c.loop) : 0;
    },
    run: function () {                       // (re)arm the single timer for the time that is left
      clearTimeout(this.tid); cancelAnimationFrame(this.raf);
      this.t0 = performance.now(); this.paused = false;
      this.tid = setTimeout(pchToastHide, this.left);
      this.raf = requestAnimationFrame(this.loop);
    },
    start: function (ms, bar) {
      this.stop();
      this.total = this.left = ms; this.bar = bar || null; this.active = true;
      this.paint();
      this.run();
    },
    pause: function () {
      if (!this.active || this.paused) return;
      this.left = Math.max(0, this.left - (performance.now() - this.t0));
      clearTimeout(this.tid); this.tid = null;
      cancelAnimationFrame(this.raf); this.raf = 0;
      this.paused = true;
      this.paint();
    },
    resume: function () { if (this.active && this.paused) this.run(); },
    stop: function () {
      clearTimeout(this.tid); this.tid = null;
      cancelAnimationFrame(this.raf); this.raf = 0;
      this.active = false; this.paused = false; this.bar = null;
    }
  };
  // Press-and-hold state (a short tap must not pause, and must still dismiss as before)
  const pchToastHold = { timer: null, pointerId: null, held: false, x0: 0, y0: 0, dx: 0, dragging: false, samples: [] };
  function pchToastHoldReset() {
    clearTimeout(pchToastHold.timer);
    pchToastHold.timer = null; pchToastHold.pointerId = null; pchToastHold.held = false;
    pchToastHold.dragging = false; pchToastHold.dx = 0; pchToastHold.samples = [];
    const el = document.getElementById('pch-toast');
    if (el) el.classList.remove('is-dragging');
  }
  /* Swipe to dismiss: the toast follows the finger (or mouse) sideways and fades as it goes. Released far enough or with a
     flick, it flies off that side and closes; otherwise it springs back. The countdown waits while it is being dragged. */
  let pchToastSwipeToken = 0;
  function pchToastClearSwipeStyle(el) {
    pchToastSwipeToken++;
    ['transition', 'transform', 'opacity', 'pointer-events'].forEach(function (k) { el.style.removeProperty(k); });
  }
  function pchToastDragMove(el, e) {
    const h = pchToastHold, dx = e.clientX - h.x0, dy = e.clientY - h.y0;
    if (!h.dragging) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return;   // not (yet) a sideways drag
      h.dragging = true;
      clearTimeout(h.timer); h.timer = null;                                 // it is a swipe, not a press-and-hold
      pchToastClock.pause();
      el.classList.add('is-dragging');
    }
    h.dx = dx;
    const now = performance.now();
    h.samples.push({ t: now, x: e.clientX });
    while (h.samples.length > 2 && now - h.samples[0].t > 100) h.samples.shift();
    const w = el.offsetWidth || 300;
    el.style.transform = 'translate(calc(-50% + ' + dx + 'px), 0)';
    el.style.opacity = String(1 - Math.min(1, Math.abs(dx) / w) * 0.7);
  }
  function pchToastDragEnd(el) {
    const h = pchToastHold, dx = h.dx, w = el.offsetWidth || 300;
    const a = h.samples[0], b = h.samples[h.samples.length - 1];
    const v = (a && b && b.t > a.t) ? (b.x - a.x) / (b.t - a.t) : 0;          // px per ms
    const away = Math.abs(dx) > w * 0.4 || (Math.abs(v) > 0.4 && (v > 0) === (dx > 0) && Math.abs(dx) > 20);
    pchToastHoldReset();
    const ms = spMotionMs('--sp-dur-small', 200);
    if (away) {
      const side = dx > 0 ? 1 : -1, token = ++pchToastSwipeToken;
      pchToastClock.stop();
      el.style.transition = 'transform ' + ms + 'ms var(--sp-ease-exit), opacity ' + ms + 'ms var(--sp-ease-exit)';
      el.style.transform = 'translate(calc(-50% + ' + (side * (w + 48)) + 'px), 0)';
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      setTimeout(function () {
        if (token !== pchToastSwipeToken) return;                             // a new notice took its place meanwhile
        pchToastHide();
        pchToastClearSwipeStyle(el);
      }, ms + 30);
    } else {
      const token = ++pchToastSwipeToken;
      el.style.transition = 'transform ' + ms + 'ms var(--sp-ease-standard), opacity ' + ms + 'ms var(--sp-ease-standard)';
      el.style.removeProperty('transform'); el.style.removeProperty('opacity');
      setTimeout(function () { if (token === pchToastSwipeToken) el.style.removeProperty('transition'); }, ms + 30);
      pchToastClock.resume();
    }
  }
  function pchToastHoldRelease(e) {
    const h = pchToastHold;
    if (h.pointerId === null || (e && e.pointerId !== undefined && e.pointerId !== h.pointerId)) return;
    const el = document.getElementById('pch-toast');
    if (el && e && e.pointerId !== undefined && el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) { try { el.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
    if (h.dragging && el) { pchToastDragEnd(el); return; }   // a sideways swipe ends: fly away or spring back
    const wasHeld = h.held;
    pchToastHoldReset();
    if (wasHeld) {
      pchToastClock.resume();
    }
  }
  function pchToastBindHold(el) {
    const h = pchToastHold;
    el.addEventListener('pointerdown', function (e) {
      if (!el.classList.contains('on') || !pchToastClock.active) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pchToastHoldReset();
      h.pointerId = e.pointerId; h.x0 = e.clientX; h.y0 = e.clientY;
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* not supported / already released */ }
      h.timer = setTimeout(function () { h.timer = null; h.held = true; pchToastClock.pause(); }, PCH_TOAST_HOLD_MS);
    });
    el.addEventListener('pointermove', function (e) { if (h.pointerId !== null && e.pointerId === h.pointerId) pchToastDragMove(el, e); });
    el.addEventListener('pointerup', function (e) { pchToastHoldRelease(e); });
    el.addEventListener('pointercancel', function (e) { pchToastHoldRelease(e); });
    el.addEventListener('lostpointercapture', function (e) { pchToastHoldRelease(e); });
    el.addEventListener('contextmenu', function (e) { if (h.pointerId !== null) { e.preventDefault(); } });   // long press must not open a menu
    // a tap no longer dismisses the toast: it closes only when the progress bar completes
  }
  // safety nets: never leave the timer paused if the page loses focus or goes to the background mid-hold
  window.addEventListener('blur', function () { pchToastHoldRelease(null); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) pchToastHoldRelease(null); });

  function pchToastHide() {
    pchToastClock.stop();
    pchToastHoldReset();
    const el = document.getElementById('pch-toast');
    if (el) el.classList.remove('on');
  }
  function pchToastShow(s, lines) {
    let el = document.getElementById('pch-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'pch-toast';
      el.lang = 'hi';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      pchToastBindHold(el);
      document.body.appendChild(el);
    }
    const shown = lines.slice(0, PCH_TOAST_MAX);
    el.innerHTML = '<div class="pcht-head"><span>🔔 पंचांग अपडेट</span><span class="pcht-time">' + fmtTime(s.now, s.tz) + '</span></div>'
      + shown.map(function (l) { return '<div class="pcht-line ' + l.tone + '">' + l.text + '</div>'; }).join('')
      + (lines.length > PCH_TOAST_MAX ? '<div class="pcht-more">+' + (lines.length - PCH_TOAST_MAX) + ' और बदलाव</div>' : '')
      + '<div class="pcht-bar" aria-hidden="true"><i></i></div>';
    pchToastClearSwipeStyle(el);
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    pchToastHoldReset();                 // a new notice starts a fresh countdown even if a press was in progress
    pchToastClock.start(lines.length >= 3 ? PCH_TOAST_MS_LONG : PCH_TOAST_MS, el.querySelector('.pcht-bar > i'));
  }
  function pchToastCheck(s) {
    const prev = pchToastPrev;
    pchToastPrev = s;
    if (!prev || !s.live || !prev.live || prev.ctx !== s.ctx) return;
    const dt = s.now.getTime() - prev.now.getTime();
    if (dt <= 0 || dt > 5 * 60000) return;
    if (document.hidden) return;

    const tz = s.tz, lines = [];
    const tak = function (x) { return x.end ? ' · <span class="pcht-t">' + pchToastTak(x.end, s) + '</span>' : ''; };
    if (s.tithi.id !== prev.tithi.id)
      lines.push({ tone: 'neutral', text: '🌙 तिथि बदली: अब <b>' + s.tithi.name + '</b> (' + s.tithi.paksha + ')' + tak(s.tithi) });
    if (s.nak.id !== prev.nak.id)
      lines.push({ tone: 'neutral', text: '⭐ नक्षत्र बदला: अब <b>' + s.nak.name + '</b>' + tak(s.nak) });
    if (s.yoga.id !== prev.yoga.id)
      lines.push({ tone: 'neutral', text: '🔆 योग बदला: अब <b>' + s.yoga.name + '</b>' + tak(s.yoga) });
    if (s.karana.id !== prev.karana.id)
      lines.push({ tone: s.karana.name.indexOf('भद्रा') !== -1 ? 'bad' : 'neutral', text: '⏳ करण बदला: अब <b>' + s.karana.name + '</b>' + tak(s.karana) });
    if (s.chandra.id !== prev.chandra.id)
      lines.push({ tone: 'neutral', text: '🌛 चंद्र राशि बदली: अब <b>' + s.chandra.name + '</b>' + tak(s.chandra) });
    if (s.surya.id !== prev.surya.id)
      lines.push({ tone: 'neutral', text: '☀️ सूर्य राशि बदली (संक्रांति): अब <b>' + s.surya.name + '</b>' + tak(s.surya) });

    const cs = s.chogh, cp = prev.chogh;
    if (cs && (!cp || cs.start.getTime() !== cp.start.getTime())) {
      const t = CHOGH_TYPE[cs.name] || 'neutral';
      lines.push({ tone: t, text: '⏱️ चौघड़िया बदला: अब <b>' + cs.name + '</b> (' + PCH_TONE_LABEL[t] + ') · ' + '<span class="pcht-t">' + fmtTime(cs.start, tz) + ' – ' + fmtTime(cs.end, tz) + '</span>' });
    }

    const hs = s.hora, hp = prev.hora;
    if (hs && (!hp || hs.start.getTime() !== hp.start.getTime()))
      lines.push({ tone: 'neutral', text: '🪐 होरा बदली: अब <b>' + hs.planet + ' होरा</b> · ' + '<span class="pcht-t">' + fmtTime(hs.start, tz) + ' – ' + fmtTime(hs.end, tz) + '</span>' });

    const had = function (list, label) { return list.some(function (k) { return k.label === label; }); };
    s.kaal.forEach(function (k) {
      if (had(prev.kaal, k.label)) return;
      const good = k.cls === 'pch-good';
      lines.push({ tone: good ? 'good' : 'bad', text: (good ? '✨ ' : '⚠️ ') + '<b>' + k.label + '</b> शुरू · ' + '<span class="pcht-t">' + fmtTime(k.start, tz) + ' – ' + fmtTime(k.end, tz) + '</span>' + ' (' + (good ? 'शुभ' : 'अशुभ') + ')' });
    });
    prev.kaal.forEach(function (k) {
      if (had(s.kaal, k.label)) return;
      const good = k.cls === 'pch-good';
      lines.push({ tone: good ? 'neutral' : 'good', text: (good ? '⏹️ ' : '✅ ') + '<b>' + k.label + '</b> समाप्त' });
    });

    if (lines.length) pchToastShow(s, lines);
  }

  /* ── Shared output layer ──
     The calculation pipeline computes each Panchang value ONCE and writes it through pchOut(); that hands it to
     every UI showing the value: the home preview card (ids "pch-…") and the dedicated Panchang page (ids "fpch-…").
     Which items each page shows, and whether they respond to taps, is decided only by that page's own markup
     (the home card omits ten items and has no data-eld / pch-tap), so an id missing on one page is skipped silently. */
  function pchOutEls(id) {
    return [document.getElementById(id), document.getElementById(id.replace(/^pch-/, 'fpch-'))].filter(Boolean);
  }
  // Items whose transition time is not shown on any Panchang UI (their dedicated timeline pages still show it).
  const PCH_NO_TAK = { 'pch-ayan': 1, 'pch-ritu': 1, 'pch-panchak': 1, 'pch-vinchudo': 1, 'pch-shaka-samvat': 1, 'pch-kali-samvat': 1, 'pch-veer-samvat': 1, 'pch-buddha-samvat': 1 };
  function pchOut(id) {
    return {
      set innerHTML(v) {
        // Home preview card: no transition time. Full Panchang page: keeps it (shown on the next line, see .pch-tak in styles.css),
        // except for the items listed in PCH_NO_TAK.
        pchOutEls(id).forEach(function (el) {
          el.innerHTML = (/^fpch-/.test(el.id) && !PCH_NO_TAK[id]) ? v : String(v).replace(/\s*<span class="pch-tak"[^>]*>[\s\S]*?<\/span>/g, '');
        });
      },
      set textContent(v) { pchOutEls(id).forEach(function (el) { el.textContent = v; }); }
    };
  }
  function pchItemOut(id) {
    return { classList: { toggle: function (cls, on) { pchOutEls(id).forEach(function (el) { el.classList.toggle(cls, on); }); } } };
  }

  let pchCalcGeneration = 0;

  window.pchRunCalculation = async function pchRunCalculation() {
    // Overlay only follows calls that a user-initiated flow already opened it for;
    // silent background refreshes leave it untouched.
    const ours = pchBusy.isActive();
    const p = pchRunCalculationInner();
    const gen = pchCalcGeneration;
    let result = false;
    try { result = await p; } finally {
      if (ours && gen === pchCalcGeneration) pchBusy.hide();
    }
    // a newer calculation (e.g. the minute tick) took over mid-way: run once more so the result is ours
    if (result === 'stale') { try { result = await pchRunCalculationInner(); } catch (e) { result = false; } }
    if (typeof window.pchCalOnCalc === 'function') { try { window.pchCalOnCalc(); } catch (e) {} }
    spReapplyScroll();
    if (ours && result === true) { try { pchGpsPopupCount(); } catch (e) { /* never block the Panchang */ } }   // user-started only
    return result === true;   // true only when the Panchang was calculated and painted
  };

  async function pchRunCalculationInner() {
    const myGen = ++pchCalcGeneration; // guards against a slower, older call
                                        // overwriting a newer one's results
    document.getElementById('pch-content').style.display = 'block';
    const today = PCH.customDateTime ? new Date(PCH.customDateTime) : new Date();
    pchShowLocationBar();
    try {
      let sunToday, sunTomorrow, sunYesterday;
      try {
        const tzForDate = PCH.tzOffsetMin || 330; // best guess until the fetch below resolves the real one
        const tmrw = new Date(today.getTime() + 86400000);
        const yday = new Date(today.getTime() - 86400000);
        // Live mode keeps the original strict behaviour; a user-chosen date/time
        // (calendar) may be beyond the API's range, so it gets the fallback.
        const getSun = PCH.customDateTime ? pchSunTimesWithFallback : pchFetchSunTimes;
        [sunToday, sunTomorrow, sunYesterday] = await Promise.all([
          getSun(ymdAtOffset(today, tzForDate)),
          getSun(ymdAtOffset(tmrw, tzForDate)),
          // only feeds the midnight->sunrise Choghadiya slots; if it fails we
          // fall back to an approximation below instead of blocking the page
          getSun(ymdAtOffset(yday, tzForDate)).catch(function () { return null; })
        ]);
      } catch (e) {
        if (myGen === pchCalcGeneration) pchSetStatus('सूर्योदय/सूर्यास्त डेटा प्राप्त करने में त्रुटि। इंटरनेट जाँचें।', true);
        return false;
      }
      if (myGen !== pchCalcGeneration) return 'stale'; // a newer call has since started — abandon this one
      pchBusy.set('calc');
      if (!sunToday.sunrise || !sunToday.sunset) {
        pchSetStatus('इस स्थान के लिए सूर्योदय/सूर्यास्त डेटा उपलब्ध नहीं है।', true);
        return false;
      }
      const tz = PCH.tzOffsetMin || 330;
      const sunrise = sunToday.sunrise, sunset = sunToday.sunset;
      const nextSunrise = sunTomorrow.sunrise || addMinutes(sunrise, 1440);
      // yesterday's sunset starts the Choghadiya night that is still running
      // between midnight and today's sunrise (sunset moves < ~2 min/day, so the
      // 24h-earlier approximation is a safe fallback)
      const prevSunset = (sunYesterday && sunYesterday.sunset) || addMinutes(sunset, -1440);

      // Tithi/Nakshatra/Yoga/Karana genuinely change through the day, so they
      // are computed for RIGHT NOW (not frozen at sunrise) — every time this
      // page is opened, `today` above is a fresh Date and this recomputes
      // fresh Sun/Moon longitudes for that exact instant.
      const jdNow = julianDay(today);
      const { sun, moon } = sunMoonLongitudes(jdNow);
      const tithi = getTithi(sun, moon);
      const nakshatra = getNakshatra(moon, jdNow);
      const yoga = getYoga(sun, moon, jdNow);
      const karana = getKarana(sun, moon);
      const weekdayIdx = new Date(sunrise.getTime() + tz*60000).getUTCDay();

      // Moonrise/moonset — first rise and set after the LOCAL midnight that starts this day
      const moonRS = findMoonRiseSet(localMidnightJD(today, tz), PCH.lat, PCH.lon);

      if (myGen !== pchCalcGeneration) return 'stale'; // abandon stale result just before painting

      const localNow = new Date(today.getTime() + tz*60000);
      // Formats a JD as "<time> तक" when it falls on today, "<time> कल तक"
      // when it falls on tomorrow (so it's clear the transition rolls into
      // the next day), and "<date> तक" for anything further out.
      function fmtTak(jdEnd, withParens) {
        if (!jdEnd) return '';
        const inner = pchTakText(toDate(jdEnd), today, tz);
        return withParens ? ' <span class="pch-tak" style="font-weight:400 !important;">(' + inner + ')</span>' : ' ' + inner;
      }

      // Each section below is independently guarded: an edge-case failure
      // in any single calculation (a particular date/location tripping up
      // one astronomy routine) must not blank out the other, unrelated
      // sections on the page. Previously this whole pipeline shared one
      // try/catch, so a single throw partway through silently left every
      // section *after* it empty (they'd never been written yet on a first
      // load) or stale (on a refresh) — which is what caused sections like
      // "शुभ-अशुभ मुहूर्त" to intermittently appear blank. pchSafeSection
      // isolates each one: on failure it logs the real error to the
      // console (for debugging) and leaves a small visible notice instead
      // of a silent gap, without touching any other section.
      function pchSafeSection(label, elId, fn) {
        try {
          fn();
        } catch (err) {
          console.error('Panchang section failed [' + label + ']:', err);
          const el = typeof elId === 'string' ? document.getElementById(elId) : null;
          if (el) el.innerHTML = '<div style="padding:8px 2px; color:var(--ink-soft); font-size:12.5px;">डेटा लोड नहीं हो सका</div>';
        }
      }

      const ends = {};      // end instants (JD) of the running elements, reused by the change toast
      let kaalNow = [];     // kaal / muhurat windows running right now, reused by the change toast

      pchSafeSection('tatva-samvat-ritu-masa', null, function () {
        let samvatYear;
        try { samvatYear = vikramSamvatAt(jdNow); } catch (e) { samvatYear = vikramSamvat(today); }   // never let this block the rest of the section
        const samvatTak = fmtTak(findNextTransitionSlow(jdNow, vikramSamvatAt, 400), true);
        pchOut('pch-tatva-samvat').innerHTML = 'वर्ष ' + samvatYear + samvatTak;
        // Other eras (Panchang page only), all turning over with the Vikram year at Chaitra Shukla Pratipada.
        pchOut('pch-shaka-samvat').innerHTML = 'वर्ष ' + (samvatYear - 135) + samvatTak;
        pchOut('pch-kali-samvat').innerHTML = 'वर्ष ' + (samvatYear + 3044) + samvatTak;
        pchOut('pch-veer-samvat').innerHTML = 'वर्ष ' + (samvatYear + 470) + samvatTak;
        pchOut('pch-buddha-samvat').innerHTML = 'वर्ष ' + (samvatYear + 487) + samvatTak;
        const rituEndJD = findRituTransitionJD(jdNow);
        pchOut('pch-ritu').innerHTML = getDrikRitu(jdNow) +
          fmtTak(rituEndJD, true);
        const ayanEndJD = findNextTransitionSlow(jdNow, ayanIndexAt, 200);
        pchOut('pch-ayan').innerHTML = getAyan(jdNow) +
          fmtTak(ayanEndJD, true);
        const masaEndJD = findNextTransitionSlow(jdNow, purnimantMasaIndexAt, 40);
        pchOut('pch-purnimant-masa').innerHTML = getPurnimantMasa(jdNow, tithi.index) + fmtTak(masaEndJD, true);
        pchOut('pch-paksha').innerHTML = tithi.paksha + fmtTak(findNextTransitionSlow(jdNow, function (jd) { return tithiIndexAt(jd) >= 15 ? 1 : 0; }, 20), true);
        pchOut('pch-disha-shool').textContent = getDishaShool(weekdayIdx);
      });

      pchSafeSection('tithi-nakshatra-yoga-karana', null, function () {
        const tithiEndJD = findNextTransition(jdNow, tithiIndexAt);
        const nakshatraEndJD = findNextTransition(jdNow, nakshatraIndexAt);
        const yogaEndJD = findNextTransition(jdNow, yogaIndexAt);
        const karanaEndJD = findNextTransition(jdNow, karanaIndexAt);
        ends.tithi = tithiEndJD; ends.nak = nakshatraEndJD; ends.yoga = yogaEndJD; ends.karana = karanaEndJD;
        pchOut('pch-tithi').innerHTML = tithi.name + fmtTak(tithiEndJD, true);
        pchOut('pch-nakshatra').innerHTML = nakshatra + fmtTak(nakshatraEndJD, true);
        pchOut('pch-yoga').innerHTML = yoga + fmtTak(yogaEndJD, true);
        pchOut('pch-karana').innerHTML = karana + fmtTak(karanaEndJD, true);
      });

      pchSafeSection('rashi-balam', null, function () {
        const chandraRashiEndJD = findNextTransitionSlow(jdNow, chandraRashiIndexAt, 5);
        const suryaRashiEndJD = findNextTransitionSlow(jdNow, suryaRashiIndexAt, 35);
        ends.chandra = chandraRashiEndJD; ends.surya = suryaRashiEndJD;
        pchOut('pch-chandra-rashi').innerHTML = getChandraRashi(moon, jdNow) + fmtTak(chandraRashiEndJD, true);
        pchOut('pch-surya-rashi').innerHTML = getSuryaRashi(sun, jdNow) + fmtTak(suryaRashiEndJD, true);
        pchRenderBalam(chandraRashiIndexAt(jdNow), nakshatraIndexAt(jdNow), fmtTak(chandraRashiEndJD, true), fmtTak(ends.nak, true));

        // Panchak: Moon transiting Kumbha (10) or Meena (11) rashi
        // (Dhanishtha 2nd half -> Revati). Shown right after Disha Shool.
        (function () {
          const isPanchakIdx = function (jd) { const r = chandraRashiIndexAt(jd); return (r === 10 || r === 11) ? 1 : 0; };
          const panchakEl = pchOut('pch-panchak');
          const panchakItem = pchItemOut('pch-panchak-item');
          if (!panchakEl) return;
          const active = isPanchakIdx(jdNow) === 1;
          panchakEl.innerHTML = (active ? 'आज पंचक है' : 'आज पंचक नहीं है') + fmtTak(findNextTransitionSlow(jdNow, isPanchakIdx, 40), true);
          if (panchakItem) {
            panchakItem.classList.toggle('pch-bad', active);
            panchakItem.classList.toggle('pch-good', !active);
          }
        })();

        // Vinchudo: Moon transiting Vrishchika (Scorpio) rashi (index 7).
        (function () {
          const el = pchOut('pch-vinchudo');
          const item = pchItemOut('pch-vinchudo-item');
          if (!el) return;
          const active = chandraRashiIndexAt(jdNow) === 7;
          el.innerHTML = (active ? 'आज विंचुडो है' : 'आज विंचुडो नहीं है') + fmtTak(findNextTransitionSlow(jdNow, function (jd) { return chandraRashiIndexAt(jd) === 7 ? 1 : 0; }, 40), true);
          if (item) {
            item.classList.toggle('pch-bad', active);
            item.classList.toggle('pch-good', !active);
          }
        })();
      });

      pchSafeSection('date-sun-moon-summary', null, function () {
        document.getElementById('pch-sunrise-summary').textContent = fmtTime(sunrise, tz);
        document.getElementById('pch-moonrise-summary').textContent = moonRS.riseJD ? fmtTime(toDate(moonRS.riseJD), tz) : 'N/A';
        document.getElementById('pch-sunset-summary').textContent = fmtTime(sunset, tz);
        pchPaintMoon(jdNow, PCH.lat, PCH.lon);                 // moon image: phase + tilt at the selected time & place
      });

      pchSafeSection('muhurat', 'pch-muhurt-grid', function () {
        const rahu = kaalWindow(sunrise, sunset, weekdayIdx, RAHU_SLOT);
        const yama = kaalWindow(sunrise, sunset, weekdayIdx, YAMA_SLOT);
        const gulika = kaalWindow(sunrise, sunset, weekdayIdx, GULIKA_SLOT);
        const abhijit = abhijitWindow(sunrise, sunset);
        const brahma = brahmaMuhurtWindow(sunrise);
        const localMidnightUTC = new Date(Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate()) - tz * 60000);
        const jdMidnightUTC = julianDay(localMidnightUTC);
        const bhadra = findBhadraKaalToday(jdMidnightUTC);

        const muhurtList = [
          { label: 'ब्रह्म मुहूर्त', cls: 'pch-good', start: brahma.start, end: brahma.end },
          { label: 'राहु काल',       cls: 'pch-bad',  start: rahu.start,   end: rahu.end },
          { label: 'यमगंड',        cls: 'pch-bad',  start: yama.start,   end: yama.end },
          { label: 'गुलिक काल',      cls: 'pch-bad',  start: gulika.start, end: gulika.end },
          { label: 'अभिजित मुहूर्त', cls: 'pch-good', start: abhijit.start, end: abhijit.end },
          { label: 'भद्रा काल', cls: 'pch-bad',
            start: bhadra ? bhadra.start : null, end: bhadra ? bhadra.end : null }
        ];
        muhurtList.sort((a, b) => {
          if (!a.start && !b.start) return 0;
          if (!a.start) return 1;
          if (!b.start) return -1;
          return a.start - b.start;
        });
        kaalNow = muhurtList.filter(m => m.start && today >= m.start && today < m.end)
          .map(m => ({ label: m.label, cls: m.cls, start: m.start, end: m.end }));
        pchKaalBounds = [];
        muhurtList.forEach(function (m) { if (m.start) pchKaalBounds.push(m.start.getTime(), m.end.getTime()); });
        document.getElementById('pch-muhurt-grid').innerHTML = muhurtList.map(m =>
          '<div class="pch-item ' + m.cls + '"><div class="pch-label">' + m.label + ((m.start && today >= m.start && today < m.end) ? pchLivePill('अभी', m.cls === 'pch-good' ? 'good' : 'bad') : '') + '</div><div class="pch-value">' +
          (m.start ? (fmtTime(m.start, tz) + ' – ' + fmtTime(m.end, tz)) : 'आज नहीं') +
          '</div></div>'
        ).join('');
      });

      pchSafeSection('choghadiya', 'pch-choghadiya-list', function () {
        pchLastChogh = buildChoghadiya(sunrise, sunset, nextSunrise, weekdayIdx, prevSunset);
        pchChoghBaseYmd = ymdAtOffset(today, tz);
        pchRenderChoghadiya();
        pchChoghAfterCalc();
        pchRenderChoghadiyaFull();
      });

      pchSafeSection('hora', 'pch-hora-list', function () {
        pchLastHora = buildHora(sunrise, sunset, nextSunrise, weekdayIdx, prevSunset);
        pchHoraBaseYmd = ymdAtOffset(today, tz);
        pchRenderHora();
        pchHoraAfterCalc();
        pchRenderHoraFull();
      });

      pchSafeSection('muhurt-dates', 'pch-muhurt-dates-list', function () {
        pchRenderMuhurtDates(ymdAtOffset(today, tz));
      });

      // Both lists depend only on the local calendar date, the time zone, the
      // location (Sankranti observance day) and the state (holiday gating) —
      // never on the time of day — so they are rebuilt only when one of those
      // changes, not on every minute tick.
      if (myGen === pchCalcGeneration) {
        const vratKey = [tz, PCH.lat, PCH.lon, PCH.state, ymdAtOffset(today, tz)].join('|');
        if (vratKey !== pchVratRenderedKey) {
          pchSafeSection('vrat-holidays', 'pch-vrat-list', function () {
            pchRenderVratTyohar();
            pchRenderHolidays();
            pchVratRenderedKey = vratKey;   // only after a successful render, so a failure retries next tick
          });
        }
      }

      if (myGen === pchCalcGeneration) {
        // arm a one-off timer for the next change that falls within the coming minute
        try {
          const bs = pchKaalBounds.slice();
          ['tithi', 'nak', 'yoga', 'karana', 'chandra', 'surya'].forEach(function (k) { if (ends[k]) bs.push(toDate(ends[k]).getTime()); });
          if (pchLastChogh) pchChoghAll().forEach(function (r) { bs.push(r.start.getTime(), r.end.getTime()); });
          if (pchLastHora) pchHoraAll().forEach(function (r) { bs.push(r.start.getTime(), r.end.getTime()); });   // so the next Hora goes LIVE on time
          pchScheduleTransition(bs);
        } catch (schedErr) { console.warn('Transition timer failed:', schedErr); }
        // time-driven change toast (tithi, nakshatra, yoga, karana, rashi, choghadiya, kaal / muhurat)
        try {
          const allCh = pchLastChogh ? pchChoghAll() : [];
          const ci = allCh.length ? pchChoghNowIndex(allCh) : -1;
          const allHr = pchLastHora ? pchHoraAll() : [];
          const hi = allHr.length ? pchHoraNowIndex(allHr) : -1;
          pchToastCheck({
            ctx: PCH.lat + '|' + PCH.lon + '|' + tz,
            live: !PCH.customDateTime || !!pchCal.followNow,
            now: today, tz: tz,
            tithi: { id: tithi.index, name: tithi.name, paksha: tithi.paksha, end: ends.tithi },
            nak: { id: nakshatraIndexAt(jdNow), name: nakshatra, end: ends.nak },
            yoga: { id: yogaIndexAt(jdNow), name: yoga, end: ends.yoga },
            karana: { id: karanaIndexAt(jdNow), name: karana, end: ends.karana },
            chandra: { id: chandraRashiIndexAt(jdNow), name: getChandraRashi(moon, jdNow), end: ends.chandra },
            surya: { id: suryaRashiIndexAt(jdNow), name: getSuryaRashi(sun, jdNow), end: ends.surya },
            chogh: ci >= 0 ? allCh[ci] : null,
            hora: hi >= 0 ? allHr[hi] : null,
            kaal: kaalNow
          });
        } catch (toastErr) { console.warn('Change toast failed:', toastErr); }
      }

      return myGen === pchCalcGeneration ? true : 'stale';
    } catch (err) {
      // Anything that throws here happens before the individually-guarded
      // sections above (e.g. the sunrise/sunset fetch or moonrise/moonset
      // search) — genuinely fatal, since every section below depends on it.
      console.error('Panchang calculation error:', err);
      if (myGen === pchCalcGeneration) {
        pchSetStatus('गणना में त्रुटि हुई। कृपया पुनः प्रयास करें। (' + (err && err.message ? err.message : 'unknown error') + ')', true);
      }
      return false;
    }
  }


  /* ══════════════════════════════════════════════════════════════════
     ELEMENT DETAIL PAGE
     Tapping a transitioning container on the Panchang page (तिथि, नक्षत्र,
     योग, करण, चंद्र/सूर्य राशि, मास, पक्ष, ऋतु, चंद्रबल, ताराबल) opens a
     dedicated page with a single vertical timeline:

         previous  ──●──  current (live progress)  ──●──  next

     Every dot is a transition timestamp. The boundaries are found with the
     SAME Sun/Moon engine as the rest of the page, so they always agree with
     the "(… तक)" times shown on the main screen: scan outward from "now" in
     coarse steps until the element's index changes, then bisect to refine.
     Going backwards gives the start of the current element and the start of
     the previous one; going forwards gives the end of the current element
     and the end of the next one.
     ══════════════════════════════════════════════════════════════════ */
  const ELD_PAGE_ID = 'page-element-detail';
  const ELD_EPS = 1e-4;                 // ~8.6 s, in days: safely steps over a bisected boundary
  const ELD_PAKSHA = ['शुक्ल पक्ष', 'कृष्ण पक्ष'];
  const ELD_HOUSE_SUFFIX = 'वाँ भाव';

  let eldKey = null;                    // which element is open
  let eldTL = null;                     // last built timeline { prev, cur, next } (JD values)
  let eldTimer = null;
  let eldScrollY = 0;                   // scroll position of the opening page, restored on back
  let eldReturnPage = 'page-fullpanchang';   // page to return to when the timeline closes
  let eldBirth = null;                  // { rashiIdx, nakshatraIdx } for चंद्रबल / ताराबल

  function eldBalamHouse(rashiIdx) { return balamHouse(rashiIdx, eldBirth.rashiIdx); }
  function eldTaraIdx(nakIdx) { return taraIndex(nakIdx, eldBirth.nakshatraIdx); }

  // step / maxDays = scan resolution and search window (days) for that element.
  // A step must stay well below the element's SHORTEST possible duration, or a whole
  // element could be skipped between two samples. Shortest cases: tithi ≈ 19.6 h,
  // nakshatra ≈ 20.8 h, yoga ≈ 19.5 h, karana ≈ 9.8 h, Moon-in-rashi ≈ 1.9 d, Sun-in-rashi ≈ 29 d,
  // paksha ≈ 14 d, month ≈ 29 d, ritu ≈ 55 d, ayan ≈ 178 d, Vikram Samvat ≈ 354 d.
  const ELD_SPECS = {
    tithi: {
      label: 'तिथि', fem: true, idxFn: tithiIndexAt, step: 0.5, maxDays: 3,
      desc: 'चंद्र और सूर्य के बीच हर 12° के अंतर पर तिथि बदलती है — कुल 30 तिथियाँ',
      name: i => TITHI_NAMES[i],
      sub: i => ELD_PAKSHA[i < 15 ? 0 : 1] + ' · ' + ((i % 15) + 1) + ' / 15'
    },
    nakshatra: {
      label: 'नक्षत्र', idxFn: nakshatraIndexAt, step: 0.5, maxDays: 3,
      desc: 'नक्षत्र आकाश में चंद्रमा के मार्ग को 13°20′ के 27 बराबर खंडों में बाँटने वाले तारा-समूह हैं।',
      name: i => NAKSHATRA_NAMES[i],
      sub: i => 'नक्षत्र ' + (i + 1) + ' / 27'
    },
    yoga: {
      label: 'योग', idxFn: yogaIndexAt, step: 0.5, maxDays: 3,
      desc: 'योग सूर्य और चंद्रमा के निरयन देशांतरों को जोड़कर निकाला जाता है। इस योगफल के हर 13°20′ बढ़ने पर एक योग पूर्ण होता है; इस प्रकार कुल 27 योग हैं।',
      name: i => YOGA_NAMES[i],
      sub: i => 'योग ' + (i + 1) + ' / 27'
    },
    karana: {
      label: 'करण', idxFn: karanaIndexAt, step: 0.25, maxDays: 2,
      desc: 'एक तिथि का आधा भाग, अर्थात चंद्र-सूर्य के बीच 6° का अंतर, एक करण होता है। एक चांद्र मास में 60 करण-खंड होते हैं।',
      name: karanaName,
      sub: i => isVishtiKaranaIdx(i) ? 'भद्रा काल — अशुभ' : 'करण-खंड ' + (i + 1) + ' / 60',
      tone: i => isVishtiKaranaIdx(i) ? 'bad' : ''
    },
    chandra: {
      label: 'चंद्र राशि', fem: true, idxFn: chandraRashiIndexAt, step: 0.5, maxDays: 5,
      desc: 'जन्म के समय चंद्रमा जिस राशि में होता है, वह व्यक्ति की जन्म राशि या चंद्र राशि कहलाती है। चंद्रमा लगभग सवा दो दिन में एक राशि पार करता है।',
      name: i => RASHI_NAMES[i],
      sub: i => 'राशि ' + (i + 1) + ' / 12'
    },
    surya: {
      label: 'सूर्य राशि', fem: true, idxFn: suryaRashiIndexAt, step: 1, maxDays: 35,
      desc: 'जन्म के समय सूर्य जिस राशि में स्थित होता है, वह व्यक्ति की सूर्य राशि (Sun Sign) कहलाती है। सूर्य लगभग एक माह में एक राशि बदलता है, जिसे संक्रांति कहते हैं।',
      name: i => RASHI_NAMES[i],
      sub: i => 'राशि ' + (i + 1) + ' / 12'
    },
    masa: {
      label: 'पूर्णिमांत मास', idxFn: purnimantMasaIndexAt, step: 1, maxDays: 35,
      desc: 'पूर्णिमांत पद्धति में मास एक पूर्णिमा के अगले दिन से अगली पूर्णिमा तक गिना जाता है। उत्तर भारत में यही पद्धति प्रचलित है।',
      name: i => MASA_NAMES[i],
      sub: () => 'पूर्णिमांत मास'
    },
    paksha: {
      label: 'पक्ष', idxFn: jd => (tithiIndexAt(jd) >= 15 ? 1 : 0), step: 1, maxDays: 20,
      desc: 'चांद्र मास के दो भाग होते हैं, जिन्हें पक्ष कहते हैं। अमावस्या के बाद चंद्रमा बढ़ता है तो शुक्ल पक्ष और पूर्णिमा के बाद चंद्रमा घटता है तो कृष्ण पक्ष होता है।',
      name: i => ELD_PAKSHA[i],
      sub: () => '15 तिथियाँ'
    },
    ritu: {
      label: 'ऋतु', fem: true, idxFn: drikRituIndexAt, step: 1, maxDays: 66,
      desc: 'दो-दो मास की कुल छह ऋतुएँ होती हैं — वसंत, ग्रीष्म, वर्षा, शरद, हेमंत और शिशिर। सूर्य के सायन देशांतर में हर 60° पर ऋतु बदलती है।',
      name: i => RITU_NAMES[i],
      sub: i => 'ऋतु ' + (i + 1) + ' / 6'
    },
    ayan: {
      label: 'अयन', idxFn: ayanIndexAt, step: 5, maxDays: 200,
      desc: 'सूर्य के सायन देशांतर के 90° और 270° पर अयन परिवर्तन होता है। मकर संक्रांति से कर्क संक्रांति तक उत्तरायण और उसके पश्चात दक्षिणायन होता है।',
      name: i => (i === 1 ? 'दक्षिणायन' : 'उत्तरायण'),
      sub: i => (i === 1 ? 'कर्क संक्रांति से मकर संक्रांति तक' : 'मकर संक्रांति से कर्क संक्रांति तक')
    },
    samvat: {
      label: 'विक्रम संवत', idxFn: vikramSamvatAt, step: 15, maxDays: 400,
      desc: 'विक्रम संवत हिंदू पंचांग का प्रचलित संवत है, जिसका नया वर्ष चैत्र शुक्ल प्रतिपदा से आरंभ होता है। यह ईसवी सन् से लगभग 56-57 वर्ष आगे चलता है।',
      name: i => 'विक्रम संवत ' + i,
      cap: i => 'संवत ' + i,
      sub: () => 'चैत्र शुक्ल प्रतिपदा से फाल्गुन अमावस्या तक'
    },
    panchak: {
      label: 'पंचक', idxFn: function (jd) { const r = chandraRashiIndexAt(jd); return (r === 10 || r === 11) ? 1 : 0; },
      step: 0.5, maxDays: 40,
      desc: 'चंद्रमा के कुंभ और मीन राशि में रहने की अवधि, अर्थात धनिष्ठा के उत्तरार्ध से रेवती नक्षत्र तक, पंचक कहलाती है। इस अवधि में शुभ कार्य टाले जाते हैं।',
      name: i => (i ? 'पंचक काल — अशुभ' : 'पंचक नहीं'),
      cap: i => (i ? 'पंचक' : 'पंचक-मुक्त काल'),
      sub: i => (i ? 'चंद्रमा कुंभ / मीन राशि में' : 'चंद्रमा कुंभ-मीन के बाहर'),
      tone: i => (i ? 'bad' : 'good')
    },
    vinchudo: {
      label: 'विंचुडो', idxFn: function (jd) { return chandraRashiIndexAt(jd) === 7 ? 1 : 0; },
      step: 0.5, maxDays: 40,
      desc: 'चंद्रमा के वृश्चिक राशि में रहने की अवधि विंचुडो कहलाती है। गुजरात और राजस्थान में इसे शुभ कार्यों के लिए अनुकूल नहीं माना जाता।',
      name: i => (i ? 'विंचुडो काल — अशुभ' : 'विंचुडो नहीं'),
      cap: i => (i ? 'विंचुडो' : 'विंचुडो-मुक्त काल'),
      sub: i => (i ? 'चंद्रमा वृश्चिक राशि में' : 'चंद्रमा वृश्चिक राशि के बाहर'),
      tone: i => (i ? 'bad' : 'good')
    },
    chandrabal: {
      label: 'चंद्रबल', needsBirth: true, idxFn: chandraRashiIndexAt, step: 0.5, maxDays: 5,
      desc: 'आपकी जन्म राशि से गिना गया चंद्रमा का भाव चंद्रबल कहलाता है। 1, 3, 6, 7, 10 और 11वें भाव में चंद्रमा को अनुकूल माना जाता है।',
      name: i => isGoodHouse(eldBalamHouse(i)) ? 'शुभ' : 'अशुभ',
      cap: i => RASHI_NAMES[i] + ' राशि',
      sub: i => 'चंद्र राशि ' + RASHI_NAMES[i] + ' · ' + eldBalamHouse(i) + ELD_HOUSE_SUFFIX,
      tone: i => isGoodHouse(eldBalamHouse(i)) ? 'good' : 'bad'
    },
    tarabal: {
      label: 'ताराबल', needsBirth: true, idxFn: nakshatraIndexAt, step: 0.5, maxDays: 3,
      desc: 'ताराबल जन्म-नक्षत्र से गोचर चंद्र-नक्षत्र तक की गिनती से निकलता है। 27 नक्षत्र 9 ताराओं (जन्म, संपत, विपत, क्षेम, प्रत्यरि, साधक, वध, मित्र, परम मित्र) में बँटते हैं।',
      name: i => TARA_NAMES[eldTaraIdx(i)] + ' (' + (TARA_GOOD[eldTaraIdx(i)] ? 'शुभ' : 'अशुभ') + ')',
      cap: i => NAKSHATRA_NAMES[i] + ' नक्षत्र',
      sub: i => 'नक्षत्र ' + NAKSHATRA_NAMES[i],
      tone: i => TARA_GOOD[eldTaraIdx(i)] ? 'good' : 'bad'
    }
  };

  /* ── boundary search ── */
  // First instant (JD) at which the index differs from the one at `jd`,
  // searching forward (dir=+1) — or the first instant of the *current* index
  // when searching backward (dir=-1). null if nothing changes inside maxDays.
  function eldFindBoundary(jd, fn, dir, step, maxDays) {
    const startIdx = fn(jd);
    const n = Math.ceil(maxDays / step);
    const rounds = Math.max(1, Math.ceil(Math.log2(step / 1e-6)));   // ≈ 1e-6 day (0.09 s) resolution
    let prev = jd;
    for (let i = 1; i <= n; i++) {
      const cur = jd + dir * step * i;
      if (fn(cur) !== startIdx) {
        let a = dir > 0 ? prev : cur;   // earlier instant of the bracket
        let b = dir > 0 ? cur : prev;   // later instant of the bracket
        for (let k = 0; k < rounds; k++) {
          const mid = (a + b) / 2;
          const same = fn(mid) === startIdx;
          if (dir > 0) { if (same) a = mid; else b = mid; }
          else         { if (same) b = mid; else a = mid; }
        }
        return b;
      }
      prev = cur;
    }
    return null;
  }

  // Re-opening an element (or stepping back and forth in the tour) reuses the last timeline
  // while "now" is still inside its current element — the astronomy doesn't change.
  const eldCache = {};
  function eldTimeline(spec, jdNow) {
    const ck = eldKey + (spec.needsBirth ? ':' + eldBirth.rashiIdx + '.' + eldBirth.nakshatraIdx : '');
    const hit = eldCache[ck];
    if (hit && hit.cur.start != null && hit.cur.end != null && jdNow >= hit.cur.start && jdNow < hit.cur.end) return hit;
    const tl = eldBuild(spec, jdNow);
    if (tl.cur.start != null && tl.cur.end != null) eldCache[ck] = tl;
    return tl;
  }

  function eldBuild(spec, jdNow) {
    const fn = spec.idxFn, st = spec.step, mx = spec.maxDays;
    const curStart = eldFindBoundary(jdNow, fn, -1, st, mx);
    const curEnd   = eldFindBoundary(jdNow, fn, +1, st, mx);
    let prev = null, next = null;
    if (curStart != null) {
      const j = curStart - ELD_EPS;
      prev = { idx: fn(j), start: eldFindBoundary(j, fn, -1, st, mx), end: curStart };
    }
    if (curEnd != null) {
      const j = curEnd + ELD_EPS;
      next = { idx: fn(j), start: curEnd, end: eldFindBoundary(j, fn, +1, st, mx) };
    }
    return { prev: prev, cur: { idx: fn(jdNow), start: curStart, end: curEnd }, next: next };
  }

  /* ── formatting ── */
  function eldNow() { return PCH.customDateTime ? new Date(PCH.customDateTime) : new Date(); }
  function eldLocal(date) { return new Date(date.getTime() + (PCH.tzOffsetMin || 330) * 60000); }
  function eldDateLine(date, nowDate) {
    const l = eldLocal(date), n = eldLocal(nowDate);
    let s = l.getUTCDate() + ' ' + MONTH_NAMES_HI[l.getUTCMonth()];
    if (l.getUTCFullYear() !== n.getUTCFullYear()) s += ' ' + l.getUTCFullYear();
    s += ', ' + WEEKDAY_NAMES[l.getUTCDay()];
    const sameDay = l.getUTCFullYear() === n.getUTCFullYear() && l.getUTCMonth() === n.getUTCMonth() && l.getUTCDate() === n.getUTCDate();
    return (sameDay ? 'आज · ' : '') + s;
  }
  // "3 दिन 4 घंटे" / "5 घंटे 12 मिनट" / "42 मिनट"
  function eldDur(days) {
    const m = Math.max(0, Math.round(days * 1440));
    const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
    const parts = [];
    if (d) parts.push(d + ' दिन');
    if (h) parts.push(h + ' घंटे');
    if (mi && !d) parts.push(mi + ' मिनट');
    return parts.length ? parts.join(' ') : '0 मिनट';
  }

  /* ── rendering ── */
  let eldRefs = null;   // live-updated nodes, looked up once per render instead of on every tick

  function eldRender() {
    try {
      eldRenderUnsafe();
    } catch (err) {
      console.error('Element timeline failed [' + eldKey + ']:', err);
      eldTL = null; eldRefs = null;
      const host = document.getElementById('eld-timeline');
      if (host) {
        host.innerHTML = '<div class="eld-error" role="alert"><div>समय-रेखा तैयार नहीं हो सकी।</div>'
          + '<button type="button" onclick="pchRetryElementDetail()">पुनः प्रयास करें</button></div>';
      }
    }
  }
  window.pchRetryElementDetail = function () { if (eldIsOpen()) eldRender(); };

  function eldRenderUnsafe() {
    const spec = ELD_SPECS[eldKey];
    const host = document.getElementById('eld-timeline');
    if (!spec || !host) return;
    const nowDate = eldNow(), jdNow = julianDay(nowDate);
    if (!Number.isFinite(jdNow)) throw new Error('invalid current time');
    const tz = PCH.tzOffsetMin || 330;
    const tl = eldTimeline(spec, jdNow);
    eldTL = tl;

    const cap = i => (spec.cap ? spec.cap(i) : spec.name(i));
    const adj = { past: spec.fem ? 'पिछली ' : 'पिछला ', current: 'वर्तमान ', future: 'आगामी ' };
    const rows = [];

    function boundary(jdB, caption, fallbackPast) {
      const isPast = jdB != null ? jdB <= jdNow : fallbackPast;
      let when = '<span class="eld-ts">—</span>';
      if (jdB != null) {
        const d = toDate(jdB);
        when = '<span class="eld-ts">' + fmtTime(d, tz) + '</span><span class="eld-date">' + eldDateLine(d, nowDate) + '</span>';
      }
      return function (extra) {
        return '<div class="eld-row eld-boundary ' + extra + '">'
          + '<div class="eld-rail"><span class="eld-line' + (isPast ? '' : ' is-future') + '"></span><span class="eld-dot' + (isPast ? ' is-past' : '') + '"></span></div>'
          + '<div class="eld-bcontent"><div class="eld-when">' + when + '</div><div class="eld-cap">' + caption + '</div></div></div>';
      };
    }

    function segment(kind, item) {
      const tone = spec.tone ? spec.tone(item.idx) : '';
      const hasRange = item.start != null && item.end != null;
      let rail;
      if (kind === 'current' && hasRange) {
        rail = '<div class="eld-rail" id="eld-rail-cur"><span class="eld-line is-track"><span class="eld-line-fill"></span></span><span class="eld-now" aria-hidden="true"></span></div>';
      } else {
        rail = '<div class="eld-rail"><span class="eld-line' + (kind === 'future' ? ' is-future' : '') + '"></span></div>';
      }
      let inner = '<div class="eld-tag">' + (kind === 'current' ? '<span class="eld-live-dot"></span>' : '') + adj[kind] + spec.label + '</div>'
        + '<div class="eld-name' + (tone ? ' ' + tone : '') + '">' + spec.name(item.idx) + '</div>'
        + '<div class="eld-sub">' + spec.sub(item.idx) + '</div>';
      if (kind === 'current' && hasRange) {
        inner += '<div class="eld-bar"><span class="eld-bar-fill" id="eld-bar-fill"></span></div>'
          + '<div class="eld-prog-meta">'
          + '<span>बीता <b id="eld-elapsed">—</b></span>'
          + '<span class="eld-pct" id="eld-pct">0%</span>'
          + '<span>शेष <b id="eld-remain">—</b></span></div>';
      }
      if (hasRange) inner += '<div class="eld-dur">कुल अवधि: ' + eldDur(item.end - item.start) + '</div>';
      return function () {
        return '<div class="eld-row eld-seg eld-seg--' + kind + '">' + rail
          + '<div class="eld-seg-card' + (tone ? ' ' + tone : '') + '">' + inner + '</div></div>';
      };
    }

    const p = tl.prev, c = tl.cur, n = tl.next;
    if (p) {
      rows.push(boundary(p.start, cap(p.idx) + ' प्रारंभ', true));
      rows.push(segment('past', p));
    }
    rows.push(boundary(c.start,
      (p ? cap(p.idx) + ' समाप्त · ' : '') + cap(c.idx) + ' प्रारंभ', true));
    rows.push(segment('current', c));
    rows.push(boundary(c.end,
      cap(c.idx) + ' समाप्त' + (n ? ' · ' + cap(n.idx) + ' प्रारंभ' : ''), false));
    if (n) {
      rows.push(segment('future', n));
      rows.push(boundary(n.end, cap(n.idx) + ' समाप्त', false));
    }

    // first/last rail stubs stop at the dot instead of running off the card
    host.innerHTML = rows.map(function (r, i) {
      const extra = (i === 0 ? 'eld-first' : '') + (i === rows.length - 1 ? ' eld-last' : '');
      return r(extra.trim());
    }).join('');

    const noteEl = document.getElementById('eld-note');
    if (noteEl) {
      noteEl.textContent = 'Note: ' + spec.label + ' की गणना आपके द्वारा चुने गए स्थान, समय व दिनांक के आधार पर की गई है।';
    }
    eldRefs = {
      clock: document.getElementById('eld-now-clock'),
      bar: document.getElementById('eld-bar-fill'),
      pct: document.getElementById('eld-pct'),
      elapsed: document.getElementById('eld-elapsed'),
      remain: document.getElementById('eld-remain'),
      rail: document.getElementById('eld-rail-cur')
    };
    eldUpdateLive(jdNow);
  }

  // Cheap per-tick update: progress bar, rail marker, elapsed/remaining, clock.
  function eldUpdateLive(jdNow) {
    const R = eldRefs;
    if (!R) return;
    const tz = PCH.tzOffsetMin || 330;
    if (R.clock) R.clock.textContent = (PCH.customDateTime ? 'चयनित समय: ' : 'अभी: ') + fmtTime(eldNow(), tz);
    const c = eldTL && eldTL.cur;
    if (!c || c.start == null || c.end == null) return;
    const total = c.end - c.start;
    const p = total > 0 ? Math.min(1, Math.max(0, (jdNow - c.start) / total)) : 0;
    if (R.bar) R.bar.style.width = (p * 100).toFixed(2) + '%';
    if (R.pct) R.pct.textContent = (p * 100).toFixed(1) + '%';
    if (R.elapsed) R.elapsed.textContent = eldDur(Math.max(0, jdNow - c.start));
    if (R.remain) R.remain.textContent = eldDur(Math.max(0, c.end - jdNow));
    if (R.rail) R.rail.style.setProperty('--p', p.toFixed(4));
  }

  function eldTick() {
    const page = document.getElementById(ELD_PAGE_ID);
    if (!page || page.style.display === 'none') { eldStopTimer(); return; }
    const jdNow = julianDay(eldNow());
    if (!Number.isFinite(jdNow)) return;
    // crossed into the next element: rebuild the whole timeline
    if (eldTL && eldTL.cur.end != null && jdNow >= eldTL.cur.end) { eldRender(); return; }
    eldUpdateLive(jdNow);
  }
  function eldStopTimer() { if (eldTimer) { clearInterval(eldTimer); eldTimer = null; } }
  // No point ticking a page nobody can see: paused while the tab is hidden, resumed (with an
  // immediate catch-up tick) when it comes back — see the visibilitychange listener below.
  function eldStartTimer() { eldStopTimer(); if (!document.hidden) eldTimer = setInterval(eldTick, 10000); }


  /* Permanent, date-independent explainers shown under the existing note on each element's timeline page.
     Static text only: no calculation, nothing here depends on the current Panchang values. */
  const ELD_INFO = {
  };
  function eldRenderInfo(key, spec) {
    const box = document.getElementById('eld-info'), txt = ELD_INFO[key];
    if (!box) return;
    if (!txt) { box.hidden = true; return; }
    document.getElementById('eld-info-title').textContent = spec.label + ' क्या है?';
    document.getElementById('eld-info-text').textContent = txt;
    box.hidden = false;
  }

  /* ── open / close ── */
  window.pchOpenElementDetail = function (key) {
    const spec = ELD_SPECS[key];
    if (!spec || PCH.lat === null) return;
    if (eldIsOpen()) return;   // double tap: already open - a 2nd call would push a 2nd history entry and mis-detect the page to return to
    if (spec.needsBirth) {
      const birth = pchGetBirthDetails();
      let idx = null;
      try { idx = birth ? pchBirthIndices(birth.birthDate, birth.birthTime) : null; } catch (e) { idx = null; }
      if (!idx) { window.openProfileModal(); return; }   // missing OR unusable → ask in the profile popup
      eldBirth = idx;
    }
    eldKey = key;
    eldScrollY = window.pageYOffset || 0;
    const fpEl = document.getElementById('page-fullpanchang');
    eldReturnPage = (fpEl && fpEl.style.display !== 'none') ? 'page-fullpanchang' : 'page-panchang';
    document.getElementById('eld-title').textContent = spec.label;
    if (window.spSetEldArt) window.spSetEldArt(key);
    document.getElementById('eld-sub').textContent = spec.desc;
    document.getElementById('eld-section-title').textContent = 'समय-रेखा';
    eldRenderInfo(key, spec);
    showSecondaryPage(ELD_PAGE_ID);
    eldRender();
    eldStartTimer();
    // give the phone's Back button/gesture something to pop
    spHistoryPushOver(ELD_PAGE_ID, eldReturnPage, { pchEld: 1 });
  };

  function eldClose() {
    eldStopTimer();
    eldTL = null;
    showSecondaryPage(eldReturnPage);
    spRestoreScroll(eldScrollY);
  }
  window.pchCloseElementDetail = function () {
    if (!eldIsOpen()) return;
    const own = !!(history.state && history.state.pchEld);
    eldClose();                                  // switch at once: no waiting for the browser
    if (own) spBackToUnder();                    // then drop the timeline's entry (and any popup entry above it)
  };

  function eldIsOpen() {
    const el = document.getElementById(ELD_PAGE_ID);
    return !!el && el.style.display !== 'none';
  }

  (function eldInit() {
    function open(item) { window.pchOpenElementDetail(item.getAttribute('data-eld')); }
    document.addEventListener('click', function (e) {
      const item = e.target.closest && e.target.closest('.pch-item[data-eld]');
      if (!item || e.target.closest('a')) return;   // the "जन्म विवरण दर्ज करें" link keeps its own action
      open(item);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && eldIsOpen()) { window.pchCloseElementDetail(); return; }
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const item = e.target.closest && e.target.closest('.pch-item[data-eld]');
      if (item && e.target === item) { e.preventDefault(); open(item); }
    });
    window.addEventListener('popstate', function () {
      if (spPopping) return;                                        // our own in-app step: the screen is already right
      if (eldIsOpen() && !(history.state && history.state.pchEld)) eldClose();   // still on its entry = a popup above it closed
    });
    document.addEventListener('visibilitychange', function () {
      if (!eldIsOpen()) return;
      if (document.hidden) eldStopTimer();
      else { eldTick(); eldStartTimer(); }
    });
  })();



  /* ══════════════════════════════════════════════════════════════════
     VOICE SEARCH · "पंचांग से पूछें"
     The user speaks (or types) a question; the answer is worked out ON THE PHONE from the app's own calculations
     (festivals, tithi / masa, Choghadiya, Hora, Rahu Kaal…, public holidays, muhurat dates) and shown as text and,
     optionally, read aloud. No server or paid API: speech → text uses the browser's built-in recognition
     (on Android Chrome that is Google's speech service, so the spoken audio goes to Google), text → speech uses the
     phone's own voice. Typed questions never leave the phone.
     Pieces: vsNorm/vsParse* (understand the question) → vsAnswer* (one per question type) → vsRender/vsSpeak.
     Nothing here changes any other screen; "पंचांग में देखें" only calls the app's existing date picker / lists.
     ══════════════════════════════════════════════════════════════════ */
  (function () {
    const VS = { rec: null, sess: null, listening: false, open: false, lastSpeech: '', gen: 0, yearCache: {} };
    const VS_SPEAK_KEY = 'pch_voice_speak_v1';

    /* ── text normalisation ── */
    const VS_DEV_DIGITS = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };
    function vsNorm(s) {
      return String(s || '').toLowerCase()
        .replace(/[०-९]/g, c => VS_DEV_DIGITS[c])
        .replace(/\u093C/g, '')            // nukta (ड़ → ड, ज़ → ज …)
        .replace(/\u0901/g, '\u0902')      // chandrabindu → anusvara
        .replace(/[?？!।,;"'“”‘’()\[\]]/g, ' ')
        .replace(/\s+/g, ' ').trim();
    }
    const vsHas = (q, list) => list.some(w => (' ' + q + ' ').indexOf(' ' + w + ' ') !== -1);
    const vsHasPart = (q, list) => list.some(w => q.indexOf(w) !== -1);

    // Hindi number words (normalised spelling) → value
    const VS_NUMW = {
      'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाच': 5, 'छह': 6, 'छः': 6, 'छे': 6, 'छै': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'नो': 9, 'दस': 10,
      'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15, 'पन्द्रह': 15, 'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19, 'बीस': 20,
      'इक्कीस': 21, 'बाईस': 22, 'बाइस': 22, 'तेईस': 23, 'तेइस': 23, 'चौबीस': 24, 'पच्चीस': 25, 'छब्बीस': 26, 'सत्ताईस': 27, 'सत्ताइस': 27,
      'अट्ठाईस': 28, 'अठाईस': 28, 'अट्ठाइस': 28, 'उनतीस': 29, 'तीस': 30, 'इकतीस': 31, 'इकत्तीस': 31, 'पैंतीस': 35, 'चालीस': 40,
      'पैंतालीस': 45, 'पैंतालिस': 45, 'पचास': 50
    };
    // Turn number words into digits ("दो हजार सत्ताईस" → 2027, "साढ़े सात" → "7:30", "सवा आठ" → "8:15", "पौने नौ" → "8:45")
    function vsNumbers(q) {
      q = q.replace(/(दो|2)\s*(हजार|हज़ार)\s*(\S+)?/g, function (m, a, b, c) {
        const n = c && (/^\d+$/.test(c) ? +c : VS_NUMW[c]);
        return n ? String(2000 + n) : (c ? '2000 ' + c : '2000');
      });
      q = q.replace(/(\S+)/g, w => (VS_NUMW[w] !== undefined ? String(VS_NUMW[w]) : w));
      q = q.replace(/साढे\s+(\d{1,2})/g, (m, h) => h + ':30').replace(/सवा\s+(\d{1,2})/g, (m, h) => h + ':15')
        .replace(/पौने\s+(\d{1,2})/g, (m, h) => (((+h + 10) % 12) + 1) + ':45')
        .replace(/(^|\s)डेढ(\s|$)/g, '$11:30$2').replace(/(^|\s)ढाई(\s|$)/g, '$12:30$2');
      return q;
    }

    /* ── vocabulary ── */
    const VS_MONTHS = [
      ['जनवरी', 'january', 'jan'], ['फरवरी', 'फ़रवरी', 'february', 'feb'], ['मार्च', 'march', 'mar'], ['अप्रैल', 'अप्रेल', 'april', 'apr'],
      ['मई', 'may'], ['जून', 'june', 'jun'], ['जुलाई', 'july', 'jul'], ['अगस्त', 'august', 'aug'], ['सितंबर', 'सितम्बर', 'september', 'sep', 'sept'],
      ['अक्टूबर', 'अक्तूबर', 'october', 'oct'], ['नवंबर', 'नवम्बर', 'november', 'nov'], ['दिसंबर', 'दिसम्बर', 'december', 'dec']
    ].map(a => a.map(vsNorm));
    const VS_MASA = [
      ['चैत्र', 'चैत', 'चैतर'], ['वैशाख', 'बैसाख', 'बैशाख', 'वैसाख'], ['ज्येष्ठ', 'जेठ', 'ज्येष्ट', 'जेष्ठ'], ['आषाढ', 'आषाड', 'असाढ', 'आसाढ'],
      ['श्रावण', 'सावन', 'श्रवण'], ['भाद्रपद', 'भादो', 'भादों', 'भाद्रपद', 'भाद्र'], ['आश्विन', 'आसोज', 'क्वार', 'कुआर', 'अश्विन'], ['कार्तिक', 'कातिक', 'कार्तिक'],
      ['मार्गशीर्ष', 'अगहन', 'मिगसर', 'मार्गशिर्ष'], ['पौष', 'पूस', 'पोष'], ['माघ', 'माह माघ'], ['फाल्गुन', 'फागुन', 'फाल्गुण']
    ].map(a => a.map(vsNorm));
    const VS_TITHI = [
      ['प्रतिपदा', 'पडवा', 'पड़वा', 'एकम', 'परवा'], ['द्वितीया', 'दूज', 'बीज'], ['तृतीया', 'तीज'], ['चतुर्थी', 'चौथ'], ['पंचमी', 'पांचम'],
      ['षष्ठी', 'छठ', 'षष्टी'], ['सप्तमी', 'सातम', 'सातें'], ['अष्टमी', 'आठम', 'आठें'], ['नवमी', 'नौमी'], ['दशमी', 'दसमी'],
      ['एकादशी', 'ग्यारस', 'इकादशी'], ['द्वादशी', 'बारस'], ['त्रयोदशी', 'तेरस'], ['चतुर्दशी', 'चौदस'],
      ['पूर्णिमा', 'पूनम', 'पूर्णमासी', 'पूर्णिमा'], ['अमावस्या', 'अमावस', 'मावस', 'अमावसी', 'अमावश्या']
    ].map(a => a.map(vsNorm));
    const VS_SHUKLA = ['शुक्ल', 'सुदी', 'सुदि', 'शुद्ध', 'शुकल'].map(vsNorm);
    const VS_KRISHNA = ['कृष्ण', 'बदी', 'बदि', 'वदी', 'वदि', 'कृष्णा'].map(vsNorm);
    const VS_WEEKDAYS = [['रविवार', 'इतवार', 'sunday'], ['सोमवार', 'monday'], ['मंगलवार', 'tuesday'], ['बुधवार', 'wednesday'],
      ['गुरुवार', 'बृहस्पतिवार', 'वीरवार', 'thursday'], ['शुक्रवार', 'friday'], ['शनिवार', 'saturday']].map(a => a.map(vsNorm));
    const VS_CHOGH_NAMES = ['अमृत', 'शुभ', 'लाभ', 'चर', 'रोग', 'काल', 'उद्वेग'];
    const VS_PLANETS = [['सूर्य', 'सूरज', 'रवि'], ['चंद्र', 'चंद्रमा', 'चांद', 'सोम'], ['मंगल'], ['बुध'], ['गुरु', 'बृहस्पति', 'गुरू'], ['शुक्र'], ['शनि']].map(a => a.map(vsNorm));
    const VS_PLANET_KEY = ['सूर्य', 'चंद्र', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'];
    // What each Choghadiya is traditionally used for (the Hora page has its own HORA_INFO)
    const VS_CHOGH_TASKS = {
      'अमृत': 'सभी शुभ कार्यों के लिए श्रेष्ठ — पूजा, नया काम शुरू करना, खरीदारी, यात्रा।',
      'शुभ': 'विवाह, धार्मिक कार्य, पूजा-पाठ, शिक्षा व मांगलिक कार्यों के लिए शुभ।',
      'लाभ': 'व्यापार, लेन-देन, नया व्यवसाय, पढ़ाई व लाभ वाले कार्यों के लिए शुभ।',
      'चर': 'यात्रा, वाहन से जुड़े और चलते-फिरते कामों के लिए ठीक (सामान्य)।',
      'उद्वेग': 'अशुभ माना जाता है; केवल सरकारी काम-काज के लिए ठीक माना जाता है। नए शुभ कार्य टालें।',
      'रोग': 'अशुभ; विवाद, कर्ज़ चुकाने जैसे कामों के अलावा नए शुभ कार्य न करें।',
      'काल': 'अशुभ; शुभ कार्य टालें। केवल मशीनरी/मेहनत वाले कामों के लिए माना जाता है।'
    };

    /* ── date / time helpers (all dates are the LOCATION's local calendar dates) ── */
    const vsTz = () => (PCH && PCH.tzOffsetMin) || 330;
    function vsNowLocal() { const t = new Date(Date.now() + vsTz() * 60000); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes() }; }
    const vsYmd = o => o.y + '-' + pad2(o.m + 1) + '-' + pad2(o.d);
    const vsAddDays = (o, n) => { const t = new Date(Date.UTC(o.y, o.m, o.d + n)); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() }; };
    const vsWeekday = o => new Date(Date.UTC(o.y, o.m, o.d)).getUTCDay();
    const vsInstant = (o, h, mi) => new Date(Date.UTC(o.y, o.m, o.d, h, mi) - vsTz() * 60000);
    function vsDateText(o, withYear) {
      return WEEKDAY_NAMES[vsWeekday(o)] + ', ' + o.d + ' ' + MONTH_NAMES_HI[o.m] + (withYear === false ? '' : ' ' + o.y);
    }
    const vsT = dt => fmtTime(dt, vsTz());
    const vsSpan = (a, b) => vsT(a) + ' – ' + vsT(b);
    const vsLocalOf = dt => { const t = new Date(dt.getTime() + vsTz() * 60000); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() }; };

    // Find a date in the question. Returns { y, m, d } (d may be null = whole month), plus flags.
    function vsParseDate(q, now) {
      const past = vsHas(q, ['था', 'थी', 'थे', 'गया', 'गई', 'गयी', 'बीता', 'बीती', 'पिछले', 'पिछली', 'पिछला']);
      let y = null, m = null, d = null, rel = null;
      const ym = q.match(/\b(19\d\d|20\d\d|21\d\d)\b/); if (ym) y = +ym[1];
      let mm = q.match(/\b(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?\b/);
      if (mm && +mm[2] >= 1 && +mm[2] <= 12 && +mm[1] >= 1 && +mm[1] <= 31 && !/\d:\d/.test(mm[0])) {
        d = +mm[1]; m = +mm[2] - 1; if (mm[3]) y = mm[3].length === 2 ? 2000 + +mm[3] : +mm[3];
      } else {
        for (let i = 0; i < 12 && m === null; i++) {
          for (const w of VS_MONTHS[i]) {
            const re = new RegExp('(?:^|\\s)(?:(\\d{1,2})\\s*(?:तारीख\\s*)?)?' + w + '(?:\\s+(?:की|को|के)?\\s*(\\d{1,2})(?!\\d|:))?(?=\\s|$)');
            const x = q.match(re);
            if (x) { m = i; d = x[1] ? +x[1] : (x[2] && +x[2] <= 31 ? +x[2] : null); break; }
          }
        }
      }
      if (m === null) {
        if (vsHas(q, ['आज', 'today', 'अभी', 'इस समय', 'now', 'abhi', 'aaj'])) rel = 0;
        else if (vsHas(q, ['परसों'])) rel = past ? -2 : 2;
        else if (vsHas(q, ['कल', 'kal', 'tomorrow'])) rel = past ? -1 : 1;
        else if (vsHas(q, ['yesterday'])) rel = -1;
        if (rel !== null) { const o = vsAddDays(now, rel); return { y: o.y, m: o.m, d: o.d, rel: rel, explicit: true }; }
        for (let i = 0; i < 7; i++) if (vsHas(q, VS_WEEKDAYS[i])) {   // "सोमवार को" = the next Monday (today counts)
          let o = { y: now.y, m: now.m, d: now.d }, k = 0;
          while (vsWeekday(o) !== i && k++ < 7) o = vsAddDays(o, 1);
          if (vsHas(q, ['अगले', 'अगला', 'next']) && vsYmd(o) === vsYmd(now)) o = vsAddDays(o, 7);
          return { y: o.y, m: o.m, d: o.d, explicit: true, weekday: true };
        }
        if (vsHas(q, ['अगले महीने', 'अगला महीना', 'next month'])) { const t = new Date(Date.UTC(now.y, now.m + 1, 1)); return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: null, explicit: true }; }
        if (vsHas(q, ['इस महीने', 'इस महीना', 'this month'])) return { y: now.y, m: now.m, d: null, explicit: true };
        return { y: y, m: null, d: null, explicit: false, yearOnly: y !== null };
      }
      if (y === null) {   // month named without a year: this year, or next year if that month (day) is already over
        y = now.y;
        const ref = Date.UTC(now.y, now.m, now.d), cand = d ? Date.UTC(y, m, d) : Date.UTC(y, m + 1, 0);
        if (cand < ref && !past) y++;
      }
      return { y: y, m: m, d: d, explicit: true };
    }
    // Find a clock time ("सुबह 7 बजे", "7:30", "शाम साढ़े 6", "रात 9:15"). Returns { h, mi } (24 h) or null.
    function vsParseTime(q) {
      let h = null, mi = 0, x;
      if ((x = q.match(/(\d{1,2})[:.](\d{2})/))) { h = +x[1]; mi = +x[2]; }
      else if ((x = q.match(/(\d{1,2})\s*(?:बजकर|बज के|बजके)\s*(\d{1,2})/))) { h = +x[1]; mi = +x[2]; }
      else if ((x = q.match(/(\d{1,2})\s*(?:बजे|बज|baje|o clock|oclock)/))) { h = +x[1]; }
      else if ((x = q.match(/(\d{1,2})\s*(am|pm|a\.m\.|p\.m\.)/))) { h = +x[1]; }
      else if ((x = q.match(/(?:सुबह|शाम|रात|दोपहर|सवेरे|प्रातः)\s*(?:के\s*)?(\d{1,2})(?!\d)/))) { h = +x[1]; }
      if (h === null || h > 23 || mi > 59) return null;
      const pm = /(\d)\s*pm|p\.m\./.test(q), am = /(\d)\s*am|a\.m\./.test(q);
      if (h <= 12) {
        if (pm || vsHas(q, ['शाम', 'साँझ', 'सांझ'])) { if (h < 12) h += 12; }
        else if (vsHas(q, ['दोपहर'])) { if (h < 12 && h <= 5) h += 12; }
        else if (vsHas(q, ['रात', 'रात्रि'])) { if (h >= 6 && h < 12) h += 12; else if (h === 12) h = 0; }
        else if (am || vsHas(q, ['सुबह', 'सवेरे', 'प्रातः', 'प्रात', 'भोर'])) { if (h === 12) h = 0; }
        else if (h >= 1 && h <= 5) h += 12;   // no period word: "3 बजे" = afternoon, "7 बजे" = morning
      }
      return { h: h, mi: mi };
    }
    function vsParsePaksha(q) { return vsHasPart(q, VS_SHUKLA) ? 'शुक्ल' : (vsHasPart(q, VS_KRISHNA) ? 'कृष्ण' : null); }
    function vsParseMasa(q) {
      for (let i = 0; i < 12; i++) if (vsHas(q, VS_MASA[i])) return i;
      if (/(^|\s)मांग(\s|$)/.test(q) && vsHas(q, ['महीना', 'महीने', 'मास', 'माह'])) return 10;   // "माघ" is often heard as "मांग"
      return -1;
    }
    function vsParseTithi(q) { for (let i = 0; i < VS_TITHI.length; i++) if (vsHas(q, VS_TITHI[i])) return i; return -1; }   // 0-13 = 1..14, 14 = पूर्णिमा, 15 = अमावस्या

    /* ── festival search over a whole year (the app's own Vrat/Tyohar list, month by month) ── */
    function vsYearEvents(y) {
      const key = y + '|' + PCH.lat + ',' + PCH.lon + '|' + vsTz();
      if (VS.yearCache[key]) return VS.yearCache[key];
      let out = [];
      for (let m = 0; m < 12; m++) out = out.concat(pchVratMonthEvents(y, m));
      return (VS.yearCache[key] = out);
    }
    const VS_FEST_ALIAS = [
      [/दिवाली|दीवाली|दिपावली|deepawali|diwali/g, 'दीपावली'], [/धनतेरस|धन तेरस|धनत्रयोदशी/g, 'धनतेरस'], [/राखी|रक्षा बंधन|rakhi/g, 'रक्षाबंधन'],
      [/करवाचौथ|करवा चौथ|करवा चोथ|karwa chauth/g, 'करवा चौथ'], [/दशहरा|दसहरा|दशेरा|विजयदशमी|dussehra/g, 'दशहरा'], [/होली|holi/g, 'होली'],
      [/शिवरात्री|शिवरात्रि|shivratri/g, 'शिवरात्रि'], [/नवरात्रे|नवरात्र(?!ि)|नवरात्री|navratri/g, 'नवरात्रि'], [/संक्रान्ति|संक्रान्त|संक्रांत(?!ि)|sankranti/g, 'संक्रांति'],
      [/भैया दूज|भैयादूज|भाई दूज|भाईदूज|भाई बीज/g, 'भाई दूज'], [/गणेश चौथ|गणपति|ganesh chaturthi/g, 'गणेश चतुर्थी'], [/जन्माष्टमी|janmashtami/g, 'जन्माष्टमी'],
      [/छोटी दिवाली|छोटी दीपावली|रूप चौदस/g, 'नरक चतुर्दशी'], [/गोवर्धन|अन्नकूट/g, 'गोवर्धन'], [/ग्रहण|grahan|eclipse/g, 'ग्रहण'],
      [/हनुमान जयंती|हनुमान जन्मोत्सव/g, 'हनुमान जयंती'], [/वसंत पंचमी|बसंत पंचमी|सरस्वती पूजा/g, 'वसंत पंचमी'], [/अक्षय तृतीया|आखा तीज/g, 'अक्षय तृतीया'],
      [/देवउठनी|देव उठनी|देवोत्थान|प्रबोधिनी/g, 'देवउठनी'], [/लोहडी/g, 'लोहड़ी']
    ];
    const VS_STOP = new Set(['कब', 'है', 'हैं', 'था', 'थी', 'थे', 'होगा', 'होगी', 'होंगे', 'होगे', 'आ', 'आएगा', 'आएगी', 'आयेगा', 'आयेगी', 'रहा', 'रही', 'रहे', 'को', 'की', 'का', 'के', 'में', 'मे', 'पर', 'से',
      'तारीख', 'तारीखों', 'दिन', 'कौन', 'कौनसी', 'कौनसा', 'सी', 'सा', 'क्या', 'साल', 'वर्ष', 'इस', 'अगले', 'अगली', 'अगला', 'पिछले', 'पिछली', 'पिछला', 'बताओ', 'बताइए', 'बताएं', 'बताए',
      'मुझे', 'date', 'kab', 'hai', 'त्योहार', 'त्यौहार', 'व्रत', 'पर्व', 'मनाया', 'मनाई', 'जाएगा', 'जाएगी', 'जायेगा', 'जायेगी', 'किस', 'कितनी', 'कितने', 'कितना', 'बजे', 'अभी', 'आने', 'वाला',
      'वाली', 'वाले', 'आज', 'कल', 'परसों', 'लगेगा', 'लगेगी', 'शुरू', 'और', 'या', 'भी', 'तो', 'ये', 'यह', 'वो', 'वह', 'पड़', 'पड', 'पडेगा', 'पडेगी', 'पड़ेगा', 'पड़ेगी', 'when', 'is', 'the', 'in', 'of',
      'ka', 'ki', 'ke', 'me', 'kab', 'hoga', 'hogi', 'please', 'प्लीज', 'जी', 'बता', 'दो', 'दीजिए', 'दें', 'देना', 'इंग्लिश', 'अंग्रेजी', 'कैलेंडर', 'डेट', 'तिथि', 'तारीख़']);
    function vsFestTokens(s) {
      let t = vsNorm(s);
      VS_FEST_ALIAS.forEach(a => { t = t.replace(a[0], a[1]); });
      return t.split(/[\s\/\-]+/).filter(w => w.length >= 2 && !VS_STOP.has(w) && !/^\d+$/.test(w)
        && !VS_MONTHS.some(a => a.indexOf(w) !== -1) && !VS_WEEKDAYS.some(a => a.indexOf(w) !== -1));
    }
    // A label holds several names separated by ", " — but never split inside brackets ("मकर संक्रांति (पोंगल, उत्तरायण)")
    function vsSplitNames(label) {
      const out = []; let depth = 0, cur = '';
      for (const ch of label) {
        if (ch === '(') depth++; else if (ch === ')') depth = Math.max(0, depth - 1);
        if (ch === ',' && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += ch;
      }
      if (cur.trim()) out.push(cur.trim());
      return out;
    }
    const vsCore = name => name.replace(/\([^)]*\)/g, ' ').trim();
    // Best festival name for the question; looks in `years`, prefers the nearest date on/after `from` (ms) unless past
    function vsFindFestival(q, years, fromMs, past) {
      const qt = vsFestTokens(q);
      if (!qt.length) return null;
      let best = null;
      years.forEach(function (y) {
        vsYearEvents(y).forEach(function (ev) {
          vsSplitNames(ev.label).forEach(function (name) {
            const nt = vsFestTokens(name), nj = nt.join(' '), core = vsFestTokens(vsCore(name));
            let hit = 0;
            qt.forEach(w => { if (nt.indexOf(w) !== -1) hit += 1; else if (w.length >= 4 && nj.indexOf(w) !== -1) hit += 0.75; });
            if (!hit) return;
            const coreHit = qt.filter(w => core.indexOf(w) !== -1).length;
            // all of the question's words, then how much of the festival's main name (outside brackets) they cover
            const score = hit / qt.length + (coreHit / Math.max(core.length, 1)) * 0.25;
            if (score < 0.5) return;
            const t = ev.dateObj.getTime();
            const dist = fromMs === null ? 0 : (past ? (t <= fromMs ? fromMs - t : 1e15 + t) : (t >= fromMs ? t - fromMs : 1e15 + (fromMs - t)));
            if (!best || score > best.score + 1e-9 || (Math.abs(score - best.score) < 1e-9 && dist < best.dist)) best = { score: score, dist: dist, ev: ev, name: name };
          });
        });
      });
      return best;
    }

    /* ── day-level Panchang scans (tithi at local sunrise, Purnimant masa) ── */
    function vsDayPanchang(o) {
      const info = pchCalDayInfo(o.y, o.m, o.d);
      const masa = pchCalMonthMasa(o.y, o.m)[o.d - 1];
      return { idx: info.idx, masa: masa, paksha: info.idx >= 15 ? 'कृष्ण' : 'शुक्ल', name: info.name };
    }
    // Every day from `start` for up to `maxDays`: first day whose sunrise tithi matches (a skipped / kshaya tithi is
    // reported on the day it starts, like the calendar does for Purnima / Amavasya)
    function vsScanTithi(start, maxDays, tithiIdx, paksha, masaName) {
      const want = [];
      if (tithiIdx === 14) want.push(14); else if (tithiIdx === 15) want.push(29);
      else { if (paksha !== 'कृष्ण') want.push(tithiIdx); if (paksha !== 'शुक्ल') want.push(tithiIdx + 15); }
      let o = start, cur = vsDayPanchang(o);
      for (let i = 0; i < maxDays; i++) {
        const next = vsAddDays(o, 1), nx = vsDayPanchang(next);
        for (const w of want) {
          const masaOk = !masaName || cur.masa === masaName || (w === cur.idx ? false : nx.masa === masaName);
          if (cur.idx === w && (!masaName || cur.masa === masaName)) return { day: o, kshaya: false };
          const span = (nx.idx - cur.idx + 30) % 30;   // tithis passed between the two sunrises
          if (span >= 2 && ((w - cur.idx + 30) % 30) > 0 && ((w - cur.idx + 30) % 30) < span && masaOk) return { day: o, kshaya: true };
        }
        o = next; cur = nx;
      }
      return null;
    }
    function vsScanMasa(start, maxDays, masaName) {
      let o = start, prev = vsDayPanchang(vsAddDays(o, -1)).masa;
      for (let i = 0; i < maxDays; i++) {
        const m = vsDayPanchang(o).masa;
        if (m === masaName && prev !== masaName) {
          let e = o, k = 0;
          while (k++ < 40 && vsDayPanchang(vsAddDays(e, 1)).masa === masaName) e = vsAddDays(e, 1);
          return { start: o, end: e };
        }
        prev = m; o = vsAddDays(o, 1);
      }
      return null;
    }
    // Tithi / nakshatra / yoga / karana … at an instant
    function vsPanchangAt(dt) {
      const jd = julianDay(dt), snap = pchPanchangSnapshotAt(jd);
      const tEnd = findNextTransition(jd, tithiIndexAt), nEnd = findNextTransition(jd, nakshatraIndexAt);
      return { tithi: snap.tithi.name, paksha: snap.pakshaShort, masa: snap.masa, nak: getNakshatra(snap.moon, jd), yoga: getYoga(snap.sun, snap.moon, jd),
        karana: getKarana(snap.sun, snap.moon), tEnd: tEnd ? toDate(tEnd) : null, nEnd: nEnd ? toDate(nEnd) : null };
    }
    async function vsSun(o) { return pchSunTimesWithFallback(vsYmd(o)); }

    /* ── answers ── each returns { title, lines: [html], open?: { kind, ... } } ── */
    const VS_DEFAULT_TIME_NOTE = '';
    async function vsAnsChogh(q, o, tm, now, isHora) {
      const data = isHora ? await pchHoraComputeFor(vsYmd(o)) : await pchChoghComputeFor(vsYmd(o));
      const all = data.prevNightRows.concat(data.dayRows, data.nightRows);
      const label = isHora ? 'होरा' : 'चौघड़िया';
      const nm = r => isHora ? r.planet : r.name;
      let filter = null;
      if (isHora) { for (let i = 0; i < 7; i++) if (vsHas(q, VS_PLANETS[i])) filter = VS_PLANET_KEY[i]; }
      else {
        // "शुभ" names the Shubh Choghadiya only right before the word Choghadiya ("…कौन से काम करने शुभ होते हैं" is not a filter)
        for (const n of VS_CHOGH_NAMES) {
          if (n === 'शुभ' ? /शुभ\s+(चौघ|चोघ|चौग|वाला|वाली)/.test(q) : vsHas(q, [vsNorm(n)])) { filter = n; break; }
        }
        if (vsHas(q, ['अच्छा', 'अच्छी', 'अच्छे', 'बढिया', 'good']) || /शुभ\s+समय/.test(q)) filter = 'GOOD';
      }
      const want = r => !filter || (filter === 'GOOD' ? CHOGH_TYPE[r.name] === 'good' : nm(r) === filter);
      const at = tm ? vsInstant(o, tm.h, tm.mi) : (o.y === now.y && o.m === now.m && o.d === now.d ? new Date() : null);
      const desc = r => isHora ? (HORA_INFO[r.planet] ? HORA_INFO[r.planet].short : '') : (VS_CHOGH_TASKS[r.name] || '');
      const tone = r => isHora ? '' : ' (' + (PCH_TONE_LABEL[CHOGH_TYPE[r.name]] || 'सामान्य') + ')';
      const lines = [];
      const dayText = vsDateText(o);
      if (at) {
        const curI = all.findIndex(r => at >= r.start && at < r.end);
        const cur = curI >= 0 ? all[curI] : null;
        const askNext = filter && (vsHas(q, ['अगला', 'अगली', 'आने', 'next', 'कब', 'कितने', 'कितनी', 'बाद']) || !cur || !want(cur));
        if (askNext) {
          if (cur && want(cur)) lines.push('<b>' + nm(cur) + ' ' + label + '</b> उस समय चल रहा है: ' + vsSpan(cur.start, cur.end) + '।');
          const nx = all.slice(curI + 1).filter(want)[0];
          if (nx) {
            lines.push((cur && want(cur) ? 'इसके बाद अगला ' : (tm ? fmtTime(at, vsTz()) + ' के बाद अगला ' : 'अगला ')) + '<b>' + nm(nx) + ' ' + label + '</b>' + tone(nx) + ': ' + vsSpan(nx.start, nx.end) + (vsLocalOf(nx.start).d !== o.d ? ' (' + vsDateText(vsLocalOf(nx.start), false) + ')' : '') + '।');
            if (desc(nx)) lines.push(desc(nx));
          } else lines.push('उस दिन इसके बाद ' + (filter === 'GOOD' ? 'कोई शुभ' : filter) + ' ' + label + ' नहीं है।');
        } else if (cur) {
          lines.push((tm ? fmtTime(at, vsTz()) + ' पर' : 'अभी') + ' <b>' + nm(cur) + ' ' + label + '</b>' + tone(cur) + ' है: ' + vsSpan(cur.start, cur.end) + '।');
          if (desc(cur)) lines.push((isHora ? 'इस होरा में शुभ कार्य: ' : '') + desc(cur));
          const nx = all[curI + 1];
          if (nx) lines.push('इसके बाद: ' + nm(nx) + ' ' + label + tone(nx) + ' ' + vsSpan(nx.start, nx.end) + '।');
        } else lines.push('उस समय का ' + label + ' नहीं निकल सका।');
      } else {
        const rows = data.dayRows.filter(want);
        lines.push('दिन का ' + label + (filter ? ' (' + (filter === 'GOOD' ? 'शुभ' : filter) + ')' : '') + ':');
        rows.forEach(r => lines.push('• ' + nm(r) + tone(r) + ' — ' + vsSpan(r.start, r.end)));
        const nrows = data.nightRows.filter(want);
        if (nrows.length) { lines.push('रात का ' + label + ':'); nrows.forEach(r => lines.push('• ' + nm(r) + tone(r) + ' — ' + vsSpan(r.start, r.end))); }
      }
      return { title: dayText + ' · ' + label, lines: lines, open: { kind: isHora ? 'hora' : 'chogh', o: o, tm: tm } };
    }
    async function vsAnsKaal(q, o, which) {
      const s = await vsSun(o), wd = vsWeekday(o);
      const names = { rahu: 'राहु काल', yama: 'यमगंड काल', gulika: 'गुलिक काल', abhijit: 'अभिजीत मुहूर्त', brahma: 'ब्रह्म मुहूर्त', bhadra: 'भद्रा काल', sun: 'सूर्योदय / सूर्यास्त' };
      const lines = [];
      if (which === 'sun') {
        lines.push('सूर्योदय: <b>' + vsT(s.sunrise) + '</b>, सूर्यास्त: <b>' + vsT(s.sunset) + '</b>' + (s.approx ? ' (अनुमानित)' : '') + '।');
      } else if (which === 'bhadra') {
        const b = findBhadraKaalToday(julianDay(vsInstant(o, 0, 0)));
        lines.push(b ? 'भद्रा: <b>' + vsSpan(b.start, b.end) + '</b>' + (vsLocalOf(b.end).d !== o.d ? ' (अगले दिन तक)' : '') + '। इस समय शुभ कार्य नहीं किए जाते।' : 'उस दिन भद्रा नहीं है।');
      } else {
        const w = which === 'rahu' ? kaalWindow(s.sunrise, s.sunset, wd, RAHU_SLOT) : which === 'yama' ? kaalWindow(s.sunrise, s.sunset, wd, YAMA_SLOT)
          : which === 'gulika' ? kaalWindow(s.sunrise, s.sunset, wd, GULIKA_SLOT) : which === 'abhijit' ? abhijitWindow(s.sunrise, s.sunset) : brahmaMuhurtWindow(s.sunrise);
        lines.push(names[which] + ': <b>' + vsSpan(w.start, w.end) + '</b>।');
        if (which === 'rahu' || which === 'yama' || which === 'gulika') lines.push('इस समय नए शुभ कार्य शुरू नहीं किए जाते।');
        if (which === 'abhijit') lines.push(wd === 3 ? 'बुधवार को अभिजीत मुहूर्त शुभ नहीं माना जाता।' : 'दिन का सबसे शुभ समय माना जाता है।');
      }
      return { title: vsDateText(o) + ' · ' + names[which], lines: lines, open: { kind: 'day', o: o } };
    }
    function vsAnsDayPanchang(q, o, tm, now) {
      const isNow = !tm && o.y === now.y && o.m === now.m && o.d === now.d && vsHas(q, ['अभी', 'इस समय', 'now', 'abhi', 'चल']);
      let at;
      if (tm) at = vsInstant(o, tm.h, tm.mi);
      else if (isNow) at = new Date();
      else { const sr = pchApproxSunriseSetMin(o.y, o.m, o.d, vsTz()); at = new Date(Date.UTC(o.y, o.m, o.d) + (sr.rise - vsTz()) * 60000); }
      const p = vsPanchangAt(at);
      const when = tm ? fmtTime(at, vsTz()) + ' पर' : (isNow ? 'अभी' : 'सूर्योदय पर');
      const lines = [];
      const only = vsHas(q, ['तिथि']) ? 'tithi' : vsHas(q, ['नक्षत्र']) ? 'nak' : vsHas(q, ['योग']) ? 'yoga' : vsHas(q, ['करण']) ? 'karana' : (vsHas(q, ['पक्ष'])) ? 'paksha' : (vsHas(q, ['महीना', 'महीने', 'मास', 'माह']) ? 'masa' : null);
      const tLine = 'तिथि: <b>' + p.paksha + ' ' + p.tithi + '</b>' + (p.tEnd ? ' (' + vsT(p.tEnd) + (vsLocalOf(p.tEnd).d !== vsLocalOf(at).d ? ', ' + vsDateText(vsLocalOf(p.tEnd), false) : '') + ' तक)' : '');
      const nLine = 'नक्षत्र: <b>' + p.nak + '</b>' + (p.nEnd ? ' (' + vsT(p.nEnd) + (vsLocalOf(p.nEnd).d !== vsLocalOf(at).d ? ', ' + vsDateText(vsLocalOf(p.nEnd), false) : '') + ' तक)' : '');
      if (only === 'tithi' || only === 'paksha') lines.push(when + ' ' + tLine + '। मास: ' + p.masa + ' (पूर्णिमांत)।');
      else if (only === 'nak') lines.push(when + ' ' + nLine + '।');
      else if (only === 'yoga') lines.push(when + ' योग: <b>' + p.yoga + '</b>।');
      else if (only === 'karana') lines.push(when + ' करण: <b>' + p.karana + '</b>।');
      else if (only === 'masa') lines.push(when + ' हिंदू मास: <b>' + p.masa + '</b> (पूर्णिमांत), ' + p.paksha + ' पक्ष।');
      else {
        lines.push(tLine + '।'); lines.push(nLine + '।');
        lines.push('योग: ' + p.yoga + ', करण: ' + p.karana + ', मास: ' + p.masa + ' (पूर्णिमांत)।');
        const ev = pchVratMonthEvents(o.y, o.m).filter(e => e.dateObj.getUTCDate() === o.d)[0];
        if (ev) lines.push('व्रत-त्योहार: ' + ev.label + '।');
        const hol = vsHolidaysOn(o, null);
        if (hol.length) lines.push('अवकाश: ' + hol.map(h => h.name + ' (' + h.cats + ')').join('; ') + '।');
      }
      return { title: vsDateText(o) + (tm ? ', ' + fmtTime(at, vsTz()) : ''), lines: lines, open: { kind: 'day', o: o, tm: tm } };
    }
    function vsAnsFestival(q, dt, now) {
      const nowMs = Date.UTC(now.y, now.m, now.d);
      const past = vsHas(q, ['था', 'थी', 'थे', 'गया', 'गई', 'गयी', 'पिछले', 'पिछली', 'पिछला', 'मनाया गया', 'मनाई गई']);
      let years, from;
      if (dt.y !== null && dt.m === null) { years = [dt.y]; from = past ? null : (dt.y === now.y ? nowMs : null); }
      else if (dt.y !== null && dt.m !== null) { years = [dt.y]; from = Date.UTC(dt.y, dt.m, 1); }
      else { years = past ? [now.y, now.y - 1] : [now.y, now.y + 1]; from = nowMs; }
      const best = vsFindFestival(q, years, from, past);
      if (!best) return null;
      if (dt.m !== null && dt.y !== null && best.ev.dateObj.getUTCMonth() !== dt.m) { /* asked about a month: keep the best anyway */ }
      const ev = best.ev, o = { y: ev.dateObj.getUTCFullYear(), m: ev.dateObj.getUTCMonth(), d: ev.dateObj.getUTCDate() };
      const isPast = Date.UTC(o.y, o.m, o.d) < nowMs;
      const lines = ['<b>' + best.name + '</b>: <b>' + vsDateText(o) + '</b>' + (isPast ? ' (यह दिन बीत चुका है)' : '') + '।'];
      const dp = vsDayPanchang(o);
      lines.push('मास: ' + (ev.masa || dp.masa) + ' (पूर्णिमांत) · सूर्योदय पर तिथि: ' + dp.paksha + ' ' + (TITHI_NAMES[dp.idx] || '') + '।');
      // only the time windows that belong to this festival name
      const core = vsFestTokens(vsCore(best.name));
      const wd = dt0 => { const l = vsLocalOf(dt0); return (l.y === o.y && l.m === o.m && l.d === o.d) ? '' : ' (' + l.d + ' ' + MONTH_NAMES_HI[l.m] + ')'; };
      const seen = {};
      (ev.windows || []).filter(w => w.start && w.end && core.length && core.every(t => vsFestTokens(w.name || '').indexOf(t) !== -1))
        .filter(w => { const k = w.kind + '|' + +w.start; return seen[k] ? false : (seen[k] = true); })
        .sort((x, y) => (x.kind === 'तिथि') - (y.kind === 'तिथि')).slice(0, 3)
        .forEach(w => lines.push((w.kind === 'तिथि' ? 'तिथि आरंभ – समाप्त' : (w.kind || 'समय')) + ': ' + vsT(w.start) + wd(w.start) + ' – ' + vsT(w.end) + wd(w.end) + '।'));
      const others = vsSplitNames(ev.label).filter(n => n !== best.name);
      if (others.length) lines.push('उसी दिन: ' + others.join(', ') + '।');
      return { title: best.name, lines: lines, open: { kind: 'vrat', o: o } };
    }
    function vsAnsTithi(q, dt, now, tIdx, paksha, masaI) {
      const masaName = masaI >= 0 ? MASA_NAMES[masaI] : null;
      let start = { y: now.y, m: now.m, d: now.d }, maxDays = 400;
      if (dt.y !== null && dt.m === null) { start = { y: dt.y, m: 0, d: 1 }; maxDays = 366; if (dt.y === now.y) { start = { y: now.y, m: 0, d: 1 }; } }
      else if (dt.y !== null && dt.m !== null) { start = { y: dt.y, m: dt.m, d: 1 }; maxDays = 45; }
      const r = vsScanTithi(start, maxDays, tIdx, paksha, masaName);
      const tName = tIdx === 14 ? 'पूर्णिमा' : tIdx === 15 ? 'अमावस्या' : TITHI_NAMES[tIdx];
      const what = (masaName ? masaName + ' ' : '') + (paksha && tIdx < 14 ? paksha + ' ' : '') + tName;
      if (!r) return { title: what, lines: ['यह तिथि उस अवधि में नहीं मिली।'] };
      const dp = vsDayPanchang(r.day);
      const lines = ['<b>' + what + '</b>: <b>' + vsDateText(r.day) + '</b>' + (r.kshaya ? ' (इस दिन सूर्योदय के बाद शुरू होकर अगले सूर्योदय से पहले समाप्त — क्षय तिथि)' : '') + '।'];
      if (!masaName) lines.push('मास: ' + dp.masa + ' (पूर्णिमांत), ' + dp.paksha + ' पक्ष।');
      const ev = pchVratMonthEvents(r.day.y, r.day.m).filter(e => e.dateObj.getUTCDate() === r.day.d)[0];
      if (ev) lines.push('इस दिन: ' + ev.label + '।');
      return { title: what, lines: lines, open: { kind: 'day', o: r.day } };
    }
    function vsAnsMasa(q, dt, now, masaI) {
      const masaName = MASA_NAMES[masaI];
      const start = (dt.y !== null && dt.y !== now.y) ? { y: dt.y, m: 0, d: 1 } : { y: now.y, m: now.m, d: now.d };
      const today = vsDayPanchang(start);
      const lines = [];
      if (today.masa === masaName && !(dt.y !== null && dt.y !== now.y)) {
        let s = start, k = 0; while (k++ < 40 && vsDayPanchang(vsAddDays(s, -1)).masa === masaName) s = vsAddDays(s, -1);
        let e = start; k = 0; while (k++ < 40 && vsDayPanchang(vsAddDays(e, 1)).masa === masaName) e = vsAddDays(e, 1);
        lines.push('<b>' + masaName + ' मास</b> अभी चल रहा है: ' + vsDateText(s) + ' से ' + vsDateText(e) + ' तक (पूर्णिमांत)।');
        const nx = vsScanMasa(vsAddDays(e, 1), 400, masaName);
        if (nx) lines.push('अगला ' + masaName + ' मास: ' + vsDateText(nx.start) + ' से।');
        return { title: masaName + ' मास', lines: lines, open: { kind: 'day', o: s } };
      }
      const r = vsScanMasa(start, 400, masaName);
      if (!r) return { title: masaName + ' मास', lines: ['यह मास उस अवधि में नहीं मिला।'] };
      lines.push('<b>' + masaName + ' मास</b> ' + vsDateText(r.start) + ' से शुरू होकर ' + vsDateText(r.end) + ' तक रहेगा (पूर्णिमांत — उत्तर भारत की गणना)।');
      const am = vsScanTithi(r.start, 40, 15, null, masaName);
      if (am) lines.push('अमांत गणना (गुजरात, महाराष्ट्र, दक्षिण भारत) में ' + masaName + ' मास अमावस्या के बाद, ' + vsDateText(vsAddDays(am.day, 1)) + ' से शुरू होता है।');
      return { title: masaName + ' मास', lines: lines, open: { kind: 'day', o: r.start } };
    }
    // Holidays: which categories the question asks for
    const VS_HOL_CATS = [
      ['post', ['पोस्ट', 'पोस्ट ऑफिस', 'डाक', 'डाकघर', 'post', 'डाक घर', 'पोस्टऑफिस']], ['bank', ['बैंक', 'bank', 'बैंकों']],
      ['cbse', ['cbse', 'सीबीएसई', 'सी बी एस ई']], ['edu', ['स्कूल', 'स्कूलों', 'school', 'शिक्षा', 'बोर्ड', 'rbse', 'आरबीएसई']],
      ['hc', ['हाई कोर्ट', 'हाईकोर्ट', 'उच्च न्यायालय', 'high court']], ['cc', ['जिला न्यायालय', 'जिला कोर्ट', 'कोर्ट', 'कचहरी', 'अदालत', 'न्यायालय', 'court']],
      ['central', ['केंद्र', 'केंद्रीय', 'केन्द्र', 'सेंट्रल', 'central']], ['state', ['राज्य', 'state', 'सरकारी', 'सरकार', 'गवर्नमेंट']],
      ['rh', ['प्रतिबंधित', 'ऐच्छिक', 'वैकल्पिक', 'restricted', 'optional', 'आरएच']]
    ];
    function vsHolCats(q) {
      const out = [];
      VS_HOL_CATS.forEach(c => { if (vsHasPart(q, c[1].map(vsNorm))) out.push(c[0]); });
      // "सरकारी छुट्टी" without केंद्र / राज्य = both governments
      if (out.indexOf('state') !== -1 && out.indexOf('central') === -1 && !vsHasPart(q, ['राज्य', 'state'])) out.push('central');
      if (out.indexOf('hc') !== -1) { const i = out.indexOf('cc'); if (i !== -1 && !vsHasPart(q, ['जिला', 'कचहरी'])) out.splice(i, 1); }
      if (out.indexOf('cbse') !== -1) { const i = out.indexOf('edu'); if (i !== -1 && !vsHasPart(q, ['स्कूल', 'शिक्षा', 'rbse'])) out.splice(i, 1); }
      if (out.indexOf('rh') !== -1) { out.splice(out.indexOf('rh'), 1); if (out.indexOf('central') !== -1) out.push('rhc'); if (out.indexOf('state') !== -1) out.push('rhs'); if (out.indexOf('rhc') === -1 && out.indexOf('rhs') === -1) out.push('rhc', 'rhs'); ['central', 'state'].forEach(c => { const i = out.indexOf(c); if (i !== -1) out.splice(i, 1); }); }
      return out;
    }
    function vsHolMonth(y, m) {
      const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      return pchBuildPublicHolidays(dim - 1, { y: y, m: m, d: 1 }, pchVratMonthEvents(y, m));
    }
    function vsHolidaysOn(o, cats) {
      return vsHolMonth(o.y, o.m).filter(ev => ev.dateObj.getUTCDate() === o.d).map(ev => {
        const cs = HOL_CAT_ORDER.filter(c => ev.cats.has(c) && (!cats || cats.indexOf(c) !== -1));
        return cs.length ? { name: pchHolidayTitle(ev).replace(/<[^>]+>/g, ''), cats: cs.map(c => pchHolCatLabel(c) + (ev.catEst && ev.catEst[c] ? ' – अनुमानित' : '')).join(', ') } : null;
      }).filter(Boolean);
    }
    function vsAnsHolidays(q, dt, now) {
      let cats = vsHolCats(q);
      const catText = cats.length ? cats.map(pchHolCatLabel).join(', ') : 'सभी';
      const inRange = (y, m) => Date.UTC(y, m, 1) >= pchCalMinUTC() && Date.UTC(y, m, 1) <= pchCalMaxUTC();
      if (dt.d) {
        const o = { y: dt.y, m: dt.m, d: dt.d };
        if (!inRange(o.y, o.m)) return { title: 'अवकाश', lines: ['इस तारीख की छुट्टियों का डेटा ऐप में अभी नहीं है (अवकाश सूची ' + MONTH_NAMES_HI[new Date(pchCalMinUTC()).getUTCMonth()] + ' ' + new Date(pchCalMinUTC()).getUTCFullYear() + ' से दिसंबर 2027 तक है)।'] };
        const h = vsHolidaysOn(o, cats.length ? cats : null);
        const lines = h.length ? h.map(x => '<b>' + x.name + '</b> — ' + x.cats) : [(cats.length ? catText + ' का ' : '') + 'इस दिन कोई अवकाश नहीं है' + (vsWeekday(o) === 0 ? ' (रविवार है)' : '') + '।'];
        return { title: vsDateText(o) + ' · अवकाश', lines: lines, open: { kind: 'hol', o: o } };
      }
      const y = dt.m !== null ? dt.y : now.y, m = dt.m !== null ? dt.m : now.m;
      if (!inRange(y, m)) return { title: 'अवकाश', lines: ['इस महीने की छुट्टियों का डेटा ऐप में अभी नहीं है (अवकाश सूची दिसंबर 2027 तक है)।'] };
      const rows = vsHolMonth(y, m).map(ev => {
        const cs = HOL_CAT_ORDER.filter(c => ev.cats.has(c) && (!cats.length || cats.indexOf(c) !== -1));
        if (!cs.length) return null;
        const o = { y: y, m: m, d: ev.dateObj.getUTCDate() };
        const est = cs.every(c => ev.catEst && ev.catEst[c]);
        return '• <b>' + o.d + ' ' + MONTH_NAMES_HI[m] + '</b> (' + PCH_CAL_DOW[vsWeekday(o)] + ') — ' + pchHolidayTitle(ev).replace(/<[^>]+>/g, '') + (cats.length === 1 ? '' : ' [' + cs.map(pchHolCatLabel).join(', ') + ']') + (est ? ' (अनुमानित)' : '');
      }).filter(Boolean);
      const lines = rows.length ? [MONTH_NAMES_HI[m] + ' ' + y + ' में ' + catText + ' के ' + rows.length + ' अवकाश:'].concat(rows) : [MONTH_NAMES_HI[m] + ' ' + y + ' में ' + catText + ' का कोई अवकाश नहीं है।'];
      if (!cats.length) lines.push('किसी एक विभाग की छुट्टियाँ जानने के लिए पूछें, जैसे "जनवरी में बैंक की छुट्टियाँ"।');
      return { title: MONTH_NAMES_HI[m] + ' ' + y + ' · ' + catText + ' अवकाश', lines: lines, open: { kind: 'hol', o: { y: y, m: m, d: 1 } } };
    }
    const VS_MUHURT_WORDS = [['शुभ विवाह मुहूर्त', ['विवाह', 'शादी', 'ब्याह', 'marriage', 'vivah']], ['नींव (गृहारंभ) मुहूर्त', ['नींव', 'नीव', 'गृहारंभ', 'भूमि पूजन', 'भूमिपूजन', 'मकान बनाना']],
      ['जीर्णोद्धार गृह प्रवेश मुहूर्त', ['गृह प्रवेश', 'गृहप्रवेश', 'नए घर', 'नये घर', 'जीर्णोद्धार']], ['देव प्रतिष्ठा मुहूर्त', ['प्रतिष्ठा', 'मूर्ति स्थापना']],
      ['व्यापार प्रारंभ मुहूर्त', ['व्यापार', 'व्यवसाय', 'दुकान', 'बिजनेस', 'business', 'कारोबार']]];
    function vsAnsMuhurat(q, dt, now) {
      const pick = VS_MUHURT_WORDS.filter(w => vsHasPart(q, w[1].map(vsNorm))).map(w => w[0]);
      const labels = pick.length ? pick : PCH_MUHURT_LABELS;
      const y = dt.m !== null ? dt.y : now.y, m = dt.m !== null ? dt.m : now.m;
      const list = PCH_MUHURT_DATES[y + '-' + pad2(m + 1)];
      if (!list) return { title: 'मुहूर्त', lines: ['इस महीने की मुहूर्त तिथियाँ ऐप में अभी नहीं हैं (मुहूर्त सूची दिसंबर 2027 तक है)।'] };
      const lines = [];
      labels.forEach(l => {
        const row = list.filter(r => r.label === l)[0];
        lines.push('<b>' + l + '</b>: ' + (row && row.days.length ? row.days.join(', ') + ' ' + MONTH_NAMES_HI[m] : 'इस महीने नहीं') + '।');
      });
      return { title: MONTH_NAMES_HI[m] + ' ' + y + ' · मुहूर्त', lines: lines };
    }

    /* ── the question router ── */
    async function vsAnswer(raw) {
      const q = vsNumbers(vsNorm(raw));
      const now = vsNowLocal();
      if (PCH.lat === null || PCH.lon === null) return { title: 'स्थान', lines: ['पहले पंचांग का स्थान तय होने दें, फिर पूछें।'] };
      const dt = vsParseDate(q, now);
      const tm = vsParseTime(q);
      const day = (dt.d && dt.m !== null && dt.y !== null) ? { y: dt.y, m: dt.m, d: dt.d } : { y: now.y, m: now.m, d: now.d };
      if (day.y < 1900 || day.y > 2100) return { title: 'तारीख', lines: ['1900 से 2100 के बीच की तारीख पूछें।'] };
      // 1. public holidays
      if (vsHasPart(q, ['छुट्टी', 'छुट्टियां', 'छुट्टियों', 'अवकाश', 'holiday', 'बंद रहेगा', 'बंद रहेंगे', 'बंद है', 'बंद रहेगी', 'बंद रहता'])) return vsAnsHolidays(q, dt, now);
      // 2. muhurat lists (Abhijit / Brahma muhurat are handled as time windows below)
      if (vsHasPart(q, ['मुहूर्त', 'मुहुर्त', 'महूरत', 'मुहूरत', 'muhurat']) && !vsHasPart(q, ['अभिजीत', 'अभिजित', 'ब्रह्म', 'ब्रम्ह'])
        && VS_MUHURT_WORDS.some(w => vsHasPart(q, w[1].map(vsNorm)))) return vsAnsMuhurat(q, dt, now);
      // 3. time windows of a day
      if (vsHasPart(q, ['चौघडिया', 'चोघडिया', 'चौगडिया', 'चौघडिए', 'चौघडिये', 'चौघडी', 'choghadiya', 'chaughadiya', 'चौघरिया', 'चौखडिया'])) return vsAnsChogh(q, day, tm, now, false);
      if (vsHasPart(q, ['होरा', 'hora', 'होड़ा', 'होडा'])) return vsAnsChogh(q, day, tm, now, true);
      if (vsHasPart(q, ['राहु', 'राहू', 'rahu'])) return vsAnsKaal(q, day, 'rahu');
      if (vsHasPart(q, ['यमगंड', 'यमघंट', 'यम गंड', 'यमगण्ड'])) return vsAnsKaal(q, day, 'yama');
      if (vsHasPart(q, ['गुलिक', 'गुलिका'])) return vsAnsKaal(q, day, 'gulika');
      if (vsHasPart(q, ['अभिजीत', 'अभिजित'])) return vsAnsKaal(q, day, 'abhijit');
      if (vsHasPart(q, ['ब्रह्म मुहूर्त', 'ब्रम्ह मुहूर्त', 'ब्रह्ममुहूर्त', 'ब्रह्म मुहुर्त'])) return vsAnsKaal(q, day, 'brahma');
      if (vsHasPart(q, ['भद्रा'])) return vsAnsKaal(q, day, 'bhadra');
      if (vsHasPart(q, ['सूर्योदय', 'सूर्यास्त', 'सूरज', 'sunrise', 'sunset', 'सूर्य उदय', 'सूर्य अस्त'])) return vsAnsKaal(q, day, 'sun');
      // 4. Hindu month start
      const masaI = vsParseMasa(q), tIdx = vsParseTithi(q), paksha = vsParsePaksha(q);
      const asksWhen = vsHasPart(q, ['कब', 'तारीख', 'किस दिन', 'date', 'kab', 'कौन सी तारीख', 'कौनसी तारीख']);
      if (masaI >= 0 && tIdx < 0 && vsHas(q, ['महीना', 'महीने', 'मास', 'माह', 'month'])) return vsAnsMasa(q, dt, now, masaI);
      // 5. a tithi with its month / paksha ("माघ शुक्ल सप्तमी कब है")
      if (tIdx >= 0 && (masaI >= 0 || paksha) && (asksWhen || !dt.d)) return vsAnsTithi(q, dt, now, tIdx, paksha, masaI);
      // 6. Panchang of a date / time ("26 जनवरी को कौन सी तिथि है", "अभी कौन सा नक्षत्र है")
      if (vsHasPart(q, ['तिथि', 'नक्षत्र', 'योग', 'करण', 'पक्ष', 'पंचांग', 'panchang']) && (dt.explicit || tm || !asksWhen) && !(tIdx >= 0 && asksWhen && !dt.d)) {
        // "दिवाली की तिथि क्या है" names a festival and no date: that is a festival question
        if (!(dt.explicit && dt.d) && !tm) { const f = vsAnswerFestivalSafe(q, dt, now); if (f) return f; }
        return vsAnsDayPanchang(q, day, tm, now);
      }
      if (masaI < 0 && vsHas(q, ['महीना', 'महीने', 'मास', 'माह']) && vsHasPart(q, ['हिंदू', 'हिन्दू', 'कौन सा', 'कौनसा', 'चल'])) return vsAnsDayPanchang(q + ' मास', day, tm, now);
      // 7. festivals by name (any year)
      const fest = vsAnswerFestivalSafe(q, dt, now);
      if (fest) return fest;
      // 8. a bare tithi ("अगली सप्तमी कब है")
      if (tIdx >= 0) return vsAnsTithi(q, dt, now, tIdx, paksha, masaI);
      // 9. just a date → that day's Panchang
      if (dt.explicit && (dt.d || dt.rel !== undefined || dt.weekday)) return vsAnsDayPanchang(q, day, tm, now);
      return null;
    }
    function vsAnswerFestivalSafe(q, dt, now) { try { return vsAnsFestival(q, dt, now); } catch (e) { return null; } }

    /* ── speech output ── */
    function vsSpeakText(card) {
      const tmp = document.createElement('div');
      tmp.innerHTML = [card.title].concat(card.lines).map(l => String(l).replace(/[।:\s]+$/, '')).join('। ');
      let s = tmp.textContent.replace(/•/g, '').replace(/\s*–\s*/g, ' से ').replace(/\s*—\s*/g, ', ');
      s = s.replace(/(\d{1,2}):(\d{2})\s*(AM|PM)/g, function (m, h, mi, ap) {
        h = +h; mi = +mi;
        const h24 = ap === 'PM' ? (h % 12) + 12 : h % 12;
        const part = h24 < 4 ? 'रात' : h24 < 12 ? 'सुबह' : h24 < 16 ? 'दोपहर' : h24 < 19 ? 'शाम' : 'रात';
        return part + ' ' + h + ' बजकर ' + mi + ' मिनट';
      }).replace(/बजकर 0 मिनट/g, 'बजे').replace(/ बजे पर /g, ' बजे ').replace(/\s*\(पूर्णिमांत\)/g, '').replace(/ · /g, ', ');
      return s.replace(/\s+/g, ' ').trim();
    }
    function vsSpeakOn() { try { return localStorage.getItem(VS_SPEAK_KEY) !== '0'; } catch (e) { return true; } }
    function vsSpeak(text) {
      if (!('speechSynthesis' in window) || !vsSpeakOn() || !text) return;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'hi-IN'; u.rate = 0.95;
        const v = window.speechSynthesis.getVoices().filter(x => /^hi/i.test(x.lang))[0];
        if (v) u.voice = v;
        window.speechSynthesis.speak(u);
      } catch (e) { /* no voice */ }
    }
    function vsStopSpeaking() { try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ } }

    /* ── UI ── */
    const $ = id => document.getElementById(id);
    function vsEsc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
    function vsStatus(t, cls) { const el = $('vs-status'); if (el) { el.textContent = t || ''; el.className = 'vs-status' + (cls ? ' ' + cls : ''); } }
    // The answer slides down: #vs-answer grows from 0 to its content height (CSS grid rows) while the card fades in.
    // A newer answer over an older one only re-plays the card's fade, so the sheet does not collapse and regrow.
    function vsRender(card, question) {
      const outer = $('vs-answer'), box = $('vs-ans-inner') || outer;
      if (!box) return;
      const wasShown = outer.classList.contains('is-shown');
      requestAnimationFrame(() => {
        vsShowExamples(false);            // examples shrink in the same frame the answer grows: one smooth height change
        outer.classList.add('is-shown');
        const c = box.firstElementChild;
        if (c && wasShown) { c.classList.remove('vs-card--in'); void c.offsetWidth; c.classList.add('vs-card--in'); }
        else if (c) c.classList.add('vs-card--in');
      });
      if (!card) {
        box.innerHTML = '<div class="vs-card vs-card--miss"><div class="vs-q">“' + vsEsc(question) + '”</div><div class="vs-line">माफ़ कीजिए, यह सवाल समझ नहीं आया। नीचे दिए उदाहरणों की तरह पूछें — तारीख, समय और जो जानना है (त्योहार, तिथि, चौघड़िया, होरा, राहु काल, छुट्टियाँ) साफ़ बोलें।</div></div>';
        VS.lastSpeech = 'माफ़ कीजिए, यह सवाल समझ नहीं आया।';
        return;
      }
      const btn = card.open ? '<button type="button" class="vs-open" onclick="vsOpenResult()">पंचांग में देखें ›</button>' : '';
      box.innerHTML = '<div class="vs-card"><div class="vs-q">“' + vsEsc(question) + '”</div><div class="vs-title">' + vsEsc(card.title) + '</div>'
        + card.lines.map(l => '<div class="vs-line">' + l + '</div>').join('') + btn + '</div>';
      VS.lastCard = card;
      VS.lastSpeech = vsSpeakText(card);
    }
    // Examples (title + chips) are for a first try: hidden as soon as the user searches by text, voice or a chip,
    // and kept hidden while an answer is on the sheet.
    function vsShowExamples(on) {   // collapses / expands smoothly (CSS), and is skipped by keyboard + screen readers while closed
      const el = $('vs-examples-block'); if (!el) return;
      el.classList.toggle('is-collapsed', !on);
      if (on) el.removeAttribute('inert'); else el.setAttribute('inert', '');
    }
    async function vsAsk(text) {
      text = String(text || '').trim();
      if (!text) return;
      const inp = $('vs-input'); if (inp) inp.value = text;
      const gen = ++VS.gen;
      vsStatus('जवाब निकाला जा रहा है…', 'is-busy');
      await new Promise(r => setTimeout(r, 30));   // let the status paint before the (synchronous) calculation
      let card = null;
      try { card = await vsAnswer(text); } catch (e) { card = null; }
      if (gen !== VS.gen) return;
      vsStatus('');
      vsRender(card, text);
      vsSpeak(VS.lastSpeech);
    }
    window.vsOpenResult = function () {
      const c = VS.lastCard; if (!c || !c.open) return;
      const o = c.open.o, inRange = Date.UTC(o.y, o.m, o.d) >= pchCalMinUTC() && Date.UTC(o.y, o.m, o.d) <= pchCalMaxUTC();
      window.vsClose();
      if (c.open.kind === 'hol' && inRange) {
        window.showHolidaysFull(); pchHolMon.y = o.y; pchHolMon.m = o.m; pchRenderHolidaysFull(); return;
      }
      if (c.open.kind === 'vrat' && inRange) {
        window.showVratTyoharFull(); pchVratMon.y = o.y; pchVratMon.m = o.m; pchRenderVratTyoharFull(); return;
      }
      if (!inRange) { pchToastPlain('यह तारीख पंचांग कैलेंडर की सीमा से बाहर है।'); return; }
      const tm = c.open.tm;
      lmApplyDateTime({ date: vsYmd(o), mode: tm ? 'custom' : 'sunrise', time: tm ? pad2(tm.h) + ':' + pad2(tm.mi) : '' });
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
    };
    function pchToastPlain(msg) { vsStatus(msg, 'is-err'); }

    function vsRecognitionCtor() { return window.SpeechRecognition || window.webkitSpeechRecognition || null; }
    const VS_NO_REC_MSG = 'इस ब्राउज़र में आवाज़ पहचानने (Speech Recognition) की सुविधा नहीं है, इसलिए यहाँ बोलकर नहीं पूछा जा सकता। Chrome या Safari में ऐप खोलें, या अपना सवाल नीचे टाइप करें।';

    /* ── Mic consent ──
       Asked only when the person taps the sheet's mic (never when the sheet opens). Saved on this device; the same flag
       drives the Account Settings → Data & Privacy card. Withdrawing stops the app from using the mic and asks again next
       time; a permission already given to the browser itself can only be removed in the browser's site settings. */
    const VS_MIC_KEY = 'pch_voice_mic_consent_v1';
    function vsMicConsentOn() {
      if (VS.micConsentMem) return true;
      try { return localStorage.getItem(VS_MIC_KEY) === '1'; } catch (e) { return false; }
    }
    function vsMicConsentSet(on) {
      VS.micConsentMem = !!on;                                  // works for this session even if storage is blocked
      try { if (on) localStorage.setItem(VS_MIC_KEY, '1'); else localStorage.removeItem(VS_MIC_KEY); } catch (e) { /* ignore */ }
    }
    function vsConsentShow(on) {
      VS.consentOpen = !!on;
      const cs = $('vs-consent'), ck = $('vs-consent-check');
      if (ck && on) ck.checked = false;                          // always starts unticked
      if (on) { const g = $('vs-consent-grant'), ok = $('vs-consent-ok'); if (g) g.hidden = false; if (ok) ok.hidden = true; }
      if (cs) {
        cs.classList.toggle('is-open', !!on);
        cs.setAttribute('aria-hidden', on ? 'false' : 'true');
        if (on) cs.removeAttribute('inert'); else cs.setAttribute('inert', '');
      }
      const l = $('vs-mic-label'); if (l && !VS.listening) l.textContent = on ? 'अनुमति देकर फिर से दबाएँ' : 'बोलने के लिए दबाएँ';
    }
    function vsReplay(el, cls) {
      if (!el) return;
      el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
      setTimeout(function () { el.classList.remove(cls); }, 900);
    }
    window.pchMicConsentOn = vsMicConsentOn;
    document.addEventListener('change', function (e) {
      if (!e.target || e.target.id !== 'vs-consent-check' || !e.target.checked) return;
      vsMicConsentSet(true);
      const g = $('vs-consent-grant'), ok = $('vs-consent-ok'); if (g) g.hidden = true; if (ok) ok.hidden = false;
      const l = $('vs-mic-label'); if (l && !VS.listening) l.textContent = 'बोलने के लिए दबाएँ';
    });
    // Account Settings toggle turned on with the box ticked: ask the browser for the mic now (its dialog may appear).
    // Resolves { ok: true } or { ok: false, msg }. Consent is saved only when the browser allows the mic.
    window.pchMicConsentGrant = async function () {
      if (!vsRecognitionCtor()) return { ok: false, msg: VS_NO_REC_MSG };
      const md = navigator.mediaDevices;
      if (md && md.getUserMedia) {
        try {
          const st = await md.getUserMedia({ audio: true });
          st.getTracks().forEach(function (t) { t.stop(); });    // only the permission was needed; release the mic at once
        } catch (e) {
          const n = e && e.name;
          return { ok: false, msg: (n === 'NotAllowedError' || n === 'SecurityError')
            ? 'माइक की अनुमति नहीं मिली। ब्राउज़र की सेटिंग में इस साइट के लिए माइक चालू करें, फिर दोबारा कोशिश करें।'
            : n === 'NotFoundError' ? 'इस डिवाइस में माइक नहीं मिला।' : 'माइक की अनुमति नहीं ली जा सकी। दोबारा कोशिश करें।' };
        }
      }
      vsMicConsentSet(true);
      vsConsentShow(false);
      return { ok: true };
    };
    window.pchMicConsentWithdraw = function () {
      if (VS.sess) vsFinish(VS.sess, false);
      vsSetMic(false);
      vsMicConsentSet(false);
    };
    function vsSetMic(on) {
      VS.listening = on;
      const b = $('vs-mic'); if (b) { b.classList.toggle('is-listening', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
      const l = $('vs-mic-label'); if (l) l.textContent = on ? 'सुन रहा हूँ… बोलिए' : (VS.consentOpen && !vsMicConsentOn() ? 'अनुमति देकर फिर से दबाएँ' : 'बोलने के लिए दबाएँ');
    }
    /* ── Listening session ──
       Android Chrome ends a one-shot recognition by itself and marks the text final. iPhone Safari often never marks it
       final, does not stop on silence, and may not fire onend after stop(). So the app decides the end itself:
         • the transcript is rebuilt from ALL results on every event (iPhone repeats / re-sends earlier text)
         • a silence timer stops listening ~1.6 s after the last word (0.7 s once everything is final)
         • a no-speech timer (8 s) and a hard cap (15 s) end a session that hears nothing / never ends
         • stop() is followed by a fallback: if onend has not come within 1.2 s the session is finished anyway
       Each session is finished exactly once (vsFinish), which always resets the mic, so the next tap always works. */
    const VS_SILENCE_MS = 1600, VS_FINAL_MS = 700, VS_NOSPEECH_MS = 8000, VS_MAX_MS = 15000, VS_FORCE_MS = 1200;
    function vsArm(sess, key, ms, fn) { clearTimeout(sess[key]); sess[key] = setTimeout(fn, ms); }
    function vsStopListening(sess) {
      sess = sess || VS.sess;
      if (!sess || sess.done || sess.stopping) return;
      sess.stopping = true;
      try { sess.rec.stop(); } catch (e) { /* ignore */ }
      vsArm(sess, 'forceT', VS_FORCE_MS, function () { vsFinish(sess, true); });   // iPhone: onend may never come
    }
    function vsFinish(sess, ask) {
      if (!sess || sess.done) return;
      sess.done = true;
      ['silT', 'noT', 'maxT', 'forceT'].forEach(function (k) { clearTimeout(sess[k]); });
      const rec = sess.rec;
      rec.onresult = rec.onerror = rec.onend = rec.onspeechend = null;
      try { rec.abort(); } catch (e) { /* already ended */ }
      if (VS.sess === sess) { VS.sess = null; VS.rec = null; vsSetMic(false); }
      if (!ask || sess.errored) return;
      const t = sess.text.trim();
      if (t) vsAsk(t);
      else vsStatus('कोई आवाज़ सुनाई नहीं दी। माइक दबाकर दोबारा बोलें।', 'is-err');
    }
    window.vsMicToggle = function () {
      const C = vsRecognitionCtor();
      if (!C) { vsStatus(VS_NO_REC_MSG, 'is-err'); return; }
      if (VS.sess && !VS.sess.done) {                            // tap while listening = "done speaking"
        if (VS.sess.stopping) vsFinish(VS.sess, true); else vsStopListening(VS.sess);
        return;
      }
      if (!vsMicConsentOn()) {                                   // consent first: open the box; ticking it saves consent, then the mic is tapped again
        if (!VS.consentOpen) { vsConsentShow(true); vsStatus(''); return; }
        vsReplay(document.querySelector('#vs-consent .lm-consent-tick'), 'is-pulse');   // not ticked yet (ticking saves consent at once)
        return;
      }
      if (document.body.classList.contains('pch-offline') || navigator.onLine === false) { vsStatus('आवाज़ पहचानने के लिए इंटरनेट चाहिए। आप सवाल टाइप भी कर सकते हैं।', 'is-err'); return; }
      vsStopSpeaking();
      VS.gen++;                                                  // a pending answer from an earlier question is dropped
      const rec = new C();
      rec.lang = 'hi-IN'; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
      const sess = { rec: rec, text: '', done: false, stopping: false, errored: false };
      rec.onresult = function (e) {
        if (sess.done) return;
        let fin = '', interim = '';
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i]; if (!r || !r[0]) continue;
          if (r.isFinal) fin += r[0].transcript; else interim += r[0].transcript;
        }
        const t = (fin + interim).replace(/\s+/g, ' ').trim();
        if (!t) return;
        sess.text = t;
        const inp = $('vs-input'); if (inp) inp.value = t;
        clearTimeout(sess.noT);
        vsArm(sess, 'silT', interim.trim() ? VS_SILENCE_MS : VS_FINAL_MS, function () { vsStopListening(sess); });
      };
      rec.onspeechend = function () { if (!sess.done) vsArm(sess, 'silT', 400, function () { vsStopListening(sess); }); };
      rec.onerror = function (e) {
        if (sess.done) return;
        const err = e && e.error;
        if (err === 'aborted') return;                           // our own abort / stop
        if (err === 'no-speech' && sess.text) return;            // something was heard: onend / timers finish it
        const m = { 'not-allowed': 'माइक की अनुमति नहीं मिली। फ़ोन/ब्राउज़र की सेटिंग में इस साइट के लिए माइक चालू करें।', 'service-not-allowed': 'आवाज़ पहचानने की अनुमति नहीं मिली। iPhone पर Settings › Screen Time / Siri & Dictation में डिक्टेशन चालू होना चाहिए।',
          'no-speech': 'कोई आवाज़ सुनाई नहीं दी। माइक दबाकर दोबारा बोलें।', 'network': 'आवाज़ पहचानने के लिए इंटरनेट चाहिए।', 'audio-capture': 'माइक नहीं मिला या कोई दूसरा ऐप उसे इस्तेमाल कर रहा है।', 'language-not-supported': 'इस फ़ोन पर हिंदी आवाज़ पहचानने की सुविधा उपलब्ध नहीं है।' };
        sess.errored = true;
        vsStatus(m[err] || 'आवाज़ पहचानने में दिक्कत हुई। दोबारा कोशिश करें या टाइप करें।', 'is-err');
        vsFinish(sess, false);
      };
      rec.onend = function () { vsFinish(sess, true); };
      try {
        rec.start();
        VS.sess = sess; VS.rec = rec; vsSetMic(true); vsStatus('');
        vsArm(sess, 'noT', VS_NOSPEECH_MS, function () { vsStopListening(sess); });
        vsArm(sess, 'maxT', VS_MAX_MS, function () { vsStopListening(sess); });
      } catch (e) {
        sess.done = true; VS.sess = null; VS.rec = null; vsSetMic(false);
        vsStatus('माइक शुरू नहीं हो सका। दोबारा कोशिश करें।', 'is-err');
      }
    };
    window.vsSubmit = function (e) { if (e) e.preventDefault(); const inp = $('vs-input'); if (inp) { inp.blur(); vsAsk(inp.value); } return false; };
    window.vsExample = function (btn) { vsAsk(btn.textContent); };
    window.vsToggleSpeak = function (cb) {
      try { localStorage.setItem(VS_SPEAK_KEY, cb.checked ? '1' : '0'); } catch (e) { /* ignore */ }
      if (!cb.checked) vsStopSpeaking(); else if (VS.lastSpeech) vsSpeak(VS.lastSpeech);
    };
    // Keep the sheet inside what is really visible: with the on-screen keyboard open (or the browser bars shown) the
    // visual viewport is smaller than the layout one, so the bottom-anchored sheet slid under the keyboard / off the top.
    // While the sheet is open, its overlay is sized and placed to the visual viewport.
    function vsFitViewport() {
      const sh = $('vs-sheet'), vv = window.visualViewport;
      if (!sh) return;
      if (!vv || !VS.open) { sh.style.top = ''; sh.style.height = ''; sh.style.bottom = ''; return; }
      sh.style.top = Math.round(vv.offsetTop) + 'px';
      sh.style.height = Math.round(vv.height) + 'px';
      sh.style.bottom = 'auto';
    }
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', vsFitViewport);
      window.visualViewport.addEventListener('scroll', vsFitViewport);
    }
    // Every opening starts fresh: the last answer, the typed question and the status line are cleared when the sheet
    // closes, and the examples come back. (VS.gen++ in vsClose already drops any answer still being worked out.)
    function vsReset() {
      const ans = $('vs-answer'), inner = $('vs-ans-inner'), inp = $('vs-input');
      if (inner) inner.innerHTML = '';
      if (ans) ans.classList.remove('is-shown');
      if (inp) inp.value = '';
      vsStatus('');
      vsShowExamples(true);
    }
    window.vsOpen = function () {
      const sh = $('vs-sheet'); if (!sh || VS.open) return;
      if (document.body.classList.contains('pch-offline')) return;
      VS.open = true; sh.hidden = false;
      vsFitViewport();
      document.body.classList.add('vs-lock');
      const cb = $('vs-speak'); if (cb) cb.checked = vsSpeakOn();
      const mic = $('vs-mic-wrap'); if (mic) mic.hidden = false;   // always shown; an unsupported browser explains why on tap
      vsStatus(''); vsConsentShow(false);
      vsReset();   // fresh sheet (also covers a page that never closed it cleanly)
      spModalOpened('vs-sheet', function () { window.vsClose(true); });   // Android Back closes it
      requestAnimationFrame(() => sh.classList.add('is-in'));
    };
    window.vsClose = function (fromBack) {
      const sh = $('vs-sheet'); if (!sh || !VS.open) return;
      VS.open = false; VS.gen++;
      if (VS.sess) vsFinish(VS.sess, false);
      vsSetMic(false); vsStopSpeaking(); vsConsentShow(false);
      sh.classList.remove('is-in'); sh.hidden = true;
      spAnimOut(sh, 'sp-out', function () { if (!VS.open) vsReset(); });   // the next opening must not show this search's answer (vsOpen resets too)
      vsFitViewport();   // VS.open is false here: clears the inline size
      document.body.classList.remove('vs-lock');
      spModalClosed('vs-sheet');   // no-op when Back already removed its entry
    };
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && VS.open) window.vsClose(); });
    if ('speechSynthesis' in window) { try { window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged = function () { window.speechSynthesis.getVoices(); }; } catch (e) { /* ignore */ } }
    window.__vsAnswer = vsAnswer;   // used by the automated tests
  })();

  /* ══════════════════════════════════════════════════════════════════
     OFFLINE SCREEN · CONNECTIVITY GATE  (only for the FIRST Panchang of a launch)
     On opening, before the Panchang is built, the app checks
       1. real internet   – one of the app's own services answers (not just "Wi-Fi is on")
       2. backend health  – the Open-Meteo sun-times API (the same one pchFetchSunTimes uses) returns valid data
     If either fails, #pch-offline is shown in place of the Panchang (body.pch-offline hides #pch-content
     and the busy overlay, and disables Settings / Profile). Recovery then runs on the retry button, when
     the device comes back online, when the app returns to the foreground, and on a back-off timer:
       internet → backend → sync (the normal pchBootLocation / pchRunCalculation) → validate → Home page.
     Only one check runs at a time (NET.running). Once the Panchang has loaded (NET.ready), nothing here
     runs again, so every existing workflow behaves exactly as before.
     ══════════════════════════════════════════════════════════════════ */
  const NET = { started: false, bound: false, ready: false, offline: false, running: null, timer: null, tries: 0, bootP: null, onlineT: null, lastAt: 0 };
  const NET_RETRY_MS = [5000, 10000, 20000, 30000, 60000];   // automatic retries: growing gaps, then once a minute
  const NET_REQ_MS = 8000;                                   // timeout of one check request
  const NET_SYNC_MS = 45000;                                 // the start-up may wait up to 16 s for a GPS fix plus the place lookup
  const NET_TIMEOUT = { timeout: true };
  const NET_MSG = {
    checking: 'कनेक्शन चेक किया जा रहा है...',
    server:   'पंचांग सर्वर से संपर्क किया जा रहा है...',
    sync:     'पंचांग डेटा सिंक किया जा रहा है...',
    verify:   'डेटा की पुष्टि की जा रही है...',
    back:     'इंटरनेट वापस मिल गया है, पंचांग लोड किया जा रहा है...',
    offline:  'आपका डिवाइस अभी ऑफ़लाइन है। कृपया Mobile Data या Wi-Fi चालू करें।',
    internet: 'Mobile Data / Wi-Fi चालू होने के बावजूद इंटरनेट नहीं चल रहा। कृपया नेटवर्क जाँचकर दोबारा प्रयास करें।',
    backend:  'इंटरनेट चालू है, पर पंचांग सर्वर से अभी संपर्क नहीं हो पा रहा। कृपया थोड़ी देर बाद दोबारा प्रयास करें।',
    sync_err: 'पंचांग डेटा सिंक नहीं हो सका। कृपया दोबारा प्रयास करें।',
    timeout:  'सर्वर से जवाब आने में बहुत समय लग रहा है। कृपया दोबारा प्रयास करें।'
  };

  /* ── checks ── */
  function netHealthUrl() {
    const lat = (PCH.lat !== null ? PCH.lat : PCH_DEFAULT_LOC.lat).toFixed(2), lon = (PCH.lon !== null ? PCH.lon : PCH_DEFAULT_LOC.lon).toFixed(2);
    return 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&daily=sunrise,sunset&timezone=auto&forecast_days=1';
  }
  // Backend health: the sun-times API answers with usable sunrise / sunset data.
  async function netBackendOk() {
    try {
      const d = await pchFetchJson(netHealthUrl(), NET_REQ_MS);
      return !!(d && d.daily && Array.isArray(d.daily.sunrise) && d.daily.sunrise[0] && Array.isArray(d.daily.sunset) && d.daily.sunset[0]);
    } catch (e) { return false; }
  }
  // Real internet: any one of the app's other services answers (only asked when the backend did not).
  function netInternetOk() {
    const probes = [
      'https://geocoding-api.open-meteo.com/v1/search?name=Beawar&count=1&language=en&format=json',
      'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=26.10&longitude=74.32&localityLanguage=en'
    ];
    return new Promise(function (resolve) {
      let left = probes.length;
      probes.forEach(function (u) {
        pchFetchJson(u, NET_REQ_MS).then(function () { resolve(true); }, function () { if (--left === 0) resolve(false); });
      });
    });
  }
  // 'ok' | 'offline' (device says so: no request is made) | 'internet' | 'backend'
  async function netCheck() {
    if (navigator.onLine === false) return 'offline';
    if (await netBackendOk()) return 'ok';                  // the backend answering proves the internet too
    return (await netInternetOk()) ? 'backend' : 'internet';
  }
  function netWithin(p, ms) {
    let t = null;
    return Promise.race([p, new Promise(function (_, rej) { t = setTimeout(function () { rej(NET_TIMEOUT); }, ms); })])
      .then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; });
  }
  function netPace(t0, ms) { return new Promise(function (r) { setTimeout(r, Math.max(0, ms - (Date.now() - t0))); }); }

  // Step 3: the normal start-up the first time (it can run only once), a plain recalculation after that.
  async function netSync() {
    if (!NET.bootP) {
      NET.bootP = Promise.resolve().then(pchBootLocation).then(function (r) { return r === true; }, function () { return false; });
      return await NET.bootP;
    }
    await NET.bootP;                                          // a start-up still running from an earlier try is awaited, never started twice
    if (PCH.lat === null) return false;
    return (await pchRunCalculation()) === true;
  }
  // Step 4: the core values really came out (never show an empty / failed Panchang as synced).
  function netValidate() {
    const txt = function (id) { const el = document.getElementById(id); return el ? el.textContent.trim() : ''; };
    const sr = txt('pch-sunrise-summary'), ss = txt('pch-sunset-summary');
    return PCH.lat !== null && !!txt('pch-tithi') && !!txt('pch-nakshatra') && !!sr && sr !== '—' && !!ss && ss !== '—';
  }

  /* ── screen ── */
  const netEl = function (id) { return document.getElementById(id); };
  function netStatus(text, isError) {
    const el = netEl('pch-off-status');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-error', !!isError);
  }
  function netBusy(on) {
    const card = netEl('pch-off-card'), btn = netEl('pch-off-btn');
    if (card) card.classList.toggle('is-busy', !!on);
    if (btn) { btn.disabled = !!on; btn.setAttribute('aria-busy', on ? 'true' : 'false'); }
  }
  function netSteps(show) {
    const ol = netEl('pch-off-steps');
    if (!ol) return;
    ol.hidden = !show;
    ol.querySelectorAll('li').forEach(function (li) { li.className = ''; });
  }
  function netStep(name, state) {
    const li = document.querySelector('#pch-off-steps li[data-step="' + name + '"]');
    if (li) li.className = 'is-' + state;
  }
  // Settings and Profile need the app to be running: disabled while the offline screen is up.
  function netNav(on) {
    // Profile now lives inside the kebab menu, so disabling the menu button covers it too.
    const s = document.querySelector('.header-settings-btn');
    if (s) { s.disabled = !on; if (on) s.removeAttribute('aria-disabled'); else s.setAttribute('aria-disabled', 'true'); }
    const v = netEl('header-voice-btn');
    if (v) { v.disabled = !on; if (on) v.removeAttribute('aria-disabled'); else v.setAttribute('aria-disabled', 'true'); }
    if (!on && typeof window.vsClose === 'function') window.vsClose();
    if (!on && typeof closeSettings === 'function') closeSettings();
  }
  function netEnterOffline(reason) {
    if (NET.ready) return;
    NET.offline = true;
    try { pchBusy.hide(true); } catch (e) { /* ignore */ }
    document.body.classList.add('pch-offline');
    const sec = netEl('pch-offline');
    if (sec) sec.hidden = false;
    netNav(false);
    netBusy(false);
    netSteps(false);
    netStatus(NET_MSG[reason] || '', !!NET_MSG[reason]);
    netSchedule();
  }
  function netReveal() {
    NET.ready = true; NET.offline = false;
    clearTimeout(NET.timer); NET.timer = null; clearTimeout(NET.onlineT); NET.onlineT = null;
    try { pchBusy.hide(true); } catch (e) { /* ignore */ }
    netBusy(false);
    const sec = netEl('pch-offline');
    if (sec) sec.hidden = true;
    document.body.classList.remove('pch-offline');
    netNav(true);
    const content = netEl('pch-content');
    if (content) { content.style.display = 'block'; spAnimIn(content, 'sp-soft-in'); }
    // laid out while hidden: fit the calendar's paksha text and the place name now that they have a width
    try { pchCalFitPaksha(); pchGtFitLoc(); } catch (e) { /* ignore */ }
  }

  /* ── recovery ── */
  async function netRun(manual, contextMsg) {
    if (!manual && navigator.onLine === false) { netStatus(NET_MSG.offline, true); return false; }   // auto: nothing can work, send nothing
    NET.lastAt = Date.now();
    netBusy(true);
    netSteps(true);
    netStatus(contextMsg || NET_MSG.checking);
    // 1 · internet  ·  2 · backend
    netStep('net', 'active');
    let t0 = Date.now();
    const res = await netCheck();
    await netPace(t0, 700);                                   // long enough to read, short enough not to annoy
    if (res === 'offline' || res === 'internet') {
      netStep('net', 'fail'); netBusy(false); netStatus(NET_MSG[res], true); return false;
    }
    netStep('net', 'done');
    netStep('server', 'active'); netStatus(NET_MSG.server);
    await netPace(Date.now(), 450);
    if (res === 'backend') { netStep('server', 'fail'); netBusy(false); netStatus(NET_MSG.backend, true); return false; }
    netStep('server', 'done');
    // 3 · sync (the Panchang is built behind the screen; body.pch-offline keeps it hidden)
    netStep('sync', 'active'); netStatus(NET_MSG.sync);
    t0 = Date.now();
    let ok = false, timedOut = false;
    try { ok = await netWithin(netSync(), NET_SYNC_MS); } catch (e) { ok = false; timedOut = e === NET_TIMEOUT; }
    await netPace(t0, 600);
    if (!ok) { netStep('sync', 'fail'); netBusy(false); netStatus(timedOut ? NET_MSG.timeout : NET_MSG.sync_err, true); return false; }
    netStep('sync', 'done');
    // 4 · validate  ·  5 · Home page
    netStep('verify', 'active'); netStatus(NET_MSG.verify);
    await netPace(Date.now(), 400);
    if (!netValidate()) { netStep('verify', 'fail'); netBusy(false); netStatus(NET_MSG.sync_err, true); return false; }
    netStep('verify', 'done');
    netReveal();
    return true;
  }
  // The single entry point for every retry: a check already running is joined, never duplicated.
  function netAttempt(manual, contextMsg) {
    if (NET.ready) return Promise.resolve(true);
    if (NET.running) return NET.running;
    clearTimeout(NET.timer); NET.timer = null;
    if (manual) NET.tries = 0;                                // a tap restarts the automatic back-off
    NET.running = netRun(manual, contextMsg).catch(function (e) {
      console.error('Offline recovery failed:', e);
      netBusy(false); netStatus(NET_MSG.sync_err, true);
      return false;
    }).then(function (ok) {
      NET.running = null;
      if (!ok) netSchedule();
      return ok;
    });
    return NET.running;
  }
  function netSchedule() {
    clearTimeout(NET.timer); NET.timer = null;
    if (NET.ready || !NET.offline || NET.running) return;
    if (navigator.onLine === false) return;                   // reliably offline: wait for the 'online' event instead of polling
    const ms = NET_RETRY_MS[Math.min(NET.tries, NET_RETRY_MS.length - 1)];
    NET.tries++;
    NET.timer = setTimeout(function () {
      NET.timer = null;
      if (!document.hidden) netAttempt(false);               // hidden: the visibilitychange listener picks it up
    }, ms);
  }
  function netBind() {
    if (NET.bound) return;
    NET.bound = true;
    window.addEventListener('online', function () {
      if (NET.ready || !NET.offline) return;
      clearTimeout(NET.onlineT);
      NET.onlineT = setTimeout(function () {                  // the link needs a moment before requests get through
        NET.onlineT = null; NET.tries = 0;
        netAttempt(false, NET_MSG.back);
      }, 1200);
    });
    window.addEventListener('offline', function () {
      if (NET.ready || !NET.offline || NET.running) return;
      clearTimeout(NET.timer); NET.timer = null;
      netSteps(false);
      netStatus(NET_MSG.offline, true);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden || NET.ready || !NET.offline || NET.running) return;
      if (Date.now() - NET.lastAt < 5000) { netSchedule(); return; }
      netAttempt(false);
    });
  }
  window.pchNetRetry = function () { return netAttempt(true); };

  // Called once from showPanchang() in place of pchBootLocation().
  function pchNetStart() {
    if (NET.started) return;
    NET.started = true;
    netBind();
    if (navigator.onLine === false) { netEnterOffline('offline'); return; }
    // The device says it is online: one quick look at the backend, then the normal start-up, unchanged.
    pchBusy.show('sun');
    netBackendOk().then(async function (ok) {
      if (!ok) { const internet = await netInternetOk(); netEnterOffline(internet ? 'backend' : 'internet'); return; }
      NET.bootP = Promise.resolve().then(pchBootLocation).then(function (r) { return r === true; }, function () { return false; });
      const booted = await NET.bootP;
      if (booted && netValidate()) { NET.ready = true; return; }
      netEnterOffline(navigator.onLine === false ? 'offline' : 'sync_err');
    });
  }

})();

/* ── Page navigation, popups and Back ──
   Every page other than the main Panchang page, and every open popup, owns one history entry:
     { spPage, spDepth, spUnder, spUnderDepth, spModal? }
     spPage = the page on screen · spDepth = how many of our entries sit above the main page's entry ·
     spUnder / spUnderDepth = the page an in-app Back returns to, and its depth · spModal = the popup of this entry.
   Pages: first-level pages (संपूर्ण पंचांग / चौघड़िया / होरा / व्रत-त्योहार / अवकाश, Account Settings, App Settings,
   Contact Us, About Us) sit directly above the main page; opening one from another such page swaps the entry instead of
   stacking. The element timeline adds a second level above its own page.
   Popups (settings menu, profile, photo crop, Change Location & Time, the GPS reminder): one entry each, on top of the
   page they cover. Android / browser Back closes the top popup exactly like its own Cancel / × / Ok.
   Back always switches the screen AT ONCE. An in-app Back (or a popup's own close button) then removes its entries with
   history.go(-n); the popstate that follows is recognised as ours (spPopping) and changes nothing. History writes asked
   for while that step is on its way wait in spQueue, so a popup closing and a page opening in the same tap never clash.
   Back never leaves the app while one of its pages or popups is open. */
var spMainY = 0;            // main page's scroll position, restored when coming back to it
var spPendingPage = null;   // page being opened (spDetailOpening → spDetailOpened)
var spPopping = false, spPopTimer = null;   // our own history.go(-n) is on its way
var spQueue = [];           // history writes waiting for it to land
var spModals = [];          // open popups, bottom → top: { id, close, pushed }
var spRestore = null;       // { y, until, cancelled, stop } while a restore is being enforced
function spMainVisible() {
  var m = document.getElementById('page-panchang');
  return !!m && m.style.display !== 'none';
}
function spPageVisible(id) {
  var el = document.getElementById(id);
  return !!el && el.style.display !== 'none';
}
function spCopyState(extra) {
  var st = history.state || {}, o = {}, k;
  for (k in st) o[k] = st[k];
  for (k in (extra || {})) o[k] = extra[k];
  return o;
}
function spHistoryOp(fn) { if (spPopping) spQueue.push(fn); else fn(); }
function spRunQueue() {
  var q = spQueue; spQueue = [];
  q.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } });
}
// Our own step back by n entries (queued behind one already on its way).
function spHistoryBack(n) {
  n = n || 1;
  if (spPopping) { spQueue.push(function () { spHistoryBack(n); }); return; }
  spPopping = true;
  clearTimeout(spPopTimer);
  spPopTimer = setTimeout(function () { spPopping = false; spRunQueue(); }, 1500);   // safety net if popstate never comes
  try { history.go(-n); } catch (e) { clearTimeout(spPopTimer); spPopping = false; spRunQueue(); }
}
// Removes every entry above the page an in-app Back returns to (popups on top included).
function spBackToUnder() {
  spModals.forEach(function (m) { m.pushed = false; });        // their entries go too
  spHistoryOp(function () {
    var st = history.state || {}, k = (st.spDepth || 0) - (st.spUnderDepth || 0);
    if (k > 0) spHistoryBack(k);
  });
}
// Called just before a first-level page is shown (showSecondaryPage scrolls to the top).
function spDetailOpening(pageId) {
  if (spMainVisible()) spMainY = window.pageYOffset || document.documentElement.scrollTop || 0;
  spPendingPage = pageId;
}
// Called once it is shown: one entry for it, directly above the main page (or above its page, over the timeline).
function spDetailOpened() {
  var page = spPendingPage;
  spPendingPage = null;
  if (!page) return;
  spHistoryOp(function () {
    var st = history.state || {};
    try {
      if (st.spDepth >= 1) history.replaceState({ spPage: page, spDepth: st.spDepth, spUnder: st.spDepth >= 2 ? st.spUnder : 'page-panchang', spUnderDepth: st.spDepth >= 2 ? st.spUnderDepth : 0 }, '');   // swap, never stack
      else history.pushState({ spPage: page, spDepth: 1, spUnder: 'page-panchang', spUnderDepth: 0 }, '');
    } catch (e) { /* history unavailable: the in-app arrow still works */ }
  });
}
// A second-level page (the element timeline) on top of the page it was opened from.
function spHistoryPushOver(pageId, underId, extra) {
  spHistoryOp(function () {
    var st = history.state || {}, d = st.spDepth || 0;
    var o = { spPage: pageId, spDepth: d + 1, spUnder: underId, spUnderDepth: d };
    for (var k in (extra || {})) o[k] = extra[k];
    try { history.pushState(o, ''); } catch (e) { /* ignore */ }
  });
}
// Header logo / anything that jumps straight home: drop every entry of ours (the page is already switched).
function spDropHistory() {
  spModals.forEach(function (m) { m.pushed = false; });
  spHistoryOp(function () {
    var st = history.state;
    if (st && st.spDepth > 0) spHistoryBack(st.spDepth);
  });
}
// ── popups ──
// A popup was opened: give it an entry so that Back closes it (closeFn = what its own Cancel / × does).
function spModalOpened(id, closeFn) {
  for (var i = 0; i < spModals.length; i++) if (spModals[i].id === id) return;   // already open
  var item = { id: id, close: closeFn, pushed: false };
  spModals.push(item);
  spHistoryOp(function () {
    if (spModals.indexOf(item) === -1) return;               // closed again before its entry was written
    var st = history.state || {};
    try { history.pushState(spCopyState({ spModal: id, spDepth: (st.spDepth || 0) + 1 }), ''); item.pushed = true; } catch (e) { /* ignore */ }
  });
}
// A popup closed by its own button / outside tap / Esc / its flow ending: remove its entry.
function spModalClosed(id) {
  var i = -1;
  for (var j = 0; j < spModals.length; j++) if (spModals[j].id === id) i = j;
  if (i === -1) return;                                      // not tracked (or Back is closing it right now)
  var item = spModals.splice(i, 1)[0];
  if (item.pushed && i === spModals.length) spHistoryBack(1);   // it was on top: drop its entry
  // (a popup under another one keeps a stale entry, which the next Back skips — see popstate below)
}
function spReturnToMain() {
  showSecondaryPage('page-panchang');
  spRestoreScroll(spMainY);
}
function spShowPage(id) {
  if (id === 'page-panchang') spReturnToMain(); else showSecondaryPage(id);
}
// In-app Back arrow of every first-level page.
window.spCloseDetail = function () {
  var st = history.state || {};
  if (st.spDepth && st.spPage && !spPageVisible(st.spPage)) return;   // this Back already ran (repeat tap)
  spShowPage(st.spDepth ? (st.spUnder || 'page-panchang') : 'page-panchang');   // switch at once
  if (st.spDepth) spBackToUnder();                                               // then drop the entries above it
};
// Android / browser Back.  (The element timeline's own listener, registered earlier, runs first.)
window.addEventListener('popstate', function () {
  if (spPopping) {                                    // the tail of our own in-app step: the screen is already right
    spPopping = false; clearTimeout(spPopTimer); spRunQueue();
    return;
  }
  var st = history.state || {};
  // 1 · a popup is open: Back closes the top one, exactly like its own Cancel / × / Ok
  if (spModals.length && st.spModal !== spModals[spModals.length - 1].id) {
    var top = spModals.pop();
    try { top.close(); } catch (e) { /* ignore */ }
    return;
  }
  // 2 · landed on the entry of a popup that has already closed: skip it
  if (st.spModal && !spModals.some(function (m) { return m.id === st.spModal; })) { spHistoryBack(1); return; }
  // 3 · pages
  if (st.pchEld) return;                              // a timeline entry is reached only going Forward: leave it be
  var target = st.spPage || 'page-panchang';
  if (spPageVisible(target)) return;
  spShowPage(target);
});

// Re-applies the saved position for a moment: returning to the main page triggers a fresh
// recalculation/re-render, which could otherwise clamp or reset the scroll. Any manual scroll
// or touch by the user cancels it immediately.
function spRestoreScroll(y) {
  if (spRestore && spRestore.stop) spRestore.stop();
  if (!y) return;
  var evs = ['wheel', 'touchstart', 'keydown', 'mousedown'];
  var r = { y: y, until: Date.now() + 3000, cancelled: false, stop: null };
  r.stop = function () {
    r.cancelled = true;
    evs.forEach(function (e) { window.removeEventListener(e, r.stop, true); });
    if (spRestore === r) spRestore = null;
  };
  evs.forEach(function (e) { window.addEventListener(e, r.stop, { capture: true, passive: true }); });
  spRestore = r;
  var go = function () { if (!r.cancelled) window.scrollTo(0, y); };
  go();
  window.requestAnimationFrame(go);
  [60, 200, 500, 1000].forEach(function (t) { setTimeout(go, t); });
  setTimeout(r.stop, 3000);
}
function spReapplyScroll() {
  if (spRestore && !spRestore.cancelled && Date.now() < spRestore.until) window.scrollTo(0, spRestore.y);
}

/* ── Page slide (Android style) ──
   The page switch itself stays instant (every check such as spPageVisible / eldIsOpen sees the new page at once);
   only the picture is animated: the page that was on screen is kept visible for a moment as a fixed, non-touchable
   copy of itself (.sp-nav-leave — its own inline display stays 'none'), and the new page slides over or under it.
   Forward (deeper page) = new page comes in from the right; back (to a shallower page) = the top page leaves to the right.
   Each page is clipped to the app column, so on a computer nothing slides over the grey area beside the frame. */
var SP_PAGE_IDS = ['page-panchang', 'page-vrattyohar', 'page-holidays', 'page-choghadiya', 'page-hora', 'page-fullpanchang', 'page-element-detail', 'page-about', 'page-accountsettings',
     'page-appsettings', 'page-help', 'page-contactus'];
var spNavAnim = null;   // { leave, enter, timer } while a slide is running
function spPageLevel(id) { return id === 'page-panchang' ? 0 : (id === 'page-element-detail' ? 2 : 1); }
function spNavFinish() {
  var a = spNavAnim;
  if (!a) return;
  spNavAnim = null;
  clearTimeout(a.timer);
  [a.leave, a.enter].forEach(function (el) {
    el.classList.remove('sp-nav-leave', 'sp-nav-enter', 'sp-nav-fwd', 'sp-nav-back');
    el.removeEventListener('animationend', a.onEnd);
  });
  a.leave.style.removeProperty('top'); a.leave.style.removeProperty('left'); a.leave.style.removeProperty('width');
  if (!a.leaveWasInert) a.leave.removeAttribute('inert');
  document.documentElement.classList.remove('sp-nav-anim');
}
function spNavStart(leave, enter, leaveTop, dir, col) {
  var a = { leave: leave, enter: enter, leaveWasInert: true, left: 2, timer: null, onEnd: null };
  a.onEnd = function (e) {
    if (e.target !== leave && e.target !== enter) return;          // animations inside the page bubble up too
    if (--a.left <= 0 && spNavAnim === a) spNavFinish();
  };
  if (!leave.classList.contains('sp-nav-leave')) {                 // normally already set by showSecondaryPage
    leave.style.top = leaveTop + 'px'; leave.style.left = col.left + 'px'; leave.style.width = col.width + 'px';
    leave.classList.add('sp-nav-leave', 'sp-nav-' + dir);
  }
  enter.classList.add('sp-nav-enter', 'sp-nav-' + dir);
  document.documentElement.classList.add('sp-nav-anim');
  leave.addEventListener('animationend', a.onEnd);
  enter.addEventListener('animationend', a.onEnd);
  a.timer = setTimeout(function () { if (spNavAnim === a) spNavFinish(); }, 700);   // safety net
  spNavAnim = a;
}
function showSecondaryPage(pageId) {
    spNavFinish();                                                   // a slide still running ends at once
    var curEl = null;
    SP_PAGE_IDS.forEach(function (id) { var el = document.getElementById(id); if (!curEl && el && el.style.display !== 'none') curEl = el; });
    var newEl = document.getElementById(pageId);
    var still = false;
    try { still = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }
    var animate = !!(curEl && newEl && curEl !== newEl && !still);
    var leaveTop = animate ? curEl.getBoundingClientRect().top : 0;   // where the old page sits on screen right now
    var navDir = animate ? (spPageLevel(pageId) < spPageLevel(curEl.id) ? 'back' : 'fwd') : '';
    var col = animate ? (document.querySelector('.pages') || document.body).getBoundingClientRect() : null;
    if (animate) {   // pin the old page in place FIRST, so hiding it below never throws its layout away (that rebuild was a big hitch)
      curEl.style.top = leaveTop + 'px'; curEl.style.left = col.left + 'px'; curEl.style.width = col.width + 'px';
      curEl.classList.add('sp-nav-leave', 'sp-nav-' + navDir);
    }
    SP_PAGE_IDS.forEach(function(id) {
      var el = document.getElementById(id);
      if (!el) return;
      if (id === pageId) {
        el.style.display = 'block';
        el.classList.add('active');
      } else {
        el.style.display = 'none';
        el.classList.remove('active');
      }
    });
    if (window.spHeaderReset) window.spHeaderReset();   // top bar: visible at once, untouched by the app's own scrolling
    window.scrollTo(0, 0);
    if (animate) spNavStart(curEl, newEl, leaveTop, navDir, col);
  }

  /* ── Profile modal + circular photo crop (localStorage only) ── */
  var _profilePendingPhoto = null; // dataURL while modal is open
  var _cropState = {
    img: null,
    naturalW: 0,
    naturalH: 0,
    scale: 1,
    minScale: 1,
    offsetX: 0,
    offsetY: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    vp: 260          // crop circle size in CSS px; read from the screen (it shrinks on narrow phones)
  };
  function cropVp() { var v = document.getElementById('crop-viewport'); return (v && v.clientWidth) || 260; }
  function profilePhotoError(msg) {
    var errEl = document.getElementById('profile-modal-error');
    if (errEl) { errEl.textContent = msg; errEl.style.display = msg ? 'block' : 'none'; }
  }

  function applyAvatarToHeader(photoDataUrl) {
    var img = document.getElementById('header-avatar-img');
    var svg = document.getElementById('header-avatar-svg');
    var wrap = document.getElementById('header-avatar');
    if (!img || !wrap) return;
    if (photoDataUrl) {
      img.onerror = function () { applyAvatarToHeader(null); };   // unreadable saved photo: show the default icon
      img.src = photoDataUrl;
      img.style.display = 'block';
      if (svg) svg.style.display = 'none';
      wrap.classList.add('has-photo');
    } else {
      img.removeAttribute('src');
      img.style.display = 'none';
      if (svg) svg.style.display = '';
      wrap.classList.remove('has-photo');
    }
  }

  function refreshProfilePhotoUI(photoDataUrl) {
    var preview = document.getElementById('profile-photo-preview');
    var img = document.getElementById('profile-photo-img');
    var placeholder = document.getElementById('profile-photo-placeholder');
    var removeBtn = document.getElementById('profile-photo-remove');
    var uploadBtn = document.getElementById('profile-photo-upload-btn');
    if (uploadBtn) uploadBtn.textContent = photoDataUrl ? 'फ़ोटो बदलें' : 'फ़ोटो अपलोड करें';
    if (!preview || !img) return;
    if (photoDataUrl) {
      img.onerror = function () { refreshProfilePhotoUI(null); };   // unreadable photo: back to the placeholder
      img.src = photoDataUrl;
      img.style.display = 'block';
      if (placeholder) placeholder.style.display = 'none';
      preview.classList.add('has-photo');
      if (removeBtn) removeBtn.style.display = '';
    } else {
      img.removeAttribute('src');
      img.style.display = 'none';
      if (placeholder) placeholder.style.display = '';
      preview.classList.remove('has-photo');
      if (removeBtn) removeBtn.style.display = 'none';
    }
  }

  // Birth date is shown/typed as dd/mm/yyyy but stored as ISO yyyy-mm-dd
  // (the rest of the app reads the ISO form).
  function profileIsoToDmy(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? (m[3] + '/' + m[2] + '/' + m[1]) : '';
  }
  function profileDmyToIso(dmy) {
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(dmy || '');
    if (!m) return '';
    var d = +m[1], mo = +m[2], y = +m[3];
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (y < 1800 || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return '';
    if (dt.getTime() > Date.now()) return '';
    return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  window.profileFormatDateInput = function profileFormatDateInput(el) {
    var digits = el.value.replace(/\D/g, '').slice(0, 8);
    var out = digits;
    if (digits.length > 4) out = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4);
    else if (digits.length > 2) out = digits.slice(0, 2) + '/' + digits.slice(2);
    el.value = out;
  };

  window.openProfileModal = function openProfileModal() {
    var profile = window.pchGetProfile();
    _profilePendingPhoto = profile.photo || null;

    var firstEl = document.getElementById('profile-firstname');
    var lastEl = document.getElementById('profile-lastname');
    var dateEl = document.getElementById('profile-birth-date');
    var timeEl = document.getElementById('profile-birth-time');
    var unknownEl = document.getElementById('profile-birth-time-unknown');
    var errEl = document.getElementById('profile-modal-error');

    if (firstEl) firstEl.value = profile.firstName || '';
    if (lastEl) lastEl.value = profile.lastName || '';
    if (dateEl) dateEl.value = profileIsoToDmy(profile.birthDate || '');
    if (timeEl) {
      timeEl.value = profile.birthTime || '';
      timeEl.disabled = false;
    }
    if (unknownEl) unknownEl.checked = false;
    var gm = document.getElementById('profile-gender-m'), gf = document.getElementById('profile-gender-f');
    if (gm) gm.checked = profile.gender === 'm';
    if (gf) gf.checked = profile.gender === 'f';
    if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }

    refreshProfilePhotoUI(_profilePendingPhoto);

    var modal = document.getElementById('profile-modal');
    if (modal) modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';   // page must not scroll behind the popup
    spModalOpened('profile-modal', function () { window.closeProfileModal(); });   // Back = Cancel
  };

  window.closeProfileModal = function closeProfileModal() {
    var modal = document.getElementById('profile-modal');
    if (modal) { modal.style.display = 'none'; spAnimOut(modal, 'sp-out'); }   // closed at once; its picture fades out
    document.body.style.overflow = '';
    spModalClosed('profile-modal');
    _profilePendingPhoto = null;
    var fileInput = document.getElementById('profile-photo-input');
    if (fileInput) fileInput.value = '';
  };

  window.profileRemovePhoto = function profileRemovePhoto() {
    _profilePendingPhoto = '';
    refreshProfilePhotoUI(null);
  };

  window.saveProfileModal = function saveProfileModal() {
    var firstEl = document.getElementById('profile-firstname');
    var lastEl = document.getElementById('profile-lastname');
    var dateEl = document.getElementById('profile-birth-date');
    var timeEl = document.getElementById('profile-birth-time');
    var unknownEl = document.getElementById('profile-birth-time-unknown');
    var errEl = document.getElementById('profile-modal-error');

    var firstName = firstEl ? firstEl.value.trim() : '';
    var lastName = lastEl ? lastEl.value.trim() : '';
    var rawDate = dateEl ? dateEl.value.trim() : '';
    var birthDate = '';
    if (rawDate) {
      birthDate = profileDmyToIso(rawDate);
      if (!birthDate) {
        if (errEl) { errEl.textContent = 'कृपया जन्म तिथि dd/mm/yyyy रूप में सही लिखें (जैसे 25/12/1990)।'; errEl.style.display = 'block'; }
        return;
      }
    }
    var birthTime = (unknownEl && unknownEl.checked) ? '07:00' : ((timeEl && timeEl.value) ? timeEl.value : '12:00');
    var gSel = document.querySelector('input[name="profile-gender"]:checked');

    var saved = window.pchSaveProfile({
      firstName: firstName,
      lastName: lastName,
      photo: _profilePendingPhoto == null ? undefined : _profilePendingPhoto,
      birthDate: birthDate,
      birthTime: birthTime,
      gender: gSel ? gSel.value : ''
    });
    if (!saved) {                                   // storage full / blocked: keep the popup open and say so
      if (errEl) { errEl.textContent = 'प्रोफ़ाइल सेव नहीं हो पाई। फ़ोन में जगह कम हो सकती है या ब्राउज़र स्टोरेज बंद है।'; errEl.style.display = 'block'; }
      return;
    }

    applyAvatarToHeader(saved.photo || null);
    window.pchApplyGender();                    // देता/देती → the chosen form across the app

    // Refresh चंद्रबल / ताराबल now that the birth details may have changed
    window.pchRecalcIfReady();

    if (errEl) errEl.style.display = 'none';
    window.closeProfileModal();
  };

  window.profileOnPhotoSelected = function profileOnPhotoSelected(ev) {
    var file = ev.target && ev.target.files && ev.target.files[0];
    if (!file) return;
    if (!file.type || file.type.indexOf('image/') !== 0) {
      profilePhotoError('कृपया एक मान्य छवि फ़ाइल चुनें।');
      ev.target.value = '';
      return;
    }
    profilePhotoError('');
    var reader = new FileReader();
    reader.onload = function(e) {
      openCropModal(e.target.result);
    };
    reader.onerror = function () { profilePhotoError('यह फ़ोटो पढ़ी नहीं जा सकी। कृपया दूसरी फ़ोटो चुनें।'); };
    reader.readAsDataURL(file);
    // reset so same file can be re-selected later
    ev.target.value = '';
  };

  function openCropModal(dataUrl) {
    var modal = document.getElementById('profile-crop-modal');
    var img = document.getElementById('crop-image');
    var zoom = document.getElementById('crop-zoom');
    if (!modal || !img) return;
    // forget the previous photo first, so a photo that cannot be opened never re-uses old crop data
    _cropState.img = null; _cropState.naturalW = 0; _cropState.naturalH = 0;

    img.onerror = function () {
      window.closeCropModal();
      profilePhotoError('यह फ़ोटो खुल नहीं पाई (जैसे HEIC फ़ॉर्मैट)। कृपया JPG या PNG फ़ोटो चुनें।');
    };
    img.onload = function() {
      if (!img.naturalWidth) { img.onerror(); return; }
      _cropState.img = img;
      _cropState.naturalW = img.naturalWidth;
      _cropState.naturalH = img.naturalHeight;
      var vp = _cropState.vp = cropVp();
      // Cover the circular viewport at min scale
      _cropState.minScale = Math.max(vp / _cropState.naturalW, vp / _cropState.naturalH);
      _cropState.scale = _cropState.minScale;
      _cropState.offsetX = 0;
      _cropState.offsetY = 0;
      if (zoom) {
        zoom.min = '1';
        zoom.max = '3';
        zoom.value = '1';
      }
      updateCropTransform();
    };
    img.src = dataUrl;
    modal.style.display = 'flex';
    spModalOpened('profile-crop-modal', function () { window.closeCropModal(); });   // Back = रद्द करें
  }

  window.closeCropModal = function closeCropModal() {
    var modal = document.getElementById('profile-crop-modal');
    var img = document.getElementById('crop-image');
    if (modal) {
      modal.style.display = 'none';
      spAnimOut(modal, 'sp-out', function () { if (img && modal.style.display === 'none') img.removeAttribute('src'); });
    } else if (img) img.removeAttribute('src');
    spModalClosed('profile-crop-modal');
  };

  function updateCropTransform() {
    var img = document.getElementById('crop-image');
    if (!img || !_cropState.naturalW) return;
    var dispW = _cropState.naturalW * _cropState.scale;
    var dispH = _cropState.naturalH * _cropState.scale;
    // Clamp offsets so image always covers the circle
    var maxOx = Math.max(0, (dispW - _cropState.vp) / 2);
    var maxOy = Math.max(0, (dispH - _cropState.vp) / 2);
    _cropState.offsetX = Math.max(-maxOx, Math.min(maxOx, _cropState.offsetX));
    _cropState.offsetY = Math.max(-maxOy, Math.min(maxOy, _cropState.offsetY));
    img.style.width = dispW + 'px';
    img.style.height = dispH + 'px';
    img.style.transform = 'translate(calc(-50% + ' + _cropState.offsetX + 'px), calc(-50% + ' + _cropState.offsetY + 'px))';
  }

  window.applyCrop = function applyCrop() {
    if (!_cropState.img || !_cropState.naturalW || !_cropState.img.naturalWidth) return;   // nothing (valid) to crop
    var size = 256; // output pixels
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    // Circular clip
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    // Map the crop circle (vp×vp CSS px, as shown on this screen) → canvas (size×size)
    var vp = _cropState.vp;
    var scaleRatio = size / vp;
    var dispW = _cropState.naturalW * _cropState.scale;
    var dispH = _cropState.naturalH * _cropState.scale;
    // Image top-left in viewport coords (viewport origin at top-left of circle)
    var imgLeft = vp / 2 + _cropState.offsetX - dispW / 2;
    var imgTop = vp / 2 + _cropState.offsetY - dispH / 2;

    ctx.drawImage(
      _cropState.img,
      imgLeft * scaleRatio,
      imgTop * scaleRatio,
      dispW * scaleRatio,
      dispH * scaleRatio
    );

    var dataUrl;
    try { dataUrl = canvas.toDataURL('image/jpeg', 0.88); }
    catch (e) { window.closeCropModal(); profilePhotoError('यह फ़ोटो सेव नहीं हो पाई। कृपया दूसरी फ़ोटो चुनें।'); return; }
    _profilePendingPhoto = dataUrl;
    refreshProfilePhotoUI(dataUrl);
    window.closeCropModal();
  };

  function initCropInteractions() {
    var viewport = document.getElementById('crop-viewport');
    var zoom = document.getElementById('crop-zoom');
    if (!viewport) return;

    function onPointerDown(e) {
      _cropState.dragging = true;
      _cropState.lastX = e.clientX;
      _cropState.lastY = e.clientY;
      if (viewport.setPointerCapture) {
        try { viewport.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
    }
    function onPointerMove(e) {
      if (!_cropState.dragging) return;
      var dx = e.clientX - _cropState.lastX;
      var dy = e.clientY - _cropState.lastY;
      _cropState.lastX = e.clientX;
      _cropState.lastY = e.clientY;
      _cropState.offsetX += dx;
      _cropState.offsetY += dy;
      updateCropTransform();
    }
    function onPointerUp() {
      _cropState.dragging = false;
    }

    viewport.addEventListener('pointerdown', onPointerDown);
    viewport.addEventListener('pointermove', onPointerMove);
    viewport.addEventListener('pointerup', onPointerUp);
    viewport.addEventListener('pointercancel', onPointerUp);

    if (zoom) {
      zoom.addEventListener('input', function() {
        var factor = parseFloat(zoom.value) || 1;
        _cropState.scale = _cropState.minScale * factor;
        updateCropTransform();
      });
    }
  }

  function loadProfileOnBoot() {
    var profile = window.pchGetProfile();
    if (profile && profile.photo) applyAvatarToHeader(profile.photo);
    window.pchApplyGender();
  }

  // Boot panchang on load
  document.addEventListener('DOMContentLoaded', function() {
    renderFooters();
    showPanchang();
    initCropInteractions();
    loadProfileOnBoot();
  });


/* ── Settings menu, settings pages and dark mode ── */
var SP_CONTACT_EMAIL = 'trovatoindia@protonmail.com';
var SP_APP_VERSION = 'v3.8.3';
var SP_APP_RELEASE_DATE = '11 December 2026';
var SP_SETTINGS_KEY = 'sp_app_settings';

/* ── Page footers: one definition for the ten .about-footer blocks in index.html ──
   data-footer="plain"           developer line only
   data-footer="about"           developer line + office addresses (About Us page)
   data-footer="disclaimer"      developer line + disclaimer
   data-footer="disclaimer-pch"  same, tagged .pch-disclaimer (hidden by CSS while the location picker is open) */
var SP_FOOTER_DEV = '<p class="dev-info" style="line-height:1.6; text-align:center; margin-bottom:10px;"><span class="dev-by">Developed by</span><br><strong class="dev-company">Trovato Communications Private Limited</strong><br><span class="dev-email-line">Email: <a href="mailto:' + SP_CONTACT_EMAIL + '" style="color:var(--indigo); text-decoration:none;">' + SP_CONTACT_EMAIL + '</a></span></p>';
var SP_FOOTER_DISCLAIMER = "Disclaimer: इस एप्लिकेशन में दिया गया पंचांग मात्र अनुमान है, जिसकी सटीकता आपकी वर्तमान GPS location और वर्तमान समय पर निर्भर करती है। किसी भी महत्त्वपूर्ण उपयोग से पहले कृपया किसी प्रामाणिक पंडित/ज्योतिषी से परामर्श अवश्य करें। व्रत-त्योहार एवं सार्वजनिक अवकाश की सूचियाँ सामान्यतः सटीक हैं और विभिन्न पोर्टलों से संकलित की गई हैं, इसलिए कृपया किसी प्रकार की निर्भरता या उपयोग से पूर्व आधिकारिक व अद्यतन सूचना से पुष्टि अवश्य करें।";
function renderFooters() {
  var nodes = document.querySelectorAll('.about-footer[data-footer]');
  for (var i = 0; i < nodes.length; i++) {
    var kind = nodes[i].getAttribute('data-footer');
    var html = SP_FOOTER_DEV;
    if (kind === 'about') {
      // About Us only: no repeated developer info; just the app version line after the lotus artwork
      html = '<p class="dev-info" style="line-height:1.6; text-align:center; margin-bottom:10px;"><span class="dev-email-line">App Version: ' + SP_APP_VERSION + ' | Released On: ' + SP_APP_RELEASE_DATE + '</span></p>';
    }
    if (kind !== 'plain' && kind !== 'about') {
      html += '<p' + (kind === 'disclaimer-pch' ? ' class="pch-disclaimer"' : '') + ' style="font-size:11px; opacity:0.75; line-height:1.5; text-align:justify;">' + SP_FOOTER_DISCLAIMER + '</p>';
    }
    // lotus divider above every footer (artwork: images/art.js, SP_ART.lotus)
    var lotus = (window.SP_ART && window.SP_ART.lotus) ? '<span class="about-footer-lotus" aria-hidden="true">' + window.SP_ART.lotus + '</span>' : '';
    nodes[i].innerHTML = lotus + html;
  }
}

/* Kebab menu: the first row is the profile (avatar photo is kept in sync by applyAvatarToHeader; the name is filled here) */
function spFillMenuProfile() {
  var nameEl = document.getElementById('settings-profile-name');
  var subEl = document.getElementById('settings-profile-sub');
  if (!nameEl) return;
  var p = {};
  try { p = (typeof window.pchGetProfile === 'function' && window.pchGetProfile()) || {}; } catch (e) { p = {}; }
  var name = [p.firstName, p.lastName].map(function (x) { return (x || '').trim(); }).filter(Boolean).join(' ');
  nameEl.textContent = name || 'प्रोफ़ाइल जोड़ें';
  if (subEl) subEl.textContent = name ? 'प्रोफ़ाइल देखें / बदलें' : 'नाम, फ़ोटो और जन्म विवरण';
}
function spSetMenuExpanded(open) {
  var b = document.getElementById('header-settings-btn');
  if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
}
function toggleSettings() {
  var m = document.getElementById('settings-menu');
  if (m.classList.contains('open')) { closeSettings(); return; }
  spFillMenuProfile();
  m.classList.add('open');
  spSetMenuExpanded(true);
  spModalOpened('settings-menu', closeSettings);           // Back closes the menu
}
function closeSettings() {
  var m = document.getElementById('settings-menu');
  if (m && m.classList.contains('open')) { m.classList.remove('open'); spAnimOut(m, 'sp-out'); }
  spSetMenuExpanded(false);
  spModalClosed('settings-menu');
}
document.addEventListener('click', function(e) {
  var menu = document.getElementById('settings-menu');
  if (!menu) return;
  if (menu.classList.contains('open') && !menu.contains(e.target) && !e.target.closest('.header-settings-btn')) closeSettings();
});
document.addEventListener('keydown', function(e) { if (e.key === 'Escape') closeSettings(); });

/* Accordion (Hora and Choghadiya page explainers): the title line is the button; the card under it slides down / up.
   Several can be open at once. Closed bodies are inert, so their links / text are skipped by keyboard and screen readers. */
function spAccSet(acc, open) {
  if (!acc) return;
  var head = acc.querySelector('.hacc-head'), body = acc.querySelector('.hacc-body');
  acc.classList.toggle('is-open', open);
  if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (body) { if (open) body.removeAttribute('inert'); else body.setAttribute('inert', ''); }
}
function spAccToggle(btn) {
  var acc = btn && btn.closest('.hacc');
  if (acc) spAccSet(acc, !acc.classList.contains('is-open'));
}
function spAccCloseAll(root) {
  if (!root) return;
  var list = root.querySelectorAll('.hacc');
  for (var i = 0; i < list.length; i++) spAccSet(list[i], false);
}
function spOpenSettingsPage(id) { spDetailOpening(id); showSecondaryPage(id); spDetailOpened(); }
function showAbout() { spOpenSettingsPage('page-about'); }
function showAccountSettings() { spOpenSettingsPage('page-accountsettings'); syncGpsConsentUI(); syncMicConsentUI(); }
function syncGpsConsentUI(msg, isError) {
  var t = document.getElementById('setting-gps-consent');
  var n = document.getElementById('gps-consent-note');
  var on = !!(window.pchGpsConsentOn && window.pchGpsConsentOn());
  if (t) { t.checked = on; t.disabled = false; }
  var g = document.getElementById('gps-consent-grant');
  if (g) g.hidden = false;                              // the consent line stays the same, toggle on or off
  if (n) { n.textContent = msg || ''; n.classList.toggle('success', !isError); n.classList.toggle('is-error', !!isError); }
}
/* GPS / mic consent: one step — switching the toggle on gives consent, switching it off withdraws it.
   Status line: green when consent is given, red when it is withdrawn (or could not be given). */
function toggleGpsConsent(on) {
  var t = document.getElementById('setting-gps-consent');
  var n = document.getElementById('gps-consent-note');
  if (n) { n.textContent = ''; n.classList.remove('is-error'); }
  if (on) {
    t.disabled = true;                        // toggle on = consent: read GPS now
    if (n) { n.textContent = 'आपकी GPS लोकेशन प्राप्त की जा रही है…'; n.classList.remove('success'); }
    Promise.resolve(window.pchGpsConsentGrant ? window.pchGpsConsentGrant() : { ok: false, msg: '' }).then(function (r) {
      if (r && r.ok) syncGpsConsentUI('पंचांग अब आपकी Current GPS Location' + (r.place ? ' (' + r.place + ')' : '') + ' के अनुसार दिखाया जाएगा।');
      else syncGpsConsentUI((r && r.msg) || 'GPS स्थान प्राप्त नहीं हो सका।', true);   // toggle falls back off; turn it on again to retry
    });
    return;
  }
  if (!window.confirm('क्या आप GPS Location की सहमति वापस लेना चाहते हैं?\n\nसहेजी गई GPS लोकेशन इस डिवाइस से हटा दी जाएगी और पंचांग आपके चुने हुए शहर (या Beawar) के अनुसार दिखाया जाएगा।')) {
    t.checked = true;                         // cancelled: stays on
    return;
  }
  t.disabled = true;                          // withdraw
  Promise.resolve(window.pchGpsConsentWithdraw ? window.pchGpsConsentWithdraw() : null).then(function (place) {
    syncGpsConsentUI('सहमति वापस ले ली गई' + (place ? '; पंचांग अब ' + place + ' के अनुसार दिखाया जाएगा।' : '।'), true);   // withdraw: red status
  });
}
/* Mic consent card: same layout and behaviour as the GPS card above */
function syncMicConsentUI(msg, isError) {
  var t = document.getElementById('setting-mic-consent');
  var n = document.getElementById('mic-consent-note');
  var on = !!(window.pchMicConsentOn && window.pchMicConsentOn());
  if (t) { t.checked = on; t.disabled = false; }
  var g = document.getElementById('mic-consent-grant');
  if (g) g.hidden = false;                              // the consent line stays the same, toggle on or off
  if (n) { n.textContent = msg || ''; n.classList.toggle('success', !isError); n.classList.toggle('is-error', !!isError); }
}
function toggleMicConsent(on) {
  var t = document.getElementById('setting-mic-consent');
  var n = document.getElementById('mic-consent-note');
  if (n) { n.textContent = ''; n.classList.remove('is-error'); }
  if (on) {
    t.disabled = true;                        // toggle on = consent: ask the browser for the mic now
    if (n) { n.textContent = 'माइक्रोफ़ोन की अनुमति माँगी जा रही है…'; n.classList.remove('success'); }
    Promise.resolve(window.pchMicConsentGrant ? window.pchMicConsentGrant() : { ok: false, msg: '' }).then(function (r) {
      if (r && r.ok) syncMicConsentUI('बोलकर पूछने की सुविधा चालू है।');
      else syncMicConsentUI((r && r.msg) || 'माइक्रोफ़ोन की अनुमति नहीं मिली।', true);   // toggle falls back off; turn it on again to retry
    });
    return;
  }
  if (!window.confirm('क्या आप माइक्रोफ़ोन की सहमति वापस लेना चाहते हैं?\n\nइसके बाद ऐप माइक का उपयोग नहीं करेगा, और बोलकर पूछने पर सहमति फिर से माँगी जाएगी।')) {
    t.checked = true;                         // cancelled: stays on
    return;
  }
  if (window.pchMicConsentWithdraw) window.pchMicConsentWithdraw();
  syncMicConsentUI('सहमति वापस ले ली गई। ब्राउज़र में पहले दी गई माइक की अनुमति हटाने के लिए ब्राउज़र की साइट सेटिंग देखें।', true);   // withdraw: red status
}
function showAppSettings() { spOpenSettingsPage('page-appsettings'); syncAppSettingsUI(); }
function showHelp() { showSecondaryPage('page-help'); }
function showContactUs() { spOpenSettingsPage('page-contactus'); }

function getAppSettings() {
  try { return JSON.parse(localStorage.getItem(SP_SETTINGS_KEY) || '{}'); } catch (e) { return {}; }
}
function saveAppSettings(s) {
  try { localStorage.setItem(SP_SETTINGS_KEY, JSON.stringify(s)); } catch (e) {}
}
function toggleDarkMode(on) {
  document.body.classList.toggle('dark-mode', on);
  var s = getAppSettings(); s.darkMode = on; saveAppSettings(s);
}
function syncAppSettingsUI() {
  var dm = document.getElementById('setting-dark-mode');
  if (dm) dm.checked = !!getAppSettings().darkMode;
}
function applyStoredAppSettings() {
  document.body.classList.toggle('dark-mode', !!getAppSettings().darkMode);
}
applyStoredAppSettings();

function copyContactEmail() {
  var note = document.getElementById('copy-email-note');
  function ok() { if (note) { note.textContent = 'Email address copied to clipboard!'; note.classList.add('success'); } }
  function fallback() { if (note) { note.textContent = SP_CONTACT_EMAIL; note.classList.remove('success'); } }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(SP_CONTACT_EMAIL).then(ok).catch(fallback);
  } else { fallback(); }
}

function submitHelpQuery() {
  var box = document.getElementById('help-query-text');
  var note = document.getElementById('help-query-note');
  var text = (box.value || '').trim();
  if (!text) {
    note.textContent = 'Please type your question or issue before submitting.';
    note.classList.remove('success');
    return;
  }
  var subject = encodeURIComponent('Help Query — Simple Panchang');
  window.location.href = 'mailto:' + SP_CONTACT_EMAIL + '?subject=' + subject + '&body=' + encodeURIComponent(text);
  note.textContent = 'Opening your email app to send this query…';
  note.classList.add('success');
  box.value = '';
}

function deleteMyLocalData() {
  if (!window.confirm('Delete your profile, photo, birth details and settings from this device? This cannot be undone.')) return;
  try {
    var drop = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && (k.indexOf('pch_') === 0 || k === SP_SETTINGS_KEY)) drop.push(k);
    }
    drop.forEach(function(k) { localStorage.removeItem(k); });
  } catch (e) {}
  window.location.reload();
}


/* Popups (profile, photo crop, change location & time): a swipe / wheel on the dimmed area outside the card
   must not scroll the page behind it. A tap there still cancels via each popup's own onclick. */
(function () {
  function isBackdrop(t) {
    if (!t || !t.id) return false;
    if (t.id === 'profile-modal' || t.id === 'profile-crop-modal' || t.id === 'pch-info-popup') return true;
    return t.id === 'pch-location-section' && t.classList.contains('is-popup');
  }
  function block(e) { if (isBackdrop(e.target)) e.preventDefault(); }
  document.addEventListener('touchmove', block, { passive: false });
  document.addEventListener('wheel', block, { passive: false });
})();

/* Touch press style: iPhone Safari shows the CSS :active state only when the page listens for touchstart. */
document.addEventListener('touchstart', function () {}, { passive: true });

/* ── Short open / close animations (step 4) ──
   spAnimOut: the element is ALREADY closed for the app (display none / hidden / class removed) — every check sees it closed.
   The class only keeps its picture on screen, untouchable, while it fades; `after` runs once the fade is over.
   spAnimIn: plays a one-time entrance animation (class removed again when it ends). Speeds come from the CSS tokens. */
function spMotionMs(token, fallback) {
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
    var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(token));
    return isNaN(v) ? fallback : v;
  } catch (e) { return fallback; }
}
function spAnimOut(el, cls, after) {
  if (!el) return;
  clearTimeout(el._spOutT);
  if (el.classList.contains(cls)) { el.classList.remove(cls); void el.offsetWidth; }   // a fade already running starts again
  el.classList.add(cls);   // added BEFORE anything reads styles, so the element never stops being drawn (its transitions keep running)
  var ms = spMotionMs('--sp-dur-pop-out', 200);
  if (!ms) { el.classList.remove(cls); if (after) after(); return; }
  el._spOutT = setTimeout(function () { el.classList.remove(cls); if (after) after(); }, ms + 60);
}
function spAnimIn(el, cls) {
  if (!el || !spMotionMs('--sp-dur-small', 200)) return;
  clearTimeout(el._spInT);
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  el._spInT = setTimeout(function () { el.classList.remove(cls); }, spMotionMs('--sp-dur-pop-in', 250) + 100);
}

/* ══════════════════════════════════════════════════════════════════
   SWIPE CAROUSEL (step 5) — month / day pages that follow the finger (or the mouse)
   One engine, six places: calendar, muhurt card, Vrat-Tyohar list, holiday list, Choghadiya and Hora days.
   How it works: when a sideways drag starts, a picture (clone) of what is on screen is laid over it and the real
   view is switched to the neighbouring month / day with the module's own nav function. The picture and the real
   view then move together with the finger, side by side. On release the move is finished (far or fast enough) or
   undone (the nav function is called back the other way). The ‹ › buttons play the same slide.
   Only sideways drags are taken: up-down movement is left to the page (scroll, mouse wheel).
   ══════════════════════════════════════════════════════════════════ */
var SP_SWIPES = {};
function spSwipeSetup(name, cfg) {
  var clip = document.getElementById(cfg.clip), slide = document.getElementById(cfg.slide);
  if (!clip || !slide) return;
  var zone = cfg.zone ? document.getElementById(cfg.zone) : clip;
  clip.classList.add('sp-swipe-clip-box');
  zone.classList.add('sp-swipe-zone');
  var btn = function (dir) { return document.getElementById(dir > 0 ? cfg.next : cfg.prev); };
  var canGo = function (dir) { var b = btn(dir); return !!b && !b.disabled && b.offsetParent !== null; };
  var S = null;          // the drag / slide in progress
  var lastDragEnd = 0;   // a click right after a drag is not a tap

  function nav(dir) {
    var p = null;
    try { p = cfg.nav(dir); } catch (e) { /* the module keeps its own state */ }
    if (p && typeof p.then === 'function') {
      S.async = true;
      slide.classList.add('sp-swipe-wait');
      // never wait for a slow network forever: after 3 s the slide ends anyway (the view still updates when the data arrives)
      var limit = new Promise(function (ok) { setTimeout(ok, 3000); });
      S.pending = Promise.all([S.pending, Promise.race([p.catch(function () {}), limit])]);
      var mine = S.pending;
      mine.then(function () { if (S && S.pending === mine) slide.classList.remove('sp-swipe-wait'); });
    }
  }
  function makeGhost() {
    var g = slide.cloneNode(true);   // ids are kept so the id-based styles still apply; it sits AFTER the real view, so lookups find the real one
    g.classList.add('sp-swipe-ghost');
    g.classList.remove('sp-swipe-wait');
    g.setAttribute('inert', ''); g.setAttribute('aria-hidden', 'true');
    g.style.willChange = 'transform';
    g.style.left = slide.offsetLeft + 'px'; g.style.top = slide.offsetTop + 'px'; g.style.width = slide.offsetWidth + 'px';
    slide.parentNode.insertBefore(g, slide.nextSibling);
    return g;
  }
  function setX(el, x, ms) {
    if (!el) return;
    var tr = ms ? 'transform ' + ms + 'ms var(--sp-ease-enter)' : 'none';
    if (el._spTr !== tr) { el.style.transition = tr; el._spTr = tr; }    // only touch it when it really changes
    el.style.transform = 'translate3d(' + (x || 0) + 'px,0,0)';
  }
  function rubber(dx) { var w = S.W; return (dx / Math.abs(dx || 1)) * w * 0.12 * (1 - Math.exp(-Math.abs(dx) / (w * 0.5))); }
  function lockHeight() { slide.style.minHeight = Math.max(S.oldH, slide.offsetHeight) + 'px'; }
  // which neighbour is prepared: +1 = next (comes from the right), -1 = previous, 0 = none (edge: rubber band)
  function prepare(dir) {
    if (S.dir === dir) return;
    if (S.dir) {                                   // the finger crossed back over the start: return to the original view first
      nav(-S.dir);
      if (S.can[dir]) { nav(dir); S.dir = dir; }   // the picture stays: it shows the original view
      else { S.ghost.remove(); S.ghost = null; S.dir = 0; }
      return;
    }
    if (S.can[dir]) {
      S.ghost = makeGhost();
      S.dir = dir;
      nav(dir);
      lockHeight();
      S.pending.then(function () { if (S && S.dir === dir) lockHeight(); });
    }
  }
  function place(dx) {
    S.dx = dx;
    if (S.dir) { setX(S.ghost, dx, 0); setX(slide, dx + (S.dir > 0 ? S.W : -S.W), 0); }
    else setX(slide, rubber(dx), 0);
  }
  function begin(pointerId) {
    window.spSwipeBusy = true;
    S = { id: pointerId, W: clip.getBoundingClientRect().width, oldH: slide.offsetHeight, dir: 0, ghost: null, dx: 0,
          can: { '1': canGo(1), '-1': canGo(-1) },   // read once, from the view the drag started on
          pending: Promise.resolve(), async: false, samples: [], settling: false, done: null };
    slide.style.willChange = 'transform';
    zone.classList.add('sp-swiping');
  }
  function cleanup() {
    if (!S) return;
    var s = S;
    if (s.ghost) s.ghost.remove();
    slide.style.transform = ''; slide.style.transition = ''; slide._spTr = null; slide.style.willChange = '';
    slide.classList.remove('sp-swipe-wait');
    zone.classList.remove('sp-swiping');
    slide.style.minHeight = '';   // the box takes the new view's height at once (animating height re-laid-out the page every frame)
    S = null;
    window.spSwipeBusy = false;
  }
  // finish (commit) or undo, animating from where the drag left off
  function settle(commit, speed) {
    var s = S; s.settling = true;
    var full = spMotionMs('--sp-dur-settle', 250);
    var endGhost = commit ? (s.dir > 0 ? -s.W : s.W) : 0;
    var endSlide = commit ? 0 : (s.dir > 0 ? s.W : -s.W);
    var left = s.dir ? Math.abs(endGhost - s.dx) : Math.abs(rubber(s.dx));
    var ms = full ? Math.round(Math.max(120, Math.min(full, left / Math.max(Math.abs(speed || 0), s.W / full)))) : 0;
    if (s.dir) { setX(s.ghost, endGhost, ms); setX(slide, endSlide, ms); } else setX(slide, 0, ms);
    s.done = function () {
      if (S !== s || !s.done) return; s.done = null;
      if (s.dir && !commit) nav(-s.dir);
      if (s.async) s.pending.then(function () { if (S === s) cleanup(); }); else cleanup();   // instant views finish at once
    };
    setTimeout(function () { if (s.done) s.done(); }, ms + 30);
  }
  function finishNow() { if (S && S.done) { S.done(); } }

  // ── pointer: touch and mouse alike ──
  var P = null;   // pointer down, not yet known whether it is a sideways drag
  zone.addEventListener('pointerdown', function (e) {
    if (S && !S.settling && S.id !== null && e.pointerId !== S.id) release(null);   // an old drag that never ended: let it go
    if (S && S.settling) finishNow();              // a new swipe during the last one's slide: finish that one now
    if (S || P) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    P = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  zone.addEventListener('pointermove', function (e) {
    if (P && e.pointerId === P.id && !S) {
      var dx0 = e.clientX - P.x, dy0 = e.clientY - P.y;
      if (Math.abs(dx0) < 10 && Math.abs(dy0) < 10) return;
      if (Math.abs(dx0) < Math.abs(dy0) * 1.2) { P = null; return; }   // up-down: it is a scroll, not ours
      begin(P.id);
      S.x0 = P.x;
      try { zone.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    if (!S || S.settling || e.pointerId !== S.id) return;
    var dx = e.clientX - S.x0, now = performance.now();
    S.samples.push({ t: now, x: e.clientX });
    while (S.samples.length > 2 && now - S.samples[0].t > 100) S.samples.shift();
    if (Math.abs(dx) > 2) prepare(dx < 0 ? 1 : -1);
    place(dx);
  });
  function release(e) {
    if (P && (!e || e.pointerId === P.id)) P = null;
    if (!S || S.settling || (e && e.pointerId !== S.id)) return;
    lastDragEnd = performance.now();
    var a = S.samples[0], b = S.samples[S.samples.length - 1];
    var v = (a && b && b.t > a.t) ? (b.x - a.x) / (b.t - a.t) : 0;   // px per ms, + = rightwards
    var commit = !!S.dir && (Math.abs(S.dx) > S.W * 0.3 || (Math.abs(v) > 0.35 && (v < 0) === (S.dir > 0) && Math.abs(S.dx) > 16));
    settle(commit, v);
  }
  zone.addEventListener('pointerup', release);
  zone.addEventListener('pointercancel', release);
  // safety nets: the end of a drag is never missed, even if it lands somewhere else or the app goes to the background
  window.addEventListener('pointerup', function (e) { if (S && !S.settling && e.pointerId === S.id) release(e); }, true);
  window.addEventListener('pointercancel', function (e) { if (S && !S.settling && e.pointerId === S.id) release(e); }, true);
  window.addEventListener('blur', function () { if (S && !S.settling && S.id !== null) release(null); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && S && !S.settling && S.id !== null) release(null); });
  // only the zone's own capture counts: a touch is first captured by the element under the finger, and that element
  // losing it (when the zone takes over) bubbles up here too
  zone.addEventListener('lostpointercapture', function (e) { if (e.target === zone && S && !S.settling && e.pointerId === S.id) release(e); });
  zone.addEventListener('click', function (e) {          // the click that ends a drag must not select a date / open an item
    if (performance.now() - lastDragEnd < 400) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  zone.addEventListener('dragstart', function (e) { e.preventDefault(); });

  // ‹ › buttons: the same slide, without a finger
  function go(dir) {
    finishNow();
    if (S || !canGo(dir)) return;
    if (!spMotionMs('--sp-dur-settle', 250)) { try { cfg.nav(dir); } catch (e) { /* ignore */ } return; }
    begin(null);
    prepare(dir);
    place(0);
    void slide.offsetWidth;
    settle(true, 0);
  }
  SP_SWIPES[name] = { go: go };
}
window.spSwipeGo = function (name, dir) {
  var s = SP_SWIPES[name];
  if (s) s.go(dir);
};
(function spSwipeInit() {
  spSwipeSetup('cal',    { clip: 'pch-cal-card', slide: 'pch-cal-grid', prev: 'pch-cal-prev', next: 'pch-cal-next', nav: function (d) { return window.pchCalNav(d); } });
  spSwipeSetup('muhurt', { clip: 'pch-muhurt-card', slide: 'pch-muhurt-dates-list', prev: 'pch-muhurt-prev', next: 'pch-muhurt-next', nav: function (d) { return window.pchMuhurtNav(d); } });
  spSwipeSetup('vrat',   { clip: 'vrat-swipe', slide: 'vrat-full-list', prev: 'vrat-month-prev', next: 'vrat-month-next', nav: function (d) { return window.pchVratNav(d); } });
  spSwipeSetup('hol',    { clip: 'hol-swipe', slide: 'hol-full-list', prev: 'hol-month-prev', next: 'hol-month-next', nav: function (d) { return window.pchHolNav(d); } });
  spSwipeSetup('chogh',  { clip: 'chogh-swipe', slide: 'chogh-swipe-slide', prev: 'chogh-date-prev', next: 'chogh-date-next', nav: function (d) { return window.pchChoghDateNav(d); } });
  spSwipeSetup('hora',   { clip: 'hora-swipe', slide: 'hora-swipe-slide', prev: 'hora-date-prev', next: 'hora-date-next', nav: function (d) { return window.pchHoraDateNav(d); } });
})();
