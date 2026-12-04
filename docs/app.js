// Geo-Quiz – Seterra-artiges Klickquiz auf einer MapLibre-Karte.
// Datengetrieben: data/datasets.json listet die Karten; jede Datei enthält regions[], kreise (GeoJSON), laender (GeoJSON), merge[].
{
const $ = id => document.getElementById(id);
const LABEL = {ok1: 'Beim 1. Versuch', ok2: 'Beim 2. Versuch', ok3: 'Beim 3. Versuch', fail: 'Nicht gefunden'};
const COLORS = {ok1: '#4caf6a', ok2: '#f5d24b', ok3: '#f09a36', fail: '#d8403a', wrong: '#7d1f1b'};
// Straßenkarte: OpenFreeMap (OpenStreetMap-Daten, ohne API-Schlüssel)
const ROAD_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const ATLAS_STYLE = {version: 8, sources: {}, layers: [{id: 'sea', type: 'background', paint: {'background-color': '#2f6f7e'}}]};
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

let catalog = [], ds = null, map = null, ready = false, styleReady = false;
let regions = [], byId = new Map(), members = new Map(), canon = new Map(), rawById = new Map();
const g = {mode: 'idle', scope: [], scopeSet: new Set(), queue: [], cur: null, tries: 0, clicks: 0,
           res: {}, t0: 0, elapsed: 0, timer: 0, key: '', hint: null, lastMiss: []};
const state = new Map();   // Roh-ID -> Status (todo/off/ok1…/fail)

// ---------- Laden ----------
async function init() {
  const st = store.get('gq.style'); if (st) $('optStyle').value = st;
  for (const [k, id] of [['labels', 'optLabels'], ['merge', 'optMerge'], ['dots', 'optDots'], ['states', 'optStates'], ['grp', 'optGrp']]) {
    const v = store.get('gq.' + k); if (v !== null) $(id).checked = v;
  }
  catalog = await (await fetch('data/datasets.json')).json();
  $('selDs').innerHTML = catalog.map(c => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('');
  const last = store.get('gq.ds');
  if (last && catalog.some(c => c.id === last)) $('selDs').value = last;
  await loadDs($('selDs').value);
  map = new maplibregl.Map({container: 'map', style: styleUrl(), bounds: ds.bounds,
    fitBoundsOptions: {padding: 20}, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    attributionControl: {compact: true, customAttribution: ds.attribution}, maxZoom: 13});
  map.touchZoomRotate.disableRotation();
  window.quizMap = map;   // für Tests und Konsole
  map.addControl(new maplibregl.NavigationControl({showCompass: false}), 'bottom-right');
  map.on('style.load', onStyle);
  if (map.style && map.style._loaded) onStyle();   // Stil-Objekte laden synchron, vor dem Listener
  map.on('click', onClick);
  map.on('mousemove', onHover);
  map.on('mouseout', () => { $('tip').style.display = 'none'; });
  map.on('zoom', updateDots);
  openSetup();
}
async function loadDs(id) {
  const meta = catalog.find(c => c.id === id);
  $('askName').textContent = 'Karte wird geladen …';
  ds = await (await fetch(meta.file)).json();
  rawById = new Map(ds.regions.map(r => [r.id, r]));
  $('dsTitle').textContent = ds.title.split(':')[0];
  $('optMerge').closest('label').hidden = !(ds.merge && ds.merge.length);
  rebuild(store.get('gq.group.' + ds.id));
  if (map && styleReady) addLayers();
  $('askName').textContent = 'Bereit';
}
const styleUrl = () => $('optStyle').value === 'road' ? ROAD_STYLE : ATLAS_STYLE;

// ---------- Kartenebenen ----------
function onStyle() {
  styleReady = true;
  // Ortsnamen auf Deutsch, wo vorhanden
  for (const l of map.getStyle().layers) {
    if (l.type === 'symbol' && /"name/.test(JSON.stringify(map.getLayoutProperty(l.id, 'text-field')) || ''))
      map.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:de'], ['get', 'name']]);
  }
  addLayers();
}
function addLayers() {
  if (!ds || !styleReady || map.getSource('kreise')) { if (map.getSource('kreise')) applyOptions(); return; }
  const road = $('optStyle').value === 'road';
  map.addSource('kreise', {type: 'geojson', data: ds.kreise, promoteId: 'id'});
  map.addSource('laender', {type: 'geojson', data: ds.laender});
  map.addSource('dots', {type: 'geojson', promoteId: 'id', data: {type: 'FeatureCollection',
    features: ds.regions.filter(r => r.area < 250).map(r => ({type: 'Feature', properties: {id: r.id, area: r.area}, geometry: {type: 'Point', coordinates: r.c}}))}});
  const fs = k => ['feature-state', k];
  const fill = ['match', ['coalesce', fs('s'), 'todo'],
    'ok1', COLORS.ok1, 'ok2', COLORS.ok2, 'ok3', COLORS.ok3, 'fail', COLORS.fail,
    'off', road ? 'rgba(90,90,90,0.35)' : '#9e9a8a', road ? 'rgba(0,0,0,0)' : '#eadcb4'];
  const color = ['case', ['boolean', fs('wrong'), false], COLORS.wrong, ['boolean', fs('blink'), false], COLORS.fail,
    ['boolean', fs('hover'), false], ['match', ['coalesce', fs('s'), 'todo'], 'todo', road ? 'rgba(66,133,244,0.25)' : '#d6c48f', fill], fill];
  const before = road ? firstSymbolLayer() : undefined;
  map.addLayer({id: 'k-fill', type: 'fill', source: 'kreise', paint: {'fill-color': color, 'fill-opacity': road ? 0.62 : 1}}, before);
  map.addLayer({id: 'k-line', type: 'line', source: 'kreise', paint: {'line-color': road ? '#7b6c8f' : '#8b7b55', 'line-width': road ? 0.9 : 0.7}}, before);
  map.addLayer({id: 'l-line', type: 'line', source: 'laender', paint: {'line-color': road ? '#4a3d5c' : '#3b301b', 'line-width': 1.8}}, before);
  map.addLayer({id: 'd-circle', type: 'circle', source: 'dots', paint: {
    'circle-radius': 5, 'circle-stroke-width': 1.2, 'circle-stroke-color': '#3b301b',
    'circle-opacity': ['match', ['coalesce', fs('s'), 'todo'], 'off', 0, 1], 'circle-stroke-opacity': ['match', ['coalesce', fs('s'), 'todo'], 'off', 0, 1],
    'circle-color': ['case', ['boolean', fs('wrong'), false], COLORS.wrong, ['boolean', fs('blink'), false], COLORS.fail,
      ['match', ['coalesce', fs('s'), 'todo'], 'ok1', COLORS.ok1, 'ok2', COLORS.ok2, 'ok3', COLORS.ok3, 'fail', COLORS.fail, '#ffffff']]}});
  ready = true;
  for (const [id, s] of state) setFS(id, {s});
  applyOptions(); updateDots();
}
function firstSymbolLayer() { const l = map.getStyle().layers.find(l => l.type === 'symbol'); return l && l.id; }
function applyOptions() {
  if (!ready) return;
  const vis = on => on ? 'visible' : 'none';
  map.setLayoutProperty('l-line', 'visibility', vis($('optStates').checked));
  map.setLayoutProperty('d-circle', 'visibility', vis($('optDots').checked));
  const labels = $('optLabels').checked;
  for (const l of map.getStyle().layers) if (l.type === 'symbol') map.setLayoutProperty(l.id, 'visibility', vis(labels));
  $('optLabels').closest('label').hidden = $('optStyle').value !== 'road';
}
// Punkte nur zeigen, solange das Gebiet auf dem Bildschirm kleiner als ~18 px ist; zusammengefasste Städte nie
function updateDots() {
  if (!ready) return;
  const z = map.getZoom(), lat = 51;
  const mpp = 78271.5 * Math.cos(lat * Math.PI / 180) / 2 ** z;          // Meter pro Pixel
  const maxArea = (18 * mpp) ** 2 / 1e6;                                  // km²
  const hidden = [...canon].filter(([raw, c]) => raw !== c).map(([raw]) => raw);
  map.setFilter('d-circle', ['all', ['<', ['get', 'area'], maxArea], ['!', ['in', ['get', 'id'], ['literal', hidden]]]]);
}
function setFS(raw, obj) { if (!ready) return; map.setFeatureState({source: 'kreise', id: raw}, obj); if (rawById.get(raw).area < 250) map.setFeatureState({source: 'dots', id: raw}, obj); }
function setCls(id, s) { for (const m of members.get(id)) { state.set(m, s); setFS(m, {s}); } }
function setFlag(id, flag, on) { for (const m of members.get(id)) setFS(m, {[flag]: on}); }
function paint() { for (const r of regions) setCls(r.id, !g.scopeSet.has(r.id) ? 'off' : g.res[r.id] || 'todo'); }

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
  $('selGroup').innerHTML = `<option value="*">Alle (${regions.length})</option>` +
    groups.map(gr => `<option value="${esc(gr)}">${esc(gr)} (${count(gr)})</option>`).join('');
  if (prev && [...$('selGroup').options].some(o => o.value === prev)) $('selGroup').value = prev;
  const s = $('selGroup').value;
  g.scope = regions.filter(r => s === '*' || r.group === s).map(r => r.id); g.scopeSet = new Set(g.scope); g.res = {};
  stopHint(); paint(); fit(); showBest(); updateDots();
}
const bestKey = () => `gq.best.${ds.id}.${$('selGroup').value}${$('optMerge').checked ? '.m' : ''}`;

// ---------- Spiel ----------
function start(ids) {
  const sel = $('selGroup').value;
  g.key = ids ? '' : bestKey();   // „Fehler üben“ zählt nicht für Bestwerte
  if (!ids) ids = regions.filter(r => sel === '*' || r.group === sel).map(r => r.id);
  g.scope = ids; g.scopeSet = new Set(ids); g.queue = shuffle(ids.slice());
  g.res = {}; g.clicks = 0; g.mode = 'play'; g.elapsed = 0; g.t0 = performance.now();
  clearInterval(g.timer); g.timer = setInterval(tick, 250);
  $('setup').hidden = true; $('result').hidden = true;
  stopHint(); paint(); fit(); next(); stats();
}
function next() {
  g.cur = g.queue.shift() || null; g.tries = 0;
  if (!g.cur) return finish();
  const r = byId.get(g.cur);
  $('askName').textContent = r.name;
  $('askGrp').textContent = $('optGrp').checked ? r.group : '';
}
function answer(id) {
  if (g.mode !== 'play' || !g.scopeSet.has(id) || g.res[id]) return;
  g.clicks++;
  if (id === g.cur) {
    const cls = ['ok1', 'ok2', 'ok3'][g.tries] || 'fail';
    stopHint(); g.res[id] = cls; setCls(id, cls); next();
  } else {
    g.tries++;
    setFlag(id, 'wrong', true); setTimeout(() => setFlag(id, 'wrong', false), 650);
    toast('Falsch: das ist ' + byId.get(id).name);
    if (g.tries >= 3 && !g.hint) startHint(g.cur);
  }
  stats();
}
function startHint(id) {
  let on = false;
  g.hint = {id, t: setInterval(() => { on = !on; setFlag(id, 'blink', on); }, 400)};
  const b = byId.get(id).bbox, c = map.getBounds();
  if (!c.contains([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2])) map.easeTo({center: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]});
}
function stopHint() { if (!g.hint) return; clearInterval(g.hint.t); setFlag(g.hint.id, 'blink', false); g.hint = null; }
function finish() {
  g.mode = 'done'; clearInterval(g.timer); tick(); $('toast').classList.remove('on');
  const n = g.scope.length, good = g.scope.filter(id => g.res[id] !== 'fail').length;
  const score = Math.round(100 * good / Math.max(g.clicks, 1));
  $('askName').textContent = 'Fertig!'; $('askGrp').textContent = '';
  $('resTitle').textContent = score === 100 ? 'Perfekt!' : score >= 80 ? 'Stark!' : 'Geschafft!';
  $('resScore').textContent = score + ' %'; $('resTime').textContent = fmt(g.elapsed);
  const cnt = k => g.scope.filter(id => g.res[id] === k).length;
  $('resLegend').innerHTML = Object.keys(LABEL).map(k =>
    `<span class="sw" style="background:${COLORS[k]}"></span><span>${LABEL[k]}</span><span class="n">${cnt(k)}</span>`).join('');
  const order = ['fail', 'ok3', 'ok2'];
  const miss = g.scope.filter(id => g.res[id] !== 'ok1')
    .sort((a, b) => order.indexOf(g.res[a]) - order.indexOf(g.res[b]) || byId.get(a).name.localeCompare(byId.get(b).name, 'de'));
  $('resMiss').innerHTML = miss.map(id => `<li><span class="sw" style="background:${COLORS[g.res[id]]}"></span>${esc(byId.get(id).name)}</li>`).join('');
  $('bMiss').hidden = !miss.length; $('bMiss').textContent = `Fehler üben (${miss.length})`;
  let bestTxt = '';
  if (g.key) {
    const b = store.get(g.key);
    const better = !b || score > b.score || score === b.score && g.elapsed < b.time;
    if (better) store.set(g.key, {score, time: g.elapsed, n});
    bestTxt = better ? (b ? 'Neuer Bestwert!' : 'Erster Durchgang gespeichert.') : `Bestwert: ${b.score} % in ${fmt(b.time)}`;
  }
  $('resBest').textContent = bestTxt;
  g.lastMiss = miss;
  $('result').hidden = false;
}

// ---------- Anzeige ----------
let toastT = 0;
function toast(msg, info) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on'); t.classList.toggle('info', !!info);
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1600);
}
function stats() {
  $('sProg').textContent = `${Object.keys(g.res).length} / ${g.scope.length}`;
  const good = Object.values(g.res).filter(v => v !== 'fail').length;
  $('sScore').textContent = g.clicks ? Math.round(100 * good / g.clicks) + ' %' : '–';
}
function tick() { if (g.mode === 'play') g.elapsed = performance.now() - g.t0; $('sTime').textContent = fmt(g.elapsed); }
function showBest() { const b = store.get(bestKey()); $('best').textContent = b ? `Dein Bestwert hier: ${b.score} % in ${fmt(b.time)}` : ''; }
function fit() {
  if (!map || !g.scope.length) return;
  let w = 180, s = 90, e = -180, n = -90;
  for (const id of g.scope) { const b = byId.get(id).bbox; w = Math.min(w, b[0]); s = Math.min(s, b[1]); e = Math.max(e, b[2]); n = Math.max(n, b[3]); }
  map.fitBounds([w, s, e, n], {padding: 20, duration: 0});
}

