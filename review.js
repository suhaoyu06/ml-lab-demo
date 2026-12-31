// 只有 #review 邀请页能开始测试。每次测试一个临时编号，用于合并重复的回执。
const reviewFormat=(()=>{
  const names={
    linear:'一元回归', multiple:'多元回归', ridge:'岭回归', logistic:'逻辑回归',
    knn:'KNN 分类', knnr:'KNN 回归', tree:'CART', id3:'ID3', c45:'C4.5',
    svm:'硬间隔 SVM', softsvm:'软间隔 SVM', ksvm:'核 SVM', nb:'朴素贝叶斯',
    forest:'随机森林', ada:'AdaBoost', gbdt:'GBDT', xgboost:'XGBoost',
    pca:'PCA', lda:'二类 LDA', mlda:'多类 LDA', nca:'NCA',
    index:'K-Means', dbscan:'DBSCAN', gmm:'GMM', bp:'MLP', cnn:'CNN', rnn:'RNN', lstm:'LSTM'
  }
  const groups={multiple:'linear',ridge:'linear',knnr:'knn',id3:'tree',c45:'tree',softsvm:'svm',
    ksvm:'svm',ada:'gbdt',xgboost:'gbdt',mlda:'lda',lstm:'rnn'}
  const topic=id=>groups[id]||id
  const ratings=['未评价','还没懂','有点感觉','能讲出来']
  const encode=({key,labs})=>'ML1/'+key+'/'+Object.keys(labs).map(id=>id+':'+labs[id].join('')).join(',')
  function parse(text){
    if(typeof text!=='string'||text.length>420||!/^ML1\/[a-f0-9]{12}\/[a-z0-9,:]*$/.test(text))return
    const [,key,list]=text.split('/'), labs={}
    for(const entry of list?list.split(','):[]){
      const match=/^([a-z0-9]+):([012])([0-3])$/.exec(entry)
      if(!match||!Object.hasOwn(names,match[1])||Object.hasOwn(labs,match[1]))return
      labs[match[1]]=[+match[2],+match[3]]
    }
    return {key,labs}
  }
  return {names,topic,ratings,encode,parse}
})()

