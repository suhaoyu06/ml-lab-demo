// 二分类 Fisher 线性判别。两类等量、等先验，投影后按离哪个类均值近来分类。
let data, angle, pick, solution, goal, showLines
const axisAngle=([x,y])=>((degrees(Math.atan2(y,x))+450)%180)-90
function fisher(points) {
  const groups=[0,1].map(c=>points.filter(p=>p[2]===c))
  const means=groups.map(g=>[0,1].map(i=>average(g.map(p=>p[i]))))
  const delta=minus(means[1],means[0])
  let a=0,b=0,d=0
  for(const p of points) {
    const [u,v]=minus(p,means[p[2]])
    a+=u*u
    b+=u*v
    d+=v*v
  }
  // S_w 的逆乘均值差。三个固定数据集的类内散度矩阵均正定。
  const [x,y]=delta
  const direction=[d*x-b*y,a*y-b*x]
  return {angle:axisAngle(direction),baseline:axisAngle(delta),means}
}
function projection(points,theta) {
  const n=unit(theta), z=points.map(p=>dot(p,n))
  const groups=[0,1].map(c=>z.filter((v,i)=>points[i][2]===c))
  const centers=groups.map(average)
  const variance=groups.map((g,c)=>average(g.map(t=>(t-centers[c])**2)))
  const diff=Math.abs(centers[1]-centers[0])
  const spread=variance[0]+variance[1]
  const midpoint=average(centers)
  const predicted=z.map(t=>Number(Math.abs(t-centers[1])<Math.abs(t-centers[0])))
  return {n,z,centers,variance,diff,spread,midpoint,score:diff*diff/spread,predicted}
}
function ldaCode() {
  return `from math import cos, sin, radians, degrees, atan2
from statistics import mean
data = ${JSON.stringify(data)}
groups = [[p for p in data if p[2]==k] for k in (0,1)]
mu = [[mean(p[j] for p in g) for j in (0,1)] for g in groups]
dx,dy = [v-u for u,v in zip(*mu)]
a = b = d = 0
for x,y,c in data:
    u,v = x-mu[c][0], y-mu[c][1]
    a += u*u
    b += u*v
    d += v*v
# 逆矩阵的公共正比例因子不影响角度
best = (degrees(atan2(a*dy-b*dx, d*dx-b*dy)) + 90) % 180 - 90
theta = radians(${angle})
z = [x*cos(theta)+y*sin(theta) for x,y,c in data]
m = [mean(t for t,p in zip(z,data) if p[2]==k) for k in (0,1)]
spread = sum((t-m[p[2]])**2 for t,p in zip(z,data))/len(groups[0])
score = (m[1]-m[0])**2/spread
pred = [int(abs(t-m[1]) < abs(t-m[0])) for t in z]
print(best, score, pred)`
}
function render() {
  const m=projection(data,angle)
  const {n,z,centers,midpoint,score}=m
  const best=projection(data,solution.angle)
  const atBest=Math.abs(score-best.score)<1e-8
  const count=m.predicted.filter((c,i)=>c===data[i][2]).length
  const map=p=>xy(p,46)
  const onAxis=t=>map(mul(n,t))
  const perpendicular=rotate(n)
  let svg=grid(46)
  const B=mul(n,midpoint)
  svg+=line(map(plus(B,mul(perpendicular,-9))),map(plus(B,mul(perpendicular,9))),muted,2,'6 5')
  svg+=line(onAxis(-8),onAxis(8),purple,3)
  for(let i=0;i<data.length;i++) {
    if(showLines || i===pick) svg+=line(map(data[i]),onAxis(z[i]),i===pick?ink:'#8495ad',i===pick?2.5:1.2,'4 3')
    svg+=circle(onAxis(z[i]),i===pick?7:4,colors[data[i][2]],'white',1)
  }
  data.forEach((p,i)=>{svg+=point(map(p),p[2],i,pick===i,8)})
  const handle=onAxis(3.75)
  svg+=circle(handle,13,purple,'white',2)+caption(plus(handle,[0,5]),'+','white',16)
  $('plane').innerHTML=svg
  $('key').textContent='紫轴接住投影 · 灰虚线是分类边界'
  slider(-90,90,angle,fmt(angle,1)+'°')
  const sx=t=>240+t*49
  let strip=''
  for(let c=0;c<2;c++) {
    const h=53+c*88
    strip+=line([15,h],[465,h],'#c4d1e6',1)
    strip+=line([sx(centers[c]),h-21],[sx(centers[c]),h+21],colors[c],3)
    strip+=caption([clamp(sx(centers[c]),58,422),h-35],labels[c]+'均值 '+fmt(centers[c],2),colors[c],14)
  }
  strip+=line([sx(midpoint),26],[sx(midpoint),170],ink,2,'5 5')
  // 仅沿垂直方向错开标记，投影值始终由水平位置精确表示。
  const lanes=[[],[]], positions=[]
  const sorted=z.map((v,i)=>i).sort((a,b)=>z[a]-z[b])
  for(const i of sorted) {
    const c=data[i][2], x=sx(z[i])
    const lane=[0,1,-1,2,-2].find(l=>lanes[c][l]===undefined || x-lanes[c][l]>=13) ?? 0
    lanes[c][lane]=x
    positions[i]=[x,53+88*c+12*lane]
    if(i!==pick) strip+=point(positions[i],c,i,false,5.5)
  }
  strip+=point(positions[pick],data[pick][2],pick,true,6)
  $('detail').innerHTML='把紫轴放平，按类别分两行。只看横向位置，黑虚线是两类均值的中点。'+chart(strip,178)
  $('tip').textContent=showLines?'只看选中点的投影':'显示全部投影'
  const p=data[pick], result=m.predicted[pick]
  $('focus').textContent=`#${pick+1} 沿虚线落到 ${fmt(z[pick])}，判为${labels[result]}类，实际${labels[p[2]]}类。${result===p[2]?'点别的样本继续追踪。':'这个点更靠近另一类的投影均值。'}`
  stats([['均值距离',fmt(m.diff)],['类内方差和',fmt(m.spread)],['分离得分',fmt(score)]])
  explain(atBest?'这个方向的分离得分最高':'转动紫轴，观察两排影子',
    `两类均值要离得远，同类的影子还要聚得紧。当前按均值中点划分，判对 ${count} / ${data.length} 个样本。${atBest?'得分最高也可能有重叠。':'试着拖动图中的紫色端点。'}`,
    'Fisher 得分 = 两类投影均值之差的平方 ÷ 两类投影方差之和',
    `${fmt(m.diff)}² ÷ (${fmt(m.variance[0])} + ${fmt(m.variance[1])}) ≈ ${fmt(score)}`,
    `每个样本沿轴方向取投影 z = x cos θ + y sin θ。两类等量且先验相等。均值连线方向的得分为 ${fmt(projection(data,solution.baseline).score)}，LDA 用类内散度矩阵的逆调整这个方向，得到 ${fmt(solution.angle,2)}°。轴翻转 180° 不改变分离效果。`)
  compareCode(ldaCode(),atBest?['best =','score =']:['theta =','z =','score ='],[['θ',fmt(angle)],['z',fmt(z[pick])],['m',centers.map(v=>fmt(v)).join(', ')],['midpoint',fmt(midpoint)],['score',fmt(score)],['best',fmt(solution.angle)+'°']])
}
function reset() {
  const scene=$('scene').selectedIndex
  const offsets=[[-2.4,-1.6],[-2,-.82],[-1.5,-1.23],[-1.1,-.41],[-.65,-.72],[-.3,.21],[.3,-.21],[.65,.72],[1.1,.41],[1.5,1.23],[2,.82],[2.4,1.6]]
  const points=scene===1?offsets.map(([x,y],i)=>[.58*x,1.25*Math.cos(i*2.4)]):offsets
  const dx=scene===0?1.2:scene===1?1.65:.5
  data=pointsOf(points.map(([x,y])=>[x-dx,y]),points.map(([x,y])=>[x+dx,y]))
  solution=fisher(data)
  angle=scene===1?64:0
  pick=9
  showLines=true
  render()
}
on('means',()=>{angle=solution.baseline;render()})
on('optimal',()=>{angle=solution.angle;render()})
on('tip',()=>{showLines=!showLines;render()})
function choosePoint(e) {
  const p=e.target.closest('[data-idx]')
  if(p) {pick=Number(p.dataset.idx);render()}
}
on('detail',choosePoint)
const plane=$('plane')
function drag(e) {
  const [x,y]=locate(e)
  if(Math.hypot(x-310,y-200)>15) {
    angle=axisAngle([x-310,200-y])
    render()
  }
}
on('plane',e=>{
  if(e.target.closest('[data-idx]')) return choosePoint(e)
  plane.setPointerCapture(e.pointerId)
  drag(e)
},'onpointerdown')
plane.onpointermove=e=>{if(e.buttons && plane.hasPointerCapture(e.pointerId)) drag(e)}
$('demo').onclick=()=>playDemo(()=>{
  const delta=solution.angle-angle
  if(Math.abs(delta)<.01) angle=solution.angle>0?-52:20
  else angle=Math.abs(delta)<=2?solution.angle:angle+2*Math.sign(delta)
  render()
  return angle!==solution.angle
},90)
start(reset,v=>{angle=v;render()},'显示全部投影')
