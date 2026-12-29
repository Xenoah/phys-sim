'use strict';
// An observer-centred panoramic view and a tilted orthographic plan.
// Travel times are offsets from the direct arrival. Both use the audio taps.
class EchoView {
 constructor(){
   this.mapView=RidgeWorld.view(true,false);
   this.map=null;this.surface=null;
 }
 terrain(g,w,h,m,pan,sky,x,y,W,H){
   const key=w+' '+h;
   if(this.key!==key){
     this.key=key;this.view=RidgeWorld.view(false,m);
     const width=Math.min(1900,Math.round(w*1.31));
     this.surface=RidgeWorld.render(width,Math.min(1340,Math.round(h*1.26)),this.view);
   }
   this.shift=pan*.048;
   g.drawImage(sky,x,y,W,H);
   g.drawImage(this.surface,-this.shift-w*.025,0,w*1.05,h)
 }
 flash(g,w,h,hit,age,show){
   if(!hit||age<0||age>2.65||!hit.echo)return;
   const {circle,line,clip,blue,gold}=Instruments;
   g.save();g.globalCompositeOperation='lighter';
   for(const r of hit.routes){
     const [a,b]=this.view(r.x,r.y,r.z);
     const x=a*w*1.05-w*.025-this.shift,y=b*h,after=age-r.incident;
     if(after<0||after>.96)continue;
     const magnification=130/r.back;
     const rr=h*(.006+after*.095)*magnification,alpha=(1-after/.96)**2*hit.echo*(show?1:.68);
     g.globalAlpha=alpha;
     const light=g.createRadialGradient(x,y,0,x,y,rr*2.6);
     light.addColorStop(0,'#ffd48ada');light.addColorStop(.36,'#f9b46755');light.addColorStop(1,'#ffac5100');
     g.fillStyle=light;g.fillRect(x-rr*3,y-rr*3,rr*6,rr*6);
     for(let j=0;j<3;j++){
       const R=rr-h*.009*magnification*j;if(R<0)continue;
       g.beginPath();g.ellipse(x,y,R,R*.53,-Math.atan2(r.x,-r.z)*.28,0,2*Math.PI);
       g.lineWidth=show?1.4:.9;g.strokeStyle=gold;g.stroke();
     }
   }
   g.restore()
 }
 // The arrival clock is exact. Compress the depth range for legibility:
 // perspective projects a segment with endpoints at depths 1 and 1+k.
 static perspective(fraction,range){
   const k=range/65,z=1+k*fraction;
   return {t:fraction*(1+k)/z,size:1/z}
 }
 rings(g,p,hit,age,show){
   if(!hit||age<0||age>2.35)return;
   const {S,impactX,impactY}=p;
   const {circle,blue,gold,clip}=Instruments;
   const worldX=x=>p.bx+(x+p.pan-p.bx)/p.scale;
   const worldY=y=>p.by+(y-p.by)/p.scale;
   g.save();g.globalCompositeOperation='screen';
   const intensity=(.46+.54*hit.strength)*(show?1:.59);
   // Project a packet of curved wave fronts. On return it approaches
   // the listener and grows out of frame instead of restarting at the bell.
   for(const r of hit.routes){
     if(!hit.echo||age>r.delay+.42)continue;
     const [a,b]=this.view(r.x,r.y,r.z);
     const farX=worldX(p.w*(a*1.05-.025)-this.shift),farY=worldY(b*p.h);
     for(let j=3;j>=0;j--){
       const t=age-j*.024;
       if(t<0||t>r.delay+.29)continue;
       const out=t<r.incident,travel=out?r.incident:r.delay-r.incident;
       const frac=clip((out?t:r.delay-t)/travel);
       const {t:u,size}=EchoView.perspective(frac,out?r.to:r.back);
       const x0=out?impactX:worldX(p.w*.5),y0=out?impactY:worldY(p.h*.61);
       const dx=farX-x0,dy=farY-y0;
       const x=x0+u*dx,y=y0+u*dy,after=Math.max(0,t-r.delay);
       const len=Math.hypot(dx,dy);
       const front=out?blue:gold,alpha=hit.echo*intensity*(1-.185*j)*clip(t/.07)*clip(1-after/.29);
       const radius=S*(.245*size+.018)*(out?.9:1.34)+S*after*4.5;
       const squash=clip(.99-.63*len/p.w,.38,.95);
       g.save();g.translate(x,y);g.rotate(Math.atan2(dy,dx)+(out?0:Math.PI));
       g.strokeStyle=front;g.fillStyle=front;
       g.globalAlpha=alpha*(.19+.22*size);g.lineWidth=(.7+size*3.2)*p.k;
       g.beginPath();g.ellipse(0,0,radius*squash,radius,0,0,Math.PI*2);g.stroke();
       g.globalAlpha=alpha*(.52+.4*size);g.lineWidth=(.68+1.55*size)*p.k;
       g.beginPath();g.ellipse(0,0,radius*squash,radius,0,-1.32,1.32);g.stroke();
       if(j===0&&after===0){
         g.shadowColor=front;g.shadowBlur=5+10*size;
         circle(g,0,0,(1.3+3.4*size)*p.k,front,1,true);
         circle(g,0,0,(.7+1.6*size)*p.k,'#ffffff',1,true)
       }
       g.restore()
     }
   }
   if(show&&age<.43){
     for(let j=0;j<3;j++){
       const t=age-j*.034;if(t<=0)continue;
       const radius=t*hit.routes[0].c*S*.024;
       g.globalAlpha=.62*(1-age/.43)**2;
       g.strokeStyle=blue;g.lineWidth=1.6*p.k;
       g.beginPath();g.ellipse(impactX,impactY,radius*.71,radius,-.22,0,Math.PI*2);g.stroke()
     }
   }
   g.restore()
 }
 chart(canvas,now,hit,cfg){
   if(!canvas||canvas.hidden||!canvas.getContext)return;
   const idle=!hit||now-hit.time>=2.5;
   // Scale the legends only. Keep the projection and route coordinates fixed.
   const compact=canvas.clientWidth<255;
   const still=idle?cfg.temp+'|'+cfg.echo+'|'+compact:'';
   if(still&&this.previous===still)return;
   this.previous=still;
   if(!this.map)this.map=RidgeWorld.render(canvas.width,canvas.height,this.mapView,true);
   if(this.temp!==cfg.temp){this.temp=cfg.temp;this.routes=landscape(cfg.temp)}
   const g=canvas.getContext('2d'),w=352,h=156;
   const {line,circle,label,arrow,clip,gold,blue,white}=Instruments;
   g.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
   g.fillStyle='#06121f';g.fillRect(0,0,w,h);
   g.globalAlpha=.94;g.drawImage(this.map,0,0,w,h);g.globalAlpha=1;
   const [ox,oy]=[176,140];
   const age=hit?now-hit.time:99,routes=age<2.5?hit.routes:this.routes;
   const enabled=age<2.5?hit.echo:cfg.echo/100;
   g.save();
   for(let i=1;i<=6;i++){
     g.beginPath();g.ellipse(ox,oy,i*35.4,i*15.5,0,0,Math.PI*2);
     g.strokeStyle='#bbdeff2a';g.lineWidth=.7;g.stroke()
   }
   function ripple(cx,cy,r,c,amplitude){
    if(r<=0)return;
    g.save();g.globalAlpha=clip(amplitude);
    for(let i=0;i<3;i++){
     const R=(r-i*8)*.708;if(R<=0)break;
     g.beginPath();g.ellipse(cx,cy,R,R*.44,0,0,Math.PI*2);
     g.strokeStyle=c;g.lineWidth=i===0?1.7:.85;g.stroke();g.globalAlpha*=.62;
    }
    g.restore()
   }
   if(age<1.3)ripple(ox,oy,age*routes[0].c,blue,.85*clip(1.3-age));
   let phase=age<.1?'発音':(enabled?(age>=routes.at(-1).delay?'到達':'往路'):'反響なし'),reflected=false;
   for(const r of routes){
     const [tx,ty]=this.mapView(r.x,r.y,r.z),x=w*tx,y=h*ty;
     const left=r.label==='左',center=r.label==='正面奥';
     const outgoing=age<r.incident,returning=!outgoing&&age<r.delay;
     const light=enabled&&age<=r.delay+.32,dir=outgoing?blue:gold;
     const time=outgoing?age/r.incident:(age-r.incident)/(r.delay-r.incident);
     const dx=ox-x,dy=oy-y;
     line(g,ox,oy,x,y,enabled?'#d1ebffa8':'#abb2ba40',1.1,[3,3]);
     if(light){
       if(!outgoing){
         ripple(x,y,(age-r.incident)*r.c,gold,.9*clip(1.18-time)*enabled);
         if(age-r.incident<.25){phase=r.label+' 反射';reflected=true}
         else if(!reflected&&returning)phase='復路';
         if(age-r.delay>=0&&age-r.delay<.23){phase=r.label+' 到達';reflected=true}
       }
       if(returning||outgoing){
         const u=clip(outgoing?1-time:time),px=x+dx*u,py=y+dy*u;
         const f=outgoing?-1:1;
         line(g,outgoing?ox:x,outgoing?oy:y,px,py,dir,2);
         g.shadowColor=dir;g.shadowBlur=4*canvas.width/w;circle(g,px,py,3.3,white,1,true);g.shadowBlur=0;
         arrow(g,px,py,dx*f*.119,dy*f*.119,dir,.86)
       }
       if(age-r.delay>=0)circle(g,ox,oy,5+48*(age-r.delay),gold,1.6);
     }
     circle(g,x,y,4.2,light?dir:'#d6e4ef',1.6);circle(g,x,y,1.7,white,.5,true);
     const text=r.label+' '+r.delay.toFixed(2)+' s';
     label(g,text,center?x:clip(x+(left?-23:23),46,w-46),Math.max(14,y-17),light?dir:white,compact?17:13)
   }
   circle(g,ox,oy,7,white,1.4);circle(g,ox,oy,3.3,age<1.8?gold:white,1,true);
   g.fillStyle=age<2.02?gold:'#bacfe1';g.font=compact?'600 16px system-ui':'600 13px system-ui';g.textAlign='left';
   g.fillText(age>=2.02?(enabled?'鐘楼と山の反響':'反響なし'):phase,10,144);
   g.fillStyle='#dcf4ff';g.textAlign='right';
   g.fillText(age>=2.02?routes[0].c.toFixed(1)+' m/s':age.toFixed(2)+' s',341,144);
   g.restore()
 }
}

if(typeof module!=="undefined")module.exports=EchoView;
