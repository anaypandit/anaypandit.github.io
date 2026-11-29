import * as T from '../vendor/three.module.min.js';
import { toWorld } from './world-state.js';

// Raster pixel-edge bounds in EPSG:4326. Each photograph overlays its
// coarser neighbour, with the highest surface below the 3D hardstands.
export const siteImagery = [
  { file: 'florida-atlantic', west: -89, east: -69, south: 21, north: 37, groundHeight: -8, fade: [480000, 2400000] },
  { file: 'cape-canaveral', west: -81.14, east: -80.205, south: 28.263, north: 28.693, groundHeight: -4, fade: [220000, 600000] },
  { file: 'cape-sentinel10', west: -80.679559621, east: -80.470440379, south: 28.397702821, north: 28.536297179, groundHeight: -2.5, fade: [110000, 400000] },
  { file: 'lc5-aerial-area', west: -80.594480107, east: -80.563119893, south: 28.430605383, north: 28.451394617, groundHeight: -1.5, fade: [800, 5500] },
  { file: 'lc5-orthophoto', west: -80.575745992, east: -80.569474008, south: 28.437941076, north: 28.442098924, groundHeight: -1.12, fade: [1000, 4500] },
];

export function siteSurface(texture, bounds, origin, layer) {
  const { west, east, south, north, groundHeight } = bounds;
  const geometry = new T.PlaneGeometry(1, 1, 104, 62);
  const { position, uv } = geometry.attributes;
  // Relative vertex coordinates preserve sub-metre detail near the pads.
  // The aerial image follows the ground just below the modeled platform decks.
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
