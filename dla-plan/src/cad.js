/* Lõi hình học 2D của DLA Plan: đối tượng, hatch, vùng kín, nhập/xuất DWG-DXF.
   Đối tượng (mm): l nét p[x1,y1,x2,y2] | p đa tuyến v[[x,y,bulge]] z khép kín | c tròn | a cung a..b độ
   t chữ | h hatch | i chèn block | d kích thước | n ghi chú có mũi tên
   Trường chung: id, L layer, c màu (ACI hoặc #hex, 0 = ByBlock), k kiểu nét
   Layout (mm trên giấy, gốc ở góc dưới trái tờ): n tên, w h khổ giấy, ents nét trên giấy, lt hệ số kiểu nét, css bảng nét ghi trong file,
   vps khung nhìn: M model->giấy, k tỷ lệ, a góc xoay, clip đường cắt, fr layer đóng băng riêng, lt, L layer, off tắt, d3 không phải nhìn từ trên */
var CAD=(()=>{
const PI=Math.PI,G=180/PI,H=Math.hypot;
const ap=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
const mul=(m,n)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];
const mv=(x,y)=>[1,0,0,1,x,y],rot=a=>{const c=Math.cos(a/G),s=Math.sin(a/G);return[c,s,-s,c,0,0]},mir=a=>{const c=Math.cos(2*a/G),s=Math.sin(2*a/G);return[c,s,s,-c,0,0]};
const about=(x,y,m)=>mul(mv(x,y),mul(m,mv(-x,-y))),insM=e=>mul(mul(mv(e.x,e.y),rot(e.a||0)),[e.sx??1,0,0,e.sy??1,0,0]);
const area=r=>{let s=0;for(let i=0,j=r.length-1;i<r.length;j=i++)s+=r[j][0]*r[i][1]-r[i][0]*r[j][1];return s/2};
const inside=(p,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[a,b]=r[i],[e,f]=r[j];if((b>p[1])!=(f>p[1])&&p[0]<(e-a)*(p[1]-b)/(f-b)+a)c=!c}return c};
const norm=a=>((a%360)+360)%360;

/* ---- Cung và bulge ---- */
const arcN=(r,sw)=>Math.max(2,Math.min(128,Math.ceil(Math.abs(sw)/Math.max(.05,2*Math.acos(1-Math.min(.3,r*.0015)/r)))));
const arcPts=(x,y,r,a,b)=>{a/=G;b/=G;while(b<=a+1e-9)b+=2*PI;const n=arcN(r,b-a),o=[];for(let i=0;i<=n;i++){const t=a+(b-a)*i/n;o.push([x+r*Math.cos(t),y+r*Math.sin(t)])}return o};
const bulge=(p,q,b)=>{const dx=q[0]-p[0],dy=q[1]-p[1],k=(1-b*b)/(4*b);return{x:(p[0]+q[0])/2-dy*k,y:(p[1]+q[1])/2+dx*k,r:H(dx,dy)*(1+b*b)/(4*Math.abs(b)),sw:4*Math.atan(b)}};
const at=(p,q,f)=>{const b=p[2];if(!b)return[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f];const c=bulge(p,q,b),a=Math.atan2(p[1]-c.y,p[0]-c.x)+c.sw*f;return[c.x+c.r*Math.cos(a),c.y+c.r*Math.sin(a)]};
/* điểm gãy kèm vị trí tham số (đoạn + tỷ lệ) để cắt chính xác */
const walk=(v,z)=>{const o=[];if(!v.length)return o;o.push([v[0][0],v[0][1],0]);const n=z?v.length:v.length-1;for(let i=0;i<n;i++){const p=v[i],q=v[(i+1)%v.length];if(p[2]&&H(q[0]-p[0],q[1]-p[1])>1e-9){const c=bulge(p,q,p[2]),m=arcN(c.r,c.sw);for(let k=1;k<m;k++)o.push([...at(p,q,k/m),i+k/m])}o.push([q[0],q[1],i+1])}return o};
const toP=e=>{if(e.t=='l')return{v:[[e.p[0],e.p[1]],[e.p[2],e.p[3]]]};if(e.t=='p')return{v:e.v,z:e.z};if(e.t=='c')return{v:[[e.x-e.r,e.y,1],[e.x+e.r,e.y,1]],z:1};
 if(e.t=='a'){let s=e.b-e.a;while(s<=0)s+=360;const P=a=>[e.x+e.r*Math.cos(a/G),e.y+e.r*Math.sin(a/G)],h=s>180;return h?{v:[[...P(e.a),Math.tan(s/8/G)],[...P(e.a+s/2),Math.tan(s/8/G)],P(e.b)]}:{v:[[...P(e.a),Math.tan(s/4/G)],P(e.b)]}}return null};
const like=e=>{const o={L:e.L};if(e.c!=null)o.c=e.c;if(e.k)o.k=e.k;return o};
const fromP=(v,z,e)=>{if(!z&&v.length==2){if(!v[0][2])return{...like(e),t:'l',p:[v[0][0],v[0][1],v[1][0],v[1][1]]};const c=bulge(v[0],v[1],v[0][2]),A=p=>Math.atan2(p[1]-c.y,p[0]-c.x)*G,a=A(v[0]),b=A(v[1]);return{...like(e),t:'a',x:c.x,y:c.y,r:c.r,...(v[0][2]>0?{a,b}:{a:b,b:a})}}return{...like(e),t:'p',v,...(z?{z:1}:{})}};

/* ---- Biến đổi (dời, xoay, đối xứng, tỷ lệ đều) ---- */
function tf(e,m){const s=H(m[0],m[1]),fl=m[0]*m[3]-m[1]*m[2]<0,ra=Math.atan2(m[1],m[0])*G,P=(x,y)=>ap(m,x,y),o={...e};
 if(e.t=='l'){o.p=[...P(e.p[0],e.p[1]),...P(e.p[2],e.p[3])]}
 else if(e.t=='p')o.v=e.v.map(q=>q[2]?[...P(q[0],q[1]),fl?-q[2]:q[2]]:P(q[0],q[1]));
 else if(e.t=='n'){o.v=e.v.map(q=>P(q[0],q[1]));o.h=e.h*s}
 else if(e.t=='h'){o.loops=e.loops.map(l=>l.map(q=>P(q[0],q[1])));o.lines=e.lines?.map(l=>{const d=[Math.cos(l.a/G),Math.sin(l.a/G)],b=P(l.x,l.y);return{a:Math.atan2(m[1]*d[0]+m[3]*d[1],m[0]*d[0]+m[2]*d[1])*G,x:b[0],y:b[1],dx:m[0]*l.dx+m[2]*l.dy,dy:m[1]*l.dx+m[3]*l.dy,d:l.d.map(v=>v*s)}});if(e.sc)o.sc=e.sc*s;o.an=norm(fl?ra-(e.an||0):ra+(e.an||0))}
 else if(e.t=='d'){for(const k of['p1','p2','dl','tx'])if(e[k])o[k]=P(...e[k]);o.a=norm(fl?ra-e.a:ra+e.a)%180;o.M=mul(m,e.M||[1,0,0,1,0,0])}
 else{[o.x,o.y]=P(e.x,e.y);if(e.t=='c')o.r=e.r*s;if(e.t=='a'){o.r=e.r*s;if(fl){o.a=norm(ra-e.b);o.b=norm(ra-e.a)}else{o.a=norm(e.a+ra);o.b=norm(e.b+ra)}}
  if(e.t=='i'){o.sx=(e.sx??1)*s;o.sy=(e.sy??1)*s*(fl?-1:1);o.a=norm(fl?ra-(e.a||0):ra+(e.a||0));if(e.at)o.at=e.at.map(t=>tf(t,m))}
  if(e.t=='t'){o.h=e.h*s;let a=norm(fl?ra-(e.a||0):ra+(e.a||0));if(fl){if(a>90.01&&a<=270.01){a=norm(a-180);o.ha=[2,1,0][e.ha||0]}else o.va=[3,3,2,0][e.va||0]}o.a=a}}
 return o}

