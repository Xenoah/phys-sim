'use strict';
// All lengths, masses, torques and angular speeds in SI.
// Two pendulums. The log gains a second degree of freedom while its ropes are slack.
// The bell's positive angle moves its impact boss towards the player.
const GRAVITY=9.80665;
// CuSn20 properties from Sensors 20 (2020), 7057, table 1.
// Coordinates follow the rotational profile in tools/craft.py, in metres.
const Bronze=(()=>{
 const rho=8640,E=117e9,nu=.34;
 const c=Math.sqrt(E/(rho*(1-nu*nu))); // long-wave extensional plate speed
 const bulk=Math.sqrt(E*(1-nu)/(rho*(1+nu)*(1-2*nu)));
 const shear=Math.sqrt(E/(2*rho*(1+nu)));
 const shape=[[1.122,0],[1.151,.019],[1.152,.052],[1.125,.096],[1.109,.143],[1.091,.19],[1.081,.255],[1.078,.31],[1.054,.44],[1.015,.66],[.988,.85],[.974,1],[.95,1.2],[.927,1.5],[.892,1.96],[.846,2.43],[.826,2.565],[.78,2.606],[.64,2.65],[.36,2.71],[.03,2.736]];
 const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
 const cache=new Map();
 function build(D,t){
   const scale=D/2.304,height=2.736*scale,pin=3.106*scale,seat=.878*scale;
   const outer=shape.map(([r,z])=>[r*scale,z*scale]);
   const lines=outer.slice(1).map(([r,z],i)=>{
     const [r0,z0]=outer[i],slope=(r-r0)/(z-z0);
     return {z0,z,r0,slope,d:t*slope/Math.hypot(1,slope)}
   });
   function radius(z){
     for(const l of lines)if(z<=l.z)return l.r0+l.slope*(z-l.z0);
     return outer.at(-1)[0]
   }
   // Erode the outer profile by t in the meridian, including the closed
   // crown. Leave the mouth open. A radial subtraction alone thins the cap.
   function cavity(z){
     if(z>=height-t)return 0;
     let inner=Infinity;
     for(const l of lines){
       if(l.z0>z+t)break;
       if(l.z<z-t)continue;
       const y=clamp(z-l.d,l.z0,l.z);
       inner=Math.min(inner,l.r0+(y-l.z0)*l.slope-Math.sqrt(Math.max(0,t*t-(y-z)**2)));
     }
     return Math.max(0,inner);
   }
   // Annular slices about a horizontal pivot. Split at the inner roof,
   // so changes of thickness cannot move a coarse row across a discontinuity.
   let volume=0,moment=0,I=0;
   for(const [a,b,N] of [[0,height-t,1024],[height-t,height,128]]){
     const dz=(b-a)/N;
     for(let j=0;j<N;j++){
       const z=a+(j+.5)*dz,x=radius(z)**2,y=cavity(z)**2;
       const dv=Math.PI*(x-y)*dz,lever=pin-z;
       volume+=dv;moment+=dv*lever;
       I+=dv*rho*(lever*lever+(x+y)/4+dz*dz/12)
     }
   }
   const mass=volume*rho,com=moment/volume;
   const mid=z=>(radius(z)+cavity(z))/2;
   // Equal slant-length rows for the side-wall transient, from rim to shoulder.
   const side=[[mid(0),0,0]];
   let slant=0,seatS=0,prev=0;
   for(let i=1;i<=512;i++){
     const z=2.565*scale*i/512,r=mid(z),[pr,pz]=side.at(-1);
     prev=slant;slant+=Math.hypot(z-pz,r-pr);
     side.push([r,z,slant]);
     if(pz<seat&&seat<=z)seatS=prev+(slant-prev)*(seat-pz)/(z-pz)
   }
   function interpolate(val,k,field){
     let a=0,b=side.length-1;
     while(a+1<b){let i=(a+b)>>1;if(side[i][k]<val)a=i;else b=i}
     return side[a][field]+(side[b][field]-side[a][field])*clamp((val-side[a][k])/(side[b][k]-side[a][k]),0,1)
   }
   const ring=2*Math.PI*mid(seat),lap=ring/c;
   return {D,t,scale,height,pin,volume,mass,com,I,boss:1.096*scale,arm:pin-seat,radius,cavity,
     ring,lap,slant,seatS,midRadius:s=>interpolate(s,2,0),arc:z=>interpolate(z,1,2),
     ratio:t/.030*(1.20/D)**2}
 }
 function model(p={}){
   const D=clamp(Number(p.diameter)||1.2,.90,1.8),mm=clamp(Number(p.thickness)||30,20,60);
   const key=D+'|'+mm;
   if(!cache.has(key)){
     if(cache.size>32)cache.delete(cache.keys().next().value);
     cache.set(key,build(D,mm/1000))
   }
   return cache.get(key)
 }
 const reference=model();
 const friction=.188*reference.I;
 return {rho,E,nu,c,bulk,shear,model,reference,friction}
})();

