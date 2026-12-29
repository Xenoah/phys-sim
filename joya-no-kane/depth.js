'use strict';
// Depth-image-based rendering. Each texel carries the metric distance of the
// visible surface from the Cycles camera. Rigid transformation of this 3D
// surface is factored into a planar basis and the projected depth component.
// Integer offsets are interpolated by the compositor on the final draw.
class DepthPlate{
 constructor(rgb,z,scale,isHall=false){this.im=rgb;this.z=z;this.scale=scale;this.hall=isHall;this.k='-'}
 size(width){
  if(this.k===width)return;
  const a=this.a=document.createElement('canvas'),b=this.b=document.createElement('canvas');
  const w=a.width=b.width=this.w=width,h=a.height=b.height=this.h=Math.round(this.im.height*width/this.im.width);
  let g=a.getContext('2d',{willReadFrequently:true});
  g.imageSmoothingQuality='high';g.drawImage(this.im,0,0,w,h);
  try{
  this.pixels=new Uint32Array(g.getImageData(0,0,w,h).data.buffer);
  this.g=b.getContext('2d',{willReadFrequently:true});
  this.g.drawImage(this.z,0,0,w,h);
  const img=this.data=this.g.getImageData(0,0,w,h);
  this.dest=new Uint32Array(img.data.buffer);
  this.depth=new Float32Array(w*h);
  for(let i=0;i<w*h;i++){
    let v=img.data[4*i]/255;
    this.depth[i]=v>.945?0:this.hall?7.2/(4+9*v)-1:(.5-v)*6
  }
  // Extrapolate at silhouettes to avoid holes when a surface moves.
  if(!this.hall)for(let y=0;y<h;y++){
    let dist=0,s=0;
    for(let x=0;x<w;x++){let i=y*w+x;if(img.data[4*i]<240){dist=this.depth[i];s=15}else if(s-->0)this.depth[i]=dist}
    for(let x=w-1;x>=0;x--){let i=y*w+x;if(img.data[4*i]<240){dist=this.depth[i];s=15}else if(s-->0)this.depth[i]=dist}
  }
  this.k=width;this.sig=''
  }catch(err){if(err.name!=='SecurityError')throw err;this.flat=true}
 }
 project(x,y){
  if(this.flat)return this.a;
  const w=this.w,h=this.h,src=this.pixels,out=this.dest,z=this.depth;
  x=Math.round(x*3)/3;y=Math.round(y*3)/3;
  if(Math.abs(x)+Math.abs(y)<.35)return this.a;
  const sig=x+'/'+y;if(this.sig===sig)return this.b;
  this.sig=sig;
  for(let j=0;j<h;j++){
    for(let i=j*w,end=i+w;i<end;i++){
      const d=z[i];
      const t=i-Math.round(x*d)-w*Math.round(y*d);
      out[i]=src[t]||src[i]
    }
  }
  this.g.putImageData(this.data,0,0);return this.b
 }
}
// Project the hanging bell about its fixed pin. Optical basis matches Blender.
function pinFrame(phi,yaw){
 const ex=Math.sin(.84),ey=-Math.cos(.84),c=Math.cos(.205),s=Math.sin(.205);
 const co=Math.cos(phi),si=Math.sin(phi),t=Math.cos(yaw),v=Math.sin(yaw);
 function column(x,y,z){
   const r=x*ex+y*ey,offset=(co-1)*r-si*z;
   x+=ex*offset;y+=ey*offset;z=co*z+si*r;
   return [x*t-y*v,-s*(x*v+y*t)-c*z]
 }
 const [a,b]=column(1,0,0),[c1,d]=column(0,-s,-c),[u,vv]=column(0,-c,s);
 const det=a*d-b*c1;
 return {a,b,c:c1,d,x:(d*u-c1*vv)/det,y:(a*vv-b*u)/det}
}
