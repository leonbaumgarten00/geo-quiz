// Geo-Quiz – Seterra-artiges Klickquiz auf einer MapLibre-Karte, Hauptmenü mit Globus.
// Datengetrieben: data/datasets.json listet die Karten (je Land eine oder mehrere Ebenen);
// jede Datei enthält regions[], kreise (GeoJSON), laender (GeoJSON), outline, mask, merge[].
{
const $ = id => document.getElementById(id);
const LABEL_KEYS = ['ok1', 'ok2', 'ok3', 'fail'];
// ---------- Sprache (Texte in i18n.js) ----------
const lang = () => document.documentElement.lang === 'en' ? 'en' : 'de';
const t = (k, vars = {}) => (I18N[lang()][k] ?? I18N.de[k] ?? k).replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? '');
// Länderdaten aus datasets.json: Felder wie countryName mit englischer Fassung unter c.en
const dsT = (c, k) => (lang() === 'en' && c.en && c.en[k]) || c[k];
// Farben je Darstellung: hell = „Papieratlas“, dunkel = „Gletscher“ (siehe index.html, data-theme)
const FEED = {
  light: {ok1: '#2fae82', ok2: '#d9b44a', ok3: '#e07a2e', fail: '#d2453f', wrong: '#8e1f1b'},
  dark:  {ok1: '#3ccb9a', ok2: '#e8c66a', ok3: '#ee8a3a', fail: '#e04f4f', wrong: '#9e2b2b'}};
const PAL = {
  light: {sea: '#bfd9dc', todo: '#f3eee3', hover: '#cfe6e8', off: '#ddd6c8', mask: '#e3ddd0', maskLine: '#c9c1b1',
          kLine: '#a89f8c', lLine: '#5a666b', bLine: '#18262c', dot: '#18262c',
          ocean: '#245e74', land: '#ece6d9', landHover: '#ddd5c4', landOff: '#8e9995', landOffHover: '#a4aeaa', edge: '#a99f8b', active: '#0e7c86', activeHover: '#12959f', glow: '#6fc3ca', cur: '#0e7c86'},
  dark:  {sea: '#0e1a2c', todo: '#2d4064', hover: '#3f5f8f', off: '#1b2840', mask: '#18243a', maskLine: '#2a3b5c',
          kLine: '#0c1524', lLine: '#9aabc8', bLine: '#eef3fa', dot: '#0c1524',
          ocean: '#0a1424', land: '#3d5d90', landHover: '#4e72ab', landOff: '#252d3b', landOffHover: '#323c4e', edge: '#0c1524', active: '#6cc4ff', activeHover: '#a6dcff', glow: '#6cc4ff', cur: '#6cc4ff'}};
// Straßenkarte bleibt hell, darum dort in beiden Darstellungen dieselben Linienfarben
const ROADC = {cur: 'rgba(14,124,134,0.7)', hover: 'rgba(14,124,134,0.28)', off: 'rgba(90,90,90,0.35)', kLine: '#5f7b86', lLine: '#2f4550', bLine: '#18262c', dot: '#18262c'};
const theme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
let COLORS = FEED[theme()];
// Straßenkarte: OpenFreeMap (OpenStreetMap-Daten, ohne API-Schlüssel)
const ROAD_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const atlasStyle = () => ({version: 8, sources: {}, layers: [{id: 'sea', type: 'background', paint: {'background-color': PAL[theme()].sea}}]});
// Ebenen der Straßenkarte, die für das Quiz nichts bringen, aber Leistung kosten (Gebäude, POIs, Relief …)
const DROP = /^(building|poi_|road_one_way|aeroway|airport|landuse_(pitch|track|cemetery|hospital|school)|park_outline|natural_earth|.*hatching|road_area_pattern|highway-name-(path|minor)|highway-shield-us|road_shield_us|water_name|tunnel_(path|service|minor))/;
const APP_VERSION = '1.6.0-dev';   // siehe CHANGELOG.md; Entwicklungsstände auf dev mit Zusatz „-dev“
const V = APP_VERSION;             // Cache-Busting für Datendateien
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const OPTS = [['labels', 'optLabels'], ['merge', 'optMerge'], ['dots', 'optDots'], ['states', 'optStates'], ['grp', 'optGrp'], ['hard', 'optHard'], ['sound', 'optSound']];

let countries = [], catalog = [], ds = null, dsMeta = null, map = null, ready = false, styleReady = false, country = null;
let regions = [], byId = new Map(), members = new Map(), canon = new Map(), rawById = new Map();
const g = {mode: 'idle', scope: [], scopeSet: new Set(), queue: [], cur: null, tries: 0, clicks: 0,
           res: {}, t0: 0, elapsed: 0, timer: 0, key: '', hint: null, lastMiss: [], ask: null, result: null};
const state = new Map();   // Roh-ID -> Status (todo/off/ok1…/fail)
// Handy-Layout (wie die Media Queries in index.html): Kacheln lassen sich dort ein- und ausklappen
const MOB = matchMedia('(max-width:760px),(max-height:500px) and (hover:none)');
const SHEET = matchMedia('(max-width:760px) and (min-height:501px)');   // Länder-Kachel als Blatt unten
let padGlobe = () => {};

// ---------- Töne (Set „Tropfen“, live per Web Audio erzeugt; Stummschalter in den Einstellungen) ----------
const SFX = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, out = null;
  function tone(f, f2, t, d, gain) {
    if (!AC || !$('optSound').checked) return;
    if (!ctx) { ctx = new AC(); out = ctx.createGain(); out.gain.value = .7; out.connect(ctx.destination); }
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime + t, o = ctx.createOscillator(), v = ctx.createGain();
    o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(f2, now + d);
    v.gain.setValueAtTime(0, now); v.gain.linearRampToValueAtTime(gain, now + .005); v.gain.exponentialRampToValueAtTime(.0001, now + d);
    o.connect(v).connect(out); o.start(now); o.stop(now + d + .05);
  }
  return {
    click: () => tone(500, 1300, 0, .05, .2),
    ok: () => { tone(600, 1500, 0, .09, .22); tone(900, 2200, .1, .12, .22); },
    bad: () => tone(420, 140, 0, .28, .3)};
})();

