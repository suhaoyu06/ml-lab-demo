// 首页只画缩略图，不加载训练数据、实验脚本或播放器。
const blue='#3459ed', orange='#dc6528', teal='#008a78', purple='#7855cb'
const slate='#526788', light='#a8badd'
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const path=(d,c,w=2,other='')=>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${other}/>`
const line=(x,y,u,v,c=light,w=1.5,dash='')=>path(`M${x} ${y}L${u} ${v}`,c,w,dash?'stroke-dasharray="'+dash+'"':'')
const dot=(x,y,c=blue,r=4.3,edge='white',w=1)=>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${edge}" stroke-width="${w}"/>`
const box=(x,y,w,h,c,r=2)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
const group=svg=>`<g>${svg}</g>`
const shift=(x,y)=>({transform:`translate(${x} ${y})`})
const fade=p=>({opacity:p})
const mix=(a,b,t)=>a+(b-a)*t
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const pulse=p=>p===1?0:Math.sin(Math.PI*p)
// 横坐标关于 0 对称。去掉扰动中的均值与斜率，保持示意图的回归线和主轴准确。
function residuals(values){
  const x=i=>i-(values.length-1)/2
  const mean=values.reduce((a,b)=>a+b,0)/values.length
  const slope=values.reduce((s,v,i)=>s+v*x(i),0)/values.reduce((s,_,i)=>s+x(i)**2,0)
  return values.map((v,i)=>v-mean-slope*x(i))
}
const grid=()=>repeat(7,i=>line(40*i+40,0,40*i+40,136,'#e7edf9',1))+
  repeat(4,i=>line(0,20+i*32,320,20+i*32,'#e7edf9',1))
const triangle=(x,y)=>`<path d="M${x} ${y-5.5}l5.6 10h-11.2Z" fill="${orange}" stroke="white"/>`
const scatter=(points,draw)=>points.map(([x,y])=>draw(x,y)).join('')

