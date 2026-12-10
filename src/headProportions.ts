// Signed slider travel, with zero at the approved head.
export const controls = [
  ['width','Head width','Head'], ['headHeight','Head height','Head'], ['depth','Skull depth','Head'],
  ['forehead','Forehead slope','Head'], ['cheek','Cheek fullness','Head'], ['cheekHeight','Cheekbone height','Head'],
  ['jaw','Jaw width','Jaw'], ['angle','Jaw angle','Jaw'], ['chin','Chin depth','Jaw'],
  ['length','Chin length','Jaw'], ['chinWidth','Chin width','Jaw'],
  ['eyeSpace','Eye spacing','Eyes'], ['eyeWidth','Eye width','Eyes'], ['eyeOpen','Eye opening','Eyes'],
  ['eyeTilt','Outer eye tilt','Eyes'], ['socket','Eye socket depth','Eyes'],
  ['browHeight','Brow height','Eyes'], ['browArch','Brow arch','Eyes'],
  ['bridge','Bridge depth','Nose'], ['bridgeWidth','Bridge width','Nose'], ['nose','Nose tip depth','Nose'],
  ['lift','Nose tip height','Nose'], ['noseWidth','Nose base width','Nose'],
  ['mouth','Mouth depth','Mouth'], ['mouthWidth','Mouth width','Mouth'], ['mouthHeight','Mouth height','Mouth'],
  ['corners','Mouth corner lift','Mouth'], ['lips','Lip fullness','Mouth'],
  ['hairSpread','Hair spread','Hair'], ['hairLift','Hair lift','Hair']
] as const
export type Key=typeof controls[number][0]
export type Shape=Record<Key,number>
export const foundation=Object.fromEntries(controls.map(([key])=>[key,0])) as Shape
export const refined={
  Air:{...foundation,width:-9,jaw:17,angle:60,chin:-36,length:4,mouth:35,lips:-69,bridge:-22,nose:11,lift:12,cheek:25},
  Water:{...foundation,width:-5,jaw:13,angle:51,chin:-27,length:8,mouth:28,lips:-60,bridge:-16,nose:8,lift:15,cheek:32}
}
/** Owner-approved head proportions (Profile Studio export, Dec 10 2026), applied when the head is built. */
export const approvedShapes:{Air:Shape,Water:Shape}={
  Air:{"width":-10,"headHeight":-7,"depth":53,"forehead":-15,"cheek":41,"cheekHeight":-10,"jaw":-2,"angle":37,"chin":9,"length":-10,"chinWidth":1,"eyeSpace":0,"eyeWidth":-14,"eyeOpen":9,"eyeTilt":-32,"socket":28,"browHeight":21,"browArch":0,"bridge":-31,"bridgeWidth":3,"nose":18,"lift":-9,"noseWidth":-3,"mouth":58,"mouthWidth":30,"mouthHeight":20,"corners":-5,"lips":-53,"hairSpread":22,"hairLift":-100},
  Water:{"width":3,"headHeight":-36,"depth":28,"forehead":20,"cheek":35,"cheekHeight":2,"jaw":13,"angle":88,"chin":-20,"length":-69,"chinWidth":-100,"eyeSpace":11,"eyeWidth":7,"eyeOpen":-6,"eyeTilt":-1,"socket":-3,"browHeight":19,"browArch":0,"bridge":-14,"bridgeWidth":3,"nose":19,"lift":-1,"noseWidth":10,"mouth":28,"mouthWidth":-12,"mouthHeight":4,"corners":1,"lips":-16,"hairSpread":60,"hairLift":0}
}
const bell=(x:number,r:number)=>Math.exp(-((x/r)**2))
const smooth=(x:number)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)}

// x/y/z are the approved head's bind-space coordinates, in design units,
// relative to the compressed head center. Keep accessories fitted to global width.
export function offset(x:number,y:number,z:number,face:boolean,lip:boolean,hairPart:number,p:Shape){
  const ax=Math.abs(x), side=Math.sign(x), front=smooth((z-.1)/1.8)
  const head=smooth((y+4)/2)
  let dx=x*.0018*p.width*head
  let dy=(y+2.2)*.0015*p.headHeight*head
  let dz=z*.0020*p.depth*head+.0055*p.forehead*front*smooth((y-.65)/2.2)
  if(!face){
    if(hairPart===1){
      const radius=Math.hypot(x,z+.18)
      const tip=smooth((radius-2.85)/1.65)
      dx+=x*.0025*p.hairSpread*tip
      dz+=(z+.18)*.0025*p.hairSpread*tip
      dy+=.009*p.hairLift*tip
    }else if(hairPart){
      const anchorX=hairPart===2?-1.85:1.85, anchorY=hairPart===2?2.38:.77
      const t=smooth((Math.abs(x-anchorX)-.25)/2.75)
      dx+=(x-anchorX)*.0028*p.hairSpread*t
      dz+=(z+.58)*.0020*p.hairSpread*t
      dy+=(y-anchorY)*.0018*p.hairSpread*t+.011*p.hairLift*t
    }
    return [dx,dy,dz]
  }
  const eyeCenter=1.08
  const eyeLine=.41+.09*(ax-eyeCenter)
  const eyeZone=front*bell(ax-eyeCenter,.88)*bell(y-eyeLine,.35)
  const browZone=front*bell(ax-1.12,.92)*bell(y-(.92+.20*(ax-1.12)),.28)
  const lipZone=front*bell(y+1.67,.45)*bell(x,1.04)
  dx+=side*eyeZone*(.0038*p.eyeSpace+.0060*p.eyeWidth*(ax-eyeCenter))
  dy+=eyeZone*((y-eyeLine)*.010*p.eyeOpen+(ax-eyeCenter)*.0055*p.eyeTilt)
  dy+=browZone*(.0036*p.browHeight+.0042*p.browArch*bell(ax-1.45,.40))
  dz+=.0048*p.socket*eyeZone
  dx+=x*front*bell(x,.70)*(.009*p.noseWidth*bell(y+.70,.39)+.007*p.bridgeWidth*bell(y-.01,.53))
  dx+=x*.0065*p.mouthWidth*lipZone
  dy+=lipZone*(.0045*p.mouthHeight+.009*p.corners*smooth(ax/.78))
  const jaw=bell(y+2.15,1.10), chin=bell(x,1.26)*bell(y+2.65,.53)*front
  const tip=bell(x,.62)*bell(y+.64,.45)*front
  const cheek=bell(ax-1.48,.72)*bell(y+.57,.89)*front
  const mandible=bell(y+2.52,1.04)*smooth((1.90-z)/2.8)
  const lowerLip=bell(y+1.84,.53)*bell(x,1.36)*front
  return [
    dx+x*.0044*p.chinWidth*chin+x*.0026*p.jaw*jaw+Math.sign(x)*.0024*p.cheek*cheek,
    dy+.005*p.cheekHeight*cheek-.0062*p.length*chin+.009*p.angle*mandible+.0047*p.lift*tip,
    dz+.0078*p.chin*chin+.007*p.mouth*lowerLip+(lip?.0018*p.lips:0)+
    .0058*p.bridge*bell(x,.55)*bell(y-.08,.64)*front+.0068*p.nose*tip+.0038*p.cheek*cheek
  ]
}
