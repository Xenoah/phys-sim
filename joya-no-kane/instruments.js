'use strict';
const Instruments=(()=>{
 const alloy=typeof Bronze==='undefined'?require('./physics.js').Bronze:Bronze;
 const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
 const blue='#67e5ff',gold='#ffd283',hot='#ff8d69',mint='#66ffd2',white='#fffbef';
 const stops=[[40,73,183],[21,169,255],[36,236,213],[249,219,85],[255,110,42],[255,51,33],[255,246,202]];
 function rgb(x){
   x=clip(x)*(stops.length-1);
   const k=Math.min(stops.length-2,Math.floor(x)),f=x-k;
   return stops[k].map((v,i)=>Math.round(v+(stops[k+1][i]-v)*f))
 }
 const palette=Array.from({length:256},(_,i)=>rgb(i/255));
 function state(b,p){
   const g=9.80665,L=p.length,m=p.mass,th=b.angle;
   const applied=b.tension-b.handForce;
   const r=L-b.slack;
   const drive=applied*r*Math.cos(th),gravity=-m*g*r*Math.sin(th);
   const damping=b.flight?0:-m*L*L*b.omega*(.084+.007*Math.abs(b.omega));
   const support=b.flight?0:Math.max(0,m*(g*Math.cos(th)+L*b.omega*b.omega)+applied*Math.sin(th))/2;
   const body=alloy.model(p),bellGravity=-body.mass*g*body.com*Math.sin(b.phi);
   const bell=bellGravity-alloy.friction*b.spin;
   return {drive,gravity,damping,net:drive+gravity+damping,support,bell,applied,weight:m*g}
 }
 function line(g,x,y,X,Y,col,width,dash=[]){
   g.save();g.strokeStyle=col;g.lineWidth=width;g.lineCap='round';g.setLineDash(dash);
   g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke();g.restore()
 }
 function circle(g,x,y,r,c,w=1.5,fill=false){
   if(!(r>.05))return;
   g.beginPath();g.arc(x,y,r,0,Math.PI*2);
   if(fill){g.fillStyle=c;g.fill()}else{g.strokeStyle=c;g.lineWidth=w;g.stroke()}
 }
 function label(g,text,x,y,c,size=12){
   g.save();g.font='600 '+size+'px system-ui,sans-serif';g.textBaseline='middle';g.textAlign='center';
   const w=g.measureText(text).width+12,h=size+9;
   g.fillStyle='rgba(4,13,24,.86)';g.beginPath();
   if(g.roundRect)g.roundRect(x-w/2,y-h/2,w,h,5);else g.rect(x-w/2,y-h/2,w,h);
   g.fill();g.fillStyle=c;g.fillText(text,x,y+.5);g.restore()
 }
 function head(g,x,y,a,l,col){
   g.save();g.translate(x,y);g.rotate(a);g.fillStyle=col;
   g.beginPath();g.moveTo(0,0);g.lineTo(-l,-l*.47);g.lineTo(-.73*l,0);g.lineTo(-l,l*.47);g.closePath();g.fill();g.restore()
 }
 function arrow(g,x,y,dx,dy,c,k){
   const len=Math.hypot(dx,dy);if(len<2)return;
   const s=Math.min(len*.59,k*9),t=1-.6*s/len;
   line(g,x,y,x+dx*t,y+dy*t,'#0009',k*4.3);
   line(g,x,y,x+dx*t,y+dy*t,c,k*2.4);
   head(g,x+dx,y+dy,Math.atan2(dy,dx),s,c)
 }
 function torque(g,x,y,r,moment,col,k){
   const sense=moment>0?-1:1;
   const a=sense>0?-2.46:-.66,span=(.46+2.86*clip(Math.abs(moment)/480))*sense;
   if(Math.abs(moment)<.3)return;
   g.beginPath();g.lineWidth=2.6*k;g.strokeStyle=col;g.arc(x,y,r,a,a+span,sense<0);g.stroke();
   const f=a+span;
   head(g,x+r*Math.cos(f),y+r*Math.sin(f),f+sense*Math.PI/2,8*k,col)
 }
 function dial(g,x,y,s,k){
   g.save();g.shadowColor='#00101c';g.shadowBlur=4;
   circle(g,x,y,28*k,'#081424b8',1,true);circle(g,x,y,28*k,'#f6fbff6e',1);
   for(let i=0;i<24;i++){
     const a=i*Math.PI/12,dx=Math.cos(a)*k,dy=Math.sin(a)*k;
     line(g,x+25*dx,y+25*dy,x+28*dx,y+28*dy,'#effbff91',.8*k)
   }
   torque(g,x,y,24*k,s.drive,mint,k);
   torque(g,x,y,16*k,s.gravity,gold,k);
   circle(g,x,y,6.6*k,Math.abs(s.net)<.5?white:hot,1.7*k);
   if(s.net>.5)circle(g,x,y,2.5*k,hot,1,true);
   else if(s.net<-.5)for(let t of [-1,1])line(g,x-3*k,y-3*k*t,x+3*k,y+3*k*t,hot,1.7*k);
   g.restore()
 }
 function vectors(g,b,st,o){
   const {S,w,h,k,m,X,Y,z,y,ws,px,py,scale,pan,bx,by,origin}=o;
   const x=X+.701*z*ws,a=Y+.701*y*ws;
   let [u,v]=origin;
   const hTop=m?Math.max(.217*h+9,Math.min(.256*h,182)):.127*h;
   const minY=by+(hTop-by)/scale;
   if(v<minY+30*k)v=minY+30*k;
   const minX=bx+(pan-bx+45*k)/scale,maxX=bx+(w+pan-bx-39*k)/scale;
   const sz=k*(m?11.5:13);
   const cx=clip(u,minX,maxX);
   line(g,u,v,u,a+6*k,'#f9f6de90',1.2*k,[4*k,4*k]);
   line(g,u,v,x,a,'#e6f6ff77',1.35*k,[6*k,4*k]);
   // Keep the torque dial above the chart if the enlarged map covers
   // the suspension point. The force vectors retain their physical origin.
   const map=o.mapRect,sx=bx+(cx-bx)*scale-pan,sy=by+(v-by)*scale;
   const covered=map&&map.width&&sx+55*k*scale>map.left&&sx-55*k*scale<map.right&&sy+31*k*scale>map.top&&sy-53*k*scale<map.bottom;
   if(covered){
     const top=by+(map.top*.5-by)/scale;
     const size=Math.min(k,(map.top-7)/(58*scale));
     const center=clip(cx,minX+120*k,maxX-156/scale);
     dial(g,center,top,st,size);
     label(g,'τ  '+signed(st.net)+' N·m',center-87*size,top,hot,sz)
   }else{
     dial(g,cx,v,st,k);
     if(!m)label(g,'τ  '+signed(st.net)+' N·m',clip(cx,minX+6*k,maxX-13*k),v-42*k,hot,sz)
   }
   const d=Math.hypot(u-x,v-a)||1;
   const f=clip(.077*st.support,10,65)*k;
   if(st.support>0)arrow(g,x,a,(u-x)/d*f,(v-a)/d*f,blue,k);
   const mg=clip(.073*st.weight,24,85)*k;
   arrow(g,x,a,0,mg,gold,k);
   label(g,'mg',x-19*k,a+mg-2*k,gold,sz);
   if(Math.abs(st.applied)>1){
     const dir=st.applied>0?1:-1,l=k*clip(Math.abs(st.applied)*.315,13,93);
     const end=clip(x+l*dir,minX-16*k,maxX+25*k),dy=.181*(end-x);
     arrow(g,x,a,end-x,dy,mint,k);
     label(g,(dir>0?'引 ':'押 ')+Math.abs(Math.round(st.applied))+' N',clip(end,minX,maxX),a+dy-17*k,mint,sz)
   }
   const vy=b.flight?b.flight.vy:b.omega*o.L*Math.sin(b.angle);
   const vt=Math.hypot(b.v,vy),dx=z*b.v/(vt||1),dy=(y*b.v-vy*.979)/(vt||1);
   if(Math.abs(vt)>.025){
     const len=clip(vt*38,-92,92)*k;
     const hx=X+.26*ws,hy=Y-.29*ws;
     arrow(g,hx,hy,dx*len,dy*len,'#f3faff',k);
     label(g,'v '+Math.abs(vt).toFixed(2)+' m/s',clip(hx+dx*len,minX,maxX),hy+dy*len-14*k,white,sz)
   }
   circle(g,x,a,4.7*k,'#071426',1,true);circle(g,x,a,4.7*k,white,1.4*k);circle(g,x,a,1.8*k,white,1,true)
 }
 function signed(n){return (n>.5?'+':'')+Math.round(n)}
 function rope(g,x,y,X,Y,w,force,limit,k,bend=0,sag=0){
   const f=clip(force/limit);
   const col='rgb('+palette[Math.round(f*255)].join(',')+')';
   g.save();g.globalAlpha=.32;g.shadowBlur=8*k;g.shadowColor=col;
   g.strokeStyle=col;g.lineCap='round';g.beginPath();g.moveTo(x,y);
   g.quadraticCurveTo((x+X)/2+bend,(y+Y)/2+sag,X,Y);
   g.lineWidth=w*1.38;g.stroke();g.globalAlpha=.98;g.shadowBlur=0;
   g.lineWidth=Math.max(1.7*k,w*.31);g.stroke();g.restore()
 }
 // Fast extensional transient of the side wall, in slant distance s and
 // azimuth. u_tt = c^2 * [ (r u_s)_s/r + u_aa/r^2 ]. Periodic azimuth,
 // zero flux at the lip and shoulder. Separate from the audible bending modes.
 class Shock {
   constructor(){
     this.n=128;this.h=68;this.N=this.n*this.h;
     this.a=new Float32Array(this.N);this.b=new Float32Array(this.N);
     this.cp=new Float32Array(this.h);this.up=new Float32Array(this.h);
     this.dn=new Float32Array(this.h);this.pixel=new Uint32Array(this.N);
     this.index=-1;this.configure(alloy.reference)
   }
   configure(body){
     if(body===this.body)return;
     this.body=body;this.el=null;this.c=alloy.c;
     const ds=this.ds=body.slant/(this.h-1),da=this.da=2*Math.PI/this.n;
     const radii=Array.from({length:this.h},(_,j)=>body.midRadius(j*ds));
     const min=Math.min(...radii);
     // Stabilise the explicit update for every user-selected diameter.
     this.hz=Math.ceil(this.c*Math.hypot(1/ds,1/(min*da))/.84);
     const step=this.c/this.hz;
     this.damping=Math.exp(-225/this.hz);
     for(let j=0;j<this.h;j++){
       const r=radii[j];this.cp[j]=(step/(da*r))**2;
       this.dn[j]=j===0?0:(step/ds)**2*(radii[j-1]+r)/(2*r);
       this.up[j]=j===this.h-1?0:(step/ds)**2*(radii[j+1]+r)/(2*r)
     }
   }
   reset(contact,body=alloy.reference){
     this.configure(body);this.index=0;this.a.fill(0);
     const sigma=clip(.044*(contact/.005)**.33,.028,.069)*body.D/1.2;
     const r=body.ring/(2*Math.PI);
     for(let j=0;j<this.h;j++)for(let i=0;i<this.n;i++){
        const ang=i*this.da-.84,x=Math.atan2(Math.sin(ang),Math.cos(ang))*r,y=j*this.ds-body.seatS;
        this.b[j*this.n+i]=-Math.exp(-.5*(x*x+y*y)/(sigma*sigma))
     }
   }
   step(){
     const a=this.a,b=this.b,n=this.n;
     for(let j=0;j<this.h;j++){
       const next=Math.min(this.h-1,j+1)*n,prev=Math.max(0,j-1)*n,base=j*n,up=this.up[j],dn=this.dn[j],c=this.cp[j];
       for(let i=0;i<n;i++){
         const q=base+i,t=a[q];
         const lap=c*(a[base+((i+1)&127)]+a[base+((i+127)&127)]-2*t)+up*(a[next+i]-t)+dn*(a[prev+i]-t);
         b[q]=t+(t-b[q])*this.damping+lap
       }
     }
     this.a=b;this.b=a;this.index++
   }
   energy(){
     const a=this.a,b=this.b,n=this.n;
     for(let j=0;j<this.h;j++)for(let i=0;i<n;i++){
       const q=j*n+i;
       const v=a[q]-b[q],dx=a[j*n+((i+1)&127)]-a[q],dy=j===this.h-1?0:a[q+n]-a[q];
       const e=v*v+dx*dx*this.cp[j]+dy*dy*this.up[j];
       const r=clip((10*Math.log10(1e-10+e)+47)/47),c=palette[Math.floor(255*Math.pow(r,.72))];
       this.pixel[q]=c[0]|(c[1]<<8)|(c[2]<<16)|(Math.round(48+174*Math.sqrt(r))<<24)
     }
   }
   project(shell){
     const w=256,h=384,el=this.el=document.createElement('canvas');
     el.width=w;el.height=h;
     const ctx=this.ctx=el.getContext('2d',{willReadFrequently:true});
     ctx.drawImage(shell.a,0,0,w,h);
     const img=this.img=ctx.getImageData(0,0,w,h);this.buf=new Uint32Array(img.data.buffer);
     this.lut=new Int32Array(w*h).fill(-1);
     const c=Math.cos(.205),s=Math.sin(.205);
     for(let j=0;j<h;j++)for(let i=0;i<w;i++){
       const q=i+j*w;
       if(img.data[4*q+3]<140)continue;
       const dep=shell.depth[Math.floor(j*shell.h/h)*shell.w+Math.floor(i*shell.w/w)];
       const x=(i/w-.5)*2.8,y=(j/h-.5)*4.2;
       const z=1.65-c*y+s*dep,front=s*y+c*dep;
       if(z<-.05||z>2.58)continue;
       const k=Math.round(Math.atan2(x,front)*this.n/(2*Math.PI))&127;
       this.lut[q]=Math.round(this.body.arc(z*this.body.scale)/this.ds)*this.n+k
     }
   }
   draw(g,t,hit,shell,S){
     const seconds=t/hit.slowdown;
     if(t<0||seconds>=hit.duration||!shell.depth)return;
     this.configure(hit.body);
     const goal=Math.floor(seconds*this.hz);
     if(this.hit!==hit||this.index>goal){
       this.hit=hit;this.reset(hit.contact,hit.body)
     }
     if(!this.el)this.project(shell);
     while(this.index<goal)this.step();
     this.energy();
     for(let i=0;i<this.buf.length;i++)this.buf[i]=this.pixel[this.lut[i]]||0;
     this.ctx.putImageData(this.img,0,0);
     g.save();g.globalAlpha=clip(7*(1-seconds/hit.duration))*(.75+.25*hit.strength);
     g.drawImage(this.el,-S*1.4,-S*.676,S*2.8,S*4.2);g.restore()
   }
 }
 return {state,vectors,rope,Shock,circle,label,line,arrow,blue,gold,hot,mint,white,palette,clip,signed}
})();
if(typeof module!=='undefined')module.exports=Instruments;
