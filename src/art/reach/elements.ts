import * as T from 'three'
import { makeFX as baseline, renderRefraction } from '../breaker/elements'
import { makeFX as wind } from '../strike/fx'
import { earth } from '../refine/elements'
export { renderRefraction }
const fissure = [
  { forward: 0, side: 0, seed: 79 },
  { forward: 1.32, side: 0.06, seed: 401 },
  { forward: 2.64, side: -0.035, seed: 586 },
]
const propagationSpeed = 5.9
export function makeFX(index, anchor, path, beat) {
  if (index === 0) return wind(0, anchor, 3.9)
  if (index !== 2) return baseline(index, anchor, path, beat)
  const root = new T.Group()
  const sections = fissure.map(({ forward, side, seed }) => {
    const offset = anchor.clone()
    offset.z += forward
    offset.x += side
    const fx = earth(offset, seed)
    root.add(fx.root)
    return { fx, delay: forward / propagationSpeed }
  })
  return {
    root,
    update(t) {
      root.visible = t >= 0 && t < sections[sections.length - 1].delay + 1.48
      if (root.visible) for (const { fx, delay } of sections) fx.update(t - delay)
    },
  }
}
