// 各实验共用的播放控件和代码窗。每个 HTML 入口只加载自己的算法脚本。
const $ = id => document.getElementById(id)

// 手写页和 player.js 生成的页面共用导航。切换时加载对应实验自己的数据、步骤和代码。
function variantLinks(current, home = false) {
  const families = [
    ['线性回归', {linear:'一元回归', multiple:'多元回归', ridge:'岭回归'}],
    ['K 近邻', {knn:'分类', knnr:'回归'}],
    ['决策树', {tree:'CART', id3:'ID3', c45:'C4.5'}],
    ['支持向量机', {svm:'硬间隔', softsvm:'软间隔', ksvm:'核 SVM'}],
    ['线性判别分析', {lda:'二类 LDA', mlda:'多类 LDA'}],
    ['Boosting', {ada:'AdaBoost', gbdt:'GBDT', xgboost:'XGBoost'}],
    ['循环神经网络', {rnn:'RNN', lstm:'LSTM'}]
  ]
  const family = families.find(([, links]) => Object.hasOwn(links, current))
  if (!family) return ''
  const [name, links] = family
  const items = Object.entries(links).map(([id, label]) =>
    `<a href="${id}.html"${!home && current === id ? ' aria-current="page"' : ''}>${label}</a>`
  )
  return `<div class="${home?'variants':'labs'}" role="group" aria-label="${name}实验切换">${items.join('')}</div>`
}

if (typeof document !== 'undefined' && document.head) {
  document.addEventListener('DOMContentLoaded', () => {
    const logo=document.querySelector('header .brand svg')
    if(logo){
      const icon=document.createElement('link')
      icon.rel='icon'
      icon.type='image/svg+xml'
      icon.href='data:image/svg+xml,'+encodeURIComponent(new XMLSerializer().serializeToString(logo))
      document.head.append(icon)
    }
    if(!document.body.dataset.model)return
    const links = variantLinks(document.body.dataset.model)
    if (links) document.querySelector('header .brand').insertAdjacentHTML('afterend', links)
  })
}

function renderPhases(phases, step, disabled = false) {
  $('phases').innerHTML = phases.map((name, i) => {
    const current = i === step ? 'aria-current="step"' : ''
    const done = i < step
    return `<button data-step="${i}" class="${done ? 'done' : ''}" ${current} ${disabled ? 'disabled' : ''}>` +
      `<span>${done ? '✓' : i + 1}</span>${name}</button>`
  }).join('')
}

function renderProgress(index, length, running, roundLabel, metric) {
  const last = index === length - 1
  $('time').max = length - 1
  $('time').value = index
  $('count').textContent = `${index + 1} / ${length}`
  $('round').textContent = roundLabel
  $('stats').textContent = metric
  $('back').disabled = index === 0
  $('next').disabled = last
  $('play').textContent = running ? 'Ⅱ 暂停' : last ? '↻ 重播' : '▶ 播放'
}

function renderPython(py, activeLines) {
  const keywords = /\b(import|def|while|True|if|else|for|in|return|as)\b/g
  const functions = /\b(\w+)(?=\()/g
  $('src').innerHTML = py.split('\n').map((line, i) => {
    const number = i + 1
    const className = activeLines.includes(number) ? 'active' : ''
    const code = line.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
      .replace(keywords, '<em>$1</em>').replace(functions, '<strong>$1</strong>')
    return `<pre class="${className}"><span>${number}</span>${code}</pre>`
  }).join('')
  centerCode()
}

// 只滚动代码窗，避免播放时把整个页面从散点图上拉走。
function centerCode() {
  const pane = $('src')
  if (!pane.clientHeight) return
  const active = pane.querySelectorAll('.active')
  if(!active.length)return
  const top = active[0].offsetTop
  const bottom = active[active.length - 1].offsetTop + active[0].offsetHeight
  pane.scrollTop = (top + bottom - pane.clientHeight) / 2
}

function showVariables(visible) {
  $('python').setAttribute('aria-pressed', String(!visible))
  $('watch').setAttribute('aria-pressed', String(visible))
  $('variables').hidden = !visible
  $('src').hidden = visible
  if (!visible) centerCode()
}

// 某些离线浏览器无法写入剪贴板。多行只读框保留 Python 缩进和换行。
function selectPython(source){
  const dialog=document.createElement('dialog')
  dialog.id='pythonDialog'
  dialog.setAttribute('aria-labelledby','pythonTitle')
  dialog.innerHTML=`<form method="dialog">
    <h2 id="pythonTitle">复制 Python 代码</h2>
    <p>浏览器未能自动复制。请复制下方选中的完整代码。</p>
    <textarea readonly autofocus spellcheck="false" wrap="off" aria-label="完整 Python 代码"></textarea>
    <div><button type="button">重新全选</button><button>关闭</button></div>
  </form>`
  const field=dialog.querySelector('textarea')
  field.value=source
  const select=()=>{
    field.focus()
    field.select()
    field.scrollTop=field.scrollLeft=0
  }
  dialog.querySelector('button').onclick=select
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
  dialog.onclose=()=>dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
  select()
}

let copyTimer
function bindCodePanel(getSource) {
  $('python').onclick = () => showVariables(false)
  $('watch').onclick = () => showVariables(true)

  $('copy').onclick = async () => {
    const source=getSource()
    const label=$('copyLabel')
    clearTimeout(copyTimer)
    label.setAttribute('aria-live','polite')
    label.textContent='复制代码'
    try {
      await navigator.clipboard.writeText(source)
      label.textContent='已复制'
      label.classList.add('copied')
    } catch {
      label.classList.remove('copied')
      selectPython(source)
      return
    }
    copyTimer=setTimeout(() => {
      label.textContent='复制代码'
      label.classList.remove('copied')
    }, 1400)
  }
}
