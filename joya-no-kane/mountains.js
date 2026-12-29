'use strict';
// Coordinates in metres: +x east/right, +y up, -z deeper into the valley.
// Three procedurally triangulated rock faces. The first return and the
// surrounding scatterers are sampled on the same mesh used by both cameras.
const RidgeWorld=(()=>{
 const clip=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), mix=(a,b,f)=>a+(b-a)*f;
 const ridges=[[-99,18,-83,.95,'左',.93,25],[146,35,-74,.91,'右',.91,26],[24,73,-272,.82,'正面奥',1.29,43]];
 const U=272,V=112,stride=U+1,src=[-.82,-.47,-4.3],direct=Math.hypot(...src);
 let meshes,reflections;
 function hash(i,j){
  let n=Math.imul(i,1566083941)^Math.imul(j,431008321);
  n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
  return (n^(n>>>16))*.00000000023283064365+.5
 }
 function noise(x,y){
  let i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;a*=a*(3-2*a);b*=b*(3-2*b);
  return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b)
 }
 function ridge(a,b){
  let s=0,k=.56;
  for(let j=0;j<6;j++){
    let v=1-Math.abs(noise(a,b)*2-1);s+=k*(v*v-.32);
    let t=1.92*a+.96*b;b=1.92*b-.96*a+14.78;a=t+7.4;k*=.54
  }
  return s
 }
 function create(def,index){
  const [x0,y0,z0,,label,width,peak]=def,d=Math.hypot(x0,z0),az=Math.atan2(x0,-z0);
  const pos=new Float32Array(stride*(V+1)*3), shade=new Uint32Array(pos.length/3);
  for(let j=0;j<=V;j++)for(let i=0;i<=U;i++){
    const u=i*2/U-1,v=j*2/V-1,q=3*(i+j*stride),a=az+width*u;
    const n=ridge(4*u+21*index,2.84*v-21.45),s=ridge(7*u-2.31*index,-v+5.93);
    const rough=clip((u*u+v*v)*115);
    const y=y0+(v<0?y0+d*.28:peak)*v-d*(.27*u*u+.18*u**4)+d*rough*(.063*n+.148*s*clip(v+.1));
    const r=d-(y-y0)*y0/d+d*(.48*Math.sign(v)*v*v+.154*u*u+rough*(n*.155+s*.058));
    pos[q]=r*Math.sin(a);pos[q+1]=y;pos[q+2]=-r*Math.cos(a)
  }
  const point=(i,j)=>{const q=(j*stride+i)*3;return [pos[q],pos[q+1],pos[q+2]]};
  function normal(i,j){
    const l=(j*stride+Math.max(0,i-1))*3,r=(j*stride+Math.min(U,i+1))*3;
    const a=(Math.max(0,j-1)*stride+i)*3,b=(Math.min(V,j+1)*stride+i)*3;
    const x=pos[r]-pos[l],y=pos[r+1]-pos[l+1],z=pos[r+2]-pos[l+2];
    const u=pos[b]-pos[a],v=pos[b+1]-pos[a+1],w=pos[b+2]-pos[a+2];
    const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u,f=1/(Math.sqrt(X*X+Y*Y+Z*Z)||1);
    return [X*f,Y*f,Z*f]
  }
  for(let j=0;j<=V;j++)for(let i=0;i<=U;i++){
    const id=j*stride+i,[nx,ny,nz]=normal(i,j),y=pos[3*id+1];
    const light=clip(.48*nx+.84*ny+.24*nz),frost=clip(4.1*(y/d-.114)+ny*.6+hash(i,j)*.21);
    const a=(.18+.82*light)*frost, fog=clip((d-95)*.0019+.08);
    const rgb=[mix(11+123*a,78,fog),mix(24+137*a,117,fog),mix(49+136*a,176,fog)];
    shade[id]=(rgb[0]|0)|((rgb[1]|0)<<8)|((rgb[2]|0)<<16)
  }
  return {pos,shade,point,normal,label}
 }
 function all(){return meshes??=ridges.map(create)}
 function sample(m,i,j){
  const [x,y,z]=m.point(i,j),[nx,ny,nz]=m.normal(i,j);
  const dx=src[0]-x,dy=src[1]-y,dz=src[2]-z;
  const to=Math.hypot(dx,dy,dz),back=Math.hypot(x,y,z);
  const incidence=clip((nx*dx+ny*dy+nz*dz)/to);
  const receiver=clip(-(nx*x+ny*y+nz*z)/back);
  const alignment=clip(((nx*dx+ny*dy+nz*dz)/to-(nx*x+ny*y+nz*z)/back)/2);
  return {x,y,z,to,back,path:to+back,weight:Math.sqrt(incidence*receiver)*(.32+.68*alignment**8)}
 }
 function taps(){
   return reflections??=all().map((m,k)=>{
     const u=U/2,v=V/2,main=sample(m,u,v),others=[];
     // Cluster visible patches by extra path length. Keep one dominant facet per bin.
     for(let i=4;i<U-4;i+=3)for(let j=6;j<V-1;j+=3){
       const p=sample(m,i,j),extra=p.path-main.path;
       if(extra<3||extra>132||p.weight<.11)continue;
       const bin=[10,25,48,86,133].findIndex(r=>extra<r);
       if(!others[bin]||p.weight>others[bin].weight)others[bin]=p
     }
     return {...main,scatter:others.filter(Boolean),label:m.label,reflect:ridges[k][3]}
   })
 }
 function paths(temp){
   const c=Math.sqrt(1.4*287.05*(273.15+temp));
   return taps().map(r=>({...r,c,delay:(r.path-direct)/c,incident:(r.to-direct)/c,
    gain:r.weight*r.reflect*.31*(248/r.path)**.95,cutoff:2700/(1+r.path/420),
    scatter:r.scatter.map((p,i)=>({offset:(p.path-r.path)/c,weight:p.weight*[.28,.19,-.132,.091,-.062][i]*r.path/p.path}))}))
 }
 // The perspective panorama and the elevated acoustic view share the same
 // triangle buffer. A CPU z-buffer keeps rendering available without WebGL.
 function view(map,portrait){
   return map?(x,y,z)=>[.5+x/497,.916+z*.00199-y*.00236,-z-y*.44]:
    (x,y,z)=>{let d=Math.hypot(x,z);return [(portrait?.58:.502)+Math.atan2(x,-z)*(portrait?.40:.353),.559-.663*y/d,d]}
 }
 function render(w,h,project,map=false){
  const out=document.createElement('canvas');out.width=w;out.height=h;
  const g=out.getContext('2d'),img=g.createImageData(w,h),buf=img.data,depth=new Float32Array(w*h).fill(Infinity);
  for(const {pos,shade} of all()){
    const xy=new Float32Array(pos.length);
    for(let k=0;k<pos.length;k+=3){
      const [x,y,z]=project(pos[k],pos[k+1],pos[k+2]);xy[k]=x*w;xy[k+1]=y*h;xy[k+2]=z
    }
    function tri(a,b,c){
      const t=a*3,u=b*3,v=c*3,ax=xy[t],ay=xy[t+1],bx=xy[u],by=xy[u+1],cx=xy[v],cy=xy[v+1];
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.max(ax,bx,cx)|0);
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.max(ay,by,cy)|0);
      if(x0>x1||y0>y1)return;
      const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
      if(Math.abs(det)<.0001)return;
      const A=shade[a],B=shade[b],C=shade[c];
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const e=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/det,f=((y-ay)*(bx-ax)-(x-ax)*(by-ay))/det,l=1-e-f;
        if(e<-.0001||f<-.0001||l<-.0001)continue;
        const z=l*xy[t+2]+e*xy[u+2]+f*xy[v+2],i=y*w+x;
        if(z>=depth[i])continue;
        depth[i]=z;
        const d=i*4,noise=hash(x,y)*7-3;
        for(let k=0;k<3;k++)buf[d+k]=noise+((A>>8*k)&255)*l+((B>>8*k)&255)*e+((C>>8*k)&255)*f;
        buf[d+3]=255
      }
    }
    for(let y=0;y<V;y++)for(let x=0;x<U;x++){
      const t=y*stride+x;tri(t,t+1,t+stride);tri(t+1,t+1+stride,t+stride)
    }
  }
  g.putImageData(img,0,0);return out
 }
 return {paths,view,render,all,src,direct}
})();
if(typeof module!=='undefined')module.exports=RidgeWorld;
