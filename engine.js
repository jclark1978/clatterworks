'use strict';
/* Parts and physics, shared by the game and the admin page. No drawing here. */
const W=960,H=600,FLOOR=580,RAD=Math.PI/180;
// rot: degrees per turn, flip: can face either way, chan: electric, has a socket. src on a part is the id of the battery or button it is cabled to; c is a source's cable colour
const DEF={
 plank:{n:'Plank',w:160,h:20,rot:5,tip:'A solid ramp or shelf. Turn it to any slope.'},
 tramp:{n:'Trampoline',w:100,h:20,rot:5,tip:'Bounces things away at full speed. Tilt it to aim.'},
 seesaw:{n:'Seesaw',w:200,h:80,flip:1,tip:'Drop something heavy on the high end to fling what sits on the low end.'},
 ball:{n:'Rubber ball',w:32,h:32,tip:'Light and bouncy.'},
 iron:{n:'Iron ball',w:36,h:36,tip:'Heavy. Hardly bounces, and magnets love it.'},
 balloon:{n:'Balloon',w:40,h:40,tip:'Floats up. Fans push it around easily.'},
 domino:{n:'Dominoes',w:122,h:60,tip:'Five in a row. Stand them on something flat.'},
 fan:{n:'Fan',w:40,h:60,flip:1,chan:1,tip:'Blows a steady breeze. Cable its socket to a battery or button.'},
 belt:{n:'Conveyor',w:160,h:20,flip:1,chan:1,tip:'Carries things along. Cable its socket to a battery or button.'},
 jack:{n:'Spring box',w:60,h:60,rot:15,chan:1,tip:'Punches anything on its lid. Cable its socket to a battery or button.'},
 magnet:{n:'Magnet',w:50,h:50,tip:'Needs no power. Pulls iron balls from a fair distance.'},
 battery:{n:'Battery',w:40,h:60,chan:1,tip:'Live from the start. Drag cables from its socket to the parts it should run.'},
 button:{n:'Button',w:40,h:20,rot:90,chan:1,tip:'Goes live when something touches it. Drag cables from its socket to the parts it should run.'},
 cactus:{n:'Cactus',w:40,h:60,tip:'Pops balloons.'},
 fish:{n:'Fish',w:44,h:20,tip:'Slippery. Barnaby would like it.'},
 walrus:{n:'Barnaby',w:120,h:100,tip:'A hungry walrus. Get a fish to him.'},
 bucket:{n:'Bucket',w:80,h:80,tip:'Catch a ball in it.'},
 bell:{n:'Bell',w:50,h:50,tip:'Hit it to ring it.'},
 lamp:{n:'Lamp',w:40,h:60,chan:1,tip:'Lights up when the battery or button it is cabled to goes live.'},
 block:{n:'Block',w:60,h:60,tip:'A heavy block that never moves.'}
};
const P=(t,x,y,o)=>({t,x,y,a:0,f:1,c:DEF[t].chan?1:0,...o});
const source=t=>t=='button'||t=='battery',uses=t=>!!DEF[t].chan&&!source(t);
// socket position on each electric part, before turning or flipping
const SOCK={fan:[-32,2],belt:[-94,0],jack:[43,12],lamp:[30,20],button:[32,3],battery:[32,6]};
function sock(p){const[x,y]=SOCK[p.t],a=p.a*RAD,u=x*(p.t=='fan'||p.t=='belt'?p.f:1);return{x:Math.max(12,Math.min(W-12,p.x+u*Math.cos(a)-y*Math.sin(a))),y:Math.max(12,p.y+u*Math.sin(a)+y*Math.cos(a))}}
// levels.json keeps only what differs from a part's defaults
let LEVELS=[];
const okPart=p=>p&&Object.hasOwn(DEF,p.t)&&isFinite(p.x)&&isFinite(p.y);
function readLevels(json){
 const out=(json&&Array.isArray(json.levels)?json.levels:[]).filter(l=>l&&l.id&&Array.isArray(l.fixed)).map(l=>({v:1,pop:false,links:{},...l,n:String(l.n||'Untitled'),k:String(l.k||''),d:String(l.d||''),
  tray:Object.fromEntries(Object.entries(l.tray||{}).filter(([t,c])=>Object.hasOwn(DEF,t)&&c>0)),
  fixed:l.fixed.filter(okPart).map(p=>P(p.t,p.x,p.y,p)),sol:(l.sol||[]).filter(okPart).map(p=>P(p.t,p.x,p.y,p))}));
 return out}

