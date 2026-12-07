// A pane of glass in front of the sky: the Hero sky seen through a window. Rain beads on it and
// trickles down it, and snow lands on it as crystals that melt where it is warm.
//
// The orb's rain is a simulation of every drop (rain.ts), scanned for every pixel, on a sphere:
// right for an orb, and too much for a canvas the size of a page. This is drawn from the clock
// alone, a few drops to look at for each pixel whatever the canvas's size, with no state to keep
// or to port.
export const PANE = /* glsl */ `
// A runner's path down its column: nearly straight, wandering a little, fixed on the glass.
float panePath(float col, float width, float key, float y) {
  vec2 h = vec2(hash2(vec2(col + 17.3, key)), hash2(vec2(col, key + 41.7)));
  return (col + 0.5 + 0.16 * sin(y / width * (0.5 + 0.5 * h.y) + h.x * 40.0)
    + 0.07 * sin(y / width * 2.3 + h.y * 30.0)) * width;
}
// A column's runners: the radius of their heads (0 where the column has none), how far apart
// they follow one another, and how far they have run. A head sticks and slips: it creeps, then
// lets go, never quite still.
vec3 paneColumn($U float col, float width, float key, float time) {
  float wetness = $D(weather.rain.enabled) * $D(weather.rain.density);
  float flow = sat($D(weather.rain.run) / 2.4);
  float share = sat((wetness * (0.3 + 0.6 * flow) - hash2(vec2(col, key))) * 6.0);
  if (share <= 0.0) return vec3(0.0);
  vec2 h = vec2(hash2(vec2(col + 17.3, key)), hash2(vec2(col, key + 41.7)));
  float radius = width * (0.09 + 0.08 * h.x) * mix(0.75, 1.1, sat($D(weather.rain.size) * 0.5)) * share;
  float span = width * (14.0 + 8.0 * h.y);
  float tau = time * (0.02 + 0.03 * $D(weather.rain.run)) * (0.6 + 0.8 * h.x) / span + h.y * 7.0;
  float run = tau + 0.01364 * sin(43.98 * tau + h.x * 6.283) + 0.002817 * sin(71.0 * tau + h.y * 6.283);
  return vec3(radius, span, run * span);
}
// Keep the water p sits deepest in: q is where p is in it, 1 at its edge; r its radius, negative
// for a film, which is too thin to be much of a lens or to catch a glint.
void paneKeep(vec2 q, float r, inout vec4 hit, inout float near) {
  float d = length(q);
  if (r == 0.0 || d >= near) return;
  near = d;
  hit = vec4(q, r, 1.0);
}
// One size of runner: its head, the film of water it draws out behind it, and the beads that
// film breaks into, which stay where they formed and dry away.
void paneRunners($U vec2 p, float width, float key, float time, inout vec4 hit, inout float near) {
  float col = floor(p.x / width);
  vec3 column = paneColumn($u col, width, key, time);
  float radius = column.x;
  if (radius <= 0.0) return;
  float span = column.y;
  float above = mod(p.y + column.z, span);
  // The head under p, or the one over it.
  float rise = above > span - radius * 1.6 ? above - span : above;
  vec2 rel = vec2(p.x - panePath(col, width, key, p.y - rise), rise);
  // Heavier below: it narrows and lengthens over its middle.
  if (rel.y > 0.0) rel = vec2(rel.x * (1.0 + 0.5 * rel.y / radius), rel.y * 0.7);
  paneKeep(rel / radius, radius, hit, near);
  float jitter = hash2(vec2(col + 3.3, key + 9.9));
  float aside = p.x - panePath(col, width, key, p.y);
  float reach = radius * (5.0 + 6.0 * jitter);
  if (above < reach) {
    float film = radius * 0.3 * sqrt(1.0 - above / reach);
    paneKeep(vec2(aside / film, 0.0), -film, hit, near);
  }
  float gap = radius * 1.7;
  float slot = floor(p.y / gap);
  vec2 j = vec2(hash2(vec2(slot, col + key)), hash2(vec2(col + key, slot + 9.1)));
  if (j.x > 0.4) {
    float y = (slot + 0.3 + 0.4 * j.y) * gap;
    float behind = mod(y + column.z, span);
    float trail = span * (0.35 + 0.3 * jitter);
    float size = radius * (0.2 + 0.28 * j.y)
      * smoothstep(radius * 1.2, radius * 2.4, behind) * (1.0 - smoothstep(trail * 0.4, trail, behind));
    vec2 at = vec2(panePath(col, width, key, y) + (j.x - 0.7) * radius * 0.9, y);
    if (size > 0.0) paneKeep((p - at) / size, size, hit, near);
  }
}
// How lately a runner of this size wiped the glass at a point: 1 as it passes, 0 once dry.
float paneWiped($U vec2 at, float width, float key, float time) {
  float col = floor(at.x / width);
  vec3 column = paneColumn($u col, width, key, time);
  if (column.x <= 0.0) return 0.0;
  float aside = abs(at.x - panePath(col, width, key, at.y));
  float above = mod(at.y + column.z, column.y);
  return cover(aside - column.x * 1.3, column.x * 0.3) * (1.0 - smoothstep(column.y * 0.45, column.y * 0.9, above));
}
// One size of bead: drops that sit where they landed, swelling as more rain joins them, until
// they dry or a runner takes them with it.
void paneBeads($U vec2 p, float grid, float key, float time, inout vec4 hit, inout float near) {
  float wetness = $D(weather.rain.enabled) * $D(weather.rain.density);
  float flow = sat($D(weather.rain.run) / 2.4);
  vec2 cell = floor(p / grid);
  vec2 h = vec2(hash2(cell + vec2(key, 3.7)), hash2(cell + vec2(8.3, key)));
  float life = time / (30.0 + 50.0 * h.x) + h.y * 13.0;
  float turn = floor(life);
  float f = life - turn;
  if (hash2(cell + vec2(turn * 1.7, key + 77.0)) > wetness * (0.5 + 0.4 * flow)) return;
  vec3 j = vec3(hash2(cell + vec2(turn, key + 1.3)), hash2(cell + vec2(key + 5.9, turn)), hash2(cell + vec2(turn + 2.2, key)));
  vec2 at = (cell + 0.3 + 0.4 * j.xz) * grid;
  float size = grid * (0.07 + 0.23 * j.y * j.y) * (0.6 + 0.4 * f)
    * smoothstep(0.0, 0.06, f) * (1.0 - smoothstep(0.9, 1.0, f));
  size *= 1.0 - max(paneWiped($u at, 0.17, 3.1, time), paneWiped($u at, 0.095, 47.9, time));
  if (size > 0.0) paneKeep((p - at) / size, size, hit, near);
}
// The water on the pane at p: where p is in it (1 at its edge), its radius, and how much of p it
// covers. near is how close p is to any water, by the same measure, for the shade round a drop.
vec4 paneWater($U vec2 p, float px, float time, inout float near) {
  if ($D(weather.rain.enabled) * $D(weather.rain.density) <= 0.0) return vec4(0.0);
  float t = time * (1.0 - $D(weather.reducedMotion));
  vec4 hit = vec4(0.0);
  paneRunners($u p, 0.17, 3.1, t, hit, near);
  paneRunners($u p, 0.095, 47.9, t, hit, near);
  paneBeads($u p, 0.12, 11.3, t, hit, near);
  paneBeads($u p, 0.045, 71.7, t, hit, near);
  if (hit.z == 0.0) return vec4(0.0);
  return vec4(hit.xy, hit.z, cover((length(hit.xy) - 1.0) * abs(hit.z), px));
}
// Snow on the pane: crystals that land whole and stay, their fine branches going first as they
// melt, sooner the warmer it is. Each is one of the orb's own crystals (snow.ts).
vec4 paneCrystals($U vec4 c, vec2 p, float px, float time) {
  float snow = $D(weather.snow.enabled) * sat($D(weather.snow.amount) + $D(weather.snow.react) * uData[0].z);
  if (snow <= 0.0) return c;
  float melt = $D(weather.snow.melt);
  float t = time * (1.0 - $D(weather.reducedMotion));
  for (int layer = 0; layer < 2; layer++) {
    float grid = layer == 0 ? 0.2 : 0.11;
    vec2 cell = floor(p / grid);
    vec2 h = vec2(hash2(cell + vec2(float(layer) * 31.7, 4.1)), hash2(cell + vec2(9.2, float(layer) * 17.9)));
    float life = t / (mix(34.0, 12.0, melt) * (0.7 + 0.6 * h.x)) + h.y * 11.0;
    float turn = floor(life);
    float f = life - turn;
    vec2 seed = cell + vec2(turn * 3.1 + float(layer) * 57.0, turn * 1.7);
    if (hash2(seed + vec2(2.9, 6.1)) > snow * 0.55) continue;
    // Fewer plates than fall on the orb: at this size a plate is a blank hexagon.
    if (hash2(seed + vec2(12.7, 31.9)) < 0.24) seed += vec2(19.3, 7.1);
    vec3 j = vec3(hash2(seed), hash2(seed + vec2(5.3, 1.9)), hash2(seed + vec2(7.7, 3.3)));
    float radius = grid * (0.15 + 0.17 * j.x) * (0.55 + 0.25 * $D(weather.snow.size));
    vec2 at = (cell + 0.5 + (j.yz - 0.5) * 0.3) * grid;
    vec2 rel = rotate2((p - at) / radius, j.x * 6.283);
    if (dot(rel, rel) > 1.3) continue;
    float ice = 1.0 - smoothstep(mix(0.85, 0.35, melt), 0.97, f);
    float shown = smoothstep(0.0, 0.03, f) * (1.0 - smoothstep(0.93, 1.0, f));
    float d = snowCrystal(rel, seed, max(ice, 0.02));
    // A little shade round it, so a white crystal reads on a pale sky.
    c = over(c, vec3(0.08, 0.12, 0.2), 0.16 * shown * cover(d - 0.05, px / radius * 2.0 + 0.03));
    c = over(c, $C(weather.snow.color), 0.92 * shown * cover(d, px / radius));
  }
  return c;
}
// The pane over the sky behind it, which was drawn through the water's lens already (see
// weatherView): a drop's dark edge and the light it catches, the shade round it, then the snow.
vec4 paneOver($U vec4 c, vec2 p, float px, float time, vec4 wet, float near) {
  c.rgb *= 1.0 - 0.1 * (1.0 - smoothstep(1.0, 1.5, near)) * (1.0 - wet.w);
  if (wet.w > 0.0) {
    vec3 seen = c.rgb * 1.05 + 0.025;
    if (wet.z < 0.0) {
      seen = c.rgb * (1.0 - 0.14 * smoothstep(0.3, 1.0, length(wet.xy))) + 0.015;
    } else {
      seen *= 1.0 - 0.4 * smoothstep(0.5, 1.0, length(wet.xy));
      vec2 toward = vec2($D(light.x), $D(light.y)) - p;
      toward /= max(length(toward), 0.0001);
      vec2 lit = wet.xy - toward * 0.5;
      vec2 far = wet.xy + toward * 0.55;
      seen += $C(light.color) * 0.6 * exp(-dot(lit, lit) * 14.0) + 0.12 * exp(-dot(far, far) * 9.0);
    }
    c.rgb = mix(c.rgb, min(seen, vec3(1.0)), wet.w);
  }
  return paneCrystals($u c, p, px, time);
}
`;
