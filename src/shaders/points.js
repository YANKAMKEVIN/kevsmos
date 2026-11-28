// @ts-check
/** Shaders des points lumineux : étoiles, planètes, satellites, objets de Messier. */

/** Étoiles : taille selon l’éclat, scintillement près de l’horizon, extinction en dessous de la magnitude limite. */
export const STAR_VERTEX = /* glsl */ `
  attribute float aM, aP;
  varying vec3 vC;
  varying float vA;
  uniform float uS, uT, uDay, uPR, uLim;
  void main() {
    vec4 w = modelMatrix*vec4(position, 1.);
    gl_Position = projectionMatrix*viewMatrix*w;
    float alt = w.y/length(w.xyz);
    float f = pow(10., -.4*(aM-1.));
    float ext = smoothstep(-.03, .3, alt);
    float tw = 1.+.32*sin(uT*(2.5+aP*5.)+aP*60.)*(1.-.75*smoothstep(0., .7, alt));
    float sz = clamp(2.6+4.4*sqrt(f), 2.2, 20.)*uS*uPR;
    gl_PointSize = sz*tw;
    float vis = 1.-smoothstep(uLim-1.2, uLim, aM);
    vA = clamp(.42+.8*sqrt(f), .2, 1.)*mix(.2, 1., ext)*vis*(1.-uDay);
    vC = color;
  }
`;

/** Étoiles : cœur blanc et halo coloré. */
export const STAR_FRAGMENT = /* glsl */ `
  varying vec3 vC;
  varying float vA;
  void main() {
    vec2 p = gl_PointCoord-.5;
    float r = length(p)*2.;
    float co = exp(-r*r*6.), ha = exp(-r*r*2.)*.38;
    float a = (co+ha)*vA;
    if (a<.004)discard;
    gl_FragColor = vec4(mix(vC, vec3(1.), co*.55)*a, a);
  }
`;

/** Planètes : taille selon l’éclat, plus pâles le jour et près de l’horizon. */
export const PLANET_VERTEX = /* glsl */ `
  attribute float aS;
  varying vec3 vC;
  varying float vA;
  uniform float uS, uPR, uDay;
  void main() {
    vec4 w = modelMatrix*vec4(position, 1.);
    gl_Position = projectionMatrix*viewMatrix*w;
    gl_PointSize = aS*uS*uPR;
    vC = color;
    vA = mix(1., .5, uDay)*mix(.35, 1., smoothstep(-.03, .2, w.y/length(w.xyz)));
  }
`;

/** Planètes : petit disque net et halo. */
export const PLANET_FRAGMENT = /* glsl */ `
  varying vec3 vC;
  varying float vA;
  void main() {
    vec2 p = gl_PointCoord-.5;
    float r = length(p)*2.;
    float a = (smoothstep(.42, .28, r)+exp(-r*r*2.6)*.5)*vA;
    if (a<.01)discard;
    gl_FragColor = vec4(vC*a, a);
  }
`;

/** Satellites : l’ISS et Tiangong plus gros que les autres. */
export const SAT_VERTEX = /* glsl */ `
  attribute float aL;
  varying float vL;
  uniform float uPR;
  void main() {
    gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.);
    gl_PointSize = (aL>1.5?8.:4.5)*uPR;
    vL = aL;
  }
`;

/** Satellites : pâles dans l’ombre de la Terre, verts pour les stations éclairées. */
export const SAT_FRAGMENT = /* glsl */ `
  varying float vL;
  void main() {
    float r = length(gl_PointCoord-.5)*2.;
    float a = exp(-r*r*5.)*(vL>.5?1.:.28);
    if (a<.01)discard;
    vec3 c = vL>1.5?vec3(.75, 1., .85):vec3(.85, .95, 1.);
    gl_FragColor = vec4(c*a, a);
  }
`;

/** Objets de Messier : grande tache floue. */
export const MESSIER_VERTEX = /* glsl */ `
  uniform float uPR, uS;
  void main() {
    gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position, 1.);
    gl_PointSize = 14.*uPR*uS;
  }
`;

/** Objets de Messier : lueur violette, invisible le jour. */
export const MESSIER_FRAGMENT = /* glsl */ `
  uniform float uDay;
  void main() {
    float r = length(gl_PointCoord-.5)*2.;
    float a = exp(-r*r*4.)*.16*(1.-uDay);
    if (a<.005)discard;
    gl_FragColor = vec4(vec3(.8, .72, 1.)*a, a);
  }
`;