const preview={
  linear(move){
    const noise=residuals([-12,9,20,-3,-16,8,16,-14,-5,19,-20,10,4,-18,-4,15])
    return grid()+repeat(noise.length,i=>{
      const x=25+i*18,y=68-(x-160)*.32
      return move(line(x,y,x,y+noise[i],orange,2),p=>({d:`M${x} ${mix(68,y,p)}V${y+noise[i]}`}))+dot(x,y+noise[i],blue,4.8)
    })+move(line(10,116,310,20,teal,3.4),p=>({d:`M10 ${68+48*p}L310 ${68-48*p}`}))
  },
  logistic(move){
    // 概率不动，阈值越过这次预测时才会改判。
    const y=x=>114-92/(1+Math.exp((160-x)/23))
    return grid()+move(line(12,68,308,68,orange,1.8,'5 5'),p=>shift(0,-36*(1-p)))+
      path('M16 '+y(16)+repeat(48,i=>`L${22+i*6} ${y(22+i*6)}`),blue,3.6)+
      repeat(15,i=>dot(20+i*20,i<6||i===8?114:22,i<6||i===8?teal:orange,4.7))+
      move(dot(180,y(180),orange,6.4,'white',2),p=>({fill:32+36*p>=y(180)?orange:teal,r:6.4+2*pulse(p)}))
  },
  knn(move){
    const around=[[137,60],[177,37],[197,83],[152,100],[125,92]]
    const distance=([x,y])=>Math.hypot(x-160,y-68)
    const radius=Math.max(...around.map(distance))
    return grid()+scatter([[28,42],[49,89],[63,19],[111,21],[85,76],[62,113],[101,105],[236,48]],dot)+
      scatter([[76,49],[208,23],[220,110],[280,78],[247,90],[293,30],[263,18],[284,119]],(x,y)=>dot(x,y,orange))+
      move(dot(160,68,'#3454ed0a',radius,slate,1.7),p=>({r:Math.min(radius,10+40*p)}))+
      around.map(([x,y],i)=>{
        const reached=p=>ease((10+40*p-distance([x,y]))/7)
        return move(line(x,y,160,68,light,1.6),p=>fade(reached(p)))+
          move(dot(x,y,i<2?blue:orange,5.6),p=>({r:4.3+1.3*reached(p)+2*pulse(reached(p))}))
      }).join('')+dot(160,68,'#173361',8,'white',2)
  },
  tree(move){
    return move(group(box(0,0,145,82,'#e5edff')+box(145,0,175,82,'#ffeadb')),fade,.4,.69)+
      move(group(box(0,82,234,54,'#ffeadb')+box(234,82,86,54,'#e5edff')),fade,.72,1)+
      move(line(0,82,320,82,slate,2),p=>({d:`M0 82H${320*p}`}),0,.34)+
      move(line(145,0,145,82,slate,2),p=>({d:`M145 82V${82*(1-p)}`}),.32,.66)+
      move(line(234,82,234,136,slate,2),p=>({d:`M234 82V${82+54*p}`}),.64,.96)+
      scatter([[23,34],[72,21],[94,47],[116,24],[52,59],[123,67],[254,98],[296,115],[268,120]],dot)+
      scatter([[164,32],[190,64],[211,19],[238,47],[277,26],[293,69],[20,108],[61,98],[89,119],[130,97],[176,116],[213,99]],triangle)
  },
  svm(move){
    // 对每个方向，分别用两类最靠近的点决定间隔边界 x + a·y = b。
    const left=[[24,90],[50,42],[93,67],[91,112],[126,26],[157,32],[112,104],[75,18]]
    const right=[[276,24],[268,95],[223,78],[181,80],[205,116],[298,61],[244,44]]
    const band=p=>{
      const a=.625*p,project=([x,y])=>x+a*y
      const l=Math.max(...left.map(project)),r=Math.min(...right.map(project))
      const edge=b=>`M${b-a*136} 136L${b} 0`
      return [edge(l)+`H${r}L${r-a*136} 136Z`,edge(l),edge(r),edge((l+r)/2)]
    }
    const lines=band(1)
    return grid()+[`<path fill="#c6efe6" d="${lines[0]}"/>`,path(lines[1],blue,1.7,'stroke-dasharray="5 5"'),
      path(lines[2],orange,1.7,'stroke-dasharray="5 5"'),path(lines[3],teal,3)]
      .map((mark,i)=>move(mark,p=>({d:band(p)[i]}),0,.83)).join('')+
      scatter(left,(x,y)=>dot(x,y,blue,5.3))+scatter(right,triangle)+
      move(group(scatter([[157,32],[112,104],[181,80]],(x,y)=>dot(x,y,'none',9,slate,1.6))),fade,.75,1)
  },
  nb(move){
    // 三条证据让两类后验概率发生变化。
    const scores=[.5,.69,.59,.87]
    return scores.map((p,i)=>{
      const x=29+78*i
      const bar=box(x,118-p*100,28,p*100,teal,4)
      const pair=box(x,18,28,100,orange,5)+(i===0?bar:move(bar,t=>{
        const height=100*mix(scores[i-1],p,t)
        return {y:118-height,height}
      },(i-1)*.3,i*.3+.1))
      return (i?move(group(pair),t=>({opacity:.25+.75*t}),(i-1)*.3,i*.3):pair)+
        (i===3?'':path(`M${x+41} 68h24m-7 -6l7 6 -7 6`,light))
    }).join('')
  },
  forest(move){
    return repeat(3,i=>{
      const x=87+133*i,c=i===1?orange:blue
      const side=i===1?1:-1
      return line(x,15,x-29,43)+line(x,15,x+29,43)+
        line(x+side*29,43,x+side*43,69)+line(x+side*29,43,x+side*11,69)+
        line(x+side*11,69,220,113,light,1.7)+
        move(path(`M${x} 15l${side*29} 28l${-side*18} 26`,c,3),
          p=>({'stroke-dasharray':`${74*p} 80`}),i*.07,.4+i*.07)+
        move(dot(220,113,c,5.5),p=>({cx:mix(x+side*11,220,p),cy:69+44*p,opacity:Math.min(1,p*10)}),.4+i*.07,.78+i*.07)+
        dot(x,15,slate,6)+dot(x-side*29,43,i===0?orange:blue,6)+
        dot(x+side*29,43,slate,5)+dot(x+side*43,69,i===1?blue:orange,6)+
        dot(x+side*11,69,c,8)
    })+move(dot(220,113,blue,12,'white',3),p=>({r:7+5*p+5*pulse(p),opacity:.25+.75*p}),.78,1)
  },
  gbdt(move){
    // 同一批目标点，后两幅从前一轮的预测线加上新树的修正。
    const targets=[99,106,94,71,64,72,30,20,32,78,91,83]
    const mean=ys=>ys.reduce((s,v)=>s+v,0)/ys.length
    const leaves=[0,3,6,9].map(i=>mean(targets.slice(i,i+3)))
    const rest=mean(targets.slice(3))
    const steps=[Array(4).fill(mean(targets)),[leaves[0],rest,rest,rest],leaves]
    const curve=([a,b,c,d])=>`M0 ${a}H28V${b}H57V${c}H86V${d}H114`
    return steps.map((ys,i)=>{
      const x=11+i*152
      const fit=path(curve(ys),teal,3)
      return `<g transform="translate(${x} 0)">`+
        (i?path(curve(steps[i-1]),light,1.5,'stroke-dasharray="4 4"')+
          move(fit,p=>({d:curve(ys.map((v,j)=>mix(steps[i-1][j],v,p))),opacity:Math.min(1,8*p)}),.45*i-.35,.45*i+.07):fit)+
        targets.map((y,k)=>dot(4+k*9.6,y,blue,3.7)).join('')+
        (i===2?'':path('M124 68h18m-7 -6l7 6 -7 6',slate))+'</g>'
    }).join('')
  },
  pca(move){
    const heights=residuals([18,-16,24,-17,16,-29,28,17,-24,31,-26,-14,27,-18,22,-18,16])
    return grid()+'<g transform="translate(160 68) rotate(-17)">'+
      line(-138,0,138,0,purple,2.5)+heights.map((y,i)=>{
        const x=(i-8)*14
        return line(x,y,x,0,light,1.6,'3 3')+dot(x,y,blue,4.9)+
          move(dot(x,0,purple,3.1),p=>({cy:y*(1-p),r:3.1+2*pulse(p)}),i*.02,.65+i*.02)
      }).join('')+'</g>'
  },
  lda(move){
    // 让原样本留在原地，转轴时按内积重新计算两类投影。
    const angle=p=>mix(Math.PI/2,-Math.atan2(48,111),p)
    const axis=move(line(49,116,271,20,purple,2.4),p=>{
      const a=angle(p),r=Math.min(Math.hypot(111,48),61/Math.abs(Math.sin(a)))
      const x=r*Math.cos(a),y=r*Math.sin(a)
      return {d:`M${160-x} ${68-y}L${160+x} ${68+y}`}
    })
    let guides='',samples='',dots=''
    for(let i=0;i<18;i++){
      const s=i%2?1:-1,k=Math.floor(i/2),d=s*(27+7*k)
      const h=(k%3-1)*23+s*9+6*Math.sin(k*4)
      const x=160+d+h*48/111,y=68-d*48/111+h
      const point=s===1?triangle:dot
      const project=p=>{
        const u=Math.cos(angle(p)),v=Math.sin(angle(p)),z=(x-160)*u+(y-68)*v
        return [160+z*u,68+z*v]
      }
      guides+=move(line(x,y,...project(1),light,1.4,'4 3'),p=>({d:`M${x} ${y}L${project(p)}`}))
      samples+=point(x,y)
      dots+=move(point(0,0),p=>({transform:`translate(${project(p)}) scale(.78)`}))
    }
    return grid()+guides+axis+samples+dots
  },
  nca(move){
    const points=[[5,9],[49,36],[32,40],[70,68],[31,81],[88,20],[11,55],[89,99]]
    const rows=(x,p)=>points.map(([a,b])=>[x+a*(1+.24*p),68+(b-51)*(1-.61*p)])
    const mark=(u,v,i)=>(i===2?dot(u,v,'none',9,slate,1.7):'')+(i%2?triangle(u,v):dot(u,v,blue,5))
    const start=rows(21,0),end=rows(190,1)
    function link(p){
      const a=rows(190,p),[x,y]=a[2]
      const ds=a.map(([u,v],i)=>i===2?Infinity:Math.hypot(u-x,v-y))
      const nearest=ds.indexOf(Math.min(...ds))
      return {d:`M${x} ${y}L${a[nearest]}`,stroke:nearest%2?orange:blue}
    }
    return line(...start[2],...start[1],orange,3)+start.map(([u,v],i)=>mark(u,v,i)).join('')+
      path('M140 68h35m-9 -8l9 8 -9 8',slate,2.5)+
      move(line(...end[2],...end[4],blue,3),link,0,.84)+
      end.map(([x,y],i)=>move(group(mark(x,y,i)),p=>shift(-.24*points[i][0]*(1-p),.61*(points[i][1]-51)*(1-p)),0,.84)).join('')
  },
  index(move){
    // 先分组，再把每个十字移到这组点的均值。
    return grid()+[[71,76,blue,12],[164,42,teal,10],[249,91,orange,14]].map(([x,y,c,k])=>{
      const points=Array.from({length:19},(_,i)=>[
        x+Math.cos(i*2.4)*Math.sqrt(i)*10,y+Math.sin(i*2.4)*Math.sqrt(i)*7])
      const mean=j=>points.reduce((s,pt)=>s+pt[j],0)/points.length
      const mx=mean(0),my=mean(1),dx=points[k][0]-mx,dy=points[k][1]-my
      const center=dot(x,y,c,10,'white',2)+path(`M${x-4} ${y}h8m-4 -4v8`,'white',2)
      return move(group(scatter(points,(u,v)=>dot(u+x-mx,v+y-my,c,3.8))),p=>({opacity:.25+.75*p}),0,.35)+
        move(line(x+dx,y+dy,x,y,c,1.7,'3 3'),p=>fade(pulse(p)),.24,1)+
        move(group(center),p=>shift(dx*(1-p),dy*(1-p)),.32,.93)
    }).join('')
  },
  dbscan(move){
    const noise='#98aac6'
    return [blue,orange].map((color,j)=>{
      const start=.32*j
      const points=Array.from({length:35},(_,i)=>{
        const a=i/34*Math.PI,r=67+8*Math.cos(i*2.4)
        return j?[205+r*Math.cos(a),59+r*.82*Math.sin(a)]:[112+r*Math.cos(a),77-r*.82*Math.sin(a)]
      }).reverse()
      const [u,v]=points.at(-1)
      return move(dot(u,v,color+'10',19,color,1.6),p=>{
        const q=34*p,i=Math.min(33,Math.floor(q))
        const at=k=>mix(points[i][k],points[i+1][k],q-i)
        return {cx:at(0),cy:at(1),opacity:Math.min(1,p*15)}
      },start,start+.68)+points.map(([x,y],i)=>
        move(dot(x,y,color,4.1),p=>({fill:34*p>=i-1&&p>0?color:noise}),start,start+.68)).join('')
    }).join('')+scatter([[24,23],[57,116],[254,26],[113,109],[302,90],[89,66],[219,59]],(x,y)=>dot(x,y,noise,3.7))
  },
  gmm(move){
    // 两个分量在同一个横坐标处的高度，决定该点的归属概率。
    const curves=[[110,blue,46,86],[207,orange,55,71]]
    const height=([x,,v,h],u)=>h*Math.exp(-.5*((u-x)/v)**2)
    const cursor=p=>p<.64?mix(95,221,p/.64):mix(221,150,(p-.64)/.36)
    return line(20,105,300,105,light)+curves.map(curve=>{
      const c=curve[1],y=u=>105-height(curve,u)
      const d='M20 105'+repeat(71,i=>`L${i*4+20} ${y(i*4+20)}`)+'L300 105Z'
      return `<path d="${d}" fill="${c}" fill-opacity=".1" stroke="${c}" stroke-width="2.6"/>`
    }).join('')+repeat(25,i=>dot(40+i*10,116,i<10?blue:i<15?purple:orange,3.8))+
      move(line(150,15,150,116,slate,1.5,'4 4'),p=>shift(cursor(p)-150,0))+
      curves.map(c=>move(dot(150,105-height(c,150),c[1],5.5,'white',1.8),
        p=>({cx:cursor(p),cy:105-height(c,cursor(p))}))).join('')
  },
  bp(move){
    const layers=[[37,99],[18,51,85,118],[37,99],[68]]
    const colors=[slate,blue,teal,orange]
    return layers.slice(1).map((ys,i)=>ys.map(y=>layers[i].map(v=>{
      const x=36+i*82
      return line(x,v,x+82,y,'#9db2da',1.8)+
        move(dot(x,v,colors[i+1],3.4,'none'),p=>({cx:x+82*p,cy:mix(v,y,p),opacity:pulse(p)}),.28*i,.28*i+.32)
    }).join('')).join('')).join('')+
      layers.map((ys,i)=>ys.map(y=>move(dot(36+i*82,y,colors[i],8.8),
        p=>({r:8.8+4*pulse(p)}),i*.27,i*.27+.19)).join('')).join('')
  },
  cnn(move){
    // 左图 3 × 3 窗口沿着竖边移动一格，右图在同一行写入响应。
    return repeat(36,i=>box(29+i%6*18,15+Math.floor(i/6)*18,16,16,[1,2].includes(i%6)?blue:'#dbe5fb'))+
      move('<rect x="28" y="68" width="54" height="54" rx="4" fill="#ff994417" stroke="#d66326" stroke-width="2.5"/>',
        p=>({y:14+54*p}))+
      [0,1].map(i=>move(line(82,68+54*i,205,90+19*i,orange),
        p=>({d:`M82 ${14+54*p+54*i}L205 ${27+63*p+19*i}`}))).join('')+
      repeat(16,i=>{
        const cell=box(206+i%4*21,27+Math.floor(i/4)*21,19,19,i%4===0?orange:'#e0e7f6')
        return i%4?cell:move(cell,p=>({fill:p*3+.06>=i/4?orange:'#e0e7f6'}))
      })
  },
  rnn(move){
    return repeat(4,i=>{
      const x=49+i*74,t=i*.23
      return line(x,112,x,24,slate)+dot(x,112,blue,7)+dot(x,24,orange,7)+
        move(dot(x,112,blue,4.5),p=>({cy:112-88*p,opacity:pulse(p),fill:p<.5?blue:orange}),t,t+.3)+
        move(box(x-16,52,32,32,teal,7),p=>({opacity:.33+.67*p}),t+.05,t+.2)+
        (i===3?'':path(`M${x+16} 68h36m-7 -6l7 6 -7 6`,slate)+
          move(dot(x+16,68,teal,5),p=>({cx:x+16+42*p,opacity:pulse(p)}),t+.17,t+.34))
    })
  }
}

