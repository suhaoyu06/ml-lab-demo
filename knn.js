// K 近邻没有训练轮次。每次移动 Q，都要用新的距离重新排列全部已标注样本。
// 坐标用百分之一格的整数保存，等距离时按原始样本编号排序。
const scenes = [
  [[610,330],[85,460],[155,510],[235,420],[305,495],[370,420],[105,325],[195,350],[285,300],[385,325],[140,210],[225,140],[340,195],
   [680,360],[585,250],[695,260],[550,405],[740,460],[530,190],[650,150],[790,295],[765,115],[455,105],[510,510],[640,475],[805,390]],
  [[165,450],[270,435],[360,505],[445,430],[575,480],[655,380],[185,310],[325,320],[470,300],[265,185],[435,190],[120,160],[750,510],
   [110,535],[800,420],[545,375],[355,385],[405,250],[600,240],[720,300],[540,160],[780,130],[665,90],[435,95],[315,105],[170,235]],
]
const homes = [[640,315],[455,340],[570,300],[450,300]]
const sizes = [1,3,5,7,9,11]
const colors = ['#2958dc','#c85012']
const names = ['蓝类','橙类']
const fixed = n => Number((n/100).toFixed(2))
const distanceText = d => (d/100).toFixed(3)
const px = x => 40 + .62*x
const py = y => 389 - .62*y
const clamp = (v,max) => Math.max(0,Math.min(max,Math.round(v)))
let samples, query, k = 5, phase = 2, rank = 0, timer = null
let game = null
let backdrop = ''

function createSet(scene) {
  if (scene < 2) return scenes[scene].map(([x,y],i)=>[x,y,Number(i>=13)])
  if (scene===2) {
    return [95,246].flatMap((radius,c)=>Array.from({length:c?18:9},(_,i)=>{
      const angle = 2*Math.PI*i/(c?18:9)
      return [450+Math.round(radius*Math.cos(angle)),300+Math.round(radius*Math.sin(angle)),c]
    }))
  }
  const result = []
  while (result.length<30) {
    const x=50+Math.round(Math.random()*800), y=50+Math.round(Math.random()*500)
    if (result.every(([a,b])=>Math.hypot(a-x,b-y)>55)) {
      result.push([x,y,Number(x+y*.6+Math.random()*250>765)])
    }
  }
  return result
}

function ordered(data,q,taxi) {
  return data.map(([x,y,c],i)=>{
    const dx = Math.abs(x-q[0]), dy = Math.abs(y-q[1])
    return {x,y,c,i,d:taxi ? dx+dy : Math.sqrt(dx*dx+dy*dy)}
  }).sort((a,b)=>a.d-b.d || a.i-b.i)
}
function vote(list,size) {
  let orange=0
  for (let i=0;i<size;i++) orange+=list[i].c
  return { counts:[size-orange,orange], winner:Number(orange*2>size) }
}

// 底图只按网格采样作示意，Q 的票数始终按精确坐标重新计算。
function terrain(taxi) {
  if (backdrop) return backdrop
  const canvas=document.createElement('canvas')
  canvas.width=270
  canvas.height=180
  const ctx=canvas.getContext('2d')
  const img=ctx.createImageData(270,180)
  const order=samples.map((_,i)=>i)
  const dist=[]
  for (let row=0;row<180;row++) {
    for (let col=0;col<270;col++) {
      const x=(col+.5)*10/3, y=600-(row+.5)*10/3
      for (let i=0;i<samples.length;i++) {
        const dx=x-samples[i][0], dy=y-samples[i][1]
        dist[i]=taxi ? Math.abs(dx)+Math.abs(dy) : dx*dx+dy*dy
      }
      order.sort((a,b)=>dist[a]-dist[b] || a-b)
      let votes=0
      for(let j=0;j<k;j++) votes+=samples[order[j]][2]
      img.data.set(votes*2>k ? [255,235,215,255] : [226,237,255,255],4*(row*270+col))
    }
  }
  ctx.putImageData(img,0,0)
  backdrop=canvas.toDataURL()
  return backdrop
}