/* ---- Hatch ----
   u:'p' = mm trên giấy (nhân tỷ lệ bản vẽ); u:'m' = kích thước thật.
   Mỗi họ nét: [góc, x, y, dx, dy, ...nét đứt], dx dọc nét, dy vuông góc nét */
const PAT={
 GACH:{n:'Gạch xây 45°',u:'p',l:[[45,0,0,0,2]]},
 BTCT:{n:'Bê tông cốt thép',u:'p',l:[[45,0,0,0,4],[45,1.41,0,0,4,1.6,-.8]]},
 BETONG:{n:'Bê tông',u:'p',l:[[50,0,0,5.3,3.7,1.1,-7.9],[-35,1.7,1.1,4.1,4.9,.9,-6.7],[100,3.1,.4,6.2,4.3,.8,-7.1],[0,0,2.3,2.9,3.1,0,-2.3,0,-4.4],[0,1.2,.7,1.7,2.6,0,-3.7]]},
 VUA:{n:'Vữa, cát',u:'p',l:[[0,0,0,.9,1.1,0,-1.8],[0,.6,.5,.7,1.9,0,-2.6]]},
 DAT:{n:'Đất tự nhiên',u:'p',l:[[45,0,0,4,4,4,-4],[45,.6,-.6,4,4,4,-4],[45,1.2,-1.2,4,4,4,-4],[135,0,4,4,4,4,-4],[135,-.6,3.4,4,4,4,-4],[135,-1.2,2.8,4,4,4,-4]]},
 GO:{n:'Gỗ',u:'p',l:[[0,0,0,3,2.6],[0,0,.5,5,2.6,9,-.8],[0,2,1.1,4,2.6,6,-.6,3,-.7],[0,0,1.9,7,2.6,11,-1]]},
 CACHNHIET:{n:'Cách nhiệt, xốp',u:'p',l:[[60,0,0,0,2],[120,0,0,0,2]]},
 THEP:{n:'Thép, nhôm',u:'p',l:[[45,0,0,0,1.8],[45,.5,0,0,1.8]]},
 KINH:{n:'Kính, nước',u:'p',l:[[45,0,0,6,6,5,-7],[45,1.2,-.6,6,6,3,-9]]},
 CO:{n:'Cây cỏ',u:'p',l:[[90,0,0,3.5,3.5,1.2,-5.8],[60,.3,0,5.2,1.3,1,-6.4],[120,-.3,0,1.3,5.2,1,-6.4]]},
 G300:{n:'Gạch lát 300 × 300',u:'m',l:[[0,0,0,0,300],[90,0,0,0,300]]},
 G600:{n:'Gạch lát 600 × 600',u:'m',l:[[0,0,0,0,600],[90,0,0,0,600]]},
 G800:{n:'Gạch lát 800 × 800',u:'m',l:[[0,0,0,0,800],[90,0,0,0,800]]},
 G3060:{n:'Gạch 300 × 600 so le',u:'m',l:[[0,0,0,0,300],[90,0,0,300,300,300,-300]]},
 SANGO:{n:'Sàn gỗ 120 × 900',u:'m',l:[[0,0,0,0,120],[90,0,0,120,300,120,-240]]},
 SOLID:{n:'Tô đặc',u:'m',l:null}};
const patLines=(k,scale,an,o)=>PAT[k].l?.map(([a,x,y,dx,dy,...d])=>{const s=scale,r=(X,Y,A)=>{const c=Math.cos(A/G),n=Math.sin(A/G);return[X*c-Y*n,X*n+Y*c]},b=r(x*s,y*s,an),f=r(dx*s,dy*s,a+an);return{a:a+an,x:o[0]+b[0],y:o[1]+b[1],dx:f[0],dy:f[1],d:d.map(v=>v*s)}});
const hc=new WeakMap();
function hatchSegs(h,cap=40000){let r=hc.get(h);if(r)return r;r=[];hc.set(h,r);if(!h.lines||!h.loops.length)return r;let X0=1e18,Y0=1e18,X1=-1e18,Y1=-1e18;h.loops.forEach(l=>l.forEach(p=>{X0=Math.min(X0,p[0]);X1=Math.max(X1,p[0]);Y0=Math.min(Y0,p[1]);Y1=Math.max(Y1,p[1])}));
 for(const l of h.lines){const c=Math.cos(l.a/G),s=Math.sin(l.a/G),off=-l.dx*s+l.dy*c,sh=l.dx*c+l.dy*s;if(Math.abs(off)<1e-6)continue;const N=(x,y)=>(-(x-l.x)*s+(y-l.y)*c)/off,ks=[N(X0,Y0),N(X1,Y0),N(X0,Y1),N(X1,Y1)],k0=Math.ceil(Math.min(...ks)),k1=Math.floor(Math.max(...ks));if(k1-k0>20000)continue;
  const per=l.d.reduce((a,v)=>a+Math.abs(v),0);
  const E=[];h.loops.forEach(L=>{for(let i=0,j=L.length-1;i<L.length;j=i++){const a=L[j],b=L[i];E.push([-(a[0]-l.x)*s+(a[1]-l.y)*c,(a[0]-l.x)*c+(a[1]-l.y)*s,-(b[0]-l.x)*s+(b[1]-l.y)*c,(b[0]-l.x)*c+(b[1]-l.y)*s])}});
  const rows=new Map();for(const e of E){const lo=Math.min(e[0],e[2]),hi=Math.max(e[0],e[2]),a=Math.ceil(Math.min(lo/off,hi/off)-1e-9),b=Math.floor(Math.max(lo/off,hi/off)+1e-9);for(let k=a;k<=b;k++){const v=k*off;if((e[0]>v)!=(e[2]>v)){const u=e[1]+(e[3]-e[1])*(v-e[0])/(e[2]-e[0]);rows.has(k)?rows.get(k).push(u):rows.set(k,[u])}}}
  for(const[k,us]of rows){us.sort((a,b)=>a-b);const v=k*off,put=(a,b)=>r.push([l.x+a*c-v*s,l.y+a*s+v*c,l.x+b*c-v*s,l.y+b*s+v*c]);
   for(let i=0;i+1<us.length;i+=2){const a=us[i],b=us[i+1];if(per<1e-6){put(a,b);continue}if((b-a)/per>4000)continue;let t=k*sh+Math.floor((a-k*sh)/per)*per;while(t<b){for(const d of l.d){const n=t+Math.abs(d);if(d>=0){const p=Math.max(a,t),q=Math.min(b,n||t);if(d==0){if(t>=a&&t<=b)put(t,t+per*.14)}else if(q>p)put(p,q)}t=n}if(r.length>cap)return r}}
   if(r.length>cap)return r}}
 return r}

/* ---- Trải đối tượng thành nét, tô, chữ ---- */
let mctx=null;const TW=(s,h)=>{if(typeof document!='undefined'){if(!mctx){mctx=document.createElement('canvas').getContext('2d');mctx.font='100px Arial,"Be Vietnam Pro",sans-serif'}return Math.max(0,...String(s).split('\n').map(l=>mctx.measureText(l).width))*h*.01397}return Math.max(0,...String(s).split('\n').map(l=>l.length))*h*.7};
function flat(e,blocks,out,m,ctx,dep=0){const L=e.L=='0'&&ctx?ctx.L:e.L,c=e.c===0?ctx?.c:e.c??(e.L=='0'&&ctx?ctx.c:undefined),k=e.k||ctx?.k,st={L,c,k},X=m?p=>ap(m,p[0],p[1]):p=>[p[0],p[1]];if(out.hide?.(e.L))return;
 const P=toP(e);if(P){out.line(walk(P.v,P.z).map(X),st,e.z||e.t=='c');if(e.w>0)out.wide?.(e,st,m);return}
 if(e.t=='s')return out.fill([e.v.map(X)],st);
 if(e.t=='t')return out.text(m?tf(e,m):e,st);
 if(e.t=='h'){if(!e.lines)return out.fill(e.loops.map(l=>l.map(X)),st);for(const g of hatchSegs(e))out.line([X([g[0],g[1]]),X([g[2],g[3]])],st,0,1);return}
 if(e.t=='i'){const b=blocks[e.n];if(b&&dep<9){const M=insM(e),q=m?mul(m,M):M;for(const o of b)flat(o,blocks,out,q,st,dep+1)}e.at?.forEach(t=>flat(t,blocks,out,m,ctx,dep));return}
 if(e.t=='d'){if(e.n){const q=e.M||null,z=m?q?mul(m,q):m:q;for(const o of blocks[e.n]||[])flat(o,blocks,out,z,st,dep+1)}else for(const o of dimEnts(e))flat({...o,L:e.L},blocks,out,m,st,dep+1);return}
 if(e.t=='n')for(const o of noteEnts(e))flat(o,blocks,out,m,st,dep+1)}
