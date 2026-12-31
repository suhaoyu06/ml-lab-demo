// 二维数据降到一维。图中原点放在样本均值处，两轴比例相同。
let data, model, angle
function pca(rows) {
  const center=[0,1].map(i=>average(rows.map(row=>row[i])))
  const points=rows.map(p=>minus(p,center))
  const a=average(points.map(([x])=>x*x))
  const b=average(points.map(([x,y])=>x*y))
  const d=average(points.map(([,y])=>y*y))
  // 2×2 协方差矩阵的最大特征值方向。两特征值相同时选水平轴作示例。
  const gap=Math.hypot(a-d,2*b)
  const best=gap<1e-12?0:degrees(Math.atan2(2*b,a-d))/2
  return {points,center,best,total:a+d,gap}
}
function project(model,angle) {
  const n=unit(angle)
  const z=model.points.map(p=>dot(p,n))
  const loss=average(model.points.map(p=>dot(p,rotate(n))**2))
  return {n,z,variance:average(z.map(t=>t*t)),loss}
}
function code() {
  return `from math import sin, cos, radians, degrees, atan2, hypot
from statistics import mean
data = ${JSON.stringify(data)}
mx, my = [mean(col) for col in zip(*data)]
points = [(x-mx, y-my) for x,y in data]
a = mean(x*x for x,y in points)
b = mean(x*y for x,y in points)
d = mean(y*y for x,y in points)
gap = hypot(a-d, 2*b)
best = 0 if gap < 1e-12 else degrees(atan2(2*b, a-d))/2
theta = radians(${angle})
z = [x*cos(theta) + y*sin(theta) for x,y in points]
variance = mean(t*t for t in z)
loss = mean((y*cos(theta) - x*sin(theta))**2 for x,y in points)
ratio = variance / (a+d)
print(best, variance, loss, ratio, z)`
}
// 两行采用相同的原点和刻度，避免自动缩放把挤在一起的点也画得很分散。
function strip(label,projection,y,color,scale) {
  let svg=caption([10,y],label,color,17,'start')+
    caption([470,y],'保留 '+percent(projection.variance/model.total),color,17,'end')+
    line([15,y+28],[465,y+28],muted,1.4)+line([240,y+15],[240,y+41],muted,1.5)
  for(const t of projection.z) svg+=circle([240+t*scale*1.35,y+28],6.5,color,'white',1)
  return svg
}
function render() {
  const {points,best,total,gap,center}=model
  const projection=project(model,angle)
  const {n,z,variance,loss}=projection
  const ratio=variance/total
  const flat=gap<1e-12
  const optimal=Math.abs(variance-(total+gap)/2)<1e-10
  const least=Math.abs(variance-(total-gap)/2)<1e-10
  const scale=155/Math.max(...points.map(norm))
  const axis=t=>xy(mul(n,t),scale)
  let svg=grid(scale)+line(axis(-400/scale),axis(400/scale),purple,3)
  points.forEach((p,i)=>{svg+=line(xy(p,scale),axis(z[i]),'#8495ad',1.5,'5 4')})
  for(const p of points) svg+=circle(xy(p,scale),7,colors[0],'white',1.5)
  for(const t of z) svg+=circle(axis(t),4.5,purple,'white',1)
  const handle=axis(180/scale)
  $('plane').innerHTML=svg+circle(handle,12,purple,'white')+caption(plus(handle,[0,5]),'+','white')
  slider(-90,90,angle,fmt(angle,1)+'°')
  $('kept').textContent=`保留 ${percent(ratio)} 的方差`
  stats([['原始总方差',fmt(total)],['丢掉的方差',fmt(loss)],['保留的方差',fmt(variance)]])
  $('detail').innerHTML=chart(strip('当前方向',projection,21,purple,scale)+
    strip(flat?'水平方向':'最佳方向',project(model,best),97,green,scale),146)
  $('focus').textContent=flat?'圆环各方向的方差相同。每条过中心的轴都能保留一半，没有唯一的最佳方向。':
    optimal?'这条轴就是第一主成分方向。转到垂直方向试试，看看紫点会挤到哪里。':
    least?'紫点挤到了一起，原来相距很远的样本也很难区分。点“转到最佳方向”对比一下。':
    `沿云团的长边转到 ${fmt(best,1)}°，投影最分散。PCA 把这个方向叫作第一主成分方向。`
  explain(flat?'为什么转动后比例没变？':optimal?'这个方向保留的方差最多':least?'这个方向丢掉的方差最多':'从两个坐标，变成一个坐标',
    '蓝点沿虚线落到紫轴上，只记它在轴上的位置。把轴放平看，紫点分布越散，保留的差异就越多。',
    '以样本均值为原点，z = x cos θ + y sin θ，投影方差 V = Σ z² / n。',
    `保留比例 = V / 总方差 ≈ ${fmt(variance)} / ${fmt(total)} ≈ ${percent(ratio)}`,
    '总方差等于两个坐标的方差之和。丢掉的方差等于图中各段虚线长度的平方的平均值（按数据单位计算）。要让投影方差最大，就取协方差矩阵最大特征值对应的单位特征向量。')
  compareCode(code(),optimal?['best =','ratio =']:['theta =','z =','variance =','loss =','ratio ='],
    [['mx, my',center.map(v=>fmt(v)).join(', ')],['θ',fmt(angle)+'°'],['z',z.map(t=>fmt(t,2)).join(', ')],
      ['variance',fmt(variance)],['loss',fmt(loss)],['ratio',percent(ratio)],['best',fmt(best)+'°']])
}
function reset() {
  const scene=$('scene').selectedIndex
  const tilt=scene===3?Math.random()*160-80:[48,-36,0][scene]
  const u=unit(tilt)
  const offsets=[-.35,.21,.58,-.25,.36,-.54,.18,-.18,.52,-.33,.13,-.5,.21,.54,-.19,.32]
  data=offsets.map((v,i)=>{
    if(scene===2) return mul(unit(i*360/offsets.length),2)
    const side=scene===3?(Math.random()-.5)*1.8:v
    return plus([3,4],plus(mul(u,(i-7.5)*.36),mul(rotate(u),side))).map(t=>Number(t.toFixed(3)))
  })
  model=pca(data)
  $('optimal').textContent=scene===2?'转到水平方向':'转到最佳方向'
  $('tip').textContent=scene===2?'转到竖直方向':'对比最小方差'
  angle=0
  render()
}
function turn(value) {angle=value;render()}
const perpendicular=()=>model.best+(model.best>0?-90:90)
on('optimal',()=>turn(model.best))
on('tip',()=>turn(perpendicular()))
on('random',()=>{$('scene').selectedIndex=3;reset()})
const plane=$('plane')
function drag(event) {
  const [x,y]=locate(event)
  if(Math.hypot(x-310,y-200)>12) turn((degrees(Math.atan2(200-y,x-310))+270)%180-90)
}
on('plane',e=>{plane.setPointerCapture(e.pointerId);drag(e)},'onpointerdown')
plane.onpointermove=e=>{if(e.buttons && plane.hasPointerCapture(e.pointerId)) drag(e)}
$('demo').onclick=()=>playDemo(()=>{
  const delta=model.best-angle
  if(delta===0) turn(perpendicular())
  else turn(Math.abs(delta)<=2?model.best:angle+2*Math.sign(delta))
  return angle!==model.best
},75)
start(reset,value=>{
  // 滑块只有一位小数，选中标出的角度时使用未舍入的主轴。
  turn(value===Number(fmt(model.best,1))?model.best:value)
},'对比最小方差')
on('mode',()=>turn(0))
if(typeof location!=='undefined' && location.hash==='#try') turn(perpendicular())
