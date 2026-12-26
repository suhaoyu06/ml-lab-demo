// 模拟 5–25 分钟的 21 次独立烘烤。每行只有一个二元结果，不代表真实食谱。
const outcomes = [
  '000000000001111111111',
  '000000010010011101111',
  '000000111111111000000',
].map(row => Array.from(row,Number))
const fmt = n => String(Number(n.toFixed(4)))
const pct = p => Number((100*p).toFixed(2))+'%'
const sign = n => (n>0.00005?'+':'')+fmt(n)
const sigmoid = z => 1/(1+Math.exp(-z))
const dot = (a,b) => a.reduce((s,n,i)=>s+n*b[i],0)
const terms = ['偏置 b','斜率 w','二次项 v']
const STEPS=30
const initial=[-.45,-.45]
let scene=1, y, weights, eta, historyFrames, epoch, pick, cutoff, timer=null
let draft=null, explanation=1, source=''

function features(minutes,quadratic) {
  const x=(minutes-15)/5
  return quadratic ? [1,x,x*x] : [1,x]
}
function probability(w,minutes) {
  return sigmoid(dot(w,features(minutes,w.length===3)))
}

// 每个样本贡献 (p-y)φ。先对整批求平均，再同时更新所有参数。
function evaluate(labels,w) {
  const grad=w.map(()=>0)
  let loss=0
  const rows=labels.map((label,i)=>{
    const f=features(i+5,w.length===3)
    const z=dot(w,f)
    const p=sigmoid(z)
    const cost=Math.max(0,z)-label*z+Math.log1p(Math.exp(-Math.abs(z)))
    loss+=cost
    const contributions=f.map((v,j)=>{
      const g=(p-label)*v
      grad[j]+=g
      return g
    })
    return {label,z,p,cost,f,contributions}
  })
  return {w,rows,loss:loss/labels.length,grad:grad.map(v=>v/labels.length)}
}
function update(frame,rate) {
  return frame.w.map((v,j)=>v-rate*frame.grad[j])
}
function learn(labels,start,rate) {
  const result=[evaluate(labels,start)]
  for(let i=0;i<STEPS;i++) result.push(evaluate(labels,update(result[i],rate)))
  return result
}
function confusion(rows,t) {
  let fp=0,fn=0
  for(const r of rows) {
    if(r.p>=t && !r.label) fp++
    if(r.p<t && r.label) fn++
  }
  return {fp,fn,correct:rows.length-fp-fn}
}

function makePython(w,n) {
  return `from math import exp, log1p

# 第 i 行烘烤 i+5 分钟，1 表示${scene===2?'刚好':'烤焦'}
y = [${y.join(', ')}]
w = [${w.join(', ')}]
rate, threshold = ${eta}, ${cutoff}
steps, selected = ${n}, ${pick}

def features(i):
    x = (i + 5 - 15) / 5
    return [1, x${w.length===3?', x*x':''}]

def evaluate(w):
    grad = [0.] * len(w)
    loss, probs = 0., []
    for i, label in enumerate(y):
        f = features(i)
        z = sum(a*b for a,b in zip(w,f))
        p = 1 / (1 + exp(-z))
        probs.append(p)
        loss += max(0,z) - label*z + log1p(exp(-abs(z)))
        for j, value in enumerate(f):
            grad[j] += (p - label) * value
    return probs, loss/len(y), [g/len(y) for g in grad]

for _ in range(steps):
    _, _, grad = evaluate(w)
    w = [v - rate*g for v,g in zip(w,grad)]

probs, loss, grad = evaluate(w)
pred = [int(p >= threshold) for p in probs]
correct = sum(a == b for a,b in zip(pred,y))
print(w, loss, correct)
print(probs[selected], pred[selected])
next_w = [v - rate*g for v,g in zip(w,grad)]
print(next_w, evaluate(next_w)[1])`
}

const cx=m=>53+28.5*(m-5)
const cy=p=>276-222*p
const blue='#3454ed', gold='#bd5214', green='#00776b', ink='#132745'
function textAt(x,y,text,fill=ink,size=14,anchor='middle') {
  return `<text x="${x}" y="${y}" fill="${fill}" text-anchor="${anchor}" font-size="${size}" font-weight="600">${text}</text>`
}
function linePath(w) {
  return Array.from({length:201},(_,i)=>(i?'L':'M')+cx(5+i/10)+' '+cy(probability(w,5+i/10))).join('')
}

