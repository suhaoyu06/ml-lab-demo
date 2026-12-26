{
  const lab=experiments[document.body.dataset.model]
  const {title,question,tip,label,values,steps,run}=lab
  const last=steps.length-1
  document.body.insertAdjacentHTML('afterbegin',`
    <header>
      <nav class="wrap">
        <a class="brand" href="./" aria-label="ML Lab 全部实验">
          <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
            <rect width="36" height="36" rx="11" fill="#3855ed"/>
            <path d="M9 24 16 11 27 22 9 24Z" stroke="#fff" stroke-width="1.7" fill="none"/>
            <g fill="white">
              <circle cx="9" cy="24" r="3.3"/><circle cx="16" cy="11" r="3.3"/><circle cx="27" cy="22" r="3.3"/>
            </g>
          </svg>
          ML Lab <small>全部实验</small>
        </a>
      </nav>
    </header>
    <main class="wrap">
      <div class="heading"><h1>${title}</h1><span class="topic">${lab.task.replaceAll(" "," · ")}</span></div>
      <div class="workbench">
          <section class="console">
            <div class="console-bar">
              <button id="python" aria-pressed="true" aria-controls="src">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/></svg>
                Python
              </button>
              <button id="watch" aria-pressed="false" aria-controls="variables">实时变量</button>
              <button id="copy" title="复制完整 Python 代码">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v10a1 1 0 0 0 1 1h1"/>
                </svg>
                <span id="copyLabel">复制代码</span>
              </button>
            </div>
            <div id="src" tabindex="0" aria-label="Python 对照代码"></div>
            <div id="variables" hidden tabindex="0" aria-label="当前步骤的变量值"></div>
          </section>
      </div>
    </main>
`)
  const panel=document.querySelector('.workbench')
  panel.insertAdjacentHTML('afterbegin',`
    <article class="card board">
      <h2>${question}</h2>
      <div class="key" id="key"></div>
      <svg id="plane" viewBox="0 0 620 360" role="img" aria-label="${question}"></svg>
      <div class="controls">
        <label class="slider">进度<input id="scrub" type="range" min="0" max="${last}"><output id="index"></output></label>
        <div class="actions"><button id="prev">上一步</button><button id="demo" class="mainAction"></button><button id="advance">下一步</button><button id="reset">重置</button></div>
      </div>
    </article>
    <section class="card inspector">
      <div class="options"><b>${label}</b><div class="actions">${values.map(v=>`<button>${v}</button>`).join('')}</div></div>
      <h2 id="headline"></h2>
      <p id="message" aria-live="polite"></p>
      <div id="metrics"></div>
      <div id="formula"></div>
      <div id="focus">${tip}</div>
    </section>`)
  let t=0, option=0, timer, current
  function render() {
    current=run(t,values[option],option)
    const {svg,key,head,message,metrics,formula,src,active,result}=current
    $('plane').innerHTML=svg
    $('key').textContent=key
    $('headline').textContent=steps[t]+' · '+head
    $('message').textContent=message
    $('metrics').innerHTML=join(Object.entries(metrics),([k,v])=>`<div>${k}<strong>${v}</strong></div>`)
    $('formula').innerHTML=`<div>${formula}</div>`
    $('scrub').value=t
    $('index').textContent=(t+1)+' / '+steps.length
    $('prev').disabled=!t
    $('advance').disabled=t===last
    $('demo').textContent=timer?'Ⅱ 暂停':t===last?'↻ 重播':'▶ 播放'
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===option)))
    renderPython(src,active)
    $('variables').innerHTML=join(Object.entries({[label]:values[option],步骤:steps[t],...metrics,result:py(result,(_,v)=>typeof v==='number'?+v.toFixed(5):v)}),([k,v])=>`<div><b>${k}</b><span>${v}</span></div>`)
  }
  function move(i) {
    clearInterval(timer)
    timer=null
    t=i
    render()
  }
  const buttons=document.querySelectorAll('.options button')
  buttons.forEach((b,i)=>b.onclick=()=>{option=i;move(t)})
  $('scrub').oninput=e=>move(+e.target.value)
  $('prev').onclick=()=>move(t-1)
  $('advance').onclick=()=>move(t+1)
  $('reset').onclick=()=>{option=0;move(0)}
  $('demo').onclick=()=>{
    if(timer) return move(t)
    if(t===last) t=0
    timer=setInterval(()=>{if(t+1===last) move(last);else {t++;render()}},steps.length>12?800:1800)
    render()
  }
  bindCodePanel(()=>current.src)
  render()
}