// 静态图就是最后一帧。动效只改 SVG 内标记过的属性，不重复创建整张图。
function buildPreview(id){
  const tracks=[]
  const html=preview[id]((shape,attrs,start=0,end=1)=>{
    const i=tracks.length
    tracks.push(t=>attrs(ease((t-start)/(end-start))))
    return shape.replace(/^<(\w+)/,`<$1 data-motion="${i}"`)
  })
  return {html,tracks}
}

function enablePreviews(cards){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const touch=matchMedia('(hover: none)')
  const playing=new Map()
  function finish(svg){
    if(!playing.has(svg))return
    cancelAnimationFrame(playing.get(svg))
    cards.get(svg).paint(1)
    playing.delete(svg)
  }
  function play(svg){
    if(reduced.matches||document.hidden||playing.has(svg))return
    const {id,paint}=cards.get(svg)
    const duration=({linear:820,knn:950,tree:1150,forest:1200,gbdt:1350,lda:1400,dbscan:1450,gmm:1450,rnn:1350})[id]||1050
    const start=performance.now()
    function draw(now){
      const t=(now-start)/duration
      if(t>=1)return finish(svg)
      paint(t)
      playing.set(svg,requestAnimationFrame(draw))
    }
    draw(start)
  }
  // 划过卡片时略等一下，避免鼠标和滚动途中连续闪动。
  const waiting=new Map()
  function cancel(svg){
    clearTimeout(waiting.get(svg))
    waiting.delete(svg)
  }
  function schedule(svg,delay,done){
    if(reduced.matches||document.hidden||waiting.has(svg))return
    waiting.set(svg,setTimeout(()=>{
      waiting.delete(svg)
      play(svg)
      done?.()
    },delay))
  }
  for(const [svg,preview] of cards){
    const changes=Array.from(svg.querySelectorAll('[data-motion]'),node=>({node,at:preview.tracks[node.dataset.motion]}))
    preview.paint=t=>{
      for(const {node,at} of changes){
        for(const [key,value] of Object.entries(at(t))){
          if(node.getAttribute(key)!==String(value))node.setAttribute(key,value)
        }
      }
    }
    preview.paint(1)
    const card=svg.closest('article')
    card.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')schedule(svg,90)})
    card.addEventListener('pointerleave',e=>{
      if(e.pointerType==='touch')return
      cancel(svg)
      if(!card.querySelector(':focus-visible'))finish(svg)
    })
    card.addEventListener('focusin',e=>{
      if(e.target.matches(':focus-visible')&&!card.contains(e.relatedTarget)){
        cancel(svg)
        play(svg)
      }
    })
    card.addEventListener('focusout',e=>{if(!card.contains(e.relatedTarget))finish(svg)})
  }
  // 没有悬停的屏幕只在卡片进入视野时播放一次。点击仍然直接进入实验。
  let observer
  const seen=new WeakSet()
  function observe(){
    observer?.disconnect()
    for(const svg of waiting.keys())cancel(svg)
    for(const svg of playing.keys())finish(svg)
    if(document.hidden||!touch.matches||reduced.matches||!('IntersectionObserver' in window))return
    observer=new IntersectionObserver(entries=>{
      for(const {target,intersectionRatio} of entries){
        if(intersectionRatio<.75)cancel(target)
        else if(!seen.has(target))schedule(target,150,()=>seen.add(target))
        if(intersectionRatio===0&&seen.has(target)){
          finish(target)
          observer.unobserve(target)
        }
      }
    },{threshold:[0,.75]})
    for(const svg of cards.keys())if(!seen.has(svg))observer.observe(svg)
  }
  reduced.addEventListener('change',observe)
  touch.addEventListener('change',observe)
  document.addEventListener('visibilitychange',observe)
  observe()
}

