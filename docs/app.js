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
  light: {ok1: '#10b981', ok2: '#f2b33d', ok3: '#f97316', fail: '#f43f5e', wrong: '#9f1239'},
  dark:  {ok1: '#34d399', ok2: '#f5c451', ok3: '#fb923c', fail: '#fb7185', wrong: '#be123c'}};
// Experimentelles Design „Aurora“: hell = „Morgenlicht“, dunkel = „Polarnacht“
const PAL = {
  light: {sea: '#d9e3f2', todo: '#fbfcff', hover: '#dde2ff', off: '#e7ecf4', mask: '#eef2f8', maskLine: '#d3dae6',
          kLine: '#b3bdd0', lLine: '#5b6b86', bLine: '#1e293b', dot: '#1e293b', bGlow: '#4f5bff',
          ocean: '#b8cbeb', land: '#ffffff', landHover: '#e6e9ff', landOff: '#d3d9e6', landOffHover: '#c5cddd', edge: '#9eaccb', active: '#4f5bff', activeHover: '#7480ff', glow: '#7c83ff'},
  dark:  {sea: '#060a14', todo: '#1a2442', hover: '#2d3c72', off: '#0e1427', mask: '#0b1120', maskLine: '#18213c',
          kLine: '#060a14', lLine: '#8d98b8', bLine: '#d3ddff', dot: '#060a14', bGlow: '#7c9dff',
          ocean: '#0a1224', land: '#2a3a66', landHover: '#3a4f88', landOff: '#151c30', landOffHover: '#1e2742', edge: '#05070d', active: '#8aa9ff', activeHover: '#b4c6ff', glow: '#a78bfa'}};
// Straßenkarte bleibt hell, darum dort in beiden Darstellungen dieselben Linienfarben
const ROADC = {hover: 'rgba(79,91,255,0.26)', off: 'rgba(90,90,100,0.35)', kLine: '#5f6f8a', lLine: '#2f3b55', bLine: '#1e293b', dot: '#1e293b', bGlow: '#4f5bff'};
const theme = () => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
let COLORS = FEED[theme()];
// Straßenkarte: OpenFreeMap (OpenStreetMap-Daten, ohne API-Schlüssel)
const ROAD_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const atlasStyle = () => ({version: 8, sources: {}, layers: [{id: 'sea', type: 'background', paint: {'background-color': PAL[theme()].sea}}]});
// Ebenen der Straßenkarte, die für das Quiz nichts bringen, aber Leistung kosten (Gebäude, POIs, Relief …)
const DROP = /^(building|poi_|road_one_way|aeroway|airport|landuse_(pitch|track|cemetery|hospital|school)|park_outline|natural_earth|.*hatching|road_area_pattern|highway-name-(path|minor)|highway-shield-us|road_shield_us|water_name|tunnel_(path|service|minor))/;
const APP_VERSION = '0.7.0-exp';   // siehe CHANGELOG.md; auf dev mit Zusatz „-dev“, auf experimental „-exp“
const V = APP_VERSION;             // Cache-Busting für Datendateien
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const OPTS = [['labels', 'optLabels'], ['merge', 'optMerge'], ['dots', 'optDots'], ['states', 'optStates'], ['grp', 'optGrp'], ['hard', 'optHard']];

let countries = [], catalog = [], ds = null, dsMeta = null, map = null, ready = false, styleReady = false, country = null;
let regions = [], byId = new Map(), members = new Map(), canon = new Map(), rawById = new Map();
const g = {mode: 'idle', scope: [], scopeSet: new Set(), queue: [], cur: null, tries: 0, clicks: 0,
           res: {}, t0: 0, elapsed: 0, timer: 0, key: '', hint: null, lastMiss: [], ask: null, result: null};
const state = new Map();   // Roh-ID -> Status (todo/off/ok1…/fail)

// ---------- Start ----------
async function init() {
  applyLang();
  const st = store.get('gq.style'); if (st) $('optStyle').value = st;
  for (const [k, id] of OPTS) { const v = store.get('gq.' + k); if (v !== null) $(id).checked = v; }
  catalog = await (await fetch('data/datasets.json?v=' + V)).json();
  countries = [...new Set(catalog.map(c => c.country))];
  renderChips();
  $('chips').onclick = e => { const b = e.target.closest('[data-c]'); if (b) selectCountry(b.dataset.c, true); };
  // Länder mit offizieller Street-View-Abdeckung (kommen in GeoGuessr vor), Quellen in der Datei
  try { geoCountries = (await (await fetch('data/geoguessr-coverage.json?v=' + V)).json()).countries; } catch (e) { console.error(e); }
  initGlobe(countries); initSky();
  // Kein Land vorgewählt: der Globus dreht sich, bis jemand ein Land anklickt; Start mit Blick auf die Tagseite
  globe.jumpTo({center: [sunPos().lng - 25, 25], zoom: gz(calm() ? 1.6 : 0.2)});
}
function renderChips() {
  $('chips').innerHTML = countries.map(id => `<button class="chip" type="button" aria-pressed="${id === country}" data-c="${esc(id)}">${esc(dsT(catalog.find(c => c.country === id), 'countryName'))}</button>`).join('');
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
  renderInfo();
  if (ds) { const all = $('selGroup').querySelector('option[value="*"]'); if (all) all.textContent = t('all', {n: regions.length}); showBest(); }
  if (g.ask) $('askName').textContent = t(g.ask);
  if (g.result) renderResult();
}

