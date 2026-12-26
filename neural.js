{
  define('bp','多层感知机 MLP','分类','两个输入不同才输出 1，网络怎么学会？','对比标准 BP 和累计 BP。前者每看一行就更新，后者看完四行才按平均梯度更新。','更新方式',['累计 BP','标准 BP'],[0,1,20,100,500,1500].map(i=>i+' 轮'),(t,_,q)=>{
    const X=[[0,0,1],[0,1,1],[1,0,1],[1,1,1]],y=[0,1,1,0]
    const W=[[1.1,-1.3,-.2],[.8,-.9,1.6]],V=[1,1,-1],n=[0,1,20,100,500,1500][t]
    const hidden=x=>[...W.map(w=>sig(dot(w,x))),1],out=x=>sig(dot(hidden(x),V))
    for(let r=0;r<n;r++)for(const batch of q?[[0],[1],[2],[3]]:[[0,1,2,3]]){
      const dW=mat(3,()=>0),dV=[0,0,0]
      for(const i of batch){
        const x=X[i],h=hidden(x),p=out(x),delta=(p-y[i])*p*(1-p)
        h.forEach((a,j)=>{
          dV[j]+=delta*a
          if(j<2)x.forEach((b,k)=>dW[j][k]+=delta*V[j]*a*(1-a)*b)
        })
      }
      V.forEach((a,j)=>V[j]-=4*dV[j]/batch.length)
      W.forEach((w,j)=>w.forEach((a,k)=>w[k]-=4*dW[j][k]/batch.length))
    }
    const p=X.map(out),loss=mean(p.map((a,i)=>(a-y[i])**2/2))
    const chart=join([0,1],i=>join([0,1],j=>line(95,52+i*96,295,52+j*96,W[j][i]>0?B:O,Math.abs(W[j][i])+1))+
      line(295,52+i*96,515,100,V[i]>0?B:O,Math.abs(V[i])+1))+
      join([0,1],i=>nodeBox(95,52+i*96,'输入 '+(i+1),D,96)+nodeBox(295,52+i*96,'隐层 '+(i+1),P,108))+nodeBox(515,100,'输出',G)+
      join(X,(x,i)=>rect(22+i*148,207,132,131,'#e7edfa')+txt(88+i*148,237,x.slice(0,2).join('   ⊕   '))+txt(88+i*148,277,pct(p[i]),(p[i]>=.5)===!!y[i]?G:O,22)+txt(88+i*148,315,'目标 '+y[i],M))
    return frame(chart,'蓝线是正权重，橙线是负权重，越粗绝对值越大，偏置省略','前向算预测，反向调权重',
      '两个隐层单元先组合输入，输出层再组合它们。误差沿连线传回，按每条权重对误差的影响更新。下方四格展示同一网络的四次预测。',
      {训练轮数:n,平均损失:fmt(loss,5),判对:p.filter((a,i)=>+(a>=.5)===y[i]).length+'/4'},'损失 = ½(预测 − 目标)²<br>新权重 = 旧权重 − 4 × 梯度',`
X = np.array(${py(X)})
y = np.array(${py(y)})
W = np.array([[1.1,-1.3,-.2],[.8,-.9,1.6]])
V = np.array([1.,1.,-1.])
def sigmoid(z):
    return 1/(1+np.exp(-z))
def forward(x):
    h = np.c_[sigmoid(x@W.T),np.ones(len(x))]
    return h,sigmoid(h@V)
for _ in range(${n}):
    for i in ${q?'[[0],[1],[2],[3]]':'[[0,1,2,3]]'}:
        h,p = forward(X[i])
        d = (p-y[i])*p*(1-p)
>        dh = d[:,None]*V*h*(1-h)
        W -= 4*dh[:,:2].T@X[i]/len(i)
        V -= 4*h.T@d/len(i)
result = forward(X)[1]`,p)
  })
  for(const lstm of [false,true]){
    const A=[1,0,0,-.35,0,0]
    define(lstm?'lstm':'rnn',lstm?'LSTM 长短期记忆网络':'RNN 循环神经网络','序列 分类',
      lstm?'只改遗忘门，早先的信号能留多久？':'输入归零以后，前一步的影响还在吗？',
      '第 4 步出现反向信号。换一个参数，看看之前的正向信号还能不能影响最终分类。这里用固定权重读取整段序列。',lstm?'遗忘门':'循环权重',[.85,.25,.98],A.map((_,i)=>'时刻 '+(i+1)),(t,v)=>{
        let c=0,h=0
        const history=A.slice(0,t+1).map(a=>{
          c=lstm?v*c+.7*Math.tanh(a+.2*h):a+v*h
          h=(lstm?.9:1)*Math.tanh(c)
          return h
        })
        const X=i=>70+96*i
        const label=h>=0?'正向':'负向'
        return frame(line(25,232,593,232,M,1,'5 5')+join(A,(a,i)=>nodeBox(X(i),54,a,i<=t?B:M,60))+
          path(history.map((z,i)=>[X(i),232-z*115]),G)+join(history,(z,i)=>line(X(i),80,X(i),232-z*115,'#a8bde1',2,'5 4')+ball(X(i),232-z*115,9,i===t?P:G)+txt(X(i),210-z*115,fmt(z),D,16)),
          '上方是依次读到的输入，绿线表示输出 h，虚线为零',t===A.length-1?'序列判为'+label:lstm?'先决定保留多少，再写入新信息':'上一刻的输出回到输入端',
          lstm?'这里固定输入门 0.7、输出门 0.9。遗忘门控制旧记忆的保留比例，候选值由当前输入和上一步输出共同决定。':'上一步的输出乘以循环权重，再加上新输入，经过 tanh 压到 −1 和 1 之间。这一结果还会传到下一步。',
          {输入:A[t],状态:fmt(h,3),当前判断:label},(lstm?'c = 遗忘门 × 旧 c + 0.7 × tanh(x + 0.2 × 旧 h)<br>h = 0.9 × tanh(c)':'h = tanh(x + 循环权重 × 旧 h)')+'<br>分类器读取 h，非负判正向，负值判负向。',`
c = h = 0
for x in ${py(A.slice(0,t+1))}:
>    c = ${lstm?v+'*c + .7*np.tanh(x+.2*h)':'x + '+v+'*h'}
    h = ${lstm?'.9*':''}np.tanh(c)
result = [h, int(h>=0)]`,[h,+(h>=0)])
      })
  }
  define('cnn','CNN 卷积神经网络','分类','看到几格蓝色像素，怎么判断是横条还是竖条？',
    '把竖条移到右边。响应图上的亮格也会移动，看看模型最后的判断变不变。这里使用固定权重演示图像分类。',
    '输入图像',['左侧竖条','横条','右侧竖条'],['读入图像','寻找边缘','汇总局部','预测方向'],(t,_,q)=>{
      const A=mat(6,(i,j)=>+(q===1?i>=2&&i<=3:q===2?j>=3&&j<=4:j>=1&&j<=2))
      const channels=[0,1].map(d=>{
        const K=mat(3,(i,j)=>(d?i:j)-1)
        const F=mat(4,(i,j)=>Math.max(0,sum(K.flatMap((r,k)=>r.map((a,l)=>a*A[i+k][j+l])))))
        const pool=mat(2,(i,j)=>Math.max(...seq(4,k=>F[2*i+(k>>1)][2*j+k%2])))
        return {F,pool,score:sum(pool.flat())}
      })
      const scores=channels.map(c=>c.score),pred=best(scores),label=['竖条','横条'][pred]
      const tile=(a,x,y,w,c)=>join(a,(r,i)=>join(r,(v,j)=>rect(x+w*j,y+w*i,w-2,w-2,v?c:'#e1e8f4',4)+txt(x+w*(j+.5)-1,y+w*(i+.5)+5,v,v?'white':D,15)))
      const chart=txt(112,68,'输入图像')+tile(A,22,90,30,B)+join(channels,({F,pool,score},i)=>{
        const y=50+164*i,c=i?P:G
        return txt(321,y-17,i?'找横边':'找竖边',c)+
          (t>=1?tile(F,267,y,27,c):rect(267,y,106,106,'#e1e8f4'))+
          txt(408,y+60,'→',M,26)+(t>=2?tile(pool,442,y+20,34,c):rect(442,y+20,66,66,'#e1e8f4'))+
          (t===3?txt(563,y+60,score+' 分',c,19):'')
      })+txt(475,33,'池化',M)
      return frame(chart,'左侧是原图，中间两张图分别找竖边和横边，右侧保留局部最强响应',
        ['两组滤镜看同一张图','哪种边缘更明显？','每四格只留最大值','模型判断为'+label][t],
        ['先把蓝色像素记为 1，浅色记为 0。接下来让两个滤镜分别寻找竖直和水平边缘。','一个滤镜算右列减左列，另一个算下行减上行。每次看 3 × 3 格，负值归零。亮格表示这里有明显的亮度变化。','把每张响应图分成四块，各取一个最大值。边缘只要还在同一块里，稍微移位也可能得到相同结果。','输出层把每个方向剩下的四个值加起来，分数高的方向就是预测类别。'][t],
        {竖边得分:t===3?scores[0]:'待汇总',横边得分:t===3?scores[1]:'待汇总',预测:t===3?label:'待判断'},
        ['输入 = 6 × 6 个像素','响应 = max(0, Σ 像素 × 滤镜权重)','池化 = 每个 2 × 2 区域的最大值','方向得分 = 四个池化值之和'][t],`
${t===0?'>':''}X = np.array(${py(A)})
K = np.array([[-1,0,1]]*3)
windows = np.lib.stride_tricks.sliding_window_view(X,(3,3))
scores = []
responses, pooled = [], []
for kernel in [K,K.T]:
${t===1?'>':''}    F = np.maximum(0,(windows*kernel).sum((2,3)))
${t===2?'>':''}    pool = F.reshape(2,2,2,2).max((1,3))
    responses.append(F)
    pooled.append(pool)
    scores.append(pool.sum())
${t===3?'>':''}result = ${['X','responses','pooled','np.argmax(scores)'][t]}`,[A,channels.map(c=>c.F),channels.map(c=>c.pool),pred][t])
  })
  define('cascade','CC 级联构造网络','回归','模型自己长出一个单元，应该先补哪一段？','每次选入后就固定该单元的输入连接，只重新拟合输出层。这里用有限候选集演示级联相关。','目标曲线',['波峰','台阶','双峰'],seq(5,i=>i+' 个隐层单元'),(t,_,q)=>{
    const x=seq(17,i=>i/4-2),y=x.map(z=>[Math.cos(2*z),+(z>0),Math.sin(4*z)][q])
    const units=[],features=z=>{
      const a=[1,z]
      for(const [b,s] of units)a.push(Math.tanh(3*(z-b)+s*a.at(-1)))
      return a
    }
    let w=least(x.map(features),y)
    const f=z=>dot(w,features(z))
    for(let r=0;r<t;r++){
      const e=x.map((z,i)=>y[i]-f(z))
      const pool=x.flatMap(b=>(r?[-1,1]:[0]).map(s=>[b,s]))
      const scores=pool.map(([b,s])=>Math.abs(dot(e,x.map(z=>Math.tanh(3*(z-b)+s*features(z).at(-1))))))
      units.push(pool[best(scores.map(a=>+a.toFixed(8)))])
      w=least(x.map(features),y)
    }
    const mse=mean(x.map((z,i)=>(f(z)-y[i])**2))
    return frame(curve(x,y,f),'蓝点是目标，橙线是剩余误差，绿线是当前网络',t?'让新单元解释残差':'先用一条直线',
      '从一批 tanh 单元中，选输出与残差绝对协方差最大的一个。新单元还能读取上一个单元的输出。再用最小二乘更新输出权重。',{单元数:t,均方误差:fmt(mse,5)},'候选得分 ∝ |Σ 残差 × 单元输出|',`
x = np.array(${py(x)})
y = np.array(${py(y)})
A = np.c_[np.ones(len(x)),x]
for r in range(${t+1}):
    w = np.linalg.lstsq(A,y,rcond=None)[0]
    e = y-A@w
    if r==${t}: break
    pool = [np.tanh(3*(x-b)+s*A[:,-1]) for b in x for s in ([-1,1] if r else [0])]
>    j = np.argmax(np.round(np.abs(np.array(pool)@e),8))
    A = np.c_[A,pool[j]]
result = np.mean(e**2)`,mse)
  })
}