// A compressive Hunt–Crossley contact. Dimensionless integration gives
// the restitution, contact duration and waveform from the same trajectory.
// k (N m^-1.5) and damping are illustrative wood/bronze parameters.
function impactLaw(mu,speed,M){
  const v=Math.max(.0001,speed),k=1.16e9,loss=2.76*v**.19;
  const length=(mu*v*v/k)**.4,scale=length/v,dt=1/128;
  let x=0,u=1,peak=0;
  const f=(x,u)=>Math.pow(Math.max(0,x),1.5)*Math.max(0,1+loss*u);
  const data=[],compression=[],closing=[];
  let deepest=0,deepIndex=0;
  for(let j=0;j<1400;j++){
    if(x>deepest){deepest=x;deepIndex=j}
    compression.push(x*length);closing.push(u*v);
    const F=f(x,u);data.push(F);peak=Math.max(peak,F);
    const a=f(x+u*dt/2,u-F*dt/2),w=u-F*dt/2;
    x+=dt*w;u-=dt*a;
    if(x<=0&&u<0)break;
  }
  const e=Math.max(0,Math.min(1,-u)),J=mu*v*(1+e);
  const energy=.5*mu*v*v;
  const samples=64,shape=new Float64Array(samples);
  let total=0;
  for(let j=0;j<data.length;j++){shape[Math.floor(j*samples/data.length)]+=data[j];total+=data[j]}
  for(let j=0;j<samples;j++)shape[j]/=total||1;
  compression.push(0);closing.push(-e*v);
  const curve=Float64Array.from([...data,0],a=>a*mu*v/scale);
  const sample=(t)=>{
    const i=Math.max(0,Math.min(data.length,t/(scale*dt))),l=Math.floor(i),r=Math.min(data.length,l+1);
    const get=array=>array[l]+(array[r]-array[l])*(i-l);
    return {force:get(curve),depth:get(compression),impulse:mu*(v-get(closing))}
  };
  return {curve,sample,compression:deepest*length,turn:deepIndex*dt*scale,
    mu,velocity:v,energy,lost:energy*(1-e*e),bellMass:M,J,e,shape,contact:scale*data.length*dt,peak:peak*mu*v/scale}
}
function referenceImpact(p,speed){
  // The same contact Jacobians with the bell initially vertical.
  const {I,arm,mass}=Bronze.model(p);
  const inv=1/p.mass+arm**2/I; // unrestrained fixture, ropes go slack
  return impactLaw(1/inv,speed,mass)
}
class Pendulum{
 constructor(){this.clear()}
 fit(p){
  const geo=Bronze.model(p);
  if(this.geo!==geo){
    this.geo=geo;this.boss=geo.boss;this.arm=geo.arm;this.com=geo.com;this.inertia=geo.I;
  }
  return geo
 }
 clear(){
  this.angle=this.omega=this.phi=this.spin=this.tension=this.x=this.v=this.pull=0;
  this.gap=.77;this.fit({});this.flight=null;this.slack=this.lift=0;
  this.lastEnergy=this.lastSpeed=this.impulse=this.previousImpulse=0;
  this.dissipated=this.lastRestitution=this.contactTime=this.amplitude=this.charge=0;
  this.extension=-1;this.swingCount=0;this.phase=0;this.prompt=true;
  this.gripping=this.holding=this.manual=false;this.handForce=this.shoves=0;
  this.drive=0;
  this.sinceImpact=5;this.peakPhi=0;this.hitTheta=0;this.power=0;this.angularImpulse=0;this.impact=null;this.contact=null;this.contactForce=0;this.compression=0;
 }
 // A calibrated laboratory impact starts at contact with a still bell.
 testStrike(p,speed){
  this.clear();
  const h=referenceImpact(p,speed),L=p.length;
  this.angle=-Math.asin(this.gap/L);this.x=-this.gap;
  this.fit(p);
  const ca=Math.cos(this.angle);
  this.omega=-speed/(L*ca);this.v=-speed;
  this.beginContact(h,p,this.angle,0,this.omega,0,L*ca,-this.arm,true)
 }
 // During a few milliseconds the normal and moment arms are frozen at
 // impact. The integrated compressive force acts with opposite signs.
 beginContact(hit,p,a,b,va,vb,J1,J2,free=false){
   const G1=J1/(p.mass*p.length**2),G2=J2/this.inertia;
   this.contact={hit,a,b,va,vb,G1,G2,age:0};
   hit.logIn=J1*va;hit.bellIn=-J2*vb;
   hit.logOut=J1*(va+G1*hit.J);hit.bellOut=-J2*(vb+G2*hit.J);
   if(free){
     // A rope cannot supply an outward radial impulse. The two identical
     // suspensions unload together. Coordinates start at a suspension pin.
     const L=p.length,nx=Math.cos(b),ny=Math.sin(b);
     const x=L*Math.sin(a),y=-L*Math.cos(a),vx=-y*va,vy=x*va;
     this.contact.start={x,y,vx,vy,nx,ny};
     this.flight={x,y,vx,vy};
     hit.logOut=hit.logIn+hit.J/p.mass;
     hit.jump={y0:y,height:0,slack:0,time:0,caught:false,trace:[[0,0,0]]};
   }
   this.angularImpulse=J2*hit.J;this.impulse=hit.J;
   this.lastRestitution=hit.e;this.hitTheta=a;this.lastSpeed=hit.velocity;
   this.lastEnergy=hit.energy;this.dissipated=hit.lost;this.contactTime=hit.contact;
   this.impact=hit;this.sinceImpact=0;this.peakPhi=0;this.swingCount=0;
 }
 advanceContact(h,p){
   const q=this.contact,{hit,a,b,va,vb,G1,G2}=q,L=p.length;
   const t=q.age=Math.min(hit.contact,q.age+h);
   const {force,depth,impulse}=hit.sample(t);
   // The integral of J(t) is mu * (approach*t - compression).
   const area=hit.mu*(hit.velocity*t-depth);
   this.angle=a+va*t+G1*area;this.phi=b+vb*t+G2*area;
   this.omega=va+G1*impulse;this.spin=vb+G2*impulse;
   this.contactForce=force;this.compression=depth;
   const over=t>=hit.contact;
   if(over){this.contact=null;this.contactForce=this.compression=0}
   this.peakPhi=Math.max(this.peakPhi,Math.abs(this.phi));
   if(q.start){
     // Resolve the contact impulse along the face normal. Gravity parallel
     // to the face acts throughout, including the short contact interval.
     const {x,y,vx,vy,nx,ny}=q.start,ax=GRAVITY*ny*nx,ay=-GRAVITY*nx*nx;
     const f=this.flight;
     f.x=x+vx*t+nx*area/p.mass+.5*ax*t*t;
     f.y=y+vy*t+ny*area/p.mass+.5*ay*t*t;
     f.vx=vx+nx*impulse/p.mass+ax*t;
     f.vy=vy+ny*impulse/p.mass+ay*t;
     if(over){
       const d=this.faceGap(p);
       // Remove the small geometric drift without changing height.
       f.x-=d/Math.cos(this.phi)
     }
     this.trackFlight(p,t);
   }else{
     if(over){
       const err=this.separation(this.angle,this.phi,L,Math.sqrt(1-(this.gap/L)**2));
       this.angle-=err/(L*Math.cos(this.angle-this.phi))
     }
     this.x=L*Math.sin(this.angle);this.v=L*this.omega*Math.cos(this.angle)
   }
 }
 faceGap(p){
   const L=p.length,f=this.flight,base=Math.sqrt(L*L-this.gap**2);
   if(!f)return this.separation(this.angle,this.phi,L,base/L);
   return (this.boss+this.gap+f.x)*Math.cos(this.phi)+(base+f.y-this.arm)*Math.sin(this.phi)-this.boss
 }
 trackFlight(p,t){
   const {x,y,vx,vy}=this.flight,r=Math.hypot(x,y),L=p.length,j=this.impact.jump;
   this.x=x;this.v=vx;this.angle=Math.atan2(x,-y);
   this.omega=(x*vy-y*vx)/(r*r);
   this.lift=y+Math.sqrt(L*L-this.gap**2);
   this.slack=Math.max(0,L-r);
   j.time=t;j.height=Math.max(j.height,y-j.y0);j.slack=Math.max(j.slack,this.slack);
   j.trace.push([t,y-j.y0,this.slack]);
   this.updateEnergy(p,(vx*vx+vy*vy)/(2*GRAVITY)+L+y)
 }
 updateEnergy(p,head){
   const L=p.length;
   this.amplitude=Math.sqrt(Math.max(0,head*(2*L-head)));
   this.power=p.mass*GRAVITY*head;this.charge=Math.sqrt(head/(L-Math.sqrt(L*L-this.gap**2)));
   this.phase=Math.atan2(this.x*Math.sqrt(GRAVITY/L),this.v);
   this.prompt=!this.flight&&(this.charge<.035||(this.phase>=-1.56&&this.phase<=.59&&this.v>=0))
 }
 // Advance until the ropes regain their full length. Only the outward
 // radial velocity is lost on capture. The tangential motion survives.
 fly(h,force,p){
   const f=this.flight,{x,y,vx,vy}=f,L=p.length,g=GRAVITY,ax=force/p.mass;
   const j=this.impact.jump;
   const X=t=>x+t*(vx+.5*ax*t),Y=t=>y+t*(vy-.5*g*t);
   let t=h;
   const catchRope=Math.hypot(X(t),Y(t))>=L;
   if(catchRope){
     let a=0,b=t;
     for(let i=0;i<28;i++){
       const mid=(a+b)/2;
       if(Math.hypot(X(mid),Y(mid))<L)a=mid;else b=mid
     }
     t=b;
   }
   const k=this.geo.mass*g*this.com/this.inertia,d=Math.exp(-.5*Bronze.friction/this.inertia*t);
   const v=this.spin*d-.5*t*k*Math.sin(this.phi);
   this.phi+=v*t;this.spin=(v-.5*t*k*Math.sin(this.phi))*d;
   this.peakPhi=Math.max(this.peakPhi,Math.abs(this.phi));
   if(vy>0&&vy<g*t)j.height=Math.max(j.height,Y(vy/g)-j.y0);
   f.x=X(t);f.y=Y(t);f.vx+=ax*t;f.vy-=g*t;
   // The bell can swing back, or the user can push again before capture.
   // Resolve any tiny secondary overlap without adding a second sound.
   const gap=this.faceGap(p);
   if(gap<0){
     const c=Math.cos(this.phi),s=Math.sin(this.phi);
     const J2=-(this.boss+this.gap+f.x)*s+(f.y+Math.sqrt(L*L-this.gap**2)-this.arm)*c;
     const impulse=Math.max(0,-(f.vx*c+f.vy*s+J2*this.spin))/(1/p.mass+J2*J2/this.inertia);
     f.vx+=impulse*c/p.mass;f.vy+=impulse*s/p.mass;this.spin+=impulse*J2/this.inertia;
     f.x-=gap*c;f.y-=gap*s
   }
   this.trackFlight(p,j.time+t);
   if(catchRope&&this.slack<1e-8){
     const radial=Math.max(0,(f.x*f.vx+f.y*f.vy)/L);
     j.loss=.5*p.mass*radial*radial;j.caught=true;
     this.flight=null;this.slack=0;
     this.x=L*Math.sin(this.angle);this.v=L*this.omega*Math.cos(this.angle);
     this.updateEnergy(p,(L*this.omega)**2/(2*g)+L*(1-Math.cos(this.angle)))
   }
   return h-t
 }
 separation(q,t,L,ref){
  // The contact normal rotates with the bell face. Coordinates relative to its pivot.
  const x=this.boss+this.gap+L*Math.sin(q);
  const z=-this.arm+L*(ref-Math.cos(q));
  return x*Math.cos(t)+z*Math.sin(t)-this.boss
 }
 step(h,input,p,grasp=null){
  const L=p.length,m=p.mass,g=GRAVITY;
  const {I,mass:M}=this.fit(p);
  const ref=Math.sqrt(1-(this.gap/L)**2);
  if(this.contact){
    const dt=Math.min(h,this.contact.hit.contact-this.contact.age);
    this.sinceImpact+=dt;this.advanceContact(dt,p);h-=dt;
    if(h<1e-10)return 0
  }
  this.sinceImpact+=h;
  let grip=false,force=0;
  if(grasp){
    // A dragged hand holds a position, with gravity balanced as it would
    // be in a static hold. The available extra effort limits acceleration.
    // Brake in advance of the target instead of releasing on a timer.
    this.manual=true;this.holding=false;this.drive=0;
    const goal=Math.asin(Math.max(-.93,Math.min(.93,grasp.target/L)));
    const error=(goal-this.angle)*L,limit=(p.armForce||134)/m;
    const rate=Math.sign(error)*Math.min(5*Math.abs(error),Math.sqrt(1.45*limit*Math.abs(error)));
    const effort=16*(rate-L*this.omega)/Math.max(.35,Math.cos(this.angle));
    const load=this.flight?0:g*Math.tan(this.angle);
    force=m*(load+Math.max(-limit,Math.min(limit,effort)));
    this.handForce=Math.max(0,-force);this.tension=Math.max(0,force);
    this.extension=force>0?force/6400:-Math.min(.94,.26-force/112);
    this.gripping=force>0;
    this.pull+=(Math.min(1,this.tension/170)-this.pull)*(1-Math.exp(-h*24));
  }else{
    // The two buttons are independent continuous muscle efforts. The force
    // rises under load, and goes to zero at release. No stroke is scheduled.
    const desired=Math.max(-1,Math.min(1,input));
    const before=this.drive;
    if(this.manual||this.drive*desired<0)this.drive=0;
    this.manual=false;
    if(desired>0&&before<=0)this.swingCount++;
    if(desired<0&&before>=0)this.shoves++;
    this.drive=desired?desired+(this.drive-desired)*Math.exp(-h/.068):0;
    grip=this.gripping=desired>0;
    if(!grip)this.holding=false;
    const pullMax=p.armForce||134;
    const pushMax=pullMax*.90;
    this.tension=this.holding?m*g*Math.tan(this.angle):pullMax*Math.max(0,this.drive);
    this.handForce=pushMax*Math.max(0,-this.drive);
    force=this.tension-this.handForce;
    this.pull+=(Math.min(1,this.tension/pullMax)-this.pull)*(1-Math.exp(-24*h));
    this.extension=grip?this.tension/6400:-1;
  }
  while(this.flight){
    h=this.fly(h,force,p);
    if(h<1e-10)return 0
  }
  // Strang-split viscous drag and kick-drift-kick integration. No small-angle approximation.
  const A=this.angle,B=this.phi,moment=q=>((force/m)*Math.cos(q)-g*Math.sin(q))/L;
  const k=M*g*this.com/I,drag=Math.exp(-(.084+.007*Math.abs(this.omega))*.5*h);
  const bdrag=Math.exp(-.5*Bronze.friction/I*h);
  let va=this.omega*drag+.5*h*moment(A),vb=this.spin*bdrag-.5*h*k*Math.sin(B);
  let a=A+h*va,b=B+h*vb,hit=0;
  if(this.separation(a,b,L,ref)<0){
    let l=0,r=h;
    for(let i=0;i<15;i++){
      const t=(l+r)/2;
      if(this.separation(A+t*va,B+t*vb,L,ref)>0)l=t;else r=t
    }
    a=A+va*l;b=B+vb*l;
    const J1=L*Math.cos(a-b);
    const J2=-(this.boss+this.gap+L*Math.sin(a))*Math.sin(b)+(-this.arm+L*(ref-Math.cos(a)))*Math.cos(b);
    const approach=-(J1*va+J2*vb);
    if(approach>0){
      const inv=J1*J1/(m*L*L)+J2*J2/I,mu=1/inv;
      if(approach>.05&&this.sinceImpact>.32){
        // With no hand on the timber an inward radial impulse unloads
        // the ropes. For a grazing tap the supports may stay taut.
        let free=!grasp&&Math.abs(input)<1e-6&&Math.sin(a-b)<0;
        let contact=impactLaw(free?1/(1/m+J2*J2/I):mu,approach,M);
        if(free){
          const t=contact.contact,c=Math.cos(b),s=Math.sin(b);
          const x=L*(Math.sin(a)+t*va*Math.cos(a)),y=L*(-Math.cos(a)+t*va*Math.sin(a));
          const d=contact.mu*approach*t/m;
          if(Math.hypot(x+c*d+.5*g*c*s*t*t,y+s*d-.5*g*c*c*t*t)>=L){
            free=false;contact=impactLaw(mu,approach,M)
          }
        }
        this.beginContact(contact,p,a,b,va,vb,J1,J2,free);
        this.advanceContact(h-l,p);this.sinceImpact=h-l;
        return approach
      }
      // Constraint reaction for a resting contact or a numerically tiny tap.
      const impulse=mu*approach;
      va+=J1*impulse/(m*L*L);vb+=J2*impulse/I;
    }
    a+=va*(h-l);b+=vb*(h-l);
    const pen=-this.separation(a,b,L,ref);
    if(pen>0)a+=pen/Math.max(.1,L*Math.cos(a-b))
  }
  if(a>1.07){a=1.07;va=Math.min(0,-.12*va)}
  this.angle=a;this.phi=b;this.omega=(va+.5*h*moment(a))*drag;
  // A unilateral catch at the far turning point leaves the bell free.
  // Static equilibrium T cos(theta) = mg sin(theta) does no work.
  if(grip && (this.holding || (a>0 && this.omega<=0 && this.v>0 && !hit))){
    this.holding=true;this.omega=0;
    this.tension=m*g*Math.tan(a);this.extension=this.tension/6400;
  }
  this.spin=(vb-.5*h*k*Math.sin(b))*bdrag;this.peakPhi=Math.max(this.peakPhi,Math.abs(b));
  this.x=L*Math.sin(a);this.v=L*this.omega*Math.cos(a);
  const head=this.omega**2*L*L/(2*g)+L*(1-Math.cos(a));
  this.updateEnergy(p,head);
  return hit
 }
}
// A gesture is a change of state, not a decaying throttle. Integrate signed
// acceleration over each move. Braking at the end of a pull cancels its
// velocity, but only a further forward movement releases the held rope.
class Hand {
  constructor(){this.reset()}
  reset(){
    this.gravity=null;this.base=0;this.low=0;this.v=0;this.level=0;this.last=0;
    this.ready=false;this.samples=0;this.avg=0;this.rest=0;this.t=0;
    this.prev=null;this.older=null;this.settle=0;this.pushLeft=0;
  }
  release(){
    this.level=this.low=this.v=this.pushLeft=0;this.settle=.38;
    this.prev=this.older=null;
  }
  update(ev,now,sensitivity,sign,buzz=false) {
    const z=ev.acceleration?.z,raw=ev.accelerationIncludingGravity?.z;
    if(!Number.isFinite(z)&&!Number.isFinite(raw))return;
    const dt=Math.min(.066,Math.max(.004,(now-this.last)*.001||.016));
    this.last=now;this.samples++;
    this.gravity??=raw||0;
    if(Number.isFinite(raw)){
      const rate=ev.rotationRate,grav=ev.accelerationIncludingGravity;
      if(rate&&Number.isFinite(rate.beta)&&Number.isFinite(rate.gamma)&&Number.isFinite(grav.x)&&Number.isFinite(grav.y)){
        this.gravity+=Math.max(-.65,Math.min(.65,(grav.x*rate.gamma-grav.y*rate.beta)*dt*Math.PI/180))
      }
      this.gravity+=(raw-this.gravity)*(1-Math.exp(-dt*(this.ready?.11:3)));
    }
    const a=Number.isFinite(z)?z:raw-this.gravity;
    if(!this.ready){
      this.avg+=Math.min(1,Math.max(-1,a));this.t+=dt;
      if(this.t>.42&&this.samples>=5){this.ready=true;this.base=this.avg/this.samples}
      return
    }
    const reading=(a-this.base)*sign;
    this.prev??=reading;this.older??=reading;
    const median=Math.max(Math.min(this.prev,this.older),Math.min(reading,Math.max(this.prev,this.older)));
    this.older=this.prev;this.prev=reading;
    const u=Math.max(-12,Math.min(12,median));
    this.low+=(u-this.low)*(1-Math.exp(-dt*32));
    this.rest=Math.abs(u)<(buzz?.52:.25)?this.rest+dt:0;
    this.pushLeft=Math.max(0,this.pushLeft-dt);this.settle=Math.max(0,this.settle-dt);
    if(this.level<0&&!this.pushLeft)this.level=0;
    if(this.rest>.105){
      // Zero velocity without clearing the grip while the phone is at rest.
      this.v=this.low=0;this.base+=sign*median*(1-Math.exp(-dt*1.5));
      return
    }
    if(this.settle){this.v=0;return}
    const acc=Math.sign(this.low)*Math.max(0,Math.abs(this.low)-(buzz?.22:.12));
    this.v=Math.max(-2.7,Math.min(2.7,this.v+acc*dt));
    const speed=this.v*sensitivity;
    if(speed>.18)this.level=Math.max(this.level,Math.min(1,.42+speed*1.28));
    if(speed<-(this.level>0?.21:.26)){
      this.level=-Math.min(1,.5-speed*1.3);this.v=0;this.pushLeft=.27;this.settle=.74;
    }
  }
}
if(typeof module!=='undefined')module.exports={Bronze,Pendulum,Hand,referenceImpact,impactLaw};