function marker(p,index,chosen) {
  const color=colors[p.c]
  const shape=p.c ? '<path d="M0 -8L8 6H-8Z"/>' : '<circle r="7"/>'
  return `<g transform="translate(${px(p.x)} ${py(p.y)})">
    ${chosen?'<circle r="13" fill="white" stroke="'+color+'" stroke-width="2.5"/>':''}
    <g fill="${color}" stroke="white" stroke-width="1.6">${shape}</g>
    ${index?'<text y="-16" fill="'+color+'" stroke="white" stroke-width="4" paint-order="stroke" font-weight="800">'+index+'</text>':''}</g>`
}

function drawMap(list,taxi,blind) {
  const [x,y]=[px(query[0]),py(query[1])]
  const stop=phase===0?1:k
  let svg='<defs><clipPath id="box"><rect x="40" y="17" width="558" height="372" rx="10"/></clipPath></defs>'
  svg+='<g clip-path="url(#box)"><rect x="40" y="17" width="558" height="372" fill="#f4f7fc"/>'
  if ($('paint').checked && !blind && phase===2) svg+=`<image href="${terrain(taxi)}" x="40" y="17" width="558" height="372"/>`
  for(let i=0;i<10;i++) svg+=`<path d="M${px(i*100)} 17V389" stroke="#b6c6e0" opacity=".55"/>`
  for(let i=0;i<7;i++) svg+=`<path d="M40 ${py(i*100)}H598" stroke="#b6c6e0" opacity=".55"/>`
  if (!blind) {
    const radius=list[k-1].d*.62
    if (phase!==0) {
      const area=taxi ? `path d="M${x-radius} ${y}l${radius} ${-radius}l${radius} ${radius}l${-radius} ${radius}Z"` : `circle cx="${x}" cy="${y}" r="${radius}"`
      svg+=`<${area} stroke="#4a5c7b" stroke-width="1.8" stroke-dasharray="5 4" fill="#ffffff60"/>`
    }
    list.forEach((p,i)=>{
      if (i>=stop && phase!==0 || i===rank) return
      const path=taxi ? `H${px(p.x)}V${py(p.y)}` : `L${px(p.x)} ${py(p.y)}`
      svg+=`<path d="M${x} ${y}${path}" fill="none" stroke="${colors[p.c]}" stroke-width="1.7" opacity="${phase===0 ? .14 : .58}"/>`
    })
    const p=list[rank]
    if (phase===0 || taxi) svg+=`<path d="M${x} ${y}H${px(p.x)}V${py(p.y)}" fill="none" stroke="${inkColor}" stroke-width="2" ${taxi?'':'stroke-dasharray="4 4"'}/>`
    if(!taxi) svg+=`<path d="M${x} ${y}L${px(p.x)} ${py(p.y)}" stroke="${inkColor}" stroke-width="2.6"/>`
  }
  svg+='</g>'
  for(let i=0;i<10;i++) svg+=`<text x="${px(i*100)}" y="410">${i}</text>`
  for(let i=0;i<7;i++) svg+=`<text x="21" y="${py(i*100)+5}">${i}</text>`
  for(let i=list.length-1;i>=0;i--) svg+=marker(list[i],!blind && i<stop && phase!==0 ? i+1 : '',!blind && i===rank)
  // 当 Q 和样本重合时，用引线标明查询位置，避免挡住原样本。
  const touching=list.some(p=>Math.hypot(px(p.x)-x,py(p.y)-y)<19)
  const offset=touching ? (x<320?30:-30) : 0
  if(touching) svg+=`<path d="M${x} ${y}h${offset}" stroke="#14233e" stroke-width="2"/><circle cx="${x}" cy="${y}" r="3" fill="#14233e" stroke="white"/>`
  svg+=`<g transform="translate(${x+offset} ${y})"><circle r="13" fill="#14233e" stroke="white" stroke-width="3"/><text fill="white" y="5" font-size="14" font-weight="800">Q</text></g>`
  $('map').innerHTML=svg
}
const inkColor='#14233e'

