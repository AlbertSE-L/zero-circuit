// Singapore has no seasonal clock changes. Anchor the weekly cycle on a Wednesday.
function occasion(ms){
  const day=86400000,sg=new Date(ms+8*3600000)
  const month=sg.getUTCMonth()+1,date=sg.getUTCDate()
  if(month===12)return [0,'christmas']
  if(month===1&&date<=3)return [2,'newyear']
  if(month<4){
    // Keep near-term Lunar New Year boundaries independent of browser ICU versions.
    const cny={2026:217,2027:206,2028:126,2029:213,2030:203}[sg.getUTCFullYear()]
    if(cny){
      const delta=Math.floor((+sg-Date.UTC(sg.getUTCFullYear(),Math.floor(cny/100)-1,cny%100))/day)
      if(delta>=-8&&delta<=14)return [1,'spring']
    }else
    try{
      const lunar=new Intl.DateTimeFormat('en-u-ca-chinese',{month:'numeric',day:'numeric',timeZone:'UTC'})
      for(let i=0;i<=8;i++){
        const parts=lunar.formatToParts(Date.UTC(sg.getUTCFullYear(),month-1,date+i,12))
        const val=k=>Number(parts.find(p=>p.type===k)?.value)
        if(val('month')===1&&val('day')<=15)return [1,'spring']
      }
    }catch{}
    if(month===2&&date===14)return [1,'valentine']
  }
  return [((Math.floor((ms-Date.UTC(2026,0,7,4))/(7*day))%4)+4)%4,'']
}
const [initial,season]=occasion(Date.now())
const $=q=>document.querySelector(q),art=$('#art'),canvas=$('canvas'),g=canvas.getContext('2d')
const settings=$('#settings'),guide=$('#guide'),motion=$('#animate'),hint=$('strong')
const choices=[...document.querySelectorAll('#choices button')]
const names=['血与刃的白蔷薇','零点回路','帮派 · 金库夜班','阿瓦隆','梦境回廊','密语档案','暮港信标','Heat ↗']
document.querySelectorAll('nav a').forEach((a,i)=>{
  const link=a.cloneNode(false)
  link.textContent=names[i]+'　→'
  guide.querySelectorAll('section')[i]?.prepend(link)
})
$('#menu').onclick=()=>settings.showModal()
function showGuide(){settings.close();guide.showModal()}
$('#help').onclick=showGuide
for(const d of [settings,guide])d.onclick=e=>{
  const r=d.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()
}
const {sin,cos,PI,random}=Math,tau=PI*2
const stars=Array.from({length:520},()=>[random(),random(),random(),random()])
const images=[],reduced=matchMedia('(prefers-reduced-motion: reduce)')
motion.checked=!reduced.matches
reduced.onchange=()=>{motion.checked=!reduced.matches;restart()}
let theme=-1,tint,frame,last=0,entered,action=0,open=false,ac
function choose(i){
  settings.close()
  if(theme===i)return
  previous=null
  if(theme>=0&&theme!==4&&i!==4&&motion.checked&&canvas.width){
    previous=document.createElement('canvas')
    previous.width=canvas.width;previous.height=canvas.height
    previous.getContext('2d').drawImage(canvas,0,0)
  }
  theme=i;open=false;action=0;entered=performance.now()
  document.documentElement.dataset.t=i
  tint=getComputedStyle(document.documentElement).getPropertyValue('--gold').trim()
  choices.forEach((b,k)=>b.setAttribute('aria-pressed',k===i))
  $('#menu').textContent='♣♥♦♠○'[i]+'  ⌄'
  motion.disabled=i===4
  if(i<4&&!images[i]){
    const img=images[i]=new Image()
    img.onload=img.onerror=()=>{if(i===theme)restart()}
    img.src='/jewel-'+i+'-v1.webp'
  }
  label();restart()
}
choices.forEach((b,i)=>b.onclick=()=>choose(i))
function label(){
  hint.textContent=theme===4?'游戏指南':open?'轻触收起':'轻触开启'
  art.setAttribute('aria-label',choices[theme].textContent+' · '+hint.textContent)
}
function chime(){
  if(!$('#audio').checked||!window.AudioContext)return
  ac??=new AudioContext();ac.resume()
  for(const [i,hz] of [659,988,1318].entries()){
    const o=ac.createOscillator(),v=ac.createGain(),t=ac.currentTime+i*.11
    o.frequency.value=hz;v.gain.setValueAtTime(.035,t);v.gain.exponentialRampToValueAtTime(.0001,t+.7)
    o.connect(v).connect(ac.destination);o.start(t);o.stop(t+.71)
  }
}
function activate(){
  if(theme===4)return showGuide()
  open=!open;action=performance.now();label();restart();chime()
}
// A slow drag explores the scene. A deliberate horizontal flick changes suits.
const stage=$('main'),title=$('.title'),prompt=$('#hint')
let drag=null,ignoreClick=false,dx=0,dy=0,tx=0,ty=0
function resetTilt(){
  drag=null;dx=dy=tx=ty=0
  title.style.transform=prompt.style.transform=''
}
stage.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  ignoreClick=false
  const target=e.target.closest('button')||stage
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,target}
  target.setPointerCapture(e.pointerId)
}
stage.onpointermove=e=>{
  if(e.pointerId!==drag?.id)return
  const x=e.clientX-drag.x,y=e.clientY-drag.y
  if(Math.hypot(x,y)>8)ignoreClick=true
  if(motion.checked&&theme!==4){
    tx=Math.tanh(x/80);ty=Math.tanh(y/85)
  }
}
stage.onpointerup=e=>{
  if(e.pointerId!==drag?.id)return
  const x=e.clientX-drag.x,y=e.clientY-drag.y
  if(Math.hypot(x,y)>8)ignoreClick=true
  const swipe=drag.target===art&&e.timeStamp-drag.time<470&&Math.abs(x)>Math.max(70,Math.abs(y)*1.7)
  drag=null;tx=ty=0
  if(swipe)choose((theme+(x<0?1:4))%5)
}
stage.onlostpointercapture=stage.onpointercancel=e=>{
  if(e.pointerId===drag?.id){drag=null;tx=ty=0;ignoreClick=true}
}
art.onclick=prompt.onclick=e=>{if(!ignoreClick||!e.detail)activate();ignoreClick=false}
function follow(){
  if(!dx&&!dy&&!tx&&!ty)return
  const ease=drag ? .52 : .32
  dx+=(tx-dx)*ease;dy+=(ty-dy)*ease
  if(!drag&&Math.abs(dx)+Math.abs(dy)<.008)return resetTilt()
  title.style.transform='translate('+dx*3+'px,'+dy*2+'px)'
  prompt.style.transform='translate('+dx*2+'px,'+dy*1.5+'px)'
}
function star(x,y,r){
  g.beginPath()
  for(let j=0;j<8;j++){
    const size=j%2?r*.21:r
    g.lineTo(x+size*cos(j*PI/4),y+size*sin(j*PI/4))
  }
  g.fill()
}
// Bake fine branches and glass ornaments once. Only the lights move each frame.
let fir
function halo(c,x,y,r,color){
  const gradient=c.createRadialGradient(x,y,0,x,y,r)
  gradient.addColorStop(0,color);gradient.addColorStop(1,color+'00')
  c.fillStyle=gradient;c.fillRect(x-r,y-r,2*r,2*r)
}
function garland(h){
  const angle=h*tau*4.25-1.3,r=5+h*82
  return [r*sin(angle),-205+197*h+r*.145*cos(angle),cos(angle)]
}
function makeFir(){
  const layer=document.createElement('canvas')
  layer.width=660;layer.height=810
  const c=layer.getContext('2d')
  c.scale(3,3);c.translate(110,245)
  for(let j=0;j<11;j++){
    const h=j/10
    halo(c,0,-204+h*185,17+66*h,'#006843')
  }
  for(let j=9;j>=0;j--){
    const size=17+j*7.7,y=-214+j*19
    for(let k=0;k<110;k++){
      const angle=random()*tau,x=size*sin(angle),z=cos(angle)
      const end=y+size*.23+28+z*9+random()*8
      c.strokeStyle=z>0?'#55fbb837':'#0a8a6440';c.lineWidth=.38
      c.beginPath();c.moveTo(0,y);c.quadraticCurveTo(x*.54,end-3,x,end);c.stroke()
      for(let m=0;m<11;m++){
        const a=Math.sqrt(random()),px=x*a+(random()-.5)*6,py=y+(end-y)*(2*a-a*a)+(random()-.5)*10
        c.fillStyle=['#00b987','#398','#76ffd1','#ceffe7','#ffc86c'][Math.floor(random()*4.2)]
        c.globalAlpha=.32+random()*.66
        c.beginPath();c.arc(px,py,.22+random()**3*.81,0,tau);c.fill()
      }
    }
  }
  c.globalAlpha=1
  for(let i=0;i<1600;i++){
    const [x,y,z]=garland(i/1600)
    c.globalAlpha=z<0?.1:.85
    if(i%4===0)halo(c,x,y,4,'#f89825')
    c.fillStyle='#fff4b9';c.fillRect(x-.36,y-.36,.78,.78)
    c.fillRect(x+random()*5-2.5,y+random()*5-2.5,.55,.55)
  }
  c.globalAlpha=1
  for(const [x,y,r] of [[6,-166,3],[-17,-146,4],[23,-122,4],[-32,-101,5],[4,-87,4],[45,-67,5],[-14,-53,5],[-54,-37,4],[24,-21,5],[62,-14,4]]){
    const glass=c.createRadialGradient(x-r*.35,y-r*.46,0,x,y,r)
    for(const [at,color] of [[0,'#fff9c9'],[.24,'#ff8866'],[.52,'#e31921'],[.88,'#700414'],[1,'#ffc966']])glass.addColorStop(at,color)
    c.fillStyle=glass;c.beginPath();c.arc(x,y,r,0,tau);c.fill()
  }
  return layer
}
function tree(t,lift){
  fir??=makeFir()
  g.save();g.translate(0,63);g.scale(lift,lift)
  g.globalAlpha=1;g.drawImage(fir,-110,-245,220,270)
  g.globalCompositeOperation='lighter'
  for(let i=0;i<250;i++){
    const [a,b,c]=stars[i],h=Math.sqrt(a)
    const [x,y,z]=i<100?garland(i/100):[(b-.5)*175*h,-205+200*h,1]
    const flicker=(.5+.5*sin(3*t+c*43))**4
    g.globalAlpha=(z<0?.14:1)*(.32+.68*flicker)
    if(i<100)halo(g,x,y,2.7+flicker*3,'#ff9528')
    g.fillStyle='#fff4cd';star(x,y,i%6===0?1+flicker*4:1.5)
  }
  g.globalAlpha=1
  halo(g,0,-213,26,'#bf6819');halo(g,0,-213,12,'#ffcd78')
  g.fillStyle='#ffec9e';star(0,-213,19+sin(t*2))
  g.translate(0,-213);g.rotate(PI/4);star(0,0,10)
  g.restore()
}
// Times relative to opening the gift. Stagger shells so the star stays visible.
const show=[
  [.88,-94,-73,56,'#ffb652'],[1.22,93,-90,51,'#ffe3a4'],
  [2.18,113,-24,30,'#ff887a'],[2.52,-116,-6,29,'#8affd4'],
  [4.9,94,-54,54,'#ffba67'],[5.64,-93,-92,48,'#ffd493'],
  [6.14,-118,-34,28,'#ff9481']
]
function fireworks(seconds){
  g.save()
  g.globalCompositeOperation='lighter'
  g.lineCap='round'
  for(const [time,x,y,r,color] of show){
    const age=seconds%9-time
    if(age<-.65||age>2.2)continue
    g.save();g.translate(x,y)
    // Comet with a curved trail of loose glitter
    for(let i=0;i<56;i++){
      const u=-(age-i*.006)/.65
      if(u<0||u>1)continue
      const [a,b]=stars[i],xx=-x*.33*u*u+(a-.5)*i*.12,yy=(87-y)*u*(.48+.52*u)+i*b*.13
      g.globalAlpha=(1-i/56)**2
      g.fillStyle=color;star(xx,yy,i?1.4:4)
      if(!i)halo(g,xx,yy,9,color)
    }
    if(age>=0){
      g.globalAlpha=.48*Math.exp(-7*age)
      halo(g,0,0,r*.94,color);g.fillStyle='#fff5c9';star(0,0,r*.6)
      const willow=x<0
      for(let i=0;i<(r>40?112:58);i++){
        const [a,b,c,d]=stars[i+70],inner=i%3===0
        const life=(inner?1.05:1.62)+.5*b
        const t=age-(inner?.12:0)-a*.055
        if(t<0||t>=life)continue
        const angle=i*2.39996+c*.07,reach=r*(inner?.29+.34*c:.74+.28*c)
        const dx=cos(angle)*reach,dy=sin(angle)*reach,gravity=r*(willow?.32:.19)*(.62+a)
        const fade=Math.min(1,.14+t*4,(life-t)*1.55)*(1-.42*t/life)
        const hue=inner?'#fff1bd':color
        g.strokeStyle=hue;g.fillStyle=hue
        g.lineWidth=.34+d*.58
        let px,py
        for(let j=0;j<=10;j++){
          const u=Math.max(0,t-j*(.019+d*.026)),dist=1-Math.exp(-3.3*u)
          const X=dx*dist,Y=dy*dist+gravity*u*u
          if(!j){
            g.globalAlpha=fade*(.73+.26*sin(t*11+i))
            if(i%3===0)halo(g,X,Y,3.5,hue)
            g.fillStyle='#fffbe1';star(X,Y,i%9===0?2.6:1.15)
          }else{
            g.globalAlpha=fade*(1-j/11)**1.6
            if(t<.58||willow&&i%4===0){
              g.beginPath();g.moveTo(px,py);g.lineTo(X,Y);g.stroke()
            }
            const seed=stars[(i*11+j)%520]
            g.globalAlpha*=.55+.45*sin(15*t+seed[2]*30)
            g.fillStyle=hue
            g.fillRect(X+(seed[0]-.5)*j*.65,Y+seed[1]*j*.68,1,1)
          }
          px=X;py=Y
          if(!u)break
        }
      }
    }
    g.restore()
  }
  g.restore()
}
// Use the jewel's brightness as a reflection mask. Black surroundings stay unlit.
const light=document.createElement('canvas')
light.width=light.height=480
const l=light.getContext('2d')
function reflections(img,size,t,lift){
  const strength=Math.hypot(dx,dy)
  if(strength<.008&&!lift)return
  l.globalCompositeOperation='copy'
  l.drawImage(img,0,0,480,480)
  l.globalCompositeOperation='multiply'
  const x=229+dx*170,y=212+dy*160
  const sheen=l.createLinearGradient(x-85,y-38,x+85,y+38)
  for(const [u,c] of [[0,'#000'],[.34,'#444'],[.48,'#fff'],[.54,'#bbb'],[.62,'#222'],[1,'#000']])sheen.addColorStop(u,c)
  l.fillStyle=sheen;l.fillRect(0,0,480,480)
  g.save();g.globalCompositeOperation='lighter'
  g.globalAlpha*=Math.min(1,strength)*.93
  g.drawImage(light,-size/2,-size/2,size,size)
  g.restore()
  g.save();g.scale(size/480,size/480);g.globalCompositeOperation='lighter'
  if(strength>.01){
    const px=(x-240)*.73,py=(y-240)*.63
    g.globalAlpha*=Math.min(1,strength)*.78
    halo(g,px,py,71,tint);g.fillStyle='#fff9d9';star(px,py,15)
    star(-px*.8,py*.5,6)
  }
  if(theme===1&&lift){
    g.globalAlpha=lift*(.2+.47*Math.max(0,sin(t*4))**4)
    halo(g,0,0,136,'#ff3064')
    g.fillStyle='#ff97aa';star(0,0,20)
  }
  g.restore()
}

