{
  // 离散属性的多叉划分。最后一列是标签。
  const data=['1101','1011','1011','1101','1101','1010','1010','1110','1110','0110','1100','0010'].map(s=>Array.from(s,Number))
  const names=['青绿','蜷缩','浊响']
  const entropy=p=>p===0||p===1?0:-p*Math.log2(p)-(1-p)*Math.log2(1-p)
  for(const ratio of [false,true]){
    define(ratio?'c45':'id3',ratio?'C4.5 决策树':'ID3 决策树','分类','拿到一个新瓜，树会依次问什么？',
      '换一个瓜，看蓝色路径。训练用的 12 个瓜保持不变。叶子按多数表决，平票时判坏瓜。',
      '待测瓜',['青绿蜷缩','青绿舒展','浅色舒展'],['选第一问','长出第一层','继续细分','沿树判断'],(t,_,q)=>{
        const query=[[1,1,0],[1,0,1],[0,0,1]][q]
        const H=rows=>entropy(mean(rows.map(r=>r[3])))
        function grow(rows,depth){
          const p=mean(rows.map(r=>r[3]))
          const leaf={pred:+(p>.5),n:rows.length}
          if(!depth||!p||p===1)return leaf
          const options=[]
          for(const j of seq(3)){
            const parts=[0,1].map(v=>rows.filter(r=>r[j]===v))
            if(!parts.every(r=>r.length))continue
            const g=H(rows)-sum(parts.map(r=>r.length*H(r)))/rows.length
            options.push({j,parts,g,rate:g/entropy(parts[0].length/rows.length)})
          }
          if(!options.length)return leaf
          const avg=mean(options.map(a=>a.g))
          const score=a=>ratio?(a.g>=avg?a.rate:-1):a.g
          const chosen=options[best(options.map(score))]
          if(chosen.g<1e-10)return leaf
          return {j:chosen.j,options,avg,kids:chosen.parts.map(r=>grow(r,depth-1))}
        }
        const tree=grow(data,Math.max(1,t))
        const trace=[]
        let end=tree
        while(end.kids){
          trace.push((query[end.j]?'':'不')+names[end.j])
          end=end.kids[query[end.j]]
        }
        function draw(n,x,y,dx,active){
          const color=active?B:M
          const w=Math.min(114,dx*3.3)
          if(!n.kids)return nodeBox(x,y,n.pred?'好瓜':'坏瓜',n.pred?G:O,w)+txt(x,y+42,n.n+' 个',M,15)
          return join(n.kids,(child,i)=>{
            const u=x+(i?dx:-dx),on=active&&i===query[n.j]
            return line(x,y+21,u,y+57,on?B:'#c0cde0',on?4:2)+
              txt((x+u)/2+(i?13:-13),y+38,i?'是':'否',on?B:M,14)+draw(child,u,y+80,dx/2,on)
          })+nodeBox(x,y,names[n.j]+'？',color,w)
        }
        const first=names[tree.j]
        const chart=t?draw(tree,310,34,152,true):nodeBox(310,50,'先问是否'+first,B,200)+
          bars(tree.options.map(a=>[names[a.j],ratio?a.rate:a.g,a.j===tree.j?B:ratio&&a.g<tree.avg?'#a4b2cb':G]),90,235,.32)
        const pick=end.pred?'好瓜':'坏瓜'
        const rule=ratio?'先排除信息增益低于平均的属性，再选增益率最高的。':'选择分完组后最能减少混杂的属性。'
        return frame(chart,t?'蓝线是新瓜走过的路径，叶子下方是训练样本数':'每个问题都在同一批瓜上试一次，条越长得分越高',
          t?(t===3?'最终判为':'目前判为')+pick:'先问是否'+first,
          t?'新瓜的特征是'+query.map((v,i)=>(v?'':'不')+names[i]).join('、')+'。这条路径为 '+trace.join(' → ')+'。'+(t===3?'同样的特征无法继续区分时，用叶子里更多的那一类。':'下一层只在各自分支里重新选问题。'):rule,
          {第一问:first,当前层数:t,预测:t?pick:'待分支'},(ratio?'增益率 = 信息增益 ÷ 分支熵':'信息增益 = 原熵 − 两组的加权平均熵')+'<br>'+rule,`
X = np.array(${py(data)})
query = ${py(query)}
def entropy(p):
    return -p*np.log2(p)-(1-p)*np.log2(1-p) if 0<p<1 else 0
def grow(rows,depth):
    p = rows[:,3].mean()
    options = []
    for j in range(3):
        groups = [rows[rows[:,j]==v] for v in (0,1)]
        if not all(map(len,groups)): continue
        rest = sum(len(g)*entropy(g[:,3].mean()) for g in groups)/len(rows)
        gain = entropy(p)-rest
        options.append((j,groups,gain,gain/entropy(len(groups[0])/len(rows))))
    if not depth or not options: return int(p>.5)
    avg = np.mean([a[2] for a in options])
>    j,groups,gain,_ = max(options,key=lambda a: ${ratio?'a[3] if a[2]>=avg else -1':'a[2]'})
    if gain<1e-10: return int(p>.5)
    return j,[grow(g,depth-1) for g in groups]
tree = grow(X,${Math.max(1,t)})
result = tree[0]
${t?`while isinstance(tree,tuple):
    j,kids = tree
>    tree = kids[query[j]]
result = tree`:''}`,t?end.pred:tree.j)
      })
  }
  const pts=[[-2,1],[-1.5,.3],[-1,-1],[-.6,-1.6],[.2,-1.2],[.9,-1.7],[2.2,-1.3],[1.6,-.5],[1.2,.2],[.2,.9],[-.6,1.6],[-1,1.8]]
  for(const hybrid of [false,true]) define(hybrid?'hybrid':'oblique',hybrid?'混合决策树':'斜决策树','分类',
    hybrid?'让一个节点能画出多段边界，会分出什么形状？':'同一刀同时看两个特征，能不能一次分清？',
    '播放会依次尝试三个根节点规则，最后选错分最少的。这里只长一层。','数据偏移',[0,.6,-.6],['竖切','横切',hybrid?'非线性切分':'斜切','比较错分'],(t,v)=>{
      const fs=[([a])=>a,([,b])=>b,([a,b])=>hybrid?Math.max(0,a)+Math.max(0,-a)+Math.max(0,b)+Math.max(0,-b)-2.3:a+b]
      const y=pts.map(z=>+(fs[2](z)>v)),err=fs.map(f=>pts.filter((z,i)=>+(f(z)>0)!==y[i]).length),k=t===3?low(err):t
      return frame(surface(pts,y,z=>+(fs[k](z)>0)),'底色为叶子预测，点颜色为真实类别','一条规则，两个叶子',
        hybrid?'第三个候选节点用四个固定 ReLU 单元算出 |x| + |y|，一次把内外两块分开。':'竖切只看 x，横切只看 y。把两项相加再比较，就能倾斜边界。',{竖切错分:err[0],横切错分:err[1],当前错分:err[k]},
        '走向橙色叶子 ⇔ '+['x > 0','y > 0',hybrid?'|x| + |y| > 2.3':'x + y > 0'][k],`
x,y = np.array(${py(pts)}).T
target = np.array(${py(y)})
rules = np.array([x,y,${hybrid?'abs(x)+abs(y)-2.3':'x+y'}])
>errors = ((rules>0)!=target).sum(1)
result = errors[${t===3?'errors.argmin()':k}]`,err[k])
    })
  const x=seq(10),y=[-1,-1,1,1,-1,-1,-1,1,1,1]
  const steps=seq(7,i=>'第 '+(i+1)+' 轮')
  define('ada','AdaBoost','分类','上一轮分错的点，下一轮能得到更多关注吗？','看黑圈和点的大小。错分点的权重会在下一轮变大，新的树桩可能换切口。','缩放系数',[1,.5,.25],steps,(t,v)=>{
    let w=x.map(()=>.1),score=x.map(()=>0),j,e,a,h
    const rules=seq(18,i=>x.map(z=>(z>i%9?1:-1)*(i<9?1:-1)))
    for(let r=0;r<=t;r++){
      const errors=rules.map(row=>sum(w.filter((_,i)=>row[i]!==y[i])))
      j=low(errors.map(q=>+q.toFixed(10)));h=rules[j];e=errors[j]
      a=v*.5*Math.log((1-e)/e)
      score=score.map((s,i)=>s+a*h[i])
      if(r<t){
        const z=w.map((q,i)=>q*Math.exp(-a*y[i]*h[i]))
        w=z.map(q=>q/sum(z))
      }
    }
    const chart=txt(310,45,'本轮树桩 · 底色表示它的预测')+line(67+54*(j%9+.5),67,67+54*(j%9+.5),202,D,3,'6 4')+
      join(x,i=>{
        const u=67+i*54,r=6+30*w[i]
        return rect(u-24,76,48,110,(h[i]>0?O:B)+'22')+ball(u,131,r,y[i]>0?O:B,h[i]!==y[i]?D:'white',3)+txt(u,211,pct(w[i]),M,14)+ball(u,297,14,score[i]>=0?O:B)
      })+txt(310,262,'累积加权表决')
    return frame(chart,'点越大权重越高，黑圈为本轮树桩错分','优先修正高权重点','枚举切口和方向，挑加权错误率最低的一刀。错误率越小，这一票越重。下方是迄今所有树桩的共同判断。',
      {加权错误:pct(e),本轮票重:fmt(a),集成错分:x.filter(i=>(score[i]>=0)!==(y[i]>0)).length},'票重 α = 缩放系数 × ½ ln((1−错误率) / 错误率)<br>错分权重乘 eᵅ，分对乘 e⁻ᵅ，然后归一化。',`
x = np.arange(10)
y = np.array(${py(y)})
H = np.array([s*np.where(x>k,1,-1) for s in [1,-1] for k in range(9)])
w = np.ones(10)/10
score = np.zeros(10)
for _ in range(${t+1}):
    err = (H!=y)@w
    j = np.argmin(err.round(10))
    a = ${v}*.5*np.log((1-err[j])/err[j])
    score += a*H[j]
>    w *= np.exp(-a*y*H[j])
    w /= w.sum()
result = score`,score)
  })
  define('forest','随机森林','分类',
    '每次分裂只能看一个随机特征，树会怎样投票？',
    '黑点是待分类样本。数字是这一棵树抽到该点的次数，0 表示未抽到。切换查询点再看投票。','查询点',['Q1','Q2','Q3'],steps,(t,_,q)=>{
      const X=pts,Y=X.map(([x,y])=>+(x>.5||y>.85)),Q=[[-1,-.4],[1.9,.3],[-1.65,.06]][q]
      let seed=781
      const rand=n=>Math.floor((seed=seed*16807%2147483647)/2147483647*n)
      const samples=seq(t+1,()=>[seq(12,()=>rand(12)),seq(3,()=>rand(2))])
      const g=a=>{const p=mean(a.map(i=>Y[i]));return a.length*p*(1-p)}
      function grow(a,r,j=0){
        const k=mean(a.map(i=>Y[i]))>=.5?1:0
        if(j>2||!g(a)) return ()=>k
        let opt=Infinity,cut
        const d=r[j]
        for(const z of [...new Set(a.map(i=>X[i][d]))].sort((a,b)=>a-b).slice(0,-1)){
          const l=a.filter(i=>X[i][d]<=z),h=a.filter(i=>X[i][d]>z)
          if(g(l)+g(h)<opt-1e-9){opt=g(l)+g(h);cut=[z,l,h]}
        }
        if(!cut)return ()=>k
        const [z,l,h]=cut,L=grow(l,r,2*j+1),R=grow(h,r,2*j+2)
        return p=>p[d]<=z?L(p):R(p)
      }
      const trees=samples.map(([a,r])=>grow(a,r)),votes=trees.map(f=>f(Q)),[a,r]=samples[t]
      const chart=surface(X,Y,trees[t],ball(310+Q[0]*72,180-Q[1]*72,10,D))+join(X,([x,y],i)=>txt(x*72+326,177-y*72,a.filter(j=>i===j).length,D,16))
      return frame(chart,'底色是当前树的分区，黑点 Q 接收每棵树的一票','这一棵投'+(votes[t]?'橙':'蓝')+'色',
        '从 12 个点有放回地抽 12 次，生长最多两层。'+'本棵根节点只看 '+['x','y'][r[0]]+'，子节点重新随机选特征。'+'最后每棵树各投一票。',
        {蓝票:votes.length-sum(votes),橙票:sum(votes),结果:mean(votes)===.5?'平票':mean(votes)>.5?'橙类':'蓝类'},'等权投票 · '+votes.map(v=>v?'橙':'蓝').join('  +  '),`
X = np.array(${py(X)})
y = np.array(${py(Y)})
# 固定抽样编号与每个分支的随机特征，方便逐棵对照
draws = ${py(samples)}
def g(a):
    p = y[a].mean()
    return len(a)*p*(1-p)
def vote(a,r,q,j=0):
    if j>2 or g(a)==0:
        return int(y[a].mean()>=.5)
    best = float('inf')
    d = r[j]
    for z in np.unique(X[a,d])[:-1]:
        l,h = a[X[a,d]<=z],a[X[a,d]>z]
        if g(l)+g(h)<best-1e-9:
            best = g(l)+g(h)
            branch = (l,2*j+1) if q[d]<=z else (h,2*j+2)
    if best==float('inf'): return int(y[a].mean()>=.5)
    return vote(branch[0],r,q,branch[1])
>result = [vote(np.array(a),r,${py(Q)}) for a,r in draws]`,votes)
    })
  define('xgboost','XGBoost','分类','同样分错，为什么每一轮修正的幅度不同？','试着增大叶子惩罚。紫色条表示本轮树的修正，绿线是更新后的概率。','叶子惩罚 λ',[1,.1,4],steps,(t,v)=>{
    let F=x.map(()=>0),k,W
    const Y=y.map(i=>+(i>0))
    for(let r=0;r<=t;r++){
      const p=F.map(sig),g=p.map((a,i)=>a-Y[i]),h=p.map(a=>a*(1-a))
      const leaf=(i,j)=>[sum(g.slice(i,j)),sum(h.slice(i,j))+v]
      const pairs=seq(9,i=>[leaf(0,i+1),leaf(i+1,10)])
      k=best(pairs.map(pair=>sum(pair.map(([g,h])=>g*g/h))))
      W=pairs[k].map(([g,h])=>-g/h)
      F=F.map((z,i)=>z+.6*W[+(i>k)])
    }
    const chart=line(30,245,590,245,M)+line(68+k*56,24,68+k*56,337,D,2,'5 5')+
      join(x,i=>ball(40+56*i,190-150*Y[i],9,Y[i]?O:B)+rect(26+56*i,245-Math.max(0,.6*W[+(i>k)]*57),28,Math.abs(.6*W[+(i>k)]*57),P,3))+
      path(x.map(i=>[40+56*i,190-150*sig(F[i])]))+txt(310,352,'本轮修正（对数几率）',P,16)
    return frame(chart,'橙点目标为 1，蓝点为 0，虚线是本棵树的切口','用斜率和曲率算每片叶子',
      '先计算每个点还要修多少，再用概率的曲率调整步幅。比较所有切口，选两边二阶得分之和最高的一刀。这里固定每轮一刀，学习率 0.6。',{左叶:fmt(W[0]),右叶:fmt(W[1]),判对:x.filter(i=>+(F[i]>=0)===Y[i]).length+'/10'},
      'g = p − y，h = p(1 − p)<br>叶值 = −Σg / (Σh + λ)<br>新得分 = 旧得分 + 0.6 × 叶值',`
y = np.array(${py(Y)})
F = np.zeros(10)
for _ in range(${t+1}):
    p = 1/(1+np.exp(-F))
    g,h = p-y,p*(1-p)
    def leaf(i,j):
        return g[i:j].sum(),h[i:j].sum()+${v}
    pairs = [(leaf(0,k),leaf(k,10)) for k in range(1,10)]
    k = np.argmax([sum(a*a/b for a,b in pair) for pair in pairs])
>    w = np.array([-a/b for a,b in pairs[k]])
    F += .6*w[(np.arange(10)>k).astype(int)]
result = F`,F)
  })
}
