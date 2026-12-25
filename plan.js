// Plans are drawn straight from spec/house.json. The street is at the bottom, so world Y is flipped.
import { ROOMS } from './data.js';

const NS = 'http://www.w3.org/2000/svg';

export function floorData(spec, floor) {
  return floor === 'basement' ? spec.basement : spec[`floor${floor}`];
}

/* Rectangles [x0, y0, x1, y1] that make up a room on the plan. */
export function roomRects(spec, room) {
  if (room.floor !== 'yard') return [floorData(spec, room.floor).rooms[room.key]].filter(Boolean);
  if (room.key === 'front') return [[0.25, 6.45, 15.55, 10.2]];
  return room.key.split('+').map((key) => spec.site.zones[key]).filter(Boolean);
}

export function roomArea(spec, room) {
  const size = (r) => (r[2] - r[0]) * (r[3] - r[1]);
  let value;
  if (room.key === 'front') {
    // open yard between the street wall and the house, without the yard buildings
    const z = spec.site.zones;
    value = spec.lot[2] * 10.251 - [z.summer_kitchen, z.yard_wc, z.yard_store, z.carport].reduce((sum, r) => sum + size(r), 0);
  } else {
    value = roomRects(spec, room).reduce((sum, r) => sum + size(r), 0);
  }
  const text = value.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${room.key === 'front' ? '≈ ' : ''}${text} м²`;
}

function make(tag, attrs, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent?.append(node);
  return node;
}

/* onRoom(id) makes the rooms clickable; without it the drawing is static. */
export function drawPlan(spec, floor, onRoom) {
  const [, , width, depth] = spec.lot;
  const yard = floor === 'yard';
  const box = yard ? `-0.3 -0.3 ${width + 0.6} ${depth + 0.6}` : `-0.3 ${depth - 23.3} ${width + 0.6} 13.6`;
  const svg = make('svg', { viewBox: box, class: 'plan-svg' });
  const rect = ([x0, y0, x1, y1], cls, parent = svg) =>
    make('rect', { x: x0, y: depth - y1, width: x1 - x0, height: y1 - y0, class: cls }, parent);

  for (const room of ROOMS.filter((r) => r.floor === floor)) {
    const group = make('g', { class: 'room', 'data-room': room.id }, svg);
    for (const r of roomRects(spec, room)) rect(r, 'zone', group);
    if (!onRoom) continue;
    group.setAttribute('role', 'button');
    group.setAttribute('tabindex', '0');
    group.setAttribute('aria-label', room.name);
    make('title', {}, group).textContent = room.name;
    group.addEventListener('click', () => onRoom(room.id));
    group.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      onRoom(room.id);
    });
  }
  const walls = yard ? [...spec.site.walls, ...spec.floor1.walls] : floorData(spec, floor).walls;
  for (const r of walls) rect(r, 'wall');
  return svg;
}

/* "You are here": position plus the direction of view. */
export function placeMarker(svg, depth, [x, y], heading) {
  let marker = svg.querySelector('.here');
  if (!marker) {
    marker = make('g', { class: 'here' }, svg);
    make('path', { d: 'M0 0 L1.5 -0.85 A1.75 1.75 0 0 1 1.5 0.85 Z', class: 'cone' }, marker);
    make('circle', { r: 0.34 }, marker);
  }
  marker.setAttribute('transform', `translate(${x} ${depth - y}) rotate(${(-heading * 180) / Math.PI})`);
}
