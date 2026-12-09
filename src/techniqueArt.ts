import * as T from 'three'
import type { Technique } from './techniques'
import { flameParticleBatch } from './art/flow/fireball'
import { styles } from './tuning'

// Batch the moving geometry by material and update only the active instances.
export function createTechniqueArt(scene: T.Scene) {
  const material = new T.MeshBasicMaterial()
  const stream = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 5, 1), material, 2048)
  const water = new T.InstancedMesh(
    new T.CylinderGeometry(1, 1, 1, 8),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { flowTime: { value: 0 } },
      vertexShader: `varying vec3 worldPoint, surfaceNormal, tint;
        void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);
          worldPoint=w.xyz;surfaceNormal=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
          tint=instanceColor;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform float flowTime; varying vec3 worldPoint,surfaceNormal,tint;
        void main(){vec3 n=normalize(surfaceNormal),v=normalize(cameraPosition-worldPoint);
          float edge=pow(1.-abs(dot(n,v)),2.);
          vec3 p=worldPoint;float ripple=sin(dot(p,vec3(8.,11.,6.))-flowTime*13.+2.2*sin(p.x*9.+p.z*10.+flowTime*7.));
          float light=smoothstep(.46,.82,n.y+.30*ripple);
          vec3 c=mix(vec3(.004,.12,.23),vec3(.035,.59,.66),light);
          c=mix(c,vec3(.64,.99,.95),clamp(edge*.78+smoothstep(.86,.99,ripple)*.37+tint.r*.25,0.,1.));
          gl_FragColor=vec4(c,.55+.33*edge+.07*light);
          #include <colorspace_fragment>
        }`,
    }),
    512,
  )
  const slab = new T.BoxGeometry(1, 1, 1)
  const vertices = slab.getAttribute('position')
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      y = vertices.getY(i),
      z = vertices.getZ(i)
    if (y > 0) vertices.setXYZ(i, x * 0.72 + 0.13, y + 0.29 * x - 0.2 * z, z * 0.73 - 0.07)
  }
  slab.computeVertexNormals()
  const stone = new T.InstancedMesh(slab, new T.MeshLambertMaterial(), 512)
  const fire = flameParticleBatch(scene, 512, false),
    smoke = flameParticleBatch(scene, 128, true)
  fire.g.instanceCount = smoke.g.instanceCount = 0
  for (const batch of [stream, water, stone]) {
    batch.setColorAt(0, new T.Color(0xffffff))
    batch.count = 0
    batch.frustumCulled = false
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(batch)
  }
  const part = new T.Object3D(),
    up = new T.Vector3(0, 1, 0),
    along = new T.Vector3(),
    color = new T.Color()
  const last = new T.Vector3(),
    point = new T.Vector3(),
    correction = new T.Vector3()
  function stamp(batch: T.InstancedMesh, tint: number) {
    part.updateMatrix()
    batch.setMatrixAt(batch.count, part.matrix)
    batch.setColorAt(batch.count++, color.setHex(tint))
  }
  function link(a: T.Vector3, b: T.Vector3, r: number, tint: number, batch: T.InstancedMesh) {
    along.subVectors(b, a)
    const length = along.length()
    if (length < 0.002 || r < 0.001) return
    part.position.copy(a).lerp(b, 0.5)
    part.quaternion.setFromUnitVectors(up, along.multiplyScalar(1 / length))
    part.scale.set(r, length + r * 0.38, r)
    stamp(batch, tint)
  }
  function block(p: T.Vector3, x: number, y: number, z: number, yaw: number, lean: number, tint: number) {
    part.position.copy(p)
    part.rotation.set(lean, yaw, lean * 0.6)
    part.scale.set(x, y, z)
    stamp(stone, tint)
  }
  return (forms: Technique[], time = 0, palm?: (f: Technique, out: T.Vector3) => T.Vector3) => {
    water.material.uniforms.flowTime.value = time
    stream.count = water.count = stone.count = 0
    let flames = 0,
      fumes = 0
    for (const f of forms) {
      const age = f.age / styles[f.style].duration,
        sideX = Math.cos(f.yaw),
        sideZ = -Math.sin(f.yaw)
      correction.set(0, 0, 0)
      if (palm && (f.style === 1 || f.style === 3)) palm(f, correction).sub(f.points[0]).clampLength(0, 0.8)
      if (f.style === 2) {
        for (const [j, base] of f.points.entries()) {
          const h = f.size[j]
          if (h < 0.02) continue
          const turn = f.yaw + Math.sin(j * 2.2) * 0.4
          point.copy(base)
          point.y += 0.018
          block(point, 0.68, 0.035, 0.92, turn, 0.01, 0x493c37)
          for (let k = -1; k <= 1; k++) {
            const height = h * (k === 0 ? 1.2 : 0.63)
            point.copy(base)
            point.x += sideX * k * 0.3
            point.z += sideZ * k * 0.3
            point.y += height * 0.46
            block(
              point,
              k === 0 ? 0.48 : 0.3,
              height,
              0.67,
              turn + k * 0.18,
              k * 0.19 - 0.17,
              k === 0 ? 0x947254 : 0x75614f,
            )
            point.y += height * 0.46
            block(point, k === 0 ? 0.48 : 0.31, 0.07, 0.67, turn + k * 0.18, k * 0.19 - 0.17, 0xddae78)
          }
          point.copy(base)
          point.x += sideX * 0.59
          point.y += h * (1.18 + 0.3 * Math.sin(j))
          point.z += sideZ * 0.59
          block(point, 0.14, 0.11, 0.12, j + age * 6, age, 0xaa805f)
        }
        continue
      }
      if (f.style === 3) {
        // Advect hot tongues out of the palm; the slower outer smoke rises as it cools.
        for (let k = 0; k < 100; k++) {
          const ash = k >= 78,
            t = (k * 0.618034 + f.age * (ash ? 1.55 : 2.8)) % 1
          const sample = t * (f.points.length - 1),
            j = Math.floor(sample)
          const width = f.size[j]
          if (width < 0.02 || !f.size[j + 1]) continue
          const swirl = k * 2.39996 + t * 4.5
          const rim = (0.15 + (0.62 * ((k * 17) % 29)) / 29) * width
          point
            .copy(f.points[j])
            .lerp(f.points[j + 1], sample - j)
            .addScaledVector(correction, Math.max(0, 1 - t * 4))
          const offset = Math.cos(swirl) * rim
          point.x += sideX * offset
          point.z += sideZ * offset
          point.y += Math.sin(swirl) * rim + (ash ? t * t * 0.83 : 0.12 * t * t)
          const batch = ash ? smoke : fire,
            index = ash ? fumes++ : flames++
          const radius = width * (ash ? 0.5 : 0.6) * (0.87 + 0.17 * Math.sin(k + t * 8))
          batch.centers.setXYZW(index, point.x, point.y, point.z, radius)
          batch.state.setXYZW(
            index,
            ash ? 0.28 + 0.52 * t : 0.12 + 0.53 * t,
            k * 0.783,
            swirl * 0.18,
            ash ? 1.1 : 1.46,
          )
        }
      }
      const layers = f.style === 0 ? 4 : f.style === 1 ? 3 : 0
      for (let k = 0; k < layers; k++) {
        let previous = 0
        for (let j = 0; j < f.points.length; j++) {
          const u = j / (f.points.length - 1),
            width = f.size[j]
          if (width < 0.006) {
            previous = 0
            continue
          }
          point.copy(f.points[j]).addScaledVector(correction, Math.max(0, 1 - u * 4))
          let r = width,
            tint = 0xffffff
          if (f.style === 0) {
            const curl = Math.sin(u * 6.28 + age * 4 + k * 0.8)
            const sweep = k * 0.12 * (0.35 + Math.sin(u * Math.PI))
            point.x -= Math.sin(f.yaw) * sweep
            point.z -= Math.cos(f.yaw) * sweep
            point.y += k * 0.09 + curl * 0.14
            r = width * (k === 0 ? 0.36 : 0.16) * (0.17 + 0.83 * Math.sin(u * Math.PI))
            tint = [0xe8fff2, 0x83dbcd, 0xc7fbe9, 0xa5e3d8][k]
          } else if (f.style === 1) {
            const twist = u * 13 - age * 15
            if (k > 0) {
              point.x += sideX * Math.cos(twist + k * 2) * width * 0.96
              point.z += sideZ * Math.cos(twist + k * 2) * width * 0.96
              point.y += Math.sin(twist + k * 2) * width * 0.96
            }
            r *= (k === 0 ? 0.8 : 0.19) * (1 - 0.44 * u) * (0.84 + 0.16 * Math.sin(u * 17 - age * 16))
            tint = [0x159ab5, 0x70edeb, 0xe0fffb][k]
          }
          if (previous > 0) link(last, point, (r + previous) * 0.5, tint, f.style === 1 ? water : stream)
          last.copy(point)
          previous = r
        }
      }
      if (f.style === 1 || f.style === 3) {
        for (let j = 4; j < f.points.length; j += 3) {
          const p = f.points[j],
            w = f.size[j]
          if (w <= 0.025) continue
          const phase = age * 12 + j * 3,
            offset = (f.style === 1 ? 0.23 : w) * Math.sin(phase)
          point.copy(p)
          point.x += sideX * offset
          point.z += sideZ * offset
          point.y += Math.abs(Math.cos(phase)) * (f.style === 3 ? w * 1.35 : 0.26)
          const s = f.style === 3 ? 0.066 : 0.047
          block(point, s, s * 1.6, s, phase, age, f.style === 3 ? 0xffca56 : 0xbaf8ff)
        }
      }
    }
    fire.g.instanceCount = flames
    smoke.g.instanceCount = fumes
    for (const batch of [fire, smoke]) {
      batch.centers.needsUpdate = true
      batch.state.needsUpdate = true
    }
    for (const batch of [stream, water, stone]) {
      batch.instanceMatrix.needsUpdate = true
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true
    }
  }
}