// ---------- Klicks & Hover ----------
function regionAt(point) {
  if (!ready) return null;
  const box = [[point.x - 3, point.y - 3], [point.x + 3, point.y + 3]];
  const dots = map.queryRenderedFeatures(box, {layers: ['d-circle']});
  const f = dots[0] || map.queryRenderedFeatures(point, {layers: ['k-fill']})[0];
  return f ? canon.get(f.properties.id) : null;
}
function onClick(e) {
  const id = regionAt(e.point); if (!id) return;
  if (g.mode === 'play') answer(id);
  else if ($('setup').hidden && $('result').hidden) toast(byId.get(id).name, true);
}
let hovered = null;
function onHover(e) {
  const id = regionAt(e.point), tip = $('tip');
  if (hovered !== id) { if (hovered) setFlag(hovered, 'hover', false); hovered = id; if (id && g.mode === 'play' && !g.res[id] && g.scopeSet.has(id)) setFlag(id, 'hover', true); }
  const show = id && (g.mode !== 'play' ? g.scopeSet.has(id) : !!g.res[id]);
  if (!show) { tip.style.display = 'none'; return; }
  tip.textContent = byId.get(id).name; tip.style.display = 'block';
  tip.style.left = e.originalEvent.clientX + 14 + 'px'; tip.style.top = e.originalEvent.clientY + 12 + 'px';
}

