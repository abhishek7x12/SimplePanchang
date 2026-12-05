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
  const YOGA_NAMES = ['विष्कुम्भ','प्रीति','आयुष्मान','सौभाग्य','शोभन','अतिगण्ड','सुकर्मा','धृति','शूल','गण्ड','वृद्धि','ध्रुव','व्याघात','हर्षण','वज्र','सिद्धि','व्यतीपात','वरीयान','परिघ','शिव','सिद्ध','साध्य','शुभ','शुक्ल','ब्रह्म','ऐन्द्र','वैधृति'];
  const KARANA_NAMES = ['किंस्तुघ्न','बव','बालव','कौलव','तैतिल','गरज','वणिज','विष्टि (भद्रा)','शकुनि','चतुष्पद','नाग'];
  const WEEKDAY_NAMES = ['रविवार','सोमवार','मंगलवार','बुधवार','गुरुवार','शुक्रवार','शनिवार'];
  const RASHI_NAMES = ['मेष','वृषभ','मिथुन','कर्क','सिंह','कन्या','तुला','वृश्चिक','धनु','मकर','कुम्भ','मीन'];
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
    const ICONS = {
      gps: '<svg viewBox="0 0 64 64" class="pchb-svg"><circle class="pchb-ring r1" cx="32" cy="34" r="8"/><circle class="pchb-ring r2" cx="32" cy="34" r="8"/><g class="pchb-pin"><path d="M32 8c-8.8 0-16 6.9-16 15.5C16 35 32 54 32 54s16-19 16-30.5C48 14.9 40.8 8 32 8z"/><circle cx="32" cy="23.5" r="6" class="pchb-hole"/></g></svg>',
      search: '<svg viewBox="0 0 64 64" class="pchb-svg"><g class="pchb-lens"><circle cx="28" cy="28" r="14" class="pchb-lens-ring"/><path d="M38.5 38.5L53 53" class="pchb-handle"/></g></svg>',
      sun: '<svg viewBox="0 0 64 64" class="pchb-svg"><g class="pchb-rays">' +
           [0,45,90,135,180,225,270,315].map(function (a) { return '<path d="M32 6v8" transform="rotate(' + a + ' 32 32)"/>'; }).join('') +
           '</g><circle cx="32" cy="32" r="11" class="pchb-sun"/></svg>',
      moon: '<svg viewBox="0 0 64 64" class="pchb-svg"><circle cx="32" cy="32" r="22" class="pchb-orbit"/><g class="pchb-spin"><circle cx="32" cy="10" r="5" class="pchb-dot"/></g><path class="pchb-moon" d="M36 16a16 16 0 1 0 12 26A13 13 0 0 1 36 16z"/></svg>'
    };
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
  function pchChoghUpdateDateNav() {
    const ymd = pchChoghView.ymd || pchChoghBaseYmd;
    const lab = document.getElementById('chogh-date-label');
    if (!lab || !ymd) return;
    const p = ymd.split('-').map(Number);
    lab.textContent = p[2] + ' ' + MONTH_NAMES_HI[p[1] - 1] + ' ' + p[0] + ', ' + WEEKDAY_NAMES[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()];
    // short Hindi date on every card title (e.g. "02 दिस"); the previous-night card belongs to the day before
    const SHORT = ['जन','फर','मार्च','अप्रै','मई','जून','जुल','अग','सित','अक्टू','नव','दिस'];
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
      tasks: ['सरकारी काम', 'प्रशासनिक कार्य', 'सरकारी अधिकारियों से मिलना', 'महत्वपूर्ण सरकारी मामलों से संबंधित कार्य'] },
    'चंद्र': { short: 'यात्रा, पारिवारिक एवं सामाजिक कार्य, लोगों से मेल-मिलाप।',
      tasks: ['यात्रा करना', 'परिवार से जुड़े कार्य', 'सामाजिक कार्य', 'लोगों से मेल-मिलाप'] },
    'मंगल': { short: 'तकनीकी, परिश्रम, जमीन-प्रॉपर्टी, निर्माण एवं साहसिक कार्य।',
      tasks: ['तकनीकी कार्य', 'मेहनत और परिश्रम वाले काम', 'जमीन और प्रॉपर्टी से जुड़े कार्य', 'निर्माण एवं साहसिक कार्य'] },
    'बुध': { short: 'व्यापार, पढ़ाई, लिखने-पढ़ने के कार्य, बातचीत एवं लेन-देन।',
      tasks: ['व्यापार और बिजनेस', 'पढ़ाई और शिक्षा', 'लिखने-पढ़ने के कार्य', 'बातचीत और कम्युनिकेशन', 'लेन-देन एवं व्यावसायिक चर्चा'] },
    'गुरु': { short: 'शिक्षा, धार्मिक कार्य, सलाह एवं नए कार्यों की शुरुआत।',
      tasks: ['शिक्षा और ज्ञान प्राप्ति', 'धार्मिक कार्य एवं पूजा-पाठ', 'महत्वपूर्ण सलाह लेना या देना', 'किसी नए कार्य की शुरुआत', 'शुभ एवं मांगलिक कार्य'] },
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
  // Detail page row: time, status (LIVE / समाप्त / आगामी), planet, full task list.
  function pchHoraFullRowHTML(r, tz, isNow, nowDate) {
    const info = HORA_INFO[r.planet];
    const state = isNow ? 'live' : (r.end <= nowDate ? 'past' : 'next');
    const tag = state === 'live' ? PCH_HORA_LIVE : '<span class="pch-hora-st pch-hora-st--' + state + '">' + (state === 'past' ? 'समाप्त' : 'आगामी') + '</span>';
    return '<div class="pch-hora-row pch-hora-row--full is-' + state + '">'
      + '<div class="pch-hora-top"><div class="pch-hora-name">' + r.planet + ' होरा</div>' + tag
      + '<div class="pch-hora-time"><span>' + pchHoraTime(r, tz) + '</span></div></div>'
      + '<ul class="pch-hora-tasks">' + info.tasks.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul></div>';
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
    const p = ymd.split('-').map(Number);
    lab.textContent = p[2] + ' ' + MONTH_NAMES_HI[p[1] - 1] + ' ' + p[0] + ', ' + WEEKDAY_NAMES[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()];
    const SHORT = ['जन','फर','मार्च','अप्रै','मई','जून','जुल','अग','सित','अक्टू','नव','दिस'];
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
  const PCH_MUHURT_LABELS = ['शुभ विवाह मुहूर्तः', 'नींव (गृहारंभ) मुहूर्तः', 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', 'देव प्रतिष्ठा मुहूर्तः', 'व्यापार प्रारंभ मुहूर्तः'];
  const PCH_MUHURT_DATES = {
    '2026-11': [
      { label: 'शुभ विवाह मुहूर्तः',          days: [21, 22, 24, 25, 26, 30] },
      { label: 'नींव (गृहारंभ) मुहूर्तः',  days: [1, 2, 4, 11, 12, 14, 20, 21, 25, 26, 28, 29, 30] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः',     days: [4, 6, 7, 11, 12, 14, 20, 21, 25, 26, 28] },
      { label: 'देव प्रतिष्ठा मुहूर्तः',        days: [1, 11, 14, 15, 20, 25, 26, 28, 29] },
      { label: 'व्यापार प्रारंभ मुहूर्तः',      days: [1, 4, 6, 7, 11, 15, 20, 21, 25, 26, 28, 29] }
    ],
    '2026-12': [
      { label: 'शुभ विवाह मुहूर्तः',          days: [2, 3, 4, 5, 11, 12] },
      { label: 'नींव (गृहारंभ) मुहूर्तः',  days: [2, 3, 4, 5, 10, 11, 14] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः',     days: [2, 3, 4, 5, 10, 11, 12, 14] },
      { label: 'देव प्रतिष्ठा मुहूर्तः',        days: [2, 3, 11, 12, 13, 14] },
      { label: 'व्यापार प्रारंभ मुहूर्तः',      days: [2, 3, 4, 5, 11, 12] }
    ],
    '2027-01': [
      { label: 'शुभ विवाह मुहूर्तः', days: [15, 20, 24, 30, 31] },
      { label: 'नींव (गृहारंभ) मुहूर्तः', days: [28, 29] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', days: [15, 20, 22, 27, 28] },
      { label: 'देव प्रतिष्ठा मुहूर्तः', days: [15, 20, 28, 29] },
      { label: 'व्यापार प्रारंभ मुहूर्तः', days: [16, 20, 22, 27, 28, 29] }
    ],
    '2027-02': [
      { label: 'शुभ विवाह मुहूर्तः', days: [10, 11, 21, 22, 25] },
      { label: 'नींव (गृहारंभ) मुहूर्तः', days: [8, 18, 19, 22, 25] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', days: [8, 10, 11, 15, 18, 22, 24, 25, 27] },
      { label: 'देव प्रतिष्ठा मुहूर्तः', days: [11, 15, 18, 19, 22, 25] },
      { label: 'व्यापार प्रारंभ मुहूर्तः', days: [8, 11, 12, 18, 19, 22, 25, 26] }
    ],
    '2027-03': [
      { label: 'शुभ विवाह मुहूर्तः', days: [1, 2, 3, 4, 9, 10, 14] },
      { label: 'नींव (गृहारंभ) मुहूर्तः', days: [10, 11] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', days: [10, 11, 15] },
      { label: 'देव प्रतिष्ठा मुहूर्तः', days: [10, 11, 14] },
      { label: 'व्यापार प्रारंभ मुहूर्तः', days: [4, 5, 6, 10, 11, 14] }
    ],
    '2027-04': [
      { label: 'शुभ विवाह मुहूर्तः', days: [18, 21, 23, 25, 26, 28] },
      { label: 'नींव (गृहारंभ) मुहूर्तः', days: [19, 23, 28] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', days: [19] },
      { label: 'देव प्रतिष्ठा मुहूर्तः', days: [18, 19, 23, 28] },
      { label: 'व्यापार प्रारंभ मुहूर्तः', days: [18, 23, 28, 29] }
    ],
    '2027-05': [
      { label: 'शुभ विवाह मुहूर्तः', days: [7, 8, 9, 15, 20, 21, 22, 23, 24, 30] },
      { label: 'नींव (गृहारंभ) मुहूर्तः', days: [12, 17, 21, 26] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', days: [12, 17] },
      { label: 'देव प्रतिष्ठा मुहूर्तः', days: [12, 17, 21, 26, 30] },
      { label: 'व्यापार प्रारंभ मुहूर्तः', days: [3, 8, 9, 12, 17, 26, 28, 31] }
    ],
    '2027-06': [
      { label: 'शुभ विवाह मुहूर्तः', days: [1, 4, 5, 10, 13, 16, 19, 20, 21, 26] },
      { label: 'नींव (गृहारंभ) मुहूर्तः', days: [14, 16, 21] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', days: [14] },
      { label: 'देव प्रतिष्ठा मुहूर्तः', days: [10, 14, 16, 21] },
      { label: 'व्यापार प्रारंभ मुहूर्तः', days: [2, 7, 13, 14, 21, 24, 25, 27] }
    ],
    '2027-07': [
      { label: 'शुभ विवाह मुहूर्तः', days: [7, 9, 12, 14, 15, 16] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', days: [5] },
      { label: 'व्यापार प्रारंभ मुहूर्तः', days: [2, 5, 9, 11, 14, 21, 24, 26, 30] }
    ],
    '2027-08': [
      { label: 'शुभ विवाह मुहूर्तः', days: [], note: 'कोई मुहूर्त नहीं (चातुर्मास)' },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', days: [], note: 'कोई मुहूर्त नहीं (चातुर्मास)' },
      { label: 'व्यापार प्रारंभ मुहूर्तः', days: [6, 8, 11, 15, 22, 27, 29] }
    ],
    '2027-09': [
      { label: 'शुभ विवाह मुहूर्तः', days: [], note: 'कोई मुहूर्त नहीं (चातुर्मास)' },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', days: [], note: 'कोई मुहूर्त नहीं (चातुर्मास)' },
      { label: 'व्यापार प्रारंभ मुहूर्तः', days: [2, 3, 5, 11, 13] }
    ],
    '2027-10': [
      { label: 'शुभ विवाह मुहूर्तः', days: [], note: 'कोई मुहूर्त नहीं (चातुर्मास)' },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', days: [], note: 'कोई मुहूर्त नहीं (चातुर्मास)' },
      { label: 'व्यापार प्रारंभ मुहूर्तः', days: [1, 2, 4, 8, 10, 15, 20, 22, 27] }
    ],
    '2027-11': [
      { label: 'शुभ विवाह मुहूर्तः', days: [11, 15, 22, 23, 24, 28, 29, 30] },
      { label: 'नींव (गृहारंभ) मुहूर्तः', days: [10, 11, 12, 24] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', days: [10, 11, 12] },
      { label: 'व्यापार प्रारंभ मुहूर्तः', days: [1, 5, 8, 10, 12, 18, 24, 26] }
    ],
    '2027-12': [
      { label: 'शुभ विवाह मुहूर्तः', days: [2, 8, 9, 13] },
      { label: 'नींव (गृहारंभ) मुहूर्तः', days: [2, 3, 9] },
      { label: 'जीर्णोद्धार गृह प्रवेश मुहूर्तः', days: [2, 3, 9] },
      { label: 'व्यापार प्रारंभ मुहूर्तः', days: [3, 4, 5, 8, 10] }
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
      const TOP_GAP = 16;                                    // breathing room above the live item
      const from = window.pageYOffset;
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const to = Math.max(0, Math.min(maxY, Math.round(row.getBoundingClientRect().top + from - TOP_GAP)));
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
  function pchLiveByPill(sel) { return function (page) { const pill = page.querySelector(sel + ' .pch-live-pill'); return pill ? pill.closest(sel) : null; }; }
  function pchHoraScrollToLive() { pchScrollToLive('page-hora', function (page) { return page.querySelector('.pch-hora-row.is-live'); }); }
  window.showHoraFull = function showHoraFull() {
    spDetailOpening('page-hora');
    pchHoraResetView();
    pchRenderHoraFull();
    showSecondaryPage('page-hora');
    spDetailOpened();
    pchHoraScrollToLive();
  };
  window.showChoghadiyaFull = function showChoghadiyaFull() {
    spDetailOpening('page-choghadiya');
    pchChoghResetView();
    pchRenderChoghadiyaFull();
    showSecondaryPage('page-choghadiya');
    spDetailOpened();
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
            birthTime: p.birthTime || '12:00'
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
            birthTime: saved.birthTime || '12:00'
          };
        }
      }
    } catch (e) { /* ignore */ }
    return { firstName: '', lastName: '', photo: '', birthDate: '', birthTime: '12:00' };
  }

  function pchSaveProfile(profile) {
    try {
      const prev = pchGetProfile();
      const next = {
        firstName: profile.firstName != null ? profile.firstName : prev.firstName,
        lastName: profile.lastName != null ? profile.lastName : prev.lastName,
        photo: profile.photo != null ? profile.photo : prev.photo,
        birthDate: profile.birthDate != null ? profile.birthDate : prev.birthDate,
        birthTime: profile.birthTime != null ? profile.birthTime : prev.birthTime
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
      const prompt = '<a href="javascript:void(0)" onclick="openProfileModal()" style="color:var(--gold,#B8860B); text-decoration:underline;">जन्म विवरण दर्ज करें</a>';
      chandEl.innerHTML = prompt;
      taraEl.innerHTML = prompt;
      return;
    }

    const house = balamHouse(chandraRashiIdx, idx.rashiIdx);
    const chandGood = isGoodHouse(house);
    chandEl.innerHTML = '<span style="color:' + (chandGood ? '#1E7A4A' : '#B23A2E') + ';">' +
      (chandGood ? 'शुभ' : 'अशुभ') + '</span> (' + house + 'वां भाव)' + (chandTak || '');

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
    pchInitVisibilityWatch();
    if (PCH.lat === null) {
      document.getElementById('pch-content').style.display = 'none';
      pchHideLocationSection();
      pchBootLocation();
    } else {
      pchRunCalculation();
    }
    pchWasVisible = true;
    pchStartTimers();
  };

  // Hides the location section and, if it was open as the popup, closes the popup and unlocks page scrolling.
  function pchHideLocationSection() {
    const sec = document.getElementById('pch-location-section');
    if (sec) { sec.style.display = 'none'; sec.classList.remove('is-popup'); }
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

     Reminder popup:
       Phase A (GPS never succeeded)     -> every new launch
       Phase B (GPS succeeded earlier, now a manual / default place)
                                          -> every 4th launch (counter 1,2,3 silent; 4 shows)
       Current place is GPS               -> never
     A "launch" = one page load of the app (background -> foreground is the same document,
     so it is not counted). The counter is written to localStorage once per load, before the
     popup is shown, so re-renders, resumes and crashes cannot double count it.
     ══════════════════════════════════════════════════════════════════ */
  const PCH_LOC_KEY = 'pch_location_state_v1';
  const PCH_POPUP_EVERY = 4;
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
      manual_location_launch_counter: 0,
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
      const c = parseInt(o.manual_location_launch_counter, 10);
      s.manual_location_launch_counter = c > 0 ? c : 0;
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

  /* ── launch accounting ── */
  let pchLaunchDecision = null, pchInfoShown = false;
  function pchLaunchDecide(permGranted) {
    if (pchLaunchDecision) return pchLaunchDecision;        // one decision per launch, however often this is called
    const s = pchLocRead();
    let show = false, phase = 'A';
    if (s.gps_consent_withdrawn) {
      phase = 'W'; show = false;                            // consent withdrawn: never ask for GPS again unprompted
    } else if (permGranted) {
      phase = 'G'; show = false;                            // permission already granted: never a "please enable GPS" reminder
    } else if (!s.gps_location_successfully_used) {
      phase = 'A'; show = true;                             // GPS never worked yet: every launch
    } else if (s.current_location_source === 'gps') {
      phase = 'GPS';                                        // on GPS: no periodic reminder
      if (s.manual_location_launch_counter) pchLocWrite({ manual_location_launch_counter: 0 });
    } else {
      phase = 'B';
      const n = s.manual_location_launch_counter + 1;       // this launch
      pchLocWrite({ manual_location_launch_counter: n });
      show = n >= PCH_POPUP_EVERY;
    }
    pchLaunchDecision = { show: show, phase: phase };
    return pchLaunchDecision;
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
    if (pchInfoShown || pchTourTimer) return;               // at most once per launch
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
    el.hidden = false;
    el.classList.add('is-tour');
    document.body.style.overflow = 'hidden';
    pchTourPlace();
    // Phase B: the cycle restarts once the popup has actually been shown
    if (pchLaunchDecision && pchLaunchDecision.phase === 'B') pchLocWrite({ manual_location_launch_counter: 0 });
  }
  window.addEventListener('resize', pchTourPlace);
  // OK or Esc: closes the popup only (never asks for GPS). A tap on the blurred area does nothing.
  window.pchCloseInfoPopup = function (stayHere) {
    pchTourCancel();
    const el = document.getElementById('pch-info-popup');
    if (el && !el.hidden) {
      el.hidden = true; el.classList.remove('is-tour', 'is-below'); document.body.style.overflow = '';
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
    let loc = null, gpsDone = false;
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
    const decision = pchLaunchDecide(granted);                // accounted now, before anything can re-render
    if (loc) {
      PCH.lat = loc.lat; PCH.lon = loc.lon; PCH.name = loc.name; PCH.place = loc.name === LM_GPS_NAME ? (loc.place || '') : loc.name; PCH.state = loc.state || '';
      PCH.iana = loc.iana === PCH_IST ? PCH_IST : '';
      PCH.tzOffsetMin = PCH.iana ? 330 : (loc.tz || 330);     // refined by the sun-times fetch for places outside India
      pchBusy.show('sun', (loc.name === LM_GPS_NAME ? 'वर्तमान GPS स्थान' : loc.name) + ' के लिए पंचांग तैयार हो रहा है');
      try { await pchRunCalculation(); } catch (e) { /* the page shows its own error status */ }
    }
    if (decision.show) pchScheduleInfoPopup();                // only after the Panchang is on screen, then after a short wait
    if (autoGps && src !== 'manual' && !gpsDone) {            // permission fine, fix missing or stale: keep trying quietly
      pchGpsPending = true;
      pchGpsFailed = src !== 'gps';                           // a saved GPS fix is a normal view; only a fallback place needs the notice
      if (src === 'gps') pchGpsTry(); else pchGpsRetryArm();
      pchGpsNoticeRefresh();
    }
  }

  /* ── GPS: permission, coordinates, reverse geocoding, time zone ── */
  const PCH_GPS_DENIED_MSG_POPUP = 'GPS location की अनुमति अवरुद्ध है। कृपया अनुमति देने के लिए मोबाइल/ब्राउज़र की सेटिंग्स में जाएं और एप्लिकेशन की GPS location को अनुमति दें। अथवा शहर मैन्युअल रूप से लिखें।';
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
      manual_location_launch_counter: 0                       // back on GPS: the periodic reminder stops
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
    pchLocWrite({ gps_consent_withdrawn: true, last_successful_gps_coordinates: null, current_location_source: m ? 'manual' : 'default', manual_location_launch_counter: 0 });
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
      : 'वर्तमान लोकेशन प्राप्त नहीं हो सकी; पंचांग फिलहाल ' + PCH.name + ' के अनुसार दिखाया जा रहा है। पुनः प्रयास जारी है।';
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
    okBtn.textContent = LM.gpsBusy ? 'स्थान पता किया जा रहा है…' : (LM.gpsSel ? 'हाँ, सटीक पंचांग दिखाएं' : 'OK');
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
  // Remember a manually chosen place. Leaving GPS (or the default) starts a fresh reminder cycle.
  function pchPersistManual(loc) {
    const s = pchLocRead();
    pchGpsRetryStop();                                        // a deliberate manual place beats background GPS retries
    const patch = { current_location_source: 'manual', last_manual_location: { lat: loc.lat, lon: loc.lon, name: loc.name, state: loc.state || '', iana: loc.iana || '' } };
    if (s.current_location_source !== 'manual') patch.manual_location_launch_counter = 0;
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
  const MONTH_NAMES_HI = ['जनवरी','फरवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितम्बर','अक्टूबर','नवम्बर','दिसम्बर'];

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
    'आश्विन|कृष्ण|11': 'इन्दिरा एकादशी',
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
    'कार्तिक|शुक्ल|1': ['अन्नकूट', 'बलि प्रतिपदा', 'गुजराती नव वर्ष', 'जैन नववर्ष (वीर निर्वाण संवत {VNS})'],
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
    'माघ|शुक्ल|7': ['रथ सप्तमी', 'नर्मदा जयंती'],
    'माघ|शुक्ल|8': ['भीष्म अष्टमी'],
    'माघ|शुक्ल|15': ['गुरु रविदास जयंती', 'बाणेश्वर मेला (डूंगरपुर, राजस्थान)'],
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
    'चैत्र|शुक्ल|9': ['स्वामी नारायण जयंती'],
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
    'भाद्रपद|शुक्ल|8': ['राधा अष्टमी', 'महालक्ष्मी व्रत प्रारंभ'],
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
    PCH_R({ id: 'HOLIKA', name: 'होलिका दहन', masa: 'फाल्गुन', paksha: 'शुक्ल', tithi: 15, basis: 'pradosh', kaal: 'प्रदोष काल', vyapti: 'पूर्णिमा प्रदोष में', dosha: 'भद्रा — दहन भद्रा-मुख में नहीं', special: 'भद्रा पूँछ / भद्रा समाप्ति के बाद दहन; आधार तिथि भद्रा से नहीं बदलती', select: 'अधिक प्रदोष-व्याप्ति', puja: 'pchHolikaBhadraShift' }),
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
    PCH_R({ id: 'काली-चौदस', sep: true, name: 'काली चौदस', masa: 'कार्तिक', paksha: 'कृष्ण', tithi: 14, basis: 'nishita', kaal: 'महा-निशीथ काल', vyapti: 'चतुर्दशी मध्यरात्रि में', special: 'नरक चतुर्दशी / रूप चौदस से अलग; हनुमान पूजा इसी रात', select: 'अधिक निशीथ-व्याप्ति', pri: 1, puja: 'निशीथ ±24 मिनट' }),
    PCH_R({ id: 'कालभैरव', sep: true, name: 'कालभैरव जयंती', masa: 'मार्गशीर्ष', paksha: 'कृष्ण', tithi: 8, basis: 'pradosh', kaal: 'प्रदोष काल', vyapti: 'अष्टमी प्रदोष में', select: 'दोनों दिन प्रदोष में अष्टमी हो तो पहला दिन', pri: 0, puja: 'प्रदोष ∩ तिथि', firstTouch: true }),
    PCH_R({ id: 'शरद-कोजागरी', sep: true, name: 'शरद पूर्णिमा, कोजागरी पूजा', masa: 'आश्विन', paksha: 'शुक्ल', tithi: 15, basis: 'nishita', kaal: 'निशीथ काल (रात्रि)', vyapti: 'पूर्णिमा मध्यरात्रि में (कोजागर व्रत / खीर चाँदनी में)', special: 'वाल्मीकि जयंती / आश्विन पूर्णिमा (स्नान-दान) अलग — सूर्योदय आधारित, इसलिए अगले दिन भी हो सकती है', select: 'अधिक निशीथ-व्याप्ति', pri: 0, puja: 'निशीथ ±24 मिनट' }),
    PCH_R({ id: 'सर्वपितृ', sep: true, name: 'सर्व पितृ अमावस्या, महालया अमावस्या, बतुकम्मा प्रारंभ (तेलंगाना)', masa: 'आश्विन', paksha: 'कृष्ण', tithi: 15, basis: 'aparahna', kaal: 'अपराह्न काल (श्राद्ध)', vyapti: 'अमावस्या अपराह्न में', special: 'श्राद्ध: कुतुप / रौहिण मुहूर्त → अपराह्न', select: 'अधिक अपराह्न-व्याप्ति', pri: 0, puja: 'अपराह्न ∩ तिथि' }),
    PCH_R({ id: 'दर्श', sep: true, name: 'दर्श अमावस्या', masa: '*', paksha: 'कृष्ण', tithi: 15, basis: 'aparahna', kaal: 'अपराह्न काल (पितृ तर्पण)', vyapti: 'अमावस्या अपराह्न में', special: 'सूर्योदय-अमावस्या (स्नान/दान) से अलग दिन हो सकता है; दीपावली-अमावस्या अलग नियम से', select: 'अधिक अपराह्न-व्याप्ति', pri: 2, puja: 'अपराह्न ∩ तिथि', exclude: function (st) { return !!VRAT_TYOHAR_MAP[st.masa + '|कृष्ण|15']; } }),
    // ── generic rule records (parameters used by the engine; not day-pickers) ─────────────────────────
    PCH_R({ id: 'EKADASHI', generic: true, name: 'एकादशी (सभी)', masa: '*', paksha: '*', tithi: 11, basis: 'udaya', kaal: 'सूर्योदय', vyapti: 'एकादशी सूर्योदय पर (स्मार्त: दोनों दिन हो तो पहला दिन)',
      dosha: 'दशमी वेध — अरुणोदय (सूर्योदय से 96 मिनट पहले) पर दशमी हो तो केवल सूचना; आधार तिथि नहीं बदलती',
      parana: 'अगले दिन सूर्योदय के बाद, द्वादशी में, हरि वासर (द्वादशी का पहला चौथाई) समाप्त होने पर; प्रातःकाल (दिन का पहला 1/5) में, न मिले तो मध्याह्न से पहले',
      params: { arunodayaMin: 96, hariVasaraFrac: 0.25, pratahFrac: 0.2, madhyahnaFrac: 0.4 } }),
    PCH_R({ id: 'PRADOSH_VRAT', generic: true, name: 'प्रदोष व्रत', masa: '*', paksha: '*', tithi: 13, basis: 'pradosh', kaal: 'प्रदोष काल', vyapti: 'त्रयोदशी प्रदोष में', puja: 'प्रदोष ∩ तिथि' }),
    PCH_R({ id: 'SANKASHTI', generic: true, name: 'संकष्टी चतुर्थी', masa: '*', paksha: 'कृष्ण', tithi: 4, basis: 'moonrise', kaal: 'चंद्रोदय', vyapti: 'चतुर्थी चंद्रोदय पर', puja: 'चंद्रोदय क्षण' }),
    PCH_R({ id: 'VINAYAKA', generic: true, name: 'विनायक चतुर्थी', masa: '*', paksha: 'शुक्ल', tithi: 4, basis: 'madhyahna', kaal: 'मध्याह्न काल', vyapti: 'चतुर्थी मध्याह्न में', puja: 'मध्याह्न ∩ तिथि' }),
    PCH_R({ id: 'SARASWATI_AVAHAN', generic: true, name: 'सरस्वती आवाहन (मूल नक्षत्र)', masa: 'आश्विन', paksha: 'शुक्ल', tithi: 0, basis: 'aparahna', kaal: 'अपराह्न काल', vyapti: 'आश्विन शुक्ल प्रतिपदा–दशमी में, अपराह्न पर मूल नक्षत्र', nakshatra: 'मूल', special: 'नक्षत्र-आधारित: आवाहन मूल, पूजा पूर्वाषाढ़ा (अगला दिन)', select: 'अपराह्न पर नक्षत्र वाला पहला दिन', puja: 'नक्षत्र का आरंभ–अंत' })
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
    ['धनु', 'धनु संक्रांति'], ['मकर', 'मकर संक्रांति (पोंगल, उत्तरायण, माघ बिहू), गंगासागर मेला'], ['कुम्भ', 'कुंभ संक्रांति'], ['मीन', 'मीन संक्रांति']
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
    if (tithiNum === 11 && !base) out.push('एकादशी (गयारस) व्रत');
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
          if (key === 'भाद्रपद|कृष्ण|8') { const dd = best.d + 1; pushIf({ d: dd, score: 1, key: key + '@दही-हांडी', label: 'दही हांडी', snap: snapOnDay(dd), pri: 1 }); }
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
      note = ok ? 'SGPC नानकशाही जन्तरी के अनुसार।' : 'Provisional — इस वर्ष की SGPC जन्तरी से सत्यापन बाकी है; 14 मार्च (1 चेत) का मानक नानकशाही नियम लिया गया है।';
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
    { key: 'बाणेश्वर मेला', title: 'बाणेश्वर मेला', place: 'बाणेश्वर धाम, डूंगरपुर (राजस्थान) — सोम, माही व जाखम नदियों का संगम', note: 'माघ शुक्ल एकादशी से माघ पूर्णिमा तक; पूर्णिमा मुख्य दिन है। भील व अन्य आदिवासी समुदायों का सबसे बड़ा मेला, संगम स्नान और बाणेश्वर महादेव की पूजा।' },
    { key: 'खाटू श्याम', title: 'खाटू श्याम लक्खी मेला', place: 'खाटू, सीकर (राजस्थान)', note: 'फाल्गुन शुक्ल पक्ष में कई दिन चलता है; एकादशी मुख्य दिन है। श्रद्धालु निशान लेकर पैदल यात्रा करते हैं और बाबा श्याम के दर्शन करते हैं।' },
    { key: 'रामदेवरा मेला', title: 'रामदेवरा मेला', place: 'रामदेवरा (रुणिचा), जैसलमेर (राजस्थान)', note: 'भाद्रपद शुक्ल द्वितीया (बाबा रामदेव जयंती) से एकादशी तक। बाबा रामदेव की समाधि के दर्शन के लिए लाखों पदयात्री आते हैं; सभी समुदायों में पूजनीय लोकदेवता।' },
    { key: 'तेजा दशमी', title: 'तेजा दशमी', place: 'राजस्थान (मुख्य मेले: खरनाल व परबतसर, नागौर)', note: 'लोकदेवता वीर तेजाजी की पूजा का दिन। गाँव-गाँव तेजाजी के थान पर मेले लगते हैं; सर्पदंश से रक्षा की मान्यता है।' },
    { key: 'कैला देवी', title: 'कैला देवी लक्खी मेला', place: 'कैला देवी मंदिर, करौली (राजस्थान)', note: 'चैत्र नवरात्रि में लगने वाला बड़ा मेला; अष्टमी मुख्य दिन है। श्रद्धालु दूर-दूर से पैदल आते हैं और लांगुरिया गीत गाए जाते हैं।' },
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
    const meta = ((pchNewYearDetails(ev) || '') + pchEventDetails(ev)) || null;
    return '<div class="vrat-item' + (meta ? ' vrat-has-meta' : '') + '"' + (meta ? ' tabindex="0" role="button" aria-expanded="false"' : '') + '>'
      + '<div class="vrat-date-badge"><span class="vrat-date-num">' + dayNum + '</span><span class="vrat-date-mon">' + monthShort + '</span></div>'
      + '<div class="vrat-info"><div class="vrat-head"><div class="vrat-name">' + ev.label + pchEvTag(ev) + '</div>'
      + '<div class="vrat-sub">' + weekday + ' · ' + ev.masa + ' ' + ev.paksha + ' पक्ष' + (ev.tithi ? ' · ' + ev.tithi : '') + '</div></div>' + (noWin === true ? '' : pchVratTithiHTML(ev) + pchVratWinHTML(ev)) + (meta ? '<div class="vrat-more" aria-hidden="true"><span class="vm-show">विवरण देखें ▾</span><span class="vm-hide">विवरण छिपाएँ ▴</span></div>' + meta : '') + '</div>'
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
    const events = pchVratMonthEvents(y, m);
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
    const t = pchCalToday();
    pchVratMon.y = t.y; pchVratMon.m = t.m;     // always open on the current month
    pchVratBindSwipe();
    spDetailOpening('page-vrattyohar');
    pchRenderVratTyoharFull();
    showSecondaryPage('page-vrattyohar');
    spDetailOpened();
    pchScrollToLive('page-vrattyohar', pchLiveByPill('.vrat-item'));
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
  // Official India Post 2026 holiday list (as published on
  // indiapost.gov.in/holidays-list) — used verbatim, in preference to
  // any computed/approximate date, for the 'post' category.
  const HOL_INDIAPOST_2026 = [
    { y: 2026, m: 1,  d: 26, name: 'गणतंत्र दिवस' },
    { y: 2026, m: 3,  d: 31, name: 'महावीर जयंती' },
    { y: 2026, m: 4,  d: 3,  name: 'गुड फ्राइडे' },
    { y: 2026, m: 5,  d: 1,  name: 'बुद्ध पूर्णिमा' },
    { y: 2026, m: 8,  d: 15, name: 'स्वतंत्रता दिवस' },
    { y: 2026, m: 10, d: 2,  name: 'गांधी जयंती' },
    { y: 2026, m: 10, d: 20, name: 'दशहरा (विजयादशमी)' },
    { y: 2026, m: 11, d: 8,  name: 'दीपावली' },
    { y: 2026, m: 11, d: 24, name: 'गुरु नानक जयंती' },
    { y: 2026, m: 12, d: 25, name: 'क्रिसमस' }
  ];

  // Islamic-calendar gazetted holidays for 2026 — moon-sighting based, so
  // given as fixed published dates (per DoPT central-government gazetted
  // holiday circular OM No.12/2/2023-JCA and the RBI/India Post 2026
  // calendars) rather than computed, same as India Post's own list above.
  // These are compulsory central gazetted holidays and standard bank
  // holidays, and were previously missing from every category except
  // 'post' — corrected here.
  const HOL_ISLAMIC_2026 = [
    { y: 2026, m: 3,  d: 21, name: 'ईद-उल-फितर', cats: ['state'] },
    { y: 2026, m: 5,  d: 27, name: 'ईद-उल-जुहा (बकरीद)', cats: ['state'] },
    { y: 2026, m: 6,  d: 26, name: 'मुहर्रम', cats: ['state'] },
    { y: 2026, m: 8,  d: 26, name: 'ईद-ए-मिलाद (पैगंबर मोहम्मद जन्मदिवस)', cats: ['state'] }
  ];

  // 2027 — dates per DoPT holiday list for 2027 (OM dated
  // 16.07.2026). India Post follows the 14 compulsory central holidays.
  // Eid-ul-Fitr depends on moon sighting and may shift by a day.
  // Extended to the full year 2027 (DoPT central-government holiday list for 2027). The
  // moon-sighting holidays (Islamic list below) may shift by a day.
  const HOL_INDIAPOST_2027 = [
    { y: 2027, m: 1,  d: 26, name: 'गणतंत्र दिवस' },
    { y: 2027, m: 3,  d: 26, name: 'गुड फ्राइडे' },
    { y: 2027, m: 4,  d: 19, name: 'महावीर जयंती' },
    { y: 2027, m: 5,  d: 20, name: 'बुद्ध पूर्णिमा' },
    { y: 2027, m: 8,  d: 15, name: 'स्वतंत्रता दिवस' },
    { y: 2027, m: 10, d: 2,  name: 'गांधी जयंती' },
    { y: 2027, m: 10, d: 10, name: 'दशहरा (विजयादशमी)' },
    { y: 2027, m: 10, d: 29, name: 'दीपावली' },
    { y: 2027, m: 11, d: 14, name: 'गुरु नानक जयंती' },
    { y: 2027, m: 12, d: 25, name: 'क्रिसमस' }
  ];
  const HOL_ISLAMIC_2027 = [
    { y: 2027, m: 3, d: 10, name: 'ईद-उल-फितर', cats: ['state'] },
    { y: 2027, m: 5, d: 17, name: 'ईद-उल-जुहा (बकरीद)', cats: ['state'] },
    { y: 2027, m: 6, d: 15, name: 'मुहर्रम', cats: ['state'] },
    { y: 2027, m: 8, d: 15, name: 'ईद-ए-मिलाद (पैगंबर मोहम्मद जन्मदिवस)', cats: ['state'] }
  ];

  const HOL_CAT_LABEL = { central: 'केंद्र सरकार', state: 'राज्य सरकार', bank: 'बैंक', post: 'भारतीय डाक', cbse: 'CBSE Schools', edu: 'RBSE Schools', hc: 'उच्च न्यायालय', cc: 'जिला न्यायालय' };
  const HOL_CAT_ORDER = ['central', 'state', 'bank', 'post', 'cbse', 'edu', 'hc', 'cc'];

  // Fixed (solar-calendar) dates — reliable every year
  // Regional groupings used by the `states` whitelist below (2-letter
  // codes match HOL_STATE_CODE_MAP). A rule with no `states` field applies
  // nationwide; a rule WITH `states` only applies for a user located in
  // one of those states/UTs — this is what makes the list location-aware
  // instead of showing the same "state government holiday" chip to every
  // user regardless of where they are.
  const HOL_REGION_MAHA_GOA = ['MH', 'GA'];
  const HOL_REGION_HINDI_BELT = ['UP', 'UK', 'HR', 'PB', 'HP', 'DL', 'RJ', 'BR', 'JH', 'MP', 'CG'];
  const HOL_REGION_NORTHEAST = ['MZ', 'NL', 'TR', 'ML', 'SK', 'MN', 'AR', 'AS'];

  const HOL_FIXED = [
    // New Year's Day is NOT a uniform RBI bank holiday nationwide — it is
    // notified under the Negotiable Instruments Act only in specific
    // states/UTs (chiefly the Northeast). Gated by `states`; if you're
    // outside this list, treat this as "not officially confirmed" rather
    // than absent, since exact NI-Act notifications can shift year to
    // year — check the local RBI circular if it matters.
    { m: 1, d: 1,  name: 'नववर्ष', cats: ['bank'], states: HOL_REGION_NORTHEAST },
    { m: 1, d: 14, solar: 'मकर', name: 'मकर संक्रांति', cats: ['state', 'bank'], states: ['GJ', 'MH', 'KA', 'AP', 'TG', 'WB', 'OD', 'MP', 'CG'] },
    { m: 1, d: 14, solar: 'मकर', name: 'पोंगल', cats: ['state', 'bank'], states: ['TN'] },
    { m: 1, d: 14, name: 'माघ बिहू', cats: ['state', 'bank'], states: ['AS'] },
    { m: 1, d: 26, name: 'गणतंत्र दिवस', cats: ['state'] },
    { m: 2, d: 19, name: 'छत्रपति शिवाजी महाराज जयंती', cats: ['state', 'bank'], states: ['MH'] },
    { m: 4, d: 13, name: 'बैसाखी', cats: ['state', 'bank'], states: ['PB', 'HR', 'CH'] },
    { m: 4, d: 14, name: 'डॉ. भीमराव अम्बेडकर जयंती', cats: ['state'] },
    { m: 5, d: 1,  name: 'महाराष्ट्र दिवस', cats: ['state', 'bank'], states: ['MH'] },
    { m: 8, d: 15, name: 'स्वतंत्रता दिवस', cats: ['state'] },
    { m: 10, d: 2, name: 'गांधी जयंती', cats: ['state'] },
    { m: 12, d: 25, name: 'क्रिसमस', cats: ['state'] }
  ];

  // Year-specific state/regional lunar festivals whose date isn't derived
  // from the Vrat/Tyohar scan (different masa-naming convention per
  // region). Same pattern as HOL_INDIAPOST_2026 / HOL_ISLAMIC_2026 above.
  const HOL_STATE_LUNAR_2026 = [
    { y: 2026, m: 3, d: 19, name: 'गुड़ी पाड़वा', cats: ['state', 'bank'], states: ['MH'] },
    { y: 2026, m: 3, d: 19, name: 'उगादी', cats: ['state', 'bank'], states: ['KA', 'AP', 'TG'] }
  ];

  // Rajasthan state-government holiday list (official dates). For a Rajasthan location this list is
  // the ONLY source of the 'state' category — the computed/generic state entries are dropped (see
  // pchBuildPublicHolidays). Names match the generic ones so they merge with central/bank chips.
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
    { y: 2027, m: 3,  d: 10, name: 'ईद-उल-फितर' },
    { y: 2027, m: 3,  d: 22, name: 'होली' },
    { y: 2027, m: 3,  d: 23, name: 'होली' },
    { y: 2027, m: 3,  d: 26, name: 'गुड फ्राइडे' },
    { y: 2027, m: 4,  d: 14, name: 'डॉ. भीमराव अम्बेडकर जयंती' },
    { y: 2027, m: 4,  d: 15, name: 'राम नवमी' },
    { y: 2027, m: 4,  d: 19, name: 'महावीर जयंती' },
    { y: 2027, m: 5,  d: 17, name: 'ईद-उल-जुहा (बकरीद)' },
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
    [2027, 3, 10, 'ईद-उल-फितर'],
    [2027, 3, 21, 'होली'],
    [2027, 3, 22, 'होली'],
    [2027, 3, 26, 'गुड फ्राइडे'],
    [2027, 4, 14, 'डॉ. भीमराव अम्बेडकर जयंती'],
    [2027, 4, 15, 'राम नवमी'],
    [2027, 4, 19, 'महावीर जयंती'],
    [2027, 5, 17, 'ईद-उल-जुहा (बकरीद)'],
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
    [2027, 3, 10, 'ईद-उल-फितर'],
    [2027, 3, 22, 'होली'],
    [2027, 3, 23, 'होली'],
    [2027, 3, 26, 'गुड फ्राइडे'],
    [2027, 4, 8, 'चेटीचंड'],
    [2027, 4, 14, 'डॉ. भीमराव अम्बेडकर जयंती'],
    [2027, 4, 15, 'राम नवमी'],
    [2027, 4, 19, 'महावीर जयंती'],
    [2027, 5, 17, 'ईद-उल-जुहा (बकरीद)'],
    [2027, 6, 7, 'महाराणा प्रताप जयंती'],
    [2027, 6, 16, 'मुहर्रम'],
    [2027, 8, 9, 'विश्व आदिवासी दिवस'],
    [2027, 8, 15, 'स्वतंत्रता दिवस'],
    [2027, 8, 15, 'ईद-ए-मिलाद (पैगंबर मोहम्मद जन्मदिवस)'],
    [2027, 8, 17, 'रक्षाबंधन'],
    [2027, 8, 25, 'जन्माष्टमी'],
    [2027, 9, 10, 'रामदेव जयंती व तेजा दशमी'],
    [2027, 10, 1, 'स्थापना नवरात्र'],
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
    [2027, 3, 10, 'ईद-उल-फितर'],
    [2027, 3, 22, 'होलिका दहन'],
    [2027, 3, 23, 'होली'],
    [2027, 3, 26, 'गुड फ्राइडे'],
    [2027, 4, 8, 'चेटीचंड'],
    [2027, 4, 14, 'डॉ. भीमराव अम्बेडकर जयंती'],
    [2027, 4, 15, 'राम नवमी'],
    [2027, 4, 19, 'महावीर जयंती'],
    [2027, 5, 17, 'ईद-उल-जुहा (बकरीद)'],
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
    [2027, 3, 10, 'ईद-उल-फितर'],
    [2027, 3, 22, 'होलिका दहन'],
    [2027, 3, 23, 'होली'],
    [2027, 3, 26, 'गुड फ्राइडे'],
    [2027, 4, 8, 'चेटीचंड'],
    [2027, 4, 11, 'महात्मा ज्योतिबा फुले जयंती'],
    [2027, 4, 14, 'डॉ. भीमराव अम्बेडकर जयंती'],
    [2027, 4, 15, 'राम नवमी'],
    [2027, 4, 19, 'महावीर जयंती'],
    [2027, 5, 8, 'महर्षि परशुराम जयंती'],
    [2027, 5, 17, 'ईद-उल-जुहा (बकरीद)'],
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
  const HOL_BANK = [
    [2026, 11, 24, 'गुरु नानक जयंती'],
    [2026, 12, 25, 'क्रिसमस'],
    [2027, 1, 26, 'गणतंत्र दिवस'],
    [2027, 3, 10, 'ईद-उल-फितर'],
    [2027, 3, 23, 'होली'],
    [2027, 3, 26, 'गुड फ्राइडे'],
    [2027, 4, 1, 'बैंक खातों का वार्षिक समापन (जनता के लिए लेन-देन बंद)'],
    [2027, 4, 15, 'राम नवमी'],
    [2027, 4, 19, 'महावीर जयंती'],
    [2027, 5, 17, 'ईद-उल-जुहा (बकरीद)'],
    [2027, 5, 20, 'बुद्ध पूर्णिमा'],
    [2027, 6, 16, 'मुहर्रम'],
    [2027, 8, 15, 'स्वतंत्रता दिवस'],
    [2027, 8, 25, 'जन्माष्टमी'],
    [2027, 10, 2, 'गांधी जयंती'],
    [2027, 10, 9, 'दशहरा (विजयादशमी)'],
    [2027, 10, 29, 'दीपावली'],
    [2027, 11, 14, 'गुरु नानक जयंती'],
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

  // Central Government offices in Rajasthan (CGEWCC Jaipur, DoPT 2027 order), Nov 2026 – Dec 2027.
  // Source of the 'central' category — generic/computed entries no longer carry 'central'.
  // Gazetted holidays only (they mark the date red in the calendar). Restricted/optional holidays are intentionally not listed.
  // Moon-sighting dates (Eid, Bakrid, Muharram) may shift by a day.
  const HOL_CENTRAL = [
    [2026, 11, 8, 'दीपावली'],
    [2026, 11, 24, 'गुरु नानक जयंती'],
    [2026, 12, 25, 'क्रिसमस'],
    [2027, 1, 26, 'गणतंत्र दिवस'],
    [2027, 3, 10, 'ईद-उल-फितर'],
    [2027, 3, 23, 'होली'],
    [2027, 3, 26, 'गुड फ्राइडे'],
    [2027, 4, 15, 'राम नवमी'],
    [2027, 4, 19, 'महावीर जयंती'],
    [2027, 5, 17, 'ईद-उल-जुहा (बकरीद)'],
    [2027, 5, 20, 'बुद्ध पूर्णिमा'],
    [2027, 6, 16, 'मुहर्रम'],
    [2027, 8, 15, 'स्वतंत्रता दिवस'],
    [2027, 8, 15, 'ईद-ए-मिलाद (पैगंबर मोहम्मद जन्मदिवस)'],
    [2027, 8, 25, 'जन्माष्टमी'],
    [2027, 10, 2, 'गांधी जयंती'],
    [2027, 10, 9, 'दशहरा (विजयादशमी)'],
    [2027, 10, 29, 'दीपावली'],
    [2027, 11, 14, 'गुरु नानक जयंती'],
    [2027, 12, 25, 'क्रिसमस']
  ];

  // Lunar/Hindu-calendar holidays, matched off the already-computed
  // Vrat/Tyohar events by label text (and masa/paksha where the label
  // is a generic one reused across months, e.g. "पूर्णिमा व्रत").
  // `states`, where present, restricts the rule the same way as in
  // HOL_FIXED above.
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

  // Gauss/Meeus algorithm — exact Gregorian-calendar Easter Sunday date; Good Friday = Easter − 2 days
  function pchGoodFriday(year) {
    const a = year % 19, b = Math.floor(year / 100), c = year % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    const easter = new Date(Date.UTC(year, month - 1, day));
    easter.setUTCDate(easter.getUTCDate() - 2);
    return easter;
  }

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

    const isRJ = pchStateCode(PCH.state) === 'RJ';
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
    function addEvent(dateUTCms, name, cats, fromRJList, vratLabel) {
      if (dateUTCms < todayUTC || dateUTCms > cutoffUTC) return;
      if (calcMode && name === 'दीपावली अवकाश') return; // Diwali vacation spans are shown in the Holiday list only, not in the calendar
      if (calcMode && !vratLabel && computedLunar.some(c => c.name === name && Math.abs(c.ms - dateUTCms) === 86400000)) return;
      if (isRJ && !fromRJList) { cats = cats.filter(c => c !== 'state'); if (!cats.length) return; }
      const dObj = new Date(dateUTCms);
      const key = dObj.getUTCFullYear() + '-' + dObj.getUTCMonth() + '-' + dObj.getUTCDate(); // ONE row per date
      if (!merged[key]) merged[key] = { dateObj: dObj, name: name, cats: new Set(), entries: [], ruleLabels: [] };
      cats.forEach(c => merged[key].cats.add(c));
      merged[key].entries.push({ name: name, ncats: cats.length, cats: cats.slice() });
      if (vratLabel) merged[key].ruleLabels.push(vratLabel);
    }

    // Fixed-date holidays across every year touched by the window
    const yearsSpan = [y, y + 1];
    yearsSpan.forEach(yr => {
      HOL_FIXED.forEach(h => {
        if (!pchStateAllowed(h)) return;
        if (h.solar) {
          // Sankranti-linked (मकर संक्रांति / पोंगल): follow the computed
          // observance day instead of a fixed 14 Jan (2027 -> 15 Jan).
          const jdS = pchFindSankrantiJD(yr, h.solar);
          if (jdS !== null) { const o = pchSankrantiObservedDay(jdS, h.solar, tz); addEvent(Date.UTC(o.y, o.m, o.d), h.name, h.cats); return; }
        }
        addEvent(Date.UTC(yr, h.m - 1, h.d), h.name, h.cats);
      });
      addEvent(pchGoodFriday(yr).getTime(), 'गुड फ्राइडे', ['state']);
    });

    // India Post — official published dates take precedence for the 'post' category
    HOL_INDIAPOST_2026.concat(HOL_INDIAPOST_2027).forEach(h => addEvent(Date.UTC(h.y, h.m - 1, h.d), h.name, ['post']));

    // Islamic-calendar gazetted holidays (Eid-ul-Fitr, Bakrid, Muharram,
    // Eid-e-Milad) — central/state/bank/education/court categories.
    // Also add 'post' so these merge with the India Post entries above
    // instead of appearing as a duplicate second entry on the same date.
    HOL_ISLAMIC_2026.concat(HOL_ISLAMIC_2027).forEach(h => addEvent(Date.UTC(h.y, h.m - 1, h.d), h.name, h.cats.concat('post')));

    // State-specific solar/lunar festivals not covered by the Vrat scan
    HOL_STATE_LUNAR_2026.forEach(h => { if (pchStateAllowed(h)) addEvent(Date.UTC(h.y, h.m - 1, h.d), h.name, h.cats); });

    // Rajasthan: official state-government list is the only source of the 'state' category
    if (isRJ) HOL_RAJASTHAN.forEach(h => addEvent(Date.UTC(h.y, h.m - 1, h.d), h.name, ['state'], true));

    // District / Civil courts — official list only ('cc' category)
    HOL_CIVILCOURT.forEach(h => addEvent(Date.UTC(h[0], h[1] - 1, h[2]), h[3], ['cc']));
    HOL_CIVILCOURT_RANGES.forEach(r => { for (let dd = r[2]; dd <= r[3]; dd++) addEvent(Date.UTC(r[0], r[1] - 1, dd), r[4], ['cc']); });

    // Rajasthan High Court — official list only ('hc' category)
    HOL_HIGHCOURT.forEach(h => addEvent(Date.UTC(h[0], h[1] - 1, h[2]), h[3], ['hc']));
    HOL_HIGHCOURT_RANGES.forEach(r => { for (let dd = r[2]; dd <= r[3]; dd++) addEvent(Date.UTC(r[0], r[1] - 1, dd), r[4], ['hc']); });

    // CBSE / Kendriya Vidyalaya — official list only ('cbse' category)
    HOL_CBSE.forEach(h => addEvent(Date.UTC(h[0], h[1] - 1, h[2]), h[3], ['cbse']));
    HOL_CBSE_RANGES.forEach(r => { for (let dd = r[2]; dd <= r[3]; dd++) addEvent(Date.UTC(r[0], r[1] - 1, dd), r[4], ['cbse']); });

    // Rajasthan Education Department (Shivira Panchang) — official list only ('edu' category)
    HOL_EDU.forEach(h => addEvent(Date.UTC(h[0], h[1] - 1, h[2]), h[3], ['edu']));
    HOL_EDU_RANGES.forEach(r => { for (let dd = r[2]; dd <= r[3]; dd++) addEvent(Date.UTC(r[0], r[1] - 1, dd), r[4], ['edu']); });

    // Banks — published list for the nationwide 'bank' category
    HOL_BANK.forEach(h => addEvent(Date.UTC(h[0], h[1] - 1, h[2]), h[3], ['bank']));

    // Central Government offices (Rajasthan) — published list for the 'central' category
    HOL_CENTRAL.forEach(h => addEvent(Date.UTC(h[0], h[1] - 1, h[2]), h[3], ['central']));

    // Lunar holidays derived from the already-computed Vrat/Tyohar scan
    pchHolVaishnavJanm = {};
    (vratEvents || PCH_VRAT_EVENTS || []).forEach(ev => { if (ev.label.indexOf('वैष्णव श्री कृष्ण जन्माष्टमी') !== -1) pchHolVaishnavJanm[+ev.dateObj] = true; });
    (vratEvents || PCH_VRAT_EVENTS || []).forEach(ev => {
      for (let i = 0; i < HOL_LUNAR_RULES.length; i++) {
        const rule = HOL_LUNAR_RULES[i];
        if (rule.test(ev) && pchStateAllowed(rule)) {
          const ms = Date.UTC(ev.dateObj.getUTCFullYear(), ev.dateObj.getUTCMonth(), ev.dateObj.getUTCDate());
          // The published lists above are authoritative: if one already declares this same holiday on the day
          // before/after the computed (udaya-tithi) day, don't add a second date for it (e.g. Govardhan Puja 9 vs 10 Nov).
          const nearListed = !calcMode && [-1, 1].some(off => {
            const dd = new Date(ms + off * 86400000), m0 = merged[dd.getUTCFullYear() + '-' + dd.getUTCMonth() + '-' + dd.getUTCDate()];
            return !!m0 && m0.entries.some(e => e.name === rule.name);
          });
          if (!nearListed) addEvent(ms, rule.name, rule.cats, false, ev.label);
        }
      }
    });

    // One row per date. Title = the Panchang's own Vrat/Tyohar title for that day; the chips list every body
    // (court, bank, school board…) that declared a holiday, whatever name it used for it.
    const vr = vratEvents || PCH_VRAT_EVENTS || [];
    const vrByDate = {};
    vr.forEach(ev => {
      const dd = ev.dateObj, k = dd.getUTCFullYear() + '-' + dd.getUTCMonth() + '-' + dd.getUTCDate();
      (vrByDate[k] = vrByDate[k] || []).push(ev.label);
    });
    const HOL_STOP = { 'अवकाश': 1, 'जयंती': 1, 'दिवस': 1, 'पूजा': 1, 'व्रत': 1, 'अनुमानित': 1, 'शनिवार': 1, 'रविवार': 1, 'साप्ताहिक': 1,
      'द्वितीय': 1, 'चतुर्थ': 1, 'प्रथम': 1, 'शीतकालीन': 1, 'प्रतिबंधित': 1, 'मध्यावधि': 1, 'उत्सव': 1, 'नहीं': 1, 'शरदकालीन': 1 };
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
          return sb - sa || b.ncats - a.ncats;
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

  function pchHolidayChipsHTML(catsSet) {
    return HOL_CAT_ORDER.filter(c => catsSet.has(c)).map(c => '<span class="hol-chip">' + HOL_CAT_LABEL[c] + '</span>').join('');
  }

  // Title shown in the holiday list: the row's title, then ", द्वितीय शनिवार" when a 2nd/4th Saturday holiday falls on the same date
  function pchHolidayTitle(ev) {
    return ev.name + (ev.satNotes || []).map(n => ', ' + n.name).join('');
  }

  function pchHolidayItemHTML(ev) {
    const dObj = ev.dateObj;
    const dayNum = dObj.getUTCDate();
    const monthShort = MONTH_NAMES_HI[dObj.getUTCMonth()].slice(0, 3);
    return '<div class="hol-item">'
      + '<div class="hol-date-badge"><span class="vrat-date-num">' + dayNum + '</span><span class="vrat-date-mon">' + monthShort + '</span></div>'
      + '<div class="hol-info"><div class="hol-name">' + pchHolidayTitle(ev) + pchEvTag(ev) + '</div><div class="hol-chips">' + pchHolidayChipsHTML(ev.cats) + '</div></div>'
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
    const upcoming = PCH_HOLIDAY_EVENTS.slice(0, 3);
    listEl.innerHTML = upcoming.length
      ? upcoming.map(pchHolidayItemHTML).join('')
      : '<div style="padding:10px 2px; color:var(--ink-soft); font-size:13px;">कोई आगामी अवकाश नहीं मिला।</div>';
  };

  let pchHolFilter = 'all';

  // Full holiday list: one calendar month at a time (current month first), same bounds as the calendar.
  const pchHolMon = { y: 0, m: 0, swipeBound: false };

  function pchRenderHolidaysFull(dir) {
    const y = pchHolMon.y, m = pchHolMon.m;
    const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const events = pchBuildPublicHolidays(dim - 1, { y: y, m: m, d: 1 }, pchVratMonthEvents(y, m));

    const titleEl = document.getElementById('hol-month-title');
    if (titleEl) titleEl.textContent = MONTH_NAMES_HI[m] + ' ' + y;
    const prevB = document.getElementById('hol-month-prev'), nextB = document.getElementById('hol-month-next');
    if (prevB) prevB.disabled = Date.UTC(y, m, 1) <= pchCalMinUTC();
    if (nextB) nextB.disabled = Date.UTC(y, m + 1, 1) > pchCalMaxUTC();

    // Filter chips row
    const filterRow = document.getElementById('hol-filter-row');
    if (filterRow) {
      const chips = [{ id: 'all', label: 'सभी' }].concat(HOL_CAT_ORDER.map(c => ({ id: c, label: HOL_CAT_LABEL[c] })));
      filterRow.innerHTML = chips.map(c => '<button class="hol-filter-btn' + (pchHolFilter === c.id ? ' active' : '') + '" onclick="pchSetHolFilter(\'' + c.id + '\')">' + c.label + '</button>').join('');
    }

    const filtered = pchHolFilter === 'all' ? events : events.filter(ev => ev.cats.has(pchHolFilter));
    const listEl = document.getElementById('hol-full-list');
    if (!listEl) return;
    listEl.innerHTML = filtered.length
      ? filtered.map(pchHolidayItemHTML).join('')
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
  };

  window.showHolidaysFull = function showHolidaysFull() {
    pchHolFilter = 'all';
    const t = pchCalToday();
    pchHolMon.y = t.y; pchHolMon.m = t.m;       // always open on the current month
    pchHolBindSwipe();
    spDetailOpening('page-holidays');
    pchRenderHolidaysFull();
    showSecondaryPage('page-holidays');
    spDetailOpened();
    pchScrollToLive('page-holidays', pchLiveByPill('.hol-item'));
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
    const ny = t.split(', ').filter(function (x) { return x.indexOf('नववर्ष') >= 0; })[0];   // New-Year events win the cell text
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
    document.querySelectorAll('#pch-cal-grid .pch-cal-paksha').forEach(function (el) {
      const forms = el.getAttribute('data-p').split('|');
      el.classList.remove('wrap');
      el.textContent = forms[0];
      if (!el.clientWidth) return;
      let i = 0;
      while (el.scrollWidth > el.clientWidth + 1 && i < forms.length - 1) el.textContent = forms[++i];
      if (el.scrollWidth > el.clientWidth + 1) el.classList.add('wrap');
    });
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
  const PCH_TOAST_MAX = 5, PCH_TOAST_MS = 7000;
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
  const pchToastHold = { timer: null, pointerId: null, held: false };
  function pchToastHoldReset() {
    clearTimeout(pchToastHold.timer);
    pchToastHold.timer = null; pchToastHold.pointerId = null; pchToastHold.held = false;
  }
  function pchToastHoldRelease(e) {
    const h = pchToastHold;
    if (h.pointerId === null || (e && e.pointerId !== undefined && e.pointerId !== h.pointerId)) return;
    const el = document.getElementById('pch-toast');
    if (el && e && e.pointerId !== undefined && el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) { try { el.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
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
      h.pointerId = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* not supported / already released */ }
      h.timer = setTimeout(function () { h.timer = null; h.held = true; pchToastClock.pause(); }, PCH_TOAST_HOLD_MS);
    });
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
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    pchToastHoldReset();                 // a new notice starts a fresh countdown even if a press was in progress
    pchToastClock.start(PCH_TOAST_MS, el.querySelector('.pcht-bar > i'));
  }
  function pchToastCheck(s) {
    const prev = pchToastPrev;
    pchToastPrev = s;
    if (!prev || !s.live || !prev.live || prev.ctx !== s.ctx) return;
    const dt = s.now.getTime() - prev.now.getTime();
    if (dt <= 0 || dt > 5 * 60000) return;
    if (document.hidden) return;

    const tz = s.tz, lines = [];
    const tak = function (x) { return x.end ? ' · ' + pchToastTak(x.end, s) : ''; };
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
      lines.push({ tone: t, text: '⏱️ चौघड़िया बदला: अब <b>' + cs.name + '</b> (' + PCH_TONE_LABEL[t] + ') · ' + fmtTime(cs.start, tz) + ' – ' + fmtTime(cs.end, tz) });
    }

    const hs = s.hora, hp = prev.hora;
    if (hs && (!hp || hs.start.getTime() !== hp.start.getTime()))
      lines.push({ tone: 'neutral', text: '🪐 होरा बदली: अब <b>' + hs.planet + ' होरा</b> · ' + fmtTime(hs.start, tz) + ' – ' + fmtTime(hs.end, tz) });

    const had = function (list, label) { return list.some(function (k) { return k.label === label; }); };
    s.kaal.forEach(function (k) {
      if (had(prev.kaal, k.label)) return;
      const good = k.cls === 'pch-good';
      lines.push({ tone: good ? 'good' : 'bad', text: (good ? '✨ ' : '⚠️ ') + '<b>' + k.label + '</b> शुरू · ' + fmtTime(k.start, tz) + ' – ' + fmtTime(k.end, tz) + ' (' + (good ? 'शुभ' : 'अशुभ') + ')' });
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
        document.getElementById('pch-moonset-summary').textContent = moonRS.setJD ? fmtTime(toDate(moonRS.setJD), tz) : 'N/A';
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
          { label: 'यमगण्ड',        cls: 'pch-bad',  start: yama.start,   end: yama.end },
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
  const ELD_HOUSE_SUFFIX = 'वां भाव';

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
      desc: 'योग सूर्य और चंद्रमा के निरयन देशांतरों को जोड़कर निकाला जाता है। यह योग हर 13°20′ बढ़ने पर एक योग पूर्ण होता है, इस प्रकार कुल 27 योग हैं।',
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
      desc: 'चांद्र मास के दो भाग पक्ष होते हैं। अमावस्या के बाद चंद्रमा बढ़ता है तो शुक्ल पक्ष और पूर्णिमा के बाद चंद्रमा घटता है तो कृष्ण पक्ष होता है।',
      name: i => ELD_PAKSHA[i],
      sub: () => '15 तिथियाँ'
    },
    ritu: {
      label: 'ऋतु', fem: true, idxFn: drikRituIndexAt, step: 1, maxDays: 66,
      desc: 'दो-दो मास की कुल छह ऋतु होती हैं - वसंत, ग्रीष्म, वर्षा, शरद, हेमंत और शिशिर। जो सूर्य के हर 60° के सायन देशांतर पर बदलती है।',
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
      desc: 'विक्रम संवत हिन्दू नववर्ष कहलाता है, जो चैत्र शुक्ल प्रतिपदा से आरंभ होता है। यह ईसवी सन् से लगभग 56-57 वर्ष आगे चलता है।',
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
      desc: 'ताराबल जन्म-नक्षत्र से गोचर चंद्र-नक्षत्र तक की गिनती से निकलता है। 27 नक्षत्र 9 तारा (जन्म, संपत, विपत, क्षेम, प्रत्यरि, साधक, वध, मित्र, परम मित्र) में बँटते हैं।',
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
        rail = '<div class="eld-rail" id="eld-rail-cur"><span class="eld-line is-track"><span class="eld-line-fill"></span></span><span class="eld-now" title="अभी"></span></div>';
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
    try { history.pushState({ pchEld: 1 }, ''); } catch (e) { /* ignore */ }
  };

  function eldClose() {
    eldStopTimer();
    eldTL = null;
    showSecondaryPage(eldReturnPage);
    spRestoreScroll(eldScrollY);
  }
  let eldClosing = false;
  window.pchCloseElementDetail = function () {
    if (eldClosing || !eldIsOpen()) return;   // repeat tap while closing: a 2nd history.back() would skip a page
    if (history.state && history.state.pchEld) {
      eldClosing = true;
      history.back();   // popstate → eldClose()
      // Safety net: if the popstate never closes the page, close it directly so Back never "does nothing".
      setTimeout(function () { eldClosing = false; if (eldIsOpen()) eldClose(); }, 350);
    } else eldClose();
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
    window.addEventListener('popstate', function () { if (eldIsOpen()) eldClose(); });
    document.addEventListener('visibilitychange', function () {
      if (!eldIsOpen()) return;
      if (document.hidden) eldStopTimer();
      else { eldTick(); eldStartTimer(); }
    });
  })();

})();

/* ── Detail-page navigation: remember the main page's scroll position and restore it on Back ──
   Used by the "सम्पूर्ण चौघड़िया / व्रत-त्योहार / अवकाश" pages (the tithi-element detail page keeps its
   own history entry in the module above but restores through the same spRestoreScroll). Both the in-app
   Back button and the Android/browser Back (popstate) end in spReturnToMain(). */
var spDetail = null;        // { page, y, pushed } while one of the three detail pages is open
var spPendingDetail = null; // captured just before the page is shown (showSecondaryPage scrolls to top)
var spRestore = null;       // { y, until, cancelled, stop } while a restore is being enforced
function spMainVisible() {
  var m = document.getElementById('page-panchang');
  return !!m && m.style.display !== 'none';
}
function spDetailOpening(pageId) {
  spPendingDetail = { page: pageId, y: spMainVisible() ? (window.pageYOffset || document.documentElement.scrollTop || 0) : 0, pushed: false };
}
function spDetailOpened() {
  if (!spPendingDetail) return;
  var prev = spDetail;
  spDetail = spPendingDetail; spPendingDetail = null;
  // Already on one of our detail entries (double tap / re-open): reuse that entry instead of stacking a duplicate.
  // A duplicate made Back land on an identical entry, which the popstate handler reads as "stay here" - so Back did nothing.
  if (prev && prev.pushed && history.state && history.state.spDetail) {
    spDetail.y = prev.y;   // keep the main page's scroll position, not the 0 captured while a detail page was showing
    try { history.replaceState({ spDetail: spDetail.page }, ''); spDetail.pushed = true; } catch (e) { /* ignore */ }
    return;
  }
  try { history.pushState({ spDetail: spDetail.page }, ''); spDetail.pushed = true; } catch (e) { /* ignore */ }
}
function spDetailIsOpen() {
  if (!spDetail) return false;
  var el = document.getElementById(spDetail.page);
  return !!el && el.style.display !== 'none';
}
function spReturnToMain() {
  var y = spDetail ? spDetail.y : 0;
  spDetail = null;
  showSecondaryPage('page-panchang');
  spRestoreScroll(y);
}
// In-app Back button: pop our history entry (→ popstate → spReturnToMain) so the entry never goes stale.
var spClosing = false;
window.spCloseDetail = function () {
  if (spClosing) return;   // repeat tap while closing: a 2nd history.back() would leave the app / skip a page
  if (spDetail && spDetail.pushed && history.state && history.state.spDetail) {
    spClosing = true;
    history.back();
    // Safety net: if the popstate did not close this page (e.g. it landed on a look-alike entry), close it directly.
    setTimeout(function () { spClosing = false; if (spDetailIsOpen()) spReturnToMain(); }, 350);
  } else spReturnToMain();
};
window.addEventListener('popstate', function () {
  // Landing on this detail page's own history entry (e.g. closing the element timeline opened from the full
  // Panchang page) means "stay here"; any other entry means the person left the page.
  if (spDetailIsOpen() && !(history.state && history.state.spDetail === spDetail.page)) spReturnToMain();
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

function showSecondaryPage(pageId) {
    ['page-panchang', 'page-vrattyohar', 'page-holidays', 'page-choghadiya', 'page-hora', 'page-fullpanchang', 'page-element-detail', 'page-about', 'page-accountsettings',
     'page-appsettings', 'page-help', 'page-contactus'].forEach(function(id) {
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
    window.scrollTo(0, 0);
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
    lastY: 0
  };

  function applyAvatarToHeader(photoDataUrl) {
    var img = document.getElementById('header-avatar-img');
    var svg = document.getElementById('header-avatar-svg');
    var wrap = document.getElementById('header-avatar');
    if (!img || !wrap) return;
    if (photoDataUrl) {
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
    if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }

    refreshProfilePhotoUI(_profilePendingPhoto);

    var modal = document.getElementById('profile-modal');
    if (modal) modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';   // page must not scroll behind the popup
  };

  window.closeProfileModal = function closeProfileModal() {
    var modal = document.getElementById('profile-modal');
    if (modal) modal.style.display = 'none';
    document.body.style.overflow = '';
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

    window.pchSaveProfile({
      firstName: firstName,
      lastName: lastName,
      photo: _profilePendingPhoto == null ? undefined : _profilePendingPhoto,
      birthDate: birthDate,
      birthTime: birthTime
    });

    applyAvatarToHeader(_profilePendingPhoto || null);

    // Refresh चंद्रबल / ताराबल now that the birth details may have changed
    window.pchRecalcIfReady();

    if (errEl) errEl.style.display = 'none';
    window.closeProfileModal();
  };

  window.profileOnPhotoSelected = function profileOnPhotoSelected(ev) {
    var file = ev.target && ev.target.files && ev.target.files[0];
    if (!file) return;
    if (!file.type || file.type.indexOf('image/') !== 0) {
      var errEl = document.getElementById('profile-modal-error');
      if (errEl) {
        errEl.textContent = 'कृपया एक मान्य छवि फ़ाइल चुनें।';
        errEl.style.display = 'block';
      }
      return;
    }
    var reader = new FileReader();
    reader.onload = function(e) {
      openCropModal(e.target.result);
    };
    reader.readAsDataURL(file);
    // reset so same file can be re-selected later
    ev.target.value = '';
  };

  function openCropModal(dataUrl) {
    var modal = document.getElementById('profile-crop-modal');
    var img = document.getElementById('crop-image');
    var zoom = document.getElementById('crop-zoom');
    if (!modal || !img) return;

    img.onload = function() {
      _cropState.img = img;
      _cropState.naturalW = img.naturalWidth;
      _cropState.naturalH = img.naturalHeight;
      var vp = 260;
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
  }

  window.closeCropModal = function closeCropModal() {
    var modal = document.getElementById('profile-crop-modal');
    if (modal) modal.style.display = 'none';
    var img = document.getElementById('crop-image');
    if (img) img.removeAttribute('src');
  };

  function updateCropTransform() {
    var img = document.getElementById('crop-image');
    if (!img || !_cropState.naturalW) return;
    var dispW = _cropState.naturalW * _cropState.scale;
    var dispH = _cropState.naturalH * _cropState.scale;
    // Clamp offsets so image always covers the circle
    var maxOx = Math.max(0, (dispW - 260) / 2);
    var maxOy = Math.max(0, (dispH - 260) / 2);
    _cropState.offsetX = Math.max(-maxOx, Math.min(maxOx, _cropState.offsetX));
    _cropState.offsetY = Math.max(-maxOy, Math.min(maxOy, _cropState.offsetY));
    img.style.width = dispW + 'px';
    img.style.height = dispH + 'px';
    img.style.transform = 'translate(calc(-50% + ' + _cropState.offsetX + 'px), calc(-50% + ' + _cropState.offsetY + 'px))';
  }

  window.applyCrop = function applyCrop() {
    if (!_cropState.naturalW) return;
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

    // Map viewport (260×260) → canvas (size×size)
    var scaleRatio = size / 260;
    var dispW = _cropState.naturalW * _cropState.scale;
    var dispH = _cropState.naturalH * _cropState.scale;
    // Image top-left in viewport coords (viewport origin at top-left of circle)
    var imgLeft = 130 + _cropState.offsetX - dispW / 2;
    var imgTop = 130 + _cropState.offsetY - dispH / 2;

    ctx.drawImage(
      _cropState.img,
      imgLeft * scaleRatio,
      imgTop * scaleRatio,
      dispW * scaleRatio,
      dispH * scaleRatio
    );

    var dataUrl = canvas.toDataURL('image/jpeg', 0.88);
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
var SP_APP_VERSION = 'v3.6.4';
var SP_APP_RELEASE_DATE = '04 November 2026';
var SP_SETTINGS_KEY = 'sp_app_settings';

/* ── Page footers: one definition for the ten .about-footer blocks in index.html ──
   data-footer="plain"           developer line only
   data-footer="about"           developer line + office addresses (About Us page)
   data-footer="disclaimer"      developer line + disclaimer
   data-footer="disclaimer-pch"  same, tagged .pch-disclaimer (hidden by CSS while the location picker is open) */
var SP_FOOTER_DEV = '<p class="dev-info" style="line-height:1.6; text-align:center; margin-bottom:10px;"><span class="dev-by">Developed by</span><br><strong class="dev-company">Trovato Communications Private Limited</strong><br><span class="dev-email-line">Email: <a href="mailto:' + SP_CONTACT_EMAIL + '" style="color:var(--saffron); text-decoration:none;">' + SP_CONTACT_EMAIL + '</a></span></p>';
var SP_FOOTER_DISCLAIMER = "Disclaimer: इस एप्लिकेशन में दिया गया पंचांग मात्र अनुमान है, जिसकी सटीकता आपकी वर्तमान GPS location और वर्तमान समय पर निर्भर करती है। किसी भी महत्वपूर्ण उपयोग से पहले कृपया किसी प्रामाणिक पंडित/ज्योतिषी से परामर्श अवश्य करें। व्रत त्योहार एवं सार्वजनिक अवकाश सूची सामान्यतः सटीक हैं, एवं विभिन्न पोर्टल से संकलित की गई है, इसलिए कृपया किसी प्रकार की निर्भरता या उपयोग से पूर्व आधिकारिक व अद्यतन सूचना से पुष्टि अवश्य करें।";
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
    nodes[i].innerHTML = html;
  }
}

function toggleSettings() { document.getElementById('settings-menu').classList.toggle('open'); }
function closeSettings() { document.getElementById('settings-menu').classList.remove('open'); }
document.addEventListener('click', function(e) {
  var menu = document.getElementById('settings-menu');
  if (!menu) return;
  if (!menu.contains(e.target) && !e.target.closest('.header-settings-btn')) menu.classList.remove('open');
});
document.addEventListener('keydown', function(e) { if (e.key === 'Escape') closeSettings(); });

function showAbout() { showSecondaryPage('page-about'); }
function showAccountSettings() { showSecondaryPage('page-accountsettings'); syncGpsConsentUI(); }
function syncGpsConsentUI(msg, isError) {
  var t = document.getElementById('setting-gps-consent'), ck = document.getElementById('gps-consent-check');
  var n = document.getElementById('gps-consent-note');
  var on = !!(window.pchGpsConsentOn && window.pchGpsConsentOn());
  if (t) { t.checked = on; t.disabled = false; }
  if (ck) { ck.checked = false; ck.disabled = on; }    // off: fresh, unticked checkbox
  var g = document.getElementById('gps-consent-grant'), w = document.getElementById('gps-consent-withdraw');
  if (g) g.hidden = on;                                 // on: the checkbox line is replaced by the withdraw line
  if (w) w.hidden = !on;
  if (n) { n.textContent = msg || ''; n.classList.toggle('success', !isError); n.classList.toggle('is-error', !!isError); }
}
function gpsConsentReplay(el, cls) {          // restart a one-shot CSS animation
  if (!el) return;
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  setTimeout(function () { el.classList.remove(cls); }, 900);
}
function toggleGpsConsent(on) {
  var t = document.getElementById('setting-gps-consent'), ck = document.getElementById('gps-consent-check');
  var n = document.getElementById('gps-consent-note');
  if (n) { n.textContent = ''; n.classList.remove('is-error'); }
  if (on) {
    if (!ck || !ck.checked) {                 // consent not ticked: nudge the switch back off and pulse the checkbox
      t.checked = false;
      gpsConsentReplay(t.closest('.switch'), 'is-shake');
      gpsConsentReplay(document.querySelector('.gps-consent-box .lm-consent-tick'), 'is-pulse');
      return;
    }
    t.disabled = true; ck.disabled = true;    // consent ticked: read GPS now
    if (n) { n.textContent = 'आपकी GPS लोकेशन प्राप्त की जा रही है…'; n.classList.remove('success'); }
    Promise.resolve(window.pchGpsConsentGrant ? window.pchGpsConsentGrant() : { ok: false, msg: '' }).then(function (r) {
      if (r && r.ok) syncGpsConsentUI('पंचांग अब आपकी Current GPS Location' + (r.place ? ' (' + r.place + ')' : '') + ' के अनुसार दिखाया जाएगा।');
      else { syncGpsConsentUI((r && r.msg) || 'GPS स्थान प्राप्त नहीं हो सका।', true); if (ck) ck.checked = true; }   // keep the tick for a retry
    });
    return;
  }
  if (!window.confirm('क्या आप GPS Location की सहमति वापस लेना चाहते हैं?\n\nसहेजी गई GPS लोकेशन इस डिवाइस से हटा दी जाएगी और पंचांग आपके चुने हुए शहर (या Beawar) के अनुसार दिखाया जाएगा।')) {
    t.checked = true;                         // cancelled: stays on
    return;
  }
  t.disabled = true;                          // withdraw; sync then unticks the checkbox
  Promise.resolve(window.pchGpsConsentWithdraw ? window.pchGpsConsentWithdraw() : null).then(function (place) {
    syncGpsConsentUI('सहमति वापस ले ली गई' + (place ? '; पंचांग अब ' + place + ' के अनुसार दिखाया जाएगा।' : '।'));
  });
}
function showAppSettings() { showSecondaryPage('page-appsettings'); syncAppSettingsUI(); }
function showHelp() { showSecondaryPage('page-help'); }
function showContactUs() { showSecondaryPage('page-contactus'); }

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