const cards=new Map()
for(const entry of document.querySelectorAll('.entry')){
  const id=entry.getAttribute('href').split('.')[0].replace(/^kmeans$/,'index')
  const svg=entry.querySelector('svg')
  if(id==='forest'||id==='gbdt')svg.setAttribute('viewBox','0 0 440 136')
  const {html,tracks}=buildPreview(id)
  svg.innerHTML=html
  cards.set(svg,{id,tracks})
  entry.insertAdjacentHTML('afterend',variantLinks(id,true))
}
if(typeof matchMedia==='function'&&typeof requestAnimationFrame==='function')enablePreviews(cards)

// 导航只滚动当前页面，所有主题始终可见。
const anchors=[...document.querySelectorAll('.sections a')]
const sections=anchors.map(a=>document.querySelector(a.hash))
let active=-1
let returned=null
function showCurrent(){
  const end=innerHeight+scrollY>=document.documentElement.scrollHeight-2
  let i=0
  while(i+1<sections.length&&sections[i+1].getBoundingClientRect().top<=105)i++
  // 末尾两组可能同时可见，优先标记用户刚点到的组。
  if(end){
    const requested=returned?sections.indexOf(returned):anchors.findIndex(a=>a.hash===location.hash)
    i=requested>=i?requested:sections.length-1
  }else returned=null
  if(i===active)return
  anchors[active]?.removeAttribute('aria-current')
  anchors[i].setAttribute('aria-current','location')
  active=i
}
addEventListener('scroll',showCurrent,{passive:true})
addEventListener('resize',showCurrent)
addEventListener('hashchange',()=>{returned=null;showCurrent()})
showCurrent()