// ---------- Bedienung ----------
function openSetup() { showBest(); $('setup').hidden = false; $('result').hidden = true; }
$('bMenu').onclick = () => { if (g.mode === 'play') { g.mode = 'paused'; clearInterval(g.timer); } openSetup(); };
$('setupForm').onsubmit = e => { e.preventDefault(); store.set('gq.group.' + ds.id, $('selGroup').value); start(); };
$('selDs').onchange = async () => { store.set('gq.ds', $('selDs').value); ready = false; for (const l of ['d-circle', 'l-line', 'k-line', 'k-fill']) if (map.getLayer(l)) map.removeLayer(l); for (const s of ['dots', 'laender', 'kreise']) if (map.getSource(s)) map.removeSource(s); state.clear(); await loadDs($('selDs').value); };
$('selGroup').onchange = () => { if (g.mode !== 'play') rebuild(); else showBest(); };
$('optMerge').onchange = () => { store.set('gq.merge', $('optMerge').checked); if (g.mode === 'play') { g.mode = 'paused'; clearInterval(g.timer); } rebuild(); };
$('optStyle').onchange = () => { store.set('gq.style', $('optStyle').value); ready = false; styleReady = false; map.setStyle(styleUrl()); };
for (const [k, id] of [['labels', 'optLabels'], ['dots', 'optDots'], ['states', 'optStates'], ['grp', 'optGrp']])
  $(id).onchange = () => { store.set('gq.' + k, $(id).checked); applyOptions(); };
$('bExplore').onclick = () => {
  g.mode = 'idle'; clearInterval(g.timer); stopHint(); $('setup').hidden = true;
  $('askName').textContent = 'Erkunden: Gebiet antippen oder überfahren'; $('askGrp').textContent = '';
};
$('bAgain').onclick = () => start();
$('bMiss').onclick = () => start(g.lastMiss);
$('bLook').onclick = () => { $('result').hidden = true; $('askName').textContent = 'Ergebnis: Gebiet antippen oder überfahren zeigt den Namen'; };

// ---------- Hilfen ----------
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function fmt(ms) { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])); }

init().catch(err => { $('askName').textContent = 'Karte konnte nicht geladen werden.'; console.error(err); });
}