function shape(p){ // physics bodies for one part
 const B=Matter.Bodies,D=DEF[p.t],w=p.w||D.w,h=p.h||D.h,{x,y}=p,a=p.a*RAD,s={isStatic:true,friction:.4};
 switch(p.t){
 case'ball':return[B.circle(x,y,16,{restitution:.55,density:.001,friction:0,frictionStatic:0,frictionAir:.004})];
 case'iron':return[B.circle(x,y,18,{restitution:.05,density:.011,friction:0,frictionStatic:0,frictionAir:.004})];
 case'balloon':return[B.circle(x,y,20,{restitution:.2,density:.0003,friction:.01,frictionAir:.05})];
 case'fish':return[B.rectangle(x,y,44,20,{chamfer:{radius:8},friction:0,frictionStatic:0,density:.001,frictionAir:.004,restitution:.1})];
 case'domino':return[-56,-28,0,28,56].map(d=>B.rectangle(x+d,y,10,60,{density:.001,friction:.4,restitution:0}));
 case'seesaw':{const o={density:.0005},m=[B.rectangle(x,y-10,200,16,o),B.rectangle(x-96,y-24,8,14,o),B.rectangle(x+96,y-24,8,14,o)];
  const b=Matter.Body.create({parts:m,friction:.3});Matter.Body.setPosition(b,{x,y:y-10});Matter.Body.setAngle(b,SEE*p.f);return[b]}
 case'bucket':return[B.rectangle(x-35,y,10,80,s),B.rectangle(x+35,y,10,80,s),B.rectangle(x,y+35,60,10,s)];
 case'bell':return[B.circle(x,y,25,s)];
 case'walrus':return[B.rectangle(x,y+15,120,70,{...s,chamfer:{radius:18}}),B.circle(x-20*p.f,y-14,36,s)];
 }
 return[B.rectangle(x,y,w,h,{...s,angle:a})];
}
const FANK={balloon:.0018,ball:.0004,fish:.0003,domino:.0002,iron:.00005};
const SEE=17*RAD;