// ---------- Start ----------
async function init() {
  applyLang();
  const st = store.get('gq.style'); if (st) $('optStyle').value = st;
  for (const [k, id] of OPTS) { const v = store.get('gq.' + k); if (v !== null) $(id).checked = v; }
  const gm = document.querySelector(`input[name=gmode][value="${store.get('gq.gmode') === 'type' ? 'type' : 'click'}"]`); if (gm) gm.checked = true;
  catalog = await (await fetch('data/datasets.json?v=' + V)).json();
  countries = [...new Set(catalog.map(c => c.country))];
  renderChips();
  $('chips').onclick = e => { const b = e.target.closest('[data-c]'); if (b) selectCountry(b.dataset.c, true); };
  // Länder mit offizieller Street-View-Abdeckung (kommen in GeoGuessr vor), Quellen in der Datei
  try { geoCountries = (await (await fetch('data/geoguessr-coverage.json?v=' + V)).json()).countries; } catch (e) { console.error(e); }
  initGlobe(countries);
  // Kein Land vorgewählt: der Globus dreht sich, bis jemand ein Land anklickt
  globe.jumpTo({center: [-15, 30], zoom: homeZoom(30)});
}
function renderChips() {
  $('chips').innerHTML = countries.map(id => `<button class="chip" type="button" data-c="${esc(id)}">${esc(dsT(catalog.find(c => c.country === id), 'countryName'))}</button>`).join('');
}
// Alle Texte in der gewählten Sprache setzen (beim Start und beim Umschalten)
function applyLang() {
  document.title = t('pageTitle');
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
  for (const el of document.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  for (const el of document.querySelectorAll('.ver')) el.textContent = t('version', {v: APP_VERSION});
  if (!catalog.length) return;
  renderChips();
  if (country) renderCountry(); else dsLabels();
  if (ds) showModeHint();
  renderInfo();
  if (ds) { renderGroups(grpSel); showBest(); }
  if (g.ask) $('askName').textContent = t(g.ask);
  if (g.result) renderResult();
}

// ---------- Hauptmenü: Globus ----------
let globe = null, spin = true, spinT = 0, globeActive = [], geoCountries = [], infoId = null;
// Drei Stufen: spielbar (Akzentfarbe), kommt in GeoGuessr vor (helles Land), sonst (gedämpft)
function landColor(active) {
  const c = PAL[theme()], hov = ['boolean', ['feature-state', 'hover'], false];
  return ['case', ['in', ['get', 'id'], ['literal', active]], ['case', hov, c.activeHover, c.active],
    ['in', ['get', 'id'], ['literal', geoCountries]], ['case', hov, c.landHover, c.land],
    ['case', hov, c.landOffHover, c.landOff]];
}
// Nur das angewählte Land leuchtet (pulsierender Rand), andere spielbare Länder sind nur farblich abgehoben
function glowOn(id) {
  if (globe && globe.getLayer('glow')) globe.setFilter('glow', ['==', ['get', 'id'], id || '']);
}
const countryName = p => (lang() === 'en' && p.name_en) || p.name;
// Nicht spielbares Land: in der Kachel nur zeigen, dass es noch fehlt und ob es in GeoGuessr vorkommt
function showInfo(p) {
  infoId = p; country = null; glowOn(null);
  $('pick').hidden = true; $('info').hidden = false; foldSheet(false);
  renderInfo();
}
function renderInfo() {
  if (!infoId) return;
  const geo = geoCountries.includes(infoId.id);
  $('infoName').textContent = countryName(infoId);
  $('infoAvail').textContent = t('infoAvail');
  $('infoGeo').textContent = t(geo ? 'infoGeoYes' : 'infoGeoNo');
  $('infoGeo').className = 'geo ' + (geo ? 'yes' : 'no');
}
// Darstellung gewechselt (Einstellung oder System): Globus umfärben, Karte mit neuen Farben neu aufbauen
addEventListener('themechange', () => {
  COLORS = FEED[theme()];
  if (globe && globe.getLayer('glow')) {
    const c = PAL[theme()];
    globe.setPaintProperty('ocean', 'background-color', c.ocean);
    globe.setPaintProperty('land', 'fill-color', landColor(globeActive));
    globe.setPaintProperty('edge', 'line-color', c.edge);
    globe.setPaintProperty('glow', 'line-color', c.glow);
    globe.setPaintProperty('sea', 'raster-opacity', RELIEF_OP[theme()].sea);
    globe.setPaintProperty('relief', 'raster-opacity', RELIEF_OP[theme()].relief);
  }
  if (map) { ready = false; styleReady = false; map.setMaxBounds(null); map.setStyle(styleUrl()); }
});
// Relief (Gebirge schattiert) und Meerestiefen: durchsichtige Rasterkacheln aus docs/globe (scripts/build_globe_tiles.py),
// legen nur Licht und Schatten über die Farben. tileSize 128 = doppelte Auflösung, sonst wirkt das Relief verwaschen
const RELIEF_OP = {light: {relief: 0.72, sea: 0.85}, dark: {relief: 1, sea: 0.8}};
const globeTiles = n => ({type: 'raster', tiles: [location.href.replace(/[^/]*([?#].*)?$/, '') + `globe/${n}/{z}/{x}/{y}.webp?v=1`],
  tileSize: 128, maxzoom: 3, attribution: n === 'relief' ? 'Relief: Mapzen Terrain (AWS Open Data)' : undefined});
// Tischglobus: Erdachse um 23,4° geneigt (Kartendrehung), Halterung aus Meridianring, Achse und Fuß als SVG über der Karte.
// Wie bei einem echten Globus dreht man ihn vor allem um die Achse; nach oben/unten kippen nur begrenzt
const TILT = 23.4, LAT_MIN = -25, LAT_MAX = 35;
// Zoomstufe, bei der der Globus den Radius homeR (Pixel) hat (Formel wie MapLibre: Radius = 512·2^z / (2π·cos Breite))
let homeR = 200;
const homeZoom = lat => Math.log2(homeR * 1.04 * 2 * Math.PI * Math.cos(Math.min(LAT_MAX, Math.max(LAT_MIN, lat)) * Math.PI / 180) / 512);
// Halterung als SVG (Einheit: Globusradius = 100, Mittelpunkt 0,0): Halbmeridian (etwas mehr als ein Halbkreis) mit
// Gradteilung, Achsstifte mit Muttern, geschwungener Tragarm, gedrechselter Fuß. Farben über CSS-Variablen (index.html)
const STAND_SVG = (() => {
  const RM = 107, A0 = -9, A1 = 189, rad = d => d * Math.PI / 180;
  // Punkt auf dem Meridian im gedrehten System (Achse senkrecht), Winkel ab Nordpol im Uhrzeigersinn
  const pt = (r, a) => [r * Math.sin(rad(a)), -r * Math.cos(rad(a))];
  const arc = r => { const [x0, y0] = pt(r, A0), [x1, y1] = pt(r, A1); return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 1 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
  let ticks = '';
  for (let a = 0; a <= 180; a += 5) {
    const l = a % 30 === 0 ? 3.6 : a % 10 === 0 ? 2.4 : 1.4, [x0, y0] = pt(RM - 3.4, a), [x1, y1] = pt(RM - 3.4 + l, a);
    ticks += `M${x0.toFixed(2)} ${y0.toFixed(2)}L${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  // Mitte des Meridians (Äquator) auf dem Bildschirm: dort sitzt der Tragarm
  const t = rad(TILT), mx = (RM + 4) * Math.cos(t), my = (RM + 4) * Math.sin(t);
  // Tragarm als Spirale außerhalb des Globus: von der Säule (unten, Radius 134) zur Meridianmitte (Radius 111)
  const sp = (u, off) => { const r = 134 - 23 * u + off * (1 - .35 * u), f = rad(90 - (90 - TILT) * u); return [r * Math.cos(f), r * Math.sin(f)]; };
  const line = off => Array.from({length: 25}, (_, i) => sp(i / 24, off).map(v => v.toFixed(1)).join(' '));
  const outer = line(3.2), inner = line(-3.2).reverse();
  const arm = `M${outer.join('L')}L${inner.join('L')}Z`, armHi = `M${line(1.4).join('L')}`;
  return `<svg viewBox="-150 -150 300 350" aria-hidden="true"><defs>
  <linearGradient id="stM" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--st1)"/><stop offset=".35" stop-color="var(--st2)"/><stop offset=".55" stop-color="var(--st1)"/><stop offset="1" stop-color="var(--st3)"/></linearGradient>
  <linearGradient id="stH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--st3)"/><stop offset=".3" stop-color="var(--st1)"/><stop offset=".5" stop-color="var(--st2)"/><stop offset="1" stop-color="var(--st3)"/></linearGradient>
  <linearGradient id="stW" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--w3)"/><stop offset=".28" stop-color="var(--w1)"/><stop offset=".45" stop-color="var(--w2)"/><stop offset="1" stop-color="var(--w3)"/></linearGradient>
  <linearGradient id="stT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--w1)"/><stop offset="1" stop-color="var(--w2)"/></linearGradient>
  <radialGradient id="stS" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  <radialGradient id="stK" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="var(--st1)"/><stop offset=".55" stop-color="var(--st2)"/><stop offset="1" stop-color="var(--st3)"/></radialGradient></defs>
  <ellipse cx="0" cy="191" rx="92" ry="12" fill="url(#stS)"/>
  <!-- Fuß: runder, gedrechselter Sockel in leichter Draufsicht -->
  <path d="M-66 176 v7 a66 10 0 0 0 132 0 v-7 Z" fill="url(#stW)"/>
  <ellipse cx="0" cy="176" rx="66" ry="10" fill="url(#stT)"/>
  <path d="M-52 168 v5 a52 7.5 0 0 0 104 0 v-5 Z" fill="url(#stW)"/>
  <ellipse cx="0" cy="168" rx="52" ry="7.5" fill="url(#stT)"/>
  <ellipse cx="0" cy="168" rx="52" ry="7.5" fill="none" stroke="var(--st4)" stroke-opacity=".25" stroke-width=".6"/>
  <ellipse cx="0" cy="176" rx="64" ry="9.2" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width=".8"/>
  <!-- gedrechselte Säule mit Ringen -->
  <path d="M-15 168 c0-4 5-5 7-7 c-2-4-3-8-2-12 c1-4 3-6 3-9 c0-3-2-4-2-6 h18 c0 2-2 3-2 6 c0 3 2 5 3 9 c1 4 0 8-2 12 c2 2 7 3 7 7 Z" fill="url(#stH)"/>
  <rect x="-9.5" y="132" width="19" height="3.4" rx="1.5" fill="url(#stH)"/>
  <rect x="-11.5" y="158.5" width="23" height="3" rx="1.4" fill="url(#stH)"/>
  <!-- Tragarm: schwungvoller Bogen vom Sockel zur Meridianmitte -->
  <path d="${arm}" fill="url(#stH)"/>
  <path d="${armHi}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".9"/>
  <circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="5.6" fill="url(#stK)"/>
  <g transform="rotate(${TILT})">
    <!-- Achse mit Stiften und Muttern an den Polen -->
    <path d="M0 -114 V-99 M0 99 V114" stroke="url(#stH)" stroke-width="3.2" stroke-linecap="round"/>
    <!-- Halbmeridian: Messing-/Metallband mit Kanten, Glanzlinie und Gradteilung -->
    <path d="${arc(RM)}" fill="none" stroke="var(--st3)" stroke-width="8.4" stroke-linecap="round"/>
    <path d="${arc(RM)}" fill="none" stroke="url(#stM)" stroke-width="7" stroke-linecap="round"/>
    <path d="${arc(RM + 2.2)}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width=".8"/>
    <path d="${ticks}" stroke="var(--st4)" stroke-opacity=".7" stroke-width=".55"/>
    <path d="${arc(RM - 3.6)}" fill="none" stroke="var(--st4)" stroke-opacity=".5" stroke-width=".5"/>
    <circle cy="-${RM}" r="5" fill="url(#stK)"/><circle cy="-${RM}" r="1.6" fill="var(--st4)" opacity=".6"/>
    <circle cy="${RM}" r="5" fill="url(#stK)"/><circle cy="${RM}" r="1.6" fill="var(--st4)" opacity=".6"/>
  </g></svg>`;
})();
function initGlobe(active) {
  globe = new maplibregl.Map({container: 'globe', center: [10, 30], zoom: 1.4, bearing: -TILT, minZoom: -2, maxZoom: 5,
    // kippen nur begrenzt (Globus steckt in der Halterung), gilt für Ziehen und Kamerafahrten
    transformConstrain: (c, z) => ({center: new maplibregl.LngLat(c.lng, Math.min(LAT_MAX, Math.max(LAT_MIN, c.lat))).wrap(), zoom: Math.min(5, Math.max(-2, z))}),
    attributionControl: {compact: true, customAttribution: 'Natural Earth'}, dragRotate: false, touchPitch: false,
    style: {version: 8, projection: {type: 'globe'},
      // Atmosphärenschimmer um den Globus, er schwebt vor dem Sternenhimmel (#globe in index.html)
      sky: {'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 4, 0.8, 6, 0]},
      sources: {w: {type: 'geojson', data: 'data/world.json?v=' + V, promoteId: 'id'}, sea: globeTiles('sea'), relief: globeTiles('relief')},
      layers: [
        {id: 'ocean', type: 'background', paint: {'background-color': PAL[theme()].ocean}},
        {id: 'sea', type: 'raster', source: 'sea', paint: {'raster-opacity': RELIEF_OP[theme()].sea, 'raster-fade-duration': 0}},
        {id: 'land', type: 'fill', source: 'w', paint: {'fill-color': landColor(active)}},
        {id: 'relief', type: 'raster', source: 'relief', paint: {'raster-opacity': RELIEF_OP[theme()].relief, 'raster-fade-duration': 0}},
        {id: 'edge', type: 'line', source: 'w', paint: {'line-color': PAL[theme()].edge, 'line-width': 0.6, 'line-opacity': 0.75}},
        {id: 'glow', type: 'line', source: 'w', filter: ['==', ['get', 'id'], country || ''],
          paint: {'line-color': PAL[theme()].glow, 'line-width': 9, 'line-blur': 7, 'line-opacity': 0.8}}]}});
  globeActive = active;
  globe.on('load', () => glowOn(country));
  globe.touchZoomRotate.disableRotation();
  // Halterung an Lage und Größe der Globusscheibe anpassen (Mittelpunkt + größter Abstand projizierter Randpunkte)
  const stand = document.createElement('div'); stand.id = 'stand'; stand.innerHTML = STAND_SVG;
  $('globe').appendChild(stand);
  const dest = (lng, lat, deg) => {
    const p1 = lat * Math.PI / 180, d = deg * Math.PI / 180;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d));
    return [lng + Math.atan2(Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2)) * 180 / Math.PI, p2 * 180 / Math.PI];
  };
  const place = () => {
    const c = globe.getCenter(), p0 = globe.project(c);
    let r = 0;
    for (let a = 60; a <= 90; a += 1.5) { const q = globe.project(dest(c.lng, c.lat, a)); r = Math.max(r, Math.hypot(q.x - p0.x, q.y - p0.y)); }
    const k = r / 100;
    stand.style.transform = `translate(${p0.x - 150 * k}px,${p0.y - 150 * k}px) scale(${k})`;
  };
  globe.on('render', place);
  // Platz für die große Überschrift oben lassen
  // Platz für Überschrift (oben) und schwebende Länder-Kachel (rechts, nur auf breiten Bildschirmen) lassen
  const pad = () => {
    const ht = document.querySelector('.htitle'), card = document.querySelector('.hcard'), el = $('globe');
    const h = ht.offsetHeight, H = el.clientHeight, W = el.clientWidth;
    if (!h) return;
    // Freier Bereich: unter der Überschrift, über dem Blatt (Handy hochkant) bzw. links neben der Kachel
    const top = ht.offsetTop + h, bottom = SHEET.matches ? H - Math.min(card.offsetHeight, H / 2) : H;
    const right = !SHEET.matches && getComputedStyle(card).position === 'absolute' ? card.offsetWidth + 24 : 0;
    // Tischglobus samt Halterung ist etwa 3,2 Radien hoch (Achse oben 1,27 R, Fuß unten 1,9 R) und 2,5 Radien breit
    homeR = Math.max(40, Math.min((bottom - top - 16) / 3.25, (W - right - 24) / 2.6, 420));
    const cy = top + 8 + 1.3 * homeR;
    const p = {top: Math.round(Math.max(0, 2 * cy - H)), left: 0, right, bottom: Math.round(Math.max(0, H - 2 * cy))}, q = globe.getPadding();   // Mittelpunkt auf Höhe cy
    if (p.top === q.top && p.bottom === q.bottom && p.right === q.right) return;
    // setPadding/setZoom würden eine laufende Kamerafahrt (Land gewählt) abbrechen: dann danach anpassen
    if (globe.isMoving()) { globe.once('moveend', pad); return; }
    globe.jumpTo({padding: p, zoom: homeZoom(globe.getCenter().lat)});
  };
  pad(); addEventListener('resize', pad); padGlobe = pad;
  // Auf dem Handy ändern ein-/ausklappbare Kacheln ihre Größe: Abstand dann neu berechnen
  const ro = new ResizeObserver(() => pad());
  ro.observe(document.querySelector('.htitle')); ro.observe(document.querySelector('.hcard'));
  // Globus drehen klappt die Länder-Kachel auf dem Handy ein, damit man mehr sieht
  globe.on('dragstart', () => { if (MOB.matches) foldSheet(true); });
  compactAttrib(globe);
  // Leuchten pulsieren lassen und langsam drehen, bis jemand den Globus anfasst
  let ph = 0;
  const loop = () => {
    if (!$('home').hidden && globe.getLayer('glow')) {
      // nur pulsieren, wenn ein Land gewählt ist: sonst zeichnet der Globus ohne Grund jedes Bild neu (Akku)
      if (country) { ph += 0.04; globe.setPaintProperty('glow', 'line-opacity', 0.55 + 0.35 * Math.sin(ph)); }
      if (spin && !globe.isMoving()) { const c = globe.getCenter(); globe.setCenter([c.lng + 0.08, c.lat]); }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  const pause = () => { spin = false; clearTimeout(spinT); };
  for (const ev of ['mousedown', 'touchstart', 'wheel']) globe.getCanvas().addEventListener(ev, pause, {passive: true});
  let hov = null;
  globe.on('mousemove', 'land', e => {
    const f = e.features[0]; if (hov !== f.id) { if (hov) globe.setFeatureState({source: 'w', id: hov}, {hover: false}); hov = f.id; globe.setFeatureState({source: 'w', id: hov}, {hover: true}); }
    const tip = $('gtip'), ok = active.includes(f.id);
    tip.textContent = ok ? countryName(f.properties) : t('notAvail', {name: countryName(f.properties)}); tip.style.display = 'block';
    tip.style.left = e.point.x + 14 + 'px'; tip.style.top = e.point.y + 10 + 'px';
    globe.getCanvas().style.cursor = 'pointer';
  });
  globe.on('mouseleave', 'land', () => { if (hov) globe.setFeatureState({source: 'w', id: hov}, {hover: false}); hov = null; $('gtip').style.display = 'none'; globe.getCanvas().style.cursor = ''; });
  globe.on('click', 'land', e => {
    const f = e.features[0];
    if (active.includes(f.id)) selectCountry(f.id, true);
    else { spin = false; showInfo({...f.properties}); globe.easeTo({center: e.lngLat, duration: 900}); }
  });
}
function renderCountry() {
  const list = catalog.filter(c => c.country === country), cur = $('selDs').value;
  $('pickName').textContent = dsT(list[0], 'countryName');
  // Spezialebenen (über Verwaltungsgrenzen hinaus, z. B. Vorwahlbereiche) mit ★ und eigener Farbe
  $('selDs').innerHTML = list.map(c => `<option value="${esc(c.id)}"${c.special ? ' class="sp"' : ''}>${c.special ? '★ ' : ''}${esc(dsT(c, 'level'))} (${c.count})</option>`).join('');
  if (cur && list.some(c => c.id === cur)) $('selDs').value = cur;
  markSpecial();
  if (dsMeta) { $('dsTitle').textContent = dsT(dsMeta, 'countryName'); $('grpLabel').textContent = (!dsMeta.sups && dsT(dsMeta, 'groupLabel')) || t('area'); /* mit Obergruppen neutral „Gebiet“ */ }
  dsLabels();
}
function markSpecial() {
  const c = catalog.find(c => c.id === $('selDs').value), sp = !!(c && c.special);
  $('selDs').classList.toggle('special', sp);
  $('dsNote').hidden = !sp;
  if (sp) $('dsNote').textContent = '★ ' + t('special') + (dsT(c, 'note') ? ' ' + dsT(c, 'note') : '');
}
// Texte der Optionen, die je Land anders heißen (z. B. „Provinzgrenzen“ statt „Bundesländergrenzen“):
// optional in datasets.json unter labels.de / labels.en, sonst der Standardtext aus i18n.js
function dsLabels() {
  const own = dsMeta && dsMeta.labels && dsMeta.labels[lang()] || {};
  for (const k of ['merge', 'states', 'grp']) document.querySelector(`[data-i18n="${k}"]`).textContent = own[k] || t(k);
}
async function selectCountry(id, fly, dsId) {
  country = id; infoId = null; $('info').hidden = true; glowOn(id);
  renderCountry();
  if (dsId) $('selDs').value = dsId;
  $('pick').hidden = false; foldSheet(false);
  await loadDs($('selDs').value);
  if (country !== id || !ds) return;   // inzwischen ein anderes Land gewählt
  if (fly) { spin = false; const b = ds.bounds; globe.flyTo({center: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], zoom: homeZoom((b[1] + b[3]) / 2), duration: 1600}); }
}
function showHome() {
  if (g.mode === 'play') { g.mode = 'paused'; clearInterval(g.timer); }
  endRound(); stopHint(); $('result').hidden = true; $('home').hidden = false; showBest();
  globe.resize();
}

// ---------- Datensatz ----------
// Ladevorgänge zählen: nur der zuletzt gestartete gilt (schnell nacheinander gewählte Länder/Ebenen),
// und solange geladen wird, startet kein Spiel mit dem alten oder noch fehlenden Datensatz
let loadSeq = 0, loading = false;
function setLoading(on) { loading = on; for (const b of $('pick').querySelectorAll('.row .btn')) b.disabled = on; }
async function loadDs(id) {
  const seq = ++loadSeq;
  if (ds && ds.id === id) { setLoading(false); rebuild(); return; }
  setLoading(true);
  const meta = catalog.find(c => c.id === id);
  let data;
  try { data = await (await fetch(meta.file + '?v=' + V)).json(); }
  finally { if (seq === loadSeq) setLoading(false); }
  if (seq !== loadSeq) return;
  dsMeta = meta; ds = data;
  rawById = new Map(ds.regions.map(r => [r.id, r]));
  renderCountry(); showModeHint();
  $('optMerge').closest('label').hidden = !(ds.merge && ds.merge.length);
  $('optStates').closest('label').hidden = !ds.laender.features.length;
  state.clear(); ready = false; styleReady = false;
  rebuild(store.get('gq.group.' + ds.id));
  if (map) { map.setMaxBounds(null); map.setStyle(styleUrl()); }
}
const styleUrl = () => $('optStyle').value === 'road' ? ROAD_STYLE : atlasStyle();
function ensureMap() {
  if (map) return;
  map = new maplibregl.Map({container: 'map', style: styleUrl(), bounds: ds.bounds,
    fitBoundsOptions: {padding: 20}, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    renderWorldCopies: false, maxZoom: 13, attributionControl: {compact: true}});
  map.touchZoomRotate.disableRotation();
  window.quizMap = map;   // für Tests und Konsole
  map.addControl(new maplibregl.NavigationControl({showCompass: false}), 'bottom-right');
  map.on('style.load', onStyle);
  if (map.style && map.style._loaded) onStyle();   // Stil-Objekte laden synchron, vor dem Listener
  map.on('click', onClick);
  map.on('mousemove', onHover);
  map.on('mouseout', () => { $('tip').style.display = 'none'; });
  map.on('zoomend', updateDots);
  map.on('move', placeType);
  map.on('resize', limitBounds);
  compactAttrib(map);
}
// Handy: Quellenangabe der Karte zunächst eingeklappt (Tippen auf „i“ zeigt sie)
function compactAttrib(m) {
  if (!MOB.matches) return;
  const fold = () => { const a = m.getContainer().querySelector('.maplibregl-ctrl-attrib'); if (a) a.classList.remove('maplibregl-compact-show'); };
  m.once('load', fold); m.once('idle', fold);
}
// Ein-/Ausklappen: Länder-Kachel (Hauptmenü)
function foldSheet(fold) {
  const c = document.querySelector('.hcard'), b = $('bSheet');
  c.classList.toggle('collapsed', fold);
  b.setAttribute('aria-expanded', String(!fold)); b.dataset.i18nAria = b.dataset.i18nTitle = fold ? 'unfold' : 'fold';
  b.setAttribute('aria-label', t(b.dataset.i18nAria)); b.title = t(b.dataset.i18nAria);
}
// Ein-/Ausklappen: Ergebnis-Kachel
function foldResult(fold) {
  const b = $('bResTog');
  $('result').classList.toggle('min', fold);
  b.setAttribute('aria-expanded', String(!fold)); b.dataset.i18nAria = b.dataset.i18nTitle = fold ? 'unfold' : 'fold';
  b.setAttribute('aria-label', t(b.dataset.i18nAria)); b.title = t(b.dataset.i18nAria);
}

// ---------- Kartenebenen ----------
function onStyle() {
  styleReady = true;
  const road = $('optStyle').value === 'road';
  if (road) {
    for (const l of map.getStyle().layers) {
      if (DROP.test(l.id)) { map.removeLayer(l.id); continue; }
      if (l.type !== 'symbol') continue;
      // Ortsnamen auf Deutsch
      if (/"name/.test(JSON.stringify(map.getLayoutProperty(l.id, 'text-field')) || ''))
        map.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:de'], ['get', 'name']]);
    }
  }
  limitBounds();
  addLayers();
}
// Kachelbereich auf das Land plus Rand begrenzen: weniger Kacheln laden (neu bei Größenänderung, z. B. Handy drehen)
function limitBounds() {
  if (!map || !ds) return;
  const b = ds.bounds, px = (b[2] - b[0]) * 1.4 + 4, py = (b[3] - b[1]) * 0.6 + 2;
  let w = b[0] - px, so = b[1] - py, e = b[2] + px, n = b[3] + py;
  // Der erlaubte Bereich muss größer sein als der Bildschirm beim Blick aufs ganze Land, sonst lässt sich die Karte
  // nicht verschieben (große Länder wie USA und Kanada, Handy im Hoch- oder Querformat). Mindestens 1,1 Bildschirme.
  const cam = map.cameraForBounds([[b[0], b[1]], [b[2], b[3]]], {padding: mapPadding()}), cv = map.getContainer();
  if (cam) {
    const ws = 512 * 2 ** cam.zoom, dx = cv.clientWidth / ws * 360 * 0.55, dy = cv.clientHeight / ws * 0.55;
    const Y = lat => (1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) / 2;
    const lat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
    const cx = (b[0] + b[2]) / 2, cy = (Y(b[1]) + Y(b[3])) / 2;
    // Reicht der Platz auf einer Seite nicht (Datumsgrenze, Pol), den Rest auf der anderen Seite anhängen
    let lo = cx - dx, hi = cx + dx;
    if (lo < -179.9) hi += -179.9 - lo; if (hi > 179.9) lo -= hi - 179.9;
    let ys = cy + dy, yn = cy - dy;
    const yMax = Y(-85), yMin = Y(85);
    if (yn < yMin) ys += yMin - yn; if (ys > yMax) yn -= ys - yMax;
    w = Math.min(w, lo); e = Math.max(e, hi); so = Math.min(so, lat(Math.min(ys, yMax))); n = Math.max(n, lat(Math.max(yn, yMin)));
  }
  const cl = (v, m) => Math.max(-m, Math.min(m, v));   // nicht über Pol und Datumsgrenze hinaus
  // Längengrad knapp unter 180: genau ±180 sperrt in MapLibre das seitliche Verschieben (USA, Kanada)
  map.setMaxBounds([[cl(w, 179.9), cl(so, 85)], [cl(e, 179.9), cl(n, 85)]]);
}
function addLayers() {
  if (!ds || !styleReady || map.getSource('kreise')) { if (map.getSource('kreise')) applyOptions(); return; }
  const road = $('optStyle').value === 'road', c = road ? ROADC : PAL[theme()];
  map.addSource('kreise', {type: 'geojson', data: ds.kreise, promoteId: 'id', attribution: ds.attribution});   // Quellenangabe wechselt mit dem Datensatz
  map.addSource('laender', {type: 'geojson', data: ds.laender});
  map.addSource('mask', {type: 'geojson', data: ds.mask});
  map.addSource('border', {type: 'geojson', data: ds.border});
  map.addSource('dots', {type: 'geojson', promoteId: 'id', data: {type: 'FeatureCollection',
    features: ds.regions.filter(r => r.area < dotMax()).map(r => ({type: 'Feature', properties: {id: r.id, area: r.area}, geometry: {type: 'Point', coordinates: r.c}}))}});
  const fs = k => ['feature-state', k];
  const fill = ['match', ['coalesce', fs('s'), 'todo'],
    'ok1', COLORS.ok1, 'ok2', COLORS.ok2, 'ok3', COLORS.ok3, 'fail', COLORS.fail,
    'off', c.off, road ? 'rgba(0,0,0,0)' : c.todo];
  const color = ['case', ['boolean', fs('wrong'), false], COLORS.wrong, ['boolean', fs('blink'), false], COLORS.fail, ['boolean', fs('cur'), false], c.cur,
    ['boolean', fs('hover'), false], ['match', ['coalesce', fs('s'), 'todo'], 'todo', c.hover, fill], fill];
  const before = road ? firstSymbolLayer() : undefined;
  // Leere Karte: Nachbarländer als graue Landfläche (die Straßenkarte zeigt sie selbst)
  if (!road) {
    map.addLayer({id: 'mask-fill', type: 'fill', source: 'mask', paint: {'fill-color': c.mask, 'fill-antialias': false}});
    map.addLayer({id: 'mask-line', type: 'line', source: 'mask', paint: {'line-color': c.maskLine, 'line-width': 1}});
  }
  map.addLayer({id: 'k-fill', type: 'fill', source: 'kreise', paint: {'fill-color': color, 'fill-opacity': road ? 0.62 : 1}}, before);
  map.addLayer({id: 'k-line', type: 'line', source: 'kreise', paint: {'line-color': c.kLine, 'line-width': road ? 0.9 : 0.7}}, before);
  // Staatsgrenze deutlich dicker als die Grenzen der Bundesländer
  map.addLayer({id: 'l-line', type: 'line', source: 'laender', paint: {'line-color': c.lLine, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.2, 9, 2.2], 'line-dasharray': [3, 1.5]}}, before);
  map.addLayer({id: 'b-line', type: 'line', source: 'border', layout: {'line-join': 'round'}, paint: {'line-color': c.bLine, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 9, 5]}}, before);
  map.addLayer({id: 'd-circle', type: 'circle', source: 'dots', paint: {
    'circle-radius': 5, 'circle-stroke-width': 1.2, 'circle-stroke-color': c.dot,
    'circle-opacity': ['match', ['coalesce', fs('s'), 'todo'], 'off', 0, 1], 'circle-stroke-opacity': ['match', ['coalesce', fs('s'), 'todo'], 'off', 0, 1],
    'circle-color': ['case', ['boolean', fs('wrong'), false], COLORS.wrong, ['boolean', fs('blink'), false], COLORS.fail, ['boolean', fs('cur'), false], c.cur,
      ['match', ['coalesce', fs('s'), 'todo'], 'ok1', COLORS.ok1, 'ok2', COLORS.ok2, 'ok3', COLORS.ok3, 'fail', COLORS.fail, '#ffffff']]}});
  ready = true;
  for (const [id, s] of state) setFS(id, {s});
  if (g.mode === 'play' && g.typing && g.cur) setFlag(g.cur, 'cur', true);   // Markierung nach Stilwechsel/Kartenstart
  applyOptions(); updateDots(); fit();
}
function firstSymbolLayer() { const l = map.getStyle().layers.find(l => l.type === 'symbol'); return l && l.id; }
function applyOptions() {
  $('optLabels').closest('label').hidden = $('optStyle').value !== 'road';
  if (!ready) return;
  const vis = on => on ? 'visible' : 'none';
  map.setLayoutProperty('l-line', 'visibility', vis($('optStates').checked));
  map.setLayoutProperty('d-circle', 'visibility', vis($('optDots').checked));
  const labels = $('optLabels').checked;
  for (const l of map.getStyle().layers) if (l.type === 'symbol') map.setLayoutProperty(l.id, 'visibility', vis(labels));
}
// Punkte nur zeigen, solange das Gebiet auf dem Bildschirm kleiner als ~18 px ist; zusammengefasste Städte nie
function updateDots() {
  if (!ready) return;
  const lat = (ds.bounds[1] + ds.bounds[3]) / 2;
  const mpp = 78271.5 * Math.cos(lat * Math.PI / 180) / 2 ** map.getZoom();   // Meter pro Pixel
  const maxArea = (18 * mpp) ** 2 / 1e6;                                          // km²
  const hidden = [...canon].filter(([raw, c]) => raw !== c).map(([raw]) => raw);
  map.setFilter('d-circle', ['all', ['<', ['get', 'area'], maxArea], ['!', ['in', ['get', 'id'], ['literal', hidden]]]]);
}
const dotMax = () => ds.dotMax || 250;   // Gebiete unter dieser Fläche (km²) bekommen einen Klickpunkt
function setFS(raw, obj) { if (!ready) return; map.setFeatureState({source: 'kreise', id: raw}, obj); if (rawById.get(raw).area < dotMax()) map.setFeatureState({source: 'dots', id: raw}, obj); }
function setCls(id, s) { for (const m of members.get(id)) { state.set(m, s); setFS(m, {s}); } }
function setFlag(id, flag, on) { for (const m of members.get(id) || []) setFS(m, {[flag]: on}); }
// Schwerer Modus: während der Runde bleiben gefundene Gebiete unmarkiert
const hidden = () => g.mode === 'play' && g.hard;
function paint() { for (const r of regions) setCls(r.id, !g.scopeSet.has(r.id) ? 'off' : (!hidden() && g.res[r.id]) || 'todo'); }

// ---------- Gebietsliste (mit/ohne Zusammenfassen) ----------
function rebuild(keepGroup) {
  const merge = $('optMerge').checked ? ds.merge || [] : [];
  const into = new Map(merge.map(m => [m.city, m])), byCounty = new Map(merge.map(m => [m.county, m]));
  members.clear(); canon.clear(); regions = [];
  for (const r of ds.regions) {
    const m = into.get(r.id);
    if (m) { canon.set(r.id, m.county); continue; }
    canon.set(r.id, r.id);
    const mc = byCounty.get(r.id), city = mc && rawById.get(mc.city);
    regions.push(mc ? {...r, name: mc.name, bbox: [Math.min(r.bbox[0], city.bbox[0]), Math.min(r.bbox[1], city.bbox[1]), Math.max(r.bbox[2], city.bbox[2]), Math.max(r.bbox[3], city.bbox[3])]} : r);
  }
  for (const r of ds.regions) { const c = canon.get(r.id); if (!members.has(c)) members.set(c, []); members.get(c).push(r.id); }
  byId = new Map(regions.map(r => [r.id, r]));
  renderGroups(keepGroup || grpSel);
  const s = grpSel;
  g.mode = 'idle'; clearInterval(g.timer);
  g.scope = regions.filter(r => inSel(r, s)).map(r => r.id); g.scopeSet = new Set(g.scope); g.res = {};
  stopHint(); paint(); fit(); showBest(); updateDots();
}
// Auswahl „Gebiet“: alle ('*') oder beliebig viele Gruppen (z. B. Bayern + Baden-Württemberg) und Obergruppen
// (z. B. Inselgruppe, Wert mit Präfix „§“), mehrere Werte mit „|“ verbunden. Ein einzelner Wert entspricht der
// früheren Einfachauswahl, gespeicherte Auswahl und Bestwerte bleiben also gültig.
// Obergruppen stehen in datasets.json unter sups (Reihenfolge, off = in GeoGuessr kaum vertreten) und je Gebiet unter r.sup.
let grpSel = '*', grpOpts = [];
const inPart = (r, p) => r.group === p || (p[0] === '§' && r.sup === p.slice(1));
const inSel = (r, s) => s === '*' || s.split('|').some(p => inPart(r, p));
function renderGroups(prev) {
  const groups = [...new Set(regions.map(r => r.group))].sort((a, b) => a.localeCompare(b, 'de'));
  const count = s => regions.filter(r => inSel(r, s)).length;
  const sups = (dsMeta.sups || []).filter(x => regions.some(r => r.sup === x.name));
  grpOpts = [...sups.map(x => '§' + x.name), ...groups];
  // Auswahl übernehmen, soweit es die Werte noch gibt; Reihenfolge wie in der Liste (fester Schlüssel für Bestwerte)
  const want = new Set(String(prev || '*').split('|'));
  grpSel = grpOpts.filter(v => want.has(v)).join('|') || '*';
  const on = new Set(grpSel.split('|'));
  const opt = (v, label, extra = '') => `<label><input type="checkbox" value="${esc(v)}"${on.has(v) ? ' checked' : ''}><span>${esc(label)}${extra}</span><span class="n">${count(v)}</span></label>`;
  let html = `<label class="all"><input type="checkbox" value="*"${grpSel === '*' ? ' checked' : ''}><span>${esc(t('all', {n: regions.length}).replace(/\s*\(\d+\)$/, ''))}</span><span class="n">${regions.length}</span></label>`;
  if (sups.length) {
    html += `<div class="mhd">${esc(dsT(dsMeta, 'supLabel'))}</div>` + sups.map(x => opt('§' + x.name, x.name, x.off ? ` <span class="off">· ${esc(t('supOffShort'))}</span>` : '')).join('') +
      `<div class="mhd">${esc(dsT(dsMeta, 'groupsLabel') || dsT(dsMeta, 'groupLabel'))}</div>` + groups.map(gr => opt(gr, gr)).join('');
  } else html += groups.map(gr => opt(gr, gr)).join('');
  const pop = $('grpPop'), had = pop.contains(document.activeElement) && document.activeElement.value;
  pop.innerHTML = html;
  if (had) { const el = [...pop.querySelectorAll('input')].find(i => i.value === had); if (el) el.focus({preventScroll: true}); }
  $('grpTxt').textContent = grpSel === '*' ? t('all', {n: regions.length})
    : grpSel.split('|').map(v => v[0] === '§' ? v.slice(1) : v).join(', ') + ` (${count(grpSel)})`;
  $('grpField').hidden = groups.length < 2;   // z. B. Bundesländer: keine Unterteilung
  if ($('grpField').hidden) grpOpen(false);
  // Hinweis bei Obergruppen, die in GeoGuessr kaum vorkommen (Indonesien: Maluku, Papua)
  const offs = sups.filter(x => x.off && on.has('§' + x.name)).map(x => x.name);
  $('grpNote').hidden = !offs.length;
  if (offs.length) $('grpNote').textContent = t('supOff', {name: offs.join(', ')});
}
function grpOpen(open) { $('grpPop').hidden = !open; $('grpBtn').setAttribute('aria-expanded', open); }
// Haken setzen/entfernen: „Alle“ hebt die Einzelauswahl auf; ohne Haken gilt wieder „Alle“
function grpToggle(v, checked) {
  let on = grpSel === '*' ? [] : grpSel.split('|');
  if (v === '*') on = [];
  else on = checked ? [...on, v] : on.filter(x => x !== v);
  rebuild(on.length ? on.join('|') : '*');
}
const bestKey = () => `gq.best.${ds.id}.${grpSel}${$('optMerge').checked ? '.m' : ''}${$('optHard').checked ? '.h' : ''}${gameMode() === 'type' ? '.t' : ''}`;
// Spielmodus: „Auswählen“ (Name lesen, Gebiet anklicken) oder „Eingeben“ (Gebiet markiert, Namen tippen)
const gameMode = () => (document.querySelector('input[name=gmode]:checked') || {}).value || 'click';
// Spezialebenen mit Zahlen als Namen (z. B. Vorwahlen): beim Eingeben wird die Nummer abgefragt
const isCode = () => !!ds && ds.regions.every(r => /^\d+$/.test(r.name));
function showModeHint() { $('modeHint').textContent = t(gameMode() === 'click' ? 'modeHintClick' : isCode() ? 'modeHintTypeCode' : 'modeHintType'); }

// ---------- Spiel ----------
function start(ids) {
  if (loading || !ds) return;
  $('home').hidden = true; ensureMap();
  const sel = grpSel;
  store.set('gq.ds', ds.id); store.set('gq.group.' + ds.id, sel);
  g.key = ids ? '' : bestKey();   // „Fehler üben“ zählt nicht für Bestwerte
  if (!ids) ids = regions.filter(r => inSel(r, sel)).map(r => r.id);
  g.scope = ids; g.scopeSet = new Set(ids); g.order = shuffle(ids.slice()); g.pos = -1; g.triesBy = {};
  g.hard = $('optHard').checked; g.typing = gameMode() === 'type';
  if (g.cur) setFlag(g.cur, 'cur', false); g.cur = null;
  $('wrap').classList.add('playing');
  g.res = {}; g.result = null; g.clicks = 0; g.mode = 'play'; g.elapsed = 0; g.t0 = performance.now();
  clearInterval(g.timer); g.timer = setInterval(tick, 250);
  $('result').hidden = true;
  stopHint(); paint(); map.resize(); fit(); next(); stats();
}
function explore() {
  if (loading || !ds) return;
  $('home').hidden = true; ensureMap(); endRound(); map.resize();
  rebuild();   // Gebiete der aktuellen Auswahl (nicht die der letzten Runde, z. B. nach „Fehler üben“)
  setAsk('askExplore'); $('askGrp').textContent = '';
}
// Nächste (dir = 1) oder vorherige (dir = -1) noch offene Region in der Reihenfolge der Runde
function go(dir) {
  const n = g.order.length;
  for (let k = 1; k <= n; k++) {
    const i = ((g.pos + dir * k) % n + n) % n;
    if (!g.res[g.order[i]] && (g.order[i] !== g.cur || k === n && n === 1)) { show(i); return true; }
  }
  return false;
}
function next() { if (!go(1)) finish(); }
function show(i) {
  stopHint(); if (g.cur) setFlag(g.cur, 'cur', false);
  g.pos = i; g.cur = g.order[i]; g.tries = g.triesBy[g.cur] || 0;
  const r = byId.get(g.cur);
  $('askGrp').textContent = $('optGrp').checked ? r.group : '';
  if (g.typing) {
    g.ask = isCode() ? 'askTypeCode' : 'askType'; $('askName').textContent = t(g.ask); $('askVerb').hidden = true;
    setFlag(g.cur, 'cur', true); focusRegion(r);
    $('typeIn').value = ''; placeType(); $('typeIn').focus({preventScroll: true});
  } else {
    g.ask = null; $('askName').textContent = r.name; $('askVerb').hidden = false;
    if (g.tries >= 3) startHint(g.cur);
  }
}
// Spieler wechselt mit den Pfeilen die Region (zählt nicht als Versuch)
function skip(dir) { if (g.mode === 'play' && g.cur && go(dir)) stats(); }
function endRound() {
  if (g.cur) setFlag(g.cur, 'cur', false);
  $('wrap').classList.remove('playing'); $('typeBox').hidden = true;
}
// Eingeben: markierte Region ins Bild holen (und heranzoomen, wenn sie winzig ist)
function focusRegion(r) {
  const b = r.bbox, cam = map.cameraForBounds([[b[0], b[1]], [b[2], b[3]]], {padding: mapPadding()});
  if (!cam) return;
  const p1 = map.project([b[0], b[3]]), p2 = map.project([b[2], b[1]]);
  const size = Math.max(Math.abs(p2.x - p1.x), Math.abs(p2.y - p1.y));
  const vb = map.getBounds(), vis = vb.contains([b[0], b[1]]) && vb.contains([b[2], b[3]]);
  if (vis && size >= 22) return;
  const zoom = size < 22 ? Math.max(map.getZoom(), cam.zoom - 3) : Math.min(map.getZoom(), cam.zoom);
  map.easeTo({center: cam.center, zoom, duration: 700});
}
// Eingabefeld über der markierten Region halten (auch beim Verschieben/Zoomen)
function placeType() {
  const tb = $('typeBox');
  if (!map || g.mode !== 'play' || !g.typing || !g.cur) { tb.hidden = true; return; }
  const w = $('wrap').getBoundingClientRect(), ask = document.querySelector('.ask').getBoundingClientRect();
  const p = map.project(byId.get(g.cur).c), half = tb.offsetWidth / 2 || 140;
  tb.hidden = false;
  tb.style.left = Math.min(Math.max(p.x, half + 8), w.width - half - 8) + 'px';
  // Zu nah an der Frageleiste: Feld unter den Punkt klappen, damit es die Region nicht verdeckt
  const below = p.y - (tb.offsetHeight || 56) - 24 < ask.bottom - w.top;
  tb.classList.toggle('below', below);
  tb.style.top = Math.min(Math.max(p.y, ask.bottom - w.top + 8), w.height - 8) + 'px';
}
// Namensvergleich: Groß-/Kleinschreibung, Akzente, Leer- und Satzzeichen egal; ä = ae; kleine Tippfehler erlaubt
const norm = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
function lev(a, b) {
  let prev = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
// auch ohne Zusatz in Klammern („München (Stadt)“) und ohne „Kota“/„Kabupaten“ davor
const variants = name => new Set([name, name.replace(/\s*\(.*?\)/g, ''), name.replace(/^(Kota|Kabupaten|Kab\.)\s+/i, '')].map(norm));
function matches(input, name, others = []) {
  const a = norm(input), vs = variants(name);
  if (vs.has(a)) return true;
  // Tippfehler nur verzeihen, wenn die Eingabe nicht genau ein anderes Gebiet ist (North/South Carolina, Hamburg/Harburg)
  if (others.some(o => variants(o).has(a))) return false;
  return [...vs].some(b => !/^\d+$/.test(b) && b.length >= 5 && lev(a, b) <= (b.length >= 10 ? 2 : 1));
}
function submitType(e) {
  e.preventDefault();
  if (g.mode !== 'play' || !g.typing || !g.cur || !norm($('typeIn').value)) return;
  const id = g.cur, r = byId.get(id);
  g.clicks++;
  if (matches($('typeIn').value, r.name, regions.filter(o => o.id !== id).map(o => o.name))) {
    const cls = ['ok1', 'ok2', 'ok3'][g.tries] || 'fail';
    g.res[id] = cls; setFlag(id, 'cur', false); setCls(id, cls);
    if (g.hard) setTimeout(() => { if (hidden()) setCls(id, 'todo'); }, 700);
    SFX.ok(); toast(t('correct', {name: r.name}), true);
    next();
  } else {
    g.tries++; g.triesBy[id] = g.tries; SFX.bad();
    const tb = $('typeBox'); tb.classList.remove('shake'); void tb.offsetWidth; tb.classList.add('shake');
    $('typeIn').select();
    if (g.tries >= 3) {   // nach drei Fehlversuchen: Lösung zeigen, weiter zur nächsten Region
      g.res[id] = 'fail'; setFlag(id, 'cur', false); setCls(id, 'fail');
      if (g.hard) setTimeout(() => { if (hidden()) setCls(id, 'todo'); }, 700);
      toast(t('solution', {name: r.name}));
      next();
    } else toast(t('wrongType', {n: 3 - g.tries}));
  }
  stats();
}
function answer(id) {
  if (g.mode !== 'play' || !g.scopeSet.has(id) || (g.res[id] && !g.hard)) return;
  if (id === g.cur) {
    g.clicks++;
    const cls = ['ok1', 'ok2', 'ok3'][g.tries] || 'fail';
    stopHint(); g.res[id] = cls; setCls(id, cls); SFX.ok();
    if (g.hard) setTimeout(() => { if (hidden()) setCls(id, 'todo'); }, 700);   // nur kurz aufleuchten
    next();
  } else {
    // höchstens drei Fehlklicks je Region zählen; danach blinkt die Lösung und weitere Fehlklicks sind frei
    if (g.tries < 3) { g.clicks++; g.tries++; g.triesBy[g.cur] = g.tries; }
    SFX.bad();
    setFlag(id, 'wrong', true); setTimeout(() => setFlag(id, 'wrong', false), 650);
    toast(t('wrong', {name: byId.get(id).name}));
    if (g.tries >= 3 && !g.hint) startHint(g.cur);
  }
  stats();
}
function startHint(id) {
  let on = false;
  g.hint = {id, t: setInterval(() => { on = !on; setFlag(id, 'blink', on); }, 400)};
  const b = byId.get(id).bbox, c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  if (!map.getBounds().contains(c)) map.easeTo({center: c});
}
function stopHint() { if (!g.hint) return; clearInterval(g.hint.t); setFlag(g.hint.id, 'blink', false); g.hint = null; }
// Ergebnis-Karte zeichnen (auch erneut nach einem Sprachwechsel)
function renderResult() {
  const {score, miss, best} = g.result;
  $('resTitle').textContent = t(score === 100 ? 'resPerfect' : score >= 80 ? 'resStrong' : 'resDone');
  $('resScore').textContent = score + ' %'; $('resTime').textContent = fmt(g.elapsed);
  const cnt = k => g.scope.filter(id => g.res[id] === k).length;
  $('resLegend').innerHTML = LABEL_KEYS.map(k =>
    `<span class="sw" style="background:${COLORS[k]}"></span><span>${esc(t(k))}</span><span class="n">${cnt(k)}</span>`).join('');
  $('resMiss').innerHTML = miss.map(id => `<li><span class="sw" style="background:${COLORS[g.res[id]]}"></span>${esc(byId.get(id).name)}</li>`).join('');
  $('bMiss').hidden = !miss.length; $('bMiss').textContent = t('practiseN', {n: miss.length});
  $('resBest').textContent = !best ? '' : best.kind === 'bestWas' ? t('bestWas', {s: best.b.score, t: fmt(best.b.time)}) : t(best.kind);
}
function setAsk(k) { g.ask = k; $('askName').textContent = t(k); $('askVerb').hidden = true; }
function finish() {
  endRound(); g.mode = 'done'; clearInterval(g.timer); tick(); paint();
  const n = g.scope.length, good = g.scope.filter(id => g.res[id] !== 'fail').length;
  const score = Math.round(100 * good / Math.max(g.clicks, 1));
  setAsk('askFinished'); $('askGrp').textContent = '';
  const order = ['fail', 'ok3', 'ok2'];
  const miss = g.scope.filter(id => g.res[id] !== 'ok1')
    .sort((a, b) => order.indexOf(g.res[a]) - order.indexOf(g.res[b]) || byId.get(a).name.localeCompare(byId.get(b).name, 'de'));
  let best = null;
  if (g.key) {
    const b = store.get(g.key);
    const better = !b || score > b.score || score === b.score && g.elapsed < b.time;
    if (better) store.set(g.key, {score, time: g.elapsed, n});
    best = better ? {kind: b ? 'newBest' : 'firstRun'} : {kind: 'bestWas', b};
  }
  g.lastMiss = miss;
  g.result = {score, miss, best};
  renderResult();
  foldResult(false); $('result').hidden = false;
}

// ---------- Anzeige ----------
const toastT = {};
function toast(msg, good, el = 'toast') {
  const t = $(el), ask = document.querySelector('.ask');
  if (el === 'toast' && ask && $('home').hidden) t.style.top = ask.getBoundingClientRect().bottom - $('wrap').getBoundingClientRect().top + 10 + 'px';
  t.textContent = msg; t.classList.add('on'); t.classList.toggle('good', !!good);   // nicht „info“: die Klasse gehört dem ⓘ-Symbol
  clearTimeout(toastT[el]); toastT[el] = setTimeout(() => t.classList.remove('on'), 1800);
}
function stats() {
  $('sProg').textContent = `${Object.keys(g.res).length} / ${g.scope.length}`;
  const good = Object.values(g.res).filter(v => v !== 'fail').length;
  $('sScore').textContent = g.clicks ? Math.round(100 * good / g.clicks) + ' %' : '–';
}
function tick() { if (g.mode === 'play') g.elapsed = performance.now() - g.t0; $('sTime').textContent = fmt(g.elapsed); }
function showBest() { if (!ds) return; const b = store.get(bestKey()); $('best').textContent = b ? t('bestHere', {s: b.score, t: fmt(b.time)}) : ''; }
// Abstand zum Kartenrand: oben Platz für die schwebende Aufgabenleiste lassen
function mapPadding() {
  const ask = document.querySelector('.ask'), wrap = $('wrap');
  const top = ask && wrap ? Math.max(0, ask.getBoundingClientRect().bottom - wrap.getBoundingClientRect().top) : 0;
  return {top: top + 16, bottom: 20, left: 20, right: 20};
}
function fit() {
  if (!map || !g.scope.length) return;
  let w = 180, s = 90, e = -180, n = -90;
  for (const id of g.scope) { const b = byId.get(id).bbox; w = Math.min(w, b[0]); s = Math.min(s, b[1]); e = Math.max(e, b[2]); n = Math.max(n, b[3]); }
  map.fitBounds([w, s, e, n], {padding: mapPadding(), duration: 0});
}

// ---------- Klicks & Hover ----------
function regionAt(point) {
  if (!ready) return null;
  const box = [[point.x - 3, point.y - 3], [point.x + 3, point.y + 3]];
  const dots = map.queryRenderedFeatures(box, {layers: ['d-circle']}).filter(f => g.scopeSet.has(canon.get(f.properties.id)) || g.mode !== 'play');
  const f = dots[0] || map.queryRenderedFeatures(point, {layers: ['k-fill']})[0];
  return f ? canon.get(f.properties.id) : null;
}
function onClick(e) {
  const id = regionAt(e.point); if (!id) return;
  if (g.mode === 'play') { if (g.typing) $('typeIn').focus(); else answer(id); }
  else if ($('result').hidden) {   // Erkunden/Ergebnis ansehen: Name groß in der Leiste oben, Gruppe darüber
    const r = byId.get(id); g.ask = null;
    $('askName').textContent = r.name; $('askGrp').textContent = r.group || '';
  }
}
let hovered = null;
function onHover(e) {
  const id = regionAt(e.point), tip = $('tip');
  if (hovered !== id) { if (hovered) setFlag(hovered, 'hover', false); hovered = id; if (id && g.mode === 'play' && !g.typing && (!g.res[id] || g.hard) && g.scopeSet.has(id)) setFlag(id, 'hover', true); }
  const show = id && (g.mode !== 'play' ? g.scopeSet.has(id) : !!g.res[id] && !g.hard);
  if (!show) { tip.style.display = 'none'; return; }
  tip.textContent = byId.get(id).name; tip.style.display = 'block';
  tip.style.left = e.originalEvent.clientX + 14 + 'px'; tip.style.top = e.originalEvent.clientY + 12 + 'px';
}

// ---------- Bedienung ----------
$('pick').onsubmit = e => { e.preventDefault(); start(); };
$('bExplore').onclick = explore;
$('selDs').onchange = () => { markSpecial(); loadDs($('selDs').value); };
$('grpBtn').onclick = () => grpOpen($('grpPop').hidden);
$('grpPop').onchange = e => { if (e.target.matches('input')) grpToggle(e.target.value, e.target.checked); };
document.addEventListener('pointerdown', e => { if (!$('grpPop').hidden && !$('selGroup').contains(e.target)) grpOpen(false); });
$('selGroup').addEventListener('keydown', e => { if (e.key === 'Escape' && !$('grpPop').hidden) { e.stopPropagation(); grpOpen(false); $('grpBtn').focus(); } });
$('bPrev').onclick = () => skip(-1); $('bNext').onclick = () => skip(1);
$('typeBox').onsubmit = submitType;
for (const el of document.querySelectorAll('input[name=gmode]')) el.onchange = () => { store.set('gq.gmode', gameMode()); showModeHint(); showBest(); };
$('bHome').onclick = showHome; $('bResHome').onclick = showHome;
const openSettings = () => { $('settings').hidden = false; };
$('bGear').onclick = openSettings; $('bGear2').onclick = openSettings;
$('setForm').onsubmit = e => { e.preventDefault(); $('settings').hidden = true; };
$('settings').onclick = e => { if (e.target === $('settings')) $('settings').hidden = true; };
$('optStyle').onchange = () => { store.set('gq.style', $('optStyle').value); applyOptions(); if (map) { ready = false; styleReady = false; map.setMaxBounds(null); map.setStyle(styleUrl()); } };
// Info-Symbol in einer Schalterzeile: Tippen zeigt die Erklärung, schaltet aber nicht um
for (const el of document.querySelectorAll('.info')) el.addEventListener('click', e => { e.preventDefault(); el.focus(); });
for (const [k, id] of OPTS) $(id).addEventListener('change', () => { store.set('gq.' + k, $(id).checked); applyOptions(); });
// Farbthema-Knöpfe (Hauptmenü und Spiel): hell ↔ dunkel, die Wahl wird gespeichert und gilt vor der Systemeinstellung
for (const b of document.querySelectorAll('[data-theme-toggle]')) b.onclick = () => { store.set('gq.theme', theme() === 'dark' ? 'light' : 'dark'); applyTheme(); };
$('optMerge').addEventListener('change', () => { if (g.mode !== 'play' && ds) rebuild(); });
// Sprach-Knöpfe (Hauptmenü und Spiel): Deutsch ↔ Englisch, die Flagge zeigt die aktuelle Sprache
for (const b of document.querySelectorAll('[data-lang-toggle]')) b.onclick = () => {
  const l = lang() === 'de' ? 'en' : 'de'; store.set('gq.lang', l); document.documentElement.lang = l; applyLang();
};
$('bAgain').onclick = () => start();
$('bMiss').onclick = () => start(g.lastMiss);
// Handy: Kacheln und Menüs ein- und ausklappen
$('bSheet').onclick = () => foldSheet(!document.querySelector('.hcard').classList.contains('collapsed'));
$('bResTog').onclick = () => foldResult(!$('result').classList.contains('min'));
$('bIntro').onclick = () => { const h = document.querySelector('.htitle'), open = h.classList.toggle('open'); $('bIntro').setAttribute('aria-expanded', String(open)); if (open && SHEET.matches) foldSheet(true); };
$('bLeg').onclick = () => $('bLeg').setAttribute('aria-expanded', String($('legend').classList.toggle('open')));
$('bMore').onclick = () => $('bMore').setAttribute('aria-expanded', String($('btns').classList.toggle('open')));
document.addEventListener('pointerdown', e => {   // Tippen daneben schließt offene Menüs
  if (!e.target.closest('#btns')) { $('btns').classList.remove('open'); $('bMore').setAttribute('aria-expanded', 'false'); }
  if (!e.target.closest('#bLeg, #legend')) { $('legend').classList.remove('open'); $('bLeg').setAttribute('aria-expanded', 'false'); }
});
// Kurzer Klick-Ton für Knöpfe (nicht für „Antwort prüfen“, das hat seinen eigenen Ton)
document.addEventListener('click', e => { if (e.target.tagName === 'INPUT') return; const b = e.target.closest('button, .seg label, .chip'); if (b && !b.closest('#typeBox')) SFX.click(); }, true);
$('bLook').onclick = () => { $('result').hidden = true; setAsk('askLook'); };
addEventListener('keydown', e => {
  if (e.key === 'Escape') $('settings').hidden = true;
  // Pfeiltasten wechseln die Region (nicht während man im Eingabefeld tippt)
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && g.mode === 'play' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) skip(e.key === 'ArrowLeft' ? -1 : 1);
});

// ---------- Hilfen ----------
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function fmt(ms) { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])); }

init().catch(err => { setAsk('loadErr'); console.error(err); });
}
