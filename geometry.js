// 几何实验只共用绘图、播放与代码面板。绘图坐标的横纵比例保持相同。
const ink='#14233e', muted='#596e90', purple='#7641cb', green='#007d71'
const colors=['#265ad8','#c75214'], fills=['#e6efff','#ffeddb']
const labels=['蓝','橙']
const fmt=(v,d=3)=>String(Number(v.toFixed(d)))
const percent=v=>fmt(100*v,1)+'%'
const average=a=>a.reduce((s,x)=>s+x,0)/a.length
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
const radians=angle=>angle*Math.PI/180
const degrees=angle=>angle*180/Math.PI
const unit=a=>[Math.cos(radians(a)), Math.sin(radians(a))]
const dot=([a,b],[x,y])=>a*x+b*y
const norm=([x,y])=>Math.hypot(x,y)
const minus=([x,y],[u,v])=>[x-u,y-v]
const mul=([x,y],k)=>[k*x,k*y]
const plus=([x,y],[u,v])=>[x+u,y+v]
const rotate=([x,y])=>[-y,x]
const xy=([x,y],scale=55)=>[310+scale*x,200-scale*y]
const pointsOf=(blue,orange)=>[...blue.map(p=>[...p,0]),...orange.map(p=>[...p,1])]
const line=([x,y],[a,b],stroke=ink,width=2,dash='')=>
  `<path d="M${x} ${y}L${a} ${b}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-dasharray="${dash}"/>`
const circle=([x,y],r,fill,stroke='none',width=2)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`
const caption=([x,y],value,color=ink,size=15,anchor='middle')=>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="650" text-anchor="${anchor}">${value}</text>`
function point(pos,c,i,selected=false,r=8) {
  const color=colors[c]
  const shape=c ? `<path d="M0 ${ -r-2}L${r+1} ${r-1}H${-r-1}Z" fill="${color}" stroke="white" stroke-width="1.6"/>` : circle([0,0],r,color,'white',1.6)
  return `<g transform="translate(${pos})" data-idx="${i}"><title>#${i+1} · ${labels[c]}类</title>
    ${selected?circle([0,0],r+5,'white',ink,2.5):''}${shape}${circle([0,0],13,'transparent')}</g>`
}
function grid(scale=55) {
  let svg='<rect width="620" height="400" fill="#f5f8fd"/>'
  for(let j=-6;j<=6;j++) {
    svg+=line([310+j*scale,0],[310+j*scale,400],j?'#e0e8f3':'#c3d0df',1)
    svg+=line([0,200+j*scale],[620,200+j*scale],j?'#e0e8f3':'#c3d0df',1)
  }
  return svg
}
function chart(markup,h=180) {
  return `<svg viewBox="0 0 480 ${h}" class="mini">${markup}</svg>`
}
function stats(entries) {
  $('metrics').innerHTML=entries.map(([name,value])=>`<div>${name}<strong>${value}</strong></div>`).join('')
}
function slider(lo,hi,value,text) {
  const el=$('adjust')
  el.min=lo
  el.max=hi
  el.value=value
  el.disabled=lo===hi
  $('amount').textContent=text
}
function explain(title,body,formula,calc,note) {
  $('headline').textContent=title
  $('message').textContent=body
  $('formula').innerHTML=`<div>${formula}<br><b>${calc}</b></div><p>${note}</p>`
}
let python='', clockId=null
function compareCode(code,focus,variables) {
  python=code
  const lines=code.split('\n').map((s,i)=>focus.some(part=>s.trim().startsWith(part))?i+1:0).filter(Boolean)
  renderPython(code,lines)
  $('variables').innerHTML=variables.map(([name,val])=>`<div><b>${name}</b><span>${val}</span></div>`).join('')
}
function stopDemo() {
  clearTimeout(clockId)
  clockId=null
  $('demo').textContent='播放演示'
}
function playDemo(tick,delay) {
  if(clockId!==null) return stopDemo()
  $('demo').textContent='暂停'
  function advance() {
    if (tick()) clockId=setTimeout(advance,delay)
    else stopDemo()
  }
  advance()
}
function on(id,action,type='onclick') {
  $(id)[type]=event=>{stopDemo();action(event)}
}
function locate(event) {
  const p=new DOMPoint(event.clientX,event.clientY).matrixTransform($('plane').getScreenCTM().inverse())
  return [p.x,p.y]
}
function start(reset,adjust,tooltip) {
  on('scene',reset,'onchange')
  on('mode',reset)
  on('adjust',e=>adjust(Number(e.target.value)),'oninput')
  $('tip').textContent=tooltip
  bindCodePanel(()=>python)
  reset()
}
