{
  const ring=[[0,0],[.7,.35],[-.65,.5],[.1,-.7],[-.6,-.4],[.6,-.35],[2,1],[-2,.9],[0,1.8],[.2,-1.9],[-2.5,-1],[2.3,-1.2]]
  const split=[[-2,1],[-2,-1],[-1,.4],[-1.5,-.7],[-.6,-1],[1.35,1.45],[2,1],[2,-1],[1,.6],[1.4,-.6],[.8,-1.6],[.4,1]]
  const y=seq(12,i=>i<6?0:1)
  for(const kernel of [false,true]) {
    define(kernel?'ksvm':'softsvm',kernel?'核 SVM':'软间隔 SVM','分类',
      kernel?'内圈和外圈，能用弯曲的边界分开吗？':'为了一个离群点，值得把整条边界扭过去吗？',
      kernel?'增大核宽度，比较黑圈数量。高斯核让相近样本的影响重叠。':'观察右上方的蓝点。调大 C 会加重对间隔不足的惩罚。',
      kernel?'核宽度':'惩罚 C',kernel?[1,.4,2.3]:[.3,.05,5],[1,2,5,15,60].map(n=>'扫描 '+n+' 轮'),(t,v)=>{
        const X=kernel?ring:split,C=kernel?5:v, n=X.length,Y=y.map(a=>2*a-1),rounds=[1,2,5,15,60][t]
        const K=(a,b)=>kernel?Math.exp(-d2(a,b)/(2*v*v)):dot(a,b)
        const A=mat(n,(i,j)=>K(X[i],X[j])),alpha=seq(n,()=>0)
        let b=0
        const score=r=>b+sum(alpha.map((a,i)=>a*Y[i]*r[i]))
        // 成对更新，始终保持 Σ αᵢyᵢ = 0。
        for(let r=0;r<rounds;r++) for(let i=0;i<n;i++) for(let j=i+1;j<n;j++){
          const u=alpha[i],w=alpha[j],s=Y[i]*Y[j],ei=score(A[i])-Y[i],ej=score(A[j])-Y[j]
          const L=Math.max(0,s===1?u+w-C:w-u),H=Math.min(C,s===1?u+w:C+w-u)
          const d=Math.min(H,Math.max(L,w+Y[j]*(ei-ej)/(A[i][i]+A[j][j]-2*A[i][j])))-w
          if(Math.abs(d)<1e-9) continue
          alpha[i]-=s*d;alpha[j]+=d
          const bi=b-ei+Y[j]*d*(A[i][i]-A[i][j]),bj=b-ej+Y[j]*d*(A[i][j]-A[j][j])
          const free=k=>alpha[k]>1e-8&&alpha[k]<C-1e-8
          b=free(i)?bi:free(j)?bj:(bi+bj)/2
        }
        const f=z=>score(X.map(a=>K(z,a)))
        const margin=A.map((r,i)=>Y[i]*score(r)),loss=sum(margin.map(q=>Math.max(0,1-q)))
        return frame(surface(X,y,z=>+(f(z)>=0),join(X,([x,z],i)=>alpha[i]>1e-6?ball(310+x*72,180-z*72,14,'none',D):'')),
          '底色是预测，点是标签，黑圈表示当前系数非零',kernel?'每个黑圈贡献一块局部影响':'允许点进入间隔',
          'SMO 每次一起改两个系数。'+(kernel?'把各点的高斯响应乘上带符号的系数再相加，零分线就是边界。':'分对也可能有损失。带符号得分不到 1 就要补差额。')+'这里按固定轮数近似求解。',{非零系数:alpha.filter(a=>a>1e-6).length,判对:margin.filter(m=>m>0).length+'/12',间隔损失:fmt(loss)},
          kernel?'f(x) = Σ αᵢ yᵢ exp(−距离² / 2σ²) + b':'目标 = ½ ‖w‖² + C Σ max(0, 1 − yᵢ fᵢ)',`
X = np.array(${py(X)})
y = np.repeat([-1,1],6)
C = ${C}
A = ${kernel?'np.exp(-((X[:,None]-X)**2).sum(2)/(2*'+v+'**2))':'X @ X.T'}
a = np.zeros(len(X))
b = 0
def free(i):
    return 1e-8 < a[i] < C-1e-8
for _ in range(${rounds}):
    for i in range(len(X)):
        for j in range(i+1,len(X)):
            u,w = a[i],a[j]
            s = y[i]*y[j]
            E = A@(a*y)+b-y
            L,H = (u+w-C,u+w) if s==1 else (w-u,C+w-u)
            eta = A[i,i]+A[j,j]-2*A[i,j]
            d = np.clip(w+y[j]*(E[i]-E[j])/eta,max(L,0),min(C,H))-w
            if abs(d)<1e-9: continue
>            a[i] -= s*d
>            a[j] += d
            p = b-E[i]+y[j]*d*(A[i,i]-A[i,j])
            q = b-E[j]+y[j]*d*(A[i,j]-A[j,j])
            b = p if free(i) else q if free(j) else (p+q)/2
result = np.maximum(0,1-y*(A@(a*y)+b)).sum()`,loss)
      })
  }
  define('klda','核 LDA','分类 降维','怎样让围成一圈的同类投到一起？','改变二次项的权重。最后一步使用带小幅稳定项的 Fisher 方向。','核参数 γ',[1,.2,2],['原始横轴','映到二次特征','求判别方向'],(t,v)=>{
    // (1+γ x·z)² 的显式特征，常数项在中心化后抵消。
    const phi=([a,b])=>[Math.sqrt(2*v)*a,Math.sqrt(2*v)*b,v*a*a,v*b*b,Math.SQRT2*v*a*b]
    const A=ring.map(phi), m=[0,1].map(c=>T(A.filter((_,i)=>y[i]===c)).map(mean))
    const U=T(A.map((r,i)=>r.map((z,j)=>z-m[y[i]][j])))
    const w=[[1,0,0,0,0],[0,0,1,0,0],solve(mat(5,(i,j)=>dot(U[i],U[j])+.1*(i===j)),m[1].map((z,i)=>z-m[0][i]))][t]
    const mid=mean(m.map(r=>dot(w,r))),f=x=>dot(phi(x),w)-mid
    const right=ring.filter((x,i)=>+(f(x)>=0)===y[i]).length
    return frame(surface(ring,y,x=>+(f(x)>=0)),'点是标签，底色按投影与两类均值中点比较',['只看 x','只看 x²','把五项组合起来'][t],
      '二次核隐含了横纵坐标、平方项和交叉项。在这些特征里找一条投影轴，回到原图就能得到弯曲的边界。',{投影维数:1,判对:right+'/12'},
      'K(x,z) = (1 + γ xᵀz)²<br>方向 = (类内散度 + 0.1 I)⁻¹ × 均值差',`
a,b = np.array(${py(ring)}).T
g = ${v}
A = np.c_[a*np.sqrt(2*g),b*np.sqrt(2*g),g*a*a,g*b*b,np.sqrt(2)*g*a*b]
m = A.reshape(2,6,5).mean(1)
y = np.repeat([0,1],6)
U = A-m[y]
>w = [np.eye(5)[0],np.eye(5)[2],np.linalg.solve(U.T@U+.1*np.eye(5),m[1]-m[0])][${t}]
result = ((A@w>=m.mean(0)@w)==y).sum()`,right)
  })
  const groups=[[-2,-1],[-1,1.25],[1.1,1.2],[2,-1]]
  const X=groups.flatMap(([x,z])=>[[x-.5,z-.1],[x+.3,z+.4],[x+.2,z-.3]])
  const Y=X.map((_,i)=>Math.floor(i/3))
  const queries=[[.3,.8],[-1.6,-.2],[1.4,-.4]]
  define('mlda','多类 LDA','分类 降维','四类样本从一个方向看会丢掉什么？','同一协方差、相同先验。比较一维投影和完整二维判别的分区。','聚焦样本',['Q1','Q2','Q3'],['横向投影','纵向投影','二维判别'],(t,_,q)=>{
    const U=T(X.map((r,i)=>r.map((a,j)=>a-groups[Y[i]][j]))),S=mat(2,(i,j)=>dot(U[i],U[j]))
    const f=z=>low(groups.map(g=>{
      const d=z.map((a,i)=>a-g[i])
      return t<2?d[t]**2:dot(d,solve(S,d))
    })),Q=queries[q],win=f(Q)
    return frame(surface(X,Y,f)+ball(310+72*Q[0],180-72*Q[1],10,D),'黑点为查询点，底色为预测，彩点为训练样本','比较到四个中心的距离',
      '前两步只比较轴上的距离。最后一步保留两个方向，按类内散度调整距离，在同类波动小的方向上，偏一点就算离得更远。',{输入维数:2,判别维数:t<2?1:2,查询结果:['蓝','橙','绿','紫'][win]},t<2?'距离² = (投影 − 中心投影)²':'距离² = (x − μ)ᵀ Sᵥ⁻¹ (x − μ)',`
X = np.array(${py(X)})
m = X.reshape(4,3,2).mean(1)
U = X-np.repeat(m,3,axis=0)
d = ${py(Q)}-m
>dist = ${t<2?'d[:,'+t+']**2':'(d*np.linalg.solve(U.T@U,d.T).T).sum(1)'}
result = dist.argmin()`,win)
  })
}