function drawCurve(frame,next,preview) {
  const x=cx(pick+5), pos=cy(frame.rows[pick].p)
  let s=`<rect x="40" y="38" width="596" height="254" rx="10" fill="#f4f7fd"/>
    <path d="M40 ${cy(cutoff)}H636V38H40Z" fill="#fff1e0"/>`
  for(const p of [0,.25,.5,.75,1]) {
    s+=`<path d="M40 ${cy(p)}H636" stroke="#ccd7e6"/>`+textAt(34,cy(p)+5,p*100+'%','#526586',13,'end')
  }
  for(let i=5;i<=25;i+=2) s+=textAt(cx(i),315,i)
  s+=textAt(338,341,'烘烤时间（分钟）','#526586')
  if(epoch && !preview && !draft) {
    s+=`<path d="${linePath(historyFrames[epoch-1].w)}" stroke="#7e8ba2" stroke-dasharray="6 5" stroke-width="2" fill="none"/>`
  }
  s+=`<path d="M40 ${cy(cutoff)}H636" stroke="#ad541b" stroke-dasharray="7 5" stroke-width="2"/>
    <path d="M${x} 38V292" stroke="#4b5b76" stroke-dasharray="3 4"/>
    <path d="${linePath(frame.w)}" stroke="${blue}" stroke-width="4" fill="none"/>`
  if(preview) s+=`<path d="${linePath(next.w)}" stroke="${green}" stroke-width="3.5" fill="none" stroke-dasharray="8 4"/>`
  frame.rows.forEach((r,i)=>{
    const px=cx(i+5), py=cy(r.label)
    if (i===pick) s+=`<path d="M${x} ${py}V${pos}" stroke="${ink}" stroke-width="2.5"/>`
    if (Number(r.p>=cutoff)!==r.label) s+=`<circle cx="${px}" cy="${py}" r="11" fill="none" stroke="#bc374f" stroke-width="2"/>`
    s+=`<circle cx="${px}" cy="${py}" r="7" stroke="white" stroke-width="2" fill="${r.label?gold:green}"/>`
  })
  s+=`<circle cx="${x}" cy="${pos}" r="7" fill="white" stroke="${blue}" stroke-width="4"/>`
  if(preview) s+=`<circle cx="${x}" cy="${cy(next.rows[pick].p)}" r="4" fill="${green}"/>`
  s+=textAt(Math.max(104,Math.min(x,560)),23,`${pick+5} 分钟 · ${pct(frame.rows[pick].p)}`,blue,16)
  $('curve').innerHTML=s
}

function drawLoss(frame) {
  const high=Math.max(frame.loss,historyFrames[0].loss,.01)
  const ly=l=>75-62*l/high
  const lx=i=>12+376*i/STEPS
  const path=historyFrames.map((f,i)=>(i?'L':'M')+lx(i)+' '+ly(f.loss)).join('')
  const partial=path.split('L').slice(0,epoch+1).join('L')
  $('lossChart').innerHTML=`<path d="M12 76H388" stroke="#cdd8e9"/>
    <path d="${path}" fill="none" stroke="#b4c3dd" stroke-width="2" stroke-dasharray="4 4"/>
    <path d="${partial}" fill="none" stroke="${blue}" stroke-width="3"/>
    <circle cx="${lx(epoch)}" cy="${ly(historyFrames[epoch].loss)}" r="5" fill="${blue}"/>`+
    textAt(12,94,'起点 '+fmt(historyFrames[0].loss),ink,13,'start')+
    textAt(388,94,'第 30 步 '+fmt(historyFrames[STEPS].loss),ink,13,'end')
}

