// 分享只包含复现实验所需的数字，放在 # 后。使用短版本号，拒绝其他实验的参数。
const labScene=(()=>{
  const file=location.pathname.split('/').pop().split('.')[0]
  const id=document.body.dataset.model || (file==='kmeans'?'index':file)
  const option=name=>$(name).selectedIndex
  const check=ok=>{if(!ok)throw new RangeError('无效的实验参数')}
  const range=(x,a,b)=>{check(Number.isFinite(x)&&x>=a&&x<=b);return x}
  const int=(x,a,b)=>{check(Number.isInteger(x));return range(x,a,b)}
  const bit=x=>!!int(x,0,1)
  const set=(name,x)=>$(name).selectedIndex=int(x,0,$(name).options.length-1)
  function read(){
    if(window.playerScene)return playerScene.read()
    switch(id){
      case 'index':
        if(!$('starts').hidden)return [1,...startLab.state()]
        return [0,option('data'),dataSeed,frames[0].ids,t,pick,focusCenter??-1,+$('regions').checked,+challenge]
      case 'knn':
        if(!$('swapLab').hidden)return [1]
        if(game)return [2]
        return [0,option('scene'),query,k,phase,rank,option('metric'),+$('paint').checked,option('scene')===3?samples:null]
      case 'svm':return [option('scene'),angle,offset,pick,removed??-1,+thin]
      case 'tree':return [option('scene'),decisions,selected,active?active.options.indexOf(trial):-1]
      case 'pca':return [option('scene'),angle,option('scene')===3?data:null]
      case 'nca':return [option('scene'),step,pick,+comparing]
      case 'lda':return [option('scene'),angle,pick,+showLines]
      case 'logistic':return [scene,option('eta'),weights,epoch,pick,Math.round(cutoff*100),+$('preview').checked,explanation,draft]
      case 'gbdt':return [['data','rate','depth','trees'].map(option),iteration,pick,+detail,t,comparison?compareRound:-1,+(!!comparison&&metric==='errors'),
        growth?[growth.count,growth.trial?.cut??-1,+growth.trace]:null]
    }
  }
  function load(s){
    check(Array.isArray(s))
    if(window.playerScene)return playerScene.load(...s)
    const [a,b,c,d,e,f,g,h,i]=s
    switch(id){
      case 'index':
        if(a===1){
          check(b!==15&&b!==24)
          return startLab.open(int(b,0,71),int(c,0,300))
        }
        check(a===0&&Array.isArray(d)&&d.length>=2&&d.length<=5&&new Set(d).size===d.length)
        d.forEach(id=>int(id,0,119))
        set('data',b)
        seed=int(c,0,4294967295)
        $('k').value=d.length
        generate()
        frames=runKMeans(X,d)
        pick=int(f,0,X.length-1)
        $('regions').checked=bit(h)
        t=int(e,0,frames.length-1)
        focusCenter=g===-1?null:int(g,0,d.length-1)
        return bit(i)?question():render()
      case 'knn':
        if(a===1)return $('swapOpen').click()
        if(a===2)return $('mode').click()
        check(a===0&&sizes.includes(d)&&Array.isArray(c))
        set('scene',b);set('metric',g)
        if(b===3){
          check(Array.isArray(i)&&i.length===30)
          samples=i.map(p=>[int(p[0],50,850),int(p[1],50,550),int(p[2],0,1)])
          check(samples.every(([x,y],j)=>samples.slice(0,j).every(([a,b])=>Math.hypot(a-x,b-y)>55)))
        }else samples=createSet(b)
        query=[int(c[0],0,900),int(c[1],0,600)]
        k=d;rank=int(f,0,samples.length-1)
        $('paint').checked=bit(h);backdrop=''
        return jump(int(e,0,2))
      case 'gbdt':
        check(Array.isArray(a))
        comparison=null;metric='validation';detail=false;growth=null
        ;['data','rate','depth','trees'].forEach((key,j)=>set(key,a[j]))
        rebuild(true)
        iteration=int(b,1,treeCount);pick=int(c,0,y.length-1)
        detail=bit(d);t=int(e,0,treeCount*4)
        if(f!==-1){
          metric=bit(g)?'errors':'validation'
          prepareComparison(int(f,0,treeCount))
          py=pythonSource()
        }
        render()
        check(h===null||growth&&Array.isArray(h)&&h.length===3)
        if(growth&&h){
          growth.count=int(h[0],0,growth.splits.length)
          growth.trace=bit(h[2])
          if(currentSplit()&&h[1]!==-1)return tryCut(int(h[1],1,y.length-1))
          render()
        }
        return
      case 'logistic':{
        const valid=w=>Array.isArray(w)&&[2,3].includes(w.length)&&w.every(x=>Number.isFinite(x)&&Math.abs(x)<100)
        check(valid(c)&&(!i||valid(i)&&i.length===c.length))
        set('scene',a);set('eta',b);restart()
        weights=c;trainAt(int(d,0,STEPS));pick=int(e,0,20)
        threshold(int(f,10,90));$('preview').checked=bit(g);explanation=int(h,0,3)
        if(i){
          $('mode').click()
          draft=i
          document.querySelectorAll('#weights input').forEach((input,j)=>input.value=i[j])
        }
        return render()
      }
    }
    set('scene',a)
    reset()
    switch(id){
      case 'svm':
        if(bit(f))$('thin').click()
        else if(e!==-1){pick=int(e,0,data.length-1);$('ablate').click()}
        angle=range(b,-180,180);offset=range(c,-4,4);pick=int(d,0,data.length-1)
        check(included(data[pick],pick))
        break
      case 'tree':
        check(Array.isArray(b)&&b.length<=7)
        for(const cut of b){
          check(active&&Array.isArray(cut))
          const choice=active.options.find(o=>o.j===cut[0]&&o.t===cut[1]&&o.gain>1e-12)
          check(choice)
          trial=choice;confirmSplit()
        }
        selected=int(c,0,data.length-1)
        if(active)return choose(active.options[int(d,0,active.options.length-1)])
        break
      case 'pca':
        if(a===3){
          check(Array.isArray(c)&&c.length===16)
          const rows=c.map(p=>[range(p[0],-2,8),range(p[1],-1,9)])
          const fit=pca(rows)
          check(fit.total>.001)
          data=rows;model=fit
        }
        angle=range(b,-90,90)
        break
      case 'lda':
        angle=range(b,-180,180);pick=int(c,0,data.length-1);showLines=bit(d)
        break
      case 'nca':
        step=int(b,0,frames.length-1);pick=int(c,0,data.length-1);comparing=bit(d)
        break
    }
    render()
  }
  function hash(){
    const encoded=btoa(JSON.stringify(read())).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
    return '#v1-'+id+'-'+encoded
  }
  function restore(){
    if(!location.hash.startsWith('#v1-'))return true
    const original=read()
    try{
      const prefix='#v1-'+id+'-'
      check(location.hash.startsWith(prefix)&&location.hash.length<2048)
      const encoded=location.hash.slice(prefix.length).replaceAll('-','+').replaceAll('_','/')
      const state=JSON.parse(atob(encoded))
      const numbers=(value,level)=>value===null||Number.isFinite(value)||
        (level<3&&Array.isArray(value)&&value.every(item=>numbers(item,level+1)))
      check(numbers(state,0))
      load(state)
      return true
    }catch{
      load(original)
      return false
    }
  }
  return {id,read,hash,restore}
})()
