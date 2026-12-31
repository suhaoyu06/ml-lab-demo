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
const group=(cls,svg)=>`<g class="${cls}">${svg}</g>`
const grid=()=>repeat(7,i=>line(40*i+40,0,40*i+40,136,'#e7edf9',1))+
  repeat(4,i=>line(0,20+i*32,320,20+i*32,'#e7edf9',1))
const triangle=(x,y)=>`<path d="M${x} ${y-5.5}l5.6 10h-11.2Z" fill="${orange}" stroke="white"/>`
const scatter=(points,draw)=>points.map(([x,y])=>draw(x,y)).join('')

const preview={
  linear(){
    const noise=[-12,9,20,-3,-16,8,16,-14,-5,19,-20,10,4,-18,-4,15]
    return grid()+repeat(noise.length,i=>{
      const x=25+i*18,y=68-(x-160)*.32
      return line(x,y,x,y+noise[i],orange,2)+dot(x,y+noise[i],blue,4.8)
    })+group('swing',line(10,116,310,20,teal,3.4))
  },
  logistic(){
    return grid()+line(12,68,308,68,orange,1.6,'5 5')+
      path('M16 114 C110 114 116 112 160 68 S213 22 304 22',blue,3.6)+
      repeat(15,i=>dot(20+i*20,i<6||i===8?114:22,i<6||i===8?teal:orange,4.7))
  },
  knn(){
    const around=[[137,60],[177,37],[197,83],[152,100],[125,92]]
    return grid()+scatter([[28,42],[49,89],[63,19],[111,21],[85,76],[62,113],[101,105],[236,48]],dot)+
      scatter([[76,49],[208,23],[220,110],[280,78],[247,90],[293,30],[263,18],[284,119]],(x,y)=>dot(x,y,orange))+
      group('expand',dot(160,68,'#3454ed0a',Math.hypot(35,24),slate,1.7))+
      scatter(around,(x,y)=>line(x,y,160,68,light,1.6))+
      around.map(([x,y],i)=>dot(x,y,i<2?blue:orange,5.6)).join('')+dot(160,68,'#173361',8,'white',2)
  },
  tree(){
    return box(0,0,145,82,'#e5edff')+box(145,0,175,82,'#ffeadb')+
      box(0,82,234,54,'#ffeadb')+box(234,82,86,54,'#e5edff')+
      line(0,82,320,82,slate,2)+line(145,0,145,82,slate,2)+line(234,82,234,136,slate,2)+
      scatter([[23,34],[72,21],[94,47],[116,24],[52,59],[123,67],[254,98],[296,115],[268,120]],dot)+
      scatter([[164,32],[190,64],[211,19],[238,47],[277,26],[293,69],[20,108],[61,98],[89,119],[130,97],[176,116],[213,99]],triangle)
  },
  svm(){
    return grid()+`<path fill="#c6efe6" d="M92 136L177 0H231L146 136Z"/>`+
      line(92,136,177,0,blue,1.7,'5 5')+line(146,136,231,0,orange,1.7,'5 5')+
      line(119,136,204,0,teal,3)+
      scatter([[24,90],[50,42],[93,67],[91,112],[126,26],[157,32],[112,104],[75,18]],(x,y)=>dot(x,y,blue,5.3))+
      scatter([[276,24],[268,95],[223,78],[181,80],[205,116],[298,61],[244,44]],triangle)+
      scatter([[157,32],[112,104],[181,80]],(x,y)=>dot(x,y,'none',9,slate,1.6))
  },
  nb(){
    // 三条证据让两类后验概率发生变化。
    const scores=[.5,.69,.59,.87]
    return scores.map((p,i)=>{
      const x=29+78*i
      return box(x,18,28,100,orange,5)+box(x,118-p*100,28,p*100,teal,4)+
        (i===3?'':path(`M${x+41} 68h24m-7 -6l7 6 -7 6`,light))
    }).join('')
  },
  forest(){
    return repeat(3,i=>{
      const x=87+133*i,c=i===1?orange:blue
      const side=i===1?1:-1
      return line(x,15,x-29,43)+line(x,15,x+29,43)+
        line(x+side*29,43,x+side*43,69)+line(x+side*29,43,x+side*11,69)+
        line(x+side*11,69,220,113,light,1.7)+
        path(`M${x} 15l${side*29} 28l${-side*18} 26`,c,3)+
        dot(x,15,slate,6)+dot(x-side*29,43,i===0?orange:blue,6)+
        dot(x+side*29,43,slate,5)+dot(x+side*43,69,i===1?blue:orange,6)+
        dot(x+side*11,69,c,8)
    })+dot(220,113,blue,12,'white',3)
  },
  gbdt(){
    // 同一批目标点，从均值线逐步逼近阶梯。
    return ['M0 70H114','M0 101H32V54H114','M0 101H32V69H58V27H85V84H114'].map((d,i)=>{
      const x=11+i*152
      return `<g transform="translate(${x} 0)">`+
        (i?line(0,70,114,70,light,1.5,'4 4'):'')+path(d,teal,3)+
        [99,106,94,71,64,72,30,20,32,78,91,83].map((y,k)=>dot(4+k*9.6,y,blue,3.7)).join('')+
        (i===2?'':path('M124 68h18m-7 -6l7 6 -7 6',slate))+'</g>'
    }).join('')
  },
  pca(){
    const heights=[18,-16,24,-17,16,-29,28,17,-24,31,-26,-14,27,-18,22,-18,16]
    return grid()+'<g transform="translate(160 68) rotate(-17)">'+
      line(-138,0,138,0,purple,2.5)+heights.map((y,i)=>{
        const x=(i-8)*14
        return line(x,y,x,0,light,1.6,'3 3')+dot(x,y,blue,4.9)+dot(x,0,purple,3.1)
      }).join('')+'</g>'
  },
  lda(){
    return grid()+line(49,116,271,20,purple,2.4)+
      repeat(18,i=>{
        const s=i%2?1:-1,k=Math.floor(i/2),d=s*(27+7*k)
        const x=160+d,y=68-d*96/222,h=(k%3-1)*23+s*9+6*Math.sin(k*4)
        return line(x,y,x+h*96/222,y+h,light,1.4,'4 3')+dot(x,y,purple,2.6)+
          (s===1?triangle(x+h*96/222,y+h):dot(x+h*96/222,y+h))
      })
  },
  nca(){
    const points=[[5,9],[49,36],[32,40],[70,68],[31,81],[88,20],[11,55],[89,99]]
    function draw(x,sx,sy,nearest,color){
      const rows=points.map(([a,b])=>[x+a*sx,68+(b-51)*sy])
      return line(...rows[2],...rows[nearest],color,3)+rows.map(([u,v],i)=>
        (i===2?dot(u,v,'none',9,slate,1.7):'')+(i%2?triangle(u,v):dot(u,v,blue,5))
      ).join('')
    }
    return draw(21,1,1,1,orange)+path('M140 68h35m-9 -8l9 8 -9 8',slate,2.5)+draw(190,1.24,.39,4,blue)
  },
  index(){
    return grid()+[[71,76,blue],[164,42,teal],[249,91,orange]].map(([x,y,c])=>
      repeat(19,i=>dot(x+Math.cos(i*2.4)*Math.sqrt(i)*10,y+Math.sin(i*2.4)*Math.sqrt(i)*7,c,3.8))+
      dot(x,y,c,10,'white',2)+path(`M${x-4} ${y}h8m-4 -4v8`,'white',2)
    ).join('')
  },
  dbscan(){
    return repeat(35,i=>{
      const a=i/34*Math.PI,r=67+8*Math.cos(i*2.4)
      return dot(112+r*Math.cos(a),82-r*.82*Math.sin(a),blue,4.1)+
        dot(205+r*Math.cos(a),54+r*.82*Math.sin(a),orange,4.1)
    })+scatter([[24,23],[57,116],[254,26],[113,109],[302,90],[89,66],[219,59]],(x,y)=>dot(x,y,'#98aac6',3.7))+
      dot(82,35,'#3454ed12',21,blue,1.6)+dot(127,28,'#3454ed12',24,blue,1.6)
  },
  gmm(){
    return line(20,105,300,105,light)+[[110,blue,46],[207,orange,55]].map(([x,c,v])=>{
      const y=u=>105-(v===46?86:71)*Math.exp(-.5*((u-x)/v)**2)
      const d='M20 105'+repeat(71,i=>`L${i*4+20} ${y(i*4+20)}`)+'L300 105Z'
      return `<path d="${d}" fill="${c}" fill-opacity=".1" stroke="${c}" stroke-width="2.6"/>`
    }).join('')+repeat(25,i=>dot(40+i*10,116,i<10?blue:i<15?purple:orange,3.8))
  },
  bp(){
    const layers=[[37,99],[18,51,85,118],[37,99],[68]]
    return layers.slice(1).map((ys,i)=>ys.map(y=>layers[i].map(v=>
      line(36+i*82,v,118+i*82,y,'#9db2da',1.8)).join('')).join('')).join('')+
      layers.map((ys,i)=>ys.map(y=>dot(36+i*82,y,[slate,blue,teal,orange][i],8.8)).join('')).join('')
  },
  cnn(){
    return repeat(36,i=>box(29+i%6*18,15+Math.floor(i/6)*18,16,16,[1,2].includes(i%6)?blue:'#dbe5fb'))+
      '<rect x="46" y="31" width="54" height="54" rx="4" fill="#ff994417" stroke="#d66326" stroke-width="2.5"/>'+
      line(100,31,205,52,orange)+line(100,85,205,70,orange)+
      repeat(16,i=>box(206+i%4*21,27+Math.floor(i/4)*21,19,19,i%4===0?orange:'#e0e7f6'))
  },
  rnn(){
    return repeat(4,i=>{
      const x=49+i*74
      return line(x,112,x,24,slate)+dot(x,112,blue,7)+dot(x,24,orange,7)+
        box(x-16,52,32,32,teal,7)+(i===3?'':path(`M${x+16} 68h36m-7 -6l7 6 -7 6`,slate))
    })
  }
}

