// @ts-check
/** Shaders des disques de la Lune (avec sa phase et ses mers) et du Soleil (avec son halo). */

/** Lune : coordonnées du disque, halo compris. */
export const MOON_VERTEX = /* glsl */ `
  varying vec2 vU;
  void main() {
    vU = (uv*2.-1.)*1.9;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.);
  }
`;

/** Lune : phase éclairée selon la direction du Soleil, mers en bruit, halo. */
export const MOON_FRAGMENT = /* glsl */ `
  varying vec2 vU;
  uniform vec3 uL;
  uniform float uDay;
  float hs(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453);
  }
  float ns(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hs(i), hs(i+vec2(1, 0)), f.x), mix(hs(i+vec2(0, 1)), hs(i+vec2(1, 1)), f.x), f.y);
  }
  void main() {
    float r = length(vU);
    float ill = .5+.5*uL.z;
    if (r>1.) {
      float g = exp(-(r-1.)*3.2)*.28*ill*(1.-uDay*.8);
      gl_FragColor = vec4(vec3(.85, .9, 1.)*g, g);
      return;
    }
    vec3 n = vec3(vU, sqrt(1.-r*r));
    float lit = smoothstep(-.04, .06, dot(n, uL));
    float m = ns(vU*3.+4.)*.6+ns(vU*7.)*.3+ns(vU*19.)*.1;
    float maria = smoothstep(.45, .62, m);
    vec3 c = vec3(.95, .93, .88)*(1.-.32*maria)*(.75+.25*n.z);
    vec3 col = mix(vec3(.035, .045, .07), c, lit);
    float a = smoothstep(1., .97, r);
    gl_FragColor = vec4(col*a, a);
  }
`;

/** Soleil : coordonnées du disque, halo compris. */
export const SUN_VERTEX = /* glsl */ `
  varying vec2 vU;
  void main() {
    vU = (uv*2.-1.)*6.;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.);
  }
`;

/** Soleil : disque blanc et halo chaud. */
export const SUN_FRAGMENT = /* glsl */ `
  varying vec2 vU;
  void main() {
    float r = length(vU);
    float d = smoothstep(1., .92, r);
    float g = exp(-r*.9)*.7+exp(-r*.25)*.12;
    vec3 c = vec3(1., .96, .86)*d+vec3(1., .8, .55)*g;
    float a = max(d, g);
    gl_FragColor = vec4(c*a, a);
  }
`;
