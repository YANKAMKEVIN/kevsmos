// @ts-check
/** Shaders du fond de ciel (dégradé jour, nuit, crépuscule, Voie lactée) et du sol (silhouette de collines). */

/** Sphère du fond : transmet la direction de chaque point. */
export const SKY_VERTEX = /* glsl */ `
  varying vec3 vD;
  void main() {
    vD = position;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.);
  }
`;

/** Couleur du ciel selon la hauteur du Soleil, plus la Voie lactée en coordonnées galactiques. */
export const SKY_FRAGMENT = /* glsl */ `
  varying vec3 vD;
  uniform vec3 uSun, uNgp, uGc, uGl;
  uniform mat3 uToEq;
  uniform float uMw;
  float hs(vec3 p) {
    p = fract(p*.3183099+.1);
    p *= 17.;
    return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
  }
  float ns(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f*f*(3.-2.*f);
    return mix(
      mix(mix(hs(i), hs(i+vec3(1, 0, 0)), f.x), mix(hs(i+vec3(0, 1, 0)), hs(i+vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hs(i+vec3(0, 0, 1)), hs(i+vec3(1, 0, 1)), f.x), mix(hs(i+vec3(0, 1, 1)), hs(i+vec3(1, 1, 1)), f.x), f.y),
      f.z
    );
  }
  float fbm(vec3 p) {
    float a = .5, s = 0.;
    for (int i = 0;i<5;i++) {
      s += a*ns(p);
      p *= 2.03;
      a *= .5;
    }
    return s;
  }
  void main() {
    vec3 d = normalize(vD);
    float alt = d.y, sa = uSun.y;
    float day = smoothstep(-.2, .08, sa);
    float h = 1.-clamp(alt, 0., 1.);
    vec3 night = mix(vec3(.006, .009, .03), vec3(.03, .05, .11), pow(h, 5.));
    vec3 dayc = mix(vec3(.1, .3, .68), vec3(.56, .76, .95), pow(h, 3.));
    float sd = dot(d, uSun);
    float tw = smoothstep(-.32, -.02, sa)*(1.-smoothstep(.05, .3, sa));
    vec3 twc = mix(vec3(.95, .42, .28), vec3(.98, .72, .48), clamp(alt*3., 0., 1.));
    vec3 col = mix(night, dayc, day);
    col += twc*tw*pow(h, 6.)*(.3+.7*pow(sd*.5+.5, 4.))*.85;
    col += vec3(1., .88, .7)*pow(max(sd, 0.), 10.)*.3*(day+tw);
    vec3 e = uToEq*d;
    float b = asin(clamp(dot(e, uNgp), -1., 1.));
    float l = atan(dot(e, uGl), dot(e, uGc));
    float n = fbm(e*5.), n2 = fbm(e*13.+3.);
    float band = exp(-b*b/.03)*(.4+.6*pow(cos(l*.5), 2.));
    float bulge = exp(-(b*b*7.+l*l*1.6));
    float lane = 1.-.8*exp(-pow((b-.012)/.03, 2.))*smoothstep(1.8, .2, abs(l))*smoothstep(.35, .7, n2);
    float mw = (band*(.35+.9*n*n*1.6)+bulge*.9)*lane;
    vec3 mwc = mix(vec3(.55, .62, .88), vec3(.98, .84, .64), clamp(bulge*1.4+.15*n, 0., 1.));
    float ext = smoothstep(-.02, .35, alt);
    col += mwc*mw*.5*uMw*(1.-day)*(.3+.7*ext);
    col += vec3(.015, .04, .05)*pow(h, 10.)*(1.-day);
    gl_FragColor = vec4(col, 1.);
  }
`;

/** Demi-sphère du sol : transmet la direction de chaque point. */
export const GROUND_VERTEX = /* glsl */ `
  varying vec3 vD;
  void main() {
    vD = position;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.);
  }
`;

/** Sol sombre avec un relief de collines à l’horizon, éclairci le jour. */
export const GROUND_FRAGMENT = /* glsl */ `
  varying vec3 vD;
  uniform float uA;
  uniform vec3 uSun;
  float pr(float a) {
    return .006+.022*pow(.5+.5*sin(a*2.+1.3), 3.)+.009*(.5+.5*sin(a*7.+.4))+.004*sin(a*19.+2.)+.002*sin(a*41.);
  }
  void main() {
    vec3 d = normalize(vD);
    float az = atan(d.x, -d.z);
    float hz = pr(az);
    if (d.y>hz)discard;
    float day = smoothstep(-.2, .08, uSun.y);
    vec3 base = mix(vec3(.01, .013, .024), vec3(.07, .09, .08), day);
    float rim = exp(-(hz-d.y)*90.);
    vec3 col = base+vec3(.1, .18, .28)*rim*.35;
    gl_FragColor = vec4(col, uA*(1.-.15*rim));
  }
`;