function drawForces(frame,next) {
  const row=frame.rows[pick]
  // 显示负梯度而非梯度，柱子的正负号直接对应参数增减的方向。
  let bars='<path d="M0 54H840" stroke="#92a3c3"/>'
  frame.rows.forEach((sample,i)=>{
    const push=-sample.contributions[1]
    const h=Math.abs(push)*25
    const x=i*40+20
    if(i===pick) bars+=`<rect x="${x-18}" width="36" height="108" rx="6" fill="#e2e9ff" stroke="${blue}"/>`
    bars+=`<rect x="${x-12}" y="${54-Math.max(0,25*push)}" width="24" height="${h}" rx="2" fill="${push>=0?green:gold}"/>`
    if(i%2===0 || i===pick) bars+=textAt(x,124,i+5,ink,15)
  })
  $('pushes').innerHTML=bars
  $('sampleMath').textContent=`${pick+5} 分钟对斜率的推动量（负梯度）= (真实标签 − 概率) × x ≈ (${row.label} − ${fmt(row.p)}) × ${row.f[1]} ≈ ${sign(-row.contributions[1])}`
  const featureNames=['1','x','x²']
  $('forces').innerHTML=frame.w.map((w,j)=>`<div>
    <b>${terms[j]}</b><strong>${fmt(w)} → ${fmt(next.w[j])}</strong>
    <small>这个样本的梯度　${sign(row.contributions[j])}</small>
    <small>21 次平均梯度　${sign(frame.grad[j])}</small>
    <div>${fmt(w)} − ${eta} × (${fmt(frame.grad[j])})</div>
    </div>`).join('')
  $('pull').textContent=`上图画的是更新方向，等于梯度取反。表中列的是梯度本身，即 (p − y) 乘各自的特征（${featureNames.slice(0,frame.w.length).join('、')}）。每个参数减去学习率乘以 21 行的平均梯度，平均损失从 ${fmt(frame.loss)} 变为 ${fmt(next.loss)}。`
}

function formulas(frame,next) {
  const r=frame.rows[pick]
  const feature=r.f[1], square=r.f.length===3
  const steps=[
    ['把时间变成分数',`x = (${pick+5} − 15) ÷ 5 = ${feature}`,`z = b + w·x${square?' + v·x²':''} ≈ ${fmt(r.z)}`,'把 15 分钟设为原点，每 5 分钟算一格。偏置决定原点的分数，斜率决定每格分数的变化。'+(square?'二次项让曲线可以先升后降。':'')],
    ['把分数压到 0 和 1 之间',`p = 1 / (1 + exp(−z)) ≈ ${fmt(r.p)}`,`${pct(r.p)} ${r.p>=cutoff?'≥':'<'} ${pct(cutoff)}，判为 ${Number(r.p>=cutoff)}`,'这条 S 形函数叫 Sigmoid。分数为 0 时概率是 50%。调阈值只影响最后一次比较。'],
    ['为什么猜得越自信，猜错时罚得越重？',`本次损失 = −ln(${r.label?'p':'1 − p'}) ≈ ${fmt(r.cost)}`,`平均交叉熵 ≈ ${fmt(frame.loss)}`,'取模型分给真实类别的概率，再取负对数。这个概率越接近 0，损失越大。Python 使用等价的稳定写法。'],
    ['所有样本一起决定更新',`∂L/∂w = 平均[(p − y) x] ≈ ${fmt(frame.grad[1])}`,`新 w ≈ ${fmt(frame.w[1])} − ${eta} × (${fmt(frame.grad[1])}) ≈ ${fmt(next.w[1])}`,'学习率决定每一步走多远。每个参数都用更新前的预测计算梯度，再同时更新。']
  ]
  const [title,a,b,words]=steps[explanation]
  $('reason').innerHTML=`<h3>${title}</h3><p>${words}</p><div>${a}<br>${b}</div>`
  renderPhases(['算分数','判类别','算损失','调参数'],explanation)
  source=makePython(draft || weights,draft?0:epoch)
  renderPython(source,[[9,10,11,17,18],[19,20,31],[21,24],[22,23,24,35,36]][explanation])
  $('variables').innerHTML=[['minutes',pick+5],['x',feature],['w',frame.w.map(fmt).join(', ')],['z',fmt(r.z)],['p',fmt(r.p)],['threshold',cutoff],['loss',fmt(frame.loss)],['grad',frame.grad.map(fmt).join(', ')],['next_w',next.w.map(fmt).join(', ')]].map(([a,b])=>`<div><b>${a}</b><span>${b}</span></div>`).join('')
}

