'use strict';
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const mix=(x,y,k)=>x+(y-x)*k;
const tau=Math.PI*2;
class Pavilion{
 constructor(canvas){
   this.c=canvas;this.g=canvas.getContext('2d',{alpha:false});
   this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
   this.dust=Array.from({length:280},()=>[Math.random(),Math.random(),.1+Math.random()**2,Math.random()*6.28]);
   this.impacts=[];this.echoView=new EchoView();this.shock=new Instruments.Shock();this.resize();window.addEventListener('resize',()=>this.resize());
   this.textures={};
   const sources={valley:'sky.webp',trees:'forest.webp',hall:'hall.webp',tower:'pagoda.webp',bell:'bell.webp',wood:'wood.webp',bellZ:'bell-z.png',woodZ:'wood-z.png',hallZ:'hall-z.png'};
   for(const [k,url] of Object.entries(sources)){
     const img=this.textures[k]=new Image();img.src=url;
     img.onerror=()=>{document.getElementById('hint').textContent='素材を読み込めません。ページを再読み込みしてください。'}
   }
 }
 resize(){
   const w=this.w=this.c.clientWidth,h=this.h=this.c.clientHeight;
   this.d=Math.min(2,devicePixelRatio||1,1960/Math.max(w,h));
   this.c.width=Math.round(w*this.d);this.c.height=Math.round(h*this.d);
   this.g.setTransform(this.d,0,0,this.d,0,0);
   this.mobile=w<=h;this.cached=false;this.still=null;this.lastFrame=-9;
 }
 cache(){
   if(this.cached)return true;
   if(this.w<2||this.h<2)return false;
   const t=this.textures;
   if(Object.values(t).some(img=>!img.complete||!img.naturalWidth))return false;
   const w=this.w,h=this.h,m=this.mobile,d=this.d,ar=w/h;
   this.bx=w*(m?.328:.357);this.by=h*(m?(this.lab?.388:.354):.347);
   this.s=m?Math.min(w*.264,h*(this.lab?.11:.148)):Math.min(h*.181,w*.15);

   this.woodScale=m?.89:1;
   this.bell=new DepthPlate(t.bell,t.bellZ,2.8);
   this.timber=new DepthPlate(t.wood,t.woodZ,4.2);
   this.frame=new DepthPlate(t.hall,t.hallZ,2,true);
   this.bell.size(Math.min(870,Math.ceil(this.s*d*2.8*1.16)));
   this.timber.size(Math.min(1100,Math.ceil(this.s*this.woodScale*d*4.2*1.08)));
   this.frame.size(Math.min(2350,Math.round(Math.max(w,1.45*h)*d*1.15)));
   this.cached=true;return true
 }
 ring(time,strength,beat,tail,contact,cfg){
   const body=Bronze.model(cfg),slowdown=Number(cfg.slowdown)||1000;
   this.impacts.push({time,strength,beat,tail,contact,body,slowdown,duration:3*body.lap,
     echo:cfg.echo/100,routes:landscape(cfg.temp)});
   this.impacts=this.impacts.slice(-8)
 }
  glow(x,y,r,intensity,c='255,190,85'){
    if(r<1||intensity<=.003)return;
    const g=this.g,k=g.createRadialGradient(x,y,0,x,y,r);
    k.addColorStop(0,'rgba('+c+','+clamp(intensity)+')');k.addColorStop(.35,'rgba('+c+','+clamp(intensity*.44)+')');k.addColorStop(1,'rgba('+c+',0)');
    g.fillStyle=k;g.fillRect(x-r,y-r,2*r,2*r)
  }
  // A quadratic hanging line with twisted fibers, sampled at equal-ish spacing.
  line(x0,y0,x1,y1,width,bend=0,sag=0){
    const g=this.g,l=Math.hypot(x1-x0,y1-y0);
    if(l<1||Math.min(x0,x1)+Math.min(0,bend)>this.w*1.7+width)return;
    const X=(x0+x1)*.5+bend,Y=(y0+y1)*.5+sag;
    const p=new Path2D();p.moveTo(x0,y0);p.quadraticCurveTo(X,Y,x1,y1);
    g.save();g.lineCap='round';g.lineWidth=width+1;g.strokeStyle='#281a12';g.stroke(p);
    g.lineWidth=width*.88;g.strokeStyle='#6b482a';g.stroke(p);
    g.lineWidth=width*.55;g.strokeStyle='#a77c47';g.stroke(p);
    const n=Math.max(4,Math.min(280,Math.round(l/(width*.44))));
    const fiber=new Path2D(),shade=new Path2D();
    for(let j=0;j<n;j++){
      const a=(j+.5)/n,b=1-a,xx=(x0*b+2*X*a)*b+x1*a*a,yy=(y0*b+2*Y*a)*b+y1*a*a;
      const dx=(X-x0)*b+(x1-X)*a,dy=(Y-y0)*b+(y1-Y)*a;
      const f=width*.38/(Math.hypot(dx,dy)||1),u=f*(dy+.6*dx),v=f*(-dx+.6*dy);
      shade.moveTo(xx-u,yy-v);shade.lineTo(xx+u,yy+v);
      fiber.moveTo(xx-u,yy-v-width*.14);fiber.lineTo(xx+u*.33,yy+v*.33-width*.14)
    }
    g.lineWidth=width*.18;g.strokeStyle='#392619c9';g.stroke(shade);
    g.lineWidth=width*.16;g.strokeStyle='#e7bd7cb8';g.stroke(fiber);g.restore()
  }
  snow(t,front){
    const g=this.g,w=this.w,h=this.h;t*=this.reduced?.24:1;
    g.fillStyle='#e8f6ff';
    for(const [a,b,d,k] of this.dust){
      if((d>.83)!==front)continue;
      if(w<700&&k>4.6)continue;
      const u=(b+t*(.021+d*.044))%1,x=(((a+.06*Math.sin(t*.47+k)+.15*u)+1)%1)*w,y=h*(u*.87-.075);
      const radius=(.65+d*1.44)*clamp(w/1000,.73,1.12);
      const opacity=(.39+.14*Math.cos(t*1.5+k))*(1-clamp((u-.69)*3.8))*(front?.62:.88);
      g.globalAlpha=opacity;
      g.beginPath();g.arc(x,y,radius,0,tau);g.fill();
      if(front){g.globalAlpha=opacity*.24;g.beginPath();g.arc(x,y,radius*1.9,0,tau);g.fill()}
    }
    g.globalAlpha=1;
  }
  scenery(t,follow){
    const {g,w,h,mobile:m,textures:im}=this;
    const H=Math.max(h*1.015,w*.513),W=H*2;
    const left=(w-W)*.5;
    const skyX=left-(m?.325*h-.191*w:.043*h)-follow*.04;
    g.fillStyle='#0a1426';g.fillRect(0,0,w,h);
    this.echoView.terrain(g,w,h,m,follow,im.valley,skyX,-(H-h)*.18,W,H);
    const hit=this.impacts.at(-1);
    if(!this.lab||this.waves)this.echoView.flash(g,w,h,hit,hit?t-hit.time:999,this.waves);
    g.drawImage(im.trees,skyX,-(H-h)*.18,W,H);
    const tw=Math.min(.119*h,.168*w),tx=m?w*.706-follow*.057:w*.683-follow*.052,ty=.575*h;
    g.save();g.globalAlpha=.8;
    g.drawImage(im.tower,tx-tw*.5,ty-2*tw,tw,tw*2);
    // A stand of cedars masks the far terrace at the foot of the pagoda.
    if(!this.grove){
      const plant=this.grove=document.createElement('canvas');plant.width=480;plant.height=220;
      const r=plant.getContext('2d');let seed=2481;
      const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
      for(let i=0;i<120;i++){
        const x=24+random()*432,k=Math.abs(x-240)/216;
        const h=(40+random()*59+k*62)*(1-k**7);
        const y=148+random()*22-h;
        r.fillStyle=['#0c1c34','#13233a','#1b3150','#122640'][Math.floor(random()*4)];
        for(let b=0;b<18;b++){
          const a=(b+2)/20,p=h*(.02+.104*a)*(.75+random()*.53);
          r.beginPath();r.moveTo(x,y+(a-.224)*h);
          r.lineTo(x-p,y+a*h);r.lineTo(x,y+a*h-.044*h);r.lineTo(x+p,y+a*h*.982);r.fill();
          r.fillStyle=b%4?'#142844':'#2e4463'
        }
      }
      r.globalCompositeOperation='destination-in';let f=r.createLinearGradient(0,0,0,220);
      f.addColorStop(0,'white');f.addColorStop(.48,'white');f.addColorStop(.8,'transparent');
      r.fillStyle=f;r.fillRect(0,0,480,220);
    }
    g.drawImage(this.grove,tx-tw*1.2,ty-.49*tw,tw*2.4,tw*1.1);
    g.globalAlpha=.8;
    this.glow(tx,ty-tw*.7,tw*.65,.25,'255,119,40');
    g.restore();
    // Perspective frame and reflected lantern light, with depth parallax.
    const fw=Math.max(1.3*h,w*1.046),fx=(w-fw)*.5+(m?Math.min(w*.33,(fw-w)*.48):0)-follow*.185;
    const fr=this.frame.project(-follow*.11*this.frame.w/fw,0);
    g.drawImage(fr,fx,0,fw,h*1.01);
    for(const ix of [-1,1]){
      const lx=fx+fw*(.5+ix*.274),ly=.265*h;
      this.glow(lx,ly,h*.191,.32+.016*Math.sin(2.009*t+ix),'255,132,41');
      this.glow(lx,ly,h*.09,.37+.024*Math.cos(t*4.2-ix),'255,186,60');
    }
  }
  // Project a 3D occluder hull from the temple's high lights onto z=0.
  shadows(b,x,y,ws,S,ratio){
    const g=this.g,w=this.w,h=this.h,foot=Math.max(.701*h,this.by+S*1.95*ratio);
    g.save();g.beginPath();g.rect(-w,Math.min(foot,.7*h),3*w,h);g.clip();
    const center=this.bx+S*this.disp;
    const shadow=(ox,oy,rx,ry,a,alpha)=>{
      g.save();g.translate(ox,oy);g.rotate(a);g.scale(1,ry/rx);
      const f=g.createRadialGradient(0,0,0,0,0,rx);f.addColorStop(0,'rgba(0,3,9,'+alpha+')');f.addColorStop(.66,'rgba(0,3,8,'+alpha*.75+')');f.addColorStop(1,'rgba(0,4,12,0)');
      g.fillStyle=f;g.fillRect(-rx,-rx,2*rx,2*rx);g.restore()
    };
    shadow(center,foot+S*.18,S*1.54*ratio,S*.44*ratio,0,.71);
    shadow(center-S*.14,foot+S*.37,S*1.87*ratio,S*.61*ratio,-.11,.41);
    const q=b.x+b.gap;
    for(const side of [-1,1]){
      const lit=[side*3.7,1.6,4.9],axis=[.74464,-.66746];
      const project=(radius,z)=>{
        const k=lit[2]/(lit[2]-z);
        const X=lit[0]+k*(radius*axis[0]-lit[0]),Y=lit[1]+k*(radius*axis[1]-lit[1]);
        return [this.bx+S*X,foot+S*(.155-.273*Y)]
      };
      const v=1.2+this.rise;
      const A=project(1.10*ratio+q,v),B=project(1.1*ratio+q+3.82,v);
      const r=Math.hypot(A[0]-B[0],A[1]-B[1]);
      shadow((A[0]+B[0])*.5,(A[1]+B[1])*.5,r*.65,S*(.154+.046*v),Math.atan2(B[1]-A[1],B[0]-A[0]),.40);
      const P=project(-.2+this.disp,.87);
      shadow(P[0],P[1],1.51*S*ratio,.39*S*ratio,0,.33)
    }
    g.restore();
  }
  chain(x,end,S){
    const g=this.g,r=.086*S,size=.22*S;
    g.save();g.lineCap='round';
    for(let k=0;k<18&&end-k*size>-.19*S;k++){
      const cy=end-k*size;
      const color=g.createLinearGradient(x-r,cy,x+r,cy);
      for(const [f,c] of [[0,'#c28341'],[.24,'#342a25'],[.62,'#171e22'],[.91,'#626365'],[1,'#242c35']])color.addColorStop(f,c);
      g.beginPath();g.ellipse(x,cy,k%2?r:r*.46,S*.171,k%2?-.07:.11,0,tau);g.strokeStyle='#140e0b';g.lineWidth=S*.064;g.stroke();g.strokeStyle=color;g.lineWidth=S*.046;g.stroke()
    }
    g.restore()
  }
  draw(now,b,p){
    const w=this.w,h=this.h,g=this.g,dt=now-this.lastFrame;
    if(this.lab!==p.lab){this.lab=p.lab;this.cached=false}
    this.waves=p.lab&&p.cfg.viewSound;
    if(!this.cache()){
      g.fillStyle='#0d1724';g.fillRect(0,0,w,h);
      g.fillStyle='#eed29b';g.font='17px serif';g.textAlign='center';g.fillText('鐘楼を読み込み中…',w*.5,h*.4);return
    }
    if(dt<(!b.flight&&Math.abs(b.v)<.035&&Math.abs(b.spin)<.006?.031:.013))return;
    this.lastFrame=now;
    // Keep the reference camera and sky fixed. Frame oversized bells by
    // fitting the apparatus as a group. The lip and impact boss scale together.
    const ratio=p.lab?Bronze.model(p.cfg).D/1.2:1;
    const S=this.s/Math.max(1,ratio/1.07),K=S*ratio,m=this.mobile;
    const fx=this.bx+K*.816,fy=this.by+K*.904,d=b.x+b.gap;
    const z=Math.sin(.84),y=Math.cos(.84)*Math.sin(.205);
    const rise=this.rise=b.flight?b.lift:p.length*(Math.cos(Math.asin(b.gap/p.length))-Math.cos(b.angle));
    const ws=this.woodScale*S*(1+.043*b.x);
    const X=fx+S*z*d,Y=fy+S*(y*d-rise*.979);
    const follow=Math.max(0,X+.69*z*ws-w*(m?.89:.94));
    const scale=m?1-.123*clamp((b.x+.15)/1.2):1;
    const pan=follow*scale-(1-scale)*(w*.89-this.bx);
    // Composite static scenery just once whenever the camera is at rest.
    // Reproject live during camera motion and for each visible hillside echo.
    const flash=this.impacts.at(-1);
    const echoing=flash&&flash.echo&&(!this.lab||this.waves)&&now-flash.time<2.65;
    if(Math.abs(pan)>.16||echoing)this.scenery(now,pan);
    else{
      if(!this.still){
        const cache=this.still=document.createElement('canvas');
        cache.width=this.c.width;cache.height=this.c.height;
        this.g=cache.getContext('2d',{alpha:false});
        this.g.setTransform(this.d,0,0,this.d,0,0);
        try{this.scenery(now,0)}finally{this.g=g}
      }
      g.save();g.resetTransform();g.drawImage(this.still,0,0);g.restore()
    }
    if(p.snow)this.snow(now,false);
    g.save();g.translate(this.bx-pan,this.by);g.scale(scale,scale);g.translate(-this.bx,-this.by);
    const last=this.impacts.at(-1),age=last?now-last.time:999;
    const pulse=last?last.strength*resonance(age,last.beat,last.tail):0;
    const tremor=this.reduced?0:pulse*Math.exp(-age*5)*Math.sin(age*64)*.0037;
    const phi=b.phi+tremor;
    const bossShift=2.228*Math.sin(phi)+1.096*(Math.cos(phi)-1);
    const bossLift=1.096*Math.sin(phi)+2.228*(1-Math.cos(phi));
    this.disp=ratio*bossShift*z;
    this.shadows(b,X,Y,ws,S,ratio);
    const yaw=pan/w*.042,mat=pinFrame(phi,yaw);
    const px=this.bx,py=this.by-1.424*K;
    this.chain(px,py+.032*K,K);
    // Visible depth is rigidly rotated around the suspension pin.
    const shell=this.bell.project(mat.x*this.bell.w/2.8,mat.y*this.bell.w/2.8);
    g.save();g.translate(px,py);g.transform(mat.a,mat.b,mat.c,mat.d,0,0);
    g.drawImage(shell,-K*1.4,-K*.676,K*2.8,K*4.2);
    if(p.lab&&p.cfg.viewShock&&last)this.shock.draw(g,age,last,this.bell,K);
    g.restore();
    const impactX=fx+S*this.disp,impactY=fy+K*(y*bossShift-.979*bossLift);
    g.save();g.globalCompositeOperation='screen';
    this.glow(impactX,impactY,.36*S,pulse*.36*Math.exp(-age*1.55));
    this.glow(impactX,impactY,1.05*S,pulse*.12);
    if(!this.reduced&&age<1.9){
      for(let k=0;k<28;k++){
        const a=k*2.40,r=S*(.12+.081*(k%9))*(1-Math.exp(-age*3.5));
        this.glow(impactX+r*Math.cos(a),impactY+r*Math.sin(a)-age*.15*S,1.25+k%4,pulse*.84*Math.exp(-age*2.1))
      }
    }
    g.restore();
    const k=(m?.91:Math.min(1.28,Math.max(.76,h/810)))/scale;
    const o={mapRect:p.mapRect,w,h,k,m,X,Y,z,y,ws,px,py,scale,pan,bx:this.bx,by:this.by,S,L:p.length,impactX,impactY};
    const viz=p.lab&&p.cfg.viewForce,heat=p.lab&&p.cfg.viewRope;
    const st=p.lab?Instruments.state(b,p.cfg):null;
    if(!p.lab||this.waves)this.echoView.rings(g,o,last,age,this.waves);
    for(const u of [.701,3.838]){
      const ax=X+u*z*ws,ay=Y+(u*y-.345)*ws;
      const anchorX=fx+S*z*b.gap+u*z*S*this.woodScale;
      const anchorY=fy+S*(y*b.gap-p.length*Math.cos(Math.asin(b.gap/p.length))*.979)+(u*y-.345)*S*this.woodScale;
      const anchorTop=p.lab?Math.max(.13*h,anchorY):Math.min(-h*.11,anchorY);
      if(p.lab){
        this.line(anchorX,-.04*h,anchorX,anchorTop,ws*.053);
        Instruments.circle(g,anchorX,anchorTop,ws*.046,'#a6814b',1.4*k)
      }
      // A shallow quadratic with excess arc length 2*bend²/(3*length).
      const bow=-S*Math.sqrt(1.5*p.length*b.slack);
      const bend=bow*Math.cos(b.angle),sag=bow*Math.sin(b.angle);
      this.line(anchorX,anchorTop,ax,ay,ws*.048,bend,sag);
      if(heat)Instruments.rope(g,anchorX,anchorTop,ax,ay,ws*.048,st.support,1000,k,bend,sag);
      if(u===.701)o.origin=[anchorX,anchorTop]
    }
    const slack=clamp(-b.extension/.68),anchor=X+.72*z*ws,handleY=Y+(.72*y+.331)*ws;
    const right=(w*(m?.48:.504)+pan-this.bx)/scale+this.bx;
    const grab=p.grasp;
    const hx=grab?(grab.x+pan-this.bx)/scale+this.bx:right+S*.2*b.pull;
    const hy=grab?(grab.y-this.by)/scale+this.by:h/scale+S*.08;
    const bend=-S*slack*(.52-.084*Math.sin(now*1.9))+S*b.v*.065*slack;
    this.line(anchor,handleY,hx,hy,ws*.068,bend,slack*.42*S);
    if(heat){
      if(!slack)Instruments.rope(g,anchor,handleY,hx,hy,ws*.068,b.tension,1000,k);
      else{
        g.save();g.lineWidth=3*k;g.strokeStyle='#6584ffb8';g.beginPath();
        g.moveTo(anchor,handleY);g.quadraticCurveTo((anchor+hx)*.5+bend,(handleY+hy)*.5+slack*.42*S,hx,hy);g.stroke();g.restore()
      }
    }
    if(grab){
      this.line(hx,hy,hx-.14*S,hy+S*.44,ws*.068,-S*.08,.07*S);
      Instruments.circle(g,hx,hy,11*k,'#ffe7a5',2*k);
      Instruments.circle(g,hx,hy,4*k,'#fff7d8',1,true)
    }
    const log=this.timber.project((yaw+.009*b.x)*this.timber.w/4.2,-rise*.013*this.timber.w/4.2);
    g.drawImage(log,X-.4*ws,Y-(.945-1.5*Math.sin(.205)+.045*Math.cos(.205))*ws,ws*4.2,ws*1.89);
    if(viz)Instruments.vectors(g,b,st,o);
    g.restore();
    if(p.snow)this.snow(now,true)
  }
}
