// CART 分类树。每个节点只尝试该区域内相邻特征值的中点。
const features=['x','y']
let data, decisions, axis, index, selected, root, active, trial, best
function counts(group) {
  const n=group.reduce((s,p)=>s+p[2],0)
  return [group.length-n,n]
}
function gini(group) {
  const [a,b]=counts(group)
  return 2*a*b/group.length**2
}
function split(group,j,t) {
  const left=group.filter(p=>p[j]<=t), right=group.filter(p=>p[j]>t)
  const loss=(left.length*gini(left)+right.length*gini(right))/group.length
  return {j,t,left,right,loss,gain:gini(group)-loss}
}
function candidates(group) {
  return [0,1].flatMap(j=>{
    const values=[...new Set(group.map(p=>p[j]))].sort((a,b)=>a-b)
    return values.slice(1).map((v,i)=>split(group,j,(values[i]+v)/2))
  })
}
function node(group,box,name) {
  const [a,b]=counts(group)
  return {group,box,name,pred:Number(b>a),options:name.length<4 && a*b ? candidates(group):[]}
}
function grow(cuts) {
  const tree=node(data,[0,0,6,4],'R')
  const queue=[tree]
  for(const [j,t] of cuts) {
    const parent=queue.shift()
    const {left,right}=split(parent.group,j,t)
    const a=parent.box.slice(), b=parent.box.slice()
    a[j+2]=b[j]=t
    parent.rule=features[j]+'≤'+t
    parent.axis=j
    parent.cut=t
    parent.children=[node(left,a,parent.name+'L'),node(right,b,parent.name+'R')]
    for(const child of parent.children) if(child.options.some(o=>o.gain>1e-12)) queue.push(child)
  }
  return {tree,next:queue[0]}
}
const pos=([x,y])=>[40+90*x,380-90*y]
function cutLine(box,j,t,preview) {
  const a=box.slice(0,2), b=box.slice(2)
  a[j]=b[j]=t
  return line(pos(a),pos(b),preview?purple:ink,preview?4:2,preview?'8 4':'')
}
function drawTree() {
  let map='', edges='', nodes='', correct=0, treeHeight=0
  function walk(n,x,span,level) {
    const y=24+level*57
    treeHeight=Math.max(treeHeight,y+24)
    const here=n===active, hit=n.group.includes(data[selected])
    const color=here?purple:hit?ink:'#bdcce6'
    if(n.children) {
      n.children.forEach((child,i)=>{
        const nextX=x+(i?1:-1)*span
        edges+=line([x,y],[nextX,y+57],child.group.includes(data[selected])?ink:'#b8c6de',2)
        walk(child,nextX,span/2,level+1)
      })
      map+=cutLine(n.box,n.axis,n.cut,false)
    } else {
      const [a,b,c,d]=n.box
      const [sx,sy]=pos([a,d])
      map+=`<rect x="${sx}" y="${sy}" width="${90*(c-a)}" height="${90*(d-b)}" fill="${fills[n.pred]}"/>`
      if(here) map+=`<rect x="${sx+2}" y="${sy+2}" width="${90*(c-a)-4}" height="${90*(d-b)-4}" fill="none" stroke="${purple}" stroke-width="3"/>`
      correct+=n.group.filter(p=>p[2]===n.pred).length
    }
    const w=level===3?54:80
    const [a,b]=counts(n.group)
    nodes+=`<g data-idx="${data.indexOf(n.group[0])}"><rect x="${x-w/2}" y="${y-19}" width="${w}" height="38" rx="7" fill="${here?'#f3eaff':n.rule?'#f2f6fa':fills[n.pred]}" stroke="${color}" stroke-width="${here||hit?2.6:1.2}"/>`+
      caption([x,y-3],n.rule || labels[n.pred]+'类',here?purple:n.rule?ink:colors[n.pred],13)+
      caption([x,y+12],a+' : '+b,muted,12)+'</g>'
  }
  walk(root,240,120,0)
  for(let i=1;i<=6;i++) map+=caption([pos([i-.5,0])[0],397],i-.5,muted,13)
  for(let j=0;j<4;j++) map+=caption([20,pos([0,j+.5])[1]+5],j+.5,muted,13)
  if(trial) map+=cutLine(active.box,trial.j,trial.t,true)
  data.forEach((p,i)=>{map+=point(pos(p),p[2],i,i===selected,11)})
  $('plane').innerHTML=map+caption([600,395],'x')+caption([18,18],'y')
  $('detail').innerHTML=chart(edges+nodes,treeHeight)+
    '已确认的树 · 左边是“是”，右边是“否”。数字表示蓝点数 : 橙点数。'
  return correct
}
function treePython() {
  const cuts=JSON.stringify(decisions)
  return `# 区域按从上到下、从左到右的顺序展开
data = ${JSON.stringify(data)}
cuts = ${cuts}

def gini(rows):
    p = sum(r[2] for r in rows) / len(rows)
    return 2 * p * (1 - p)

def test(rows, j, t):
    a = [r for r in rows if r[j] <= t]
    b = [r for r in rows if r[j] > t]
    loss = (len(a)*gini(a) + len(b)*gini(b)) / len(rows)
    return gini(rows)-loss, a, b

def options(rows):
    for j in range(2):
        v = sorted(set(r[j] for r in rows))
        for a,b in zip(v,v[1:]):
            t = (a+b)/2
            yield j,t,test(rows,j,t)[0]

queue, leaves = [(data,0)], []
for j,t in cuts:
    rows,d = queue.pop(0)
    gain,a,b = test(rows,j,t)
    for child in (a,b):
        choices = list(options(child))
        if d < 2 and any(s[2]>1e-12 for s in choices):
            queue.append((child,d+1))
        else:
            leaves.append(child)

correct = 0
for rows in leaves + [r for r,d in queue]:
    orange = sum(r[2] for r in rows)
    correct += max(orange,len(rows)-orange)
print('correct', correct)
if queue:
    rows = queue[0][0]
    print('best', max(options(rows), key=lambda s: round(s[2],12)))
    print('preview', test(rows, ${trial?.j??0}, ${trial?.t??0})[0])`
}
function render() {
  const score=drawTree()
  $('key').textContent=active?'紫框内试切 · 底色为当前预测':'底色为叶子的多数类'
  $('accept').disabled=$('axis').disabled=$('best').disabled=!active
  $('undo').disabled=!decisions.length
  $('demo').disabled=!active
  $('tip').textContent=active?'查看另一侧样本':'查看下一个样本'
  let n=root, path=[]
  while(n.children) {
    const yes=n.children[0].group.includes(data[selected])
    path.push(n.rule+(yes?' 是':' 否'))
    n=n.children[yes?0:1]
  }
  const s=data[selected]
  $('focus').textContent=`点 (${s[0]}, ${s[1]}) · ${path.length?path.join(' → ')+' → ':''}判为${labels[n.pred]}类，实际${labels[s[2]]}类。点击图中样本查看路径。`
  if (active) {
    const {left,right,loss,gain,t,j}=trial
    slider(0,active.options.filter(o=>o.j===axis).length-1,index,features[j]+' ≤ '+t)
    $('axis').disabled=!active.options.some(o=>o.j!==axis)
    $('axis').textContent=axis?'改用 x':'改用 y'
    $('accept').disabled=gain<=1e-12
    const optimal=Math.abs(gain-best.gain)<1e-12
    const desc=g=>`蓝 ${counts(g)[0]}、橙 ${counts(g)[1]}`
    explain(optimal?'这刀让两组尽可能纯':gain<1e-12?'这刀没有改善分组':'试试把两种颜色分得更开',
      `紫色虚线还没生效。${j?'下':'左'}侧${desc(left)}，${j?'上':'右'}侧${desc(right)}。${optimal?'确认后，树会多出两个分支。':'试着拖动滑块或换个方向。'}`,
      '混杂度 Gini = 2 × 蓝色比例 × 橙色比例',
      `${fmt(gini(active.group))} − (${left.length} × ${fmt(gini(left))} + ${right.length} × ${fmt(gini(right))}) / ${active.group.length} ≈ ${fmt(gain)}`,
      '只有一种颜色时混杂度为 0，两色各半为 0.5。按样本数加权后，选下降最多的切口。这个实验只允许确认有改善的切分，手动选的切口可以和最佳切口不同。')
    stats([['当前混杂度',fmt(gini(active.group))],['试切后',fmt(loss)],['减少',fmt(gain)]])
    const gap=460/active.options.length
    const bars=active.options.map((o,i)=>{
      const h=50*o.gain/best.gain
      const left=10+i*gap
      const color=o===trial?purple:Math.abs(o.gain-best.gain)<1e-12?green:'#9caecc'
      return `<g data-cut="${i}" style="cursor:pointer">
        <rect x="${left}" width="${gap}" height="85" fill="${o===trial?'#f2ebff':'transparent'}"/>
        <rect x="${left+6}" y="${57-h}" width="${gap-12}" height="${Math.max(1,h)}" rx="3" fill="${color}"/>
        ${caption([left+gap/2,77],features[o.j]+'≤'+o.t,ink,14)}</g>`
    }).join('')
    $('detail').innerHTML+='<p>点击柱子试切。减少的混杂度越多，柱子越高。</p>'+chart(bars,87)
  } else {
    slider(0,0,0,'已完成')
    explain('分区就是这棵树的答案',score===data.length?'每个区域只剩一种颜色。换一个点，顺着树走一遍。':'有的区域仍然混杂。到达最大深度 3，或没有能降低混杂度的单次切分，就在这里按多数票决定。',
      '每个叶子预测样本更多的类别',`训练集判对 ${score} / ${data.length}`,'同票时选蓝类。这棵树的每一刀都只作用于自己的区域。撤回后可以尝试另一种分法。')
    stats([['切分次数',decisions.length],['叶子数',decisions.length+1],['判对',score+'/'+data.length]])
  }
  compareCode(treePython(),active?['loss =','return gini','print(\'preview']:['correct +='],[['cuts',decisions.length],['correct',score],['当前区域',active?.name??'完成'],['试切增益',trial?fmt(trial.gain):'—']])
}
function choose(o) {
  trial=o
  if(o) {
    axis=o.j
    index=active.options.filter(p=>p.j===axis).indexOf(o)
  }
  render()
}
function rebuild() {
  const result=grow(decisions)
  root=result.tree
  active=result.next
  best=active?.options.reduce((a,b)=>b.gain>a.gain+1e-12?b:a)
  choose(active?.options[0])
}
function reset() {
  const patterns=[
    ['000011','000011','001111','001111'],
    ['000111','000111','110000','111000'],
    ['000011','010011','001111','001111']
  ]
  data=patterns[$('scene').selectedIndex].flatMap((row,y)=>Array.from(row,(c,x)=>[x+.5,y+.5,Number(c)]))
  decisions=[]
  selected=8
  rebuild()
}
function confirmSplit() {
  decisions.push([trial.j,trial.t])
  rebuild()
}
on('axis',()=>choose(active.options.find(p=>p.j!==axis)))
on('best',()=>choose(best))
on('accept',confirmSplit)
on('undo',()=>{decisions.pop();rebuild()})
on('tip',()=>{
  selected=trial?data.indexOf((trial.left.includes(data[selected])?trial.right:trial.left)[0]):(selected+1)%data.length
  render()
})
for (const id of ['plane','detail']) on(id,e=>{
  const cut=e.target.closest('[data-cut]')
  if(cut) return choose(active.options[Number(cut.dataset.cut)])
  const target=e.target.closest('[data-idx]')
  if(target) {selected=Number(target.dataset.idx);render()}
})
$('demo').onclick=()=>playDemo(()=>{
  if(trial===best) confirmSplit()
  else choose(best)
  return !!active
},1450)
start(reset,i=>choose(active.options.filter(o=>o.j===axis)[i]),'换一个点')
