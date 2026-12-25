(() => {
const INK='#0E211A', AMBER='#F2A900', GREEN='#006B4A', RED='#C8202F';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);

// Optional photos: only shown when the file exists
document.querySelectorAll('img.opt').forEach(i => { i.onload = () => { i.hidden = false; }; i.src = i.dataset.src; });

// Crisp canvas that redraws on resize
function fit(c){
  const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio||1, 2);
  const w = Math.round(r.width*d), h = Math.round(r.height*d);
  if (c.width!==w || c.height!==h){ c.width=w; c.height=h; }
  const g = c.getContext('2d'); g.setTransform(d,0,0,d,0,0); g.clearRect(0,0,r.width,r.height);
  return [g, r.width, r.height];
}
// Run a loop only while its canvas is on screen
function loop(el, fn){
  let on=false, last=0;
  const f = t => { if(!on) return; const dt=Math.min((t-last)/1000||0, .05); last=t; fn(dt); requestAnimationFrame(f); };
  new IntersectionObserver(([e]) => { const v=e.isIntersecting; if(v&&!on){ on=true; last=performance.now(); requestAnimationFrame(f);} else if(!v) on=false; }).observe(el);
}

/* ---------------- Hexapod gaits ---------------- */
// Leg order: front, middle, rear on the left, then the right.
const NAMES=['Left front','Left middle','Left rear','Right front','Right middle','Right rear'];
const GAITS={
  tripod:{duty:1/2, off:[0,.5,0,.5,0,.5], note:'Three feet down, three in the air. The fastest of the three.'},
  ripple:{duty:2/3, off:[2/3,1/3,0,1/6,5/6,1/2], note:'Two feet in the air at a time. Slower than tripod, steadier too.'},
  wave:{duty:5/6, off:[2/6,1/6,0,5/6,4/6,3/6], note:'One foot at a time, five always down. Slow and very stable.'}
};
const SWING=.42, STRIDE=62, LIFT=34, COXA=26, FEMUR=62, TIBIA=104, BODY=66;
const HIP=[[58,-36],[0,-50],[-58,-36],[58,36],[0,50],[-58,36]].map(([x,y])=>{ const a=Math.atan2(y*1.15,x*.95), n=Math.hypot(x,y); return {x,y,fx:x+x/n*98+Math.cos(a)*6,fy:y+y/n*98+Math.sin(a)*6}; });
let gait='tripod', phase=0, travel=0, yaw=-.62, offs=[...GAITS.tripod.off], duty=.5, auto=true;
const walk=$('walk'), steps=$('steps');

function setGait(k){
  gait=k; $('gait-note').textContent=GAITS[k].note;
  document.querySelectorAll('[data-gait]').forEach(b=>b.setAttribute('aria-pressed', b.dataset.gait===k));
  if(still){ offs=[...GAITS[k].off]; duty=GAITS[k].duty; drawWalk(0); }
}
document.querySelectorAll('[data-gait]').forEach(b=>b.onclick=()=>setGait(b.dataset.gait));

let drag=null;
walk.onpointerdown=e=>{ drag=e.clientX; auto=false; walk.setPointerCapture(e.pointerId); };
walk.onpointermove=e=>{ if(drag!==null){ yaw+=(e.clientX-drag)*.008; drag=e.clientX; if(still) drawWalk(0);} };
walk.onpointerup=walk.onpointercancel=()=>{ drag=null; };