function render() {
  const frame=draft?evaluate(y,draft):historyFrames[epoch]
  const next=evaluate(y,update(frame,eta))
  const r=frame.rows[pick]
  const preview=$('preview').checked && !draft
  const classes=scene===2?['不合适','刚好']:['没焦','烤焦']
  const prediction=Number(r.p>=cutoff)
  const {fp,fn,correct}=confusion(frame.rows,cutoff)
  const match=prediction===r.label
  $('question').textContent=scene===2?'什么时候烤得刚刚好？':'烤得越久，越容易焦吗？'
  $('yes').textContent='● '+classes[1]+' (1)'
  $('no').textContent='● '+classes[0]+' (0)'
  $('cutLabel').textContent=pct(cutoff)
  $('counts').innerHTML=`<b>判对 ${correct} / 21</b><span>误报 ${fp} · 漏报 ${fn}</span><span>红圈标出错判</span>`
  $('diagnosis').textContent=`${pick+5} 分钟，${match?'判对了':'判错了'}`
  $('inspect').value=pick
  $('probability').innerHTML=`<div>${classes[1]}概率<strong>${pct(r.p)}</strong></div><div>预测<strong>${classes[prediction]}</strong></div><div>真实<strong>${classes[r.label]}</strong></div>`
  $('decision').textContent=`蓝线${prediction?'达到或超过':'低于'} ${pct(cutoff)} 的阈值，判为“${classes[prediction]}”。`+
    (preview?`绿虚线预览下一步，概率将变为 ${pct(next.rows[pick].p)}。`:epoch && !draft ?
      `灰虚线是上一步的预测，当时这里是 ${pct(historyFrames[epoch-1].rows[pick].p)}。`:'点图换样本，拖动阈值看判定变化。')
  $('flip').disabled=r.p<.1 || r.p>=.9
  $('flip').textContent=$('flip').disabled?'概率超出可改判范围，试试别的点':'只改阈值，试着改判'
  $('risk').textContent=`误报是把“${classes[0]}”判成“${classes[1]}”，漏报则相反。阈值不参与训练。`
  $('loss').textContent=fmt(frame.loss)
  $('lossChart').hidden=!!draft
  $('advice').textContent=draft?`原曲线损失 ${fmt(historyFrames[epoch].loss)}，调整后 ${fmt(frame.loss)}。改变参数，试试能否让它更低。` :
    scene===2 && frame.w.length===2?'一条单调曲线很难让中间高、两头低。试试加入时间的平方，让曲线可以弯回来。':
    epoch===0?'点「学一步」，看蓝线如何变化。灰色虚线是后续训练的损失。':
    epoch===STEPS?`30 步后，平均损失从 ${fmt(historyFrames[0].loss)} 变为 ${fmt(frame.loss)}。判对数只看过没过阈值，损失还看概率。`:
    `上一步损失 ${fmt(historyFrames[epoch-1].loss)}，现在 ${fmt(frame.loss)}。虚线预示后续训练，曲线越低越好。`
  $('expand').hidden=scene!==2 || !!draft
  $('expand').textContent=frame.w.length===2?'加上 x²，重跑相同步数':'去掉 x²，重跑相同步数'
  $('undo').disabled=!epoch
  $('stepOnce').disabled=epoch===STEPS
  $('run').textContent=timer?'暂停':epoch===STEPS?'重新训练':'连续训练'
  $('epoch').textContent=`第 ${epoch} / 30 步`
  $('direction').textContent=`如果再学一步，${pick+5} 分钟的概率将从 ${pct(r.p)} 变为 ${pct(next.rows[pick].p)}。`+
    (frame.w.length===2 && frame.w[1]<0 && scene!==2?'目前越烤越不容易焦，模型把趋势猜反了。':'')
  $('history').value=epoch
  $('mode').textContent=draft?'返回训练':'手动调曲线'
  $('manual').hidden=!draft
  $('trainingBox').hidden=!!draft
  $('scene').disabled=!!draft
  $('eta').disabled=!!draft
  if (draft) draft.forEach((w,i)=>$('parameter'+i).textContent=fmt(w))
  drawCurve(frame,next,preview)
  drawLoss(frame)
  drawForces(frame,next)
  formulas(frame,next)
}
function pause() {
  clearTimeout(timer)
  timer=null
}
function seek(n,auto=false) {
  pause()
  epoch=Math.max(0,Math.min(STEPS,n))
  if(auto && epoch<STEPS) timer=setTimeout(()=>seek(epoch+1,true),580)
  render()
}
function trainAt(n) {
  eta=Number($('eta').value)
  historyFrames=learn(y,weights,eta)
  seek(n)
}
function restart() {
  scene=$('scene').selectedIndex
  y=outcomes[scene]
  pick=scene===2?10:13
  weights=initial.slice()
  draft=null
  cutoff=.5
  $('cutoff').value=50
  $('preview').checked=false
  explanation=1
  trainAt(0)
}
function threshold(value) {
  pause()
  cutoff=value/100
  $('cutoff').value=value
  explanation=1
  render()
}
function selectMinute(i) {
  pause()
  pick=Math.max(0,Math.min(20,i))
  render()
}
$('inspect').innerHTML=outcomes[0].map((_,i)=>`<option value="${i}">${i+5} 分钟</option>`).join('')
$('inspect').onchange=event=>selectMinute(Number(event.target.value))
$('pushes').onclick=event=>{
  const point=new DOMPoint(event.clientX,event.clientY).matrixTransform($('pushes').getScreenCTM().inverse())
  selectMinute(Math.floor(point.x/40))
}
$('curve').onclick=event=>{
  const p=new DOMPoint(event.clientX,event.clientY).matrixTransform($('curve').getScreenCTM().inverse())
  selectMinute(Math.round((p.x-53)/28.5))
}
$('curve').onkeydown=event=>{
  if (!['ArrowLeft','ArrowRight'].includes(event.key)) return
  event.preventDefault()
  selectMinute(pick+(event.key==='ArrowLeft'?-1:1))
}
$('undo').onclick=()=>seek(epoch-1)
$('stepOnce').onclick=()=>seek(epoch+1)
$('run').onclick=()=>timer?seek(epoch):seek(epoch===STEPS?0:epoch+1,true)
$('history').oninput=event=>seek(Number(event.target.value))
$('cutoff').oninput=event=>threshold(Number(event.target.value))
$('half').onclick=()=>threshold(50)
$('flip').onclick=()=>{
  const p=(draft?evaluate(y,draft):historyFrames[epoch]).rows[pick].p
  const options=Array.from({length:17},(_,i)=>10+i*5).filter(t=>(p>=t/100)!==(p>=cutoff))
  if(options.length) threshold(p>=cutoff?options[0]:options.at(-1))
}
$('eta').onchange=()=>trainAt(epoch)
$('scene').onchange=$('reset').onclick=restart
$('preview').onchange=render
$('expand').onclick=()=>{
  weights=weights.length===2?[...weights,0]:weights.slice(0,2)
  trainAt(epoch)
}
$('mode').onclick=()=>{
  pause()
  if (draft) draft=null
  else {
    draft=historyFrames[epoch].w.slice()
    $('weights').innerHTML=draft.map((v,j)=>`<label>${terms[j]}<input type="range" min="${Math.min(-6,Math.floor(v))}" max="${Math.max(6,Math.ceil(v))}" step="0.01" value="${v}" data-param="${j}"><b id="parameter${j}"></b></label>`).join('')
  }
  render()
}
$('weights').oninput=event=>{
  draft[Number(event.target.dataset.param)]=Number(event.target.value)
  render()
}
$('cancelEdit').onclick=$('mode').onclick
$('applyEdit').onclick=()=>{
  weights=draft.slice()
  draft=null
  trainAt(0)
}
$('phases').onclick=event=>{
  const button=event.target.closest('[data-step]')
  if (!button) return
  explanation=Number(button.dataset.step)
  render()
  if(!event.detail) $('phases').querySelector('[aria-current]').focus()
}
bindCodePanel(()=>source)
restart()
