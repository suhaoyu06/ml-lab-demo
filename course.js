// 每个实验注册自己的参数和计算函数。帧可由步号直接复算，拖动回退不累积误差。
const experiments = {}
function define(id,title,task,question,tip,label,values,steps,run) {
  experiments[id]={id,title,task,question,tip,label,values,steps,run}
}
const B='#3659e7', O='#d45a21', G='#008676', P='#8050ce', M='#637797', D='#182f50'
const colors=[B,O,G,P,'#b68400','#b04076','#237299','#475365']
const seq=(n,f=i=>i)=>Array.from({length:n},(_,i)=>f(i))
const sum=a=>a.reduce((s,x)=>s+x,0), mean=a=>sum(a)/a.length
const dot=(a,b)=>sum(a.map((v,i)=>v*b[i])), d2=(a,b)=>sum(a.map((v,i)=>(v-b[i])**2))
const best=a=>a.indexOf(Math.max(...a)), low=a=>a.indexOf(Math.min(...a))
const fmt=(v,n=2)=>String(+v.toFixed(n)), pct=v=>fmt(v*100,1)+'%'
const py=JSON.stringify, sig=x=>1/(1+Math.exp(-x))
const T=a=>seq(a[0].length,i=>a.map(r=>r[i]))
const mat=(n,f)=>seq(n,i=>seq(n,j=>f(i,j)))
// 小矩阵带主元消元，避免显式求逆。
function solve(A,y) {
  const a=A.map((r,i)=>[...r,y[i]])
  for(let i=0;i<a.length;i++){
    const k=i+best(a.slice(i).map(r=>Math.abs(r[i])))
    ;[a[i],a[k]]=[a[k],a[i]]
    const p=a[i][i]
    if(Math.abs(p)<1e-12) throw Error('矩阵奇异')
    a[i]=a[i].map(v=>v/p)
    a.forEach((r,j)=>{if(j!==i) a[j]=r.map((v,l)=>v-r[i]*a[i][l])})
  }
  return a.map(r=>r.at(-1))
}
function least(A,y,l=0) {
  const cols=T(A)
  return solve(mat(cols.length,(i,j)=>dot(cols[i],cols[j])+(i===j?l:0)),cols.map(c=>dot(c,y)))
}
const join=(a,f)=>a.map(f).join('')
const line=(x,y,u,v,c=M,w=2,d='')=>`<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${d||'none'}"/>`
const rect=(x,y,w,h,c,r=8)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
const ball=(x,y,r,c=B,s='white',w=2)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${s}" stroke-width="${w}"/>`
const txt=(x,y,s,c=D,size=18,anchor='middle')=>`<text x="${x}" y="${y}" fill="${c}" font-size="${size}" text-anchor="${anchor}" font-weight="600">${s}</text>`
const nodeBox=(x,y,s,c=B,w=120)=>rect(x-w/2,y-22,w,44,'white',11)+rect(x-w/2,y-22,w,44,c+'18',11)+txt(x,y+6,s,c)
const path=(a,c=G,w=4)=>`<polyline points="${a.join(' ')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`
const grid=()=>join(seq(9),i=>line(30+i*70,30,30+i*70,330,'#e5ebf5',1))+join(seq(6),i=>line(30,30+i*60,590,30+i*60,'#e5ebf5',1))
function bars(rows,y=50,h=260,max=1) {
  const gap=h/rows.length
  return join(rows,([key,v,c=B,s=fmt(v,3)],i)=>{
    const cy=y+gap*(i+.5),height=Math.min(30,gap*.54)
    return txt(125,cy+6,key,D,17,'end')+rect(143,cy-height/2,336,height,'#e7edf7')+
      rect(143,cy-height/2,336*Math.abs(v)/max,height,c)+txt(495,cy+6,s,c,18,'start')
  })
}
function frame(svg,key,head,message,metrics,formula,code,result) {
  const src='import numpy as np\n'+code.trim()+'\nprint(result)'
  const active=src.split('\n').flatMap((s,i)=>s.startsWith('>')?[i+1]:[])
  return {svg,key,head,message,metrics,formula,src:src.replace(/^>/gm,''),result,active:active.length?active:[src.split('\n').length-1]}
}

// 一维曲线与真实观测共用坐标，橙线只连接需要计入的误差。
function curve(x,y,f,{tube=0,extra=[],mark=[],base=null,limits=null}={}) {
  const lo=Math.min(...x), hi=Math.max(...x), z=seq(161,i=>lo+(hi-lo)*i/160)
  const extent=[0,...y,...z.map(f),...extra.flatMap(h=>z.map(h)),...(base?z.map(base):[])]
  const [a,b]=limits||[Math.floor(Math.min(...extent)-tube),Math.ceil(Math.max(...extent)+tube)]
  const X=v=>52+(v-lo)*526/(hi-lo), Y=v=>311-274*(v-a)/(b-a)
  const draw=(fn,c,w)=>path(z.map(v=>[X(v),Y(fn(v))]),c,w)
  return join(seq(5),i=>line(51,37+i*68.5,580,37+i*68.5,'#dde5f2',1)+txt(43,43+i*68.5,fmt(b-(b-a)*i/4,b>=100?0:2),M,15,'end'))+
    join(x,(v,i)=>i%Math.ceil(x.length/11)?'':txt(X(v),338,fmt(v,1),M,15))+
    (tube?draw(v=>f(v)+tube,P,2)+draw(v=>f(v)-tube,P,2):'')+
    (base?draw(base,M,2):'')+join(extra,fn=>draw(fn,'#ac98de',2))+draw(f,G,4)+
    join(x,(v,i)=>{
      const e=y[i]-f(v)
      return line(X(v),Y(y[i]),X(v),Y(y[i]-Math.sign(e)*Math.max(0,Math.abs(e)-tube)),O,3)+
        ball(X(v),Y(y[i]),mark.includes(i)?10:7,mark.includes(i)?P:B)
    })
}

// 浅色为模型在网格中心的预测，实心点为训练标签。
function surface(X,y,predict,extra='') {
  // 逐行合并同类网格，减少曲线边缘的锯齿和 SVG 节点数。
  let bg=''
  for(let j=0;j<81;j++){
    let start=0,prev
    for(let i=0;i<=144;i++){
      const cur=i===144?null:predict([(i-71.5)/18,(40-j)/18])
      if(i && cur!==prev){
        bg+=rect(22+start*4,18+j*4,(i-start)*4,4,colors[prev]+'1b',0)
        start=i
      }
      prev=cur
    }
  }
  return bg+extra+join(X,([x,z],i)=>ball(310+x*72,180-z*72,9,colors[y[i]]))
}
