/* ══════════════════════════════════════════════════════════════════
   Simple Panchang — artwork (all decorative SVG drawings in one file)
   Loaded before panchang.js. Small UI icons stay inline in index.html; photos / app icon are separate files in images/.
     SP_ART.offline  offline screen: wifi-off icon + animated celestial loader (filled into .pch-off-visual)
     SP_ART.busy     loading overlay icons (gps, search, sun, moon) used by panchang.js
     SP_ART.lotus    lotus divider above every page footer (used by renderFooters in panchang.js)
     page header art for Full Panchang, Choghadiya, Hora, Vrat-Tyohar, Holidays and element pages (window.spSetEldArt)
   ══════════════════════════════════════════════════════════════════ */
(function () {
  var ART = window.SP_ART = window.SP_ART || {};
  ART.offline = '<svg class="pch-off-idle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8.8a15.5 15.5 0 0 1 4.3-2.8"/><path d="M10.6 5.1A15.5 15.5 0 0 1 22 8.8"/><path d="M5 12.6a10.5 10.5 0 0 1 5.1-2.6"/><path d="M14.6 10.3A10.5 10.5 0 0 1 19 12.6"/><path d="M8.6 16.2a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19.8" r="1" fill="currentColor" stroke="none"/><path d="M3 3l18 18"/></svg>\n            <svg class="pch-off-anim" viewBox="0 0 64 64">\n              <path class="pch-off-star s1" d="M8 10l1.2 2.8L12 14l-2.8 1.2L8 18l-1.2-2.8L4 14l2.8-1.2z"/>\n              <path class="pch-off-star s2" d="M55 6l.9 2.1L58 9l-2.1.9L55 12l-.9-2.1L52 9l2.1-.9z"/>\n              <path class="pch-off-star s3" d="M54 50l1.1 2.4 2.4 1.1-2.4 1.1L54 57l-1.1-2.4-2.4-1.1 2.4-1.1z"/>\n              <circle class="pchb-orbit" cx="32" cy="32" r="22"/>\n              <g class="pch-off-rays"><path d="M32 18.5v-3"/><path d="M32 45.5v3"/><path d="M18.5 32h-3"/><path d="M45.5 32h3"/><path d="M22.5 22.5l-2.1-2.1"/><path d="M41.5 41.5l2.1 2.1"/><path d="M41.5 22.5l2.1-2.1"/><path d="M22.5 41.5l-2.1 2.1"/></g>\n              <circle class="pchb-sun" cx="32" cy="32" r="9"/>\n              <g class="pch-off-orbit"><circle class="pch-off-moon" cx="32" cy="10" r="4.6"/><circle class="pch-off-moon-cut" cx="34" cy="8.6" r="3.6"/></g>\n            </svg>';
  ART.busy = {
    gps: '<svg viewBox="0 0 64 64" class="pchb-svg"><circle class="pchb-ring r1" cx="32" cy="34" r="8"/><circle class="pchb-ring r2" cx="32" cy="34" r="8"/><g class="pchb-pin"><path d="M32 8c-8.8 0-16 6.9-16 15.5C16 35 32 54 32 54s16-19 16-30.5C48 14.9 40.8 8 32 8z"/><circle cx="32" cy="23.5" r="6" class="pchb-hole"/></g></svg>',
    search: '<svg viewBox="0 0 64 64" class="pchb-svg"><g class="pchb-lens"><circle cx="28" cy="28" r="14" class="pchb-lens-ring"/><path d="M38.5 38.5L53 53" class="pchb-handle"/></g></svg>',
    sun: '<svg viewBox="0 0 64 64" class="pchb-svg"><g class="pchb-rays">' +
         [0,45,90,135,180,225,270,315].map(function (a) { return '<path d="M32 6v8" transform="rotate(' + a + ' 32 32)"/>'; }).join('') +
         '</g><circle cx="32" cy="32" r="11" class="pchb-sun"/></svg>',
    moon: '<svg viewBox="0 0 64 64" class="pchb-svg"><circle cx="32" cy="32" r="22" class="pchb-orbit"/><g class="pchb-spin"><circle cx="32" cy="10" r="5" class="pchb-dot"/></g><path class="pchb-moon" d="M36 16a16 16 0 1 0 12 26A13 13 0 0 1 36 16z"/></svg>'
  };
  ART.lotus = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 16" fill="rgba(207,166,74,.28)" stroke="#B98A2E" stroke-width=".9" stroke-linejoin="round"><path d="M6 9H62" stroke-linecap="round" opacity=".7"/><path d="M118 9H174" stroke-linecap="round" opacity=".7"/><circle cx="66" cy="9" r="1.4" stroke="none"/><circle cx="114" cy="9" r="1.4" stroke="none"/><path d="M90 1.5C94.5 5 94.5 10 90 14C85.5 10 85.5 5 90 1.5Z"/><path d="M90 14C83.5 13.5 79 10.5 77.5 5.5C83 6 87.5 9 90 14Z"/><path d="M90 14C96.5 13.5 101 10.5 102.5 5.5C97 6 92.5 9 90 14Z"/><path d="M90 14C81.5 15 74 12.5 70.5 8.5C77 8 85 10 90 14Z" opacity=".55"/><path d="M90 14C98.5 15 106 12.5 109.5 8.5C103 8 95 10 90 14Z" opacity=".55"/></svg>';
  var v = document.querySelector('.pch-off-visual');
  if (v) v.insertAdjacentHTML('beforeend', ART.offline);
})();

