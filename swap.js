// 数组按距离排位置，值是样本编号。与主实验共用距离排序和多数投票。
const swapBoard=(()=>{
  const points=[[-43,24],[41,-47],[-41,-58],[30,74],[90,6],[-98,-83],[99,-84],[-98,88],[99,91]]
  const labels=[0,1,1,1,1,0,0,1,0]
  const start=labels.map((_,i)=>i)
  const field=$('swapField')
  let level=0, moves=[start], selected=null, hint=false, layout=0
  const active=()=>moves.at(-1)
  const samplesFor=a=>a.map((id,i)=>[...points[i],labels[id]])
  const result=a=>{
    const sorted=ordered(samplesFor(a),[0,0],false)
    return {near:vote(sorted,1).winner,blue:vote(sorted,5).counts[0]}
  }
  const won=()=>level ? result(active()).blue>=3 :
    result(active()).near===1 && result(active()).blue===1
  const tiles=start.map(id=>{
    const b=document.createElement('button')
    b.className=labels[id]?'one':'zero'
    b.onclick=()=>{
      if(won() || (level && id===active()[0]))return
      hint=false
      if(selected===id)selected=null
      else if(selected===null)selected=id
      else{
        const a=active().slice()
        a[a.indexOf(id)]=selected
        a[active().indexOf(selected)]=id
        moves.push(a)
        selected=null
        if(won())$('swapNext').hidden=false
      }
      draw()
    }
    field.append(b)
    return b
  })
  function note(blue,win){
    if(win)return level?'最近的点仍是橙色，但蓝色拿到了多数票。K = 5 看的是这五个邻居的共同决定。':
      '最近的点变成了橙色，但五票仍是 1 蓝 4 橙。每个入选的邻居都有一票，远近不改变票的分量。'
    if(hint)return level?'用圈外的蓝点替换圈里的橙点。每交换一次，蓝色最多多一票。':
      blue===1?'试试交换圈里离 Q 最近的点和另一个异色点。':'先让圈内回到 1 蓝 4 橙，再看最近的是谁。'
    if(selected!==null)return '已选中'+names[labels[selected]]+'样本。再点一个点交换，点自己取消。'
    if(moves.length===1)return level?'最近的橙点已锁定。你最少需要交换几次，才能让蓝色赢得多数票？':'哪个邻居决定 K = 1 的结果？试着只改变这一票的颜色。'
    if(level)return `蓝色有 ${blue} 票，还差 ${3-blue} 票。注意，只有进入前五名才有投票权。`
    return blue!==1?'前五名的票数也变了。怎样才能保持 1 蓝 4 橙？':'最近的点还是蓝色。先找到离 Q 最近的那个点。'
  }
  function draw(){
    const a=active(), {near,blue}=result(a), win=won()
    $('swapLevel').textContent=level?'第二轮 · 改变多数票':'第一轮 · 改变最近邻'
    $('swapCount').textContent=`已交换 ${moves.length-1} 次`
    $('swapGoal').textContent=level?'让 K = 5 改判，最近的点不动':'让 K = 1 改判，K = 5 票数不变'
    tiles.forEach((b,id)=>{
      const rank=a.indexOf(id), [x,y]=points[rank]
      b.style.left=`calc(50% + ${layout&1?-x:x} * var(--unit))`
      b.style.top=`calc(50% + ${layout&2?-y:y} * var(--unit))`
      const locked=!!level&&rank===0
      b.disabled=win||locked
      b.classList.toggle('locked',locked)
      b.setAttribute('aria-pressed',String(id===selected))
      b.setAttribute('aria-label',`${names[labels[id]]}，距离第 ${rank+1} 名${locked?'，已锁定':''}`)
    })
    $('swapVotes').innerHTML=[1,5].map(k=>`<div><div class="ends">K = ${k}<b>${k===1?names[near]:'蓝 '+blue+' 票 · 橙 '+(5-blue)+' 票'}</b></div>${a.slice(0,k).map(id=>'<i class="'+tiles[id].classList[0]+'"></i>').join('')}</div>`).join('')
    $('swapNote').textContent=note(blue,win)
    $('swapNote').classList.toggle('solved',win)
    $('swapUndo').disabled=moves.length===1&&selected===null
    $('swapHelp').hidden=win
    $('swapHelp').textContent=hint?'收起提示':'提示'
    $('swapNext').hidden=!win
    $('swapNext').textContent=level?'换个方向再来':'反过来试试'
  }
  $('swapUndo').onclick=()=>{
    if(selected===null && moves.length>1)moves.pop()
    selected=null;hint=false;draw()
  }
  $('swapHelp').onclick=()=>{selected=null;hint=!hint;draw()}
  $('swapNext').onclick=()=>{
    if(!won())return
    if(level)layout=(layout+1)%4
    moves=[level?start:active()]
    level=1-level;hint=false;draw()
  }
  const boundary=$('mode').onclick
  function toggle(open){
    pause()
    document.body.classList.toggle('swapping',open)
    $('swapLab').hidden=!open
    $('mode').textContent=open?'返回实验':'边界挑战'
    if(open){
      draw()
      field.classList.add('ready')
      window.scrollTo(0,0)
      tiles.find(b=>!b.disabled)?.focus({preventScroll:true})
    }else{
      field.classList.remove('ready')
      $('swapOpen').focus({preventScroll:true})
    }
  }
  $('swapOpen').onclick=()=>toggle(true)
  $('mode').onclick=()=>!$('swapLab').hidden?toggle(false):boundary()
  if(location.hash==='#swap')toggle(true)
  return {result,won,active,level:()=>level}
})()
