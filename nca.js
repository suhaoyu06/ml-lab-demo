// NCA 学的是整个平面的线性变换。每个点轮流做查询，不能选自己。
let data, frames, step, pick, comparing
const rounds=32, rate=0.6
const transform=(A,p)=>A.map(row=>dot(row,p))
function evaluateNCA(points,A) {
  const positions=points.map(p=>transform(A,p))
  const grad=[[0,0],[0,0]]
  const rows=points.map((p,i)=>{
    const neighbors=[]
    points.forEach((q,j)=>{
      if(i===j) return
      const delta=minus(positions[i],positions[j])
      neighbors.push({j,delta,d2:dot(delta,delta),same:p[2]===q[2]})
    })
    neighbors.sort((a,b)=>a.d2-b.d2 || a.j-b.j)
    let total=0
    for(const q of neighbors) {
      q.prob=Math.exp(neighbors[0].d2-q.d2)
      total+=q.prob
    }
    let hit=0
    for(const q of neighbors) {
      q.prob/=total
      if(q.same) hit+=q.prob
    }
    // 对 softmax 的同类概率和求导。梯度上升，最大化平均命中概率。
    for(const q of neighbors) {
      const diff=minus(p,points[q.j])
      const factor=2*q.prob*(hit-Number(q.same))/points.length
      for(let a=0;a<2;a++) for(let b=0;b<2;b++) grad[a][b]+=factor*q.delta[a]*diff[b]
    }
    return {neighbors,hit}
  })
  return {A,positions,rows,grad,score:average(rows.map(r=>r.hit))}
}
function trainNCA(points) {
  const result=[]
  let A=[[1,0],[0,1]]
  for(let i=0;i<=rounds;i++) {
    const frame=evaluateNCA(points,A)
    result.push(frame)
    A=A.map((row,r)=>row.map((v,c)=>v+rate*frame.grad[r][c]))
  }
  return result
}
function ncaPython(t) {
  return `from math import exp
data = ${JSON.stringify(data)}
n, steps, rate = len(data), ${t}, ${rate}
A = [[1.,0.],[0.,1.]]
for step in range(steps+1):
    z = [[a*x+b*y for a,b in A] for x,y,c in data]
    grad = [[0.,0.],[0.,0.]]
    hits = []
    for i,p in enumerate(data):
        js = [j for j in range(n) if i!=j]
        d = {j:sum((u-v)**2 for u,v in zip(z[i],z[j])) for j in js}
        base = min(d.values())
        weight = {j:exp(base-d[j]) for j in js}
        total = sum(weight.values())
        prob = {j:weight[j]/total for j in js}
        hit = sum(prob[j] for j in js if data[j][2]==p[2])
        hits.append(hit)
        for j in js:
            factor = 2*prob[j]*(hit-int(p[2]==data[j][2]))/n
            for a in range(2):
                for b in range(2):
                    grad[a][b] += factor*(z[i][a]-z[j][a])*(p[b]-data[j][b])
    if step < steps:
        A = [[v+rate*grad[a][b] for b,v in enumerate(row)]
             for a,row in enumerate(A)]
print(A, sum(hits)/n, hits[${pick}])`
}
function render() {
  const t=comparing?0:step
  const frame=frames[t], current=frame.rows[pick], original=frames[0].rows[pick]
  const first=current.neighbors[0]
  const scale=Math.min(65,...frames.flatMap(f=>f.positions.map(([x,y])=>Math.min(277/Math.abs(x),172/Math.abs(y)))))
  const coord=p=>xy(p,scale)
  const pos=frame.positions.map(coord)
  let svg=grid(scale)
  if(t>0) {
    frame.positions.forEach((p,i)=>{
      const old=coord(data[i])
      svg+=line(old,pos[i],'#adbbcf',1.4,'4 4')+circle(old,4,'none','#8ea0b6',1.5)
    })
  }
  for(const item of current.neighbors) {
    if(item.prob>.001) svg+=line(pos[pick],pos[item.j],colors[data[item.j][2]],1+11*item.prob/first.prob)
  }
  pos.forEach((p,i)=>{if(i!==pick) svg+=point(p,data[i][2],i,false,8)})
  svg+=point(pos[pick],data[pick][2],pick,true,9)
  $('plane').innerHTML=svg
  $('key').textContent=t?'空心为起点 · 粗线代表更高概率':'点一个样本 · 粗线代表更高概率'
  slider(0,rounds,step,step+' / '+rounds)
  $('original').disabled=!step
  $('original').textContent=comparing?'回到第 '+step+' 步':'对照起点'
  $('original').setAttribute('aria-pressed',String(comparing))
  $('backStep').disabled=!step
  $('nextStep').disabled=step===rounds
  $('tip').textContent='换个样本'
  const old=original.neighbors[0]
  const diff=current.hit-original.hit
  const neighbor=first.j
  const matrix=frame.A.map(row=>row.map(v=>fmt(v)).join('，')).join(' ] [ ')
  const d=minus(data[pick],data[neighbor])
  const moved=transform(frame.A,d)
  explain(t===0?'如果按距离随机选一个邻居…':diff>0?'同类更容易被选中了':diff<0?'这个点的同类概率下降了':'这次变换改变了距离',
    `每个点都不能选自己。越近的点，越可能被选中。把选到同类的概率相加，得到 #${pick+1} 的同类概率。全体平均值衡量随机选邻居的表现，与只选最近一个的准确率不同。`,
    'pᵢⱼ = exp(−距离²) ÷ 其余所有点的权重之和',
    `#${pick+1} 到 #${neighbor+1} · 变换后距离² ≈ (${fmt(moved[0])})² + (${fmt(moved[1])})² ≈ ${fmt(first.d2)}，选中概率 ${percent(first.prob)}`,
    `同一个矩阵作用于每个点。当前两行是 [ ${matrix} ]。从单位矩阵出发，每步沿平均同类概率的梯度上升，步长 ${rate}。图上省略概率低于 0.1% 的线，计算仍包含所有邻居。`)
  stats([['起点同类',percent(original.hit)],['当前同类',percent(current.hit)],['全体平均',percent(frame.score)]])
  let list=''
  current.neighbors.slice(0,4).forEach((q,i)=>{
    const y=22+34*i, c=data[q.j][2]
    list+=`<g data-idx="${q.j}"><rect width="480" y="${y-17}" height="33" fill="transparent"/>`+
      caption([10,y+4],'#'+(q.j+1)+' · '+labels[c],colors[c],15,'start')+
      line([96,y],[390,y],'#edf1f8',12)+line([96,y],[96+294*q.prob,y],colors[c],12)+
      caption([468,y+5],percent(q.prob),ink,15,'end')+'</g>'
  })
  const sx=i=>15+450*i/rounds
  const sy=f=>217-59*f.score
  const series=frames.map((f,i)=>[sx(i),sy(f)].join(','))
  list+=`<polyline points="${series.join(' ')}" stroke="#c0cbde" fill="none" stroke-width="2" stroke-dasharray="5 4"/>
    <polyline points="${series.slice(0,t+1).join(' ')}" stroke="${green}" fill="none" stroke-width="3"/>`+
    circle([sx(t),sy(frame)],5,green)+caption([12,245],'平均同类概率 · '+percent(frames[0].score),muted,14,'start')+
    caption([465,245],'第 32 步 '+percent(frames[rounds].score),green,14,'end')
  $('detail').innerHTML='最可能的 4 个邻居 · 点击一行换到它的视角'+chart(list,255)
  const change=old.j===neighbor ? `最近邻是 #${neighbor+1}（${labels[data[neighbor][2]]}类）。` :
    `最近邻从 #${old.j+1}（${labels[data[old.j][2]]}类）换成 #${neighbor+1}（${labels[data[neighbor][2]]}类）。`
  const stretch=[0,1].map(j=>fmt(norm(frame.A.map(row=>row[j])),2))
  $('focus').textContent=`#${pick+1} 是${labels[data[pick][2]]}类。${change}`+
    (comparing?`正在看第 0 步。点“回到第 ${step} 步”恢复。`:t?
      `原来横向、纵向各 1 格的距离，现在分别变成 ${stretch[0]} 和 ${stretch[1]} 格。`:'点击“学一步”，观察哪一方向被拉长、哪一方向被压缩。')
  compareCode(ncaPython(t),t?['factor =','grad[a]','A = [[v']:['weight =','prob =','hit ='],[['step',t],['A',matrix],['近邻编号',neighbor+1],['hit',fmt(current.hit)],['平均 hit',fmt(frame.score)]])
}
function reset() {
  const idx=$('scene').selectedIndex
  const a=[[-3,-.32],[-2.3,-.78],[-1.4,-.4],[-.3,-.62],[.65,-.3],[1.3,-.7],[2.2,-.39],[3.1,-.8]]
  const b=a.map(([x,y],i)=>[x+.15,-y+(i%2?.06:-.09)])
  data=pointsOf(a,b)
  if(idx===1) data=data.map(([x,y,c])=>[.8*x-.6*y,.6*x+.8*y,c])
  if(idx===2) data=pointsOf([[-2,-1],[-2,.2],[-1.6,1.2],[-1,-.5],[1,-.7],[1.6,1.2],[2,.3],[2,-1]],
    [[-2.5,1.8],[-1,1.75],[1,1.75],[2.5,1.8],[-2.5,-1.8],[-1,-1.75],[1,-1.75],[2.5,-1.8]])
  frames=trainNCA(data)
  step=0
  comparing=false
  pick=idx===2?2:4
  render()
}
function seek(n) {step=n;comparing=false;render()}
on('backStep',()=>seek(step-1))
on('nextStep',()=>seek(step+1))
on('original',()=>{comparing=!comparing;render()})
on('tip',()=>{pick=(pick+1)%data.length;render()})
for(const id of ['plane','detail']) on(id,e=>{
  const target=e.target.closest('[data-idx]')
  if(target) {pick=Number(target.dataset.idx);render()}
})
$('demo').onclick=()=>playDemo(()=>{
  seek(step===rounds?0:step+1)
  return step<rounds
},330)
start(reset,seek,'换个样本')
