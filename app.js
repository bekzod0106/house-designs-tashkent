import { VARIANTS, SCHEMES, SHOTS, PROPOSAL, FLOORS, ROOMS, WAYPOINTS, INTERIOR_TINTS } from './data.js';
import { drawPlan, placeMarker, roomArea, roomRects, floorData } from './plan.js';
import { fullscreenButton, leaveFullscreen } from './fullscreen.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const byId = (id) => VARIANTS.find((v) => v.id === id);
const roomById = new Map(ROOMS.map((r) => [r.id, r]));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const smallScreen = matchMedia('(max-width: 900px), (pointer: coarse)');

let manifest = { images: {}, models: {}, panos: {}, points: {} };
let spec = null;
let variant = VARIANTS[0];
let view = 'home';
let room = 'f1_vestibule';
let planFloor = '1';

/* ---------- shared pieces ---------- */

const pending = () => el('span', { className: 'pending', textContent: 'Скоро появится' });

/* An image, or a quiet placeholder while it is still being rendered. */
function picture(key, alt, { thumb = false, eager = false } = {}) {
  const entry = manifest.images[key];
  if (!entry) return pending();
  const img = el('img', { alt, src: thumb ? entry.thumb : entry.full, loading: eager ? 'eager' : 'lazy', decoding: 'async' });
  img.addEventListener('error', () => img.replaceWith(pending()), { once: true });
  return img;
}

const floorName = (id) => FLOORS.find((f) => f.id === id).name;
const areaOf = (r) => (spec ? roomArea(spec, r) : '');
const photoKey = (r, extra = '') => (r.floor === 'yard'
  ? `yard/${variant.id}/${r.id}${extra}` : `interior/${variant.scheme}/${r.id}${extra}`);

/* Every room has one photo, some have a second one. */
function photosOf(r) {
  const meta = [r.name, floorName(r.floor), areaOf(r), r.floor === 'basement' ? PROPOSAL : ''].filter(Boolean).join(', ');
  const first = { key: photoKey(r), room: r, alt: `${r.name}, вариант ${variant.id}`, caption: meta };
  return manifest.images[photoKey(r, '_2')]
    ? [first, { ...first, key: photoKey(r, '_2'), alt: `${first.alt}, второй ракурс` }] : [first];
}
// galleries go from the yard inwards; the proposed basement comes last
const GALLERY = ['yard', '1', '2', 'basement'].map((id) => FLOORS.find((f) => f.id === id));
const orderedRooms = () => GALLERY.flatMap((f) => ROOMS.filter((r) => r.floor === f.id));
const allPhotos = () => orderedRooms().flatMap(photosOf);

function photoTile(slide, list, current) {
  const r = slide.room;
  const frame = el('span', { className: 'frame' }, picture(slide.key, slide.alt, { thumb: true }));
  const label = el('span', { className: 'label' }, el('span', { textContent: `${r.name}, ${floorName(r.floor).toLowerCase()}` }),
    el('span', { className: 'area', textContent: areaOf(r) }));
  const button = el('button', { type: 'button', className: 'tile' }, frame, label);
  if (r.floor === 'basement') button.append(el('span', { className: 'proposal', textContent: PROPOSAL }));
  button.addEventListener('click', () => openLightbox(list, list.findIndex((s) => s.key === slide.key)));
  return el('li', { className: current ? 'current' : '' }, button);
}

/* ---------- full-screen viewer ---------- */

let slides = [];
let slide = 0;

function showSlide() {
  const s = slides[slide];
  $('lb-stage').replaceChildren(picture(s.key, s.alt, { eager: true }));
  $('lb-caption').textContent = `${s.caption} (${slide + 1} из ${slides.length})`;
  $('lb-go').hidden = !s.room;
}
function step(delta) {
  slide = (slide + delta + slides.length) % slides.length;
  showSlide();
}
function openLightbox(list, index) {
  slides = list;
  slide = index;
  showSlide();
  $('lightbox').showModal();
}

/* ---------- home: ten fronts ---------- */

