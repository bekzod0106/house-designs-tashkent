// The GLB files carry plain colours and material names; the shared textures and the
// surface qualities are attached here, so ten models use one set of maps.
import * as THREE from 'three';

// [name pattern, texture set, tile size in metres, options]. First match wins.
const RULES = [
  [/glass|water|mirror|lamp_glass|emissive/, null],
  [/^floor_base|parquet/, 'wood', 1.2, { colour: '#c09468' }],
  [/slate|^lead/, 'slate', 2.2],
  [/clay_tiles|tiles_g|yard_clay/, 'tiles', 2.4],
  [/^paving_straight/, 'paving', 3],
  [/^paving_|service_tile|service_floor/, 'paving', 1.7, { turn: Math.PI / 4 }],
  [/sidewalk/, 'paving', 1.6],
  [/^road|asphalt/, 'asphalt', 4],
  [/soil/, 'soil', 3],
  [/^lawn|grass_far/, 'grass', 2.2],
  [/travertine|trav_/, 'travertine', 1.6],
  [/marble|gazgan/, 'marble', 2.4],
  [/wood|walnut|oak|tread|stair_rail|door_g/, 'wood', 1.2],
  [/fabric|drape|linen|velvet|boucle|wool|rug|towel/, 'fabric', 0.6],
  [/limestone|stone|greige|cream_|portland|rustic|trim|plinth|^base_|curb|urn|^pot_|light_h|inlay/, 'stone', 1.8],
  [/white|wall|stucco|ochre|nb_|ceiling|ivory|yard_cream|plaster/, 'plaster', 2.5],
];
const loader = new THREE.TextureLoader(); // the viewer redraws through THREE.DefaultLoadingManager
const cache = new Map();

function texture(name, tile, turn, colour, anisotropy) {
  const key = `${name}|${tile}|${turn}`;
  if (!cache.has(key)) {
    const map = loader.load(`textures/${name}.webp`);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.setScalar(1 / tile);
    map.rotation = turn;
    map.anisotropy = anisotropy;
    if (colour) map.colorSpace = THREE.SRGBColorSpace;
    cache.set(key, map);
  }
  return cache.get(key);
}

export function dress(source, anisotropy) {
  const name = source.name.replace(/^web_/, '').replace(/\.\d+$/, '');
  const material = source.clone();
  material.vertexColors = source.vertexColors;
  material.envMapIntensity = 0.8;
  const inside = /^(in_|b_)/.test(name);

  if (/glass/.test(name) && !/^lamp/.test(name)) {
    // bright reflective pane with a light tint, so the rooms and curtains show through
    material.color.set('#b9cbd6');
    material.metalness = 0.55;
    material.roughness = 0.03;
    material.opacity = 0.34;
    material.transparent = true;
    material.depthWrite = false;
    material.envMapIntensity = 2.2;
    return material;
  }
  if (/^lamp_glass/.test(name)) {
    material.color.set('#ffe2b8');
    material.emissive.set('#ffb76a');
    material.emissiveIntensity = 0.6;
    material.transparent = false;
    material.opacity = 1;
    return material;
  }
  // rooms seen through the windows get a little warm light of their own
  if (/^(wall_int|drape|ceiling)/.test(name)) {
    material.emissive.copy(material.color).multiply(new THREE.Color('#ffd9ac'));
    material.emissiveIntensity = 0.12;
  }

  // very dark finishes are unreadable from above: lift them a little
  if (inside) {
    const { r, g, b } = material.color;
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (luminance < 0.06) material.color.lerp(new THREE.Color(0.25, 0.22, 0.19), (0.06 - luminance) * 4);
  }

  // indoors only wood, stone slabs and textiles carry a texture; painted joinery stays smooth
  const rule = inside && !/oak|walnut|marble|rug|drape|velvet|linen|boucle|towel|tread|cedar/.test(name)
    ? null : RULES.find(([pattern]) => pattern.test(name));
  if (!rule || !rule[1]) return material;
  const [, set, tile, options = {}] = rule;
  const turn = options.turn ?? 0;
  material.map = texture(`${set}_c`, tile, turn, true, anisotropy);
  // detail maps average 0.8, own-colour maps replace the colour altogether
  if (options.own) material.color.set('#ffffff');
  else if (options.colour) material.color.set(options.colour).multiplyScalar(1.25);
  else material.color.multiplyScalar(1.25);
  // the page's tone mapping keeps colours purer than the photos: calm the facade materials to match
  if (!inside && /^(stone|plaster|travertine|marble|tiles)/.test(set)) {
    const { r, g, b } = material.color;
    const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    material.color.lerp(new THREE.Color(grey, grey, grey), 0.35);
  }
  material.userData.detail = !options.own;
  if (set !== 'fabric') {
    material.normalMap = texture(`${set}_n`, tile, turn, false, anisotropy);
    material.normalScale.setScalar(0.7);
  }
  return material;
}

/* Repaints interior materials for a finish scheme; an empty table restores the exported colours. */
export function tint(material, table) {
  const name = material.name.replace(/^web_/, '').replace(/\.\d+$/, '');
  material.userData.base ??= material.color.clone();
  const hex = table[name.replace(/^in_/, '')];
  if (!hex) material.color.copy(material.userData.base);
  else material.color.set(hex).multiplyScalar(material.userData.detail ? 1.25 : 1);
}