/* ghi chú: v[0] đầu mũi tên, v[1] điểm gãy */
function noteEnts(e){const[a,b]=e.v,h=e.h,r=b[0]>=a[0]?1:-1,w=TW(e.s,h),l=H(b[0]-a[0],b[1]-a[1])||1,u=[(b[0]-a[0])/l,(b[1]-a[1])/l],q=Math.min(h,l*.5),n=e.s.split('\n').length;
 return[{t:'p',L:e.L,v:[a,b,[b[0]+r*(w+h*.6),b[1]]]},{t:'s',L:e.L,v:[a,[a[0]+u[0]*q-u[1]*q*.18,a[1]+u[1]*q+u[0]*q*.18],[a[0]+u[0]*q+u[1]*q*.18,a[1]+u[1]*q-u[0]*q*.18]]},{t:'t',L:e.L,x:b[0]+r*h*.3,y:b[1]+h*.4,h,s:e.s,a:0,ha:r>0?0:2,va:1}]}
/* kích thước tự vẽ: p1,p2 điểm đo, dl điểm trên đường kích thước, a góc */
function dimEnts(e){const h=e.h,c=Math.cos(e.a/G),s=Math.sin(e.a/G),pr=p=>{const t=(p[0]-e.dl[0])*c+(p[1]-e.dl[1])*s;return[e.dl[0]+c*t,e.dl[1]+s*t]},A=pr(e.p1),B=pr(e.p2),o=[],ln=(a,b)=>o.push({t:'l',p:[...a,...b]});
 for(const[p,q]of[[e.p1,A],[e.p2,B]]){const l=H(q[0]-p[0],q[1]-p[1]);if(l<1e-3)continue;const u=[(q[0]-p[0])/l,(q[1]-p[1])/l],g=Math.min(h,l*.5);ln([p[0]+u[0]*g,p[1]+u[1]*g],[q[0]+u[0]*h/2,q[1]+u[1]*h/2])}
 ln(A,B);const k=[(c-s)*h/2,(s+c)*h/2];for(const p of[A,B])ln([p[0]-k[0],p[1]-k[1]],[p[0]+k[0],p[1]+k[1]]);
 const a=e.a>90.01?e.a-180:e.a,m=[(A[0]+B[0])/2,(A[1]+B[1])/2];o.push({t:'t',x:m[0]-Math.sin(a/G)*h*.85,y:m[1]+Math.cos(a/G)*h*.85,h,s:e.s||String(Math.round(H(A[0]-B[0],A[1]-B[1])*10)/10).replace('.',','),a,ha:1,va:2});return o}
const kc=new WeakMap();
/* hình đã trải của một đối tượng: nét, tô, khung bao */
function shape(e,blocks,hide){let r=kc.get(e);if(r&&r.b===blocks&&r.h===hide?.v)return r;r={b:blocks,h:hide?.v,lines:[],fills:[],texts:[],bb:[1e18,1e18,-1e18,-1e18]};const gr=p=>{const b=r.bb;if(p[0]<b[0])b[0]=p[0];if(p[1]<b[1])b[1]=p[1];if(p[0]>b[2])b[2]=p[0];if(p[1]>b[3])b[3]=p[1]};
 flat(e,blocks,{hide,line:(p,s,z,ht)=>{p.forEach(gr);r.lines.push({p,s,ht})},fill:(l,s)=>{l.forEach(q=>q.forEach(gr));r.fills.push({l,s})},text:(t,s)=>{const w=TW(t.s,t.h),n=t.s.split('\n').length*t.h*1.6,x=-[0,.5,1][t.ha||0]*w,y=[0,0,-n/2,-n][t.va||0],c=Math.cos((t.a||0)/G),d=Math.sin((t.a||0)/G);for(const[a,b]of[[x,y],[x+w,y],[x,y+n],[x+w,y+n]])gr([t.x+a*c-b*d,t.y+a*d+b*c]);r.texts.push({t,s})}});kc.set(e,r);return r}

/* ---- Tìm vùng kín quanh một điểm ---- */
function trace(segs,P,tol=.5){
 const nx=[],ny=[],grid=new Map(),node=(x,y)=>{const i=Math.round(x/tol),j=Math.round(y/tol);for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const q of grid.get((i+a)+','+(j+b))||[])if(H(nx[q]-x,ny[q]-y)<=tol)return q;const id=nx.push(x)-1;ny.push(y);const k=i+','+j;grid.has(k)?grid.get(k).push(id):grid.set(k,[id]);return id};
 segs=segs.filter(s=>H(s[2]-s[0],s[3]-s[1])>1e-6);if(!segs.length)return null;
 let X0=1e18,Y0=1e18,X1=-1e18,Y1=-1e18;for(const s of segs){X0=Math.min(X0,s[0],s[2]);X1=Math.max(X1,s[0],s[2]);Y0=Math.min(Y0,s[1],s[3]);Y1=Math.max(Y1,s[1],s[3])}
 const N=Math.max(4,Math.min(160,Math.ceil(Math.sqrt(segs.length)))),cw=(X1-X0)/N||1,ch=(Y1-Y0)/N||1,cell=Array.from({length:N*N},()=>[]),ci=(v,o,w)=>Math.max(0,Math.min(N-1,Math.floor((v-o)/w)));
 const cuts=segs.map(()=>[0,1]),seen=new Set();
 segs.forEach((s,k)=>{for(let i=ci(Math.min(s[0],s[2])-tol,X0,cw);i<=ci(Math.max(s[0],s[2])+tol,X0,cw);i++)for(let j=ci(Math.min(s[1],s[3])-tol,Y0,ch);j<=ci(Math.max(s[1],s[3])+tol,Y0,ch);j++){const c=cell[j*N+i];for(const q of c){const id=q*segs.length+k;if(seen.has(id))continue;seen.add(id);cross(q,k)}c.push(k)}});
 function cross(a,b){const s=segs[a],t=segs[b],dx=s[2]-s[0],dy=s[3]-s[1],ex=t[2]-t[0],ey=t[3]-t[1],l=dx*dx+dy*dy,m=ex*ex+ey*ey,D=dx*ey-dy*ex;
  if(Math.abs(D)>1e-9*Math.sqrt(l*m)){const u=((t[0]-s[0])*ey-(t[1]-s[1])*ex)/D,v=((t[0]-s[0])*dy-(t[1]-s[1])*dx)/D,p=tol/Math.sqrt(l),q=tol/Math.sqrt(m);if(u>-p&&u<1+p&&v>-q&&v<1+q){if(u>0&&u<1)cuts[a].push(u);if(v>0&&v<1)cuts[b].push(v)}}
  const on=(px,py,z,dx,dy,l,c)=>{const u=((px-z[0])*dx+(py-z[1])*dy)/l;if(u>0&&u<1&&H(z[0]+dx*u-px,z[1]+dy*u-py)<=tol)c.push(u)};on(t[0],t[1],s,dx,dy,l,cuts[a]);on(t[2],t[3],s,dx,dy,l,cuts[a]);on(s[0],s[1],t,ex,ey,m,cuts[b]);on(s[2],s[3],t,ex,ey,m,cuts[b])}
 const adj=[],ek=new Set(),link=(a,b)=>{if(a==b)return;const k=a<b?a+'_'+b:b+'_'+a;if(ek.has(k))return;ek.add(k);(adj[a]||=[]).push(b);(adj[b]||=[]).push(a)};
 segs.forEach((s,k)=>{const c=cuts[k].sort((a,b)=>a-b);let p=node(s[0],s[1]);for(let i=1;i<c.length;i++){const q=node(s[0]+(s[2]-s[0])*c[i],s[1]+(s[3]-s[1])*c[i]);link(p,q);p=q}});
 const st=[];adj.forEach((a,i)=>a&&a.length==1&&st.push(i));while(st.length){const i=st.pop();if(!adj[i]||adj[i].length!=1)continue;const j=adj[i][0];adj[i]=[];adj[j]=adj[j].filter(q=>q!=i);if(adj[j].length==1)st.push(j)}
 const ang=(i,j)=>Math.atan2(ny[j]-ny[i],nx[j]-nx[i]);adj.forEach((a,i)=>a?.sort((p,q)=>ang(i,p)-ang(i,q)));
 const face=(a,b)=>{const o=[];let u=a,v=b,g=0;do{o.push(u);const l=adj[v],w=l[(l.indexOf(u)-1+l.length)%l.length];u=v;v=w}while(!(u==a&&v==b)&&g++<200000);return o},pts=f=>f.map(i=>[nx[i],ny[i]]);
 const hits=[];adj.forEach((l,i)=>l?.forEach(j=>{if(ny[i]<=P[1]&&ny[j]>P[1]){const x=nx[i]+(nx[j]-nx[i])*(P[1]-ny[i])/(ny[j]-ny[i]);if(x>P[0])hits.push([x,i,j])}}));hits.sort((a,b)=>a[0]-b[0]);
 let loop=null,fs=null;for(const[,i,j]of hits){const f=face(i,j),r=pts(f);if(area(r)>tol*tol&&inside(P,r)){loop=r;fs=f;break}}if(!loop)return null;
 /* các cụm nét rời nằm trong vùng là lỗ */
 const comp=new Int32Array(nx.length).fill(-1);let nc=0;adj.forEach((l,i)=>{if(!l?.length||comp[i]>=0)return;const q=[i];comp[i]=nc;while(q.length)for(const j of adj[q.pop()])if(comp[j]<0){comp[j]=nc;q.push(j)}nc++});
 const low=[];adj.forEach((l,i)=>{if(!l?.length)return;const c=comp[i];if(low[c]==null||nx[i]<nx[low[c]]||nx[i]==nx[low[c]]&&ny[i]<ny[low[c]])low[c]=i});
 const holes=[];low.forEach((i,c)=>{if(c==comp[fs[0]]||!inside([nx[i],ny[i]],loop))return;for(const j of adj[i]){const r=pts(face(i,j));if(area(r)<-tol*tol){holes.push(r);break}}});
 const clean=r=>{const o=[];r.forEach((p,i)=>{const a=o.at(-1)||r[(i-1+r.length)%r.length],b=r[(i+1)%r.length];if(Math.abs((p[0]-a[0])*(b[1]-p[1])-(p[1]-a[1])*(b[0]-p[0]))>1e-6*(H(p[0]-a[0],p[1]-a[1])*H(b[0]-p[0],b[1]-p[1])||1))o.push(p)});return o.length>2?o:r};
 return[loop,...holes.filter((h,i)=>!holes.some((g,j)=>j!=i&&Math.abs(area(g))>Math.abs(area(h))&&inside(h[0],g)))].map(clean)}