function buildHome() {
  for (const v of VARIANTS) {
    const card = el('button', { type: 'button', className: 'house-card' }, el('span', { className: 'front' }),
      el('b', { textContent: v.id }), el('span', { className: 'name', textContent: v.name }));
    card.dataset.variant = v.id;
    card.addEventListener('click', () => openHouse(v, card));
    $('houses').append(el('li', {}, card));
  }
}

function renderHome() {
  for (const card of document.querySelectorAll('.house-card')) {
    const hero = manifest.images[`exterior/${card.dataset.variant}_hero`];
    const box = card.querySelector('.front');
    if (!hero) box.replaceChildren(pending());
    else if (box.querySelector('img')?.getAttribute('src') !== hero.thumb) box.replaceChildren(el('img', { src: hero.thumb, alt: '' }));
  }
}

let opening = false;

/* The chosen house flies to where the 3D view will be, the others fade out. */
async function openHouse(v, card) {
  if (opening) return;
  opening = true;
  const home = $('home');
  home.inert = true;
  const front = card.querySelector('.front img');
  let flyer = null;
  if (!reducedMotion.matches && front?.naturalWidth) {
    const from = front.getBoundingClientRect();
    flyer = front.cloneNode();
    flyer.className = 'flyer';
    Object.assign(flyer.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    document.body.append(flyer);
    front.style.visibility = 'hidden';
    card.parentElement.className = 'chosen';
    home.classList.add('leaving');
    const width = Math.min(innerWidth * 0.8, (innerHeight * 0.7 * 16) / 9);
    const scale = width / from.width;
    const x = (innerWidth - width) / 2 - from.left;
    const y = (innerHeight - (width * 9) / 16) / 2 - from.top;
    await flyer.animate([{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) scale(${scale})` }],
      { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }).finished;
  }
  history.pushState({ depth: 1 }, '', `#house=${v.id}`);
  route();
  flyer?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.then(() => flyer.remove());
  if (front) front.style.visibility = '';
  card.parentElement.className = '';
  home.classList.remove('leaving');
  home.inert = false;
  opening = false;
}

/* ---------- house view ---------- */

let viewer = null;
let viewerPromise = null;
let shownModel = '';

async function renderModel() {
  const model = manifest.models[variant.id];
  const note = $('model-note');
  if (!model) {
    viewer?.clear();
    shownModel = '';
    $('door').hidden = true;
    note.textContent = `3D-модель варианта ${variant.id} скоро появится.`;
    return;
  }
  if (shownModel === model.url) return;
  const wanted = model.url;
  shownModel = wanted;
  note.textContent = 'Загружается модель…';
  try {
    viewerPromise ??= import('./viewer3d.js').then((m) => m.createViewer($('viewport'), { door: $('door'), labels: $('room-labels') }));
    viewer = await viewerPromise;
    if (shownModel !== wanted) return;
    viewer.clear();
    await viewer.load(wanted, `3D-модель дома, вариант ${variant.id}`);
    if (shownModel !== wanted) return;
    applyLayers();
    note.textContent = '';
  } catch (error) {
    console.error('3D model failed', error);
    shownModel = '';
    viewerPromise = viewer ? viewerPromise : null;
    note.textContent = 'Не удалось показать 3D-модель. Проверьте, что браузер поддерживает WebGL.';
  }
}

/* Which level of the dollhouse is open: null when the house is closed. */
function openLevel() {
  if ($('show-basement').checked) return 'basement';
  if (!$('show-floor2').checked) return '1';
  return $('show-roof').checked ? null : '2';
}

async function applyLayers() {
  const basement = $('show-basement').checked;
  const floor2 = $('show-floor2').checked;
  $('show-floor2').disabled = basement;
  $('show-roof').disabled = basement || !floor2;
  const level = openLevel();

  // room names, each a button into the tour
  $('room-labels').replaceChildren(...(level && spec ? ROOMS.filter((r) => r.floor === level) : []).map((r) => {
    const [x0, y0, x1, y1] = floorData(spec, r.floor).rooms[r.key];
    const height = { basement: -1.9, 1: 1.4, 2: 4.9 }[r.floor];
    const node = el('button', { type: 'button', className: 'room-label', textContent: r.name, hidden: true });
    node.setAttribute('aria-label', `${r.name}: открыть в туре`);
    node.dataset.at = `${(x0 + x1) / 2},${height},${-(y0 + y1) / 2}`;
    node.addEventListener('click', () => goTo(r.id));
    return node;
  }));
  $('layer-note').textContent = basement ? `Подвал. ${PROPOSAL}` : '';
  if (!viewer) return;
  viewer.setLayers({ roof: floor2 && $('show-roof').checked, floor2, basement });
  viewer.redraw();

  // furniture is heavy, so it is fetched only when a level is opened
  const file = level && manifest.models[`interior_${level === 'basement' ? 'b' : level}`];
  if (level && !file) $('layer-note').textContent += ' Мебель скоро появится.';
  try {
    if (file) $('layer-note').textContent = `${basement ? `Подвал. ${PROPOSAL}. ` : ''}Загружается мебель…`;
    await viewer.setInterior(file ? file.url : null, INTERIOR_TINTS[variant.scheme]);
    if (file) $('layer-note').textContent = basement ? `Подвал. ${PROPOSAL}` : '';
  } catch (error) {
    console.error('interior failed', error);
    $('layer-note').textContent = 'Мебель не загрузилась.';
  }
}

const shotAlt = (v, shot) => `Вариант ${v.id}, ${v.name}: ${shot.alt}`;
const shotSlides = () => SHOTS.map((shot) => ({
  key: `exterior/${variant.id}_${shot.id}`, alt: shotAlt(variant, shot), caption: `${variant.id}. ${variant.name}, ${shot.name.toLowerCase()}`,
}));

function renderHouseImages() {
  $('house-name').textContent = `${variant.id}. ${variant.name}`;
  $('house-line').textContent = variant.line;
  $('scheme-name').textContent = `интерьер «${SCHEMES[variant.scheme]}», потолок 3,2 м (допущение)`;

  const photos = allPhotos();
  $('gallery').replaceChildren(...GALLERY.map((floor) => {
    const title = el('div', { className: 'floor-title' }, el('h3', { textContent: floor.name }));
    if (floor.id === 'basement') title.append(el('p', { className: 'proposal', textContent: PROPOSAL }));
    const list = el('ul', { className: 'tiles' }, ...photos.filter((s) => s.room.floor === floor.id).map((s) => photoTile(s, photos)));
    return el('div', {}, title, list);
  }));

  $('shot-list').replaceChildren(...SHOTS.map((shot, index) => {
    const key = `exterior/${variant.id}_${shot.id}`;
    const button = el('button', { type: 'button', className: 'tile' },
      el('span', { className: 'frame' }, picture(key, shotAlt(variant, shot), { thumb: true })),
      el('span', { className: 'label' }, el('span', { textContent: shot.name })));
    button.addEventListener('click', () => openLightbox(shotSlides(), index));
    return el('li', {}, button);
  }));
  renderCompare();
}

/* ---------- compare ---------- */

function renderCompare() {
  const shot = SHOTS.find((s) => s.id === $('cmp-shot').value);
  for (const side of ['a', 'b']) {
    const v = byId($(`cmp-${side}`).value);
    const figure = $(`side-${side}`);
    figure.querySelector('.slot').replaceChildren(picture(`exterior/${v.id}_${shot.id}`, shotAlt(v, shot)));
    figure.querySelector('figcaption').textContent = `${v.id}. ${v.name}`;
  }
}

function setMode() {
  const curtain = document.querySelector('input[name="cmp-mode"]:checked').value === 'curtain';
  $('cmp-stage').classList.toggle('curtain-mode', curtain);
  $('cmp-stage').classList.toggle('side-mode', !curtain);
}

function buildCompare() {
  for (const id of ['cmp-a', 'cmp-b']) {
    $(id).append(...VARIANTS.map((v) => new Option(`${v.id}. ${v.name}`, v.id)));
    $(id).addEventListener('change', renderCompare);
  }
  $('cmp-b').value = 'B';
  $('cmp-shot').append(...SHOTS.map((s) => new Option(s.name, s.id)));
  $('cmp-shot').addEventListener('change', renderCompare);
  for (const radio of document.querySelectorAll('input[name="cmp-mode"]')) radio.addEventListener('change', setMode);
  $('cmp-range').addEventListener('input', (e) => $('cmp-stage').style.setProperty('--split', `${e.target.value}%`));
  setMode();
}

/* ---------- tour ---------- */

let pano = null;
let panoPromise = null;
let marker = { pos: [0, 0], heading: Math.PI / 2 };
let shownRoom = '';

const placeInfo = (id) => roomById.get(id) ?? (WAYPOINTS[id] && { id, ...WAYPOINTS[id] });

function panoUrl(id) {
  const key = placeInfo(id)?.floor === 'yard' ? `yard/${variant.id}/${id}` : `int/${variant.scheme}/${id}`;
  const entry = manifest.panos[key];
  return entry ? (smallScreen.matches ? entry.small : entry.full) : null;
}

/* Position from points.json; before it exists, the middle of the room. */
function pointOf(id) {
  if (manifest.points[id]) return manifest.points[id];
  const info = roomById.get(id);
  const r = info && spec && roomRects(spec, info)[0];
  if (!r) return { pos: [7.9, 6, 1.55], look: [7.9, 11, 1.55], links: [] };
  const floorZ = { basement: -2.9, 1: 0.45, 2: 3.95, yard: 0 }[info.floor];
  const [x, y] = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
  return { pos: [x, y, floorZ + 1.55], look: [x, y + 2, floorZ + 1.55], links: [] };
}

function updateMarker() {
  const svg = $('tour-plan').querySelector('svg');
  if (!svg || !spec) return;
  if (planFloor !== placeInfo(room).floor) svg.querySelector('.here')?.remove();
  else placeMarker(svg, spec.lot[3], marker.pos, marker.heading);
}

function renderPlan() {
  if (!spec) return;
  const focused = document.activeElement?.closest?.('#tour-plan .room')?.dataset.room;
  const svg = drawPlan(spec, planFloor, goTo);
  svg.querySelector(`[data-room="${room}"]`)?.classList.add('current');
  $('tour-plan').replaceChildren(svg);
  if (focused) svg.querySelector(`[data-room="${focused}"]`)?.focus();
  $('plan-proposal').hidden = planFloor !== 'basement';
  for (const tab of $('plan-tabs').children) tab.setAttribute('aria-pressed', String(tab.dataset.floor === planFloor));
  updateMarker();
}

function renderTourPhotos() {
  const floor = placeInfo(room).floor;
  const photos = allPhotos();
  // the room you stand in comes first
  const list = photos.filter((s) => s.room.floor === floor)
    .sort((a, b) => Number(b.room.id === room) - Number(a.room.id === room));
  $('tour-photos').replaceChildren(...list.map((s) => photoTile(s, photos, s.room.id === room)));
}

async function renderTour() {
  const info = placeInfo(room);
  $('tour-name').textContent = info.name;
  $('tour-meta').textContent = [`Вариант ${variant.id}`, floorName(info.floor), roomById.has(room) ? areaOf(info) : '',
    info.floor === 'basement' ? PROPOSAL : ''].filter(Boolean).join(', ');
  planFloor = info.floor;
  const point = pointOf(room);
  marker = { pos: point.pos, heading: Math.atan2(point.look[1] - point.pos[1], point.look[0] - point.pos[0]) };
  renderPlan();
  renderTourPhotos();

  const url = panoUrl(room);
  const key = `${variant.id}/${room}/${url}/${point.links.length}`;
  if (key === shownRoom) return;
  shownRoom = key;

  const links = point.links.filter((link) => placeInfo(link.to)).map((link) => {
    const target = placeInfo(link.to);
    const node = el('button', { type: 'button', className: 'arrow', textContent: target.name });
    node.setAttribute('aria-label', `Перейти: ${target.name}`);
    node.addEventListener('click', () => goTo(link.to));
    const away = el('button', { type: 'button', textContent: target.name });
    away.addEventListener('click', () => goTo(link.to));
    return { node, away, at: link.at };
  });
  const hadFocus = $('arrows').contains(document.activeElement) || $('away').contains(document.activeElement);
  for (const { node } of links) node.hidden = true; // placed once the picture is there
  $('arrows').replaceChildren(...links.map((l) => l.node));
  $('away-list').replaceChildren(...links.map((l) => l.away));
  $('away').hidden = !links.length;
  $('pano-note').textContent = url ? 'Загружается…' : 'Панорама скоро появится';

  try {
    panoPromise ??= import('./pano.js').then((m) => m.createPano($('pano'), {
      onView: (heading) => {
        marker.heading = heading;
        updateMarker();
      },
    }));
    pano = await panoPromise;
    if (shownRoom !== key) return;
    if (hadFocus) pano.canvas.focus({ preventScroll: true });
    const shown = await pano.show({ url, ...point, links, label: `Панорама 360: ${info.name}` });
    if (shown === null || shownRoom !== key) return;
    $('pano-note').textContent = shown ? '' : 'Панорама скоро появится';
    // warm the cache for the rooms next door
    for (const link of smallScreen.matches ? point.links.slice(0, 3) : point.links) {
      const next = panoUrl(link.to);
      if (next) new Image().src = next;
    }
  } catch (error) {
    console.error(error);
    shownRoom = '';
    $('pano-note').textContent = 'Не удалось открыть панораму. Проверьте, что браузер поддерживает WebGL.';
  }
}

/* Moving between rooms keeps one history entry, so "back" leaves the tour. */
function goTo(id) {
  const hash = `#house=${variant.id}&room=${id}`;
  if (view === 'tour') history.replaceState(history.state, '', hash);
  else history.pushState({ depth: (history.state?.depth ?? 0) + 1 }, '', hash);
  route();
}

function buildTour() {
  for (const floor of FLOORS) {
    const tab = el('button', { type: 'button', textContent: floor.tab });
    tab.dataset.floor = floor.id;
    tab.addEventListener('click', () => {
      planFloor = floor.id;
      renderPlan();
    });
    $('plan-tabs').append(tab);
  }
}

/* ---------- facts ---------- */

function renderFacts() {
  $('site-plan').replaceChildren(drawPlan(spec, 'yard'));
  $('room-tables').replaceChildren(...['1', '2', 'basement'].map((floor) => {
    const rows = ROOMS.filter((r) => r.floor === floor && floorData(spec, floor).rooms[r.key]).map((r) =>
      el('tr', {}, el('th', { scope: 'row', textContent: r.name }), el('td', { textContent: areaOf(r) })));
    const head = el('tr', {}, el('th', { scope: 'col', textContent: 'Помещение' }), el('th', { scope: 'col', textContent: 'Площадь' }));
    const note = floor === 'basement' ? `. ${PROPOSAL}` : ' по чертежам';
    return el('table', {}, el('caption', { textContent: `${floorName(floor)}${note}, приблизительно` }),
      el('thead', {}, head), el('tbody', {}, ...rows));
  }));
}

/* ---------- routing: #house=C and #house=C&room=f1_hall ---------- */

function route() {
  const params = new URLSearchParams(location.hash.slice(1));
  const chosen = byId(params.get('house'));
  const target = params.get('room');
  const next = !chosen ? 'home' : placeInfo(target) ? 'tour' : 'house';
  const previous = view;
  const last = variant;
  view = next;
  if (chosen) variant = chosen;
  if (next === 'tour') room = target;
  if ($('lightbox').open) $('lightbox').close();
  $('home').hidden = next !== 'home';
  $('house').hidden = next !== 'house';
  $('tour').hidden = next !== 'tour';

  if (next === 'house') {
    if (last !== variant) {
      $('cmp-a').value = variant.id;
      if ($('cmp-b').value === variant.id) $('cmp-b').value = VARIANTS.find((v) => v.id !== variant.id).id;
    } else if (!$('house-name').textContent) {
      $('cmp-a').value = variant.id;
    }
    renderHouseImages();
    renderModel();
  }
  if (next === 'tour') renderTour();

  // every room opens with the title and the back button in view
  if (next === 'tour') scrollTo({ top: 0, behavior: 'instant' });
  if (previous === next) return;
  leaveFullscreen();
  scrollTo({ top: 0, behavior: 'instant' });
  if (next === 'home') document.querySelector(`.house-card[data-variant="${last.id}"]`)?.focus({ preventScroll: true });
  else $(next === 'tour' ? 'tour-name' : 'house-name').focus({ preventScroll: true });
}

/* "Back": one step up. Uses history when we got here by clicking, else replaces. */
function back() {
  if (view === 'home') return;
  if (history.state?.depth > 0) {
    history.back();
    return;
  }
  history.replaceState(null, '', view === 'tour' ? `#house=${variant.id}` : location.pathname);
  route();
}

/* ---------- start ---------- */

function renderAll() {
  renderHome();
  if (view === 'house') {
    renderHouseImages();
    renderModel();
  }
  if (view === 'tour') renderTour();
}

let lastManifest = '';
async function refresh() {
  try {
    const response = await fetch('api/manifest.json');
    if (!response.ok) throw new Error(`manifest ${response.status}`);
    const text = await response.text();
    if (text === lastManifest) return;
    lastManifest = text;
    manifest = JSON.parse(text);
    renderAll();
  } catch {
    // keep what is already on screen; with nothing loaded yet, a weak connection gets another try
    if (!lastManifest) setTimeout(refresh, 3000);
  }
}

buildHome();
fullscreenButton($('pano'), $('pano-wrap'));
fullscreenButton($('viewport'), $('viewport'));
buildCompare();
buildTour();

for (const button of document.querySelectorAll('.back')) button.addEventListener('click', back);
for (const button of document.querySelectorAll('.enter')) button.addEventListener('click', () => goTo('f1_vestibule'));
for (const button of document.querySelectorAll('[data-view]')) button.addEventListener('click', () => viewer?.setView(button.dataset.view));
$('zoom-in').addEventListener('click', () => viewer?.zoom(0.85));
$('zoom-out').addEventListener('click', () => viewer?.zoom(1.18));
$('show-roof').addEventListener('change', applyLayers);
$('show-floor2').addEventListener('change', applyLayers);
$('show-basement').addEventListener('change', applyLayers);
$('lb-prev').addEventListener('click', () => step(-1));
$('lb-next').addEventListener('click', () => step(1));
$('lb-close').addEventListener('click', () => $('lightbox').close());
$('lb-go').addEventListener('click', () => {
  const id = slides[slide].room.id;
  $('lightbox').close();
  goTo(id);
});
$('lightbox').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});
addEventListener('keydown', (e) => {
  // an open dialog or select handles its own Escape
  if (e.key !== 'Escape' || e.defaultPrevented || $('lightbox').open || e.target.tagName === 'SELECT') return;
  back();
});
addEventListener('popstate', route);

try {
  spec = await (await fetch('api/spec.json')).json();
  renderFacts();
} catch (error) {
  console.error(error);
  $('room-tables').textContent = 'Данные плана не загрузились.';
}
await refresh();
route();
// fetch the 3D code while the ten houses are being looked at, so the first model opens sooner
const warm = () => setTimeout(() => import('./viewer3d.js').catch(() => {}), 500);
if (document.readyState === 'complete') warm(); else addEventListener('load', warm, { once: true });
// a published copy never changes; the local one gains renders as they finish
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') setInterval(() => { if (!document.hidden && !$('lightbox').open) refresh(); }, 20000);
