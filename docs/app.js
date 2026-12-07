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
const APP_VERSION = '1.13.1-dev';   // siehe CHANGELOG.md; Entwicklungsstände auf dev mit Zusatz „-dev“
const V = APP_VERSION;             // Cache-Busting für Datendateien
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  // Jede Änderung bekommt einen Zeitstempel (gq._ts), damit die Cloud-Synchronisierung (cloud.js) weiß, was neuer ist
  set(k, v, ts = Date.now()) {
    try { localStorage.setItem(k, JSON.stringify(v)); const m = store.get('gq._ts') || {}; m[k] = ts; localStorage.setItem('gq._ts', JSON.stringify(m)); } catch {}
    if (window.Cloud) Cloud.changed(k);
  }
};
const OPTS = [['labels', 'optLabels'], ['merge', 'optMerge'], ['dots', 'optDots'], ['states', 'optStates'], ['grp', 'optGrp'], ['hard', 'optHard'], ['sound', 'optSound'], ['facts', 'optFacts'], ['noBorders', 'optNoBorders']];

// ---------- Wiederholen: verteiltes Wiederholen mit Leitner-Stufen ----------
// Je Ebene in localStorage unter gq.srs.<Ebene>: {Region-ID: [Stufe, fällig am Tag, geändert (ms)]}, gilt für beide Spielmodi.
// Der Zeitstempel entscheidet beim Abgleich zwischen Geräten, welcher Eintrag gilt (ältere Einträge haben keinen).
// Jede Antwort jeder Runde zählt: beim 1. Versuch richtig und fällig = eine Stufe weiter (Abstand SRS_DAYS),
// beim 2. Versuch = eine Stufe zurück (mind. 1), beim 3. Versuch oder nicht gefunden = Stufe 0 (heute wieder fällig).
// Noch nicht fällige Regionen rücken nicht vor (sonst würde tägliches Durchspielen die Abstände aufblähen).
const SRS_DAYS = [0, 1, 3, 7, 14, 30], SRS_SURE = 3;   // ab Stufe 3 (7 Tage) gilt eine Region als sicher
const today = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); };   // Tag nach Ortszeit
const srsKey = id => 'gq.srs.' + id;
let srs = {};   // Fortschritt der geladenen Ebene
function srsMark(id, cls) {
  if (!ds) return;
  const e = srs[id], d = today(), top = SRS_DAYS.length - 1;
  let b;
  if (cls === 'ok1') { if (e && e[1] > d) return; b = e ? Math.min(e[0] + 1, top) : 1; }
  else if (cls === 'ok2') b = Math.max(1, (e ? e[0] : 1) - 1);
  else b = 0;
  srs[id] = [b, d + SRS_DAYS[b], Date.now()];
  store.set(srsKey(ds.id), srs);
}
// Fällige Regionen einer Ebene ohne sie zu laden (für die Länder-Chips und die Ebenen-Liste)
const dueIn = dsId => { const d = today(); return Object.values(store.get(srsKey(dsId)) || {}).filter(e => e[1] <= d).length; };
const dueIds = () => { const d = today(); return regions.filter(r => inSel(r, grpSel) && srs[r.id] && srs[r.id][1] <= d).map(r => r.id); };
function renderSrs() {
  if (!ds) return;
  const d = today(), sel = regions.filter(r => inSel(r, grpSel));
  let due = 0, sure = 0, learn = 0, tom = 0;
  for (const r of sel) {
    const e = srs[r.id]; if (!e) continue;
    if (e[1] <= d) due++; else if (e[1] === d + 1) tom++;
    if (e[0] >= SRS_SURE) sure++; else learn++;
  }
  const fresh = sel.length - sure - learn, other = grpSel === '*' ? 0 : regions.filter(r => !inSel(r, grpSel) && srs[r.id] && srs[r.id][1] <= d).length;
  $('srs').classList.toggle('due', due > 0);
  $('srsDue').textContent = due; $('bReview').disabled = !due;
  const pct = n => (100 * n / Math.max(sel.length, 1)).toFixed(2) + '%';
  $('srsBar').innerHTML = sure + learn ? `<i style="width:${pct(sure)};background:${COLORS.ok1}"></i><i style="width:${pct(learn)};background:${COLORS.ok2}"></i>` : '';
  const k = (n, c, l) => `<span class="k" style="--c:${c}"><b>${n}</b> ${esc(t(l))}</span>`;
  $('srsTxt').innerHTML = !(sure + learn) ? esc(t('srsEmpty'))
    : k(sure, COLORS.ok1, 'srsSure') + k(learn, COLORS.ok2, 'srsLearn') + k(fresh, 'var(--line2)', 'srsNew') +
      '<br>' + esc([!due && t('srsNone'), tom && t('srsTomorrow', {n: tom}), other && t('srsElse', {n: other})].filter(Boolean).join(' '));
}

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
  // Abzeichen am Land: so viele Regionen sind heute zum Wiederholen fällig (alle Ebenen zusammen)
  $('chips').innerHTML = countries.map(id => {
    const n = catalog.filter(c => c.country === id).reduce((a, c) => a + dueIn(c.id), 0);
    return `<button class="chip" type="button" data-c="${esc(id)}">${esc(dsT(catalog.find(c => c.country === id), 'countryName'))}${n ? `<span class="due" title="${esc(t('chipDue', {n}))}" aria-label="${esc(t('chipDue', {n}))}">${n}</span>` : ''}</button>`;
  }).join('');
}
// Alle Texte in der gewählten Sprache setzen (beim Start und beim Umschalten)
function applyLang() {
  document.title = t('pageTitle');
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
  for (const el of document.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  for (const el of document.querySelectorAll('[data-i18n-ph]')) el.placeholder = t(el.dataset.i18nPh);
  for (const el of document.querySelectorAll('.ver')) el.textContent = t('version', {v: APP_VERSION});
  if (window.Cloud) Cloud.render();
  if (!catalog.length) return;
  renderChips();
  if (country) renderCountry(); else dsLabels();
  if (ds) showModeHint();
  renderInfo();
  if (ds) { renderGroups(grpSel); showBest(); renderSrs(); }
  if (g.ask) $('askName').textContent = t(g.ask);
  if (g.result) renderResult();
  if (factId && !$('fact').hidden) showFact(factId, factCls);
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
// Halterung als gerendertes Bild aus Blender (blender/globusstaender.py): Halbmeridian mit Gradteilung, Achsstifte mit
// Muttern, Spiral-Tragarm, gedrechselter Fuß. Bildausschnitt wie bisher in Globusradien = 100 (-150…150 × -150…200),
// Globusmittelpunkt bei (150|150). Hell: Messing auf Nussholz, dunkel: Stahl auf nachtblauem Lack
const STAND_HTML = `<img class="st-l" src="staender-hell.webp?v=${V}" alt="" decoding="async"><img class="st-d" src="staender-dunkel.webp?v=${V}" alt="" decoding="async">`;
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
  const stand = document.createElement('div'); stand.id = 'stand'; stand.innerHTML = STAND_HTML;
  $('globe').appendChild(stand);
  const dest = (lng, lat, deg) => {
    const p1 = lat * Math.PI / 180, d = deg * Math.PI / 180;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d));
    return [lng + Math.atan2(Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2)) * 180 / Math.PI, p2 * 180 / Math.PI];
  };
  // Lage der Globusscheibe auf dem Bildschirm: MapLibre meldet auch für Klicks ins All daneben ein Land
  // (Punkt wird auf den Horizont abgebildet), darum zählen Klick und Hover nur auf der Scheibe
  let disc = null;
  const onDisc = p => !disc || Math.hypot(p.x - disc.x, p.y - disc.y) <= disc.r;
  const place = () => {
    const c = globe.getCenter(), p0 = globe.project(c);
    let r = 0;
    for (let a = 60; a <= 90; a += 1.5) { const q = globe.project(dest(c.lng, c.lat, a)); r = Math.max(r, Math.hypot(q.x - p0.x, q.y - p0.y)); }
    const k = r / 100;
    stand.style.transform = `translate(${p0.x - 150 * k}px,${p0.y - 150 * k}px) scale(${k})`;
    disc = {x: p0.x, y: p0.y, r};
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
  const unhover = () => { if (hov) globe.setFeatureState({source: 'w', id: hov}, {hover: false}); hov = null; $('gtip').style.display = 'none'; globe.getCanvas().style.cursor = ''; };
  globe.on('mousemove', 'land', e => {
    if (!onDisc(e.point)) { unhover(); return; }
    const f = e.features[0]; if (hov !== f.id) { if (hov) globe.setFeatureState({source: 'w', id: hov}, {hover: false}); hov = f.id; globe.setFeatureState({source: 'w', id: hov}, {hover: true}); }
    const tip = $('gtip'), ok = active.includes(f.id);
    tip.textContent = ok ? countryName(f.properties) : t('notAvail', {name: countryName(f.properties)}); tip.style.display = 'block';
    tip.style.left = e.point.x + 14 + 'px'; tip.style.top = e.point.y + 10 + 'px';
    globe.getCanvas().style.cursor = 'pointer';
  });
  globe.on('mouseleave', 'land', unhover);
  globe.on('click', 'land', e => {
    if (!onDisc(e.point)) return;
    const f = e.features[0];
    if (active.includes(f.id)) selectCountry(f.id, true);
    else { spin = false; showInfo({...f.properties}); globe.easeTo({center: e.lngLat, duration: 900}); }
  });
}
function renderCountry() {
  const list = catalog.filter(c => c.country === country), cur = $('selDs').value;
  $('pickName').textContent = dsT(list[0], 'countryName');
  // Spezialebenen (über Verwaltungsgrenzen hinaus, z. B. Vorwahlbereiche) mit ★ und eigener Farbe
  $('selDs').innerHTML = list.map(c => `<option value="${esc(c.id)}"${c.special ? ' class="sp"' : ''}>${c.special ? '★ ' : ''}${esc(dsT(c, 'level'))} (${c.count})${(n => n ? ' · ' + esc(t('dueOpt', {n})) : '')(dueIn(c.id))}</option>`).join('');
  if (cur && list.some(c => c.id === cur)) $('selDs').value = cur;
  markSpecial();
  if (dsMeta) { $('dsTitle').textContent = dsT(dsMeta, 'countryName') + (g.review && g.mode === 'play' ? ' · ' + t('reviewTag') : ''); $('grpLabel').textContent = (!dsMeta.sups && dsT(dsMeta, 'groupLabel')) || t('area'); /* mit Obergruppen neutral „Gebiet“ */ }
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
  endRound(); stopHint(); hideFact(); $('result').hidden = true; $('home').hidden = false; showBest();
  renderChips(); if (country) renderCountry(); renderSrs();   // Fälligkeiten haben sich in der Runde geändert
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
  dsMeta = meta; ds = data; srs = store.get(srsKey(ds.id)) || {}; facts = {};
  if (meta.facts) loadFacts(meta, seq);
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
  // Grenzen ausblenden geht nur auf der Straßenkarte (auf der leeren Karte wären die Gebiete sonst unsichtbar)
  $('optNoBorders').disabled = $('optStyle').value !== 'road';
  if (!ready) return;
  // Ohne Grenzen: Umriss und Punkt nur für beantwortete, falsch geklickte oder gefragte Gebiete zeigen
  const shown = ['any', ['boolean', ['feature-state', 'wrong'], false], ['boolean', ['feature-state', 'blink'], false], ['boolean', ['feature-state', 'cur'], false],
    ['match', ['coalesce', ['feature-state', 's'], 'todo'], ['ok1', 'ok2', 'ok3', 'fail'], true, false]];
  const nb = noBorders();
  map.setPaintProperty('k-line', 'line-opacity', nb ? ['case', shown, 1, 0] : 1);
  const dotOp = ['match', ['coalesce', ['feature-state', 's'], 'todo'], 'off', 0, nb ? ['case', shown, 1, 0] : 1];
  map.setPaintProperty('d-circle', 'circle-opacity', dotOp); map.setPaintProperty('d-circle', 'circle-stroke-opacity', dotOp);
  if (nb && hovered) setFlag(hovered, 'hover', false);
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
// Regionsgrenzen ausgeblendet: nur mit Straßenkarte wirksam
const noBorders = () => $('optNoBorders').checked && $('optStyle').value === 'road';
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
  stopHint(); paint(); fit(); showBest(); updateDots(); renderSrs();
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
// ids: nur diese Regionen (Fehler üben, Wiederholen); review: Wiederholungsrunde mit fälligen Regionen
function start(ids, review) {
  if (loading || !ds) return;
  $('home').hidden = true; ensureMap();
  const sel = grpSel;
  store.set('gq.ds', ds.id); store.set('gq.group.' + ds.id, sel);
  g.key = ids ? '' : bestKey();   // „Fehler üben“ und Wiederholen zählen nicht für Bestwerte
  g.review = !!review;
  if (!ids) ids = regions.filter(r => inSel(r, sel)).map(r => r.id);
  g.scope = ids; g.scopeSet = new Set(ids); g.order = shuffle(ids.slice()); g.pos = -1; g.triesBy = {};
  g.hard = $('optHard').checked; g.typing = gameMode() === 'type';
  if (g.cur) setFlag(g.cur, 'cur', false); g.cur = null; hideFact();
  $('wrap').classList.add('playing');
  g.res = {}; g.result = null; g.clicks = 0; g.mode = 'play'; renderCountry();   // Leiste: „· Wiederholung“
  g.elapsed = 0; g.t0 = performance.now();
  clearInterval(g.timer); g.timer = setInterval(tick, 250);
  $('result').hidden = true;
  stopHint(); paint(); map.resize(); fit(); next(); stats();
}
function explore() {
  if (loading || !ds) return;
  $('home').hidden = true; ensureMap(); endRound(); hideFact(); map.resize();
  rebuild();   // Gebiete der aktuellen Auswahl (nicht die der letzten Runde, z. B. nach „Fehler üben“)
  renderCountry();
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
const norm = s => s.toLowerCase().replace(/đ/g, 'd').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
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
// auch ohne Zusatz in Klammern („München (Stadt)“) und ohne „Kota“/„Kabupaten“ davor; dazu weitere richtige
// Eingaben aus den Daten (alt: Kürzel wie „TG“ in Vietnam, Vorwahl ohne führende 0)
const variants = r => new Set([r.name, r.name.replace(/\s*\(.*?\)/g, ''), r.name.replace(/^(Kota|Kabupaten|Kab\.)\s+/i, ''), ...(r.alt || [])].map(norm));
function matches(input, r, others = []) {
  const a = norm(input), vs = variants(r);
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
  if (matches($('typeIn').value, r, regions.filter(o => o.id !== id))) {
    const cls = ['ok1', 'ok2', 'ok3'][g.tries] || 'fail';
    g.res[id] = cls; srsMark(id, cls); setFlag(id, 'cur', false); setCls(id, cls);
    if (g.hard) setTimeout(() => { if (hidden()) setCls(id, 'todo'); }, 700);
    SFX.ok(); toast(t('correct', {name: r.name}), true); showFact(id, cls);
    next();
  } else {
    g.tries++; g.triesBy[id] = g.tries; SFX.bad();
    const tb = $('typeBox'); tb.classList.remove('shake'); void tb.offsetWidth; tb.classList.add('shake');
    $('typeIn').select();
    if (g.tries >= 3) {   // nach drei Fehlversuchen: Lösung zeigen, weiter zur nächsten Region
      g.res[id] = 'fail'; srsMark(id, 'fail'); setFlag(id, 'cur', false); setCls(id, 'fail');
      if (g.hard) setTimeout(() => { if (hidden()) setCls(id, 'todo'); }, 700);
      toast(t('solution', {name: r.name})); showFact(id, 'fail');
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
    stopHint(); g.res[id] = cls; srsMark(id, cls); setCls(id, cls); SFX.ok(); showFact(id, cls);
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
  // Nach einer Wiederholungsrunde: statt „Fehler üben“ mit allem weitermachen, was jetzt noch fällig ist
  const due = g.review ? dueIds().length : 0;
  $('bMiss').hidden = !miss.length || g.review; $('bMiss').textContent = t('practiseN', {n: miss.length});
  $('bReviewMore').hidden = !due; $('bReviewMore').textContent = t('srsMore', {n: due});
  $('resBest').textContent = !best ? '' : best.kind === 'bestWas' ? t('bestWas', {s: best.b.score, t: fmt(best.b.time)}) : t(best.kind);
}
function setAsk(k) { g.ask = k; $('askName').textContent = t(k); $('askVerb').hidden = true; }
function finish() {
  endRound(); hideFact(); g.mode = 'done'; clearInterval(g.timer); tick(); paint();
  const n = g.scope.length, good = g.scope.filter(id => g.res[id] !== 'fail').length;
  const score = Math.round(100 * good / Math.max(g.clicks, 1));
  setAsk('askFinished'); $('askGrp').textContent = ''; renderCountry();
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

// ---------- Fun-Facts (Eselsbrücken; je Ebene eigene Datei data/facts/<id>.json, Quelle je Eintrag) ----------
let facts = {}, factId = null, factCls = null;
async function loadFacts(meta, seq) {
  try {
    const f = await (await fetch(meta.facts + '?v=' + V)).json();
    if (seq === loadSeq) facts = f.facts || {};
  } catch (e) { console.error(e); }
}
const factOf = id => { const f = facts[id]; return f && (f[lang()] || f.de) ? f : null; };
// Nach jeder aufgelösten Region (richtig oder Lösung gezeigt) und beim Erkunden; zusammengefasste Gebiete zeigen alle Teile
function showFact(id, cls) {
  if (!$('optFacts').checked) return;
  const ms = (members.get(id) || [id]).filter(factOf);
  if (!ms.length) { hideFact(); return; }
  factId = id; factCls = cls || null;
  const r = byId.get(id), el = $('fact');
  $('factName').textContent = r.name;
  $('factDot').style.background = cls ? COLORS[cls] : 'transparent'; $('factDot').hidden = !cls;
  $('factBody').innerHTML = ms.map(m => {
    const f = facts[m], raw = rawById.get(m), sub = ms.length > 1 ? `<b>${esc(raw ? raw.name : m)}:</b> ` : '';
    const src = f.src ? ` <a href="${esc(f.src)}" target="_blank" rel="noopener">${esc(t('factSrc'))}</a>` : '';
    return `<p>${sub}${esc(f[lang()] || f.de)}${src}</p>`;
  }).join('');
  el.hidden = false; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}
function hideFact() { $('fact').hidden = true; factId = null; }
function foldFact(min) {
  $('fact').classList.toggle('min', min); store.set('gq.factMin', min);
  $('bFactTog').setAttribute('aria-expanded', String(!min));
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
    showFact(id);
  }
}
let hovered = null;
function onHover(e) {
  const id = regionAt(e.point), tip = $('tip');
  if (hovered !== id) { if (hovered) setFlag(hovered, 'hover', false); hovered = id; if (id && g.mode === 'play' && !g.typing && !noBorders() && (!g.res[id] || g.hard) && g.scopeSet.has(id)) setFlag(id, 'hover', true); }
  const show = id && (g.mode !== 'play' ? g.scopeSet.has(id) : !!g.res[id] && !g.hard);
  if (!show) { tip.style.display = 'none'; return; }
  tip.textContent = byId.get(id).name; tip.style.display = 'block';
  tip.style.left = e.originalEvent.clientX + 14 + 'px'; tip.style.top = e.originalEvent.clientY + 12 + 'px';
}

// Nach einem Abgleich mit der Cloud: Einstellungen und Fortschritt neu aus localStorage lesen
function reloadFromStore() {
  const oldStyle = $('optStyle').value, st = store.get('gq.style'); if (st) $('optStyle').value = st;
  for (const [k, id] of OPTS) { const v = store.get('gq.' + k); if (v !== null) $(id).checked = v; }
  const gm = document.querySelector(`input[name=gmode][value="${store.get('gq.gmode') === 'type' ? 'type' : 'click'}"]`); if (gm) gm.checked = true;
  applyTheme();
  const l = store.get('gq.lang'); if (l && l !== lang()) document.documentElement.lang = l;
  if (ds) srs = store.get(srsKey(ds.id)) || {};
  applyOptions();
  if (map && $('optStyle').value !== oldStyle) { ready = false; styleReady = false; map.setMaxBounds(null); map.setStyle(styleUrl()); }
  applyLang();
}

// ---------- Bedienung ----------
$('pick').onsubmit = e => { e.preventDefault(); start(); };
$('bExplore').onclick = explore;
const review = () => { const ids = dueIds(); if (ids.length) start(ids, true); };
$('bReview').onclick = review; $('bReviewMore').onclick = review;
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
$('bFactX').onclick = hideFact;
$('bFactTog').onclick = () => { if (MOB.matches) foldFact(!$('fact').classList.contains('min')); };
foldFact(!!store.get('gq.factMin'));
$('optFacts').addEventListener('change', () => { if (!$('optFacts').checked) hideFact(); });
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

// Für cloud.js (eigene Datei, läuft nach app.js): Speicher, Texte und Neuladen nach dem Abgleich
window.GQ = {store, t, lang, reloadFromStore};
init().catch(err => { setAsk('loadErr'); console.error(err); });
}
