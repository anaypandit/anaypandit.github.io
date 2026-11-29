import * as T from '../vendor/three.module.min.js';
import { toWorld } from './world-state.js';

// Geographic extents of the north-up EPSG:4326 raster exports, in degrees.
export const siteImagery = [
  { file: 'florida-atlantic', west: -89, east: -69, south: 21, north: 37, fade: [480000, 2400000] },
  { file: 'cape-canaveral', west: -81.14, east: -80.205, south: 28.263, north: 28.693, fade: [26000, 95000] },
  { file: 'cape-aerial', west: -80.5755, east: -80.5245, south: 28.437498351648355, north: 28.482501648351654, fade: [2300, 8400] },
];

export function siteSurface(texture, bounds, origin, layer) {
  const { west, east, south, north } = bounds;
  const geometry = new T.PlaneGeometry(1, 1, 104, 62);
  const { position, uv } = geometry.attributes;
  // Relative vertex coordinates preserve sub-metre detail near the pads.
  // The aerial image follows the ground just below the modeled platform decks.
  const groundHeight = [-8, -3, -1.12][layer];
  for (let i = 0; i < position.count; i++) {
    const lon = west + (east - west) * uv.getX(i);
    const lat = south + (north - south) * uv.getY(i);
    const p = toWorld(lat, lon, groundHeight);
    position.setXYZ(i, p[0] - origin.point[0], p[1] - origin.point[1], p[2] - origin.point[2]);
  }
  geometry.computeBoundingSphere();
  texture.colorSpace = T.SRGBColorSpace;
  const material = new T.ShaderMaterial({
    side: T.DoubleSide, transparent: true, depthWrite: false, fog: true,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), photo: { value: texture }, opacity: { value: 1 } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      #include <fog_pars_vertex>
      varying vec2 imageUv;
      void main() {
        imageUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <logdepthbuf_pars_fragment>
      #include <fog_pars_fragment>
      uniform sampler2D photo;
      uniform float opacity;
      varying vec2 imageUv;
      void main() {
        #include <logdepthbuf_fragment>
        vec2 margin = min(imageUv, 1. - imageUv);
        float alpha = smoothstep(0., .20, min(margin.x, margin.y));
        gl_FragColor = vec4(texture2D(photo, imageUv).rgb, alpha * opacity);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const surface = new T.Mesh(geometry, material);
  surface.renderOrder = 1 + layer;
  return surface;
}