function pythonCode(taxi) {
  const data=samples.map(p=>'    ('+p.join(', ')+'),').join('\n')
  return `from math import sqrt
# 坐标单位为 0.01 格，0 蓝，1 橙
samples = [
${data}
]
qx, qy = ${query.join(', ')}
k = ${k}
distances = []
for i, (x, y, label) in enumerate(samples):
    dx, dy = abs(x-qx), abs(y-qy)
    d = ${taxi?'dx + dy':'sqrt(dx*dx + dy*dy)'}
    distances.append((d, i, label))
distances.sort()  # 等距按原编号
near = distances[:k]
orange = sum(c for d, i, c in near)
blue = k - orange
prediction = int(orange > blue)
print(blue, orange, prediction)`
}

function meter(counts) {
  const [a,b]=counts
  return `<div class="votes"><span style="width:${100*a/(a+b)}%"></span></div><div class="ends"><b class="zero">● 蓝 ${a} 票</b><b class="one">▲ 橙 ${b} 票</b></div>`
}

function explain(list,taxi) {
  const p=list[rank], dx=fixed(Math.abs(p.x-query[0])), dy=fixed(Math.abs(p.y-query[1]))
  const {counts,winner}=vote(list,k)
  const tie=list[k].d===list[k-1].d
  const phrase = phase===0 ? '先量 Q 到每个点有多远' : phase===1 ? `只留下最近的 ${k} 个点` : `Q 判为<span class="${winner?'one':'zero'}">${names[winner]}</span>`
  const reason = phase===0 ? (taxi?'只能横着、竖着走，路程相加。':'走直线，用横纵差算出斜边。')+'点任意编号，查看它到 Q 的距离。' :
    phase===1 ? `虚线${taxi?'菱形':'圆'}经过第 ${k} 名。线外的点没有投票权。` :
    winner!==list[0].c ? `最近的是${names[list[0].c]}，但 ${k} 个邻居中有 ${counts[winner]} 个投给${names[winner]}。` :
    `每个邻居一票。${counts[winner]} 票占多数，远近不影响票的权重。`
  $('reading').innerHTML=`<h2>${phrase}</h2><p>${reason}</p>`+(phase===2?meter(counts):'')
  $('ranks').innerHTML=phase===0 ?
    '<div class="ends"><b>按原始编号排列</b><span>距离 / 格</span></div><div class="unsorted">'+
      list.map((p,i)=>({p,i})).sort((a,b)=>a.p.i-b.p.i).map(({p,i})=>
        `<button data-rank="${i}" class="${p.c?'one':'zero'}" aria-pressed="${rank===i}"><b>#${p.i+1}</b> ${distanceText(p.d)}</button>`).join('')+'</div>' :
    '<div class="ends"><b>名次　样本编号</b><span>距离 / 格</span></div>'+list.slice(0,k+1).map((item,i)=>
    `<button data-rank="${i}" class="${item.c?'one':'zero'}" aria-pressed="${rank===i}"><b>${i+1}</b><span>${item.c?'▲':'●'} #${item.i+1}</span><i style="--len:${100*item.d/list[k].d}%"></i><span>${distanceText(item.d)}</span>${i===k?'<small>未入选</small>':''}</button>`).join('')
  $('nearInfo').textContent=`#${p.i+1} 横差 ${dx}，纵差 ${dy}，${taxi?'相加':'直线距离'}约 ${distanceText(p.d)} 格。`+
    (phase===0?'':tie?'边缘有等距点，按样本编号从小到大取满 K 个。':rank===k?'它排在第 K+1 位，不参与投票。':'')
  const opposite=sizes.find(size=>vote(list,size).winner!==winner)
  $('testK').textContent=phase===0?'看最近的邻居 →':phase===1?'让这组邻居投票 →':opposite ?
    `把 K 改为 ${opposite}，看看为什么改判 →`:'移到一个会改判的位置 →'
  $('testK').onclick=()=>{
    if (phase<2) return jump(phase+1)
    if (opposite) {
      k=opposite
      backdrop=''
      rank=0
      return jump(2)
    }
    for (const [x,y] of samples) {
      const probe=ordered(samples,[x+20,y-15],taxi)
      if (sizes.some(size=>vote(probe,size).winner!==vote(probe,k).winner)) return moveQ(x+20,y-15)
    }
    for(let x=25;x<900;x+=25) for(let y=25;y<600;y+=25) {
      const probe=ordered(samples,[x,y],taxi)
      if (sizes.some(size=>vote(probe,size).winner!==vote(probe,k).winner)) return moveQ(x,y)
    }
    $('testK').textContent='这些网格点上未找到改判，换一组数据试试'
  }
  $('why').textContent=['怎样算出距离？','为什么选这些点？','邻居怎么决定类别？'][phase]
  $('calc').innerHTML=`<p>Q = (${query.map(fixed).join(', ')})　样本 #${p.i+1} = (${fixed(p.x)}, ${fixed(p.y)})</p>
    <div class="equationLine">d = ${taxi?dx+' + '+dy:'√('+dx+'² + '+dy+'²)'} ≈ ${distanceText(p.d)}</div>
    <p>${phase===0?'先量完所有距离，再从小到大排序。':`在 ${samples.length} 个样本里排第 ${rank+1}，${rank<k?'计入':'不计入'}前 ${k} 票。`}距离用未舍入值排序，等距优先取原始编号较小的点。</p>
    <p>${phase===2?'这里用奇数 K 防止两类平票。票数比例只描述附近的样本组成。':'每次换一个 Q，都要重新计算距离。训练样本的位置和类别始终不变。'}</p>`
  const code=pythonCode(taxi), n=code.split('\n').length
  renderPython(code,[[n-9,n-8,n-7,n-6],[n-5,n-4],[n-3,n-2,n-1,n]][phase])
  const variables=[['Q',query.map(fixed).join(', ')],['k',k],['选中编号',p.i+1],['d / 100',distanceText(p.d)]]
  if(phase>=1) variables.push(['near（编号）',list.slice(0,k).map(x=>x.i+1).join(', ')])
  if(phase===2) variables.push(['blue / orange',counts.join(' / ')],['prediction',winner])
  $('variables').innerHTML=variables.map(([a,b])=>`<div><b>${a}</b><span>${b}</span></div>`).join('')
}

