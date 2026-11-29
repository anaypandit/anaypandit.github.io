import * as T from '../vendor/three.module.min.js';

// Metre-scale detail is anchored to the pad's east/south frame. The outer area
// follows Earth's curvature and fades into the underlying Blue Marble imagery.
export function siteSurface(earthRadius, derivatives) {
  const radius = 11000;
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
      uniform vec3 haze;
      uniform float radius, density, detail;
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
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = local.xz;
        float edge = detail * (1. - smoothstep(radius * .42, radius, length(p)));
        if (edge < .001) discard;
        float canopy = filteredNoise(p * .003) * .32 + filteredNoise(p * .021) * .32
                     + filteredNoise(p * .16) * .23 + filteredNoise(p * .83) * .13;
        float grain = filteredNoise(p * 4.7) - .5;
        vec3 vegetation = mix(vec3(.11,.12,.058), vec3(.38,.255,.115), smoothstep(.23,.76,canopy));
        float apron = 1. - smoothstep(8., 18., length(p * vec2(.86,1.)) + 2.3 * noise(p * .15));
        float roadCenter = 3. + .38 * max(p.y - 11.,0.) + 9. * sin(max(p.y - 11.,0.)*.013);
        float road = (1. - smoothstep(1.8,2.7,abs(p.x - roadCenter) + .25*grain)) * smoothstep(4.,7.,p.y);
        vec3 color = mix(vegetation, vec3(.17,.152,.126) * (.8 + .35*canopy + .20*grain), max(apron,road));
        float air = 1. - exp(-density * density * viewDepth * viewDepth);
        gl_FragColor = vec4(mix(color, haze, air), edge);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.position.y = -1.1;
  return mesh;
}