function drawWalk(dt){
  const G=GAITS[gait];
  offs=offs.map((o,i)=>{ let d=G.off[i]-o; d-=Math.round(d); return o+d*Math.min(1,dt*4); });
  duty+=(G.duty-duty)*Math.min(1,dt*4);
  const T=SWING/(1-duty); phase=(phase+dt/T)%1; travel+=dt*STRIDE/(duty*T);
  if(auto&&!still) yaw=-.62+Math.sin(performance.now()/5200)*.16;

  const [g,W,H]=fit(walk), S=Math.min(W/430,H/345), cy=Math.cos(yaw), sy=Math.sin(yaw), TILT=.46, UP=Math.sqrt(1-TILT*TILT);
  const P=(x,y,z)=>{ const X=x*cy-y*sy, Y=x*sy+y*cy; return [W/2+X*S, H*.7+Y*TILT*S-z*UP*S, Y]; };
  // ground ticks slide backwards as it walks
  g.fillStyle='#B9C6C0';
  for(let i=-9;i<=9;i++)for(let j=-6;j<=6;j++){
    const x=((i*50-travel)%950+1425)%950-475, y=j*50, [a,b]=P(x,y,0), f=1-Math.hypot(x,y)/470; if(f<=0)continue;
    g.globalAlpha=Math.min(1,f*1.6); g.beginPath(); g.ellipse(a,b,2.4*S,1.2*S,0,0,7); g.fill();
  }
  g.globalAlpha=1;
  const bob=Math.sin(phase*Math.PI*4)*1.2, bz=BODY+bob;
  const legs=HIP.map((h,i)=>{
    const p=(phase+offs[i]+1)%1; let fx,fz=0,down=p<duty;
    if(down) fx=STRIDE*(.5-p/duty); else { const s=(p-duty)/(1-duty), e=s*s*(3-2*s); fx=STRIDE*(e-.5); fz=Math.sin(s*Math.PI)*LIFT; }
    const F=[h.fx+fx,h.fy,fz], a=Math.atan2(F[1]-h.y,F[0]-h.x), c=Math.cos(a), s=Math.sin(a);
    const K=[h.x+c*COXA,h.y+s*COXA,bz];
    const r=Math.hypot(F[0]-K[0],F[1]-K[1]), dz=F[2]-K[2], D=Math.min(Math.hypot(r,dz),FEMUR+TIBIA-1);
    const q=Math.atan2(dz,r)+Math.acos((FEMUR*FEMUR+D*D-TIBIA*TIBIA)/(2*FEMUR*D));
    const N=[K[0]+c*FEMUR*Math.cos(q),K[1]+s*FEMUR*Math.cos(q),K[2]+FEMUR*Math.sin(q)];
    return {A:P(h.x,h.y,bz),K:P(...K),N:P(...N),F:P(...F),G:P(F[0],F[1],0),down};
  });
  // contact shadow
  g.fillStyle='rgba(14,33,26,.10)'; { const [a,b]=P(0,0,0); g.beginPath(); g.ellipse(a,b,112*S,52*S,0,0,7); g.fill(); }
  legs.forEach(l=>{ g.fillStyle=l.down?AMBER:'rgba(14,33,26,.16)'; g.beginPath(); g.ellipse(l.G[0],l.G[1],(l.down?11:7)*S,(l.down?5:3.2)*S,0,0,7); g.fill(); });
  const taper=(p,q,a,b,col)=>{ const t=Math.atan2(q[1]-p[1],q[0]-p[0]), nx=-Math.sin(t), ny=Math.cos(t); g.fillStyle=col; g.beginPath(); g.moveTo(p[0]+nx*a*S,p[1]+ny*a*S); g.lineTo(q[0]+nx*b*S,q[1]+ny*b*S); g.arc(q[0],q[1],b*S,t+Math.PI/2,t-Math.PI/2,true); g.lineTo(p[0]-nx*a*S,p[1]-ny*a*S); g.arc(p[0],p[1],a*S,t-Math.PI/2,t+Math.PI/2,true); g.fill(); };
  const dot=(p,r,col)=>{ g.fillStyle=col; g.beginPath(); g.arc(p[0],p[1],r*S,0,7); g.fill(); };
  const leg=l=>{ taper(l.A,l.K,11,10,'#1B3027'); taper(l.N,l.F,9,2.6,'#0E211A'); taper(l.K,l.N,10,9.5,'#24392F'); dot(l.K,4,'#E9EFEC'); dot(l.N,4,'#E9EFEC'); };
  const body=()=>{
    const ring=[[74,-24],[24,-46],[-24,-46],[-74,-24],[-74,24],[-24,46],[24,46],[74,24]];
    const face=(z,k)=>ring.map(([x,y])=>P(x*k,y*k,z)), lo=face(bz-16,1), hi=face(bz+16,.86);
    const poly=(pts,c)=>{ g.fillStyle=c; g.beginPath(); pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])); g.closePath(); g.fill(); };
    ring.map((_,i)=>i).sort((a,b)=>lo[a][2]+lo[(a+1)%8][2]-lo[b][2]-lo[(b+1)%8][2]).forEach(i=>{ const j=(i+1)%8; poly([lo[i],lo[j],hi[j],hi[i]], i%2?'#0E211A':'#172C23'); });
    poly(hi,'#2B4338');
    // arm, folded forward like the real one
    const sw=still?0:Math.sin(performance.now()/1700)*.12, c=Math.cos(sw), s=Math.sin(sw), J=(r,z)=>P(4+r*c,r*s,bz+z);
    const a=J(0,14), b=J(-10,82), d=J(44,112), e=J(74,92);
    taper(J(0,12),J(0,26),19,15,'#172C23'); taper(a,b,9,7.5,'#0E211A'); taper(b,d,8,6.5,'#24392F'); taper(d,e,6,5,'#0E211A');
    const n1=P(4+92*c-9*s,92*s+9*c,bz+82), n2=P(4+92*c+9*s,92*s-9*c,bz+82); taper(e,n1,3.6,2.2,'#0E211A'); taper(e,n2,3.6,2.2,'#0E211A');
    dot(b,4,'#E9EFEC'); dot(d,3.6,'#E9EFEC');
  };
  legs.filter(l=>l.F[2]<0).sort((a,b)=>a.F[2]-b.F[2]).forEach(leg); body(); legs.filter(l=>l.F[2]>=0).sort((a,b)=>a.F[2]-b.F[2]).forEach(leg);
  drawSteps(T);
}
function drawSteps(T){
  const [g,W,H]=fit(steps), L=108, rh=H/6, span=3.2; g.font='500 14px Archivo, Arial'; g.textBaseline='middle';
  for(let i=0;i<6;i++){
    const y=i*rh+rh/2; g.fillStyle=INK; g.fillText(NAMES[i],0,y+1);
    g.fillStyle='#E3EAE6'; g.fillRect(L,y-6,W-L,12); g.fillStyle=INK;
    const now=phase+offs[i], end=now, start=now-span/T;
    for(let k=Math.floor(start)-1;k<=end;k++){ const a=Math.max(k,start), b=Math.min(k+duty,end); if(b>a) g.fillRect(L+(a-start)/(end-start)*(W-L),y-6,(b-a)/(end-start)*(W-L),12); }
  }
}
setGait('tripod'); if(still) drawWalk(0); else loop(walk,drawWalk);