function render() {
  const taxi=$('metric').selectedIndex===1
  const list=ordered(samples,query,taxi)
  const blind=game && !game.revealed
  $('coords').textContent='Q ('+query.map(fixed).join(', ')+')'
  drawMap(list,taxi,blind)
  $('mapNote').textContent=game ? (blind?'点击地图选择位置，提交后揭晓两次投票。':'图上数字是距离名次，虚线经过第 9 名。') :
    '拖动 Q 或点击空白处。'+(phase===0?'选中的样本用圆环标记。':'图中数字是距离名次。')+(phase===2 && $('paint').checked?'底色仅为网格估计。':'')
  $('mode').textContent=game?'返回实验':'边界挑战'
  $('mission').hidden=!game
  $('checkPoint').textContent=blind?'提交位置':'再试一次'
  for(const id of ['scene','shuffle','metric','home','paint']) $(id).disabled=!!game
  $('paint').disabled=!!game || phase!==2
  for(const id of ['notes','sweep','knob','transport','phases','testK']) $(id).hidden=!!game
  $('sweep').hidden=!!game || phase!==2
  $('shuffle').hidden=$('scene').selectedIndex!==3
  if(game) {
    $('ranks').innerHTML=''
    $('nearInfo').textContent=''
    const a=vote(list,3), b=vote(list,9)
    $('reading').innerHTML=blind ? '<h2>让少数和多数意见相反</h2><p>找一小团被另一类包围的点。离 Q 最近的 3 个先投票，再让后面的 6 个也加入。</p><p>两次都用欧氏距离。可以自由移动 Q，确认后再提交。</p>' :
      `<h2>${a.winner!==b.winner?'成功！多数票反转了':'两次都判为'+names[b.winner]}</h2><p>最近 3 个邻居</p>${meter(a.counts)}<p>扩大到 9 个邻居</p>${meter(b.counts)}<p>新增 6 票里，蓝类 ${b.counts[0]-a.counts[0]} 票，橙类 ${b.counts[1]-a.counts[1]} 票。图中 1–3 号参加了两次投票。</p>`
    return
  }
  renderPhases(['量距离','选邻居','投票'],phase)
  $('prev').disabled=phase===0
  $('forward').disabled=phase===2
  $('animate').textContent=timer?'暂停':'分步演示'
  $('sizes').innerHTML=sizes.map(size=>`<button data-k="${size}" aria-pressed="${k===size}">${size}</button>`).join('')
  $('polls').innerHTML=sizes.map(size=>{
    const {counts,winner}=vote(list,size)
    return `<button data-k="${size}" aria-pressed="${k===size}">K = ${size}<b class="${winner?'one':'zero'}">${names[winner]}</b><small>蓝 ${counts[0]} · 橙 ${counts[1]}</small></button>`
  }).join('')
  const flip=sizes.find(size=>vote(list,size).winner!==vote(list,k).winner)
  $('pollNote').textContent=flip?`试试 K = ${flip}，同一个 Q 会改判。K 越大，越远的样本也能投票。`:'这几个 K 的多数票一致。把 Q 移到两类交界再试试。'
  explain(list,taxi)
}

