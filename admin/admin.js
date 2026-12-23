'use strict';
/* Level builder. Runs the game's own board (game.js) in "edit" mode and saves levels.json to GitHub. */
{
const REPO='jclark1978/clatterworks',BRANCH='main',FILE='levels.json',API='https://api.github.com/repos/'+REPO;
const $=i=>document.getElementById(i),el=(t,s,o={})=>Object.assign(document.createElement(t),{textContent:s},o);
const store={get(k,d){try{return JSON.parse(localStorage.getItem('clatter.admin.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('clatter.admin.'+k,JSON.stringify(v))}catch{}}};
const GOAL={walrus:['Feed Barnaby','Feed Barnaby'],bell:['Ring the bell','Ring every bell'],lamp:['Light the lamp','Light every lamp'],bucket:['Fill the bucket','Fill every bucket']};
const SIZED={plank:['w'],block:['w','h']};
// live: levels in the game now. drafts: my unpublished work, by level id. A draft keeps every part in one list; fix marks the permanent ones
let live=[],order=[],drafts=store.get('drafts',{}),cur=null,board,mode='edit',ready=false,preview=false,busy=false,selKey='';
let token='';try{token=sessionStorage.getItem('clatter.admin.token')||localStorage.getItem('clatter.admin.token')||''}catch{}
const secure=location.protocol=='https:'||['localhost','127.0.0.1'].includes(location.hostname);
const clone=o=>JSON.parse(JSON.stringify(o)),newId=()=>'L'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const isGoal=(p,d=cur)=>!!GOAL[p.t]||d.pop&&p.t=='balloon';

/* ---- draft <-> level ---- */
function fromLevel(l){
 const parts=[...l.fixed.map(p=>({...clone(p),fix:true,src:p.open?l.links?.[p.i]||null:p.src||null})),...l.sol.map(p=>({...clone(p),fix:false,open:false}))],extra={};
 for(const[t,n]of Object.entries(l.tray)){const k=n-l.sol.filter(p=>p.t==t).length;if(k>0)extra[t]=k}
 return{id:l.id,v:l.v,n:l.n,k:l.k,d:l.d,pop:!!l.pop,parts,extra}}
function toLevel(d){
 const F=d.parts.filter(p=>p.fix),S=d.parts.filter(p=>!p.fix),id=new Map();F.forEach((p,k)=>id.set(p.i,'f'+k));S.forEach((p,k)=>id.set(p.i,'s'+k));
 const links={},slim=p=>{const o={i:id.get(p.i),t:p.t,x:p.x,y:p.y};if(p.a)o.a=p.a;if(p.f<0)o.f=-1;if(source(p.t)&&p.c!=1)o.c=p.c;if(p.fix&&SIZED[p.t]){if(p.w)o.w=p.w;if(p.h)o.h=p.h}
  if(uses(p.t)){const s=id.get(p.src);if(p.fix&&(p.open||s?.[0]=='s')){o.open=true;if(s)links[o.i]=s}else if(s)o.src=s}return o};
 const fixed=F.map(slim),sol=S.map(slim),tray={};for(const p of sol)tray[p.t]=(tray[p.t]||0)+1;for(const[t,n]of Object.entries(d.extra))if(n>0)tray[t]=(tray[t]||0)+n;
 const out={id:d.id,v:d.v||1,n:d.n.trim(),k:d.k.trim()||autoGoal(d),d:d.d.trim()};if(d.pop)out.pop=true;Object.assign(out,{tray,fixed,sol});if(Object.keys(links).length)out.links=links;return out}
const goalList=d=>{const c={};for(const p of d.parts)if(isGoal(p,d))c[p.t]=(c[p.t]||0)+1;return Object.entries(c).map(([t,n])=>t=='balloon'?n>1?'Pop every balloon':'Pop the balloon':GOAL[t][n>1?1:0])};
const autoGoal=d=>{const g=goalList(d);return g.length>2?'Everything at once':g.join(', ').replace(/, (\w)/,(m,c)=>' and '+c.toLowerCase())};
const sig=d=>{const{v,...l}=toLevel(d);return JSON.stringify(l)};
const changed=id=>{const l=live.find(l=>l.id==id);return!l||!!drafts[id]&&sig(drafts[id])!=sig(fromLevel(l))};

/* ---- saving drafts and moving between levels ---- */
function keep(){if(!cur)return;if(live.some(l=>l.id==cur.id)&&!changedDraft())delete drafts[cur.id];else drafts[cur.id]=cur;store.set('drafts',drafts);store.set('last',cur.id)}
const changedDraft=()=>sig(cur)!=sig(fromLevel(live.find(l=>l.id==cur.id)));
function open(d){preview=false;cur=clone(d);$('report').replaceChildren();$('fName').value=cur.n;$('fText').value=cur.d;$('fGoal').value=cur.k;$('fPop').checked=cur.pop;
 ready=false;board.edit(cur.parts);cur.parts=board.mine;ready=true;selKey='';keep();render()}
const openId=id=>{const l=live.find(l=>l.id==id);if(drafts[id])open(drafts[id]);else if(l)open(fromLevel(l))};
const blank=(parts=[],n='')=>open({id:newId(),v:1,n,k:'',d:'',pop:false,parts,extra:{}});
function touch(){keep();$('report').replaceChildren();render()}

/* ---- screen ---- */
const ids=()=>[...order.filter(id=>live.some(l=>l.id==id)),...Object.keys(drafts).filter(id=>!live.some(l=>l.id==id))];
function render(){
 if(!cur)return;
 const L=$('levels');L.replaceChildren();ids().forEach((id,i)=>{const l=live.find(l=>l.id==id),d=id==cur.id?cur:drafts[id],b=el('button',(l?i+1+'. ':'')+((d||l).n||'Untitled'));b.dataset.id=id;b.setAttribute('aria-current',id==cur.id);b.append(el('small',!l?'Draft, not in the game':changed(id)?'In the game, with unpublished changes':'In the game'));L.append(b)});
 const isLive=live.some(l=>l.id==cur.id),k=order.indexOf(cur.id);
 $('bOrder').hidden=order.join('\n')==live.map(l=>l.id).join('\n');$('bUp').disabled=!isLive||k<1;$('bDown').disabled=!isLive||k==order.length-1;$('bGone').hidden=!isLive;$('bDrop').textContent=isLive?'Discard changes':'Delete draft';$('bDrop').disabled=isLive&&!changed(cur.id);
 $('bGit').textContent=token?'GitHub connected':'Connect GitHub';$('bPublish').textContent=busy?'Publishing':isLive?'Publish changes':'Publish level';$('bPublish').disabled=busy;
 $('fields').hidden=preview;$('preview').hidden=!preview;for(const i of['inspect','cols','ship'])$(i).hidden=preview;
 $('fGoal').placeholder=autoGoal(cur)||'Filled in from your goals';
 const g=goalList(cur);$('goals').replaceChildren(...(g.length?g:['None yet. Add Barnaby, a bell, a lamp or a bucket, or tick the balloon box.']).map(s=>el('li',s)));
 const box=$('counts');box.replaceChildren();const placed={};for(const p of cur.parts)if(!p.fix)placed[p.t]=(placed[p.t]||0)+1;
 for(const t of Object.keys(DEF)){const m=placed[t]||0,n=m+(cur.extra[t]||0);if(!n)continue;const r=el('div','',{className:'count'}),a=el('button','−'),b=el('button','+');a.disabled=n<=m;a.dataset.t=b.dataset.t=t;a.dataset.by=-1;b.dataset.by=1;a.setAttribute('aria-label','Fewer: '+DEF[t].n);b.setAttribute('aria-label','More: '+DEF[t].n);r.append(el('span',DEF[t].n),a,el('output',n),b);box.append(r)}
 $('drawerNote').textContent=box.children.length?'Movable parts on your board are already counted.':'Empty. Select a part on the board and make it movable, or add one below.';
 $('fAdd').replaceChildren(el('option','Choose a part',{value:''}),...Object.keys(DEF).filter(t=>!GOAL[t]).map(t=>el('option',DEF[t].n,{value:t})));
 inspect()}
function inspect(){
 const s=board.sel,k=s?JSON.stringify(s):'';if(k==selKey&&$('inspect').childNodes.length)return;selKey=k;const I=$('inspect');
 if(!s){I.replaceChildren(el('p','Build the whole working machine, then select each part to make it permanent or movable. Movable parts get a yellow tag and start in the player\'s drawer.'));return}
 const seg=(a,on,fn,off)=>{const d=el('div','',{className:'seg'});a.forEach((n,i)=>{const b=el('button',n,{disabled:!!off});b.setAttribute('aria-pressed',i==on);b.onclick=()=>fn(i);d.append(b)});return d};
 const out=[el('b',DEF[s.t].n),seg(['Permanent','Movable'],s.fix?0:1,i=>setFix(s,!i),isGoal(s))];
 if(isGoal(s))out.push(el('p','Goals are always permanent.'));
 if(s.fix)for(const a of SIZED[s.t]||[]){const n=el('input','',{type:'number',id:'size-'+a,min:20,max:a=='w'?960:580,step:20,value:s[a]||DEF[s.t][a]});n.onchange=()=>{const v=Math.max(20,Math.min(+n.max,Math.round(n.value/10)*10||20));selKey='';board.change({[a]:v});inspect()};const l=el('label',a=='w'?s.t=='plank'?'Length':'Width':'Height');l.append(n);out.push(l)}
 if(s.fix&&uses(s.t)){const src=cur.parts.find(p=>p.i==s.src),must=src&&!src.fix;out.push(seg(['Cable comes fitted','Player connects cable'],s.open||must?1:0,i=>{board.change({open:!!i})},must));if(must)out.push(el('p','Its power source is movable, so the player has to connect it.'));else if(!src)out.push(el('p','Not plugged in yet.'))}
 I.replaceChildren(...out)}
function setFix(s,fix){if(s.fix==fix)return;const o={fix};if(!fix&&(s.w||s.h)){o.w=o.h=undefined;board.toast('Movable '+DEF[s.t].n.toLowerCase()+'s use the standard size')}board.change(o)}

/* ---- checks: run the real physics without drawing ---- */
const wait=()=>new Promise(r=>setTimeout(r));
function solves(l,sol,useLinks=true,ticks=1200){
 const have=new Set([...l.fixed,...sol].map(p=>p.i)),wire=p=>p.src&&!have.has(p.src)?{...p,src:null}:p;
 const s=new Sim([...l.fixed.map(p=>wire({...p,src:p.open?useLinks&&l.links[p.i]||null:p.src})),...sol.map(wire)],l.pop);for(let i=0;i<ticks;i++){s.step();if(s.won)return i+1}return 0}
async function check(){
 const d=cur,raw=toLevel(d),l=readLevels({levels:[raw]})[0],bad=[],warn=[],info=[],R=$('report');R.replaceChildren(el('li','Checking'));await wait();
 const name=p=>DEF[p.t].n.toLowerCase();
 if(!raw.n)bad.push('Give the level a name.');
 if([...live,...Object.values(drafts)].some(x=>x.id!=d.id&&x.n.trim().toLowerCase()==raw.n.toLowerCase()&&raw.n))warn.push('Another level has the same name.');
 if(!raw.d)warn.push('There are no instructions for the player.');
 if(!goalList(d).length)bad.push('Add at least one goal.');
 for(const p of d.parts)if(uses(p.t)&&!d.parts.some(s=>s.i==p.src))(p.t=='lamp'?bad:warn).push(`A ${name(p)} is not plugged in.`);
 if(!Object.keys(raw.tray).length&&!Object.keys(raw.links||{}).length&&!l.fixed.some(p=>p.open))bad.push('The player has nothing to do. Make at least one part movable.');
 if(!bad.length){
  if(solves(l,[],false))bad.push('The level solves itself before the player does anything.');await wait();
  const t=solves(l,l.sol);
  if(!t)bad.push('Your machine does not reach every goal within 20 seconds. Press Run to see where it stops.');
  else if(!bad.length){info.push(`Solved in ${(t/60).toFixed(1)} seconds.`);
   for(const p of l.sol){await wait();if(solves(l,l.sol.filter(q=>q!==p)))warn.push(`It can be solved without the ${name(p)}.`)}
   for(const f of Object.keys(l.links)){await wait();const q={...l,links:{...l.links,[f]:null}};if(solves(q,l.sol))warn.push(`It can be solved without connecting the ${name(l.fixed.find(p=>p.i==f))}.`)}
   const loose=l.fixed.filter(p=>p.open),easy=loose.length&&l.fixed.find(b=>source(b.t)&&!loose.every(p=>l.links[p.i]==b.i)&&solves({...l,links:Object.fromEntries(loose.map(p=>[p.i,b.i]))},[]));
   if(easy)warn.push(`Shortcut: a player can win just by cabling to the ${name(easy)}, without placing any parts.`);
   let hit=0,n=0,r=7;const rnd=()=>(r=r*16807%2147483647)/2147483647;
   if(l.sol.length)for(let k=0;k<20&&n<8;k++){await wait();const s=l.sol.map(p=>({...p,x:p.x+Math.round(rnd()*2-1)*10,y:p.y+(p.t=='domino'?0:Math.round(rnd()*2-1)*10)}));if(s.some((p,i)=>clash(p,[...l.fixed,...s.filter((_,j)=>j!=i)])))continue;n++;if(solves(l,s))hit++}
   if(n)(hit<n/2?warn:info).push(hit<n/2?`Fussy: it still worked in only ${hit} of ${n} tries with parts nudged slightly.`:`Forgiving: it still worked in ${hit} of ${n} tries with parts nudged slightly.`)}}
 if(cur!==d)return null;
 R.replaceChildren(...bad.map(s=>el('li','Fix: '+s,{className:'bad'})),...warn.map(s=>el('li','Worth a look: '+s)),...info.map(s=>el('li',s)));if(!bad.length)R.prepend(el('li','Ready to publish',{className:'good'}));
 return bad.length?null:raw}

/* ---- GitHub ---- */
const b64=s=>{let o='';for(const b of new TextEncoder().encode(s))o+=String.fromCharCode(b);return btoa(o)},un64=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));
async function gh(path,o={}){
 let r;try{r=await fetch(API+path,{cache:'no-store',...o,headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(token?{Authorization:'Bearer '+token}:{})}})}catch{throw Error('Could not reach GitHub. Check your connection and try again.')}
 if(r.ok)return r.json();const e=Error({401:'GitHub did not accept the token. It may be wrong or expired.',403:'The token cannot do that. It needs Contents set to Read and write for '+REPO+'.',404:'The token cannot see '+REPO+'. Check its repository access.'}[r.status]||'GitHub answered with error '+r.status+'.');e.status=r.status;throw e}
async function remote(){const f=await gh('/contents/'+FILE+'?ref='+BRANCH),j=JSON.parse(un64(f.content));if(!Array.isArray(j.levels))throw Error('levels.json on GitHub is not in the expected form, so nothing was changed.');return{sha:f.sha,json:j}}
const print=j=>'{"levels":[\n'+j.levels.map(l=>' {'+Object.entries(l).map(([k,v])=>JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n  ')+'}').join(',\n')+'\n]}\n';
// always change the newest copy, so a save from another browser is never overwritten
async function commit(message,edit){for(let k=0;;k++){const{sha,json}=await remote();edit(json);if(!json.levels.length)throw Error('The game needs at least one level.');
 try{await gh('/contents/'+FILE,{method:'PUT',body:JSON.stringify({message,sha,branch:BRANCH,content:b64(print(json))})});setLive(json);return}catch(e){if(!k&&(e.status==409||e.status==422))continue;throw e}}}
function setLive(json){live=readLevels(json);order=live.map(l=>l.id)}
async function send(message,edit,done){if(busy)return;if(!token){$('dGit').showModal();gitView();return}busy=true;render();try{await commit(message,edit);done()}catch(e){$('report').replaceChildren(el('li',e.message,{className:'bad'}))}busy=false;render()}
const told=s=>$('report').replaceChildren(el('li',s,{className:'good'}));
async function publish(){const lv=await check();if(!lv)return;const id=cur.id;
 await send((live.some(l=>l.id==id)?'Update level: ':'Add level: ')+lv.n,j=>{const i=j.levels.findIndex(l=>l.id==id);if(i<0)j.levels.push({...lv,v:1});else j.levels[i]={...lv,v:(+j.levels[i].v||1)+1}},
  ()=>{delete drafts[id];store.set('drafts',drafts);const l=live.find(l=>l.id==id);if(cur.id==id)cur.v=l.v;keep();told('Published. It will be in the game in about a minute.')})}
function gitView(){const on=!!token;$('repoName').textContent=REPO.split('/')[1];$('gitForm').hidden=on;$('gitSave').hidden=on;$('gitForget').hidden=!on;$('gitSave').disabled=!secure;$('fToken').disabled=!secure;
 $('gitMsg').textContent=on?'Connected to '+REPO+'. Anyone using this browser can publish until you forget the token.':secure?'The token stays in this browser and is only ever sent to GitHub.':'This page is not on HTTPS yet, so a token could be intercepted. Connecting is off until the address starts with https://.'}

/* ---- buttons ---- */
const ask=(h,t,y)=>new Promise(r=>{$('askHead').textContent=h;$('askText').textContent=t;$('askYes').textContent=y;const D=$('dAsk');D.returnValue='';D.onclose=()=>r(D.returnValue=='yes');D.showModal()});
function read(text){ // a level code from here, or a machine code from the Workshop
 const j=JSON.parse(text);if(Array.isArray(j)){const parts=j.map(([t,x,y,a,f,c,i,src,w,h],k)=>({t,x,y,a,f,c,i:i??'x'+k,src,w,h}));if(!parts.length||!parts.every(okPart))throw 0;return blank(parts,'')}
 const l=readLevels({levels:[j]})[0];if(!l)throw 0;open({...fromLevel(l),id:newId(),v:1})}
function bind(){
 $('levels').onclick=e=>{const b=e.target.closest('button');if(b&&b.dataset.id!=cur.id)openId(b.dataset.id);else if(b&&preview)openId(cur.id)};
 $('bNew').onclick=()=>$('dNew').showModal();$('cNew').onclick=()=>$('dNew').close();$('nBlank').onclick=()=>{$('dNew').close();blank()};
 $('nShop').onclick=()=>{let p=null;try{p=JSON.parse(localStorage.getItem('clatter.shop'))}catch{}$('dNew').close();if(Array.isArray(p)&&p.length)blank(p);else board.toast('No Workshop machine is saved in this browser')};
 const share=()=>{$('share').value='';$('shareMsg').textContent='';$('dShare').showModal()};$('nCode').onclick=()=>{$('dNew').close();share()};
 $('bShare').onclick=()=>{share();$('share').value=JSON.stringify(toLevel(cur))};$('cShare').onclick=()=>$('dShare').close();
 $('shareCopy').onclick=()=>navigator.clipboard.writeText($('share').value).then(()=>$('shareMsg').textContent='Copied',()=>$('share').select());
 $('shareLoad').onclick=()=>{try{read($('share').value);$('dShare').close()}catch{$('shareMsg').textContent='That is not a level code or a machine code.'}};
 for(const[i,k]of[['fName','n'],['fText','d'],['fGoal','k']])$(i).oninput=()=>{cur[k]=$(i).value;touch()};
 $('fPop').onchange=()=>{cur.pop=$('fPop').checked;if(cur.pop)for(const p of cur.parts)if(p.t=='balloon')p.fix=true;selKey='';touch()};
 $('counts').onclick=e=>{const b=e.target.closest('button');if(!b)return;const t=b.dataset.t;cur.extra[t]=Math.min(9,(cur.extra[t]||0)+ +b.dataset.by);if(cur.extra[t]<1)delete cur.extra[t];touch()};
 $('fAdd').onchange=()=>{const t=$('fAdd').value;if(t){cur.extra[t]=(cur.extra[t]||0)+1;touch()}};
 $('bCheck').onclick=check;$('bPublish').onclick=publish;
 $('bPlay').onclick=()=>{const l=readLevels({levels:[toLevel(cur)]})[0];preview=true;board.play(l);render();$('stage').scrollIntoView({block:'nearest'})};
 $('bBack').onclick=()=>open(cur);
 const shift=n=>{const i=order.indexOf(cur.id);order.splice(i,1);order.splice(i+n,0,cur.id);render()};$('bUp').onclick=()=>shift(-1);$('bDown').onclick=()=>shift(1);
 $('bOrder').onclick=()=>{const want=[...order];send('Reorder levels',j=>{const at=l=>{const i=want.indexOf(l.id);return i<0?1e6:i};j.levels.sort((a,b)=>at(a)-at(b))},()=>told('New order published. It will be in the game in about a minute.'))};
 $('bCopy').onclick=()=>open({...clone(cur),id:newId(),v:1,n:(cur.n||'Untitled')+' copy'});
 $('bDrop').onclick=async()=>{const l=live.find(l=>l.id==cur.id);if(!await ask(l?'Discard changes?':'Delete this draft?',l?'The level goes back to the version in the game.':'It is only saved in this browser, so it cannot be recovered.',l?'Discard changes':'Delete draft'))return;delete drafts[cur.id];store.set('drafts',drafts);l?open(fromLevel(l)):next()};
 $('bGone').onclick=async()=>{const id=cur.id,n=cur.n;if(!await ask('Remove from the game?',`Players will no longer see "${n}". It stays here as a draft, and in the repo's history.`,'Remove'))return;const d=clone(cur);send('Remove level: '+n,j=>{j.levels=j.levels.filter(l=>l.id!=id)},()=>{drafts[id]=d;store.set('drafts',drafts);told('Removed. The game will update in about a minute.')})};
 $('bGit').onclick=()=>{gitView();$('dGit').showModal()};$('cGit').onclick=()=>$('dGit').close();
 $('gitSave').onclick=async()=>{const t=$('fToken').value.trim();if(!t||!secure)return;const was=token;token=t;$('gitMsg').textContent='Checking';try{const r=await remote();try{($('fKeep').checked?localStorage:sessionStorage).setItem('clatter.admin.token',t)}catch{}setLive(r.json);$('fToken').value='';gitView()}catch(e){token=was;$('gitMsg').textContent=e.message}render()};
 $('gitForget').onclick=()=>{token='';try{localStorage.removeItem('clatter.admin.token');sessionStorage.removeItem('clatter.admin.token')}catch{}gitView();render()};
 $('askYes').onclick=()=>$('dAsk').close('yes');$('askNo').onclick=()=>$('dAsk').close('');
 addEventListener('beforeunload',keep)}
const next=()=>{const i=ids();i.length?openId(i[0]):blank()};

window.CW_HOST={
 pop:()=>cur.pop,
 // the board calls this after every edit
 changed(mine){if(!ready||preview)return;const had=cur.parts;cur.parts=mine;let fix=false;for(const p of mine)if(p.fix===undefined||isGoal(p)&&!p.fix){p.fix=true;fix=true}keep();$('report').replaceChildren()},
 ui(s){if(ready)render()}
};
async function boot(){
 board=window.CW_HOST.board;if(!board){$('note').hidden=false;$('note').textContent='The board could not load. Reload the page.';return}
 bind();if(!secure){$('note').hidden=false;$('note').textContent='This page is not on HTTPS yet. You can build and test levels, but publishing is off, and drafts saved here will not carry over to the https:// address.'}
 let fail='';try{if(token)try{setLive((await remote()).json)}catch(e){fail=e.message}if(!live.length){const r=await fetch('../'+FILE,{cache:'no-cache'});if(!r.ok)throw 0;setLive(await r.json())}}catch{fail='The current levels could not load. Reload before publishing.'}
 if(fail){$('note').hidden=false;$('note').textContent=fail}
 const last=store.get('last',null);if(ids().includes(last))openId(last);else next()}
addEventListener('DOMContentLoaded',boot);
}
