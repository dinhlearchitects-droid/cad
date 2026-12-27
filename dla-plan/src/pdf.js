/* Ghi PDF vector và đọc bảng nét in CTB của DLA Plan. Biến toàn cục DPDF.
   DPDF.Ctx giả lập phần Canvas 2D mà sheet(), drawB(), paint() dùng, nên một mã vẽ chạy được cả màn hình lẫn PDF.
   Đơn vị vào: px ở 300 dpi như khi vẽ canvas. Đơn vị ra: pt.
   Font lấy từ vendor/fonts.js (biến FONTS), chỉ nhúng những chữ có dùng. */
var DPDF=(()=>{
const K=.24,H=Math.hypot,n3=v=>{const s=v.toFixed(3);return s.includes('.')?s.replace(/\.?0+$/,'').replace(/^-0$/,'0'):s};
const mul=(m,n)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];
const pipe=async(b,T)=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(T)).arrayBuffer());
const zip=b=>pipe(b,new CompressionStream('deflate')),unzip=b=>pipe(b,new DecompressionStream('deflate'));
const rgb=c=>{let m=/^#(\w)(\w)(\w)$/.exec(c);if(m)return m.slice(1).map(x=>parseInt(x+x,16)/255);m=/^#(\w\w)(\w\w)(\w\w)$/.exec(c);return m?m.slice(1).map(x=>parseInt(x,16)/255):[0,0,0]};

/* ---- Font TrueType: tra chữ, bề rộng, rút gọn giữ nguyên số thứ tự glyph ---- */
function ttf(b64,name){const s=atob(b64),b=Uint8Array.from(s,c=>c.charCodeAt(0)),d=new DataView(b.buffer),T={};for(let i=0,n=d.getUint16(4);i<n;i++){const p=12+i*16;T[s.slice(p,p+4)]=[d.getUint32(p+8),d.getUint32(p+12)]}
 const at=t=>T[t][0],em=d.getUint16(at('head')+18),long=d.getInt16(at('head')+50),N=d.getUint16(at('maxp')+4),nh=d.getUint16(at('hhea')+34),map=new Map();
 const cm=at('cmap');for(let i=0,n=d.getUint16(cm+2);i<n;i++){const o=cm+d.getUint32(cm+8+i*8);if(d.getUint16(o)!=4)continue;const sc=d.getUint16(o+6)/2;for(let q=0;q<sc;q++){const e=d.getUint16(o+14+q*2),a=d.getUint16(o+16+sc*2+q*2),dl=d.getUint16(o+16+sc*4+q*2),rp=o+16+sc*6+q*2,r=d.getUint16(rp);for(let c=a;c<=e&&c<65535;c++){let g=r?d.getUint16(rp+r+(c-a)*2):c;if(r&&!g)continue;g=(g+dl)&65535;if(g)map.set(c,g)}}}
 const loc=i=>at('glyf')+(long?d.getUint32(at('loca')+i*4):d.getUint16(at('loca')+i*2)*2),wid=g=>d.getUint16(at('hmtx')+Math.min(g,nh-1)*4)/em;
 const cut=used=>{const keep=new Set([0,...used]);for(const g of keep){let p=loc(g);if(loc(g+1)==p||d.getInt16(p)>=0)continue;p+=10;for(let f=32;f&32;){f=d.getUint16(p);keep.add(d.getUint16(p+2));p+=4+(f&1?4:2)+(f&8?2:f&64?4:f&128?8:0)}}
  const pad=n=>(n+3)&~3;let n=0;for(const g of keep)n+=pad(loc(g+1)-loc(g));const gl=new Uint8Array(n),lo=new DataView(new ArrayBuffer((N+1)*4));let o=0;for(let g=0;g<N;g++){lo.setUint32(g*4,o);if(keep.has(g)){gl.set(b.subarray(loc(g),loc(g+1)),o);o+=pad(loc(g+1)-loc(g))}}lo.setUint32(N*4,o);
  const hd=b.slice(at('head'),at('head')+54);hd[8]=hd[9]=hd[10]=hd[11]=0;hd[50]=0;hd[51]=1;const E=['head','hhea','hmtx','maxp','cvt ','fpgm','prep'].filter(t=>T[t]).map(t=>[t,t=='head'?hd:b.subarray(T[t][0],T[t][0]+T[t][1])]);E.push(['glyf',gl],['loca',new Uint8Array(lo.buffer)]);E.sort((x,y)=>x[0]<y[0]?-1:1);
  const k=E.length,sz=E.reduce((a,e)=>a+pad(e[1].length),12+k*16),r=new Uint8Array(sz),v=new DataView(r.buffer),lg=Math.floor(Math.log2(k)),sum=(a,e)=>{let q=0;for(let i=a;i<e;i+=4)q=(q+v.getUint32(i))>>>0;return q};v.setUint32(0,65536);v.setUint16(4,k);v.setUint16(6,16<<lg);v.setUint16(8,lg);v.setUint16(10,k*16-(16<<lg));let p=12+k*16,ho=0;
  E.forEach(([t,x],i)=>{r.set(x,p);const h=12+i*16;for(let j=0;j<4;j++)r[h+j]=t.charCodeAt(j);v.setUint32(h+4,sum(p,p+pad(x.length)));v.setUint32(h+8,p);v.setUint32(h+12,x.length);if(t=='head')ho=p;p+=pad(x.length)});v.setUint32(ho+8,(0xB1B0AFBA-sum(0,sz))>>>0);return r};
 const u=1000/em,i16=o=>Math.round(d.getInt16(o)*u);return{name,map,wid,cut,used:new Map(),asc:i16(at('hhea')+4),desc:i16(at('hhea')+6),box:[36,38,40,42].map(o=>i16(at('head')+o))}}
/* ký tự hiếm gặp trong bản vẽ đổi về ký tự tương đương */
const ALT={'⌀':'Ø','∅':'Ø','\t':' ','\u00ad':'-','\u2011':'-','\u202f':' ','∆':'Δ'},SKIP=/[\u200b-\u200f\u2060\ufeff\r]/g;

class Path{constructor(){this.s=[]}moveTo(x,y){this.s.push([x,y])}lineTo(x,y){this.s.length?this.s.at(-1).push(x,y):this.moveTo(x,y)}closePath(){const q=this.s.at(-1);if(q){q.z=1;this.e=[q[0],q[1]];this.s.push([q[0],q[1]])}}}
const fonts=()=>[ttf(FONTS.Arimo,'Arimo-Regular'),ttf(FONTS.BeVietnamPro,'BeVietnamPro-Regular'),ttf(FONTS.BeVietnamProSemiBold,'BeVietnamPro-SemiBold')];
/* F: bộ font dùng chung khi ghi nhiều trang */
class Ctx{
 constructor(w,h,F=fonts()){this.F=F;this.canvas={width:w,height:h};this.H=h*K;this.o=[];this.m=[1,0,0,1,0,0];this.st=[];this.g={};this.nq=0;this.clipBox=[0,0,w*K,h*K];this.miss=new Set();this.p=new Path();Object.assign(this,{fillStyle:'#000',strokeStyle:'#000',lineWidth:1,lineCap:'butt',lineJoin:'miter',globalAlpha:1,dash:[],font:'10px Arial',textAlign:'left',textBaseline:'alphabetic'})}
 static KEEP=['m','fillStyle','strokeStyle','lineWidth','lineCap','lineJoin','dash','font','textAlign','textBaseline','globalAlpha','clipBox','nq'];
 save(){this.st.push(Ctx.KEEP.map(k=>this[k]))}
 restore(){const s=this.st.pop();if(!s)return;const n=this.nq;Ctx.KEEP.forEach((k,i)=>this[k]=s[i]);for(let i=n;i>this.nq;i--)this.o.push('Q');if(n!=this.nq)this.g={}}
 transform(...t){this.m=mul(this.m,t)}translate(x,y){this.transform(1,0,0,1,x,y)}scale(x,y){this.transform(x,0,0,y,0,0)}rotate(a){const c=Math.cos(a),s=Math.sin(a);this.transform(c,s,-s,c,0,0)}
 setLineDash(d){this.dash=d}
 /* đường dẫn dựng trực tiếp: đổi tọa độ ngay khi thêm điểm, giống canvas */
 T(x,y){const m=this.m;return[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]]}
 beginPath(){this.p=new Path()}moveTo(x,y){this.p.moveTo(...this.T(x,y))}lineTo(x,y){this.p.lineTo(...this.T(x,y))}closePath(){this.p.closePath()}
 rect(x,y,w,h){this.moveTo(x,y);this.lineTo(x+w,y);this.lineTo(x+w,y+h);this.lineTo(x,y+h);this.closePath()}
 /* điểm sang pt, bỏ phần nằm ngoài vùng in */
 sub(P,g){const m=P==this.p?[1,0,0,1,0,0]:this.m,B=this.clipBox,r=[];for(const s of P.s){if(s.length<4)continue;let a=1e9,b=1e9,c=-1e9,d=-1e9,q='',n=0;const pt=[];for(let i=0;i<s.length;i+=2){const x=(m[0]*s[i]+m[2]*s[i+1]+m[4])*K,y=this.H-(m[1]*s[i]+m[3]*s[i+1]+m[5])*K;if(x<a)a=x;if(x>c)c=x;if(y<b)b=y;if(y>d)d=y;const t=n3(x)+' '+n3(y);if(t!=q||i==s.length-2&&n<2){pt.push(t);n++}q=t}
   r.push({out:a>B[2]+g||c<B[0]-g||b>B[3]+g||d<B[1]-g,t:pt[0]+' m '+pt.slice(1).map(v=>v+' l').join(' ')+(s.z?' h':''),n,b:[a,b,c,d]})}return r}
 set(k,v){if(this.g[k]!==v){this.g[k]=v;this.o.push(v)}}
 col(c,op){return rgb(c).map(n3).join(' ')+' '+op}
 pen(w){this.set('RG',this.col(this.strokeStyle,'RG'));this.set('w',n3(w)+' w');this.set('J',(this.lineCap=='round'?1:0)+' J');this.set('j',(this.lineJoin=='round'?1:0)+' j')}
 stroke(P=this.p){const s=Math.sqrt(Math.abs(this.m[0]*this.m[3]-this.m[1]*this.m[2]))*K,w=this.lineWidth*s,L=this.sub(P,w).filter(q=>!q.out);if(!L.length)return;this.pen(w);this.set('d','['+this.dash.map(v=>n3(v*s)).join(' ')+'] 0 d');let n=0,b=[];const put=()=>{if(b.length)this.o.push(b.join('\n')+' S');b=[];n=0};for(const q of L){b.push(q.t);n+=q.n;if(n>3000)put()}put()}
 fill(P=this.p,rule){if(typeof P=='string'){rule=P;P=this.p}const L=this.sub(P,0);if(!L.length||L.every(q=>q.out))return;this.set('rg',this.col(this.fillStyle,'rg'));this.o.push(L.map(q=>q.t).join('\n')+(rule=='evenodd'?' f*':' f'))}
 clip(){const L=this.sub(this.p,0),a=L[0].b,c=this.clipBox;this.o.push('q',L.map(q=>q.t).join('\n')+' W n');this.nq++;this.g={};this.clipBox=[Math.max(a[0],c[0]),Math.max(a[1],c[1]),Math.min(a[2],c[2]),Math.min(a[3],c[3])]}
 strokeRect(x,y,w,h){const p=this.p;this.beginPath();this.rect(x,y,w,h);this.stroke();this.p=p}
 fillRect(x,y,w,h){const p=this.p;this.beginPath();this.rect(x,y,w,h);this.fill();this.p=p}
 /* chữ: chia đoạn theo font có ký tự đó */
 runs(s){const[,w,px,fam]=/^(?:(\d+) )?([\d.e+-]+)px "?([^",]+)/.exec(this.font),first=fam=='Arial'?0:+w>=600?2:1,order=[first,...[0,1,2].filter(i=>i!=first)],R=[];let W=0;
  for(let ch of String(s).normalize('NFC').replace(SKIP,'')){let i=order.find(i=>this.F[i].map.has(ch.codePointAt(0)));if(i==null&&ALT[ch]){ch=ALT[ch];i=order.find(i=>this.F[i].map.has(ch.codePointAt(0)))}if(i==null){this.miss.add(ch);i=first;ch='?'}
   const f=this.F[i],g=f.map.get(ch.codePointAt(0));f.used.set(g,ch);if(R.at(-1)?.i!=i)R.push({i,x:W,h:''});R.at(-1).h+=g.toString(16).padStart(4,'0');W+=f.wid(g)}return{R,W:W*px,px:+px}}
 measureText(s){return{width:this.runs(s).W}}
 text(s,x,y,halo){const{R,W,px}=this.runs(s);if(!R.length)return;x-=this.textAlign=='center'?W/2:this.textAlign=='right'?W:0;if(this.textBaseline=='middle')y+=px*.365;
  const m=this.m,a=m[0]*K,b=-m[1]*K,c=-m[2]*K,d=m[3]*K,z=H(c,d),at=(X,Y)=>{const p=this.T(X,Y);return[p[0]*K,this.H-p[1]*K]},B=this.clipBox,Q=[at(x,y+px*.3),at(x+W,y+px*.3),at(x,y-px),at(x+W,y-px)],X=Q.map(q=>q[0]),Y=Q.map(q=>q[1]);if(!z||Math.min(...X)>B[2]||Math.max(...X)<B[0]||Math.min(...Y)>B[3]||Math.max(...Y)<B[1])return;
  if(halo){this.pen(this.lineWidth*z);this.set('d','[] 0 d')}else this.set('rg',this.col(this.fillStyle,'rg'));
  this.o.push((halo?'/Span<</ActualText()>>BDC BT 1 Tr':'BT 0 Tr')+R.map(r=>{const p=at(x+r.x*px,y);return` /F${r.i} ${n3(px*z)} Tf ${[a/z,b/z,c/z,d/z].map(v=>+v.toFixed(5)).join(' ')} ${n3(p[0])} ${n3(p[1])} Tm <${r.h}> Tj`}).join('')+(halo?' ET EMC':' ET'))}
 fillText(s,x,y){this.text(s,x,y)}strokeText(s,x,y){this.text(s,x,y,1)}
}
/* gộp các trang Ctx (cùng bộ font) thành một file PDF */
async function blob(pg,title=''){for(const g of pg)while(g.st.length)g.restore();const E=s=>Uint8Array.from(s,c=>c.charCodeAt(0)),parts=[],off=[];let n=0;const w=s=>{const b=typeof s=='string'?E(s):s;parts.push(b);n+=b.length},ob=(i,s)=>{off[i]=n;w(`${i} 0 obj\n${s}\nendobj\n`)},stm=async(i,b,x='')=>{const z=await zip(b);off[i]=n;w(`${i} 0 obj\n<<${x}/Filter/FlateDecode/Length ${z.length}>>stream\n`);w(z);w('\nendstream\nendobj\n')};
  const u16=s=>[...Array(s.length)].map((_,i)=>s.charCodeAt(i).toString(16).padStart(4,'0')).join(''),pd=v=>String(v).padStart(2,'0'),t=new Date(),N=pg.length,F0=4+N*2;
  w('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');ob(1,'<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>');ob(2,'<</Type/Pages/Kids['+pg.map((_,i)=>`${4+i*2} 0 R`).join(' ')+`]/Count ${N}>>`);const U=pg[0].F.map((f,i)=>[f,i]).filter(q=>q[0].used.size);
  const fo=U.map(([,i],k)=>`/F${i} ${F0+k*5} 0 R`).join('');for(let i=0;i<N;i++){const g=pg[i];ob(4+i*2,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n3(g.canvas.width*K)} ${n3(g.H)}]/Contents ${5+i*2} 0 R/Resources<</Font<<${fo}>>>>>>`);await stm(5+i*2,E(g.o.join('\n')))}ob(3,`<</Title<feff${u16(title)}>/Creator(DLA Plan)/Producer(DLA Plan)/CreationDate(D:${t.getFullYear()}${pd(t.getMonth()+1)}${pd(t.getDate())}${pd(t.getHours())}${pd(t.getMinutes())}${pd(t.getSeconds())})>>`);
  let k=F0;for(const[f,i]of U){const nm='DLAPL'+'ABC'[i]+'+'+f.name,G=[...f.used].sort((a,b)=>a[0]-b[0]),h=g=>g.toString(16).padStart(4,'0'),bf=[];for(let j=0;j<G.length;j+=100){const c=G.slice(j,j+100);bf.push(`${c.length} beginbfchar\n${c.map(([g,ch])=>`<${h(g)}> <${u16(ch)}>`).join('\n')}\nendbfchar`)}
   ob(k,`<</Type/Font/Subtype/Type0/BaseFont/${nm}/Encoding/Identity-H/DescendantFonts[${k+1} 0 R]/ToUnicode ${k+4} 0 R>>`);ob(k+1,`<</Type/Font/Subtype/CIDFontType2/BaseFont/${nm}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${k+2} 0 R/CIDToGIDMap/Identity/DW 500/W[${G.map(([g])=>`${g}[${n3(f.wid(g)*1000)}]`).join('')}]>>`);
   ob(k+2,`<</Type/FontDescriptor/FontName/${nm}/Flags 4/FontBBox[${f.box.join(' ')}]/ItalicAngle 0/Ascent ${f.asc}/Descent ${f.desc}/CapHeight 716/StemV 80/FontFile2 ${k+3} 0 R>>`);const ft=f.cut(f.used.keys());await stm(k+3,ft,`/Length1 ${ft.length}`);
   await stm(k+4,E(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo <</Registry (Adobe) /Ordering (UCS) /Supplement 0>> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n${bf.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`));k+=5}
  const x=n;w(`xref\n0 ${k}\n0000000000 65535 f \n${off.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')}trailer<</Size ${k}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF`);return new Blob(parts,{type:'application/pdf'})}