function runReview(){
  const home=document.body.classList.contains('catalog')
  const id=home?null:labScene.id
  const {names,ratings,parse,encode}=reviewFormat
  const key='ml-lab:review'
  const read=()=>{try{return parse(sessionStorage.getItem(key))}catch{}}
  if(!home&&!read()){
    // 可能从浏览器历史回到开始测试之前打开的实验。
    const resume=e=>{
      if(!e.persisted||!read())return
      removeEventListener('pageshow',resume)
      runReview()
    }
    addEventListener('pageshow',resume)
    return
  }
  const bar=document.createElement('div')
  bar.className='review-bar'
  bar.innerHTML='<div class="wrap"><span>体验测试中</span><button>反馈与回执 →</button></div>'
  const dialog=document.createElement('dialog')
  dialog.id='reviewDialog'
  dialog.setAttribute('aria-labelledby','reviewTitle')
  const dismiss=()=>{
    dialog.close()
    if(home&&location.hash==='#review')history.replaceState(null,'',location.href.split('#')[0])
    dialog.replaceChildren()
  }
  function save(report){
    try{sessionStorage.setItem(key,encode(report));return true}
    catch{
      dialog.innerHTML='<h2 id="reviewTitle">无法临时保存</h2><p>当前浏览器限制了本地存储。关闭后仍可自由体验所有实验。</p><button>关闭</button>'
      dialog.querySelector('button').onclick=dismiss
      if(!dialog.open)dialog.showModal()
      return false
    }
  }
  function sync(){
    const report=read()
    if(report){
      if(id&&!report.labs[id]){
        report.labs[id]=[0,0]
        if(!save(report))return
      }
      document.querySelector('header').after(bar)
    }else bar.remove()
  }
  function open(){
    const report=read()
    if(!dialog.isConnected)document.body.append(dialog)
    if(!report){
      dialog.innerHTML=`<h2 id="reviewTitle">一起试试 ML Lab？</h2>
        <p>随便挑感兴趣的实验。结束时，点「反馈与回执」，把回执复制给邀请你的人。</p>
        <p>同意后只在本标签页暂存实验名称、动手次数（最多两次）、自评和随机编号。不会自动上传，随时可以清除。</p>
        <div><button>直接逛逛</button><button id="joinReview">开始体验</button></div>`
      $('joinReview').onclick=()=>{
        const bytes=crypto.getRandomValues(new Uint8Array(6))
        if(!save({key:Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join(''),labs:{}}))return
        dismiss()
        sync()
      }
    }else{
      const totals=Object.values(report.labs)
      dialog.innerHTML=`<h2 id="reviewTitle">本次体验</h2>
        <p>打开 ${totals.length} 个实验，动手试过 ${totals.filter(([n])=>n).length} 个。</p>
        ${id?`<b>${names[id]} · 现在能说出它的原理吗？</b>
        <div class="review-ratings">${ratings.slice(1).map((r,i)=>'<button data-rating="'+(i+1)+'">'+r+'</button>').join('')}</div>`:''}
        <p>${id?'评价可跳过。':''}请把回执发给邀请你的人，重复发送以最后一份为准。</p>
        <input id="reviewCode" readonly aria-label="本次体验回执">
        <div><button>继续逛</button><button id="copyReview">复制回执</button></div>
        <span role="status"></span><button id="leaveReview">清除记录并退出测试</button>`
      const code=$('reviewCode'), status=dialog.querySelector('[role=status]')
      const update=()=>{
        for(const btn of dialog.querySelectorAll('[data-rating]')){
          const value=+btn.dataset.rating
          btn.setAttribute('aria-pressed',String(report.labs[id][1]===value))
          btn.onclick=()=>{
            report.labs[id][1]=report.labs[id][1]===value?0:value
            if(save(report))update()
          }
        }
        code.value=encode(report)
        status.textContent=''
      }
      update()
      code.onclick=()=>code.select()
      $('copyReview').onclick=async()=>{
        try{await navigator.clipboard.writeText(code.value);status.textContent='回执已复制，可以发给邀请你的人了'}
        catch{code.focus();code.select();status.textContent='请复制上方选中的回执'}
      }
      $('leaveReview').onclick=()=>{
        sessionStorage.removeItem(key)
        dismiss();sync()
      }
    }
    dialog.querySelector('div:not(.review-ratings)>button').onclick=dismiss
    dialog.showModal()
  }
  bar.querySelector('button').onclick=open
  dialog.oncancel=dismiss
  const invite=()=>{if(home&&location.hash==='#review'&&!dialog.open)open()}
  addEventListener('pageshow',sync)
  if(home)addEventListener('hashchange',invite)
  sync();invite()
  if(!id)return

  // 仅统计主动改变参数、输入或切分。播放、进度条、重置、选中样本均不计。
  function count(){
    const report=read()
    if(!report?.labs[id]||report.labs[id][0]>=2)return
    report.labs[id][0]++
    save(report)
  }
  function state(){
    if(window.playerScene)return playerScene.read().filter((_,i)=>i!==1)
    if(id==='knn')return !$('swapLab').hidden?swapBoard.active():[query,k,samples]
    if(id==='index'&&challenge)return game.C
    if(id==='lda'||id==='pca')return [angle,data]
    return labScene.read()
  }
  function listen(){
    const click='.options button,[data-k],#testK,#swapField button,#shuffle,#boardB,[data-at],#regen,#init,'+
      '#solve,#center,#thin,#ablate,#means,#optimal,#random,#original,#axis,#best,#accept,'+
      '#flip,#expand,#applyEdit,#nextTree,#prevTree,[data-round],#compare'+(id==='pca'?',#tip':'')
    const change='#scene,#data,#k,#metric,#rate,#depth,#trees,#cutRange,#eta,#cutoff,#weights input,#adjust,#shift'
    const pad=id==='knn'?'#map':id==='index'?'#plot':'#plane'
    const gestures=new Map()
    function watch(start,end,selector,match=()=>true){
      addEventListener(start,e=>{
        if(e.isTrusted&&e.target.closest(selector)&&match(e)&&read())gestures.set(start,JSON.stringify(state()))
      },true)
      addEventListener(end,e=>{
        if(!e.isTrusted||!gestures.has(start))return
        const before=gestures.get(start)
        gestures.delete(start)
        if(before!==JSON.stringify(state()))count()
      })
    }
    watch('click','click',click+(id==='index'?',#plot':''),e=>!e.target.closest('#plot')||id!=='index'||challenge)
    if(['knn','index','pca','lda','linear'].includes(id))watch('pointerdown','pointerup',pad,e=>
      id==='index'?challenge:id==='linear'?e.target.closest('[data-pull]'):true)
    if(id==='knn'||id==='linear')watch('keydown','keyup',pad,e=>!e.repeat&&/^(Arrow|Home|End)/.test(e.key))
    addEventListener('pointercancel',()=>gestures.delete('pointerdown'))
    addEventListener('change',e=>{if(e.isTrusted&&e.target.matches(change))count()})
  }
  if(read())listen()
}
if(typeof document!=='undefined'&&!document.body.hasAttribute('data-report'))runReview()
