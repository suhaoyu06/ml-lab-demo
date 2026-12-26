{
  const data=['1111','1111','1111','1101','1011','0111','0011','0011','1100','1000','1000','0110','0100','0100','0000','0000'].map(s=>Array.from(s,Number))
  const names=['青绿','蜷缩','浊响'], fruit=[[1,1,1],[0,1,0],[1,0,1]]
  // 用条件互信息确定 TAN 的树。在三个属性上选最重的两条边即可。
  function mutual(i,j){
    const count=(z,cols)=>data.filter(r=>cols.every(k=>r[k]===z[k])).length
    return mean(data.map(r=>Math.log2(count(r,[3,i,j])*count(r,[3])/(count(r,[i,3])*count(r,[j,3])))))
  }
  const edges=[[0,1],[0,2],[1,2]].sort((a,b)=>mutual(...b)-mutual(...a))
  const root=edges[0].find(i=>edges[1].includes(i))
  for(const [id,name] of Object.entries({nb:'朴素贝叶斯',spode:'SPODE 超父模型',tan:'TAN 树增强贝叶斯',aode:'AODE 平均独依赖'})){
    const avg=id==='aode', plain=id==='nb'
    const stages=avg?['颜色作超父','再加入瓜蒂','再加入声音']:id==='spode'?['颜色作超父','瓜蒂作超父','声音作超父']:['第一个属性','加入第二个','三个属性']
    define(id,name,'分类',plain?'加一条线索，好瓜的概率会怎么变？':avg?'每个属性都当一次超父，如何合并判断？':id==='tan'?'哪些属性值得多连一条线？':'让一个属性影响另外两个，结果会变吗？',
      '切换待测瓜。训练集有 8 个好瓜和 8 个坏瓜，条件计数都加 1 平滑。'+(avg?'这里三个超父都满足最低计数 1。':''),'待测瓜',['甲','乙','丙'],stages,(t,_,q)=>{
        const z=fruit[q],h=plain?-1:id==='tan'?root:t,n=avg||id==='spode'?3:t+1
        const order=h<0?[0,1,2]:[h,...seq(3).filter(i=>i!==h)]
        const roots=avg?seq(t+1):[h]
        const score=[1,0].map(c=>mean(roots.map(p=>{
          const rows=data.filter(r=>r[3]===c)
          let s=.5
          for(const i of order.slice(0,n)){
            const pool=p<0||i===p?rows:rows.filter(r=>r[p]===z[p])
            s*=(1+pool.filter(r=>r[i]===z[i]).length)/(pool.length+2)
          }
          return s
        })))
        const prob=score[0]/sum(score),X=i=>110+i*200,Y=i=>i===h?114:195,used=order.slice(0,n)
        const chart=join(used,i=>line(310,42,X(i),Y(i),'#b6c7e2',3))+
          (h<0?'':join(used,i=>i===h?'':line(X(h),Y(h),X(i),Y(i),P,4)))+nodeBox(310,40,'好 / 坏',D)+
          join(names,(s,i)=>nodeBox(X(i),Y(i),(z[i]?'':'不')+s,i===h?P:used.includes(i)?B:M))+
          rect(48,270,524,28,O)+rect(48,270,524*prob,28,G,5)+txt(50,330,'好瓜 '+pct(prob),G,19,'start')+txt(570,330,'坏瓜 '+pct(1-prob),O,19,'end')
        return frame(chart,plain?'蓝色为已用属性，灰色尚未加入':'紫色为当前父属性，紫线表示条件依赖',
          prob>=.5?'更偏向好瓜':'更偏向坏瓜',
          {nb:'先各给一半机会。假设给定好坏后各属性独立，逐个乘上对应特征在这一类里出现的概率。',spode:'算其他属性的概率时，先限定类别，再限定紫色属性与待测瓜相同。更换超父，相当于换了一批用于计数的瓜。',tan:'计算给定类别时的条件互信息。三个属性只需保留最强两条边，选中间的属性作根。先算根，再按根的取值算子属性。',aode:'依次让每个属性当超父。对已加入模型的好、坏联合分数分别取平均，最后再归一化。'}[id],
          {好瓜分数:fmt(score[0],4),坏瓜分数:fmt(score[1],4),好瓜概率:pct(prob)},'好瓜概率 = 好瓜分数 / 两类分数之和<br>'+(plain?'分数 = 先验 × 各属性条件概率之积':'单模型分数 = 先验 × 根概率 × 已加入子属性的条件概率之积'),`
X = np.array(${py(data)})
z = ${py(z)}
${id==='tan'?`from itertools import combinations
def count(r,cols):
    return np.all(X[:,cols]==r[cols],axis=1).sum()
def weight(edge):
    i,j = edge
    return np.mean([np.log2(count(r,[3,i,j])*count(r,[3])/
        (count(r,[i,3])*count(r,[j,3]))) for r in X])
a,b = sorted(combinations(range(3),2),key=weight,reverse=True)[:2]
roots = list(set(a)&set(b))`:'roots = '+py(roots)}
def score(c,p):
    rows = X[X[:,3]==c]
    s = .5
    for i in ${py(used)}:
        pool = rows if p<0 or i==p else rows[rows[:,p]==z[p]]
>        s *= (1+(pool[:,i]==z[i]).sum())/(len(pool)+2)
    return s
good,bad = [np.mean([score(c,p) for p in roots]) for c in [1,0]]
result = good/(good+bad)`,prob)
      })
  }
  for(const id of ['bayesnet','markov']){
    const directed=id!=='markov'
    define(id,{bayesnet:'贝叶斯网',markov:'马尔可夫网'}[id],'概率推断',
      directed?'草地湿了，是下雨还是洒水？':'只知道一个节点，信息能传多远？',
      directed?'已知草地湿了，再得知洒水器开启，比较下雨概率。':'相邻状态相同时权重更高。改变相邻偏好，看最远节点的反应。',
      directed?'下雨先验':'相同权重',directed?[.25,.5,.1]:[3,1,8],directed?['没有证据','草地湿了','洒水也开着']:['没有证据','左端为 1','中间为 0'],(t,v)=>{
        const states=seq(8,i=>[i>>2,i>>1&1,i&1]),stage=t
        const weight=([a,b,c])=>{
          if(!directed)return (stage>0&&!a||stage===2&&b)?0:(a===b?v:1)*(b===c?v:1)
          const p=[.03,.8,.9,.98][2*a+b]
          return (stage>0&&!c||stage===2&&!b)?0:(a?v:1-v)*(b?.35:.65)*(c?p:1-p)
        }
        const w=states.map(weight),freq=T(states).map(col=>dot(w,col)/sum(w))
        const labels=directed?['下雨','洒水','草湿']:['左端','中间','右端']
        const coords=directed?[[125,40],[495,40],[310,128]]:[[110,85],[310,85],[510,85]]
        const chart=(directed?line(125,40,310,128)+line(495,40,310,128)+txt(241,99,'↘',D,24)+txt(379,99,'↙',D,24):line(110,85,510,85))+
          join(coords,([x,y],i)=>nodeBox(x,y,labels[i],colors[i]))+bars(freq.map((p,i)=>[labels[i],p,colors[i],pct(p)]),166,183)
        return frame(chart,'条长为给定证据后节点取真的概率',
          directed?'保留符合证据的可能':'把相邻关系乘起来',
          (directed?'洒水概率为 35%。无水源、只洒水、只下雨、两者都有时，草湿概率依次为 3%、80%、90%、98%。':'枚举三个开关的八种组合。每条边相同就乘 '+v+'，不同乘 1。')+'排除与证据矛盾的组合，再把剩余权重归一化。',
          directed?{下雨:pct(freq[0]),洒水:pct(freq[1])}:{左端:pct(freq[0]),右端:pct(freq[2])},
          directed?'联合概率 = P(雨) × P(洒水) × P(草湿状态 | 雨, 洒水)':'联合概率 ∝ 左边权重 × 右边权重',`
from itertools import product
stage = ${stage}
v = ${v}
def weight(a,b,c):
${directed?`    if (stage and not c) or (stage==2 and not b): return 0
    p = [.03,.8,.9,.98][2*a+b]
    return (v if a else 1-v)*(.35 if b else .65)*(p if c else 1-p)`:`    if (stage and not a) or (stage==2 and b): return 0
    return (v if a==b else 1)*(v if b==c else 1)`}
X = np.array(list(product(range(2),repeat=3)))
w = np.array([weight(*r) for r in X])
>result = w@X/w.sum()`,freq)
      })
  }
}