/* ---- Offset, cắt, kéo dài ---- */
const lx=(a,b,c,d)=>{const x=b[0]-a[0],y=b[1]-a[1],u=d[0]-c[0],v=d[1]-c[1],D=x*v-y*u;return Math.abs(D)<1e-9?null:((c[0]-a[0])*v-(c[1]-a[1])*u)/D};
function offset(e,d,side){if(e.t=='c'){const r=e.r+(H(side[0]-e.x,side[1]-e.y)>e.r?d:-d);return r>0?{...e,id:0,r}:null}if(e.t=='a'){const r=e.r+(H(side[0]-e.x,side[1]-e.y)>e.r?d:-d);return r>0?{...e,id:0,r}:null}
 const P=toP(e);if(!P)return null;const v=P.v.filter((p,i,a)=>!i||H(p[0]-a[i-1][0],p[1]-a[i-1][1])>1e-6),z=P.z,w=walk(v,z);let b=1e18,sg=1;for(let i=1;i<w.length;i++){const p=w[i-1],q=w[i],l=(q[0]-p[0])**2+(q[1]-p[1])**2;if(!l)continue;const t=Math.max(0,Math.min(1,((side[0]-p[0])*(q[0]-p[0])+(side[1]-p[1])*(q[1]-p[1]))/l)),D=H(p[0]+(q[0]-p[0])*t-side[0],p[1]+(q[1]-p[1])*t-side[1]);if(D<b-1e-9){b=D;sg=(q[0]-p[0])*(side[1]-p[1])-(q[1]-p[1])*(side[0]-p[0])>0?1:-1}}
 if(z)sg=inside(side,w)==(area(w)>0)?1:-1;d*=sg;const n=z?v.length:v.length-1,S=[];for(let i=0;i<n;i++){const p=v[i],q=v[(i+1)%v.length];if(p[2]){const c=bulge(p,q,p[2]),f=(c.r-Math.sign(p[2])*d)/c.r;if(f<=1e-6)return null;S.push([[c.x+(p[0]-c.x)*f,c.y+(p[1]-c.y)*f],[c.x+(q[0]-c.x)*f,c.y+(q[1]-c.y)*f],p[2]])}else{const l=H(q[0]-p[0],q[1]-p[1]),a=-(q[1]-p[1])/l*d,o=(q[0]-p[0])/l*d;S.push([[p[0]+a,p[1]+o],[q[0]+a,q[1]+o],0])}}
 for(let i=0;i<(z?n:n-1);i++){const A=S[i],B=S[(i+1)%n];if(!A[2]&&!B[2]){const t=lx(A[0],A[1],B[0],B[1]);if(t!=null){const p=[A[0][0]+(A[1][0]-A[0][0])*t,A[0][1]+(A[1][1]-A[0][1])*t];A[1]=p;B[0]=p}}}
 const o=[];S.forEach((s,i)=>{const l=o.at(-1);if(l&&H(l[0]-s[0][0],l[1]-s[0][1])<1e-6)l[2]=s[2];else o.push([...s[0],s[2]]);if(i<n-1||!z)o.push([...s[1],0])});if(z&&o.length>1&&H(o[0][0]-o.at(-1)[0],o[0][1]-o.at(-1)[1])<1e-6)o.pop();const q=v=>Math.round(v*1e6)/1e6+0;return fromP(o.map(p=>p[2]?[q(p[0]),q(p[1]),p[2]]:[q(p[0]),q(p[1])]),z,e)}
const cutsOf=(w,segs)=>{const c=[];for(let i=1;i<w.length;i++){const p=w[i-1],q=w[i];for(const s of segs){if(Math.max(p[0],q[0])<Math.min(s[0],s[2])-1||Math.min(p[0],q[0])>Math.max(s[0],s[2])+1||Math.max(p[1],q[1])<Math.min(s[1],s[3])-1||Math.min(p[1],q[1])>Math.max(s[1],s[3])+1)continue;const t=lx(p,q,[s[0],s[1]],[s[2],s[3]]),u=lx([s[0],s[1]],[s[2],s[3]],p,q);if(t!=null&&t>=-1e-6&&t<=1+1e-6&&u>=-1e-4&&u<=1+1e-4){const a=p[2],b=q[2];c.push(a+(b-a)*Math.max(0,Math.min(1,t)))}}}return c.sort((a,b)=>a-b)};
const nearU=(w,x)=>{let b=1e18,u=0;for(let i=1;i<w.length;i++){const p=w[i-1],q=w[i],l=(q[0]-p[0])**2+(q[1]-p[1])**2;if(!l)continue;const t=Math.max(0,Math.min(1,((x[0]-p[0])*(q[0]-p[0])+(x[1]-p[1])*(q[1]-p[1]))/l)),d=H(p[0]+(q[0]-p[0])*t-x[0],p[1]+(q[1]-p[1])*t-x[1]);if(d<b){b=d;u=p[2]+(q[2]-p[2])*t}}return{u,d:b}};
const part=(v,z,a,b)=>{const n=z?v.length:v.length-1,o=[],P=i=>v[((i%v.length)+v.length)%v.length];let i=Math.floor(a+1e-9),f=a-i;if(f<1e-9)f=0;while(i+f<b-1e-9){const e=Math.min(1,b-i),p=P(i),q=P(i+1),s=at(p,q,f);o.push(p[2]?[...s,Math.tan(Math.atan(p[2])*(e-f))]:s);if(i+e>=b-1e-9){o.push(at(p,q,e));break}i++;f=0}return o};
function trim(e,x,segs){const P=toP(e);if(!P)return null;const n=P.z?P.v.length:P.v.length-1,w=walk(P.v,P.z),c=cutsOf(w,segs).filter((u,i,a)=>(!i||u-a[i-1]>1e-6)&&(P.z||u>1e-6&&u<n-1e-6)),u=nearU(w,x).u;if(!c.length)return null;const o=[];
 if(P.z){if(c.length<2)return null;let lo=c.filter(k=>k<=u).at(-1),hi=c.find(k=>k>u);if(lo==null)lo=c.at(-1)-n;if(hi==null)hi=c[0]+n;o.push(part(P.v,1,hi,lo+n))}
 else{const lo=c.filter(k=>k<=u).at(-1),hi=c.find(k=>k>u);if(lo!=null)o.push(part(P.v,0,0,lo));if(hi!=null)o.push(part(P.v,0,hi,n))}
 return o.filter(v=>v.length>1).map(v=>fromP(v,0,e))}