// 匹配变体链接也能定位到所属主题，不保存浏览轨迹。
function returnToCard(){
  let file
  try{
    file=sessionStorage.getItem('ml-lab:return')
    sessionStorage.removeItem('ml-lab:return')
  }catch{return}
  if(!file||location.hash)return
  const link=[...document.querySelectorAll('.shelf a')].find(a=>a.getAttribute('href')===file)
  if(!link)return
  const card=link.closest('article')
  const section=card.closest('section')
  const bounds=card.getBoundingClientRect()
  const available=innerHeight-document.querySelector('header').offsetHeight-12
  if(bounds.bottom-section.getBoundingClientRect().top<=available){
    section.scrollIntoView({block:'start',behavior:'instant'})
  }else{
    card.scrollIntoView({block:'center',behavior:'instant'})
  }
  returned=section
  showCurrent()
  card.classList.add('return-card')
  if(link.closest('.variants'))link.classList.add('return-link')
  setTimeout(()=>{
    card.classList.remove('return-card')
    link.classList.remove('return-link')
  },1800)
}
addEventListener('pageshow',returnToCard)

// 每轮不重复。只保存本标签页剩下的主题，禁用存储仍然能抽取。
const surprise=document.querySelector('#surprise')
surprise.onclick=()=>{
  const choices=['knn','linear','dbscan','pca','svm','cnn','forest','rnn','index']
  let left=[]
  try {
    const saved=JSON.parse(sessionStorage.getItem('ml-lab:bag'))
    if(Array.isArray(saved))left=choices.filter(id=>saved.includes(id))
  } catch {}
  if(!left.length)left=choices.slice()
  const [id]=left.splice(Math.floor(Math.random()*left.length),1)
  try {sessionStorage.setItem('ml-lab:bag',JSON.stringify(left))} catch {}
  const target=id==='index'?document.querySelector('[href="kmeans.html"],[href="index.html"]').href:id+'.html'
  location.href=target+'#try'
}
