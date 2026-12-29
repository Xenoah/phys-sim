'use strict';
(()=>{
const $=id=>document.getElementById(id), all=q=>[...document.querySelectorAll(q)];
const base={viewForce:true,viewShock:true,viewRope:true,viewSound:true,armForce:134,testSpeed:1.5,mass:75,length:1.95,diameter:1.2,thickness:30,slowdown:'1000',spatial:true,temp:-3,echo:78,tail:110,crowd:false,crowdVol:45,toneMode:'size',root:74,beat:.8,chord:'minor',sense:1.5,reverse:false,vol:72,vibration:true,snow:true};
const names={joya:'除夜の鐘',free:'自由撞き',lab:'物理実験',compare:'聴き比べ',arcade:'ドパガキ'};
const key='yukiyo.bonsho.2',cfg={...base},counts={joya:0,free:0,lab:0};
let mode='joya',mute=false,autoTimer=0;
try{
  const saved=JSON.parse(localStorage.getItem(key));
  if(saved){
    if(Object.hasOwn(names,saved.mode))mode=saved.mode;
    for(const k of Object.keys(cfg))if(typeof saved.cfg[k]===typeof base[k])cfg[k]=saved.cfg[k];
    if(!saved.cfg.toneMode&&['root','beat','tail'].some(k=>cfg[k]!==base[k]))cfg.toneMode='frequency';
    for(const k in counts)if(Number.isSafeInteger(saved.counts?.[k]))counts[k]=Math.max(0,saved.counts[k])
  }
}catch{}
if(cfg.vol===0)cfg.vol=base.vol;
const save=()=>{try{localStorage.setItem(key,JSON.stringify({cfg,counts,mode}))}catch{}};
const world=new Pavilion($('scene')),b=new Pendulum(),hand=new Hand(),audio=new Foundry();
const vibrates=typeof navigator.vibrate==='function',sec=()=>performance.now()/1000;
let input=0,press=null,sensor='off',timer=0,waves=[],buzzAt=0,act=0,block=0,used=false,lastBuzz=0,motorUntil=0;
let last=sec(),clock=0,lastLabel=0,hintState='',ending=false;
const soundOptions=()=>({echo:cfg.echo,spatial:cfg.spatial,temp:cfg.temp});
function crowd(){audio.ambience(cfg.crowd?cfg.crowdVol:0,()=>{cfg.crowd=false;sync();save();$('crowdVolOut').textContent='読み込み失敗'})}
const special=()=>mode==='compare'||mode==='arcade';
const done=()=>mode==='joya'&&counts.joya>=108;
function toast(msg,duration=2850){
  clearTimeout(timer);$('flash').textContent=msg;$('flash').classList.add('show');
  timer=setTimeout(()=>$('flash').classList.remove('show'),duration)
}
function enable(){
  if(!audio.enable()&&!used)toast('このブラウザでは音声を開始できません。');
  if(!used)crowd();used=true;
}
function vibrate(ms){
  if(!vibrates||!cfg.vibration&&ms||document.hidden&&ms)return false;
  try{const ok=navigator.vibrate(ms);if(ok)motorUntil=performance.now()+(ms?ms+22:0);return ok}catch{return false}
}
function hush(){vibrate(0);buzzAt=0;lastBuzz=0}
function rumble(now){
  if(!cfg.vibration||!vibrates||now<buzzAt||document.hidden||!used)return;
  if(b.handForce>7){
    vibrate(Math.round(9+17*clamp(b.handForce/80)));buzzAt=now+.095;return
  }
  if(b.holding){
    vibrate(Math.round(6+11*clamp(b.tension/365)));buzzAt=now+.56;return
  }
  if(b.tension>14){
    const f=clamp(b.tension/146);
    if(now-lastBuzz>.055){vibrate(Math.round(8+33*f));lastBuzz=now}
    buzzAt=now+.15-.073*f;return
  }
  let amp=0;
  for(const w of waves){
    const age=now-w.time;
    if(age<Math.min(52,w.tail))amp+=w.strength*resonance(age,w.beat,w.tail);
  }
  if(amp<.048)return;
  const v=clamp(amp);
  vibrate(Math.round(7+v*54));
  buzzAt=now+.32-.219*v;
}
function count(){
  $('number').textContent=counts[mode]??0;
  $('target').hidden=mode!=='joya';
  $('lab').hidden=mode!=='lab';
  $('game').dataset.active=mode;
  $('comparePanel').hidden=mode!=='compare';
  $('arcadePanel').hidden=mode!=='arcade';
  document.querySelector('#game > footer').hidden=special();
  for(const el of all('[data-mode]')){
    const selected=el.dataset.mode===mode;
    el.classList.toggle('selected',selected);
    el.setAttribute('aria-pressed',String(selected))
  }
}
function enterMode(){
  if(mode==='compare')BellCompare.enter({audio,cfg,enable,muted:()=>mute||cfg.vol===0});
  if(mode==='arcade')BellArcade.enter({b,world,audio,enable,config:physical,hush});
  world.resize();
  sync();status(sec())
}
let measurement=null,trialActive=false;
const standardRms=radiation(referenceImpact(base,1.5),base).rms;
const relativeDb=a=>20*Math.log10(Math.max(.000001,a.rms)/standardRms);
const signedDb=db=>(db>=.05?'+':'')+db.toFixed(1)+' dB';
function preview(){
 if(mode!=='lab')return;
 // Reuse the impact solver and integrate to the first turning point.
 const s=new Pendulum();s.testStrike(cfg,cfg.testSpeed);
 const h=s.impact,a=radiation(h,cfg);
 for(let i=0;i<720&&(s.contact||s.spin<0);i++)s.step(1/480,0,cfg);
 $('predictPhi').textContent=(s.peakPhi*180/Math.PI).toFixed(2)+'°';
 $('predictJ').textContent=h.J.toFixed(1)+' N·s';
 $('predictDb').textContent=signedDb(relativeDb(a))
}
function clearSwing(){
 endInput();b.clear();audio.stop();waves=[];world.impacts=[];hush();block=0;clock=0;trialActive=false;
}
const physical=()=>mode==='lab'?cfg:{...cfg,mass:75,length:1.95,diameter:1.2,thickness:30,slowdown:'1000',armForce:134};
function playImpact(now,test=false){
  const p=physical(),a=radiation(b.impact,p),tune=a.tune;
  const strength=clamp(.11+Math.sqrt(a.stored/3.8),.12,1);
  measurement={hit:b.impact,D:p.diameter,mm:p.thickness,mass:p.mass,level:relativeDb(a),test,peak:0,tune,stored:a.stored,angular:b.angularImpulse};
  audio.strike(b.impact,p,a);
  world.ring(now,strength,tune.beat,tune.tail,b.contactTime,p);
  waves.push({time:now,strength,beat:tune.beat,tail:tune.tail});waves=waves.slice(-6);
  vibrate(Math.round(46+74*strength));buzzAt=now+.16;lastBuzz=now;
}
function testShot(){
  if(mode!=='lab'||press)return;
  enable();clearSwing();trialActive=true;
  const now=sec();last=now;clock=0;
  b.testStrike(cfg,cfg.testSpeed);block=now+.32;playImpact(now,true);
}
$('trial').onclick=testShot;
$('foldLab').onclick=()=>{
 const folded=$('lab').classList.toggle('folded');
 $('foldLab').setAttribute('aria-expanded',String(!folded));
 $('foldLab').setAttribute('aria-label',folded?'計測表示を開く':'計測表示をたたむ')
};
$('testHere').onclick=()=>{close();testShot()};
function strike(speed,now){
  if(special()||done()||now<block)return;
  block=now+.3;

  if(trialActive){playImpact(now,true);return}
  counts[mode]++;count();save();$('number').classList.remove('pulse');
  requestAnimationFrame(()=>$('number').classList.add('pulse'));
  playImpact(now);
  if(done()){
    endInput();stopMotion();ending=true;
    autoTimer=setTimeout(()=>{ending=false;if(done()&&!$('sheet').open)open('complete','百八の鐘')},2300)
  }
}
function endInput(){
  press=null;input=0;hand.release()
}
function preserveGrip(){
 const keep=!press&&sensor==='on'&&hand.level>.2;
 endInput();if(keep)hand.level=1
}
function start(e,kind){
 if(special()||$('sheet').open||ending||e.button>0)return;
 if(done()){open('complete','百八の鐘');return}
 if(press&&kind==='scene')return;
 advance(sec());
 if(done())return;
 e.preventDefault();enable();hand.release();trialActive=false;
 const button=kind!=='scene';
 input=button?(kind==='push'?-1:1):0;
 press={button,id:e.pointerId,code:e.code,x:e.clientX,y:e.clientY};
 if(!button){
   // Reserve a full outward stroke even if the grab starts near an edge.
   const full=Math.min(1.38,physical().length*Math.sin(1.025));
   const distance=clamp(Math.min(innerHeight*.21,innerWidth*.31),70,186);
   const available=px=>Math.max(12,Math.min(distance,(px-4)*.82));
   Object.assign(press,{full,target:b.x,span:full-Math.min(0,b.x),dir:0,
     down:available(innerHeight-e.clientY),right:available(innerWidth-e.clientX),
     up:available(e.clientY),left:available(e.clientX)})
 }
 if(button&&e.pointerId!=null){
    const left=$('pull').getBoundingClientRect(),right=$('push').getBoundingClientRect();
    press.split=(left.right+right.left)*.5
 }
 if(e.pointerId!=null)try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}
}
function drag(e){
 if(!press||press.id!==e.pointerId)return;
 advance(sec());
 if(!press)return;
 if(press.button){
   // Crossing directly between buttons reverses the effort without lifting.
   input=clamp((press.split-e.clientX)/10,-1,1);return
 }
 const dx=e.clientX-press.x,dy=e.clientY-press.y;
 const delta=dx/(dx>0?press.right:press.left)+dy/(dy>0?press.down:press.up);
 const dir=Math.sign(delta);
 // Discard travel beyond an end stop. A deliberate reversal should also
 // cancel any distance the timber has not yet travelled toward the hand.
 if(dir&&Math.abs(dx)+Math.abs(dy)>1){
   if(press.dir&&dir!==press.dir&&(press.target-b.x)*dir<0)press.target=b.x;
   press.dir=dir
 }
 press.target=clamp(press.target+delta*press.span,-.98,press.full);
 if(dir>0&&((dy>0&&e.clientY>=innerHeight-2)||(dx>0&&e.clientX>=innerWidth-2)))press.target=press.full;
 press.x=e.clientX;press.y=e.clientY;
}
function release(e){
 if(!press||press.id!==e.pointerId)return;
 advance(sec());
 if(!press)return;
 if(e.pointerType==='touch')enable();
 endInput()
}
for(const id of ['scene','pull','push']){
 const el=$(id);
 el.addEventListener('pointerdown',e=>start(e,id));
 el.addEventListener('pointermove',drag);el.addEventListener('pointerup',release);
 el.addEventListener('pointercancel',release);el.addEventListener('lostpointercapture',release);
 el.oncontextmenu=e=>e.preventDefault();
}
const keys=new Map();
document.addEventListener('keydown',e=>{
 if(special()||$('sheet').open||e.target.closest?.('input,select')||e.altKey||e.ctrlKey||e.metaKey)return;
 const direct=e.code==='ArrowUp'||e.code==='ArrowDown';
 if(!direct&&e.code!=='Space'&&e.code!=='Enter')return;
 const focused=e.target.closest?.('button');
 if(!direct&&focused&&focused!==$('pull')&&focused!==$('push'))return;
 if(e.code==='Enter'&&!focused)return;
 e.preventDefault();if(e.repeat)return;
 const action=e.code==='ArrowUp'||(!direct&&focused===$('push'))?'push':'pull';
 keys.set(e.code,action);start(e,action);
});
document.addEventListener('keyup',e=>{
 if(!keys.delete(e.code)||press?.code!==e.code)return;
 e.preventDefault();advance(sec());endInput();
 const k=Array.from(keys.keys()).pop();
 if(k&&!$('sheet').open){input=keys.get(k)==='push'?-1:1;press={button:true,code:k}}
});
function state(s){
  sensor=s;
  $('motion').setAttribute('aria-pressed',s!=='off');
  $('motion').lastElementChild.textContent=({off:'スマホで振る',ask:'許可を確認中',cal:'静止してください',on:'センサー ON'})[s]
}
function motionEvent(e){
 if($('sheet').open||document.hidden)return;
 const ts=performance.now();
 if(press){hand.last=ts;return}
 if(sensor==='on'&&ts-hand.last>900){preserveGrip();calibrate()}
 hand.update(e,ts,cfg.sense,cfg.reverse?-1:1,ts<motorUntil);

 if(sensor==='cal'&&hand.ready){
   state('on');clearTimeout(act);toast('手前に引くと保持。前に振ると押し出します。',2400)
 }
}
function stopMotion(){
 clearTimeout(act);window.removeEventListener('devicemotion',motionEvent);state('off');hand.reset()
}
function calibrate(){
 hand.reset();state('cal');
 window.addEventListener('devicemotion',motionEvent,{passive:true});clearTimeout(act);
 act=setTimeout(()=>{
  if(sensor!=='cal')return;
  stopMotion();toast('動きが検出できません。センサーを許可するか、合図ごとに綱を引いてください。',5400)
 },4250)
}
$('motion').onclick=async()=>{
 if(sensor!=='off'){preserveGrip();stopMotion();toast('センサーを停止しました。',1600);return}
 if(done()){open('complete','百八の鐘');return}
 enable();state('ask');
 if(!window.isSecureContext||!window.DeviceMotionEvent){
   stopMotion();toast(!isSecureContext?'センサーは HTTPS で開くと使えます。':'この端末では画面を下に引くか、綱ボタンで遊べます。',4300);return
 }
 try{
  if(typeof DeviceMotionEvent.requestPermission==='function'){
    const value=await DeviceMotionEvent.requestPermission();
    if(value!=='granted')throw Error();
  }
  if(sensor==='ask')calibrate();
 }catch{stopMotion();toast('モーションの許可が必要です。画面操作でも遊べます。',4100)}
};
function setVolume(){
 audio.volume(cfg.vol/100,mute);
 const quiet=mute||cfg.vol===0;
 if(mode==='compare')BellCompare.mute(quiet);
 if(mode==='arcade')BellArcade.mute(quiet);
 $('sound').querySelector('use').setAttribute('href',quiet?'#i-muted':'#i-sound');
 $('sound').title=quiet?'音を出す':'消音';$('sound').setAttribute('aria-label',$('sound').title)
}
$('sound').onclick=()=>{enable();if(!cfg.vol){cfg.vol=base.vol;mute=false}else mute=!mute;setVolume();save()};
const kilograms=value=>value.toLocaleString('ja-JP',{maximumFractionDigits:1})+' kg';
function showGeometry(){
 const body=Bronze.model(cfg);
 $('diameterOut').textContent=body.D.toFixed(2)+' m';
 $('thicknessOut').textContent=Math.round(body.t*1000)+' mm';
 $('bellMassOut').textContent=kilograms(body.mass);
 $('heightOut').textContent='胴の高さ　'+body.height.toFixed(3)+' m';
 $('volumeOut').textContent='青銅体積　'+body.volume.toFixed(4)+' m³';
 $('waveSpeed').textContent='伸び波 '+Math.round(Bronze.c).toLocaleString('ja-JP')+' m/s。撞座の高さで一周 '+body.ring.toFixed(3)+' m、反対側まで '+(body.lap*500).toFixed(3)+' ms、一周 '+(body.lap*1000).toFixed(3)+' ms。';
 if(mode!=='lab')return;
 const proj=(x,z)=>[(53+x*46).toFixed(2),(102-z*46).toFixed(2)].join(' ');
 const points=[];
 for(const sign of [1,-1]){
   const edge=[];
   for(let i=0;i<=128;i++){
     const z=body.height*i/128;
     edge.push(proj(sign*body.radius(z),z));
   }
   points.push(...(sign===1?edge:edge.reverse()))
 }
 for(const sign of [-1,1]){
   const edge=[];
   for(let i=0;i<=128;i++){
     const z=(body.height-body.t)*i/128;
     edge.push(proj(sign*body.cavity(Math.min(z,body.height-body.t-1e-7)),z))
   }
   points.push(...(sign===-1?edge:edge.reverse()))
 }
 $('cutaway').setAttribute('d','M'+points.join('L')+'Z');
 const l=53-body.D*23,r=53+body.D*23;
 $('dimLine').setAttribute('d','M'+l+' 104v5m0 -2.5H'+r+'m0 -2.5v5')
}
const mps=v=>(v>.0005?'+':'')+v.toFixed(3)+' m/s';
function scrub(){
 if(!measurement)return;
 const h=measurement.hit,frac=Number($('inspect').value)/1000;
 const t=frac*h.contact,x=4+frac*292;
 const {force,depth,impulse}=h.sample(t),u=impulse/h.J;
 $('timeCursor').setAttribute('d','M'+x+' 2V79');
 $('forcePoint').setAttribute('cx',x);$('forcePoint').setAttribute('cy',75-68*force/h.peak);
 $('cursorOut').textContent=(t*1000).toFixed(2)+' / '+(h.contact*1000).toFixed(2)+' ms';
 const state=frac>=1?'分離':t<h.turn?'圧縮中':'復元中';
 $('contactData').textContent=state+'　'+(force*.001).toFixed(1)+' kN　'+(depth*1000).toFixed(2)+' mm\n撞木　'+mps(h.logIn+u*(h.logOut-h.logIn))+'\n撞座　'+mps(h.bellIn+u*(h.bellOut-h.bellIn))
}
const mm=x=>(x*1000).toFixed(1)+' mm';
const ms=x=>Math.round(x*1000)+' ms';
function scrubFlight(){
 const j=measurement?.hit.jump;
 if(!j?.time)return;
 const u=Number($('airTime').value)/1000,t=j.time*u,d=j.trace;
 let r=1;
 while(r<d.length-1&&d[r][0]<t)r++;
 const a=d[r-1],b=d[r],s=(t-a[0])/(b[0]-a[0]||1);
 const at=i=>a[i]+s*(b[i]-a[i]);
 $('airCursor').setAttribute('d','M'+(4+292*u)+' 3V85');
 $('airOut').textContent=ms(t)+' / '+ms(j.time);
 $('airReadout').textContent='高さ '+mm(at(1))+'　緩み '+mm(at(2))
}
$('airTime').addEventListener('input',scrubFlight);
function showFlight(m){
 const j=m.hit.jump;
 $('flightPanel').hidden=!j?.time;
 if(!j?.time||m.drawnTime===j.time)return;
 const d=j.trace,lo=Math.min(0,...d.map(p=>p[1])),hi=Math.max(.0001,j.height,j.slack);
 const Y=y=>(81-74*(y-lo)/(hi-lo)).toFixed(2);
 const path=k=>d.map((p,i)=>(i?'L':'M')+(4+292*p[0]/j.time).toFixed(2)+' '+Y(p[k])).join('');
 $('heightZero').setAttribute('d','M4 '+Y(0)+'H296');
 $('riseCurve').setAttribute('d',path(1));$('slackCurve').setAttribute('d',path(2));
 $('jumpSummary').textContent='跳ね上がり '+mm(j.height)+'　最大の緩み '+mm(j.slack)+'\n'+(j.caught?'綱が張るまで '+ms(j.time)+'　損失 '+j.loss.toFixed(1)+' J':'浮上中　'+ms(j.time)+' までの記録');
 $('airTime').value=Math.round(1000*d.reduce((a,b)=>a[1]>b[1]?a:b)[0]/j.time);
 m.drawnTime=j.time;scrubFlight()
}
function showContact(){
 $('contactPanel').hidden=!measurement;
 if(!measurement)return;
 const m=measurement,h=m.hit;
 $('reboundSummary').textContent='外径 '+m.D.toFixed(2)+' m　肉厚 '+m.mm+' mm　e = '+h.e.toFixed(3)+'\n最大 '+(h.peak*.001).toFixed(1)+' kN　最大圧縮 '+(h.compression*1000).toFixed(2)+' mm';
 showFlight(m);
 if(m.plotted)return;
 const draw=fn=>Array.from({length:129},(_,i)=>(i?'L':'M')+(4+292*i/128).toFixed(1)+' '+(75-68*fn(h.sample(i*h.contact/128))).toFixed(2)).join('');
 const clip=draw(v=>v.force/h.peak);
 $('forceCurve').setAttribute('d',clip);$('forceFill').setAttribute('d',clip+'L296 75H4Z');
 $('strainCurve').setAttribute('d',draw(v=>v.depth/h.compression));
 $('inspect').value=1000;m.plotted=true;scrub()
}
$('inspect').addEventListener('input',scrub);
function showResults(){
 const m=measurement,N=Instruments.state(b,cfg),sgn=Instruments.signed;
 const rows=['操作モーメント　'+sgn(N.drive)+' N·m','重力モーメント　'+sgn(N.gravity)+' N·m','減衰モーメント　'+N.damping.toFixed(1)+' N·m','鐘の合モーメント　'+sgn(N.bell)+' N·m','吊り綱 1 本　'+Math.round(N.support)+' N'];
 if(m){
   const h=m.hit;
   rows.push('','前回の'+(m.test?'試験打撃':'打鐘'),h.jump?'跳ね上がり　'+mm(h.jump.height)+(h.jump.caught?'　再緊張 '+ms(h.jump.time):''):'綱に沿って反発','撞木　'+m.mass+' kg　 梵鐘　'+kilograms(h.bellMass),'外径　'+m.D.toFixed(2)+' m　 肉厚　'+m.mm+' mm','分離時の撞木　'+mps(h.logOut),'分離時の撞座　'+mps(h.bellOut),'相対分離速度　'+(h.logOut-h.bellOut).toFixed(3)+' m/s','衝突速度　'+h.velocity.toFixed(2)+' m/s','有効質量　'+h.mu.toFixed(1)+' kg','法線方向の衝突エネルギー　'+h.energy.toFixed(2)+' J','反発係数　'+h.e.toFixed(3),'接触時間　'+(1000*h.contact).toFixed(2)+' ms','最大接触力　'+(h.peak/1000).toFixed(1)+' kN','力積　'+h.J.toFixed(2)+' N·s','鐘の角力積　'+m.angular.toFixed(2)+' N·m·s','鐘の最大傾き　'+(m.peak*180/Math.PI).toFixed(2)+'°','振動エネルギー推定　'+m.stored.toFixed(3)+' J','基音　'+m.tune.root.toFixed(1)+' Hz','基準との音量差　'+m.level.toFixed(1)+' dB')
 }
 $('results').textContent=rows.join('\n')
}
function sync(){
 for(const k of Object.keys(cfg)){
   if(k==='toneMode')continue;
   const field=$(k);
   if(typeof cfg[k]==='boolean')field.checked=cfg[k];else field.value=cfg[k];
 }
 $('tailOut').textContent=cfg.tail+' 秒';
 $('testSpeedOut').textContent=cfg.testSpeed.toFixed(1)+' m/s';
 $('armForceOut').textContent=cfg.armForce+' N';
 const manual=cfg.toneMode==='frequency',t=tuning(physical());
 $('bySize').setAttribute('aria-pressed',String(!manual));
 $('byHz').setAttribute('aria-pressed',String(manual));
 $('manualTone').hidden=!manual;
 $('tunedRoot').textContent=t.root.toFixed(1)+' Hz';
 $('tunedBeat').textContent=t.beat.toFixed(2)+' Hz';
 $('tunedTail').textContent=t.tail.toFixed(1)+' 秒';
 $('hzInput').value=cfg.root.toFixed(1);
 $('tuningNote').textContent=mode==='compare'?
   '聴き比べでは、各カードの寸法から音を計算します。ここでの基音設定は他のモードで使います。':manual?
   '指定した音を次の一打から使います。寸法を変えても基音、うなり、余韻は固定です。':
   mode==='lab'?'外径と肉厚から基音・うなり・余韻を計算します。':
   '標準鐘の外径は 1.20 m、肉厚は 30 mm です。「物理実験」で寸法を変えられます。';
 $('geometryPitch').textContent=manual?'基音 '+t.root.toFixed(1)+' Hz で固定。質量・揺れ・音量は寸法に連動します。':'基音 '+t.root.toFixed(1)+' Hz　うなり '+t.beat.toFixed(2)+' Hz　余韻 '+t.tail.toFixed(1)+' 秒';
 $('labD').textContent=cfg.diameter.toFixed(2)+' m';
 $('labT').textContent=cfg.thickness+' mm';
 $('labV').textContent=cfg.testSpeed.toFixed(1)+' m/s';
 $('toneSummary').textContent=manual?'周波数を指定':'寸法から計算';
 $('waveMap').hidden=$('echoInset').hidden=mode!=='lab'||!cfg.viewSound;
 document.querySelector('[data-jump="bellOptions"]').hidden=mode!=='lab';
 showResults();preview();
 showGeometry();showContact();
 $('tempOut').textContent=cfg.temp+' ℃';
 $('echoOut').textContent=cfg.echo+' %';$('crowdVolOut').textContent=cfg.crowdVol+' %';
 const routes=landscape(cfg.temp);
 $('paths').textContent='音速 '+routes[0].c.toFixed(1)+' m/s。直接音からの遅れは '+routes.map(r=>r.label+' '+r.delay.toFixed(2)+' 秒').join('、')+'。イヤホン推奨。';
 $('experiment').hidden=mode!=='lab';$('vibration').disabled=!vibrates;
 $('buzzInfo').textContent=vibrates?'振動の長さと間隔が、張力と音の強弱に連動します。':'このブラウザは振動非対応です。音と光で遊べます。';
 if(!vibrates)$('vibration').checked=false;
 $('beatOut').textContent=cfg.beat.toFixed(2)+' Hz';
 $('volOut').textContent=cfg.vol+' %';$('senseOut').textContent=cfg.sense.toFixed(1)+' 倍';
 $('massOut').textContent=cfg.mass+' kg';$('lengthOut').textContent=cfg.length.toFixed(2)+' m';
 $('period').textContent='撞木の微小振動周期 '+(tau*Math.sqrt(cfg.length/9.80665)).toFixed(2)+' 秒。押す力は最大 '+(cfg.armForce*.9).toFixed(1)+' N。';
 setVolume()
}
function toneMode(value){cfg.toneMode=value;sync();save()}
$('bySize').onclick=()=>toneMode('size');
$('byHz').onclick=()=>toneMode('frequency');
function setHz(){
 const field=$('hzInput');
 if(field.value!=='')cfg.root=clamp(Math.round(Number(field.value)*10)/10,20,300);
 sync();save()
}
$('hzInput').addEventListener('change',setHz);
$('hzInput').addEventListener('keydown',e=>{if(e.key==='Enter')e.target.blur()});
for(const k of Object.keys(cfg))if(k!=='toneMode')$(k).addEventListener('input',e=>{
 const el=e.currentTarget;cfg[k]=el.type==='checkbox'?el.checked:el.type==='range'?+el.value:el.value;
 if(k==='vol')mute=false;
 if(k==='vibration'){if(!cfg.vibration)hush();else vibrate(36)}
 if(k==='mass'||k==='length'||k==='diameter'||k==='thickness')clearSwing();
 if(k==='crowd'||k==='crowdVol'){enable();crowd()}
 if(k==='echo'||k==='spatial'||k==='temp'){audio.spatial(soundOptions());for(const hit of world.impacts){hit.echo=cfg.echo/100;hit.routes=landscape(cfg.temp)}}
 sync();save();
});
function open(id,title){
 if(mode==='compare')BellCompare.stop();
 if(mode==='arcade')BellArcade.pause();
 keys.clear();endInput();hush();$('flash').classList.remove('show');hand.reset();
 for(const el of all('#sheet section'))el.hidden=el.id!==id;
 $('sheetTitle').textContent=title;sync();
 if(!$('sheet').open)$('sheet').showModal();$('sheet').scrollTop=0;
}
const close=()=>$('sheet').close();
$('sheet').addEventListener('click',e=>{
  if(e.target!==$('sheet'))return;
  const r=e.target.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
});
$('sheet').addEventListener('close',()=>{
 if(sensor==='on'||sensor==='cal')calibrate();
 last=sec()
});
$('close').onclick=close;
const guides={
  compare:'「聴き比べ」は4つの鐘を同じ衝突速度・撞木で一つずつ鳴らします。各鐘の外径と肉厚は、通常の設定とは別に変更できます。',
  arcade:'「ドパガキ」は108打の連打ゲームです。画面をタップするか、F・J・スペースで一打。0.75秒以内の次打でコンボが続きます。打撃ごとに撞木を戻すゲーム演出です。'
};
$('help').onclick=()=>{
 $('extraHelp').textContent=special()?guides[mode]:'';
 open('instructions','遊び方')
};
function jump(id){
 const sheet=$('sheet');
 const top=$(id).getBoundingClientRect().top-sheet.getBoundingClientRect().top;
 const offset=sheet.querySelector('.head').offsetHeight+$('optionLinks').offsetHeight+16;
 sheet.scrollTop=id==='soundOptions'?0:sheet.scrollTop+top-offset;
}
for(const button of all('[data-jump]'))button.onclick=()=>jump(button.dataset.jump);
$('settings').onclick=()=>open('options','音・操作の設定');
$('tune').onclick=()=>{open('options','パラメーター設定');jump('bellOptions')};
$('showResults').onclick=()=>{
 open('options','実験の計測結果');
 jump(measurement?'contactPanel':'results')
};
$('reset').onclick=()=>{$('resetText').textContent='「'+names[mode]+'」の回数を 0 に戻しますか？';open('confirm','回数をリセット')};
$('no').onclick=close;
$('defaults').onclick=()=>{Object.assign(cfg,base);mute=false;clearSwing();measurement=null;crowd();audio.spatial(soundOptions());sync();save()};
function change(m,reset=false){
 if(mode==='compare')BellCompare.leave();
 if(mode==='arcade')BellArcade.leave();
 if(reset)counts[m]=0;
 if(special()||m==='compare'||m==='arcade')stopMotion();
 keys.clear();clearTimeout(autoTimer);ending=false;clearSwing();measurement=null;
 $('flash').classList.remove('show');
 mode=m;last=sec();count();save();close();enterMode();
}
$('yes').onclick=()=>change(mode,true);$('again').onclick=()=>change('joya',true);$('continue').onclick=()=>change('free');
const choices=all('[data-mode]');
for(const btn of choices){
 btn.onclick=()=>{if(btn.dataset.mode!==mode)change(btn.dataset.mode)};
 btn.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   e.preventDefault();
   const next=e.key==='Home'?0:e.key==='End'?choices.length-1:
     (choices.indexOf(btn)+(e.key==='ArrowLeft'?-1:1)+choices.length)%choices.length;
   choices[next].focus();choices[next].click()
 }
}
if(window.ResizeObserver)new ResizeObserver(()=>{
 const canvas=$('scene');
 if(canvas.clientWidth!==world.w||canvas.clientHeight!==world.h)world.resize()
}).observe($('scene'));
document.addEventListener('visibilitychange',()=>{
 last=sec();keys.clear();endInput();hush();hand.reset();
 if(document.hidden){audio.stop();audio.ctx?.suspend().catch(()=>{});waves=[];world.impacts=[];b.clear()}
 else{if(sensor==='on'||sensor==='cal')calibrate();if(used)audio.enable()}
});
window.addEventListener('blur',()=>{keys.clear();endInput();hush()});
function status(now){
 const manual=press&&!press.button;
 const pulling=!!press&&input>0, pushing=b.handForce>0;
 const idle=!press&&!b.gripping&&!pushing&&!done();
 const prompt=idle&&b.prompt&&b.charge<1.055;
 const aim=idle&&b.v<=0&&b.x>.04;
 $('pull').classList.toggle('wait',!pulling&&!prompt&&!done());
 $('pull').classList.toggle('now',prompt);
 $('pull').classList.toggle('held',pulling||b.holding);
 $('pull').setAttribute('aria-pressed',String(pulling));
 $('push').setAttribute('aria-pressed',String(input<0));
 $('push').classList.toggle('ready',aim);
 $('push').classList.toggle('active',pushing);
 $('push').disabled=done();
 $('track').style.setProperty('--arc',Math.min(1,b.charge/2));$('percent').textContent=Math.floor(b.charge*100)+'%';
 let text='綱を引く',hint='押している間だけ力を加えます';
 if(sensor==='on')hint='胸元に引いて、前に押し出す';
 if(!press&&b.charge>.035)hint=prompt?'今、手前に引く':aim?'今、鐘へ押し出す':'撞木の戻りに合わせて引く';
 if(b.sinceImpact<=.9)hint='鐘の余韻を聴く';
 const j=b.impact?.jump;
 if(j&&b.sinceImpact<1.45&&j.height>.0001){
   hint=j.caught?'跳ね上がり '+mm(j.height)+'　'+ms(j.time):'浮上中　吊り綱 0 N'
 }
 if(b.charge>=1.055&&b.sinceImpact>.9&&b.v<0)hint='撞木が鐘に向かっています';
 if(b.holding)hint=press?'保持中　離すと自由振動':'保持中　前に振って押し出す';
 else if(press||b.gripping||pushing){
   const desc=b.tension>.5?'引き  '+Math.round(b.tension)+' N':b.handForce>.5?'押し  '+Math.round(b.handForce)+' N':'中立';
   hint=desc+(manual?'　／　ドラッグで押し引き':press?'　／　離すと自由振動':'');
   if(manual&&press.target>=press.full-.001)hint=b.x>=press.full-.01?'引き切り　離すと自由振動':'引き込み中　'+Math.max(0,b.x).toFixed(2)+' / '+press.full.toFixed(2)+' m';
 }
 if(done()){text='満願';hint='百八の鐘が鳴りました'}
 const hash=text+hint;
 if(hash!==hintState){$('do').textContent=text;$('hint').textContent=hint;hintState=hash}
 $('pull').style.setProperty('--load',String(clamp(b.pull)));
 if(mode==='lab'){
  if(measurement)measurement.peak=Math.max(measurement.peak,b.peakPhi);
  const stats=Instruments.state(b,cfg);
  $('net').textContent=Instruments.signed(stats.net)+' N·m';
  $('support').textContent=Math.round(stats.support)+' N';
  $('trial').disabled=!!press;
  $('level').textContent=b.lastSpeed&&measurement?signedDb(measurement.level):'— dB';
  const record=world.impacts.at(-1),age=record?now-record.time:999;
  const slow=cfg.viewShock&&record&&age>=0&&age<record.duration*record.slowdown;
  $('scaleKey').hidden=!cfg.viewRope&&!slow;
  $('scaleTitle').textContent=slow?'鐘壁  '+(age*1000/record.slowdown).toFixed(2)+' ms  −47 dB':'張力  0 N';
  $('scaleMax').textContent=slow?'0 dB  1/'+record.slowdown:'1 kN';
  $('waveMap').classList.toggle('playing',age<2.65);
  if(cfg.viewSound&&$('waveMap').clientWidth)world.echoView.chart($('waveMap'),now,record,cfg);

  $('forceLabel').textContent=pushing?'押す力':'引き綱';
  $('impulse').textContent=(b.impulse?b.impulse.toFixed(1):'—')+' N·s';$('tilt').textContent=(b.phi*180/Math.PI).toFixed(2)+'°';
  $('newton').textContent=Math.round(pushing?b.handForce:b.tension)+' N';$('speed').textContent=(b.lastSpeed?b.lastSpeed.toFixed(2):'—')+' m/s';
  $('joule').textContent=(b.lastSpeed?b.lastEnergy.toFixed(1):'—')+' J';$('pitch').textContent=tuning(cfg).root.toFixed(1)+' Hz'
 }
}
// Resolve the previous hand force right up to an input boundary. A press
// and release inside a single rendered frame still do the correct work.
function advance(now){
 if(now<=last)return;
 const elapsed=Math.min(2,now-last);last=now;
 if($('sheet').open||document.hidden)return;
 const p=mode==='lab'?cfg:base;
 const motion=sensor==='on'?hand.level:0;
 if(motion!==0)trialActive=false;
 const drive=press?input:motion;
 clock+=elapsed;
 while(clock>=1/480){
  const v=b.step(1/480,done()?0:drive,p,!done()&&press&&!press.button?press:null);
  if(v)strike(v,now);
  clock-=1/480
 }
}
function tick(stamp){
 const now=Math.max(last,stamp/1000),p=mode==='lab'?cfg:base;
 if(mode==='compare'){last=now;requestAnimationFrame(tick);return}
 if(!$('sheet').open&&!document.hidden){
  if(!press&&sensor==='on'&&now*1000-hand.last>1700){preserveGrip();stopMotion();toast('センサー停止。画面のボタンでも操作できます。')}
  advance(now);
  if(!special()){
   rumble(now);
   if(used)audio.rub(b.tension,b.v);
   if(now-lastLabel>.035){status(now);lastLabel=now}
  }
 }
 // Input deltas stay in viewport coordinates. Only the drawn grip is canvas-local.
 let grasp=null;
 if(press&&!press.button){
   const rect=$('scene').getBoundingClientRect();
   grasp={x:press.x-rect.left,y:press.y-rect.top}
 }
 world.draw(now,b,{cfg,mapRect:null,lab:mode==='lab',length:p.length,snow:cfg.snow,grasp});
 requestAnimationFrame(tick)
}
document.addEventListener('click',()=>{if(!used)enable()},{once:true});
count();enterMode();requestAnimationFrame(tick);
})();