function extend(e,x,segs){if(e.t!='l'&&!(e.t=='p'&&!e.z))return null;const v=toP(e).v,s=H(x[0]-v[0][0],x[1]-v[0][1])<H(x[0]-v.at(-1)[0],x[1]-v.at(-1)[1]),a=s?v[1]:v.at(-2),b=s?v[0]:v.at(-1);if(s?v[0][2]:v.at(-2)[2])return null;let t=1e18;for(const g of segs){const u=lx(a,b,[g[0],g[1]],[g[2],g[3]]),k=lx([g[0],g[1]],[g[2],g[3]],a,b);if(u!=null&&u>1+1e-6&&k>=-1e-6&&k<=1+1e-6)t=Math.min(t,u)}if(t>1e17)return null;const p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],q=v.map(o=>[...o]);q[s?0:q.length-1]=p;return fromP(q,0,e)}
const arc3=(a,b,c)=>{const D=2*(a[0]*(b[1]-c[1])+b[0]*(c[1]-a[1])+c[0]*(a[1]-b[1]));if(Math.abs(D)<1e-6)return null;const q=p=>p[0]**2+p[1]**2,x=(q(a)*(b[1]-c[1])+q(b)*(c[1]-a[1])+q(c)*(a[1]-b[1]))/D,y=(q(a)*(c[0]-b[0])+q(b)*(a[0]-c[0])+q(c)*(b[0]-a[0]))/D,A=p=>norm(Math.atan2(p[1]-y,p[0]-x)*G),r=H(a[0]-x,a[1]-y),s=A(a),m=norm(A(b)-s),n=norm(A(c)-s);return m<n?{x,y,r,a:s,b:A(c)}:{x,y,r,a:A(c),b:s}};