class Sim{
 constructor(parts,pop){
  const M=Matter;this.pop=pop;this.t=0;this.power={};this.ev=[];
  this.e=M.Engine.create({positionIterations:10,velocityIterations:8});
  const st={isStatic:true,friction:.4};
  M.Composite.add(this.e.world,[M.Bodies.rectangle(W/2,FLOOR+50,W+200,100,st),M.Bodies.rectangle(W/2,-50,W+200,100,st),M.Bodies.rectangle(-50,H/2,100,H+200,st),M.Bodies.rectangle(W+50,H/2,100,H+200,st)]);
  this.r=parts.map(p=>{
   const r={...p,p,b:shape(p),ok:false,at:-99};
   if(p.t=='bucket')r.b.push(M.Bodies.rectangle(p.x,p.y+14,44,30,{isStatic:true,isSensor:true,label:'in'}));
   for(const b of r.b){b.r=r;for(const q of b.parts)q.r=r}
   M.Composite.add(this.e.world,r.b);return r});
  for(const r of this.r)if(r.t=='battery')this.power[r.i]=true;
  this.dyn=this.r.flatMap(r=>r.b).filter(b=>!b.isStatic&&b.r.t!='seesaw');
  this.solid=this.r.flatMap(r=>r.b).filter(b=>b.isStatic&&!b.isSensor);
  this.goals=this.r.filter(r=>'walrus bucket bell lamp'.includes(r.t)||pop&&r.t=='balloon');
  M.Events.on(this.e,'collisionStart',e=>{for(const q of e.pairs){this.hit(q.bodyA,q.bodyB,q);this.hit(q.bodyB,q.bodyA,q)}});
  M.Events.on(this.e,'collisionActive',e=>{for(const q of e.pairs){this.touch(q.bodyA,q.bodyB,q);this.touch(q.bodyB,q.bodyA,q)}});
 }
 on(r){return !uses(r.t)||!!this.power[r.src]}
 say(k,b){this.ev.push([k,b.position.x,b.position.y])}
 hit(a,b,q){ // a: part being hit, b: thing hitting it
  const r=a.r,o=b.r,V=Matter.Vector,M=Matter.Body;
  if(!o||b.isStatic){return}
  if(!r||a.isStatic&&'plank block'.includes(r.t)){if(b.speed>3)this.say('knock',b);return}
  if(o.t=='seesaw')return;
  if(r.t=='seesaw'){if(b.velocity.y>5&&(o.t=='iron'||o.t=='ball'))r.arm={s:Math.sign(b.position.x-r.x),v:Math.min(17,b.speed*(o.t=='iron'?1:.5)),t:this.t};return}
  if(r.t=='belt'){if(b.velocity.y>1)M.setVelocity(b,{x:b.velocity.x*(this.on(r)?1:.4),y:b.velocity.y*.15});return} // belts soak up the bounce
  if(r.t=='tramp'){
   let n={x:Math.sin(r.a*RAD),y:-Math.cos(r.a*RAD)};if(V.dot(n,V.sub(b.position,a.position))<0)n=V.neg(n);
   const v=V.dot(b.velocity,n);if(v<-.5){M.setVelocity(b,V.add(b.velocity,V.mult(n,-v+Math.max(-v,6))));r.at=this.t;this.say('boing',b)}
  }else if(r.t=='button'){if(!r.ok){r.ok=true;this.power[r.i]=true;this.say('click',a)}}
  else if(r.t=='bell'){if(b.speed>1){if(!r.ok||this.t-r.at>20)this.say('ding',a);r.ok=true;r.at=this.t}}
  else if(r.t=='cactus'&&o.t=='balloon'&&!o.gone){o.gone=o.ok=true;o.at=this.t;this.say('pop',b);this.drop(b)}
  else if(r.t=='walrus'&&o.t=='fish'&&!o.gone){o.gone=true;r.ok=true;r.at=this.t;this.say('chomp',a);this.drop(b)}
  else if(r.t=='bucket'&&a.isSensor&&(o.t=='ball'||o.t=='iron')){if(!r.ok)this.say('ding',a);r.ok=true}
  else if(r.t=='domino'&&b.speed>.8)this.say('tick',b);
 }
 touch(a,b){const r=a.r;
  if(r&&r.t=='belt'&&!b.isStatic&&b.r&&b.position.y<a.position.y){
   const M=Matter.Body;M.setVelocity(b,{x:b.velocity.x+((this.on(r)?r.f*3.2:0)-b.velocity.x)*.15,y:b.velocity.y})}
 }
 drop(b){(this.trash||(this.trash=[])).push(b)}
 step(){
  const M=Matter.Body,V=Matter.Vector;this.t++;
  for(const b of this.dyn)if(b.r.t=='balloon')b.force.y-=b.mass*.00135;
  for(const r of this.r){
   if(r.t=='seesaw'){const b=r.b[0];M.setPosition(b,{x:r.x,y:r.y-10});M.setVelocity(b,{x:0,y:0});
    if(Math.abs(b.angle)>SEE){const s=Math.sign(b.angle);const w=b.angularVelocity;M.setAngle(b,SEE*s);M.setAngularVelocity(b,w*s>0?0:w);
     if(r.arm&&r.arm.s==s){ // the heavy end just landed: throw whatever rode up on the other end
      if(this.t-r.arm.t<40)for(const q of this.dyn){const dx=(q.position.x-r.x)*-s,up=r.y-10-q.position.y;if(!q.r.gone&&q.r.t!='iron'&&dx>25&&dx<125&&up>0&&up<90){M.setVelocity(q,{x:s*r.arm.v*.32,y:-r.arm.v*.95});M.setAngularVelocity(q,s*.06);this.say('boing',q)}}
      r.arm=null}}}
   if(!'fan magnet jack lamp'.includes(r.t)||!this.on(r))continue;
   if(r.t=='lamp'){if(!r.ok){r.ok=true;this.say('ding',r.b[0])}continue}
   for(const b of this.dyn){if(b.r.gone)continue;const d=V.sub(b.position,r);
    if(r.t=='fan'){const k=d.x*r.f;if(k>10&&k<300&&Math.abs(d.y)<40&&!this.solid.some(s=>s.r!==r&&Matter.Query.ray([s],{x:r.x+22*r.f,y:b.position.y},b.position,2).length))
      b.force.x+=r.f*b.mass*FANK[b.r.t]*(1-k/300)}
    else if(r.t=='magnet'){const l=V.magnitude(d);if(b.r.t=='iron'&&l<220&&l>20)b.force.x-=d.x/l*b.mass*.0014*(1-l/260),b.force.y-=d.y/l*b.mass*.0014*(1-l/260)}
    else if(r.t=='jack'&&(this.t-r.at>45||this.t-r.at<3)){const n={x:Math.sin(r.a*RAD),y:-Math.cos(r.a*RAD)},u=V.dot(d,n),s=Math.abs(d.x*n.y-d.y*n.x);
      if(u>20&&u<66&&s<34){M.setVelocity(b,V.mult(n,18));if(this.t-r.at>45){r.at=this.t;this.say('boing',b)}}}
   }
  }
  Matter.Engine.update(this.e,1000/60);
  if(this.trash){for(const b of this.trash){Matter.Composite.remove(this.e.world,b);this.dyn=this.dyn.filter(d=>d!==b)}this.trash=null}
 }
 get won(){return this.goals.length>0&&this.goals.every(g=>g.ok)}
}
function clash(p,others){ // is there room for this part?
 const A=shape(p);const lim=A.some(b=>b.bounds.min.x<-4||b.bounds.max.x>W+4||b.bounds.min.y<-4||b.bounds.max.y>FLOOR+4);
 return lim||others.some(o=>shape(o).some(b=>A.some(a=>{const c=Matter.Collision.collides(a,b);return c&&c.depth>3})));
}
function settle(p,others){ // dominoes drop to the surface below and need footing under all five
 if(p.t!='domino')return !clash(p,others);
 if(clash(p,others))return false;
 while(p.y<FLOOR-30){p.y+=10;if(clash(p,others)){p.y-=10;break}}
 const b=others.flatMap(shape);
 return p.y>=FLOOR-30||[-56,-28,0,28,56].every(d=>Matter.Query.point(b,{x:p.x+d,y:p.y+33}).length);
}
