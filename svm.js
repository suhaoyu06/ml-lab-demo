// 二维、线性可分、硬间隔。用单位法向量投影，距离就是投影坐标之差。
let data, angle, offset, optimum, removed, pick, before
function measure(points,a) {
  const n=unit(a)
  const z=points.map(p=>dot(p,n))
  const lo=Math.max(...z.filter((v,i)=>!points[i][2]))
  const hi=Math.min(...z.filter((v,i)=>points[i][2]))
  return {n,z,lo,hi,center:(lo+hi)/2,width:hi-lo,angle:a}
}
// 凸包最近处要么是两顶点，要么至少一边是线段。枚举顶点连线及边的法线。
function solveSVM(points) {
  let result=null
  points.forEach((p,i)=>points.slice(i+1).forEach(q=>{
    const d=minus(q,p)
    const [x,y]=p[2]===q[2]?rotate(d):d
    const a=degrees(Math.atan2(y,x))
    for(const direction of [a,a+180]) {
      const candidate=measure(points,((direction+540)%360)-180)
      if(!result || candidate.width>result.width+1e-10) result=candidate
    }
  }))
  return result
}
function remaining() {return data.filter((_,i)=>i!==removed)}
function onEdge(p,m) {return Math.abs(dot(p,m.n)-(p[2]?m.hi:m.lo))<1e-8}
function bestLine() {
  angle=optimum.angle
  offset=optimum.center
  render()
}
function svmPython() {
  return `from math import atan2, cos, sin, pi, radians
data = ${JSON.stringify(remaining())}

def measure(a):
    z = [x*cos(a)+y*sin(a) for x,y,c in data]
    lo = max(v for v,p in zip(z,data) if p[2]==0)
    hi = min(v for v,p in zip(z,data) if p[2]==1)
    return hi-lo, (lo+hi)/2

directions = []
for i,(x,y,c) in enumerate(data):
    for u,v,k in data[i+1:]:
        a = atan2(v-y,u-x)
        if c==k:
            a += pi/2
        directions.extend([a,a+pi])

best = max(directions, key=lambda a: measure(a)[0])
width, center = measure(best)
print('maximum width', width, 'center', center)
a, b = radians(${angle}), ${offset}
gap, mid = measure(a)
margin = gap/2 - abs(mid-b)
print('current width', 2*max(0,margin))
print('predictions', [int(x*cos(a)+y*sin(a)>=b) for x,y,c in data])`
}
function render() {
  const m=measure(remaining(),angle)
  const {n,lo,hi}=m
  const a=offset-lo, b=hi-offset
  const half=Math.max(0,Math.min(a,b))
  const solved=Math.abs(2*half-optimum.width)<1e-7
  const errors=m.z.filter((z,i)=>Number(z>=offset)!==remaining()[i][2]).length
  const edge=rotate(n)
  function parallel(c,color,w,dash='') {
    const p=mul(n,c)
    return line(xy(plus(p,mul(edge,-10))),xy(plus(p,mul(edge,10))),color,w,dash)
  }
  let svg=grid()
  if(half>0) svg+=parallel(offset,'#c2eae1',110*half)
  svg+=parallel(lo,colors[0],2.5,'7 5')+parallel(hi,colors[1],2.5,'7 5')+parallel(offset,ink,3)
  data.forEach((p,i)=>{
    if(i===removed) {svg+=circle(xy(p),11,'none','#8896ac');return}
    if(onEdge(p,m)) svg+=circle(xy(p),16,'none',colors[p[2]],2)
    if(i===pick) svg+=line(xy(p),xy(plus(p,mul(n,offset-dot(p,n)))),purple,3)
    if(Number(dot(p,n)>=offset)!==p[2]) svg+=circle(xy(p),20,'none','#c53655')
    svg+=point(xy(p),p[2],i,i===pick,9)
  })
  $('plane').innerHTML=svg
  $('key').textContent='实线分界 · 虚线贴住两类边缘'
  slider(-180,180,angle,fmt(angle,1)+'°')
  $('shift').value=Math.round(offset*100)
  $('offset').textContent=fmt(offset,2)
  $('center').disabled=m.width<=0
  $('ablate').textContent=removed===null?'移走选中点':'恢复样本'
  $('tip').textContent=onEdge(data[pick],optimum)?'选一个内部点':'选一个支持向量'
  const p=data[pick]
  const optEdge=onEdge(p,optimum)
  const captionText=solved?'这条空带已经最宽':m.width<=0?'这个方向没法完全分开':half===0?'线已经碰到或越过样本':'分对了，还能留出更多余地'
  explain(captionText,solved?'贴着两条虚线的样本是支持向量。试试移走其中一个，再和移走内部点比较。':
    m.width<=0?'两类投影已经交叠。先旋转，直到两条虚线之间能留出一条空带。':
    '绿色带以黑线为中心，碰到较近的一侧就停止加宽。先让两边等宽，再换方向试试。',
    '单侧间隔 = min(黑线到蓝侧距离，黑线到橙侧距离)',
    `当前空带宽度 = 2 × max(0, min(${fmt(a)}, ${fmt(b)})) ≈ ${fmt(2*half)}`,
    `黑线满足 ${fmt(n[0])} x + (${fmt(n[1])}) y = ${fmt(offset)}。旋钮角度指垂直于黑线、指向预测橙类的方向。负距离表示已经越界。本实验仅用线性可分数据，展示硬间隔 SVM。`)
  stats([['错分',errors],['当前带宽',fmt(2*half)],['最宽',fmt(optimum.width)]])
  const scale=v=>240+v*40
  let strip=line([20,85],[460,85],'#afbed2')
  m.z.forEach((z,i)=>{const c=remaining()[i][2];strip+=point([scale(z),c?110:60],c,data.indexOf(remaining()[i]),remaining()[i]===p,6)})
  strip+=line([scale(offset),20],[scale(offset),141],ink,2)
  strip+=caption([115,26],'蓝侧 '+fmt(a),colors[0])+caption([365,26],'橙侧 '+fmt(b),colors[1])
  $('detail').innerHTML='沿垂直黑线的方向看，两类点离分界还有多远？'+chart(strip,150)
  $('focus').textContent=(removed===null?'':'移走 #'+(removed+1)+' 后重新拟合，最宽值从 '+fmt(before)+' 变为 '+fmt(optimum.width)+'。')+
    `选中 #${pick+1}，到黑线的垂直距离为 ${fmt(Math.abs(dot(n,p)-offset))}。${solved?(optEdge?'它在最优间隔边缘。':'它在间隔之外。'):'点击样本可换点。'}`
  compareCode(svmPython(),solved?['best =','width, center']:['gap, mid','margin ='],[['单位法向量',n.map(x=>fmt(x)).join(', ')],['offset',fmt(offset)],['lo / hi',fmt(lo)+' / '+fmt(hi)],['完整带宽',fmt(2*half)],['最优法向角',fmt(optimum.angle)+'°']])
}
function reset() {
  const i=$('scene').selectedIndex
  const left=[[-4,-2],[-4,0],[-3,1.5],[-2,-2.6],[-2,-.4],[-1,-1.7],[-1.8,1.8],[-.3,-1]]
  const right=[[.7,1.5],[1.6,-1],[1.8,2.7],[2.2,.6],[3.2,-2.2],[3.3,1.7],[4.4,0],[4.1,2.4]]
  data=pointsOf(left,right)
  if(i===1) data=data.map(([x,y,c])=>[y*1.4,x*.64,c])
  if(i===2) data.push([.45,.1,0])
  removed=null
  optimum=solveSVM(data)
  angle=i===1?90:0
  offset=0
  pick=data.findIndex(p=>onEdge(p,optimum))
  render()
}
on('center',()=>{offset=measure(remaining(),angle).center;render()})
on('solve',bestLine)
on('shift',e=>{offset=Number(e.target.value)/100;render()},'oninput')
on('tip',()=>{
  const side=onEdge(data[pick],optimum)
  pick=data.findIndex((p,i)=>i!==removed && onEdge(p,optimum)!==side)
  render()
})
on('ablate',()=>{
  if(removed===null) {
    before=optimum.width
    removed=pick
  } else {pick=removed;removed=null}
  optimum=solveSVM(remaining())
  if(pick===removed) pick=data.findIndex((p,i)=>i!==removed && onEdge(p,optimum))
  bestLine()
})
for(const id of ['plane','detail']) on(id,e=>{
  const target=e.target.closest('[data-idx]')
  if(target) {pick=Number(target.dataset.idx);render()}
})
$('demo').onclick=()=>playDemo(()=>{
  const delta=optimum.angle-angle
  if(Math.abs(delta)<.1 && Math.abs(offset-optimum.center)<.01) {bestLine();return false}
  angle+=clamp(delta,-4,4)
  const m=measure(remaining(),angle)
  offset+=.45*(m.center-offset)
  render()
  return true
},130)
start(reset,v=>{angle=v;render()},'选一个支持向量')