/* ---- Chữ Việt cũ: TCVN3 (.Vn...) và VNI ---- */
const T3='µ¸¶·¹¨»¾¼½Æ©ÇÊÈÉË®ÌÐÎÏÑªÒÕÓÔÖ×ÝØÜÞßãáâä«åèæçé¬êíëìîïóñòô\u00adõøö÷ùúýûüþ¡¢§£¤¥¦',TU='àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵĂÂĐÊÔƠƯ';
const C58={'Ă':'Ã','\u0300':'Ì','Đ':'Ð','\u0309':'Ò','Ơ':'Õ','Ư':'Ý','\u0303':'Þ','ă':'ã','\u0301':'ì','đ':'ð','\u0323':'ò','ơ':'õ','ư':'ý','₫':'þ'};
const raw=s=>[...s].map(c=>C58[c]||c).join('');
const tcvn=s=>[...raw(s)].map(c=>{const i=T3.indexOf(c);return i<0?c:TU[i]}).join('');
const VT={'ù':'\u0301','ø':'\u0300','û':'\u0309','õ':'\u0303','ï':'\u0323'},VA={'â':'â','á':'ấ','à':'ầ','å':'ẩ','ã':'ẫ','ä':'ậ','ê':'ă','é':'ắ','è':'ằ','ú':'ẳ','ü':'ẵ','ë':'ặ'},VE={'â':'ê','á':'ế','à':'ề','å':'ể','ã':'ễ','ä':'ệ'},VO={'â':'ô','á':'ố','à':'ồ','å':'ổ','ã':'ỗ','ä':'ộ'},V1={'ô':'ơ','ö':'ư','ñ':'đ','í':'í','ì':'ì','æ':'ỉ','ó':'ĩ','ò':'ị','î':'ỵ'};
const vni=s=>{const c=[...raw(s)];let o='';for(let i=0;i<c.length;i++){const l=c[i].toLowerCase(),up=l!=c[i],n=(c[i+1]||'').toLowerCase();let r=V1[l]||l,k=0;const tb={a:VA,e:VE,o:VO}[l];if(tb?.[n]){r=tb[n];k=1}else if('aeouyôö'.includes(l)&&VT[n]){r=(r+VT[n]).normalize('NFC');k=1}o+=up?r.toUpperCase():V1[l]||k?r:c[i];i+=k}return o};
const viet=(s,f)=>{f=(f||'').toLowerCase();if(/^\.?vn(?!i)/.test(f)&&/[\u0080-\uffff]/.test(s)&&![...s].some(c=>/[ạ-ỹ]/i.test(c)))s=tcvn(s);else if(/^vni/.test(f))s=vni(s);return/^\.?vn.*h(\.ttf|\.shx)?$/.test(f)?s.toUpperCase():s};
const code=s=>String(s??'').replace(/\\U\+([0-9A-F]{4})/gi,(_,h)=>String.fromCharCode(parseInt(h,16))).replace(/%%c/gi,'Ø').replace(/%%d/gi,'°').replace(/%%p/gi,'±').replace(/%%[uok]/gi,'').replace(/%%(\d{3})/g,(_,n)=>String.fromCharCode(+n));
const mt=s=>String(s??'').replace(/\\\\/g,'\u0001').replace(/\\P/g,'\n').replace(/\\~/g,' ').replace(/\\S([^;]*?)[#^\/]([^;]*);/g,'$1/$2').replace(/\\[ACcFfHhQTWp][^;\\{}]*;/g,'').replace(/\\[LlOoKkN]/g,'').replace(/\\([{}])/g,(_,c)=>c=='{'?'\u0002':'\u0003').replace(/[{}]/g,'').replace(/\u0001/g,'\\').replace(/\u0002/g,'{').replace(/\u0003/g,'}');

/* ---- Nhập DWG/DXF (thư viện acad-ts, MIT) ---- */
function read(bytes,name){const A=ACAD;let doc;if(/\.dwg$/i.test(name))doc=A.DwgReader.readFromStream(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),()=>{});else{doc=A.DxfReader.readFromStream(bytes,()=>{});doc.vpx=dxfVp(bytes)}return doc}
/* acad-ts bỏ qua hai mã của VIEWPORT khi đọc DXF: 340 đường cắt không chữ nhật, 68 = 0 là tắt */
function dxfVp(bytes){const s=new TextDecoder('latin1').decode(bytes),o=new Map(),re=/\n[ \t]*0\r?\nVIEWPORT[ \t]*\r?\n/g;if(s.startsWith('AutoCAD Binary'))return o;while(re.exec(s)){const v={};let h=0,i=re.lastIndex;for(;;){let e=s.indexOf('\n',i);if(e<0)break;const c=+s.slice(i,e);i=e+1;if(c==0)break;e=s.indexOf('\n',i);if(e<0)break;const x=s.slice(i,e).trim();i=e+1;if(c==5)h=parseInt(x,16);if(c==340)v.clip=parseInt(x,16);if(c==68)v.off=x=='0'}if(h)o.set(h,v)}return o}
const UN={1:25.4,2:304.8,5:10,6:1000,7:1e6,14:100};
const unitOf=doc=>UN[doc.header?.insUnits]||1;
function convert(doc,U=1){const A=ACAD,skip={},O={layers:{},lts:{},blocks:{},ents:[],skip,ver:doc.header?.versionString||''},ls=doc.header?.lineTypeScale||1;
 const col=c=>!c||c.isByLayer||c.index===256?undefined:c.isTrueColor?'#'+[c.r,c.g,c.b].map(v=>(v||0).toString(16).padStart(2,'0')).join(''):c.isByBlock?0:Math.abs(c.index);
 for(const l of doc.layers)O.layers[l.name]={c:col(l.color)||7,...(l.isOn===false||(l.layerFlags&1)?{off:1}:{}),...(l.plotFlag===false||/^defpoints$/i.test(l.name)?{np:1}:{}),...(l.lineWeight>0?{lw:l.lineWeight}:{}),...(l.lineType&&!/^(continuous|bylayer|byblock)$/i.test(l.lineType.name)?{k:l.lineType.name}:{})};
 for(const t of doc.lineTypes||[]){const s=[...t.segments].map(q=>q.length*ls*U);if(s.length)O.lts[t.name]=s}
 const X=p=>[p.x*U,p.y*U],flip=n=>n&&n.z<-.5,font=e=>e.style?.trueType&&typeof e.style.trueType=='string'?e.style.trueType:e.style?.filename||'';
 const T=(e,s,x,y,h,a,ha,va,wf)=>({t:'t',x,y,h:h||1,s:viet(code(s),font(e)),a:norm(a*G),ha,va,...(wf&&Math.abs(wf-1)>.01?{w:wf}:{})});
 const poly=(p,z,o={})=>({t:'p',v:p,...(z?{z:1}:{}),...o});
 function one(e){const N=(e.objectName||'').toUpperCase(),C=e.constructor.name;const m=flip(e.normal)?p=>[-p[0],p[1]]:p=>p,neg=flip(e.normal);
  switch(N){
  case'LINE':return[{t:'l',p:[...X(e.startPoint),...X(e.endPoint)]}];
  case'CIRCLE':{const p=m(X(e.center));return[{t:'c',x:p[0],y:p[1],r:e.radius*U}]}
  case'ARC':{const p=m(X(e.center)),a=e.startAngle*G,b=e.endAngle*G;return[{t:'a',x:p[0],y:p[1],r:e.radius*U,a:norm(neg?180-b:a),b:norm(neg?180-a:b)}]}
  case'LWPOLYLINE':{const v=e.vertices.map(q=>{const p=m(X(q.location));return q.bulge?[...p,neg?-q.bulge:q.bulge]:p});if(v.length<2)return[];const w=e.constantWidth||Math.max(0,...e.vertices.map(q=>Math.max(q.startWidth||0,q.endWidth||0)));return[poly(v,e.isClosed,w>0?{w:w*U}:{})]}
  case'POLYLINE':{const p=/Mesh|Poly(face|gon)/i.test(C)?null:[...e.vertices].filter(q=>q.location&&!(q.flags&16)).map(q=>{const r=m(X(q.location));return q.bulge?[...r,neg?-q.bulge:q.bulge]:r});if(!p||p.length<2)break;return[poly(p,e.isClosed)]}
  case'ELLIPSE':{const full=e.isFullEllipse,p=e.polygonalVertexes(72).map(X);return p.length>1?[poly(p,full)]:[]}
  case'SPLINE':{let r=e.tryPolygonalVertexes(Math.min(400,Math.max(24,(e.controlPoints.length||e.fitPoints.length)*8)));let p=r.success?r.points:e.fitPoints.length?e.fitPoints:e.controlPoints;return p.length>1?[poly(p.map(X),e.isClosed&&!r.success)]:[]}
  case'TEXT':case'ATTRIB':case'ATTDEF':{if(N=='ATTDEF')return[];const h=e.horizontalAlignment|0,v=e.verticalAlignment|0,al=(h==0&&v==0)||h==3||h==5?e.insertPoint:e.alignmentPoint,p=m(X(al)),s=code(e.value);if(!s.trim())return[];return[T(e,e.value,p[0],p[1],e.height*U,neg?-e.rotation:e.rotation,h==4?1:h==1?1:h==2?2:0,h==4?2:v,e.widthFactor)]}
  case'MTEXT':{const s=mt(e.value);if(!s.trim())return[];const f=/\\[Ff]([^|;]+)/.exec(e.value)?.[1],k=(e.attachmentPoint||1)-1,p=X(e.insertPoint),o=T(e,s,p[0],p[1],e.height*U,e.rotation,k%3,[3,2,1][Math.floor(k/3)]);if(f)o.s=viet(code(s),f);const w=(e.rectangleWidth||0)*U;if(w>o.h*2)o.s=o.s.split('\n').map(l=>{const n=Math.max(4,Math.floor(w/(o.h*.62)));let r='',c='';for(const q of l.split(' ')){if(c&&(c+' '+q).length>n){r+=c+'\n';c=q}else c=c?c+' '+q:q}return r+c}).join('\n');return[o]}
  case'SOLID':case'TRACE':return[{t:'s',v:[e.firstCorner,e.secondCorner,e.fourthCorner,e.thirdCorner].map(X).map(m)}];
  case'3DFACE':return[poly([e.firstCorner,e.secondCorner,e.thirdCorner,e.fourthCorner].map(X),1)];
  case'POINT':{const p=X(e.location);return[]}
  case'LEADER':{const v=e.vertices.map(X);if(v.length<2)return[];const o=[poly(v)];if(e.arrowHeadEnabled){const a=v[0],b=v[1],l=H(b[0]-a[0],b[1]-a[1])||1,z=Math.min(l*.5,(e.style?.arrowSize||2.5)*(e.style?.scaleFactor||1)*U),u=[(b[0]-a[0])/l*z,(b[1]-a[1])/l*z];o.push({t:'s',v:[a,[a[0]+u[0]-u[1]*.17,a[1]+u[1]+u[0]*.17],[a[0]+u[0]+u[1]*.17,a[1]+u[1]-u[0]*.17]]})}return o}
  case'MULTILEADER':{const c=e.contextData,o=[];for(const r of c.leaderRoots||[])for(const l of r.lines){const v=[...l.points.map(X),X(r.connectionPoint)];if(v.length>1)o.push(poly(v));const a=v[0],b=v[1];if(b){const d=H(b[0]-a[0],b[1]-a[1])||1,z=Math.min(d*.5,(c.arrowheadSize||e.arrowheadSize||2.5)*U),u=[(b[0]-a[0])/d*z,(b[1]-a[1])/d*z];o.push({t:'s',v:[a,[a[0]+u[0]-u[1]*.17,a[1]+u[1]+u[0]*.17],[a[0]+u[0]+u[1]*.17,a[1]+u[1]-u[0]*.17]]})}}if(c.textLabel){const p=X(c.textLocation);o.push(T({style:c.textStyle},mt(c.textLabel),p[0],p[1],c.textHeight*U,c.textRotation||0,0,3))}return o}
  case'MLINE':{const st=e.style?.elements||[],n=Math.max(1,...e.vertices.map(v=>v.segments.length)),o=[];for(let i=0;i<n;i++){const v=e.vertices.map(q=>{const d=q.segments[i]?.parameters?.[0]||0;return X({x:q.position.x+q.miter.x*d,y:q.position.y+q.miter.y*d})});if(v.length>1)o.push(poly(v,!!(e.flags&2)))}return o}
  case'HATCH':{const loops=[];for(const p of e.paths){let r=[];const ed=p.edges;if(ed.length==1&&ed[0].vertices){const v=ed[0].vertices.map(q=>q.z?[q.x*U,q.y*U,q.z]:X(q));r=walk(v,1).map(q=>[q[0],q[1]])}else try{r=p.getPoints(24).map(X)}catch{}r=r.map(m);if(r.length>1&&H(r[0][0]-r.at(-1)[0],r[0][1]-r.at(-1)[1])<1e-6)r.pop();if(r.length>2)loops.push(r)}if(!loops.length)return[];const g=e.gradientColor?.enabled,o={t:'h',loops,pat:e.pattern?.name||'SOLID'};if(!e.isSolid&&!g&&e.pattern?.lines?.length)o.lines=e.pattern.lines.map(l=>({a:l.angle*G,x:l.basePoint.x*U,y:l.basePoint.y*U,dx:l.offset.x*U,dy:l.offset.y*U,d:l.dashLengths.map(v=>v*U)}));return[o]}
  case'INSERT':case'ACAD_TABLE':{const n=e.block?.name;if(!n)return[];const p=m(X(e.insertPoint)),o=[];const nc=Math.max(1,Math.min(200,e.columnCount||1)),nr=Math.max(1,Math.min(200,e.rowCount||1)),r=neg?-e.rotation*G:e.rotation*G,M=rot(r);for(let i=0;i<nc;i++)for(let j=0;j<nr;j++){const d=ap(M,i*(e.columnSpacing||0)*U,j*(e.rowSpacing||0)*U);o.push({t:'i',n,x:p[0]+d[0],y:p[1]+d[1],sx:neg?-e.xScale:e.xScale,sy:e.yScale,a:norm(r)})}if(e.attributes){const at=[...e.attributes].filter(q=>!((q.flags||0)&1)).flatMap(q=>one(q).map(t=>({...t,...sty(q)})));if(at.length)o[0].at=at}return o}
  case'VIEWPORT':return[];
  default:if(/^DIMENSION|_DIMENSION/.test(N)&&e.block){const n=e.block.name;if(/Linear|Aligned/.test(C)){const p1=X(e.firstPoint),p2=X(e.secondPoint);return[{t:'d',n,p1,p2,dl:X(e.definitionPoint),tx:X(e.textMiddlePoint),a:norm(/Linear/.test(C)?e.rotation*G:Math.atan2(p2[1]-p1[1],p2[0]-p1[0])*G)%180,...(e.text&&e.text!='<>'?{s:mt(e.text)}:{}),h:2.5*(doc.header?.dimensionScaleFactor||1)*U}]}return[{t:'i',n,x:0,y:0,sx:1,sy:1,a:0}]}}
  skip[N||C]=(skip[N||C]||0)+1;return[]}
 const sty=e=>{const o={L:e.layer?.name||'0'},c=col(e.color),k=e.lineType?.name;if(c!==undefined)o.c=c;if(k&&!/^(bylayer|byblock)$/i.test(k))o.k=k;return o};
 const list=(es,b)=>{const o=[];for(const e of es){if(e.isInvisible)continue;try{for(const q of one(e))o.push({...q,...sty(e)})}catch(x){const N=e.objectName||'?';skip[N]=(skip[N]||0)+1}}return b&&(b.x||b.y)?o.map(q=>tf(q,mv(-b.x*U,-b.y*U))):o};
 for(const b of doc.blockRecords)if(!/^\*(model|paper)_space/i.test(b.name))O.blocks[b.name]=list(b.entities,b.blockEntity?.basePoint);
 let src=doc.modelSpace.entities;try{src=doc.modelSpace.getSortedEntities()}catch{}O.ents=list(src);
 O.lays=layouts();
 /* bỏ block ẩn danh không dùng */
 const use=new Set(),go=a=>a.forEach(e=>{if(e.n&&!use.has(e.n)){use.add(e.n);go(O.blocks[e.n]||[])}});go(O.ents);O.lays.forEach(l=>go(l.ents));for(const n in O.blocks)if(n[0]!='*'){use.add(n);go(O.blocks[n])}for(const n in O.blocks)if(!use.has(n))delete O.blocks[n];

 function layouts(){const o=[];for(const l of[...(doc.layouts||[])].sort((a,b)=>a.tabOrder-b.tabOrder)){const b=l.associatedBlock;if(!b||l.name=='Model'||!/^\*paper_space/i.test(b.name))continue;
  const es=[...b.entities],ents=list(es),bb=[1e18,1e18,-1e18,-1e18],V=[];
  for(const v of es)if(v.objectName=='VIEWPORT'&&!v.representsPaper&&v.width>0&&v.height>0){const x=doc.vpx?.get(v.handle)||{},e=v.boundary||x.clip&&es.find(q=>q.handle==x.clip),c=X(v.center),w=v.width*U/2,h=v.height*U/2,rc=[[c[0]-w,c[1]-h],[c[0]+w,c[1]-h],[c[0]+w,c[1]+h],[c[0]-w,c[1]+h]];
   let cp=null;if(e)try{const q=toP(one(e)[0]);cp=walk(q.v,1).map(p=>[p[0],p[1]]);if(cp.length<3)cp=null}catch{}
   if(!cp)ents.push({t:'p',z:1,v:rc,...sty(v)});const d=v.viewDirection,k=v.height/v.viewHeight,a=v.twistAngle*G,t=X(v.viewTarget),q=X(v.viewCenter);
   V.push({clip:cp||rc,k,a,M:mul(mul(mv(...c),[k,0,0,k,0,0]),mul(mv(-q[0],-q[1]),mul(rot(a),mv(-t[0],-t[1])))),L:v.layer?.name||'0',fr:[...new Set(v.frozenLayers.map(f=>f?.name).filter(Boolean))],...((v.status&0x20000)||x.off?{off:1}:{}),...(!(k>0&&k<1e9)||Math.abs(d.x)+Math.abs(d.y)>1e-4*Math.abs(d.z)||d.z<=0?{d3:1}:{})})}
  if(!ents.length&&!V.length)continue;ents.forEach(e=>{const q=shape(e,O.blocks).bb;for(const i of[0,1]){bb[i]=Math.min(bb[i],q[i]);bb[i+2]=Math.max(bb[i+2],q[i+2])}});
  /* thiết lập in: khổ giấy ghi theo chiều đứng của máy in, xoay 90 thì đổi cạnh và đổi lề; đơn vị layout có thể là inch */
  const r=l.paperRotation|0,m=l.unprintableMargin||{},mg=[[m.left,m.bottom,m.right,m.top],[m.top,m.left,m.bottom,m.right],[m.right,m.top,m.left,m.bottom],[m.bottom,m.right,m.top,m.left]][r].map(v=>v||0),ty=l.plotType,W=[l.windowLowerLeftX,l.windowUpperLeftX].sort((a,b)=>a-b),Y=[l.windowLowerLeftY,l.windowUpperLeftY].sort((a,b)=>a-b);
  let w=r&1?l.paperHeight:l.paperWidth,h=r&1?l.paperWidth:l.paperHeight,s=l.numeratorScale/l.denominatorScale*(l.paperUnits==0?25.4:1)/U;if(!(s>0&&s<1e9))s=1/U;
  const A=ty==4&&W[1]>W[0]&&Y[1]>Y[0]?[W[0]*U,Y[0]*U,W[1]*U,Y[1]*U]:ty==1?bb:null;let x,y;
  if(!(w>1&&h>1)){w=(bb[2]-bb[0])*s+20;h=(bb[3]-bb[1])*s+20;x=10-bb[0]*s;y=10-bb[1]*s}
  else{const pw=w-mg[0]-mg[2],ph=h-mg[1]-mg[3],aw=A&&A[2]-A[0],ah=A&&A[3]-A[1];if(A&&(l.flags&16)&&l.scaledFit==0)s=Math.min(pw/aw,ph/ah);x=mg[0]+(l.plotOriginX||0)-(A?A[0]*s:0);y=mg[1]+(l.plotOriginY||0)-(A?A[1]*s:0);if(A&&(l.flags&4)){x=mg[0]+(pw-aw*s)/2-A[0]*s;y=mg[1]+(ph-ah*s)/2-A[1]*s}}
  const T=[s,0,0,s,x,y];o.push({n:l.name,w,h,lt:s,...(l.styleSheet?{css:l.styleSheet}:{}),ents:ents.map(e=>tf(e,T)),vps:V.map(v=>({...v,k:v.k*s,M:mul(T,v.M),clip:v.clip.map(p=>ap(T,...p)),...(l.layoutFlags&1?{lt:s}:{})}))})}
 return o}
 return O}

/* ---- Xuất DWG 2018 / DXF 2018 ---- */
function write(m,fmt){const A=ACAD,doc=new A.CadDocument();doc.header.version=A.ACadVersion.AC1032;doc.header.insUnits=4;doc.header.lineTypeScale=1;
 const V=(x,y)=>new A.XYZ(x,y,0),V2=(x,y)=>new A.XY(x,y),col=c=>c===0?A.Color.byBlock:typeof c=='string'?new A.Color(...[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))):new A.Color(c);
 const lts=new Map(),lay=new Map(),blk=new Map();
 const LT=n=>{if(lts.has(n))return lts.get(n);if(!m.lts[n])return null;const t=new A.LineType(n);t.description='';for(const l of m.lts[n]){const s=new A.LineTypeSegment();s.length=l;t.addSegment(s)}doc.lineTypes.add(t);lts.set(n,t);return t};
 const safe=n=>String(n).replace(/[<>\/\\":;?*|=,`]/g,'_').trim()||'0';
 const LY=n=>{n=safe(n);if(lay.has(n))return lay.get(n);let l=[...doc.layers].find(q=>q.name.toLowerCase()==n.toLowerCase());const d=m.layers[n]||{};if(!l){l=new A.Layer(n);l.color=col(d.c||7);doc.layers.add(l)}else if(d.c)l.color=col(d.c);if(d.off)l.isOn=false;if(d.np)l.plotFlag=false;if(d.lw)l.lineWeight=d.lw;const t=d.k&&LT(d.k);if(t)l.lineType=t;lay.set(n,l);return l};
 const ts=new A.TextStyle('DLA');ts.filename='arial.ttf';doc.textStyles.add(ts);
 const ds=new A.DimensionStyle('DLA');const S={scaleFactor:m.scale,textHeight:2.5,arrowSize:2.5,extensionLineOffset:2.5,extensionLineExtension:1.25,tickSize:1.25,dimensionLineGap:.8,textVerticalAlignment:1,textInsideHorizontal:false,textOutsideHorizontal:false,decimalPlaces:0,linearScaleFactor:1};for(const k in S)if(k in ds)ds[k]=S[k];if('style'in ds)ds.style=ts;doc.dimensionStyles.add(ds);
 const BK=n=>{if(blk.has(n))return blk.get(n);if(!m.blocks[n])return null;const b=new A.BlockRecord(n[0]=='*'?'DLA_'+safe(n.slice(1)):safe(n));blk.set(n,b);fill(b,m.blocks[n]);let k=b.name,i=1;while([...doc.blockRecords].some(q=>q.name.toLowerCase()==b.name.toLowerCase()))b.name=k+'_'+i++;doc.blockRecords.add(b);return b};
 const txt=t=>{const ls=String(t.s).split('\n');if(ls.length>1){const o=new A.MText(ls.map(l=>l.replace(/[\\{}]/g,'\\$&')).join('\\P'));o.insertPoint=V(t.x,t.y);o.height=t.h;o.rotation=(t.a||0)/G;o.attachmentPoint=[7,7,4,1][t.va||0]+(t.ha||0);o.style=ts;return o}
  const o=new A.TextEntity(t.s),p=V(t.x,t.y);o.height=t.h;o.rotation=(t.a||0)/G;o.insertPoint=p;o.style=ts;if(t.w)o.widthFactor=t.w;if(t.ha||t.va){o.horizontalAlignment=t.ha||0;o.verticalAlignment=t.va||0;o.alignmentPoint=V(t.x,t.y);const w=TW(t.s,t.h),a=(t.a||0)/G,dx=-[0,.5,1][t.ha||0]*w,dy=-[0,0,.5,1][t.va||0]*t.h;o.insertPoint=V(t.x+dx*Math.cos(a)-dy*Math.sin(a),t.y+dx*Math.sin(a)+dy*Math.cos(a))}return o};
 function make(e){switch(e.t){
  case'l':return[new A.Line(V(e.p[0],e.p[1]),V(e.p[2],e.p[3]))];
  case'c':{const o=new A.Circle();o.center=V(e.x,e.y);o.radius=e.r;return[o]}
  case'a':return[new A.Arc(V(e.x,e.y),e.r,e.a/G,e.b/G)];
  case'p':{const o=new A.LwPolyline();o.vertices=e.v.map(q=>{const w=new A.LwPolylineVertex(V2(q[0],q[1]));if(q[2])w.bulge=q[2];return w});if(e.z)o.isClosed=true;if(e.w)o.constantWidth=e.w;return[o]}
  case's':{const q=e.v.map(p=>V(p[0],p[1]));return[new A.Solid(q[0],q[1],q[3]||q[2],q[2])]}
  case't':return[txt(e)];
  case'h':{const o=new A.Hatch();o.isAssociative=false;const n=safe(e.pat||'SOLID');if(e.lines){o.isSolid=false;const p=new A.HatchPattern(n.startsWith('DLA')||!PAT[n]?n:'DLA_'+n);p.lines=e.lines.map(l=>{const q=new A.HatchPatternLine();q.angle=l.a/G;q.basePoint=V2(l.x,l.y);q.offset=V2(l.dx,l.dy);q.dashLengths=[...l.d];return q});o.pattern=p;o.patternType=2}else{o.isSolid=true;o.pattern=A.HatchPattern.solid;o.patternType=1}
   o._patternScale=1;o._patternAngle=0;o.style=0;e.loops.forEach((l,i)=>{const g=new A.HatchBoundaryPathPolyline();g.vertices=l.map(q=>V(q[0],q[1]));g.isClosed=true;const p=new A.HatchBoundaryPath([g]);p.flags=(i?0:1)|2|(i?16:0);o.paths.push(p)});o.seedPoints=[V2(...e.loops[0][0])];return[o]}
  case'i':{const b=BK(e.n);if(!b)return[];const o=new A.Insert(b);o.insertPoint=V(e.x,e.y);o.xScale=e.sx||1;o.yScale=e.sy||1;o.zScale=1;o.rotation=(e.a||0)/G;return[o,...(e.at||[]).flatMap(t=>build(t))]}
  case'd':{const o=new A.DimensionLinear();o.firstPoint=V(...e.p1);o.secondPoint=V(...e.p2);o.rotation=e.a/G;const c=Math.cos(e.a/G),s=Math.sin(e.a/G),t=(e.p2[0]-e.dl[0])*c+(e.p2[1]-e.dl[1])*s;o.definitionPoint=V(e.dl[0]+c*t,e.dl[1]+s*t);if(e.s)o.text=e.s;o.style=ds;const g=[],q=x=>flat(x,m.blocks,{line:(p,st,z)=>g.push({t:'p',v:p.map(r=>[r[0],r[1]]),L:'0',c:0}),fill:l=>l.forEach(r=>r.length<5&&g.push({t:'s',v:r,L:'0',c:0})),text:r=>g.push({...r,L:'0',c:0})});q(e);const tx=g.find(r=>r.t=='t');o.textMiddlePoint=tx?V(tx.x,tx.y):V(...(e.tx||e.dl));
   const b=new A.BlockRecord('*D'+(++nd));b.isAnonymous=true;fill(b,g);doc.blockRecords.add(b);o.block=b;return[o]}
  case'n':return noteEnts(e).flatMap(q=>build(q))}return[]}
 let nd=0;const build=e=>{const r=make(e);for(const o of r){if(o._d)continue;o._d=1;o.layer=LY(e.L||'0');if(e.c!=null)o.color=col(e.c);const t=e.k&&LT(e.k);if(t)o.lineType=t}return r},fill=(b,es)=>{for(const e of es)for(const o of build(e)){delete o._d;b.entities.add(o)}};
 Object.keys(m.layers).forEach(LY);
 for(const e of m.ents)for(const o of build(e)){delete o._d;doc.modelSpace.entities.add(o)}
 if(fmt=='dwg')return A.DwgWriter.writeToBuffer(doc);const out=[],w=new A.DxfWriter({write:s=>out.push(s)},doc,false);w.write();return out.join('')}
return{G,H,ap,mul,mv,rot,mir,about,insM,area,inside,norm,arcPts,at,walk,toP,fromP,tf,PAT,patLines,hatchSegs,flat,shape,trace,offset,trim,extend,arc3,cutsOf,nearU,noteEnts,dimEnts,TW,read,unitOf,convert,write,viet,tcvn,vni}})();
