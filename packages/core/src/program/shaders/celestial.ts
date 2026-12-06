/** A selectable sky scene. Weather never replaces another contents renderer. */
export const CELESTIAL_CONTENTS = /* glsl */ `
// The faint field of stars: a point in some cells of a grid, each with its own brightness and
// its own slow flicker. share is how many cells hold one; the Milky Way raises it along its band.
float starField(vec2 p, float w, float blur, float share, float time, float twinkle) {
  vec2 cell = floor(p*38.0);
  if (hash2(cell+vec2(45.3,1.1)) < 1.0-share) return 0.0;
  vec2 centre = (cell+vec2(hash2(cell),hash2(cell+vec2(7.1,13.2))))/38.0;
  float area = max(w*w*0.6,0.0000015);
  float spread = area+blur*blur;
  float tone = hash2(cell+vec2(3.7,91.2));
  float flicker = 1.0-twinkle*0.5*(1.0+sin(time*(1.5+tone*5.0)+tone*40.0));
  return exp(-dot(p-centre,p-centre)/spread)*area/spread*(0.3+0.7*tone*tone)*flicker;
}
// The few bright stars: larger, tinted from warm to blue-white, and twinkling harder. The four
// cells round p are read, so a star's glow is whole where it crosses into the next cell.
vec3 brightStars(vec2 p, float w, float blur, float time, float twinkle) {
  vec3 sum = vec3(0.0);
  vec2 base = floor(p*9.0-0.5);
  for (int k = 0; k < 4; k++) {
    vec2 cell = base+vec2(float(k-2*(k/2)),float(k/2));
    float seed = hash2(cell+vec2(61.7,23.9));
    if (seed > 0.4) continue;
    float tone = hash2(cell+vec2(17.3,5.9));
    vec2 centre = (cell+0.5+(vec2(hash2(cell+vec2(2.3,8.1)),hash2(cell+vec2(9.4,3.6)))-0.5)*0.8)/9.0;
    float area = max(w*w*0.6,0.0000015)*(1.6+2.6*tone);
    float spread = area+blur*blur;
    float flicker = 1.0-twinkle*0.5*(1.0+sin(time*(2.0+seed*9.0)+tone*31.0))*(0.6+0.4*sin(time*(0.9+tone*1.7)+seed*50.0));
    float star = exp(-dot(p-centre,p-centre)/spread)*area/spread*(0.75+0.75*tone)*flicker;
    sum += mix(vec3(1.0,0.84,0.68),vec3(0.76,0.86,1.0),hash2(cell+vec2(29.1,47.6)))*1.15*star;
  }
  return sum;
}
// The galaxy seen edge on: a soft band across the sky, clumped into star clouds, with a darker
// lane of dust down its middle. x is the band's light, y how near its middle a point is.
vec2 milkyWay(vec2 p) {
  vec2 q = rotate2(p,-0.62);
  float d = q.y-0.08+0.07*sin(q.x*1.3+0.6);
  float band = exp(-d*d/0.055);
  if (band < 0.004) return vec2(0.0);
  float clouds = fbm(q*vec2(2.1,4.6)+vec2(3.1,7.4),4);
  float dust = smoothstep(0.34,0.62,fbm(q*vec2(3.4,9.0)+vec2(11.2,1.7),3))*exp(-d*d/0.006);
  return vec2(band*(0.3+1.3*clouds*clouds)*(1.0-0.75*dust),band);
}
// Curtains of light hanging from slow wavy lines, folded finer along their length: soft at the
// foot, brightest just above it and fading upward, cut into upright rays that drift along them.
// The colour low down, the crown's above.
vec3 auroraLight($U vec2 p, float time) {
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float n = float(k);
    float x = p.x*(0.9+n*0.25)+n*3.7;
    float foot = $D(contents.aurora.height)+n*0.15-0.1
      +0.15*sin(x*1.4+time*0.07+n*2.1)+0.24*(vnoise(vec2(x*0.9-time*0.03,n*5.3))-0.5)
      +0.1*(vnoise(vec2(x*3.7+time*0.06,n*4.1+7.0))-0.5)+0.045*(vnoise(vec2(x*11.0-time*0.1,n*8.3))-0.5);
    float h = p.y-foot;
    if (h < -0.08) continue;
    float reach = 0.3+0.45*vnoise(vec2(x*1.7+time*0.05,n*9.1+3.0));
    float body = smoothstep(-0.07,0.05,h)*(0.4*exp(-max(h,0.0)*11.0)+0.6*exp(-max(h,0.0)*2.4/reach));
    float rays = vnoise(vec2(x*13.0+time*0.3*(0.6+n*0.4),n*7.7));
    rays = 0.12+0.88*rays*rays*(0.6+0.8*vnoise(vec2(x*41.0-time*0.45,n*2.9)));
    float stretch = smoothstep(0.25,0.6,vnoise(vec2(x*0.5+time*0.02,n*3.1+11.0)));
    vec3 tint = mix($C(contents.aurora.color),$C(contents.aurora.crown),smoothstep(0.1,0.7,h/reach));
    sum += tint*body*rays*stretch*(1.3-n*0.25);
  }
  return sum;
}
// A shooting star: at most one in each seeded interval, a short streak fading behind its head.
// span is how far either side of the middle one may start.
vec3 meteorLight($U vec2 p, float w, float time, float span) {
  float interval = 1.0/max(0.005,$D(contents.meteors.frequency));
  float event = floor(time/interval);
  if (hash2(vec2(event,53.7)) >= $D(contents.meteors.amount)) return vec3(0.0);
  float life = 0.5+hash2(vec2(event,9.4))*0.6;
  float age = time-event*interval-(interval-life)*hash2(vec2(event,27.1));
  if (age < 0.0 || age > life) return vec3(0.0);
  float u = age/life;
  vec2 from = vec2((hash2(vec2(event,3.3))*2.0-1.0)*span,0.2+hash2(vec2(event,61.9))*0.75);
  float lean = (hash2(vec2(event,88.2))*2.0-1.0)*1.05;
  vec2 dir = vec2(sin(lean),-cos(lean));
  float reach = 0.3+hash2(vec2(event,14.6))*0.45;
  float tail = max(min(reach*u,0.2),0.0001);
  vec2 rel = p-from-dir*reach*u;
  float behind = dot(rel,-dir);
  float side = length(rel+dir*clamp(behind,0.0,tail));
  float width = max(w*1.1,0.0016);
  float fade = 1.0-sat(behind/tail);
  float streak = cover(side-width,w)*fade*sqrt(fade);
  float flare = exp(-dot(rel,rel)/(width*width*12.0));
  float envelope = smoothstep(0.0,0.12,u)*(1.0-smoothstep(0.55,1.0,u));
  return $C(contents.meteors.color)*(streak*0.85+flare*0.9)*envelope;
}
vec4 orbContents($U vec2 s, vec2 face, float w, float k, float blur, float level, vec4 clock, vec4 m) {
  vec2 p = s;
  float elevation = $D(contents.elevation);
  float daylight = smoothstep(-8.0, 6.0, elevation);
  float twilight = exp(-elevation * elevation / 81.0);
  vec3 top = mix($C(contents.sky.night), $C(contents.sky.day), daylight);
  vec3 horizon = mix($C(contents.sky.night) * 2.1, mix($C(contents.sky.day),vec3(0.88),0.55), daylight);
  horizon = mix(horizon, $C(contents.sky.twilight), twilight * 0.65);
  vec4 c = vec4(mix(horizon,top,smoothstep(-0.8,1.0,p.y)),1.0);
  // What the night lights, under the sun and the moon: stars, the galaxy, aurora, a meteor.
  float night = 1.0-daylight;
  if (night > 0.0) {
    float still = 1.0-$D(weather.reducedMotion);
    float time = clock.x*still;
    // The air is thickest toward the horizon: what shines through it dims there, and flickers more.
    float clear = smoothstep(-0.85,0.2,p.y);
    float twinkle = $D(contents.stars.twinkle)*still*mix(1.0,0.55,clear);
    vec2 galaxy = vec2(0.0);
    if ($D(contents.stars.milkyWay) > 0.0) galaxy = milkyWay(p)*$D(contents.stars.milkyWay);
    float field = starField(p,w,blur,0.12+0.2*galaxy.y,time,twinkle)+galaxy.x*0.12;
    vec3 stars = $C(contents.stars.color)*(vec3(field)+brightStars(p,w,blur,time,twinkle));
    c.rgb += stars*$D(contents.stars.amount)*night*(0.25+0.75*clear);
    if ($D(contents.aurora.amount) > 0.0) {
      vec3 aurora = auroraLight($u p,time)*$D(contents.aurora.amount)*night;
      c.rgb += aurora*(1.0-c.rgb*0.5);
    }
    if ($D(contents.meteors.amount) > 0.0 && still > 0.5) {
      float span = uData[$S(canvas)].y > 0.5 ? max(1.0,uData[0].x/max(uData[0].y,1.0))*0.9 : 0.8;
      c.rgb += meteorLight($u p,w,time,span)*night*clear;
    }
  }
  float sunR = length(p - vec2($D(light.x),$D(light.y)));
  c = over(c,$C(contents.sun.color),cover(sunR-$D(contents.sun.radius),w+blur)*daylight);
  c.rgb += $C(contents.sun.color) * exp(-sunR*sunR*5.0) * daylight * $D(contents.sun.glow);
  float radius = $D(contents.moon.radius);
  vec2 moon = (p-vec2($D(contents.moon.x),$D(contents.moon.y)))/radius;
  float moonDisc = cover(length(moon)-1.0,(w+blur)/radius);
  float moonZ = sqrt(max(0.0,1.0-dot(moon,moon)));
  float phase = $D(contents.moon.phase)*6.2831853;
  float moonLight = smoothstep(-0.025,0.025,moon.x*sin(phase)-moonZ*cos(phase));
  float craters = 0.85 + 0.15*fbm(moon*8.0,3);
  c = over(c,$C(contents.moon.color)*craters,moonDisc*moonLight*(1.0-daylight)*$D(contents.moon.amount));
  return c;
}
`;