/* ---- Đọc file .ctb: phần đầu 60 byte, sau đó là chữ nén zlib ----
   Trả về {màu ACI: {w bề dày mm, c màu in #hex, s độ đậm %, g thang xám}}, bỏ mục "theo đối tượng" */
async function ctb(b){const hd=String.fromCharCode(...b.slice(0,48));if(!/^PIAFILEVERSION/.test(hd))throw Error('File này không phải bảng nét CTB');if(/STBVER/.test(hd))throw Error('Đây là bảng nét theo tên (STB). Chỉ đọc được bảng theo màu (CTB).');
 const n=new DataView(b.buffer,b.byteOffset).getUint32(56,true);let t;for(const e of[60+n,b.length])try{t=new TextDecoder('latin1').decode(await unzip(b.slice(60,e)));break}catch{}if(!t)throw Error('File CTB bị hỏng hoặc khác định dạng');
 if(/^aci_table_available=FALSE/m.test(t))throw Error('Đây là bảng nét theo tên (STB). Chỉ đọc được bảng theo màu (CTB).');
 const at=[],root={};for(let l of t.split(/\r?\n/)){l=l.trim();const cur=at.at(-1)||root;if(l.endsWith('{')){at.push(cur[l.slice(0,-1).trim()]={})}else if(l=='}')at.pop();else{const i=l.indexOf('=');if(i>0){let v=l.slice(i+1);v=v[0]=='"'?v.slice(1):v.split(' ')[0];cur[l.slice(0,i)]=v}}}
 const S=root.plot_style,W=root.custom_lineweight_table||{},k=/true/i.test(root.apply_factor)?+root.scale_factor||1:1,o={};if(!S)throw Error('File CTB không có bảng nét');
 for(const i in S){const q=S[i],p={},w=+q.lineweight?+W[q.lineweight]*k:0,cl=+q.color;if(w>0)p.w=+w.toFixed(3);if(cl!=-1&&cl!=-1006632961)p.c='#'+((+(q.mode_color??cl)>>>0)&0xffffff).toString(16).padStart(6,'0');if(+q.screen<100&&+q.screen>=0)p.s=+q.screen;if(+q.color_policy&2)p.g=1;if(Object.keys(p).length)o[+i+1]=p}
 return o}
return{Ctx,Path,fonts,blob,ctb,ttf}})();
