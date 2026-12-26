// Builds data/cells.json: real Earth coastlines cut into a geodesic tile grid, with invented borders.
// Usage: node build-map.cjs <node_modules dir>   (needs world-atlas, topojson-client, d3-geo)
const fs=require('fs'),path=require('path'),nm=path.resolve(process.argv[2]);
const topo=require(nm+'/topojson-client');
const land=topo.feature(JSON.parse(fs.readFileSync(nm+'/world-atlas/land-50m.json')),'land');
const D=Math.PI/180,N=40,data=path.join(__dirname,'../data/');
const terr=JSON.parse(fs.readFileSync(data+'territories.json')).territories;
const norm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)};
const toLL=v=>[Math.asin(v[1])/D,Math.atan2(-v[2],v[0])/D];
const toV=(la,lo)=>[Math.cos(la*D)*Math.cos(lo*D),Math.sin(la*D),-Math.cos(la*D)*Math.sin(lo*D)];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
// icosphere
const p=(1+5**.5)/2;
const V=[[-1,p,0],[1,p,0],[-1,-p,0],[1,-p,0],[0,-1,p],[0,1,p],[0,-1,-p],[0,1,-p],[p,0,-1],[p,0,1],[-p,0,-1],[-p,0,1]].map(norm);
const F=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
const pts=[],key=new Map(),tris=[];
const add=v=>{const k=v.map(x=>Math.round(x*1e5)+0).join();if(!key.has(k)){key.set(k,pts.length);pts.push(v)}return key.get(k)};
for(const[a,b,c]of F){const g=[];for(let i=0;i<=N;i++){g[i]=[];for(let j=0;j<=N-i;j++){const k=N-i-j;g[i][j]=add(norm([0,1,2].map(d=>V[a][d]*k+V[b][d]*i+V[c][d]*j)))}}
 for(let i=0;i<N;i++)for(let j=0;j<N-i;j++){tris.push([g[i][j],g[i+1][j],g[i][j+1]]);if(j<N-i-1)tris.push([g[i+1][j],g[i+1][j+1],g[i][j+1]])}}
const at=pts.map(()=>[]);tris.forEach((t,i)=>t.forEach(q=>at[q].push(i)));
const cen=tris.map(t=>norm([0,1,2].map(d=>pts[t[0]][d]+pts[t[1]][d]+pts[t[2]][d])));
// planar point-in-polygon in lon/lat is enough at this resolution
const rings=[];for(const f of(land.features||[land]))for(const poly of f.geometry.type=='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates){const o=poly[0];let x0=999,x1=-999,y0=999,y1=-999;for(const[x,y]of o){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}rings.push({poly,x0,x1,y0,y1})}
const inR=(r,x,y)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[a,b]=r[i],[d,e]=r[j];if((b>y)!=(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c}return c};
const isLand=(la,lo)=>la<-86||rings.some(r=>lo>=r.x0&&lo<=r.x1&&la>=r.y0&&la<=r.y1&&inR(r.poly[0],lo,la)&&!r.poly.slice(1).some(h=>inR(h,lo,la)));
const wob=(v,s)=>Math.sin(v[0]*9+s*1.7)*Math.cos(v[1]*11-s*2.3)+.6*Math.sin(v[2]*21+s*4.1+v[0]*13);
const seeds=terr.flatMap((t,i)=>t.seeds.map(s=>({i,v:toV(...s)})));
// mountain ranges as lat/lon polylines, height in tile units
const R=[[1,[[60,-140],[52,-120],[44,-111],[36,-106],[25,-104]]],[1.1,[[8,-73],[-3,-78],[-14,-72],[-24,-67],[-36,-70],[-48,-73]]],[1.6,[[36,72],[33,79],[29,86],[28,94]]],[1.1,[[37,90],[34,97],[30,100]]],[.8,[[45,7],[47,13]]],[.7,[[43,42],[36,50],[31,51]]],[.6,[[66,60],[54,59]]],[.6,[[33,-5],[36,5]]],[.8,[[12,38],[6,38],[-3,37]]],[.5,[[-29,29],[-24,30]]],[.6,[[-36,148],[-22,148]]],[.8,[[52,87],[50,100],[56,115]]],[.8,[[64,140],[67,150]]],[.6,[[68,16],[61,8]]],[.8,[[-5,140],[-6,146]]],[.6,[[36,138],[40,141]]],[.7,[[-44,170]]],[1,[[72,-40],[66,-42]]]];
const mts=R.flatMap(([h,l])=>{const o=[];l.forEach((a,i)=>{const b=l[i+1]||a;for(let k=0;k<8;k++)o.push([h,toV(a[0]+(b[0]-a[0])*k/8,a[1]+(b[1]-a[1])*k/8)])});return o});
const T=pts.map(v=>{const[la,lo]=toLL(v);let hit=isLand(la,lo);
 if(!hit){let n=0;for(let a=0;a<6;a++)if(isLand(la+.55*Math.sin(a*60*D),lo+.55*Math.cos(a*60*D)/Math.max(.2,Math.cos(la*D))))n++;hit=n>=3}
 if(!hit)return -2;if(la<-60)return -1;
 let b=9,bi=0;for(const s of seeds){const d=Math.acos(Math.min(1,dot(v,s.v)))+.03*wob(v,s.i);if(d<b){b=d;bi=s.i}}return bi});
const cells=[],land2=new Set(),cnt=terr.map(()=>0);
pts.forEach((v,q)=>{if(T[q]==-2)return;const[la,lo]=toLL(v);
 const nb=[...new Set(at[q].flatMap(i=>tris[i]))].filter(x=>x!=q);let edge=0;
 for(const n of nb)if(T[n]>=0&&T[q]>=0&&T[n]!=T[q]){edge=1;land2.add([T[q],T[n]].sort((a,b)=>a-b).join())}
 let h=.25+.12*wob(v,3);for(const[m,w]of mts){const d=Math.acos(Math.min(1,dot(v,w)))/D;h=Math.max(h,m*Math.exp(-((d/3.2)**2)))}
 const n=v,u=norm(Math.abs(n[1])<.9?[n[2],0,-n[0]]:[0,-n[2],n[1]]),w=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];
 const cs=at[q].map(i=>cen[i]).sort((a,b)=>Math.atan2(dot(a,w),dot(a,u))-Math.atan2(dot(b,w),dot(b,u)));
 if(T[q]>=0)cnt[T[q]]++;
 cells.push([T[q],+h.toFixed(2),edge,+la.toFixed(2),+lo.toFixed(2),...cs.flatMap(c=>toLL(c).map(x=>+x.toFixed(2)))])});
const links=[...land2].map(k=>k.split(',').map(i=>terr[i].id));
fs.writeFileSync(data+'cells.json','{"note":"One row per land tile: territory index (-1 = ice), height, border flag, centre lat, lon, then corner lat, lon pairs.","borders":'+JSON.stringify(links)+',"cells":[\n'+cells.map(c=>JSON.stringify(c)).join(',\n')+'\n]}');
console.log(cells.length,terr.map((t,i)=>t.name+' '+cnt[i]).join(', '));console.log(links.map(l=>l.join('-')).join('  '));
