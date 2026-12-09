import { bounds, solids, supplies } from './level'
import { pads } from './district'
import type { Fighter } from './sim'

// Draw the site plan from the same solids that stop the player. North is -Z.
export function createCourtMap(canvas: HTMLCanvasElement) {
  const background = document.createElement('canvas')
  background.width = canvas.width
  background.height = canvas.height
  const g = background.getContext('2d')!,
    screen = canvas.getContext('2d')!
  const unit = Math.min((canvas.width-14)/(2*bounds.x),(canvas.height-18)/(2*bounds.z)),
    ox = canvas.width / 2,
    oz = canvas.height / 2
  const px = (x: number) => ox + x * unit,
    pz = (z: number) => oz + z * unit
  g.fillStyle = '#202638'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.strokeStyle = '#394252'
  g.lineWidth = 1
  for (let x = -20; x <= 20; x += 5) {
    g.beginPath()
    g.moveTo(px(x), pz(-bounds.z))
    g.lineTo(px(x), pz(bounds.z))
    g.stroke()
  }
  for (let z = -25; z <= 25; z += 5) {
    g.beginPath()
    g.moveTo(px(-bounds.x), pz(z))
    g.lineTo(px(bounds.x), pz(z))
    g.stroke()
  }
  for (const b of solids) {
    if (b.base > 5) continue
    g.fillStyle = b.base > 1 ? '#948493' : '#606574'
    g.fillRect(px(b.x - b.w / 2), pz(b.z - b.d / 2), b.w * unit, b.d * unit)
  }
  g.strokeStyle = '#d8b782'
  g.strokeRect(px(-bounds.x), pz(-bounds.z), 2 * bounds.x * unit, 2 * bounds.z * unit)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = 'bold 14px sans-serif'
  for (const p of supplies) {
    if (p.kind === 'charge') continue
    g.fillStyle = p.kind === 'health' ? '#ffab9d' : '#82eed4'
    g.fillText(p.kind === 'health' ? '+' : '◆', px(p.x), pz(p.z))
  }
  for (const p of pads) {
    g.fillStyle = '#f6d866'
    g.fillText('»', px(p.x), pz(p.z))
  }
  g.fillStyle = '#e7e8e0'
  g.font = 'bold 11px monospace'
  g.fillText('N', ox, 9)
  return (a: Fighter, pickups: { kind: string; x: number; z: number; wait: number }[]) => {
    screen.drawImage(background, 0, 0)
    screen.font = 'bold 15px sans-serif'
    screen.textAlign = 'center'
    screen.textBaseline = 'middle'
    for (const p of pickups) {
      if (p.kind !== 'charge') continue
      screen.fillStyle = p.wait > 0 ? '#807970' : '#ffe26f'
      screen.fillText('ϟ', px(p.x), pz(p.z))
    }
    screen.save()
    screen.translate(px(a.p.x), pz(a.p.z))
    screen.rotate(-a.yaw)
    screen.beginPath()
    screen.moveTo(0, 7)
    screen.lineTo(-5, -5)
    screen.lineTo(0, -3)
    screen.lineTo(5, -5)
    screen.closePath()
    screen.fillStyle = 'white'
    screen.strokeStyle = '#232632'
    screen.lineWidth = 2
    screen.stroke()
    screen.fill()
    screen.restore()
  }
}
