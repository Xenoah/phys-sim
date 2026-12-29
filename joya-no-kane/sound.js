'use strict';
// Modal synthesis. Excite the bell's modes with the contact impulse.
// A pair of slightly split modes produces each beat without volume automation.
function modes(root,split,colour,hardness,tail=110,contact=.0058){
  const third=colour==='major'?5/4:colour==='open'?9/8:6/5;
  // frequency ratio, relative pressure, time to -60 dB, onset, mode split, pair balance
  const table=[
    [1, .208,43,.051,1,.72],
    [1.5,.095,36,.076,1.018,.60],
    [2,.111,28,.026,.983,.72],
    [third*2,.065,23,.078,1.035,.65],
    [3,.109,29,.031,1.009,.71],
    [2.756,.042,12,.009,1.52,.46],
    [4.014,.062,17,.015,1.14,.63],
    [4.71,.04,9,.012,1.76,.35],
    [5.448,.043,7,.009,2.03,.60],
    [6.84,.035,5.6,.005,2.73,.5],
    [8.215,.028,4.4,.005,3.8,.44],
    [10.44,.023,3.2,.003,4.7,.47],
    [12.27,.018,2.4,.003,5.1,.41],
    [15.71,.016,1.85,.002,0,0],
    [18.473,.016,1.4,.003,0,0],
    [23.74,.011,.92,.001,0,0],
    [29.18,.007,.7,.002,0,0],
    [36.92,.006,.49,.001,0,0]
  ];
  const result=[];
  for(const [r,a,t,attack,detune,b] of table){
    const amp=a*(r<=3?1: .36+hardness*.94);
    const rt=r===1?tail:r===1.5?tail*.55:r===2?tail*.62:r<=3?Math.min(37,tail*.32):t*Math.pow(tail/80,.36);
    result.push([r*root,amp,rt,attack,-.14]);
    if(b)result.push([r*root+detune*split,amp*b,rt*.972,attack,.19])
  }
  return result
}
// Magnitude of the Fourier transform of the integrated contact force
// at each modal frequency. The packet weights sum to one.
function excitation(f,hit){
 const phase=2*Math.PI*f*hit.contact/hit.shape.length;
 let x=0,y=0;
 for(let j=0;j<hit.shape.length;j++){
   x+=hit.shape[j]*Math.cos(phase*(j+.5));
   y+=hit.shape[j]*Math.sin(phase*(j+.5))
 }
 return hit.J*Math.hypot(x,y)
}
// Leading bending-mode scaling for similar shells, f proportional to
// thickness / diameter^2. Keep the measured-by-ear timbre controls at reference size.
const bellMaterial=typeof Bronze==='undefined'?require('./physics.js').Bronze:Bronze;
function tuning(cfg){
 if(cfg.toneMode==='frequency')return {root:cfg.root,beat:cfg.beat,tail:cfg.tail};
 const {ratio}=bellMaterial.model(cfg);
 // This reference is independent of the user's manual tuning.
 return {root:74*ratio,beat:.8*ratio,tail:110/ratio}
}
function radiation(hit,cfg){
 const hard=hit.velocity/(hit.velocity+.94);
 const tune=tuning(cfg);
 const list=modes(tune.root,tune.beat,cfg.chord,hard,tune.tail,hit.contact);
 // Common equivalent modal mass. Couplings are fitted game timbres.
 const M=hit.bellMass*.31;
 let stored=0;
 for(const mode of list){
   const p=mode[1]*excitation(mode[0],hit);
   stored+=p*p/(2*M);mode[1]=p;
 }
 const f=Math.sqrt(Math.min(1,.18*hit.lost/Math.max(stored,1e-12)));
 // Convert modal momentum to surface velocity. Retain mix headroom for
 // strong strikes and three reflected returns. No per-hit normalization.
 let rms2=0;
 for(const mode of list){
   mode[1]*=f/M*1.03;
   rms2+=.5*mode[1]*mode[1]
 }
 return {tune,list,stored:stored*f*f,rms:Math.sqrt(rms2),wood:.32*Math.sqrt(hit.lost/90),hard}
}
function resonance(age,beat,tail=110) {
  if(age<0||age>tail)return 0;
  const b=.72*Math.exp(-Math.log(1000)*age*(1/.972-1)/tail);
  return Math.exp(-Math.log(1000)*age/tail)*Math.sqrt(1+b*b+2*b*Math.cos(age*2*Math.PI*beat))/1.72
}
// x right, y up, -z forward. These ridges belong to the fictional valley.
// Use excess path length over the direct path. Linear propagation, still dry air.
function landscape(temp=-3){
  const terrain=typeof RidgeWorld!=='undefined'?RidgeWorld:require('./mountains.js');
  return terrain.paths(temp)
}
class Foundry {
  constructor(){this.ctx=null;this.voices=[];this.lastRub=-1;this.muted=false;this.vol=.72;this.space=null;this.tail=110}
  enable(){
    try{
      if(!this.ctx){
        let AC=window.AudioContext||window.webkitAudioContext;
        if(!AC)return false;
        let c=this.ctx=new AC({latencyHint:'interactive'});
        const limiter=c.createDynamicsCompressor();
        limiter.threshold.value=-2.7;limiter.knee.value=2;limiter.ratio.value=10;limiter.attack.value=.003;limiter.release.value=.27;
        this.master=c.createGain();this.master.gain.value=this.muted?0:this.vol;
        this.bus=c.createGain();this.bus.gain.value=1.28;
        this.limiter=limiter;this.bus.connect(limiter).connect(this.master).connect(c.destination);
        // Early reflections in the wooden tower and the surrounding hillside.
        for(const [time,a,p] of [[.011,.139,.52],[.017,.127,-.66],[.026,.091,.28],[.041,.067,-.47]]){
          const d=c.createDelay(.5),gain=c.createGain(),lp=c.createBiquadFilter();
          d.delayTime.value=time;gain.gain.value=a;lp.frequency.value=1540;
          this.bus.connect(d).connect(lp).connect(gain);
          this.pan(gain,p,limiter)
        }
        const frames=Math.floor(c.sampleRate*1.9),ir=c.createBuffer(2,frames,c.sampleRate);
        // Same room, same diffuse impulse response for every A/B comparison,
        // including separate audio contexts. Wood and rope noise stay random.
        let seed=5186;
        const uniform=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
        for(let k=0;k<2;k++){
          const chan=ir.getChannelData(k);
          let lp=0;
          for(let i=0;i<frames;i++) {
            lp=lp*.67+.33*(2*uniform()-1);
            chan[i]=lp*Math.min(1,i/3500)*Math.exp(-i*5.7/frames)
          }
        }
        const room=c.createConvolver(),wet=c.createGain();room.buffer=ir;wet.gain.value=.2;this.bus.connect(room).connect(wet).connect(limiter);
        this.noise=c.createBuffer(1,Math.floor(c.sampleRate*.45),c.sampleRate);
        const arr=this.noise.getChannelData(0);
        for(let i=0;i<arr.length;i++)arr[i]=Math.random()*2-1;
      }
      if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{});
      return true;
    }catch(e){return false}
  }
  async ambience(level,onError){
    this.wallaVolume=level;
    const c=this.ctx;
    if(!c||(!level&&!this.walla))return;
    if(this.walla){this.walla.gain.setTargetAtTime(level*.0052,c.currentTime,.14);return}
    if(this.loading)return;
    this.loading=true;
    try{
      const bytes=await fetch('visitors.mp3').then(res=>{if(!res.ok)throw Error();return res.arrayBuffer()});
      const raw=await c.decodeAudioData(bytes);
      // Equal-power wrap over the last 2.5 seconds, before starting the loop.
      const overlap=Math.floor(raw.sampleRate*2.5);
      const len=raw.length-overlap;
      const buf=c.createBuffer(raw.numberOfChannels,len,raw.sampleRate);
      for(let ch=0;ch<buf.numberOfChannels;ch++){
        const original=raw.getChannelData(ch),data=buf.getChannelData(ch);
        data.set(original.subarray(0,len));
        for(let i=0;i<overlap;i++){
          const r=i*Math.PI/(2*overlap);
          data[i]=original[len+i]*Math.cos(r)+original[i]*Math.sin(r)
        }
      }
      this.walla=c.createGain();this.walla.gain.value=0;
      const src=c.createBufferSource();src.buffer=buf;src.loop=true;
      src.connect(this.walla).connect(this.limiter);src.start();
      this.walla.gain.setTargetAtTime(this.wallaVolume*.0052,c.currentTime,.2)
    }catch{onError()}finally{this.loading=false}
  }
  spatial(cfg){
    const c=this.ctx;if(!c)return;
    const stamp=cfg.temp+'|'+cfg.spatial;
    if(this.space?.stamp===stamp){
      this.space.level.gain.setTargetAtTime(cfg.echo/100,c.currentTime,.05);return
    }
    if(this.space)this.disconnectEcho();
    const input=c.createGain(),level=c.createGain();
    this.space={input,level,stamp};this.bus.connect(input);level.connect(this.limiter);
    level.gain.value=cfg.echo/100;
    for(const r of landscape(cfg.temp)){
      const d=c.createDelay(3),lp=c.createBiquadFilter(),returnGain=c.createGain();
      d.delayTime.value=r.delay;lp.type='lowpass';lp.frequency.value=r.cutoff;lp.Q.value=.55;
      returnGain.gain.value=r.gain;
      input.connect(d).connect(lp).connect(returnGain);
      // Short reflections around the same ridge break up flutter echoes.
      for(const {offset,weight} of r.scatter){
        const scatter=c.createDelay(.5),gain=c.createGain();
        scatter.delayTime.value=offset;gain.gain.value=weight;
        lp.connect(scatter).connect(gain).connect(returnGain)
      }
      if(cfg.spatial&&c.createPanner){
        const node=c.createPanner();node.panningModel='HRTF';node.distanceModel='inverse';node.rolloffFactor=0;
        node.setPosition(r.x,r.y,r.z);returnGain.connect(node).connect(level)
      }else this.pan(returnGain,cfg.spatial?r.x/r.back:0,level)
    }
  }
  disconnectEcho(){
    const a=this.space;if(!a)return;
    a.level.disconnect();this.bus.disconnect(a.input);this.space=null
  }
  pan(src,p,dest){
    if(!this.ctx.createStereoPanner){src.connect(dest);return}
    const n=this.ctx.createStereoPanner();n.pan.value=p;src.connect(n).connect(dest)
  }
  volume(value,mute){this.vol=value;this.muted=mute;if(this.ctx)this.master.gain.setTargetAtTime(mute?0:value,this.ctx.currentTime,.025)}
  burst(at,freq,level,life,dest,q=1.1){
    let c=this.ctx,s=c.createBufferSource(),g=c.createGain(),f=c.createBiquadFilter();
    s.buffer=this.noise;f.type='bandpass';f.frequency.value=freq;f.Q.value=q;
    g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(level,at+.004);g.gain.exponentialRampToValueAtTime(.00002,at+life);
    s.connect(f).connect(g).connect(dest);s.start(at);s.stop(at+life+.01)
  }
  rub(tension,v){
    const c=this.ctx;if(!c||this.muted||tension<28||Math.abs(v)<.06||c.currentTime-this.lastRub<.1)return;
    this.lastRub=c.currentTime;this.burst(c.currentTime,500+Math.abs(v)*280,.042*Math.min(1,tension/158),.23,this.bus,2.2)
  }
  strike(hit,cfg,radiated=radiation(hit,cfg)) {
    let c=this.ctx;if(!c)return;
    this.spatial(cfg);
    const t=c.currentTime+.006,{hard,wood,list}=radiated;
    const tail=radiated.tune.tail;
    this.voices=this.voices.filter(x=>t-x.t<x.tail+.2);
    if(this.voices.length>=18)this.retire(this.voices.shift());
    const out=c.createGain();out.connect(this.bus);
    const thump=c.createGain();thump.gain.value=wood;thump.connect(out);
    const sockets=[c.createGain(),c.createGain()];this.pan(sockets[0],-.14,out);this.pan(sockets[1],.19,out);
    const group={out,t,tail,oscs:[]};this.voices.push(group);
    for(const [hz,amp,time,attack,pan] of list){
      if(hz>=.48*c.sampleRate||!(amp>0))continue;
      const o=c.createOscillator(),g=c.createGain();
      o.frequency.setValueAtTime(cfg.toneMode==='frequency'?hz:hz*(1+.0017*hard),t);
      if(cfg.toneMode!=='frequency')o.frequency.exponentialRampToValueAtTime(hz,t+.13);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+attack);
      g.gain.exponentialRampToValueAtTime(amp*.001,t+attack+time);g.gain.linearRampToValueAtTime(0,t+attack+time+.065);
      o.connect(g).connect(sockets[pan>0?1:0]);o.start(t);o.stop(t+attack+time+.09);group.oscs.push(o)
    }
    for(const [from,to,amp,life] of [[186,72,.27,.22],[394,209,.145,.116],[852,567,.066,.074]]){
      const o=c.createOscillator(),g=c.createGain();
      o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+life*.43);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+.002);
      g.gain.exponentialRampToValueAtTime(.00001,t+life);
      o.connect(g).connect(thump);o.start(t);o.stop(t+life+.02)
    }
    this.burst(t,850,.34,.174,thump,.8);this.burst(t,2660,.2*hard,.105,thump,.58);
  }
  retire(group){
    const now=this.ctx.currentTime;
    group.out.gain.setTargetAtTime(0,now,.033);
    for(const o of group.oscs)try{o.stop(now+.18)}catch{}
  }
  stop(){this.disconnectEcho();for(const group of this.voices)this.retire(group);this.voices=[]}
}
if(typeof module!=='undefined')module.exports={modes,resonance,landscape,excitation,radiation,tuning};