/* Themed header artwork for the Full Panchang page and its element (timeline) pages */
(function () {
  var N = function (n) { return +n.toFixed(1); };
  function ring(x, y, r, ex) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" ' + (ex || '') + '/>'; }
  function dot(x, y, r) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="currentColor" stroke="none"/>'; }
  function line(pts) { return '<path d="M' + pts.map(function (p) { return p[0] + ' ' + p[1]; }).join('L') + '"/>'; }
  function rays(x, y, r1, r2, n, off) {
    var d = '';
    for (var i = 0; i < n; i++) { var a = 2 * Math.PI * i / n + (off || 0); d += 'M' + N(x + r1 * Math.cos(a)) + ' ' + N(y + r1 * Math.sin(a)) + 'L' + N(x + r2 * Math.cos(a)) + ' ' + N(y + r2 * Math.sin(a)); }
    return '<path d="' + d + '"/>';
  }
  function spark(x, y, s) { return '<path d="M' + x + ' ' + (y - s) + 'Q' + x + ' ' + y + ' ' + (x + s) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + s) + 'Q' + x + ' ' + y + ' ' + (x - s) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y - s) + 'Z" fill="currentColor" stroke="none"/>'; }
  function sun(x, y, r) { return ring(x, y, r) + ring(x, y, r * 0.45) + rays(x, y, r + 3, r + 8, 12, 0); }
  function phase(x, y, r, f) {   // f = 0 new moon … 0.5 full … 1 new; right side lit while waxing
    var k = Math.cos(2 * Math.PI * f), rx = Math.max(Math.abs(k) * r, 0.01);
    var p = '<path fill="currentColor" fill-opacity=".55" d="M' + x + ' ' + (y - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + x + ' ' + (y + r) + 'A' + N(rx) + ' ' + r + ' 0 0 ' + (k > 0 ? 0 : 1) + ' ' + x + ' ' + (y - r) + 'Z"' + (f > 0.5 ? ' transform="translate(' + 2 * x + ' 0) scale(-1 1)"' : '') + '/>';
    return ring(x, y, r) + (f > 0.02 && f < 0.98 ? p : '');
  }
  function cres(x, y, r) { return phase(x, y, r, 0.12); }
  function cycle(x, y, R, r, n) { var s = ring(x, y, R, 'stroke-dasharray="1 3"'); for (var i = 0; i < n; i++) { var a = 2 * Math.PI * i / n - Math.PI / 2; s += phase(N(x + R * Math.cos(a)), N(y + R * Math.sin(a)), r, i / n); } return s; }
  function dots(x, y, R, n, r) { var s = ''; for (var i = 0; i < n; i++) { var a = 2 * Math.PI * i / n - Math.PI / 2; s += dot(N(x + R * Math.cos(a)), N(y + R * Math.sin(a)), r); } return s; }
  function wheel(x, y, R) { return ring(x, y, R) + ring(x, y, R * 0.72) + ring(x, y, R * 0.34) + rays(x, y, R * 0.34, R * 0.72, 12, 0) + rays(x, y, R, R + 4, 36, 0) + dots(x, y, R * 0.53, 12, 1.1); }
  function lotus(x, y, R, n) {
    var s = ring(x, y, R * 0.28);
    for (var i = 0; i < n; i++) { var a = 360 * i / n; s += '<ellipse cx="0" cy="' + N(-R * 0.62) + '" rx="' + N(R * 0.16) + '" ry="' + N(R * 0.36) + '" transform="translate(' + x + ' ' + y + ') rotate(' + a + ')"/>'; }
    return s;
  }
  function drop(x, y) { return '<path d="M' + x + ' ' + (y - 7) + 'C' + (x + 6) + ' ' + y + ' ' + (x + 5) + ' ' + (y + 5) + ' ' + x + ' ' + (y + 5) + 'C' + (x - 5) + ' ' + (y + 5) + ' ' + (x - 6) + ' ' + y + ' ' + x + ' ' + (y - 7) + 'Z"/>'; }
  function leaf(x, y, a) { return '<path d="M0 0Q9 -14 22 -4Q10 12 0 0Z M0 0L18 -3" transform="translate(' + x + ' ' + y + ') rotate(' + a + ')"/>'; }
  function star5(x, y, R) { var pts = [], i; for (i = 0; i < 5; i++) { var a = 2 * Math.PI * i / 5 - Math.PI / 2; pts.push([N(x + R * Math.cos(a)), N(y + R * Math.sin(a))]); } return line(pts.concat([pts[0]])) + pts.map(function (p) { return spark(p[0], p[1], 3); }).join(''); }
  function mirror(body) { return '<g transform="translate(480 0) scale(-1 1)">' + body + '</g>'; }

  var M = {
    full: function () { return sun(96, 50, 12) + cres(142, 28, 7) + spark(170, 72, 3) + wheel(436, 50, 56) + spark(340, 26, 2.5) + spark(372, 76, 2); },
    tithi: function () {
      var s = '', L = [0.06, 0.16, 0.26, 0.38], R = [0.94, 0.84, 0.74, 0.62];
      for (var i = 0; i < 4; i++) s += phase(76 + i * 24, 50, 9, L[i]) + phase(456 - i * 26, 50, 9, R[i]);
      return s + spark(150, 30, 2.5) + spark(330, 72, 2.5);
    },
    paksha: function () { return phase(90, 50, 14, 0.5) + ring(90, 50, 20, 'stroke-dasharray="1 3"') + ring(90, 50, 26, 'stroke-dasharray="1 4"') + ring(444, 50, 14) + ring(444, 50, 20, 'stroke-dasharray="1 3"') + dots(444, 50, 26, 12, 1) + spark(120, 28, 3) + spark(360, 74, 3); },
    nakshatra: function () { var a = [[70, 72], [98, 44], [132, 58], [160, 30]], b = [[368, 30], [396, 56], [430, 40], [458, 72]]; return line(a) + a.map(function (p) { return spark(p[0], p[1], 4); }).join('') + line(b) + b.map(function (p) { return spark(p[0], p[1], 4); }).join('') + cres(150, 70, 6); },
    yoga: function () { var g = sun(88, 50, 10) + ring(106, 50, 11) + phase(106, 50, 11, 0.3); return g + mirror(g) + spark(150, 28, 2.5); },
    karana: function () { var g = '<path d="M88 34A16 16 0 0 0 88 66Z" fill="currentColor" fill-opacity=".5"/>' + ring(88, 50, 16) + ring(88, 50, 22, 'stroke-dasharray="1 3"'); return g + mirror(g) + spark(130, 74, 2.5); },
    chandra: function () { return cres(88, 50, 14) + spark(130, 30, 3) + ring(440, 50, 26) + ring(440, 50, 14) + dots(440, 50, 20, 12, 1.2) + cres(440, 50, 8); },
    surya: function () { return sun(440, 50, 16) + rays(440, 50, 28, 33, 16, 0.2) + ring(440, 50, 40, 'stroke-dasharray="1 4"') + sun(88, 50, 9) + spark(140, 74, 2.5); },
    masa: function () { return cycle(436, 50, 30, 6, 8) + ring(436, 50, 12) + cycle(94, 50, 22, 5, 8) + spark(130, 28, 2.5); },
    ritu: function () { return sun(84, 38, 9) + drop(122, 66) + drop(140, 46) + drop(104, 72) + leaf(400, 70, -50) + leaf(424, 58, -20) + leaf(448, 70, -60) + line([[392, 78], [440, 40]]) + spark(120, 24, 2.5); },
    ayan: function () { return '<path d="M66 80Q118 4 170 80"/>' + sun(118, 34, 7) + '<path d="M368 34Q420 110 472 34" stroke-dasharray="3 4"/>' + ring(420, 72, 7) + rays(420, 72, 10, 14, 8, 0); },
    samvat: function () { return lotus(436, 50, 36, 12) + ring(436, 50, 42, 'stroke-dasharray="1 4"') + lotus(94, 50, 22, 8) + spark(130, 28, 2.5) + spark(350, 76, 2.5); },
    panchak: function () { return star5(92, 52, 22) + star5(430, 52, 22) + ring(92, 52, 30, 'stroke-dasharray="1 4"') + ring(430, 52, 30, 'stroke-dasharray="1 4"'); },
    vinchudo: function () { var g = '<path d="M16 86C14 48 66 70 62 38C60 26 48 22 44 30"/>' + spark(44, 30, 4) + dots(36, 70, 0.1, 1, 0) + cres(86, 30, 7); return '<g transform="translate(44 0)">' + g + '</g>' + mirror(g); },
    chandrabal: function () { return ring(436, 50, 28, 'stroke-dasharray="2 3"') + dots(436, 50, 28, 12, 1.2) + phase(436, 50, 10, 0.5) + ring(92, 50, 20, 'stroke-dasharray="2 3"') + dots(92, 50, 20, 12, 1) + cres(92, 50, 7); },
    chogh: function () {   // चौ-घड़िया: day dial and night dial, each split into four parts
      function half(cx, cy, r) {
        var d = '<path d="M' + (cx - r - 6) + ' ' + cy + 'H' + (cx + r + 6) + 'M' + (cx - r) + ' ' + cy + 'A' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy + '"/>';
        d += '<path stroke-dasharray="1 3" d="M' + N(cx - r * 0.6) + ' ' + cy + 'A' + N(r * 0.6) + ' ' + N(r * 0.6) + ' 0 0 1 ' + N(cx + r * 0.6) + ' ' + cy + '"/>';
        for (var k = 1; k < 4; k++) { var a = Math.PI * k / 4; d += '<path d="M' + N(cx + r * 0.6 * Math.cos(a)) + ' ' + N(cy - r * 0.6 * Math.sin(a)) + 'L' + N(cx + r * Math.cos(a)) + ' ' + N(cy - r * Math.sin(a)) + '"/>'; }
        return d;
      }
      var day = half(96, 82, 36) + '<path d="M87 82A9 9 0 0 1 105 82"/>', i, a;
      for (i = 0; i < 7; i++) { a = Math.PI * i / 6; day += '<path d="M' + N(96 + 13 * Math.cos(a)) + ' ' + N(82 - 13 * Math.sin(a)) + 'L' + N(96 + 17 * Math.cos(a)) + ' ' + N(82 - 17 * Math.sin(a)) + '"/>'; }
      var night = half(384, 82, 36) + cres(384, 70, 8) + spark(366, 54, 2.5) + spark(404, 58, 2.2) + spark(384, 44, 2);
      return day + night + spark(176, 34, 2.5) + spark(304, 34, 2.5) + spark(160, 70, 2);
    },
    hora: function () {   // होरा: 24-part dial with seven graha dots, Saturn and the Sun/Moon
      var s = ring(436, 50, 36) + rays(436, 50, 36, 41, 24, 0) + ring(436, 50, 25, 'stroke-dasharray="1 4"'), sz = [3, 2.2, 2.6, 1.8, 3, 2.2, 1.7], i, a;
      for (i = 0; i < 7; i++) { a = 2 * Math.PI * i / 7 - Math.PI / 2; s += dot(N(436 + 25 * Math.cos(a)), N(50 + 25 * Math.sin(a)), sz[i]); }
      s += '<path d="M436 50L436 32M436 50L448 56"/>' + ring(436, 50, 3);
      s += ring(98, 52, 11) + '<ellipse cx="98" cy="52" rx="27" ry="7" transform="rotate(-18 98 52)"/>' + sun(158, 74, 5) + cres(150, 28, 6) + spark(58, 30, 2.5) + spark(60, 76, 2);
      return s;
    },
    vrat: function () { return '<path d=\"M72 64Q92 84 112 64Z\"/><path d=\"M92 60Q83 47 92 33Q101 47 92 60Z\" fill=\"currentColor\" fill-opacity=\".5\"/>' + spark(130, 30, 3) + spark(60, 34, 2.5) + lotus(436, 50, 36, 12) + ring(436, 50, 42, 'stroke-dasharray=\"1 4\"') + spark(350, 28, 2.5) + spark(366, 74, 2); },
    holiday: function () { return '<rect x=\"66\" y=\"30\" width=\"52\" height=\"42\" rx=\"6\"/><path d=\"M66 44H118M82 24V35M102 24V35\"/>' + dots(92, 58, 0.1, 1, 0) + dot(80, 55, 1.4) + dot(92, 55, 1.4) + dot(104, 55, 1.4) + dot(80, 64, 1.4) + dot(92, 64, 1.4) + spark(140, 30, 2.5) + ring(436, 50, 30) + ring(436, 50, 7) + rays(436, 50, 7, 30, 24, 0) + ring(436, 50, 36, 'stroke-dasharray=\"1 4\"') + spark(350, 74, 2.5); },
    tarabal: function () { return spark(436, 50, 22) + ring(436, 50, 30, 'stroke-dasharray="1 3"') + dots(436, 50, 34, 9, 1.4) + spark(92, 50, 14) + dots(92, 50, 22, 9, 1.2); }
  };
  function svg(key) {
    var f = M[key] || M.full;
    return '<svg viewBox="0 0 480 100" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" focusable="false">' + f() + '</svg>';
  }
  var fp = document.querySelector('#page-fullpanchang .ab-art');
  if (fp) fp.innerHTML = svg('full');
  [['page-choghadiya', 'chogh'], ['page-hora', 'hora'], ['page-vrattyohar', 'vrat'], ['page-holidays', 'holiday']].forEach(function (a) { var el = document.querySelector('#' + a[0] + ' .ab-art'); if (el) el.innerHTML = svg(a[1]); });
  window.spSetEldArt = function (key) { var el = document.getElementById('eld-art'); if (el) el.innerHTML = svg(key); };
})();
