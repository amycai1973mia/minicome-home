// 照片转数字油画 —— 简单纯前端管线
// 限制：K-means 在 RGB 空间（非感知色彩空间），随机初始化可能每次略有不同；
// 碎区合并是简单的"小连通域并入最常见邻居"；编号放在区域内离边界最远的点（近似）。
const PBN={W:220,SCALE:5,
process(img,k,o={}){
 // 1) 预处理：缩放到工作分辨率 + 轻度模糊
 const W=o.W||this.W,H=Math.round(img.height*W/img.width),S=this.SCALE;
 const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
 x.filter='blur(1px)';x.drawImage(img,0,0,W,H);const d=x.getImageData(0,0,W,H).data,N=W*H;
 // 可选：聚类前放大色度（chroma），让黄嘴/绿头这类小面积鲜艳色更容易分到独立颜色
 if(o.chroma){for(let i=0;i<N*4;i+=4){const m=(d[i]+d[i+1]+d[i+2])/3;for(let c=0;c<3;c++)d[i+c]=Math.max(0,Math.min(255,m+(d[i+c]-m)*o.chroma));}}
 // 2) K-means（k-means++ 初始化，固定种子便于复现）
 let seed=42;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const px=i=>[d[i*4],d[i*4+1],d[i*4+2]],dist=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
 let C=[px(Math.floor(rnd()*N))];
 while(C.length<k){const ds=[];let s=0;for(let i=0;i<N;i+=3){const m=Math.min(...C.map(cc=>dist(px(i),cc)));ds.push(m);s+=m;}
  let r=rnd()*s,j=0;while(r>ds[j]&&j<ds.length-1)r-=ds[j++];C.push(px(j*3));}
 const L=new Int32Array(N);
 for(let it=0;it<15;it++){const sum=C.map(()=>[0,0,0,0]);
  for(let i=0;i<N;i++){const p=px(i);let b=0,bd=1e9;for(let j=0;j<k;j++){const dd=dist(p,C[j]);if(dd<bd){bd=dd;b=j;}}L[i]=b;const s=sum[b];s[0]+=p[0];s[1]+=p[1];s[2]+=p[2];s[3]++;}
  C=sum.map((s,j)=>s[3]?[s[0]/s[3],s[1]/s[3],s[2]/s[3]]:C[j]);}
 // 调色板饱和增强（只改显示颜色，不影响分区）：HSL 饱和度×sat，轻微拉开亮度
 const sat=o.sat||1;if(sat!==1)C=C.map(([r,g,b])=>{const m=(r+g+b)/3;return [r,g,b].map(v=>Math.max(0,Math.min(255,m+(v-m)*sat)));});
 C=C.map(c=>c.map(Math.round));let names=null;
 // 方案A：固定马克笔色——按亮度顺序把聚类色映射到马克笔色
 if(o.fixed){const lum=c=>.3*c[0]+.59*c[1]+.11*c[2];const ci=C.map((c,i)=>i).sort((a,b)=>lum(C[a])-lum(C[b]));const fi=o.fixed.map((f,i)=>i).sort((a,b)=>lum(o.fixed[a].rgb)-lum(o.fixed[b].rgb));const N2=[],C2=[];ci.forEach((c,j)=>{C2[c]=o.fixed[fi[j]].rgb;N2[c]=o.fixed[fi[j]].name;});C=C2;names=N2;}
 // 3) 平滑 + 碎区合并
 for(let p=0;p<2;p++){const L2=L.slice();for(let y=1;y<H-1;y++)for(let xx=1;xx<W-1;xx++){const cnt={};let b=L[y*W+xx],bc=0;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const v=L[(y+dy)*W+xx+dx];cnt[v]=(cnt[v]||0)+1;if(cnt[v]>bc){bc=cnt[v];b=v;}}L2[y*W+xx]=b;}L.set(L2);}
 const minA=Math.max(20,N/1500)*(o.merge||1);let comp,comps;
 const label=()=>{comp=new Int32Array(N).fill(-1);comps=[];for(let i=0;i<N;i++)if(comp[i]<0){const st=[i],cells=[];comp[i]=comps.length;
  while(st.length){const q=st.pop();cells.push(q);const qx=q%W,qy=(q/W)|0;for(const [nx,ny] of [[qx+1,qy],[qx-1,qy],[qx,qy+1],[qx,qy-1]]){if(nx<0||ny<0||nx>=W||ny>=H)continue;const n=ny*W+nx;if(comp[n]<0&&L[n]===L[i]){comp[n]=comps.length;st.push(n);}}}
  comps.push({c:L[i],cells});}};
 for(let pass=0;pass<(o.merge?8:4);pass++){label();let ch=false;for(const cp of comps){if(cp.cells.length>=minA)continue;const cnt={};
  for(const q of cp.cells){const qx=q%W,qy=(q/W)|0;for(const [nx,ny] of [[qx+1,qy],[qx-1,qy],[qx,qy+1],[qx,qy-1]]){if(nx<0||ny<0||nx>=W||ny>=H)continue;const v=L[ny*W+nx];if(v!==cp.c)cnt[v]=(cnt[v]||0)+1;}}
  const ks=Object.keys(cnt);if(!ks.length)continue;const best=+ks.reduce((a,b)=>cnt[a]>cnt[b]?a:b);for(const q of cp.cells)L[q]=best;ch=true;}if(!ch)break;}
 label();
 // 4) 画线稿（浅灰轮廓）与上色预览，放大 S 倍
 const mk=(w,h)=>{const e=document.createElement('canvas');e.width=w;e.height=h;return e;};
 const line=mk(W*S,H*S),filled=mk(W*S,H*S),lx=line.getContext('2d'),fx=filled.getContext('2d');
 lx.fillStyle='#fff';lx.fillRect(0,0,W*S,H*S);
 for(let i=0;i<N;i++){fx.fillStyle=`rgb(${C[L[i]]})`;fx.fillRect((i%W)*S,((i/W)|0)*S,S,S);}
 for(const [g,col] of [[lx,'#9a9a9a'],[fx,'rgba(0,0,0,.35)']]){g.fillStyle=col;
  for(let y=0;y<H;y++)for(let xx=0;xx<W;xx++){const i=y*W+xx;if(g===lx&&o.dash&&((xx+y)>>1)%2)continue;if(xx<W-1&&comp[i]!==comp[i+1])g.fillRect((xx+1)*S-1,y*S,1.5,S);if(y<H-1&&comp[i]!==comp[i+W])g.fillRect(xx*S,(y+1)*S-1,S,1.5);}}
 // 5) 编号：每个区域取离边界最远的格子（两遍 chamfer 距离变换）
 const D=new Float32Array(N);for(let i=0;i<N;i++){const xx=i%W,y=(i/W)|0;D[i]=(xx==0||y==0||xx==W-1||y==H-1||comp[i]!==comp[i-1]||comp[i]!==comp[i+1]||comp[i]!==comp[i-W]||comp[i]!==comp[i+W])?1:1e9;}
 for(let i=0;i<N;i++){if(i%W>0)D[i]=Math.min(D[i],D[i-1]+1);if(i>=W)D[i]=Math.min(D[i],D[i-W]+1);}
 for(let i=N-1;i>=0;i--){if(i%W<W-1)D[i]=Math.min(D[i],D[i+1]+1);if(i<N-W)D[i]=Math.min(D[i],D[i+W]+1);}
 lx.fillStyle='#555';lx.textAlign='center';lx.textBaseline='middle';
 for(const cp of comps){let b=cp.cells[0];for(const q of cp.cells)if(D[q]>D[b])b=q;const fs=Math.min(22,Math.max(8,D[b]*S*0.9));
  lx.font=fs+'px sans-serif';lx.fillText(cp.c+1,(b%W+.5)*S,((b/W|0)+.5)*S);}
 // 6) 色卡页
 const pal=mk(W*S,120+k*70),px2=pal.getContext('2d');px2.fillStyle='#fff';px2.fillRect(0,0,pal.width,pal.height);
 px2.fillStyle='#333';px2.font='bold 34px sans-serif';px2.fillText(`色卡（共 ${k} 色）`,40,60);px2.font='26px sans-serif';
 C.forEach((c,j)=>{const y=100+j*70;px2.fillStyle=`rgb(${c})`;px2.fillRect(40,y,120,52);px2.strokeStyle='#999';px2.strokeRect(40,y,120,52);
  px2.fillStyle='#333';const hex='#'+c.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();px2.fillText(`编号 ${j+1}    ${names?names[j]+'    ':''}RGB(${c.join(', ')})    ${hex}`,190,y+36);});
 return {line,filled,palette:pal,regions:comps.length,colors:C};}};
