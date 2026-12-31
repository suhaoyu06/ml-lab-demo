// 每个实验只引出一个新问题。不隐藏原入口，也不自动跳转。
const nextQuestion={
  linear:['multiple','多元回归','如果同时知道面积和另一个特征，直线会变成什么？'],
  multiple:['ridge','岭回归','两个特征几乎同步变化，怎么让系数更稳定？'],
  ridge:['linear','一元回归','只动一个最右边的点，直线另一端会怎么变？'],
  logistic:['svm','支持向量机','换个标准，能把分界线两边的空隙留多宽？'],
  knn:['nca','NCA','如果距离也能学，同类会更容易成为邻居吗？'],
  knnr:['linear','线性回归','把局部平均换成一条直线，预测还会突然跳变吗？'],
  tree:['forest','随机森林','每棵树看到的样本不同，最后听谁的？'],
  id3:['c45','C4.5','同一个瓜，换个评分标准会先问什么？'],
  c45:['tree','CART','每次只问一个是非题，分区会怎么变？'],
  svm:['softsvm','软间隔 SVM','如果允许个别样本越界，能换来更宽的间隔吗？'],
  softsvm:['ksvm','核 SVM','一类包着另一类，直线还能把它们分开吗？'],
  ksvm:['knn','K 近邻','只问周围几个点，也能画出弯曲的分界吗？'],
  nb:['logistic','逻辑回归','有了概率，改一下阈值能改变判断吗？'],
  forest:['gbdt','GBDT','如果下一棵树专门去修正前面留下的偏差呢？'],
  ada:['gbdt','GBDT','从关注分错的样本，换成学习还差多少，会怎样？'],
  gbdt:['xgboost','XGBoost','为什么有些叶子的修正要更保守？'],
  xgboost:['ada','AdaBoost','上次分错的点，下一轮能得到更多关注吗？'],
  pca:['lda','LDA','如果已经知道颜色，哪个方向最能分开两类？'],
  lda:['nca','NCA','把同类拉成近邻，能让最近邻分类更准吗？'],
  mlda:['pca','PCA','拿掉类别标签，只看点有多分散，应该往哪投？'],
  nca:['knn','K 近邻','换一种距离，同一个点会改判吗？'],
  index:['dbscan','DBSCAN','不指定中心，靠密集的邻居能把点连成几团？'],
  dbscan:['gmm','高斯混合','两个簇重叠时，能不能同时给出两边的概率？'],
  gmm:['index','K-Means','每个点只能选一个中心时，起点有多重要？'],
  bp:['cnn','CNN','换成一张图，网络怎么找到局部的横条和竖条？'],
  cnn:['rnn','RNN','如果输入按时间到来，怎么记住前面读到的值？'],
  rnn:['lstm','LSTM','如果能控制遗忘，之前的信号能多留几步？'],
  lstm:['rnn','RNN','去掉记忆门，过去的输入会怎样影响现在？']
}

;(()=>{
  const {id}=labScene
  const online=location.protocol==='https:'||location.protocol==='http:'
  // 只在同一标签页点「全部实验」时带回入口，普通首页和分享链接不受影响。
  document.querySelector('a.brand').addEventListener('click',e=>{
    if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return
    try{sessionStorage.setItem('ml-lab:return',location.pathname.split('/').pop())}catch{}
  })
  const linkFor=target=>(target==='index'&&document.querySelector('.brand').getAttribute('href')==='./'?'kmeans':target)+'.html'
  const [to,name,question]=nextQuestion[id]
  const related=document.createElement('a')
  related.className='next-question'
  related.href=linkFor(to)+(['forest','linear','dbscan','index'].includes(to)?'#try':'')
  related.innerHTML=`<span>${question}</span><b>试试 ${name} <span aria-hidden="true">→</span></b>`
  const main=document.querySelector('main')
  const bench=main.querySelector('.workbench')
  if(bench)bench.insertBefore(related,bench.querySelector(':scope > .calculation,:scope > .console'))
  else if(id==='knn')$('sweep').after(related)
  else if(id==='logistic')main.querySelector('.mechanics').before(related)
  else main.append(related)

  const btn=document.createElement('button')
  btn.id='shareScene'
  btn.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M5 12H4v9h16v-9h-1"/></svg>分享'
  btn.setAttribute('aria-label','分享当前实验')
  btn.setAttribute('aria-haspopup','dialog')
  document.querySelector('header nav').append(btn)
  const dialog=document.createElement('dialog')
  dialog.id='sceneDialog'
  dialog.setAttribute('aria-labelledby','sceneHeading')
  dialog.innerHTML=`<form method="dialog">
    <h2 id="sceneHeading">分享当前实验</h2>
    <p id="shareSummary"></p>
    <input readonly aria-label="实验链接" id="sceneURL">
    <div><button>关闭</button><button type="button" id="copyScene">复制链接</button></div>
    <span role="status" id="copyStatus"></span>
  </form>`
  document.body.append(dialog)
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
  btn.onclick=()=>{
    const url=online?new URL(location.href):new URL((id==='index'?'kmeans':id)+'.html','https://suhaoyu06.github.io/ml-lab-demo/')
    const puzzle=id==='knn'&&(game||!$('swapLab').hidden)||id==='index'&&challenge
    url.search=''
    url.hash=labScene.hash()
    $('sceneURL').value=url.href
    $('shareSummary').textContent=(puzzle?'对方从挑战起点开始，答案留给对方发现。':'对方会从你点击分享时的参数和步骤开始。')+(online?'':'链接指向 GitHub Pages 公开版。')
    $('copyStatus').textContent=''
    dialog.showModal()
    $('copyScene').focus()
  }
  $('sceneURL').onclick=()=>$('sceneURL').select()
  $('copyScene').onclick=async()=>{
    try{
      await navigator.clipboard.writeText($('sceneURL').value)
      $('copyStatus').textContent='已复制，可以发给同学了'
    }catch{
      $('sceneURL').focus()
      $('sceneURL').select()
      $('copyStatus').textContent='请复制上方选中的链接'
    }
  }
  if(!labScene.restore()){
    const notice=document.createElement('p')
    notice.className='scene-notice'
    notice.textContent='这个场景链接不完整，已打开默认实验。'
    main.prepend(notice)
  }
  // 在已打开的同一页粘贴另一条分享链接时，浏览器默认只改变片段。
  addEventListener('hashchange',e=>{
    if([e.oldURL,e.newURL].some(url=>/^#(v1-|swap$|try$)/.test(new URL(url).hash)))location.reload()
  })
})()