function pause() {
  clearTimeout(timer)
  timer=null
}
function resetScene() {
  pause()
  const scene=$('scene').selectedIndex
  samples=createSet(scene)
  query=homes[scene].slice()
  k=5
  rank=0
  phase=2
  backdrop=''
  render()
}
function jump(step,play=false) {
  pause()
  if (step!==phase) $('ranks').scrollTop=0
  if (step!==0 && rank>k) rank=0
  phase=step
  if(play && phase<2) timer=setTimeout(()=>jump(step+1,true),2600)
  render()
}
function moveQ(x,y) {
  if(game?.revealed) return
  query=[clamp(x,900),clamp(y,600)]
  rank=0
  jump(phase)
}
$('scene').onchange=$('shuffle').onclick=$('home').onclick=resetScene
$('metric').onchange=()=>{backdrop='';rank=0;jump(phase)}
$('paint').onchange=render
$('phases').onclick=event=>{
  const b=event.target.closest('[data-step]')
  if (b) jump(Number(b.dataset.step))
}
$('sizes').onclick=$('polls').onclick=event=>{
  const b=event.target.closest('[data-k]')
  if(!b) return
  k=Number(b.dataset.k)
  rank=0
  backdrop=''
  jump(phase)
  if (!event.detail) event.currentTarget.querySelector('[aria-pressed=true]').focus()
}
$('ranks').onclick=event=>{
  const b=event.target.closest('[data-rank]')
  if(!b) return
  rank=Number(b.dataset.rank)
  jump(phase)
  if (!event.detail) $('ranks').querySelector('[aria-pressed=true]').focus()
}
$('prev').onclick=()=>jump(phase-1)
$('forward').onclick=()=>jump(phase+1)
$('animate').onclick=()=>timer?jump(phase):jump(0,true)
const map=$('map')
function locate(event) {
  const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(map.getScreenCTM().inverse())
  moveQ((point.x-40)/.62,(389-point.y)/.62)
}
map.onpointerdown=event=>{
  if (!event.isPrimary || event.button!==0) return
  map.setPointerCapture(event.pointerId)
  locate(event)
}
map.onpointermove=event=>{if(event.buttons && event.isPrimary && map.hasPointerCapture(event.pointerId)) locate(event)}
map.onkeydown=event=>{
  const change={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[event.key]
  if (!change) return
  event.preventDefault()
  moveQ(...query.map((v,i)=>v+change[i]*(event.shiftKey?1:10)))
}
$('mode').onclick=()=>{
  pause()
  if (!game) {
    game={samples,query,k,rank,phase,metric:$('metric').selectedIndex,paint:$('paint').checked,scene:$('scene').selectedIndex}
    $('scene').selectedIndex=1
    $('metric').selectedIndex=0
    $('paint').checked=false
    samples=createSet(1)
    query=[450,300]
    k=9
    phase=2
    rank=0
  } else {
    samples=game.samples
    query=game.query
    k=game.k
    rank=game.rank
    phase=game.phase
    $('metric').selectedIndex=game.metric
    $('scene').selectedIndex=game.scene
    $('paint').checked=game.paint
    game=null
  }
  render()
}
$('checkPoint').onclick=()=>{
  game.revealed=!game.revealed
  render()
}
bindCodePanel(()=>pythonCode($('metric').selectedIndex===1))
resetScene()
