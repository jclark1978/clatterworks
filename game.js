'use strict';
/* Board, drawing, sound and editing. The game and the admin page both run this. */
{
// the admin page sets window.CW_HOST and has only some of the game's controls; missing ones become stand-ins
const host=window.CW_HOST,none={},$=i=>document.getElementById(i)||(none[i]??=document.createElement('button')),cv=$('board'),g=cv.getContext('2d'),INK='#17323a',WIRE=['#fff','#ff5a45','#ffd23f','#5aa9ff','#ff9ec4','#a5ea74','#c3a8ff'],WN=['','red','yellow','blue','pink','green','purple'];
const mem={get(k,d){try{return JSON.parse(localStorage.getItem('clatter.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('clatter.'+k,JSON.stringify(v))}catch{}}};
let lv=0,mode='puzzle',mine=[],sel=null,drag=null,sim=null,undo=[],base=[],won=false,ghost=null,cord=null,lead=null,seq=0,sound=mem.get('sound',true),done=mem.get('done',{}),sparks=[],toastT,tick=0;
const L=()=>LEVELS[lv],free=()=>mode!='puzzle',key=l=>l.id+(l.v>1?'.'+l.v:''),fixed=()=>mode=='puzzle'?base:[],all=()=>[...fixed(),...mine],
 mark=p=>mode=='edit'?p.fix!==false:base.includes(p),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;

/* sound */
let ac;const tone=(f,d,type,v,to,at=0)=>{const o=ac.createOscillator(),a=ac.createGain(),t=ac.currentTime+at;o.type=type;o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);a.gain.setValueAtTime(v,t);a.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(a).connect(ac.destination);o.start(t);o.stop(t+d)};
const SFX={knock:()=>tone(150,.08,'triangle',.12,70),boing:()=>tone(170,.3,'sine',.2,520),click:()=>tone(900,.05,'square',.06),ding:()=>{tone(1320,.9,'sine',.18);tone(2640,.5,'sine',.06)},pop:()=>tone(600,.09,'sawtooth',.2,60),chomp:()=>{tone(220,.1,'square',.09,90);tone(200,.12,'square',.09,80,.14)},tick:()=>tone(1100,.03,'triangle',.08),win:()=>[392,494,587,784,988].forEach((f,i)=>tone(f,.3,'triangle',.16,0,i*.11))};
const lastS={};const play=k=>{if(!sound||!ac)return;const n=performance.now();if(n-(lastS[k]||0)<60)return;lastS[k]=n;SFX[k]?.()};
const wake=()=>{try{ac=ac||new AudioContext();ac.resume()}catch{}};

/* drawing */
const box=(c,x,y,w,h,r,f)=>{c.beginPath();c.roundRect(x,y,w,h,r);if(f){c.fillStyle=f;c.fill()}},line=(c,w=3,s=INK)=>{c.lineWidth=w;c.strokeStyle=s;c.stroke()},dot=(c,x,y,r,f)=>{c.beginPath();c.arc(x,y,r,0,7);c.fillStyle=f;c.fill()},path=(c,s,f)=>{const p=new Path2D(s);if(f){c.fillStyle=f;c.fill(p)}c.lineWidth=3;c.strokeStyle=INK;c.stroke(p)};
const ART={
 plank(c,p,s,w){box(c,-w/2,-10,w,20,5,p.fixed?'#c98a4b':'#ffb75e');box(c,-w/2+3,3,w-6,5,2,p.fixed?'#a86c33':'#e8933a');c.beginPath();c.roundRect(-w/2,-10,w,20,5);line(c);for(const x of[-w/2+12,w/2-12])dot(c,x,-1,3.5,INK)},
 block(c,p,s,w,h){box(c,-w/2,-h/2,w,h,5,'#4a6d78');box(c,-w/2+3,-h/2+3,w-6,6,3,'#6f949f');c.beginPath();c.roundRect(-w/2,-h/2,w,h,5);line(c)},
 tramp(c,p,s){const k=s.at<10?6*Math.sin(s.at/10*Math.PI):0;for(const x of[-40,-20,0,20,40]){c.beginPath();c.moveTo(x-5,9);c.lineTo(x+5,4);c.lineTo(x-5,0);c.lineTo(x+5,-5);line(c,2.5,'#dfe9ea')}box(c,-50,5,100,6,3,INK);c.beginPath();c.moveTo(-50,-7);c.quadraticCurveTo(0,-7+k*2,50,-7);line(c,9);line(c,4,'#ff7bac')},
 seesaw(c,p,s){path(c,'M0 -8L30 40H-30Z','#7a5bd0');path(c,'M0 -8L30 40H8Z','#5c40ab');c.save();c.translate(0,-10);c.rotate(s.rot??SEE*p.f);box(c,-100,-8,200,16,4,'#ffd23f');box(c,-97,2,194,4,2,'#e0a716');c.beginPath();c.roundRect(-100,-8,200,16,4);line(c);for(const x of[-100,92]){box(c,x,-22,8,16,3,'#ff5a45');line(c,2.5)}c.restore();dot(c,0,-10,6,INK);dot(c,-1,-11,2.5,'#fff')},
 ball(c){dot(c,0,0,16,'#ff5a45');c.beginPath();c.arc(0,0,16,.3,2.4);c.fillStyle='#cf3526';c.fill();c.beginPath();c.moveTo(-15,0);c.quadraticCurveTo(0,-8,15,0);line(c,4,'#fff');c.beginPath();c.arc(0,0,16,0,7);line(c);dot(c,-6,-9,2.5,'#fff')},
 iron(c){dot(c,0,0,18,'#4b5a66');c.beginPath();c.arc(0,0,18,.2,2.5);c.fillStyle='#33404a';c.fill();c.beginPath();c.arc(0,0,18,0,7);line(c);dot(c,-6,-7,4,'#a9bcc6');for(const a of[.6,2.7,4.8])dot(c,11*Math.cos(a),11*Math.sin(a),2,INK)},
 balloon(c,p,s){c.beginPath();c.moveTo(0,22);c.quadraticCurveTo(7,34,0,46);line(c,2);path(c,'M0 19L6 26H-6Z','#d43c86');c.beginPath();c.ellipse(0,0,18,20,0,0,7);c.fillStyle='#ff7bac';c.fill();line(c);c.beginPath();c.ellipse(-7,-8,3,6,.5,0,7);c.fillStyle='#ffe0ec';c.fill()},
 one(c,i){box(c,-5,-30,10,60,3,['#fff','#ffd23f','#ff7bac','#5aa9ff','#ff5a45'][i]);line(c,2.5);dot(c,0,-15,2,INK);dot(c,0,15,2,INK)},
 fan(c,p,s){c.scale(p.f,1);box(c,-20,22,36,8,3,INK);box(c,-8,8,8,18,2,INK);box(c,-20,-16,14,22,5,'#5aa9ff');line(c);c.beginPath();c.ellipse(4,-5,12,25,0,0,7);c.fillStyle='#dff3f2';c.fill();line(c);const k=Math.cos(s.on?s.t*.6:.5);c.beginPath();c.ellipse(4,-5-10*k,4,Math.abs(10*k)+1,0,0,7);c.ellipse(4,-5+10*k,4,Math.abs(10*k)+1,0,0,7);c.fillStyle='#2c78cf';c.fill();dot(c,4,-5,4,INK);
  if(s.on&&s.live){for(let i=0;i<3;i++){const q=(s.t*4+i*80)%240;c.globalAlpha=.5*(1-q/240);c.beginPath();c.moveTo(26+q,-22+i*18);c.lineTo(58+q,-22+i*18);line(c,3,'#fff')}c.globalAlpha=1}},
 belt(c,p,s){box(c,-80,-10,160,20,10,'#33404a');line(c);for(const x of[-66,-33,0,33,66]){dot(c,x,0,6,'#a9bcc6');dot(c,x,0,2,INK)}const o=s.on&&s.live?s.t*3.2%20:0;c.save();c.beginPath();c.roundRect(-80,-10,160,20,10);c.clip();for(let x=-100;x<100;x+=20){box(c,x+o*p.f,-10,9,4,0,'#ffd23f')}c.restore();c.beginPath();c.moveTo(-6*p.f,-5);c.lineTo(5*p.f,0);c.lineTo(-6*p.f,5);line(c,3,'#fff');},
 jack(c,p,s){const k=s.at<16?Math.sin(s.at/16*Math.PI)*44:0;if(k>1){c.beginPath();for(let i=0;i<=6;i++)c.lineTo(i%2?12:-12,-22-k*i/6);line(c,4,'#dfe9ea');dot(c,0,-26-k,15,'#ffd23f');c.beginPath();c.arc(0,-26-k,15,0,7);line(c);dot(c,-5,-29-k,2,INK);dot(c,5,-29-k,2,INK);c.beginPath();c.arc(0,-24-k,6,.2,2.9);line(c,2.5)}box(c,-30,-22,60,52,5,'#7a5bd0');box(c,-27,16,54,11,3,'#5c40ab');c.beginPath();c.roundRect(-30,-22,60,52,5);line(c);c.save();c.translate(-30,-22);c.rotate(-k/44*1.4);box(c,0,-8,60,9,3,'#ff5a45');line(c);c.restore();path(c,'M0 -12L10 2H4V14H-4V2H-10Z','#ffd23f');},
 magnet(c,p,s){path(c,'M-22 22V-2A22 22 0 0 1 22 -2V22H8V-2A8 8 0 0 0 -8 -2V22Z','#ff5a45');box(c,-22,10,14,13,0,'#eef4f5');line(c);box(c,8,10,14,13,0,'#eef4f5');line(c);if(s.on&&s.live)for(let i=0;i<2;i++){const q=1-((s.t+i*30)%60)/60;c.globalAlpha=.4*(1-q);c.beginPath();c.arc(0,0,30+q*150,0,7);line(c,2.5,'#fff');c.globalAlpha=1}},
 battery(c,p){box(c,-9,-30,18,9,3,'#a9bcc6');line(c);box(c,-20,-22,40,52,6,'#33404a');box(c,-20,-22,40,18,6,WIRE[p.c]);c.beginPath();c.roundRect(-20,-22,40,52,6);line(c);path(c,'M4 -2L-9 14H-1L-4 26L9 9H1Z','#ffd23f')},
 button(c,p,s){box(c,-14,s.ok?-5:-10,28,12,4,WIRE[p.c]);line(c);box(c,-20,1,40,9,3,'#eef4f5');line(c)},
 cactus(c){path(c,'M-14 10H14L10 30H-10Z','#e07a3a');path(c,'M-8 11V-20A8 8 0 0 1 8 -20V11Z','#4fb04a');path(c,'M-8 0H-13Q-18 0 -18 -6V-12',0);path(c,'M8 -5H13Q18 -5 18 -11V-17',0);c.beginPath();for(const[x,y]of[[-3,-18],[3,-10],[-3,-2],[3,4]]){c.moveTo(x-2,y-2);c.lineTo(x+2,y+2)}line(c,2,'#fff');dot(c,0,-28,4,'#ff7bac')},
 fish(c){path(c,'M-12 0L-24 -10V10Z','#2c78cf');c.beginPath();c.ellipse(3,0,19,10,0,0,7);c.fillStyle='#5aa9ff';c.fill();c.beginPath();c.ellipse(3,4,14,5,0,0,7);c.fillStyle='#d8ecff';c.fill();c.beginPath();c.ellipse(3,0,19,10,0,0,7);line(c,2.5);dot(c,13,-3,2.5,INK);c.beginPath();c.arc(2,-1,6,-1,1);line(c,2)},
 walrus(c,p,s){c.scale(p.f,1);path(c,'M60 50Q66 20 34 -8Q10 -50 -22 -50Q-60 -48 -56 -8Q-62 20 -60 50Z','#8d5a4a');c.beginPath();c.ellipse(14,34,34,16,0,0,7);c.fillStyle='#a8705c';c.fill();path(c,'M34 50Q58 34 62 50Z','#6f4437');path(c,'M-60 50Q-50 32 -26 50Z','#6f4437');
  const o=s.ok&&s.at<40&&s.at%14<7||!s.ok&&s.live;if(o){c.beginPath();c.ellipse(-24,0,10,s.ok?9:12,0,0,7);c.fillStyle='#5a1420';c.fill();line(c)}
  path(c,'M-36 -4L-33 24L-28 -2Z','#fff');path(c,'M-18 -2L-13 24L-10 -4Z','#fff');c.beginPath();c.ellipse(-36,-10,14,11,0,0,7);c.ellipse(-11,-10,14,11,0,0,7);c.fillStyle='#d8a48f';c.fill();c.beginPath();c.ellipse(-36,-10,14,11,0,0,7);line(c,2.5);c.beginPath();c.ellipse(-11,-10,14,11,0,0,7);line(c,2.5);c.beginPath();c.ellipse(-24,-20,7,5,0,0,7);c.fillStyle=INK;c.fill();for(const x of[-42,-36,-30,-16,-10,-4])dot(c,x,-9,1.4,INK);
  for(const x of[-36,-12]){if(s.ok){c.beginPath();c.arc(x,-30,5,3.3,6.1);line(c,3)}else{dot(c,x,-32,6,'#fff');dot(c,x+(s.look?.[0]||0)*p.f,-32+(s.look?.[1]||0),3,INK);c.beginPath();c.arc(x,-32,6,0,7);line(c,2)}}
  if(!s.ok){c.beginPath();c.moveTo(-42,-42);c.lineTo(-32,-39);c.moveTo(-6,-42);c.lineTo(-16,-39);line(c,3)}},
 bucket(c,p,s){c.beginPath();c.ellipse(0,-38,37,7,0,0,7);c.fillStyle='#0f5a61';c.fill();path(c,'M-40 -38L-34 40H34L40 -38Q0 -24 -40 -38Z',s.ok?'#ffd23f':'#5aa9ff');path(c,'M14 -30L12 40H34L40 -38Z',s.ok?'#e0a716':'#2c78cf');c.beginPath();c.ellipse(0,-38,40,7,0,0,7);line(c);box(c,-24,-6,30,18,4,'#fff');c.beginPath();c.moveTo(-16,3);c.lineTo(-11,8);c.lineTo(-2,-2);line(c,3,s.ok?'#1e9e4a':'#c3d2d5')},
 bell(c,p,s){c.rotate(s.at<50?Math.sin(s.at*.6)*.35*(1-s.at/50):0);dot(c,0,19,6,INK);path(c,'M-24 15Q-16 8 -16 -6A16 16 0 0 1 16 -6Q16 8 24 15Z',s.ok?'#fff0a8':'#ffd23f');c.beginPath();c.moveTo(-9,-6);c.quadraticCurveTo(-9,-15,-1,-16);line(c,3,'#fff');dot(c,0,-23,4,INK)},
 lamp(c,p,s){if(s.ok){const q=c.createRadialGradient(0,-10,8,0,-10,90);q.addColorStop(0,'#fff6b0cc');q.addColorStop(1,'#fff6b000');dot(c,0,-10,90,q)}box(c,-14,18,28,12,4,INK);box(c,-9,8,18,12,2,'#a9bcc6');line(c);c.beginPath();c.arc(0,-10,19,0,7);c.fillStyle=s.ok?'#fff3a0':'#cfe6e6';c.fill();line(c);c.beginPath();c.moveTo(-6,4);c.lineTo(-6,-10);c.lineTo(0,-4);c.lineTo(6,-10);c.lineTo(6,4);line(c,2,s.ok?'#ff8a1f':'#6f949f');}
};
const DYN='ball iron balloon fish';
function put(c,p,s={},r){
 const D=DEF[p.t],at=s.at??99,S={at:99,...s};
 if(p.t=='domino'){for(let i=0;i<5;i++){c.save();if(r){c.translate(r.b[i].position.x,r.b[i].position.y);c.rotate(r.b[i].angle)}else c.translate(p.x-56+28*i,p.y);ART.one(c,i);c.restore()}return}
 c.save();if(r&&DYN.includes(p.t)){const b=r.b[0];c.translate(b.position.x,b.position.y);if(p.t!='balloon')c.rotate(p.t=='fish'?b.angle:(b.position.x-p.x)/16)}else{c.translate(p.x,p.y);if(D.rot)c.rotate(p.a*RAD)}
 ART[p.t](c,p,S,p.w||D.w,p.h||D.h);c.restore();
}
let bg;function backdrop(s){bg=document.createElement('canvas');bg.width=W*s;bg.height=H*s;const c=bg.getContext('2d');c.scale(s,s);const q=c.createLinearGradient(0,0,W,H);q.addColorStop(0,'#22aba3');q.addColorStop(1,'#117d7e');c.fillStyle=q;c.fillRect(0,0,W,H);
 for(let y=20;y<FLOOR;y+=40)for(let x=20;x<W;x+=40){dot(c,x,y,3.4,'#0c6266');dot(c,x+.8,y+1,2.4,'#0a5256')}
 // faint outlines where tools used to hang
 c.globalAlpha=.16;c.strokeStyle='#fff';c.lineWidth=5;c.lineCap='round';c.lineJoin='round';for(const[x,y,a,d]of[[130,330,-.3,'M-12 70V-20H12V70ZM-40 -50H28Q44 -50 44 -34V-22H-40Z'],[800,190,.5,'M-9 70V-20Q-32 -34 -26 -64L-8 -48H8L26 -64Q32 -34 9 -20V70Z'],[480,120,1.4,'M-60 -14H20L60 14H-60ZM-96 -18H-60V18H-96Z']]){c.save();c.translate(x,y);c.rotate(a);c.stroke(new Path2D(d));c.restore()}c.globalAlpha=1;
 c.fillStyle='#8a4f2a';c.fillRect(0,FLOOR,W,20);c.fillStyle='#b56c3c';c.fillRect(0,FLOOR,W,7);c.fillStyle=INK;c.fillRect(0,FLOOR-2,W,3)}
function cable(a,b,col,live,dash){const m=Math.max(a.y,b.y)+Math.min(60,Math.hypot(a.x-b.x,a.y-b.y)*.25),p=()=>{g.beginPath();g.moveTo(a.x,a.y);g.bezierCurveTo(a.x,m,b.x,m,b.x,b.y)};
 if(dash){p();g.setLineDash([10,9]);line(g,4,'#fff');g.setLineDash([]);return}
 p();line(g,8,INK);line(g,4.5,col);if(live){g.setLineDash([4,14]);g.lineDashOffset=-tick*1.5;line(g,4,'#fff');g.setLineDash([])}}
function wires(list,live){for(const q of list)if(SOCK[q.t]){const k=sock(q);g.beginPath();g.moveTo(q.x,q.y);g.lineTo(k.x,k.y);line(g,7,INK)}
 for(const q of list){const s=uses(q.t)&&list.find(p=>p.i==q.src);if(s&&!(cord?.from===q&&cord.moved))cable(sock(q),sock(s),WIRE[s.c],live?.power[s.i])}
 if(lead)cable(sock(lead[0]),sock(lead[1]),0,0,1)}
function sockets(list){for(const q of list)if(SOCK[q.t]){const k=sock(q),s=source(q.t)?q:list.find(p=>p.i==q.src),fit=cord&&canJoin(cord.from,q);
  if(fit||cord?.to===q){g.beginPath();g.arc(k.x,k.y,cord.to===q?20:14+2*Math.sin(tick*.15),0,7);line(g,4,'#fff')}
  dot(g,k.x,k.y,11,INK);dot(g,k.x,k.y,8,s?WIRE[s.c]:'#dfe9ea');dot(g,k.x-2.8,k.y,1.8,INK);dot(g,k.x+2.8,k.y,1.8,INK)}
 if(cord?.moved){const src=source(cord.from.t)?cord.from:cord.to,e=cord.to?sock(cord.to):cord;cable(sock(cord.from),e,src?WIRE[src.c]:'#fff');dot(g,e.x,e.y,9,INK);dot(g,e.x,e.y,5,'#fff')}}
function shadow(list){g.fillStyle='#06383d55';g.beginPath();for(const b of list){if(b.isSensor)continue;for(const q of b.parts.length>1?b.parts.slice(1):[b]){q.vertices.forEach((v,i)=>i?g.lineTo(v.x+6,v.y+8):g.moveTo(v.x+6,v.y+8));g.closePath()}}g.fill()}
function draw(){
 const w=Math.max(1,Math.round(cv.clientWidth*Math.min(devicePixelRatio||1,2)));if(cv.width!=w){cv.width=w;cv.height=Math.round(w*H/W);backdrop(w/W)}
 g.setTransform(1,0,0,1,0,0);g.drawImage(bg,0,0);g.scale(w/W,w/W);g.lineCap=g.lineJoin='round';
 if(sim){
  const f=sim.dyn.find(b=>b.r.t=='fish');shadow(sim.r.filter(r=>!r.gone).flatMap(r=>r.b));wires(sim.r,sim);
  for(const r of sim.r){if(r.gone)continue;let look;if(r.t=='walrus'&&f){const d=Matter.Vector.normalise({x:f.position.x-r.x,y:f.position.y-r.y});look=[d.x*3,d.y*3]}put(g,{...r,fixed:mark(r.p)},{t:tick,live:1,on:sim.on(r),ok:r.ok,at:sim.t-r.at,rot:r.t=='seesaw'?r.b[0].angle:0,look},r)}sockets(sim.r)
 }else{
  const list=[...all(),...(drag?.fresh?[drag.p]:[])];const shp=list.flatMap(p=>{return shape(p)});shadow(shp);wires(list);
  if(ghost){g.globalAlpha=.45+.2*Math.sin(tick*.08);put(g,ghost);g.globalAlpha=1}
  for(const p of list)put(g,{...p,fixed:mark(p)},{t:tick,on:false});
  if(mode=='edit')for(const p of list)if(!mark(p)){const x=p.x+(p.w||DEF[p.t].w)/2*Math.cos(p.a*RAD),y=p.y-(p.h||DEF[p.t].h)/2;dot(g,x,y,12,INK);dot(g,x,y,9.5,'#ffc930');path(g,`M${x-5} ${y}H${x+5}M${x} ${y-5}V${y+5}`)}
  sockets(list);
  const s=drag?.p||sel;if(s){const D=DEF[s.t],ww=(s.w||D.w)/2+9,h=(s.h||D.h)/2+9;g.save();g.translate(s.x,s.y);if(D.rot)g.rotate(s.a*RAD);g.setLineDash([9,7]);g.beginPath();g.roundRect(-ww,-h,ww*2,h*2,8);line(g,3,drag&&drag.bad?'#ff2d1a':'#fff');if(drag&&drag.bad){g.fillStyle='#ff2d1a55';g.fill()}g.setLineDash([]);g.restore()}
 }
 for(const s of sparks){g.globalAlpha=Math.max(0,s.l/s.m);dot(g,s.x,s.y,s.r,s.c)}g.globalAlpha=1;
}
const burst=(x,y,n,cs,v=5)=>{if(!still)for(let i=0;i<n;i++){const a=Math.random()*7,k=v*(.4+Math.random());sparks.push({x,y,vx:Math.cos(a)*k,vy:Math.sin(a)*k-1,l:40,m:40,r:2+Math.random()*3,c:cs[i%cs.length]})}};

/* loop */
let last=0,acc=0;function frame(t){
 acc+=Math.min(60,t-last);last=t;
 while(acc>=1000/60){acc-=1000/60;tick++;
  if(sim){sim.step();for(const[k,x,y]of sim.ev){play(k);if(k=='pop')burst(x,y,16,['#ff7bac','#fff']);if(k=='ding')burst(x,y,10,['#ffd23f','#fff']);if(k=='chomp')burst(x,y-30,12,['#5aa9ff','#fff'])}sim.ev=[];
   if(!won&&sim.won){won=true;play('win');for(let i=0;i<5;i++)burst(160+i*160,200,16,['#ffd23f','#ff5a45','#fff','#ff7bac'],8);
    if(mode=='puzzle'){if(!host){done[L().id]=1;mem.set('done',done)}}$('wtext').textContent=mode=='puzzle'?(!host&&LEVELS.every(l=>done[l.id])?'Every puzzle solved!':'It works!'):mode=='edit'?'Level solved':'Your machine works!';$('bNext').hidden=host||mode!='puzzle';setTimeout(()=>{if(won)$('win').hidden=false},900)}}
  for(const s of sparks){s.x+=s.vx;s.y+=s.vy;s.vy+=.15;s.l--}sparks=sparks.filter(s=>s.l>0)}
 draw();requestAnimationFrame(frame)}

/* editing */
const toast=s=>{$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>$('toast').hidden=true,2200)};
const links=()=>Object.fromEntries(base.filter(p=>p.open&&p.src).map(p=>[p.i,p.src])),state=()=>JSON.stringify([mine,links()]);
const setLinks=k=>{for(const p of base)if(p.open)p.src=all().some(s=>s.i==k?.[p.i]&&source(s.t))?k[p.i]:null};
const mayWire=p=>mine.includes(p)||!!p.open;
const snap=()=>{undo.push(state());if(undo.length>60)undo.shift()};
const save=()=>{if(host){if(mode=='edit')host.changed(mine);return}if(mode=='shop')mem.set('shop',mine);else{mem.set('m.'+key(L()),mine);if(base.some(p=>p.open))mem.set('w.'+key(L()),links())}mem.set('at',[mode,L().id])};
const left=t=>free()?99:(L().tray[t]||0)-mine.filter(p=>p.t==t).length;
function ui(){
 const r=!!sim,D=sel&&DEF[sel.t];$('run').textContent=r?'Stop':'Run';$('run').classList.toggle('on',r);
 $('tL').disabled=$('tR').disabled=r||!D?.rot;$('tF').disabled=r||!(D?.flip||sel?.t=='walrus');$('tC').disabled=r||!D?.chan||uses(sel.t)&&!sel.src;$('tD').disabled=r||!sel;$('tU').disabled=r||!undo.length;$('tX').disabled=r||!mine.length;$('tH').hidden=mode!='puzzle';$('tH').disabled=r;
 $('tC').textContent=D&&source(sel.t)?'Cable: '+WN[sel.c]:'Unplug';
 $('tray').innerHTML='';for(const t of free()?Object.keys(DEF):Object.keys(L().tray)){const n=left(t),b=document.createElement('button');b.className='tile';b.disabled=r||n<1;b.dataset.t=t;b.innerHTML='<canvas width="152" height="108"></canvas>'+DEF[t].n+(free()?'':`<b>${n}</b>`);const c=b.firstChild.getContext('2d'),k=Math.min(134/(DEF[t].w+6),92/(DEF[t].h+(t=='balloon'?50:8)),1.5);c.translate(76,t=='balloon'?38:54);c.scale(k,k);c.lineCap=c.lineJoin='round';put(c,P(t,0,0));$('tray').append(b)}
 $('tip').textContent=D?D.n+'. '+D.tip:r?'Watch it go. Press Stop to change things.':mode=='edit'?'Drag any part or goal onto the board. Yellow tags mark the parts players will place.':mode=='shop'?'Drag anything onto the board. There are no limits here. Join round sockets by dragging a cable between them.':'Drag a part onto the board, then press Run. Paler planks are yours to move. Round sockets take cables: drag from one to another.';
 $('lname').textContent=mode=='shop'?'Workshop':mode=='edit'?'':`${lv+1}. ${L().n}`;$('ltext').textContent=mode=='shop'?'Build whatever you like.':mode=='edit'?'':L().d;host?.ui({mode,sel,running:r})}
function stop(){sim=null;won=false;sparks=[];$('win').hidden=true;ui()}
function run(){wake();if(sim)return stop();if(drag)return;ghost=lead=null;sel=null;won=false;$('win').hidden=true;sim=new Sim(all(),mode=='edit'?host.pop():mode=='puzzle'&&L().pop);const dead=all().filter(p=>uses(p.t)&&!p.src);if(dead.length)toast(dead.length>1?dead.length+' parts are not plugged in':'The '+DEF[dead[0].t].n.toLowerCase()+' is not plugged in');ui()}
// read a saved machine: fresh ids, checked values, cables pointing at real sources
function load(raw){
 const a=(Array.isArray(raw)?raw:[]).filter(p=>p&&DEF[p.t]&&isFinite(p.x)&&isFinite(p.y)).slice(0,80),ids=new Map(),shop=free();
 const size=v=>v>0?Math.max(20,Math.min(W,+v)):undefined;
 const out=a.map(p=>{const q=P(p.t,+p.x,+p.y,{a:+p.a||0,f:p.f<0?-1:1,i:'m'+ ++seq,src:null});if(source(p.t))q.c=Math.max(1,Math.min(6,p.c|0));if((p.t=='plank'||p.t=='block')&&(p.w>0||p.h>0)){q.w=size(p.w);q.h=size(p.h)}if(mode=='edit'){q.fix=p.fix!==false;q.open=!!p.open}if(p.i!==undefined)ids.set(p.i,q);return q});
 a.forEach((p,k)=>{if(!uses(p.t))return;const q=out[k];
  if(p.i!==undefined){const s=ids.get(p.src);q.src=s?source(s.t)?s.i:null:!shop&&L().fixed.some(f=>f.i==p.src&&source(f.t))?p.src:null;return}
  // saved before sockets existed: colours stood for cables, and 0 meant self-powered
  const pool=[...fixed(),...out].filter(s=>source(s.t));let s=pool.find(s=>s.c==(p.c||3))||(!p.c&&!shop?pool.find(s=>s.t=='battery')||pool[0]:null);
  if(!s&&shop&&!p.c){const b=P('battery',0,550,{c:3,i:'m'+ ++seq});for(let x=910;x>20;x-=20){b.x=x;if(!clash(b,out)){out.push(s=b);break}}}
  q.src=s?s.i:null});
 return out}
function go(m,i=lv,parts,wired){mode=m;lv=i;sel=drag=ghost=cord=lead=null;$('toast').hidden=true;undo=[];base=m=='puzzle'?L().fixed.map(p=>({...p,src:p.open?null:p.src})):[];
 const ids=loaded=>{const old=Array.isArray(loaded)?loaded:[];mine=load(old);const kept=old.filter(okPart).slice(0,80);return k=>Object.fromEntries(Object.entries(k||{}).map(([f,s])=>{const n=kept.findIndex(p=>p.i==s);return[f,n<0?s:mine[n].i]}))};
 const relink=ids(parts||(host?[]:m=='shop'?mem.get('shop',null)||DEMO:mem.get('m.'+key(L()),[])));setLinks(relink(wired||(host||parts?{}:mem.get('w.'+key(LEVELS[lv]||{}),{}))));
 save();stop()}
const DEMO=/*DEMO*/[P('ball',100,60),P('plank',180,190,{a:20}),P('tramp',330,550),P('battery',900,550),P('fan',60,460),P('balloon',200,520),P('cactus',470,550),P('plank',620,300,{a:0}),P('domino',620,260),P('jack',800,550,{a:-15}),P('fish',800,60),P('walrus',620,530),P('bell',480,140)];/*ENDD*/
const fresh=(t,x,y)=>{const used=all().filter(p=>source(p.t)).map(p=>p.c),c=source(t)?[1,2,3,4,5,6].find(k=>!used.includes(k))||1:P(t,0,0).c;return P(t,x,y,{i:'m'+ ++seq,c})};
const lose=p=>{mine=mine.filter(q=>q!==p);for(const q of all())if(q.src==p.i)q.src=null};
const canJoin=(a,b)=>a!==b&&!!SOCK[b.t]&&uses(a.t)!=uses(b.t)&&mayWire(uses(a.t)?a:b);
const socketAt=(q,ok=()=>true)=>{let best=null,bd=Math.max(20,18*W/cv.clientWidth);for(const p of all())if(SOCK[p.t]&&ok(p)){const k=sock(p),d=Math.hypot(k.x-q.x,k.y-q.y);if(d<bd&&(cord||!mine.includes(p)||d<Math.hypot(p.x-q.x,p.y-q.y))){bd=d;best=p}}return best};
const pt=e=>{const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height}};
const sn=v=>Math.round(v/10)*10;
const under=q=>{const f=p=>{const D=DEF[p.t],a=D.rot?-p.a*RAD:0,dx=q.x-p.x,dy=q.y-p.y,x=dx*Math.cos(a)-dy*Math.sin(a),y=dx*Math.sin(a)+dy*Math.cos(a);return Math.abs(x)<(p.w||D.w)/2+8&&Math.abs(y)<(p.h||D.h)/2+10};return[...mine].reverse().find(f)};
function move(e){const q=pt(e);
 if(cord){if(Math.hypot(e.clientX-cord.sx,e.clientY-cord.sy)>5)cord.moved=true;cord.x=q.x;cord.y=q.y;cord.to=cord.moved?socketAt(q,p=>canJoin(cord.from,p)):null;return}
 if(!drag){if(e.target===cv)cv.style.cursor=sim?'':socketAt(q)?'crosshair':under(q)?'grab':'';return}if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>5)drag.moved=true;if(!drag.moved)return;drag.p.x=sn(q.x-drag.dx);drag.p.y=sn(q.y-drag.dy);drag.bad=clash(drag.p,all().filter(o=>o!==drag.p));drag.out=q.x<-10||q.y<-10||q.x>W+10||q.y>H+10}
function join(e){const c=cord;cord=null;if(e.type=='pointercancel')return;
 if(!c.moved){sel=mine.includes(c.from)?c.from:null;toast(uses(c.from.t)?'Drag this socket to a battery or button':'Drag this socket to a part that needs power')}
 else if(c.to){const u=uses(c.from.t)?c.from:c.to,s=u===c.from?c.to:c.from;if(u.src!=s.i){snap();u.src=s.i}play('click');sel=mine.includes(u)?u:null}
 else if(uses(c.from.t)&&c.from.src){snap();c.from.src=null;toast('Unplugged')}
 else toast(uses(c.from.t)?'Let go on a battery or button socket':'Let go on the socket of a part you placed');
 save();ui()}
function drop(e){if(cord)return join(e);if(!drag)return;const d=drag;drag=null;
 if(e.type=='pointercancel'){if(!d.fresh)Object.assign(d.p,d.from)}
 else if(d.fresh){if(!d.moved){const p=d.p;let hit=false;for(let y=300;y>60&&!hit;y-=40)for(let i=0;i<9&&!hit;i++){p.x=480+(i%2?1:-1)*Math.ceil(i/2)*90;p.y=y;hit=settle(p,all())}if(hit){snap();mine.push(p);sel=p}else toast('No room there')}
  else if(!d.out){if(d.bad||!settle(d.p,all()))toast(d.p.t=='domino'?'Dominoes need a flat spot':'No room there');else{snap();mine.push(d.p);sel=d.p;play('knock')}}}
 else if(d.moved){const now={x:d.p.x,y:d.p.y};Object.assign(d.p,d.from);if(d.out){snap();lose(d.p);sel=null}else if(d.bad||!settle(Object.assign(d.p,now),all().filter(p=>p!==d.p))){Object.assign(d.p,d.from);toast(d.p.t=='domino'?'Dominoes need a flat spot':'No room there')}else if((now.x=d.p.x,now.y=d.p.y,Object.assign(d.p,d.from),now.x)!=d.from.x||now.y!=d.from.y){snap();Object.assign(d.p,now);play('knock')}}
 save();ui()}
$('tray').onpointerdown=e=>{const b=e.target.closest('.tile');if(!b||b.disabled||sim)return;e.preventDefault();wake();ghost=lead=null;const q=pt(e);sel=null;drag={p:fresh(b.dataset.t,sn(q.x),sn(q.y)),fresh:true,dx:0,dy:0,sx:e.clientX,sy:e.clientY,out:true};if(b.hasPointerCapture?.(e.pointerId))b.releasePointerCapture(e.pointerId)};
$('tray').onclick=e=>{if(e.detail)return;const b=e.target.closest('.tile');if(b&&!sim){drag={p:fresh(b.dataset.t,480,300),fresh:true};drop(e)}};
cv.onpointerdown=e=>{if(sim||cord||drag)return;const q=pt(e),k=socketAt(q),p=under(q);
 if(k){e.preventDefault();wake();lead=null;if(uses(k.t)&&!mayWire(k))return toast('That cable came with the puzzle and stays put');cord={from:k,x:q.x,y:q.y,sx:e.clientX,sy:e.clientY,to:null};return}
 sel=p||null;if(p){wake();e.preventDefault();cv.focus({preventScroll:true});drag={p,dx:q.x-p.x,dy:q.y-p.y,sx:e.clientX,sy:e.clientY,from:{x:p.x,y:p.y}}}ui()};
addEventListener('pointermove',move);addEventListener('pointerup',drop);addEventListener('pointercancel',drop);
function change(o){if(!sel||sim)return;const was={...sel},before=state();Object.assign(sel,o);if(clash(sel,all().filter(p=>p!==sel))){Object.assign(sel,was);return toast('No room to do that')}undo.push(before);save();ui()}
const turn=s=>{const r=sel&&DEF[sel.t].rot;if(r)change({a:((sel.a+s*r)%360+540)%360-180})};
const flip=()=>sel&&(DEF[sel.t].flip||sel.t=='walrus')&&change({f:-sel.f});
const wire=()=>{if(!sel||!DEF[sel.t].chan)return;if(source(sel.t))change({c:sel.c%6+1});else if(sel.src)change({src:null})};
const nextSource=()=>{if(!sel||!uses(sel.t))return wire();const s=[null,...all().filter(p=>source(p.t)).map(p=>p.i)];change({src:s[(s.indexOf(sel.src||null)+1)%s.length]})};
const del=()=>{if(!sel||sim)return;snap();lose(sel);sel=null;save();ui()};
const back=()=>{if(!undo.length||sim)return;const[m,k]=JSON.parse(undo.pop());mine=m;setLinks(k);sel=null;save();ui()};
$('run').onclick=run;$('bAgain').onclick=()=>{stop();run()};$('tL').onclick=()=>turn(-1);$('tR').onclick=()=>turn(1);$('tF').onclick=flip;$('tC').onclick=wire;$('tD').onclick=del;$('tU').onclick=back;
$('tX').onclick=()=>{snap();for(const p of[...mine])lose(p);sel=null;save();ui()};
$('tH').onclick=()=>{const l=L(),used=[...mine],pair={};for(const f of base)pair[f.i]=f;ghost=lead=null;
 for(const s of l.sol){const i=used.findIndex(p=>p.t==s.t&&Math.hypot(p.x-s.x,p.y-s.y)<25&&p.a==s.a&&p.f==s.f);if(i<0){ghost=s;return toast(`Try a ${DEF[s.t].n.toLowerCase()} here`)}pair[s.i]=used.splice(i,1)[0]}
 const want=[...l.sol.filter(s=>s.src).map(s=>[s.i,s.src]),...Object.entries(l.links)];
 for(const[a,b]of want){const u=pair[a],s=pair[b];if(u&&s&&u.src!=s.i&&!(s.t=='battery'&&all().some(q=>q.i==u.src&&q.t=='battery'))){lead=[u,s];return toast(`Run a cable from the ${DEF[u.t].n.toLowerCase()} to the ${DEF[s.t].n.toLowerCase()}`)}}
 toast('Everything is in place. Press Run.')};
$('bNext').onclick=()=>{const n=LEVELS.findIndex((l,i)=>i>lv&&!done[l.id]);go('puzzle',n<0?(lv+1)%LEVELS.length:n)};
$('bShop').onclick=()=>go('shop');
$('bLevels').onclick=()=>{$('list').innerHTML=LEVELS.map((l,i)=>`<button data-i="${i}" class="${done[l.id]?'done':''}">${i+1}. ${esc(l.n)}<small>${done[l.id]?'Solved':esc(l.k)}</small></button>`).join('');$('dLevels').showModal()};
$('list').onclick=e=>{const b=e.target.closest('button');if(b){$('dLevels').close();go('puzzle',+b.dataset.i)}};
$('cLevels').onclick=()=>$('dLevels').close();$('cCode').onclick=()=>$('dCode').close();
$('bCode').onclick=()=>{stop();$('code').value=JSON.stringify(all().map(p=>[p.t,p.x,p.y,p.a,p.f,p.c,p.i,p.src||null,p.w,p.h]));$('dCode').showModal()};
$('codeCopy').onclick=()=>navigator.clipboard.writeText($('code').value).then(()=>$('codeCopy').textContent='Copied',()=>$('code').select());
$('codeLoad').onclick=()=>{try{const a=JSON.parse($('code').value).map(([t,x,y,a,f,c,i,src,w,h])=>({t,x,y,a,f,c,i,src,w,h}));$('dCode').close();go('shop',lv,a)}catch{$('code').focus();$('codeLoad').textContent='Not a valid code'; setTimeout(()=>$('codeLoad').textContent='Load',1800)}};
const snd=()=>{$('bSound').textContent=sound?'Sound on':'Sound off';$('bSound').setAttribute('aria-pressed',sound)};snd();$('bSound').onclick=()=>{sound=!sound;mem.set('sound',sound);snd();wake()};
addEventListener('keydown',e=>{if(document.querySelector('dialog[open]')||e.metaKey||e.altKey||e.target.matches?.('input,textarea,select'))return;const k=e.key.toLowerCase();if(e.ctrlKey){if(k=='z'){e.preventDefault();back()}return}
 const m={arrowleft:[-10,0],arrowright:[10,0],arrowup:[0,-10],arrowdown:[0,10]}[k];if(m&&sel&&!sim){e.preventDefault();return change({x:sel.x+m[0],y:sel.y+m[1]})}
 if(k==' '&&e.target.tagName!='BUTTON'){e.preventDefault();run()}else if(k=='q')turn(-1);else if(k=='e')turn(1);else if(k=='f')flip();else if(k=='c')nextSource();else if(k=='delete'||k=='backspace')del()});
const start=d=>{const a=mem.get('at',null),n=a?LEVELS.findIndex((l,i)=>l.id===a[1]||i===a[1]):-1,m=d?.id?LEVELS.findIndex(l=>l.id==d.id):-1;if(d?.mine&&(m>=0||d.mode=='shop'))go(d.mode,Math.max(0,m),d.mine,d.links);else if(n>=0)go(a[0]=='shop'?'shop':'puzzle',n);else go('puzzle',0);requestAnimationFrame(frame)};
const fail=(a,b)=>{$('lname').textContent=a;$('ltext').textContent=b};
if(typeof Matter=='undefined')fail('The parts did not arrive','The physics library could not load. Check your connection and reload.');
else if(host){host.board={edit:p=>go('edit',0,p),play:l=>{LEVELS=[l];go('puzzle',0)},stop,change,toast,get sel(){return sel},get mine(){return mine}};requestAnimationFrame(frame)}
else fetch('levels.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw 0;return r.json()}).then(j=>{LEVELS=readLevels(j);if(!LEVELS.length)throw 0;const h=window.claude?.hot;h?.snapshot?.(()=>({mode,id:L().id,mine,links:links()}));h?.ready?h.ready(start):start(h?.data)}).catch(()=>fail('The puzzles did not arrive','The level list could not load. Reload to try again.'));
window.__cw={go,run,get sim(){return sim},get mine(){return mine}};
}
