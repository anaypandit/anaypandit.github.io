import * as T from '../vendor/three.module.min.js';

// Metre-scale detail is anchored to the pad's east/south frame. The outer area
// follows Earth's curvature and fades into the underlying Blue Marble imagery.
export function siteSurface(ocean, earthRadius, derivatives) {
  const radius = ocean ? 28000 : 11000;
  const geometry = new T.PlaneGeometry(2 * radius, 2 * radius, 80, 80);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    positions.setY(i, -(x * x + z * z) / (2 * earthRadius));
  }
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    extensions: { derivatives },
    uniforms: {
      radius: { value: radius },
      clock: { value: 0 },
      eye: { value: new T.Vector3() },
      haze: { value: new T.Color() },
      density: { value: 0 },
      detail: { value: 1 },
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 local;
      varying float viewDepth;
      void main() {
        local = position;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        viewDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 eye, haze;
      uniform float radius, clock, density, detail;
      varying vec3 local;
      varying float viewDepth;
      float hash(vec2 cell) {
        vec3 q = fract(vec3(cell.xyx) * vec3(.1031,.1030,.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
                   mix(hash(i + vec2(0,1)), hash(i + vec2(1)), f.x), f.y);
      }
      float filteredNoise(vec2 p) {
        ${derivatives ? `
        vec2 footprint = fwidth(p);
        return mix(noise(p), .5, smoothstep(.3, 1.4, max(footprint.x, footprint.y)));`
        : `return mix(noise(p), .5, smoothstep(60., 650., viewDepth));`}
      }
      float wave(float phase) {
        return sin(phase) * (1. - ${derivatives ? 'smoothstep(.7, 3., fwidth(phase))' : 'smoothstep(90., 750., viewDepth)'});
      }
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = local.xz;
        float edge = detail * (1. - smoothstep(radius * .42, radius, length(p)));
        if (edge < .001) discard;
        vec3 color;
        ${ocean ? `
        float wind = filteredNoise(p * .003);
        vec2 drift = vec2(clock * .23, -clock * .12);
        vec2 swellUV = vec2(.63*p.x + .46*p.y, -.29*p.x + .84*p.y);
        float bend = filteredNoise(p * .073 + drift * .1);
        float swell = wave(dot(p,vec2(.14,.22)) + bend * 5. + .55*clock);
        vec2 chopUV = swellUV * vec2(.18,.52) + vec2(2.6*bend,1.3*bend) + drift;
        vec2 chop = vec2(filteredNoise(chopUV), filteredNoise(chopUV + vec2(28.7,15.3))) - .5;
        vec2 rippleUV = p * .77 + 2.8*chop + drift;
        vec2 ripple = vec2(filteredNoise(rippleUV), filteredNoise(rippleUV + vec2(-6.8,19.3))) - .5;
        vec2 longWaves = vec2(filteredNoise(swellUV*.029), filteredNoise(swellUV*.018 + 17.3)) - .5;
        vec2 slope = vec2(.025,.045)*swell + .40*chop + .24*ripple + .11*longWaves;
        vec3 n = normalize(vec3(slope.x, 1., slope.y));
        vec3 toEye = normalize(eye - local);
        float grazing = pow(1. - clamp(dot(n, toEye), 0., 1.), 3.);
        float reflection = clamp(.10 + .54*grazing + .28*n.z - .17*n.x, 0., 1.);
        vec3 water = mix(vec3(.008,.038,.064), vec3(.016,.076,.10),wind);
        color = mix(water, vec3(.19,.31,.40), reflection);
        float glint = dot(n, normalize(toEye + normalize(vec3(-.42,.48,-.77))));
        color += vec3(.28,.27,.23) * pow(max(glint, 0.), 120.);
        ` : `
        float canopy = filteredNoise(p * .003) * .32 + filteredNoise(p * .021) * .32
                     + filteredNoise(p * .16) * .23 + filteredNoise(p * .83) * .13;
        float grain = filteredNoise(p * 4.7) - .5;
        vec3 vegetation = mix(vec3(.034,.057,.024), vec3(.18,.19,.083), smoothstep(.23,.76,canopy));
        float apron = 1. - smoothstep(8., 18., length(p * vec2(.86,1.)) + 2.3 * noise(p * .15));
        float roadCenter = 3. + .38 * max(p.y - 11.,0.) + 9. * sin(max(p.y - 11.,0.)*.013);
        float road = (1. - smoothstep(1.8,2.7,abs(p.x - roadCenter) + .25*grain)) * smoothstep(4.,7.,p.y);
        color = mix(vegetation, vec3(.17,.152,.126) * (.8 + .35*canopy + .20*grain), max(apron,road));
        `}
        float air = 1. - exp(-density * density * viewDepth * viewDepth);
        gl_FragColor = vec4(mix(color, haze, air), edge);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.position.y = ocean ? -1.8 : -1.1;
  return mesh;
}
