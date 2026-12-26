{
  const pts=[[1,2],[1.5,1.4],[1.8,2.45],[2.4,1.7],[2.9,2.45],[3.7,2.9],[4.5,2.5],[5.35,2],[6.2,2.3],[6.7,1.6],[7.45,2],[7,2.9],[6.2,3.2],[7.9,3.35],[3,4.3],[5.2,.4]]
  const X=a=>35+a*65,Y=b=>340-b*65
  const link=(a,b,c,w)=>line(X(a[0]),Y(a[1]),X(b[0]),Y(b[1]),c,w)
  const pt=([a,b],c,r=9,s='white')=>ball(X(a),Y(b),r,c,s)
  define('dbscan','DBSCAN 密度聚类','聚类','一串点能把两团样本连起来吗？','尝试增大半径。边缘点可以被收进簇，只有核心点才能继续向外扩张。半径内至少要有 4 点，含自己。','邻域半径',[1.05,.78,1.65],pts.map((_,i)=>'访问 '+(i+1)),(t,v)=>{
    const near=pts.map(z=>seq(pts.length).filter(i=>d2(pts[i],z)<=v*v+1e-10)),labels=pts.map(()=>-2)
    const seen=new Set(),queue=[]
    let k=-1,u
    for(let i=0;i<=t;i++){
      while(queue.length&&seen.has(queue[0])) queue.shift()
      const fresh=!queue.length
      u=fresh?labels.findIndex((_,j)=>!seen.has(j)):queue.shift()
      seen.add(u)
      if(fresh) labels[u]=near[u].length>=4?++k:-1
      if(near[u].length>=4) for(const j of near[u]){
        if(labels[j]<0)labels[j]=k
        if(!seen.has(j))queue.push(j)
      }
    }
    const spot=([a,b],c,r,s='white')=>ball(114+a*46,269-b*46,r,c,s)
    return frame(grid()+spot(pts[u],B+'15',46*v,B)+join(pts,(p,i)=>spot(p,labels[i]===-2?'#b5c3d9':labels[i]===-1?'white':colors[labels[i]],seen.has(i)&&near[i].length>=4?12:8,labels[i]===-1?M:'white'))+spot(pts[u],'none',16,D),
      '灰点未归类，空心暂记噪声，黑圈为当前点，大彩点为已访问核心','圈内有 '+near[u].length+' 个点',
      near[u].length>=4?'满足密度要求，把未归类的邻居染成同色。接下来依次访问这些邻居。':labels[u]===-1?'附近点太少，暂记为噪声。如果后面被核心点覆盖，仍能加入簇。':'它已被核心点覆盖，但邻居不足，扩张在这里停下。',
      {已访问:seen.size,当前簇数:k+1,暂记噪声:labels.filter(i=>i===-1).length},'核心条件 · 距离 ≤ '+v+' 的样本数 ≥ 4',`
X = np.array(${py(pts)})
labels = np.full(len(X),-2)
seen, queue, k = set(), [], -1
for _ in range(${t+1}):
    queue = [i for i in queue if i not in seen]
    fresh = not queue
    i = min(set(range(len(X)))-seen) if fresh else queue.pop(0)
    seen.add(i)
    near = np.where(((X-X[i])**2).sum(1)<=${v}**2+1e-10)[0]
    if fresh:
        if len(near)>=4:
            k += 1
            labels[i] = k
        else: labels[i] = -1
>    if len(near)>=4:
        for j in near:
            if labels[j]<0: labels[j] = k
            if j not in seen: queue.append(j)
result = labels`,labels)
  })
  define('agnes','AGNES 层次聚类','聚类','每次只合并最近的两簇，最后谁和谁先成组？','沿着下方的树向上读。高度表示合并距离，切换距离定义比较顺序。','簇间距离',['单链接','全链接','平均链接'],seq(8,i=>i?'合并 '+i:'各自成簇'),(t,v,q)=>{
    const A=[pts[0],pts[2],pts[3],pts[5],pts[6],pts[9],pts[12],pts[13]]
    let groups=A.map((_,i)=>[i]),nodes=groups.map((_,i)=>[65+i*70,321]),tree='',dist=0
    for(let r=0;r<t;r++){
      let a,b
      dist=Infinity
      groups.forEach((g,i)=>groups.slice(i+1).forEach((h,j)=>{
        const ds=g.flatMap(k=>h.map(l=>Math.sqrt(d2(A[k],A[l]))))
        const z=[Math.min(...ds),Math.max(...ds),mean(ds)][q]
        if(z<dist-1e-10){dist=z;a=i;b=j+i+1}
      }))
      const [x,y]=nodes[a],[u,w]=nodes[b],z=321-dist*21
      tree+=path([[x,y],[x,z],[u,z],[u,w]],r===t-1?P:M,3)
      groups[a].push(...groups[b]);groups.splice(b,1);nodes[a]=[(x+u)/2,z];nodes.splice(b,1)
    }
    return frame(tree+join(A,([x,y],i)=>{
      const c=colors[groups.findIndex(g=>g.includes(i))]
      return ball(X(x),174-y*38,15,c)+txt(X(x),180-y*38,i+1,'white',15)+txt(65+i*70,343,i+1,c)
    }),'上方为原始位置，下方为合并树，紫线是最新合并','还剩 '+groups.length+' 簇','先计算每对簇之间的距离。'+['只看最近的一对点，容易连成长链。','看最远的一对点，偏好紧凑的簇。','将跨簇的每对点都算进去，再取平均。'][q],
      {已合并:t,簇数:groups.length,本次距离:fmt(dist)},'两簇距离 = 跨簇点间距离的'+['最小值','最大值','均值'][q],`
X = np.array(${py(A)})
groups = [[i] for i in range(len(X))]
result = 0
for _ in range(${t}):
    result = np.inf
    for i,g in enumerate(groups):
        for j in range(i+1,len(groups)):
            ds = np.linalg.norm(X[g,None]-X[groups[j]],axis=2)
>            d = np.${['min','max','mean'][q]}(ds)
            if d<result-1e-10: result,a,b = d,i,j
    groups[a].extend(groups.pop(b))`,dist)
  })
  for(const som of [true,false]) define(som?'som':'lvq',som?'SOM 自组织映射':'LVQ 学习向量量化',som?'聚类 降维':'分类',
    som?'一排相连的神经元，怎样贴上数据的形状？':'遇到不同类的样本，原型该向哪边走？',
    som?'线代表固定的神经元顺序。获胜者移动最多，序号靠近的也会跟着移动。':'黑圈是本次样本。观察大点移动的方向，同类拉近，异类推远。',
    '学习率',[.3,.12,.48],seq(20,i=>'更新 '+(i+1)),(t,v)=>{
      const A=som?seq(18,i=>[4.4+3.5*Math.cos(i*Math.PI/17),1+3*Math.sin(i*Math.PI/17)]):pts.slice(0,14)
      const W=som?seq(6,i=>[2+i,.8]):[[3.8,2.5],[5.6,2.4]]
      let j,k,old,sign
      const order=seq(t+1,i=>som?i*7%18:(6+i*5)%14)
      for(j of order){
        k=low(W.map(r=>+d2(r,A[j]).toFixed(10)))
        old=W[k].slice()
        sign=som||+(j>=6)===k?1:-1
        W.forEach((r,i)=>{
          const fac=som?Math.exp(-((i-k)**2)/2):+(i===k)
          r.forEach((a,l)=>r[l]+=v*sign*fac*(A[j][l]-a))
        })
      }
      const view=grid()+join(A,(p,i)=>pt(p,som?M:i<6?B:O,7))+pt(A[j],'none',14,D)+link(old,W[k],P,6)+pt(old,'white',6,P)+
        (som?path(W.map(([x,y])=>[X(x),Y(y)]),G,3):'')+join(W,(p,i)=>pt(p,som?G:colors[i],14,i===k?D:'white')+txt(X(p[0]),Y(p[1])+5,i+1,'white',15))
      return frame(view,'黑圈小点为输入，编号为原型，紫线记录获胜者本次位移',som?'带动相邻神经元':sign>0?'同类，拉近':'异类，推远',
        '按固定顺序送入样本，先选欧氏距离最近的编号 '+(k+1)+'。'+(som?'沿链条离它越远，更新幅度越小。':'只有它会移动，其他原型留在原地。'),{获胜者:k+1,移动距离:fmt(Math.sqrt(d2(old,W[k]))),学习率:v},
        som?'新位置 = 旧位置 + 学习率 × 邻域权重 × (样本 − 旧位置)':'新原型 = 旧原型 '+(sign>0?'+':'−')+' 学习率 × (样本 − 旧原型)',`
X = np.array(${py(A)})
W = np.array(${py(som?seq(6,i=>[2+i,.8]):[[3.8,2.5],[5.6,2.4]])},float)
for j in ${py(order)}:
    k = np.argmin(((W-X[j])**2).sum(1).round(10))
    ${som?'h = np.exp(-(np.arange(len(W))-k)**2/2)':'h = np.eye(2)[k]*(1 if int(j>=6)==k else -1)'}
>    W += ${v}*h[:,None]*(X[j]-W)
result = W`,W)
    })
  define('gmm','GMM 高斯混合聚类','聚类','两个山峰重叠的地方，样本应该归谁？','看靠近中间的双色小条。每次先按当前山峰分配概率，再让两座山按各自收到的份额移动。','初始标准差',[2,1,3],seq(12,i=>(i%2?'M 步':'E 步')+' · 第 '+(1+(i>>1))+' 轮'),(t,v)=>{
    const A=[1,1.3,1.8,2.3,2.5,3,3.7,4.8,5.8,6.7,7,7.8,8.4,8.8,9]
    let m=[1,6],s=[v,v],p=[.5,.5],R
    const density=(x,j)=>p[j]*Math.exp(-.5*((x-m[j])/s[j])**2)/(s[j]*Math.sqrt(2*Math.PI))
    for(let i=0;i<=t;i++){
      if(i%2===0)R=A.map(x=>density(x,0)/(density(x,0)+density(x,1)))
      else [R,R.map(r=>1-r)].forEach((w,j)=>{
        m[j]=dot(A,w)/sum(w)
        s[j]=Math.sqrt(dot(A.map(x=>(x-m[j])**2),w)/sum(w))
        p[j]=mean(w)
      })
    }
    const chart=line(30,265,590,265,M)+join([0,1],j=>path(seq(161,i=>[30+i*3.5,265-density(i/16,j)*1020]),colors[j])+txt(30+m[j]*56,30,fmt(m[j]),colors[j]))+
      join(A,(x,i)=>rect(24+x*56,277,12,48,O,2)+rect(24+x*56,277,12,48*R[i],B,2)+ball(30+x*56,265,6,i===7?D:M))
    return frame(chart,'曲线含混合权重，色条表示最近一次 E 步分配，黑点为 4.8',t%2?'用份额更新两座山':'每个点都能属于两边',
      t%2?'按各点的份额重算均值、方差和混合权重。下方色条暂时保留，下一步才会更新。':'对每个点比较两条曲线的高度。蓝色占总高度的比例，就是它分给蓝组的份额。',{蓝均值:fmt(m[0]),橙均值:fmt(m[1]),黑点蓝份额:pct(R[7])},
      t%2?'新均值 = Σ(份额 × 位置) / Σ份额':'蓝份额 = 蓝高度 / (蓝高度 + 橙高度)',`
x = np.array(${py(A)})[:,None]
m,s,p = np.array([1.,6.]), np.array([${v}.,${v}.]), np.array([.5,.5])
for i in range(${t+1}):
    if i%2==0:
        h = p*np.exp(-.5*((x-m)/s)**2)/s
${t%2?'':'>'}        R = h/h.sum(1,keepdims=True)
    else:
${t%2?'>':''}        m = (R*x).sum(0)/R.sum(0)
        s = np.sqrt((R*(x-m)**2).sum(0)/R.sum(0))
        p = R.mean(0)
result = [*m,R[7,0]]`,[...m,R[7]])
  })
}
