import * as T from '../vendor/three.module.min.js';

// A deterministic layer of billboard puffs follows the replay clock, including reverse seeks.
export function createPadVapor() {
  const count = 28,
    quad = new T.PlaneGeometry(1, 1);
  const geometry = new T.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position);
  geometry.setAttribute('uv', quad.attributes.uv);
  const puff = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(
    T.DynamicDrawUsage,
  );
  const life = new T.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(
    T.DynamicDrawUsage,
  );
  geometry.setAttribute('puff', puff);
  geometry.setAttribute('life', life);
  geometry.instanceCount = count;
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec4 puff;attribute vec2 life;varying vec2 tile;varying float fade;
      void main(){tile=uv*2.-1.;fade=life.x;float s=sin(life.y),c=cos(life.y);
        vec4 center=modelViewMatrix*vec4(puff.xyz,1.);
        center.xy+=mat2(c,-s,s,c)*position.xy*puff.w;
        gl_Position=projectionMatrix*center;}`,
    fragmentShader: `varying vec2 tile;varying float fade;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
      void main(){float n=.57*noise(tile*3.4)+.29*noise(tile*7.8)+.14*noise(tile*17.);
        float density=1.-smoothstep(.20,.96,length(tile)+(n-.51)*.7);
        float alpha=fade*density*(.36+.64*n);if(alpha<.006)discard;
        gl_FragColor=vec4(mix(vec3(.57,.57,.57),vec3(.91,.90,.86),n*.67+tile.y*.13+.12),alpha);}`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  function update(t, sea) {
    const start = sea ? 42 : 2.8,
      duration = sea ? 4.8 : 3.5;
    mesh.visible = t >= start && t < start + duration + 3.3;
    if (!mesh.visible) return;
    mesh.position.x = sea ? 96 : 0;
    for (let i = 0; i < count; i++) {
      const birth = start + (i / (count - 1)) * duration,
        age = t - birth,
        angle = i * 2.39996 + 0.35;
      const u = Math.max(0, Math.min(1, age / 3.3)),
        radius = (0.3 + u * (sea ? 6.6 : 6)) * (0.86 + 0.13 * Math.sin(i * 3.2));
      puff.setXYZW(
        i,
        Math.cos(angle) * radius + u * u * 1.7,
        0.32 + u * (1 + 0.7 * Math.sin(i)) + 0.9 * u * u,
        Math.sin(angle) * radius,
        1.05 + u * 3.0,
      );
      const intensity = sea ? 0.34 : 0.52;
      life.setXY(
        i,
        age > 0 && u < 1 ? intensity * Math.min(1, age / 0.3) * (1 - u) ** 1.45 : 0,
        angle + u * 0.55,
      );
    }
    puff.needsUpdate = life.needsUpdate = true;
  }
  return { mesh, update };
}