for(const entry of document.querySelectorAll('.entry')){
  const id=entry.getAttribute('href').split('.')[0].replace(/^kmeans$/,'index')
  const svg=entry.querySelector('svg')
  if(id==='forest'||id==='gbdt')svg.setAttribute('viewBox','0 0 440 136')
  svg.innerHTML=preview[id]()
  entry.insertAdjacentHTML('afterend',variantLinks(id,true))
}

// 导航只滚动当前页面，所有主题始终可见。
const anchors=[...document.querySelectorAll('.sections a')]
const sections=anchors.map(a=>document.querySelector(a.hash))
let active=-1
function showCurrent(){
  const end=innerHeight+scrollY>=document.documentElement.scrollHeight-2
  let i=0
  while(i+1<sections.length&&sections[i+1].getBoundingClientRect().top<=105)i++
  // 末尾两组可能同时可见，优先标记用户刚点到的组。
  if(end){
    const requested=anchors.findIndex(a=>a.hash===location.hash)
    i=requested>=i?requested:sections.length-1
  }
  if(i===active)return
  anchors[active]?.removeAttribute('aria-current')
  anchors[i].setAttribute('aria-current','location')
  active=i
}
addEventListener('scroll',showCurrent,{passive:true})
addEventListener('resize',showCurrent)
addEventListener('hashchange',showCurrent)
showCurrent()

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