/* ---------------- Sahayak: map as you go, replan when blocked ---------------- */
const map=$('map'), C=48, R=36, N=C*R, solid=new Uint8Array(N), seen=new Uint8Array(N), id=(x,y)=>y*C+x;
const box=(x,y,w,h)=>{ for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++) solid[id(i,j)]=1; };
box(0,0,C,1);box(0,R-1,C,1);box(0,0,1,R);box(C-1,0,1,R);
box(16,1,1,13);box(16,20,1,9);box(17,20,8,1);box(32,8,1,14);box(33,8,9,1);
[[6,6],[6,14],[21,6],[26,12],[22,27],[31,28],[39,14],[39,22],[40,29],[8,24]].forEach(([x,y])=>box(x,y,3,3));
const bot={x:3.5,y:32.5,a:0}; let goal=null, path=[], trail=[], stops=[[28,5],[44,18],[12,10],[36,32],[4,20]], si=0, wait=.6;
const near=new Uint8Array(N); // known obstacles, padded by the robot's radius
function pad(){ near.fill(0); for(let y=0;y<R;y++)for(let x=0;x<C;x++) if(solid[id(x,y)]&&seen[id(x,y)]) for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){ const a=x+i,b=y+j; if(a>=0&&b>=0&&a<C&&b<R) near[id(a,b)]=1; } }
function scan(){
  const hits=[];
  for(let k=0;k<150;k++){ const a=k/150*Math.PI*2, dx=Math.cos(a)*.3, dy=Math.sin(a)*.3; let x=bot.x,y=bot.y;
    for(let s=0;s<44;s++){ x+=dx;y+=dy; const c=id(x|0,y|0); if(!seen[c]) seen[c]=1; if(solid[c]) break; } hits.push([x,y]); }
  return hits;
}
function plan(){
  const s=id(bot.x|0,bot.y|0), t=id(goal[0],goal[1]), cost=new Float32Array(N).fill(1e9), from=new Int32Array(N).fill(-1), open=[[0,s]]; cost[s]=0;
  while(open.length){ let m=0; for(let i=1;i<open.length;i++) if(open[i][0]<open[m][0]) m=i; const c=open.splice(m,1)[0][1]; if(c===t) break;
    const x=c%C,y=c/C|0; for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){ if(!i&&!j) continue; const a=x+i,b=y+j; if(a<0||b<0||a>=C||b>=R) continue; const n=id(a,b); if(near[n]&&n!==t) continue; if(i&&j&&(near[id(a,y)]||near[id(x,b)])) continue;
      const v=cost[c]+Math.hypot(i,j); if(v<cost[n]-1e-6){ cost[n]=v; from[n]=c; open.push([v+Math.hypot(goal[0]-a,goal[1]-b),n]); } } }
  path=[]; if(from[t]<0) return false; for(let c=t;c!==s&&c>=0;c=from[c]) path.unshift(c); return true;
}
function send(x,y){ // snap to the nearest spot the robot could stand on
  let best=null,bd=1e9; for(let b=1;b<R-1;b++)for(let a=1;a<C-1;a++){ if(near[id(a,b)]) continue; const d=Math.hypot(a-x,b-y); if(d<bd){bd=d;best=[a,b];} }
  goal=best; if(!plan()) goal=null;
}
map.onclick=e=>{ const r=map.getBoundingClientRect(); send(Math.floor((e.clientX-r.left)/r.width*C),Math.floor((e.clientY-r.top)/r.height*R)); if(still){ while(goal) stepMap(.05); drawMap(scan()); } };
function stepMap(dt){
  const hits=scan(); pad();
  if(goal){
    if(path.some(c=>near[c])){ if(near[id(...goal)]) send(...goal); else if(!plan()) goal=null; }
    let m=dt*8.5;
    while(goal&&m>0&&path.length){ const c=path[0],tx=c%C+.5,ty=(c/C|0)+.5,d=Math.hypot(tx-bot.x,ty-bot.y); let da=Math.atan2(ty-bot.y,tx-bot.x)-bot.a; da=Math.atan2(Math.sin(da),Math.cos(da)); if(d>.01) bot.a+=da*Math.min(1,dt*9);
      if(d<=m){ bot.x=tx;bot.y=ty;path.shift();m-=d; } else { bot.x+=(tx-bot.x)/d*m; bot.y+=(ty-bot.y)/d*m; m=0; } }
    trail.push([bot.x,bot.y]); if(trail.length>420) trail.shift();
    if(!path.length){ goal=null; wait=1.6; }
  } else if(!still&&(wait-=dt)<0){ send(...stops[si++%stops.length]); if(!goal) wait=1; }
  return hits;
}
function drawMap(hits){
  const [g,W,H]=fit(map), s=W/C, k=H/R;
  for(let y=0;y<R;y++)for(let x=0;x<C;x++){ const c=id(x,y); if(!seen[c]) continue; g.fillStyle=solid[c]?INK:'#fff'; g.fillRect(x*s,y*k,s+.6,k+.6); }
  g.fillStyle='rgba(0,107,74,.13)'; g.beginPath(); hits.forEach(([x,y],i)=>i?g.lineTo(x*s,y*k):g.moveTo(x*s,y*k)); g.fill();
  g.fillStyle=RED; hits.forEach(([x,y])=>{ if(solid[id(x|0,y|0)]) g.fillRect(x*s-1.2,y*k-1.2,2.4,2.4); });
  g.lineCap=g.lineJoin='round';
  if(trail.length>1){ g.strokeStyle='rgba(0,107,74,.35)'; g.lineWidth=2; g.beginPath(); trail.forEach(([x,y],i)=>i?g.lineTo(x*s,y*k):g.moveTo(x*s,y*k)); g.stroke(); }
  if(path.length){ g.strokeStyle=GREEN; g.lineWidth=3.5; g.beginPath(); g.moveTo(bot.x*s,bot.y*k); path.forEach(c=>g.lineTo((c%C+.5)*s,((c/C|0)+.5)*k)); g.stroke(); }
  if(goal){ const x=(goal[0]+.5)*s,y=(goal[1]+.5)*k; g.fillStyle=AMBER; g.beginPath(); g.arc(x,y,s*.9,0,7); g.fill(); g.strokeStyle=INK; g.lineWidth=2; g.stroke(); }
  g.save(); g.translate(bot.x*s,bot.y*k); g.rotate(bot.a); g.fillStyle=GREEN; g.beginPath(); g.arc(0,0,s*1.15,0,7); g.fill(); g.fillStyle='#fff'; g.beginPath(); g.moveTo(s*.75,0); g.lineTo(-s*.4,s*.5); g.lineTo(-s*.4,-s*.5); g.fill(); g.restore();
}
if(still){ scan(); pad(); drawMap(scan()); } else loop(map,dt=>drawMap(stepMap(dt)));

