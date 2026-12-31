// 专用的固定对照，不消耗随机实验的种子。两图只改变第三个中心。
const startLab=(()=>{
  const rows=[[2.2,3],[7.5,4.65],[7.5,1.35]].flatMap(([x,y])=>
    Array.from({length:24},(_,i)=>{
      const a=i*2.4, r=Math.sqrt(i/24)
      return [x+1.25*r*Math.cos(a),y+.86*r*Math.sin(a)].map(v=>Number(v.toFixed(3)))
    }))
  const fixed=[15,24], original=10
  let third=48, round=0, running=null, code
  const trace=id=>runKMeans(rows,[...fixed,id]).filter(f=>f.s===STEP.INIT||f.s===STEP.CHECK)
  const A=trace(original)
  let B=trace(third)
  const last=()=>Math.max(A.length,B.length)-1
  const at=log=>log[Math.min(round,log.length-1)]
  function plot(name,log){
    const f=at(log)
    const dots=rows.map((p,i)=>{
      const [x,y]=pos(p)
      return `<circle cx="${x}" cy="${y}" r="7" fill="${f.y?colors[f.y[i]]:'#859ac2'}" stroke="white" stroke-width="1.6"/>`
    })
    const paths=f.C.map((p,j)=>{
      const route=log.slice(0,round+1).map(frame=>pos(frame.C[j])).join(' ')
      const [x,y]=pos(log[0].C[j])
      return `<polyline points="${route}" stroke="${colors[j]}" stroke-width="3" stroke-dasharray="5 3" fill="none"/><circle cx="${x}" cy="${y}" r="11" fill="none" stroke="${colors[j]}" stroke-width="2"/>`
    })
    $('board'+name).innerHTML=gridMarkup()+dots.join('')+paths.join('')+markerMarkup(f.C)
    const place=['左边','右上','右下'][Math.floor((name==='A'?original:third)/24)]
    $('score'+name).textContent=round?'SSE '+format(sse(f,rows)):'③ 在'+place
  }
  function source(){
    return `import numpy as np
X = np.array(${JSON.stringify(rows)})
rounds = ${round}
def run(ids):
    C = X[ids].copy()
    for _ in range(rounds):
        D = np.linalg.norm(X[:,None] - C, axis=2)
        y = D.argmin(axis=1)
        C = np.array([X[y == j].mean(axis=0)
                      if (y == j).any() else C[j]
                      for j in range(3)])
    if rounds:
        print(((X-C[y])**2).sum())
    return C
A = run([${fixed}, ${original}])
B = run([${fixed}, ${third}])`
  }
  function draw(){
    plot('A',A);plot('B',B)
    const finished=round===last()
    $('startRun').textContent=running?'暂停':finished?'回到起点':round?'继续':'同时运行'
    for(const btn of $('startChoices').children)btn.setAttribute('aria-pressed',Math.floor(Number(btn.dataset.at)/24)===Math.floor(third/24))
    $('steps').textContent=round?'第 '+round+' 轮':'K = 3'
    $('title').textContent=finished?'两边都收敛了':round?'先分组，再取均值':'只移动第三个起点'
    const difference=round?sse(at(A),rows)-sse(at(B),rows):0
    $('desc').textContent=finished?
      (Math.abs(difference)<.005?'两边误差相同。点 B 图右下方的样本，试着给每团各留一个中心。':
        `${difference>0?'B':'A'} 的误差少了 ${format(Math.abs(difference))}。中心不再移动，只说明分组已经稳定，不能保证误差最小。`):
      round?'空心圈标出初始位置。看 A 图，右侧两团点共用一个中心，它会停在哪里？':
        '两张图用同样的 72 个样本。A 把两个中心放在左边。点 B 图任意样本，选择绿色的 ③，再让两边同时运行。'
    $('math').innerHTML='<div class="start-formula">SSE = 每个点到所属中心的距离平方之和<br>数值越小，分组越紧凑。</div>'
    code=source()
    renderPython(code,round?[8,9,10,11,13]:[5,15,16])
    $('variables').innerHTML=[['rounds',round],['A · ids',[...fixed,original]],['B · ids',[...fixed,third]],
      ['A',at(A).C.map(formatPoint).join(' ')],['B',at(B).C.map(formatPoint).join(' ')]]
      .map(([key,val])=>`<div><b>${key}</b><span>${val}</span></div>`).join('')
  }
  function halt(){clearTimeout(running);running=null}
  function step(){
    round++
    running=round<last()?setTimeout(step,850):null
    draw()
  }
  function select(id){
    halt()
    third=id;round=0;B=trace(id);draw()
  }
  function open(id=third,stepNumber=0){
    stop();halt()
    document.body.classList.add('comparing-starts')
    $('starts').hidden=false
    $('startCompare').textContent='返回实验'
    third=id;B=trace(id);round=Math.min(last(),stepNumber)
    bindCodePanel(()=>code)
    draw()
  }
  $('startCompare').onclick=()=>{
    if($('starts').hidden)return open()
    halt()
    document.body.classList.remove('comparing-starts')
    $('starts').hidden=true
    $('startCompare').textContent='对比起点'
    bindCodePanel(()=>py)
    render()
  }
  $('startChoices').onclick=e=>{
    const choice=e.target.closest('[data-at]')
    if(choice)select(Number(choice.dataset.at))
  }
  $('boardB').onclick=e=>{
    const point=new DOMPoint(e.clientX,e.clientY).matrixTransform($('boardB').getScreenCTM().inverse())
    const distances=rows.map((p,i)=>fixed.includes(i)?Infinity:distance(pos(p),[point.x,point.y]))
    select(nearestIndex(distances))
  }
  $('startRun').onclick=()=>{
    if(!running&&round<last())return step()
    halt()
    if(round===last())round=0
    draw()
  }
  if(location.hash==='#try')open()
  return {open,state:()=>[third,round],rows,trace}
})()