// ---------- Hauptmenü: Globus ----------
let globe = null, spin = true, spinT = 0, globeActive = [], geoCountries = [], infoId = null;
// Zoomstufe an die Größe des Globus-Bereichs anpassen (Bezug: 900 px), damit er auf dem Handy ganz sichtbar bleibt
const gz = z => { const el = $('globe'); return Math.max(0, z + Math.log2(Math.min(el.clientWidth, el.clientHeight) / 900)); };
// Realistischer Globus (Satellitenbild „Blue Marble“ der NASA): Länder werden nur getönt, damit das Bild sichtbar bleibt.
// Drei Stufen: spielbar (blau getönt), kommt in GeoGuessr vor (natürlich), sonst (abgedunkelt)
function landColor(active) {
  const hov = ['boolean', ['feature-state', 'hover'], false];
  return ['case', ['in', ['get', 'id'], ['literal', active]], ['case', hov, 'rgba(150,180,255,0.7)', 'rgba(120,155,255,0.52)'],
    ['in', ['get', 'id'], ['literal', geoCountries]], ['case', hov, 'rgba(255,255,255,0.22)', 'rgba(0,0,0,0)'],
    ['case', hov, 'rgba(2,5,14,0.32)', 'rgba(2,5,14,0.55)']];
}
// ---------- Sonnenstand: Tag und Nacht in Echtzeit ----------
function sunPos(date = new Date()) {
  const r = Math.PI / 180, d = date / 864e5 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * d) * r, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r, e = (23.439 - 3.6e-7 * d) * r;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / r, dec = Math.asin(Math.sin(e) * Math.sin(L)) / r;
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  return {lng: ((ra - gmst * 15) % 360 + 540) % 360 - 180, dec};
}
// Gebiet, in dem die Sonne tiefer als h Grad steht, als Polygon (für Dämmerungsstufen 0°, −6°, −12°)
function nightPoly(h, sun) {
  const r = Math.PI / 180, sd = Math.sin(sun.dec * r), cd = Math.cos(sun.dec * r), pole = sun.dec > 0 ? -90 : 90, ring = [];
  const alt = (la, H) => Math.asin(Math.sin(la) * sd + Math.cos(la) * cd * Math.cos(H));
  for (let lng = -180; lng <= 180; lng += 2) {
    const H = (lng - sun.lng) * r, a = sd, b = cd * Math.cos(H), R = Math.hypot(a, b), dl = Math.atan2(b, a);
    const k = Math.asin(Math.max(-1, Math.min(1, Math.sin(h * r) / R)));
    let lat = [k - dl, Math.PI - k - dl, -Math.PI - k - dl].find(x => Math.abs(x) <= Math.PI / 2 + 1e-9);
    if (lat === undefined) lat = pole * r;
    // auf der richtigen Seite? (Sonnenhöhe am Pol muss unter h liegen, sonst ganze Spalte Nacht/Tag)
    if (Math.abs(alt(lat, H) / r - h) > 1) lat = alt(0, H) / r < h ? -pole * r : pole * r;
    ring.push([lng, lat / r]);
  }
  ring.push([180, pole], [-180, pole], ring[0]);
  return {type: 'Feature', properties: {}, geometry: {type: 'Polygon', coordinates: [ring]}};
}
function updateNight() {
  if (!globe || !globe.getSource('night')) return;
  const sun = sunPos();
  globe.getSource('night').setData({type: 'FeatureCollection', features: [0, -6, -12].map((h, i) => ({...nightPoly(h, sun), properties: {i}}))});
  const d = new Date(); $('utc').textContent = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
}
// Nur das angewählte Land leuchtet (pulsierender Rand), andere spielbare Länder sind nur farblich abgehoben
function glowOn(id) {
  if (globe && globe.getLayer('glow')) globe.setFilter('glow', ['==', ['get', 'id'], id || '']);
}
const countryName = p => (lang() === 'en' && p.name_en) || p.name;
// Nicht spielbares Land: in der Kachel nur zeigen, dass es noch fehlt und ob es in GeoGuessr vorkommt
function showInfo(p) {
  infoId = p; country = null; glowOn(null);
  $('pick').hidden = true; $('info').hidden = false;
  renderInfo(); renderChips(); stagger($('info'));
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
  if (globe && globe.isStyleLoaded()) {
    globe.setPaintProperty('land', 'fill-color', landColor(globeActive));
  }
  if (map) { ready = false; styleReady = false; map.setMaxBounds(null); map.setStyle(styleUrl()); }
});
function initGlobe(active) {
  globe = new maplibregl.Map({container: 'globe', center: [10, 30], zoom: 1.4, minZoom: 0, maxZoom: 5,
    attributionControl: {compact: true, customAttribution: 'Natural Earth · Satellitenbild: NASA Blue Marble'}, dragRotate: false, touchPitch: false,
    style: {version: 8, projection: {type: 'globe'},
      // Atmosphärenschimmer um den Globus, er schwebt vor dem Sternenhimmel (#globe in index.html)
      sky: {'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 4, 0.8, 6, 0]},
      sources: {w: {type: 'geojson', data: 'data/world.json?v=' + V, promoteId: 'id'},
        // Satellitenbild als Kacheln (Stufe 0–4) aus NASA Blue Marble, gemeinfrei; erzeugt mit scripts/earth_tiles.py
        earth: {type: 'raster', tiles: [new URL('tiles/earth/{z}/{x}/{y}.jpg', location.href).href.replace(/%7B/g, '{').replace(/%7D/g, '}')], tileSize: 256, maxzoom: 4},
        night: {type: 'geojson', data: {type: 'FeatureCollection', features: []}}},
      layers: [
        {id: 'ocean', type: 'background', paint: {'background-color': '#04122b'}},
        {id: 'earth', type: 'raster', source: 'earth', paint: {'raster-fade-duration': 400, 'raster-saturation': 0.1, 'raster-contrast': 0.08}},
        {id: 'land', type: 'fill', source: 'w', paint: {'fill-color': landColor(active), 'fill-antialias': false}},
        {id: 'edge', type: 'line', source: 'w', paint: {'line-color': 'rgba(255,255,255,0.28)', 'line-width': 0.5}},
        {id: 'act', type: 'line', source: 'w', filter: ['in', ['get', 'id'], ['literal', active]], paint: {'line-color': '#b9ccff', 'line-width': 1.1, 'line-opacity': 0.9}},
        // Nachtseite in drei Dämmerungsstufen
        {id: 'night', type: 'fill', source: 'night', paint: {'fill-color': '#01040d', 'fill-opacity': ['match', ['get', 'i'], 0, 0.42, 1, 0.24, 0.28], 'fill-antialias': false}},
        {id: 'glow', type: 'line', source: 'w', filter: ['==', ['get', 'id'], country || ''],
          paint: {'line-color': '#9fb8ff', 'line-width': 9, 'line-blur': 7, 'line-opacity': 0.8}}]}});
  globeActive = active;
  globe.on('load', () => {
    glowOn(country); $('globe').classList.add('ready'); updateNight(); setInterval(updateNight, 60000);
    // Einflug: aus der Ferne heran, die Tagseite zeigt nach vorn
    if (!country && !calm()) { const c = globe.getCenter(); globe.easeTo({center: c, zoom: gz(1.6), duration: 3200, easing: k => 1 - (1 - k) ** 3}); }
  });
  globe.touchZoomRotate.disableRotation();
  // Platz für die große Überschrift oben lassen
  // Platz für Überschrift (oben) und schwebende Länder-Kachel (rechts, nur auf breiten Bildschirmen) lassen
  const pad = () => {
    const h = document.querySelector('.htitle').offsetHeight, card = document.querySelector('.hcard');
    const right = getComputedStyle(card).position === 'absolute' ? card.offsetWidth + 24 : 0;
    if (h) globe.setPadding({top: h, left: 0, right, bottom: 0});
    // Lichthof hinter den Globus legen (Mitte des freien Bereichs)
    const el = $('globe'), halo = document.querySelector('.halo');
    halo.style.setProperty('--hx', (el.clientWidth - right) / 2 + 'px');
    halo.style.setProperty('--hy', el.offsetTop + h + (el.clientHeight - h) / 2 + 'px');
  };
  pad(); addEventListener('resize', pad);
  // Leuchten pulsieren lassen und langsam drehen, bis jemand den Globus anfasst
  let ph = 0;
  const loop = () => {
    if (!$('home').hidden && globe.isStyleLoaded()) {
      ph += 0.04; globe.setPaintProperty('glow', 'line-opacity', 0.55 + 0.35 * Math.sin(ph));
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
  renderSeg(list); markSpecial();
  if (dsMeta) { $('dsTitle').textContent = dsT(dsMeta, 'countryName'); $('grpLabel').textContent = dsT(dsMeta, 'groupLabel') || t('area'); }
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
  const changed = country !== id || $('pick').hidden;
  country = id; infoId = null; $('info').hidden = true; glowOn(id);
  renderCountry(); renderChips();
  if (dsId) $('selDs').value = dsId;
  $('pick').hidden = false;
  if (changed) stagger($('pick'));
  await loadDs($('selDs').value);
  if (fly) { spin = false; const b = ds.bounds; globe.flyTo({center: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], zoom: gz(1.6), duration: 1600}); }
}
function showHome() {
  if (g.mode === 'play') { g.mode = 'paused'; clearInterval(g.timer); }
  transition('vt-back', null, () => {
    stopHint(); $('result').hidden = true; $('home').hidden = false; showBest();
    globe.resize();
  });
}

// ---------- Datensatz ----------
async function loadDs(id) {
  if (ds && ds.id === id) { rebuild(); return; }
  dsMeta = catalog.find(c => c.id === id);
  ds = await (await fetch(dsMeta.file + '?v=' + V)).json();
  rawById = new Map(ds.regions.map(r => [r.id, r]));
  renderCountry(); seg();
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
  // Kachelbereich auf das Land plus Rand begrenzen: weniger Kacheln laden
  const b = ds.bounds, px = (b[2] - b[0]) * 1.4 + 4, py = (b[3] - b[1]) * 0.6 + 2;
  const cl = (v, m) => Math.max(-m, Math.min(m, v));   // große Länder (USA, Kanada): nicht über Pol und Datumsgrenze hinaus
  map.setMaxBounds([[cl(b[0] - px, 180), cl(b[1] - py, 85)], [cl(b[2] + px, 180), cl(b[3] + py, 85)]]);
  addLayers();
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
  const color = ['case', ['boolean', fs('wrong'), false], COLORS.wrong, ['boolean', fs('blink'), false], COLORS.fail,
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
  // weich leuchtender Saum unter der Staatsgrenze
  map.addLayer({id: 'b-glow', type: 'line', source: 'border', layout: {'line-join': 'round'}, paint: {'line-color': c.bGlow, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 10, 9, 18], 'line-blur': ['interpolate', ['linear'], ['zoom'], 5, 8, 9, 14], 'line-opacity': road ? 0.25 : 0.45}}, before);
  map.addLayer({id: 'b-line', type: 'line', source: 'border', layout: {'line-join': 'round'}, paint: {'line-color': c.bLine, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 2.2, 9, 4]}}, before);
  map.addLayer({id: 'd-circle', type: 'circle', source: 'dots', paint: {
    'circle-radius': 5, 'circle-stroke-width': 1.2, 'circle-stroke-color': c.dot,
    'circle-opacity': ['match', ['coalesce', fs('s'), 'todo'], 'off', 0, 1], 'circle-stroke-opacity': ['match', ['coalesce', fs('s'), 'todo'], 'off', 0, 1],
    'circle-color': ['case', ['boolean', fs('wrong'), false], COLORS.wrong, ['boolean', fs('blink'), false], COLORS.fail,
      ['match', ['coalesce', fs('s'), 'todo'], 'ok1', COLORS.ok1, 'ok2', COLORS.ok2, 'ok3', COLORS.ok3, 'fail', COLORS.fail, '#ffffff']]}});
  ready = true;
  for (const [id, s] of state) setFS(id, {s});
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
  const groups = [...new Set(regions.map(r => r.group))].sort((a, b) => a.localeCompare(b, 'de'));
  const count = gr => regions.filter(r => r.group === gr).length;
  const prev = keepGroup || $('selGroup').value;
  $('selGroup').innerHTML = `<option value="*">${esc(t('all', {n: regions.length}))}</option>` +
    groups.map(gr => `<option value="${esc(gr)}">${esc(gr)} (${count(gr)})</option>`).join('');
  if (prev && [...$('selGroup').options].some(o => o.value === prev)) $('selGroup').value = prev;
  $('selGroup').closest('label').hidden = groups.length < 2;   // z. B. Bundesländer: keine Unterteilung
  const s = $('selGroup').value;
  g.mode = 'idle'; clearInterval(g.timer);
  g.scope = regions.filter(r => s === '*' || r.group === s).map(r => r.id); g.scopeSet = new Set(g.scope); g.res = {};
  stopHint(); paint(); fit(); showBest(); updateDots();
}
const bestKey = () => `gq.best.${ds.id}.${$('selGroup').value}${$('optMerge').checked ? '.m' : ''}${$('optHard').checked ? '.h' : ''}`;

// ---------- Spiel ----------
function start(ids, from) {
  if (!$('home').hidden || !$('result').hidden) return transition('vt-circle', from, () => { start2(ids); return mapReady(); });
  start2(ids);
}
function start2(ids) {
  $('home').hidden = true; ensureMap();
  const sel = $('selGroup').value;
  store.set('gq.ds', ds.id); store.set('gq.group.' + ds.id, sel);
  g.key = ids ? '' : bestKey();   // „Fehler üben“ zählt nicht für Bestwerte
  if (!ids) ids = regions.filter(r => sel === '*' || r.group === sel).map(r => r.id);
  g.scope = ids; g.scopeSet = new Set(ids); g.queue = shuffle(ids.slice());
  g.hard = $('optHard').checked;
  g.res = {}; g.result = null; g.clicks = 0; g.streak = 0; streak(); g.mode = 'play'; g.elapsed = 0; g.t0 = performance.now();
  clearInterval(g.timer); g.timer = setInterval(tick, 250);
  $('result').hidden = true;
  stopHint(); paint(); map.resize(); fit(); next(); stats();
}
function explore(e) {
  transition('vt-circle', e && e.currentTarget, () => { explore2(); return mapReady(); });
}
function explore2() {
  $('home').hidden = true; ensureMap();
  g.mode = 'idle'; clearInterval(g.timer); stopHint(); g.res = {}; paint(); map.resize(); fit();
  setAsk('askExplore'); $('askGrp').textContent = '';
}
function next() {
  g.cur = g.queue.shift() || null; g.tries = 0;
  if (!g.cur) return finish();
  const r = byId.get(g.cur);
  g.ask = null; $('askName').textContent = r.name; $('askVerb').hidden = false; enter($('askName'));
  $('askGrp').textContent = $('optGrp').checked ? r.group : '';
}
function answer(id) {
  if (g.mode !== 'play' || !g.scopeSet.has(id) || (g.res[id] && !g.hard)) return;
  g.clicks++;
  if (id === g.cur) {
    const cls = ['ok1', 'ok2', 'ok3'][g.tries] || 'fail';
    stopHint(); g.res[id] = cls; setCls(id, cls);
    g.streak = cls === 'ok1' ? (g.streak || 0) + 1 : 0; streak();
    burst(COLORS[cls], cls === 'ok1' ? 14 : 8);
    if (g.hard) setTimeout(() => { if (hidden()) setCls(id, 'todo'); }, 700);   // nur kurz aufleuchten
    next();
  } else {
    g.tries++;
    setFlag(id, 'wrong', true); setTimeout(() => setFlag(id, 'wrong', false), 650);
    toast(t('wrong', {name: byId.get(id).name}));
    g.streak = 0; streak(); burst(COLORS.fail, 0); shake();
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
function renderResult(anim) {
  const {score, miss, best} = g.result;
  $('resTitle').textContent = t(score === 100 ? 'resPerfect' : score >= 80 ? 'resStrong' : 'resDone');
  $('resEyebrow').textContent = t('resOf', {n: g.scope.length, ds: dsT(dsMeta, 'countryName') + ' · ' + dsT(dsMeta, 'level')});
  $('resTime').textContent = fmt(g.elapsed);
  const cnt = k => g.scope.filter(id => g.res[id] === k).length;
  $('resLegend').innerHTML = LABEL_KEYS.map(k =>
    `<span class="sw" style="background:${COLORS[k]}"></span><span>${esc(t(k))}</span><span class="n">${cnt(k)}</span>`).join('');
  $('resDist').innerHTML = LABEL_KEYS.filter(cnt).map((k, i) => `<i style="flex:${cnt(k)};background:${COLORS[k]};animation-delay:${.3 + i * .12}s"></i>`).join('');
  $('resMiss').innerHTML = miss.map((id, i) => `<li style="animation-delay:${Math.min(.5 + i * .02, 1.4)}s"><span class="sw" style="background:${COLORS[g.res[id]]}"></span>${esc(byId.get(id).name)}</li>`).join('');
  $('bMiss').hidden = !miss.length; $('bMiss').textContent = t('practiseN', {n: miss.length});
  $('resBest').textContent = !best ? '' : best.kind === 'bestWas' ? t('bestWas', {s: best.b.score, t: fmt(best.b.time)}) : t(best.kind);
  const ring = $('resRing'), L = 339.3;
  if (!anim) { $('resScore').textContent = score; ring.style.strokeDashoffset = L * (1 - score / 100); return; }
  // Ring füllt sich, Zahl zählt hoch; bei 100 % oder neuem Bestwert Konfetti
  ring.style.transition = 'none'; ring.style.strokeDashoffset = L; ring.getBoundingClientRect(); ring.style.transition = '';
  requestAnimationFrame(() => { ring.style.strokeDashoffset = L * (1 - score / 100); });
  countUp($('resScore'), score, 1300);
  if (score === 100 || (best && best.kind === 'newBest')) setTimeout(confetti, 450);
}
function setAsk(k) { g.ask = k; $('askName').textContent = t(k); $('askVerb').hidden = true; }
function finish() {
  g.mode = 'done'; clearInterval(g.timer); tick(); $('toast').classList.remove('on'); paint();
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
  $('result').hidden = false;
  renderResult(true);
}

// ---------- Anzeige ----------
const toastT = {};
function toast(msg, info, el = 'toast') {
  const t = $(el), ask = document.querySelector('.ask');
  if (el === 'toast' && ask && $('home').hidden) t.style.top = ask.getBoundingClientRect().bottom - $('wrap').getBoundingClientRect().top + 10 + 'px';
  t.textContent = msg; t.classList.add('on'); t.classList.toggle('info', !!info);
  clearTimeout(toastT[el]); toastT[el] = setTimeout(() => t.classList.remove('on'), 1800);
}
function stats() {
  const done = Object.keys(g.res).length;
  setNum('sProg', `${done} / ${g.scope.length}`);
  const good = Object.values(g.res).filter(v => v !== 'fail').length;
  setNum('sScore', g.clicks ? Math.round(100 * good / g.clicks) + ' %' : '–');
  $('progBar').style.setProperty('--p', g.scope.length ? done / g.scope.length : 0);
}
function setNum(id, v) { const el = $(id); if (el.textContent === v) return; el.textContent = v; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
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
  lastPt = [e.originalEvent.clientX, e.originalEvent.clientY];
  if (g.mode === 'play') answer(id);
  else if ($('result').hidden) {   // Erkunden/Ergebnis ansehen: Name groß in der Leiste oben, Gruppe darüber
    const r = byId.get(id); g.ask = null;
    $('askName').textContent = r.name; $('askGrp').textContent = r.group || ''; enter($('askName'));
  }
}
let hovered = null;
function onHover(e) {
  const id = regionAt(e.point), tip = $('tip');
  if (hovered !== id) { if (hovered) setFlag(hovered, 'hover', false); hovered = id; if (id && g.mode === 'play' && (!g.res[id] || g.hard) && g.scopeSet.has(id)) setFlag(id, 'hover', true); }
  const show = id && (g.mode !== 'play' ? g.scopeSet.has(id) : !!g.res[id] && !g.hard);
  if (!show) { tip.style.display = 'none'; return; }
  tip.textContent = byId.get(id).name; tip.style.display = 'block';
  tip.style.left = e.originalEvent.clientX + 14 + 'px'; tip.style.top = e.originalEvent.clientY + 12 + 'px';
}

// ---------- Bedienung ----------
$('pick').onsubmit = e => { e.preventDefault(); start(null, e.submitter); };
$('bExplore').onclick = explore;
$('selDs').onchange = () => { markSpecial(); loadDs($('selDs').value); };
$('selGroup').onchange = () => rebuild();
$('bHome').onclick = showHome; $('bResHome').onclick = showHome;
const openSettings = () => { $('settings').hidden = false; seg(); };
const closeSettings = () => { $('settings').hidden = true; };
$('bSetClose').onclick = closeSettings;
$('bGear').onclick = openSettings; $('bGear2').onclick = openSettings;
$('setForm').onsubmit = e => { e.preventDefault(); closeSettings(); };
$('settings').onclick = e => { if (e.target === $('settings')) closeSettings(); };
$('optStyle').onchange = () => { store.set('gq.style', $('optStyle').value); applyOptions(); if (map) { ready = false; styleReady = false; map.setMaxBounds(null); map.setStyle(styleUrl()); } };
// Info-Symbol in einer Schalterzeile: Tippen zeigt die Erklärung, schaltet aber nicht um
for (const el of document.querySelectorAll('.info')) el.addEventListener('click', e => { e.preventDefault(); el.focus(); });
for (const [k, id] of OPTS) $(id).addEventListener('change', () => { store.set('gq.' + k, $(id).checked); applyOptions(); });
// Farbthema-Knöpfe (Hauptmenü und Spiel): hell ↔ dunkel, die Wahl wird gespeichert und gilt vor der Systemeinstellung
for (const b of document.querySelectorAll('[data-theme-toggle]')) b.onclick = () => setTheme(theme() === 'dark' ? 'light' : 'dark', b);
// Darstellung in den Einstellungen: System, Hell, Dunkel
$('themeSeg').onclick = e => { const b = e.target.closest('[data-pref]'); if (b) setTheme(b.dataset.pref, b); };
function setTheme(p, from) { transition('vt-circle', from, () => { store.set('gq.theme', p); applyTheme(); seg(); }); }
$('optMerge').addEventListener('change', () => { if (g.mode !== 'play' && ds) rebuild(); });
// Sprach-Knöpfe (Hauptmenü und Spiel): Deutsch ↔ Englisch, die Flagge zeigt die aktuelle Sprache
for (const b of document.querySelectorAll('[data-lang-toggle]')) b.onclick = () => {
  const l = lang() === 'de' ? 'en' : 'de'; store.set('gq.lang', l); document.documentElement.lang = l; applyLang();
};
$('bAgain').onclick = e => start(null, e.currentTarget);
$('bMiss').onclick = e => start(g.lastMiss, e.currentTarget);
$('bLook').onclick = () => { $('result').hidden = true; setAsk('askLook'); };
addEventListener('keydown', e => { if (e.key === 'Escape') closeSettings(); });

// ---------- Bewegung & Effekte (experimentelles Design) ----------
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let lastPt = null;
// Ebenen als Segmentschalter; das ausgeblendete <select id="selDs"> bleibt die Quelle der Wahrheit
function renderSeg(list) {
  $('dsSeg').innerHTML = list.map(c => `<button type="button" data-ds="${esc(c.id)}"${c.special ? ' class="sp"' : ''}>${c.special ? '★ ' : ''}${esc(dsT(c, 'level'))}<small>${c.count}</small></button>`).join('') + '<span class="thumb"></span>';
  seg();
}
$('dsSeg').onclick = e => {
  const b = e.target.closest('[data-ds]'); if (!b || b.dataset.ds === $('selDs').value) return;
  $('selDs').value = b.dataset.ds; seg(); markSpecial(); loadDs(b.dataset.ds);
};
// gleitende Markierung unter dem gewählten Segment
function seg() {
  const pick = {dsSeg: b => b.dataset.ds === $('selDs').value, themeSeg: b => b.dataset.pref === (document.documentElement.dataset.pref || 'system')};
  for (const [id, is] of Object.entries(pick)) {
    const box = $(id); if (!box) continue;
    let th = box.querySelector('.thumb'); if (!th) { th = document.createElement('span'); th.className = 'thumb'; box.append(th); }
    let on = null;
    for (const b of box.querySelectorAll('button')) { const y = is(b); b.setAttribute('aria-pressed', y); if (y) on = b; }
    th.style.opacity = on ? 1 : 0;
    if (on && on.offsetWidth) Object.assign(th.style, {left: on.offsetLeft + 'px', top: on.offsetTop + 'px', width: on.offsetWidth + 'px', height: on.offsetHeight + 'px'});
  }
}
addEventListener('resize', seg);
// Inhalt einer Kachel gestaffelt einblenden
function stagger(el) { el.classList.remove('stag'); void el.offsetWidth; el.classList.add('stag'); }
// Ansichtswechsel mit View Transitions: Kreisblende aus dem geklickten Knopf, zurück mit Zoom-Blende
function transition(cls, from, fn) {
  if (!document.startViewTransition || calm()) { fn(); return; }
  const root = document.documentElement, r = from && from.getBoundingClientRect && from.getBoundingClientRect();
  root.style.setProperty('--vx', r ? r.left + r.width / 2 + 'px' : '50%');
  root.style.setProperty('--vy', r ? r.top + r.height / 2 + 'px' : '50%');
  root.classList.add(cls);
  const vt = document.startViewTransition(fn);
  vt.finished.finally(() => root.classList.remove(cls));
}
// kurz warten, bis die Karte gezeichnet ist, damit die Blende nicht auf eine leere Fläche öffnet
const mapReady = () => new Promise(res => { if (!map) return res(); map.once('idle', res); setTimeout(res, 650); });
function enter(el) {
  if (calm() || !el.animate) return;
  el.animate([{opacity: 0, transform: 'translateY(12px)', filter: 'blur(8px)'}, {opacity: 1, transform: 'none', filter: 'blur(0)'}],
    {duration: 480, easing: 'cubic-bezier(.16,1,.3,1)'});
}
function streak() {
  const el = $('streak'), n = g.streak || 0;
  el.hidden = n < 3; if (n < 3) return;
  el.title = t('streak', {n});
  el.innerHTML = `<svg aria-hidden="true"><use href="#i-flame"/></svg>${n}`;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
}
function shake() { const a = document.querySelector('.ask'); a.classList.remove('shake'); void a.offsetWidth; a.classList.add('shake'); }
// Ring und Funken an der Klickstelle
function burst(color, n) {
  if (!lastPt || calm()) return;
  const [x, y] = lastPt, add = cls => { const d = document.createElement('i'); d.className = cls; d.style.cssText = `left:${x}px;top:${y}px;--c:${color}`; document.body.append(d); return d; };
  const ring = add('ring'); setTimeout(() => ring.remove(), 750);
  for (let i = 0; i < n; i++) {
    const sp = add('spark'), a = Math.PI * 2 * i / n + Math.random() * .4, d = 26 + Math.random() * 34;
    sp.animate([{transform: 'translate(0,0) scale(1)', opacity: 1}, {transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(.2)`, opacity: 0}],
      {duration: 600 + Math.random() * 300, easing: 'cubic-bezier(.16,1,.3,1)'}).onfinish = () => sp.remove();
  }
}
function countUp(el, to, ms) {
  if (calm()) { el.textContent = to; return; }
  const t0 = performance.now();
  const step = now => { const k = Math.min(1, (now - t0) / ms), e = 1 - (1 - k) ** 4; el.textContent = Math.round(to * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function confetti() {
  if (calm()) return;
  const c = document.createElement('canvas'), dpr = Math.min(devicePixelRatio || 1, 2);
  c.className = 'confetti'; c.width = innerWidth * dpr; c.height = innerHeight * dpr; document.body.append(c);
  const x = c.getContext('2d'), cols = ['#22d3ee', '#4f5bff', '#a855f7', '#34d399', '#f5c451', '#fb7185'];
  const ps = Array.from({length: 160}, () => ({x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .45, vx: (Math.random() - .5) * 16, vy: -Math.random() * 16 - 4,
    r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3, w: 6 + Math.random() * 6, h: 3 + Math.random() * 4, c: cols[Math.random() * cols.length | 0]}));
  const t0 = performance.now();
  const step = now => {
    const k = (now - t0) / 2600; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of ps) { p.vy += .38; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.globalAlpha = Math.max(0, 1 - k); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); }
    if (k < 1) requestAnimationFrame(step); else c.remove();
  };
  requestAnimationFrame(step);
}
// Lichtkegel auf Glasflächen folgt dem Zeiger; im Hauptmenü leichte Parallaxe für Himmel und Sterne
let parRaf = 0;
addEventListener('pointermove', e => {
  const el = e.target.closest && e.target.closest('.spot');
  if (el) { const r = el.getBoundingClientRect(); el.style.setProperty('--mx', e.clientX - r.left + 'px'); el.style.setProperty('--my', e.clientY - r.top + 'px'); }
  if (!$('home').hidden && !parRaf && !calm()) parRaf = requestAnimationFrame(() => {
    parRaf = 0; const h = $('home');
    h.style.setProperty('--px', (e.clientX / innerWidth - .5) * 2); h.style.setProperty('--py', (e.clientY / innerHeight - .5) * 2);
  });
}, {passive: true});

// ---------- Sternenhimmel: Milchstraße, Farbtemperaturen, Funkeln, Sternschnuppen ----------
function initSky() {
  const cv = $('sky'), tw = $('twinkle');
  let W = 0, H = 0, dpr = 1, twinkles = [], shoots = [], nextShoot = performance.now() + 2500, last = 0;
  // fester Zufall: der Himmel sieht bei jeder Größe gleich aus
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const gauss = R => { let u = 0; for (let i = 0; i < 4; i++) u += R(); return (u - 2) / 2; };
  // Sternfarben nach Spektralklasse (O/B bläulich bis K/M orange), weiß am häufigsten
  const TEMP = ['#9bb0ff', '#aabfff', '#cad7ff', '#e4e8ff', '#f8f7ff', '#f8f7ff', '#fff4ea', '#fff4ea', '#ffe4c4', '#ffd2a1', '#ffc078'];
  function draw() {
    const r = cv.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    for (const c of [cv, tw]) { c.width = W * dpr; c.height = H * dpr; }
    const x = cv.getContext('2d'), R = rng(7);
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    // Milchstraße: schräges Band, Kern warm, Ränder bläulich, mit dunklen Staubstreifen
    const ang = -0.42, cx = W * 0.46, cy = H * 0.52, dx = Math.cos(ang), dy = Math.sin(ang), L = Math.hypot(W, H);
    const band = (t, off) => [cx + dx * t - dy * off, cy + dy * t + dx * off];
    x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 260; i++) {
      const t = (R() - .5) * L, off = gauss(R) * 70, [px, py] = band(t, off), core = Math.exp(-(((t + L * .08) / (L * .22)) ** 2));
      const rad = 40 + R() * 120, g = x.createRadialGradient(px, py, 0, px, py, rad);
      const col = R() < core * .7 ? '255,214,170' : R() < .5 ? '170,190,255' : '220,225,255';
      g.addColorStop(0, `rgba(${col},${(0.018 + core * 0.03) * (0.6 + R())})`); g.addColorStop(1, `rgba(${col},0)`);
      x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    x.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 90; i++) {
      const t = (R() - .5) * L * .8, off = gauss(R) * 18 + Math.sin(t / 90) * 14, [px, py] = band(t, off), rad = 18 + R() * 50;
      const g = x.createRadialGradient(px, py, 0, px, py, rad);
      g.addColorStop(0, `rgba(1,2,7,${0.25 + R() * 0.25})`); g.addColorStop(1, 'rgba(1,2,7,0)');
      x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    x.globalCompositeOperation = 'lighter';
    // Sterne: viele schwache, wenige helle; im Band der Milchstraße dichter
    const n = Math.round(W * H / 520);
    for (let i = 0; i < n; i++) {
      let px, py;
      if (R() < .45) { const t = (R() - .5) * L, off = gauss(R) * 90; [px, py] = band(t, off); } else { px = R() * W; py = R() * H; }
      const m = R() ** 6, rad = .25 + m * 1.6, a = .25 + m * .75 + R() * .2;
      x.fillStyle = TEMP[R() * TEMP.length | 0]; x.globalAlpha = Math.min(1, a);
      x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
    }
    // helle Sterne mit Lichthof und Beugungsstrahlen
    twinkles = [];
    for (let i = 0; i < Math.round(W * H / 9000); i++) {
      const px = R() * W, py = R() * H, c = TEMP[R() * TEMP.length | 0], big = R() < .12;
      twinkles.push({x: px, y: py, c, r: .7 + R() * (big ? 1.4 : .7), ph: R() * 7, sp: .6 + R() * 1.8});
      if (!big) continue;
      x.globalAlpha = 1; const g = x.createRadialGradient(px, py, 0, px, py, 14);
      g.addColorStop(0, c); g.addColorStop(.15, c + '55'); g.addColorStop(1, c + '00');
      x.fillStyle = g; x.fillRect(px - 14, py - 14, 28, 28);
      x.globalAlpha = .35; x.strokeStyle = c; x.lineWidth = .6;
      x.beginPath(); x.moveTo(px - 16, py); x.lineTo(px + 16, py); x.moveTo(px, py - 16); x.lineTo(px, py + 16); x.stroke();
    }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    cv.classList.add('on');
  }
  // Funkeln (≈30 Bilder/s) und gelegentliche Sternschnuppen; nur solange das Hauptmenü sichtbar ist
  function frame(now) {
    requestAnimationFrame(frame);
    if ($('home').hidden || now - last < 33) return;
    last = now;
    const x = tw.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const s = now / 1000;
    for (const p of twinkles) {
      x.globalAlpha = .45 + .55 * (.5 + .5 * Math.sin(s * p.sp + p.ph)) ** 3;
      x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill();
    }
    if (now > nextShoot) {
      const a = .35 + Math.random() * .5;
      shoots.push({x: W * (.1 + Math.random() * .8), y: H * Math.random() * .45, vx: Math.cos(a) * 14 * (Math.random() < .5 ? -1 : 1), vy: Math.sin(a) * 14, life: 0, max: 26 + Math.random() * 18});
      nextShoot = now + 5000 + Math.random() * 9000;
    }
    x.lineCap = 'round';
    for (const p of shoots) {
      p.life++; p.x += p.vx; p.y += p.vy;
      const k = p.life / p.max, al = Math.sin(Math.PI * k), g = x.createLinearGradient(p.x, p.y, p.x - p.vx * 9, p.y - p.vy * 9);
      g.addColorStop(0, `rgba(255,255,255,${al})`); g.addColorStop(1, 'rgba(160,190,255,0)');
      x.globalAlpha = 1; x.strokeStyle = g; x.lineWidth = 1.6; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * 9, p.y - p.vy * 9); x.stroke();
    }
    shoots = shoots.filter(p => p.life < p.max);
  }
  draw();
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(draw, 200); });
  if (!calm()) requestAnimationFrame(frame);
  else { const x = tw.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); for (const p of twinkles) { x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill(); } }
}

// ---------- Hilfen ----------
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function fmt(ms) { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])); }

init().catch(err => { setAsk('loadErr'); console.error(err); });
}