/* ---------------- Finger ---------------- */
const fin=$('finger'), pull=$('pull'); let shown=null;
const SEG=[112,78,60], WID=[24,20,17], BEND=[62,68,46].map(d=>d*Math.PI/180), BALL={x:0,y:0,r:46};
function pose(c){ let x=0,y=0,a=-.32; const p=[[0,0]]; SEG.forEach((l,i)=>{ a+=BEND[i]*c; x+=Math.cos(a)*l; y+=Math.sin(a)*l; p.push([x,y]); }); return {p,a}; }
{ const {p,a}=pose(.66), d=BALL.r+WID[2]; BALL.x=p[3][0]-Math.cos(a)*6-Math.sin(a)*d; BALL.y=p[3][1]-Math.sin(a)*6+Math.cos(a)*d; } // ball sits right under the fingertip
const toSeg=(a,b)=>{ const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((BALL.x-a[0])*dx+(BALL.y-a[1])*dy)/(dx*dx+dy*dy))); return Math.hypot(a[0]+dx*t-BALL.x,a[1]+dy*t-BALL.y); };
const gap=c=>{ const {p}=pose(c); return Math.min(...SEG.map((_,i)=>toSeg(p[i],p[i+1])-BALL.r-WID[i])); };
let touch=1; for(let c=0;c<=1;c+=.002) if(gap(c)<=0){ touch=c; break; }
function drawFinger(v){
  const c=Math.min(v,touch), press=v>touch?(v-touch)/(1-touch):0, [g,W,H]=fit(fin), S=Math.min(W/520,H/390);
  g.save(); g.translate(W*.3,H*.27); g.scale(S,S); g.lineCap=g.lineJoin='round';
  g.fillStyle=AMBER; g.beginPath(); g.arc(BALL.x,BALL.y,BALL.r,0,7); g.fill();
  const {p,a}=pose(c);
  g.fillStyle='#fff'; g.strokeStyle=INK; g.lineWidth=3; g.beginPath(); g.moveTo(-150,-42); g.lineTo(-8,-30); g.lineTo(-8,30); g.lineTo(-150,62); g.closePath(); g.fill(); g.stroke();
  for(let i=0;i<3;i++){ const w=WID[i]; g.strokeStyle=INK; g.lineWidth=w*2; g.beginPath(); g.moveTo(...p[i]); g.lineTo(...p[i+1]); g.stroke(); g.strokeStyle=i===2?'#F6D9C6':'#fff'; g.lineWidth=w*2-6; g.stroke(); }
  // tendon runs along the palm side of every joint
  let ang=-.32; const T=[[-150,40+0],[-20,18]]; for(let i=0;i<3;i++){ ang+=BEND[i]*c; const n=[-Math.sin(ang),Math.cos(ang)], o=WID[i]-9, m=i===2?.55:.82; T.push([p[i][0]+Math.cos(ang)*SEG[i]*.2+n[0]*o,p[i][1]+Math.sin(ang)*SEG[i]*.2+n[1]*o]); T.push([p[i][0]+Math.cos(ang)*SEG[i]*m+n[0]*o,p[i][1]+Math.sin(ang)*SEG[i]*m+n[1]*o]); }
  g.strokeStyle=RED; g.lineWidth=3.5; g.beginPath(); T.forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q)); g.stroke();
  for(let i=0;i<3;i++){ g.fillStyle=INK; g.beginPath(); g.arc(p[i][0],p[i][1],6.5,0,7); g.fill(); }
  // magnet slides toward the sensor when the soft tip is pressed
  g.save(); g.translate(...p[3]); g.rotate(a); g.fillStyle=INK; g.fillRect(-26,-7,5,14); g.fillStyle=GREEN; g.fillRect(-4-press*11,-6,9,12); g.restore();
  g.restore();
  const x=W*.06,y=H*.9,w=W*.88; g.fillStyle=INK; g.font='600 '+Math.max(13,W*.03)+'px Archivo, Arial'; g.textBaseline='alphabetic';
  g.fillText(press>0?'Contact. Magnet is moving toward the sensor.':'No contact yet',x,y-12);
  g.fillStyle='#fff'; g.fillRect(x,y,w,10); g.fillStyle=GREEN; g.fillRect(x,y,w*press,10);
}
const upd=()=>{ shown=pull.value/100; drawFinger(shown); };
pull.oninput=upd; new ResizeObserver(upd).observe(fin); document.fonts&&document.fonts.ready.then(upd);
})();