// Closed vector paths keep the pip centered independently of installed fonts.
const pip=new Path2D('M0 -9 C-2 -6 -8 -3 -8 1 C-8 6 -3 7 -1 4 Q-1 7 -4 9 H4 Q1 7 1 4 C3 7 8 6 8 1 C8 -3 2 -6 0 -9Z')
function card(i,t,lift){
  const angle=i*tau/10+t*.14
  g.rotate(angle);g.translate(0,-124*lift)
  const flip=cos(Math.max(0,1-((t-i*.37+8)%4.8))*tau)
  g.scale(Math.max(.06,Math.abs(flip))*lift,lift)
  const foil=g.createLinearGradient(-12,-13,12,14)
  foil.addColorStop(0,'#a66921');foil.addColorStop(.42,'#fff2c0');foil.addColorStop(1,'#ce8c37')
  g.fillStyle=foil;g.beginPath();g.roundRect(-12,-17,24,34,2.5);g.fill()
  g.fillStyle='#120f13';g.fillRect(-10.8,-15.7,21.6,31.4)
  g.fillStyle=foil
  if(flip>0){
    g.fill(pip)
    for(const sign of [-1,1]){
      g.save();g.translate(sign*7.3,sign*12);g.scale(-sign*.21,-sign*.21);g.fill(pip);g.restore()
    }
  }else{
    g.strokeStyle=foil;g.lineWidth=.65
    g.strokeRect(-8,-13,16,26)
    for(let j=-1;j<=1;j++)star(0,8*j,3)
  }
}
function petals(t,lift){
  for(let i=0;i<36;i++){
    const [a,b,c,d]=stars[i]
    const u=t*.43+a*tau,depth=sin(u),y=(b*312+t*(18+c*14))%312-156
    const x=cos(u)*(102+42*c)+8*sin(t+y*.02)
    if(depth<0&&Math.hypot(x,y)<106)continue
    g.save();g.translate(x*lift,y*lift);g.rotate(u+y*.025)
    const k=(.36+d*.66)*(1+depth*.24)*lift
    g.scale(k,k*(.18+.82*Math.abs(cos(t*1.6+c*8))))
    g.globalAlpha=lift*Math.min(1,(156-Math.abs(y))/26)*(.76+.23*depth)
    const silk=g.createLinearGradient(-7,-6,6,6)
    const gold=season==='spring'&&i%2
    silk.addColorStop(0,gold?'#894813':'#65001e');silk.addColorStop(.62,gold?'#eba338':'#df2149')
    silk.addColorStop(1,gold?'#fff6c2':'#ffaaa7')
    g.fillStyle=silk;g.beginPath();g.moveTo(-9,4);g.bezierCurveTo(-8,-9,4,-10,9,-3)
    g.quadraticCurveTo(8,10,-9,4);g.fill()
    g.strokeStyle=gold?'#ffe192':'#ff8699';g.lineWidth=.55;g.stroke()
    g.restore()
  }
}
function galaxy(t,lift){
  g.save();g.rotate(-.48+dy*.16);g.globalCompositeOperation='lighter'
  for(let i=0;i<1040;i++){
    const [a,b,c,d]=stars[i%520],r=lift*(18+125*b)
    const angle=i%3*tau/3+b*4.4+a*.54+t*(.6-b*.29)+(i>519?.28:0)
    const x=r*cos(angle),y=r*sin(angle)*.48+(c-.5)*(7+20*d)
    if(y<0&&Math.hypot(x,y)<48)continue
    g.globalAlpha=lift*(.34+.62*d)
    g.fillStyle=['#779fff','#d3faff','#b59bff'][i%3]
    if(i%31===0)halo(g,x,y,5+d*5,i%2?'#3269a0':'#60389b')
    if(i%19===0)star(x,y,2+d*2)
    else g.fillRect(x,y,.5+d,.5+d)
  }
  for(let j=0;j<6;j++){
    g.rotate(tau/6)
    const ray=g.createLinearGradient(0,0,129,0)
    ray.addColorStop(0,'#b9eaff');ray.addColorStop(1,'#9b80ff00')
    g.globalAlpha=lift*(.16+.1*sin(t*2+j));g.fillStyle=ray
    g.beginPath();g.moveTo(0,0);g.lineTo(132,-3);g.lineTo(132,3);g.fill()
  }
  g.restore()
}
let previous=null
function transition(p){
  if(!previous||p>=1){previous=null;return}
  g.save()
  const width=canvas.width,height=canvas.height
  g.setTransform(1,0,0,1,0,0)
  g.globalAlpha=Math.max(0,1-p*2.4)
  g.drawImage(previous,0,0,width,height)
  g.restore()
  g.save();g.globalCompositeOperation='lighter'
  const spread=sin(PI*p)
  for(const [a,b,c,d] of stars){
    const u=a*tau+p*3,r=(.18+.82*b)*68+spread*(24+c*68)
    g.globalAlpha=spread*(.25+.75*d);g.fillStyle=c>.5?tint:'#fff6cc'
    star(r*cos(u),r*sin(u),.65+2*d*d)
  }
  g.restore()
}
function paint(now){
  const moving=motion.checked,t=moving?now/1000:0
  const age=moving?(now-action)/1000:3
  const p=action?Math.min(1,age/1.1):1,progress=(1-cos(p*PI))/2
  const lift=open?progress:1-progress
  const phase=moving?Math.min(1,(now-entered)/980):1
  const intro=previous?Math.max(0,(phase-.32)/.68):Math.min(1,phase*1.4)
  const w=canvas.width,h=canvas.height,s=Math.min(w,h)/320
  g.clearRect(0,0,w,h);g.save();g.translate(w/2,h/2);g.scale(s,s)
  g.fillStyle=tint
  const glow=g.createRadialGradient(0,0,0,0,0,95)
  glow.addColorStop(0,tint);glow.addColorStop(1,tint+'00')
  g.save();g.translate(dx*3,126+dy*2);g.scale(1,.09);g.fillStyle=glow;g.globalAlpha=.55;g.fillRect(-95,-95,190,190);g.restore()
  g.save();g.translate(dx*4,dy*3)
  for(let i=0;i<510;i++){
    const [a,b,c,d]=stars[i],u=a*tau+t*.23
    const orbit=i>75,r=139+(b-.5)*(theme===2?32:12)
    const x=orbit?r*cos(u):a*320-160
    const y=orbit?44*sin(u)-x*.37+c*8:(b*300+t*(theme===0?10:1))%300-150
    g.globalAlpha=(.64+.33*sin(t*1.7+d*13))*intro*(orbit?Math.min(1,Math.max(0,(Math.hypot(x,y)-91)/32)):1)
    if(theme===0&&lift)g.globalAlpha*=orbit?1-.85*lift:.8
    if(i%17===0)star(x,y,2+c*3)
    else g.fillRect(x,y,.4+c*1.3,.4+c*1.3)
  }
  if(theme===0&&open&&moving)fireworks(age)
  g.restore();g.globalAlpha=1
  g.translate(dx*10,dy*8);g.rotate(dx*.035)
  const img=images[theme]
  g.save()
  const size=[256,245,250,249][theme]*(.78+.22*intro)*(theme===0?1-.69*lift:theme===1?1+.09*lift*sin(t*5):theme===2?1-.48*lift:1-.18*lift)
  g.translate(0,theme===0&&lift?lift*94:sin(t)*4)
  g.globalAlpha=intro;g.globalCompositeOperation='screen'
  if(img.naturalWidth){
    if(theme===0&&lift){
      // Separate the lid and base, leaving the illuminated tree above the box.
      g.drawImage(img,0,235,560,325,-size/2,-size*.08,size,size*.58)
      g.translate(-size*.88*lift,-lift*7)
      g.rotate(-lift*.91)
      g.drawImage(img,0,0,560,235,-size/2,-size*.5,size,size*.42)
    }else{
      g.drawImage(img,-size/2,-size/2,size,size)
      reflections(img,size,t,lift)
    }
  }
  else{g.font='100px serif';g.textAlign='center';g.fillText('♣♥♦♠'[theme],0,32)}
  g.restore()
  if(theme===0&&lift){g.save();g.translate(0,22);tree(t,lift)
    if(dx||dy){
      g.globalAlpha=lift*Math.min(1,Math.hypot(dx,dy))
      g.globalCompositeOperation='lighter'
      halo(g,dx*40,-38+dy*48,42,'#f7b054')
      g.fillStyle='#fff';star(dx*40,-38+dy*48,10)
    }
    g.restore()}
  if(lift&&theme===1)petals(t,lift)
  if(lift&&theme===2)galaxy(t,lift)
  if(lift&&theme===3){
    for(let i=0;i<10;i++){
      g.save();g.globalAlpha=lift;card(i,t,lift);g.restore()
    }
  }
  transition(phase)
  if(season==='newyear'&&theme===2){
    for(let i=0;i<50;i++){
      const r=40*(t*.5%1),a=i*tau/25
      star((i<25?98:-98)+r*cos(a),-84+r*sin(a),1.4)
    }
  }
  g.restore()
}
function tick(now){
  if(now-last>=(drag||dx||dy?16:40)){follow();paint(now);last=now}
  frame=requestAnimationFrame(tick)
}
function restart(){
  resetTilt();cancelAnimationFrame(frame)
  if(theme===4||document.hidden)return
  const ratio=Math.min(devicePixelRatio,theme===0?2.5:2)
  canvas.width=canvas.clientWidth*ratio;canvas.height=canvas.clientHeight*ratio
  paint(performance.now())
  if(motion.checked)frame=requestAnimationFrame(tick)
}
motion.onchange=restart
document.addEventListener('visibilitychange',restart)
window.addEventListener('resize',restart)
choose(initial)
