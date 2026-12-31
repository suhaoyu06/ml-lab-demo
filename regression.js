{
  const x=seq(9,i=>i-4), y=[1,2.5,2,4,3,6,6.5,6,9]
  const linearSteps=['水平起点','转动直线','继续靠近','最小二乘']
  const limits=[-2,18]
  const yPos=value=>311-274*(value-limits[0])/(limits[1]-limits[0])
  const reference=z=>mean(y)+dot(x,y)/dot(x,x)*z
  define('linear','一元线性回归','回归','拉高最右点，直线左端往哪走？','绿线尽量让所有橙色线段的长度平方加起来最小。改变一个点，也会影响其他位置的预测。','最右点',[9,4,16],linearSteps,(t,v)=>{
    const a=[...y.slice(0,-1),v], b=mean(a), w=dot(x,a)/dot(x,x)*t/3, f=z=>w*z+b
    const mse=mean(x.map((z,i)=>(a[i]-f(z))**2))
    const compared=t===3&&v!==9
    const track=line(578,yPos(16),578,yPos(1),'#d8c7f9',5)
    const handle=ball(578,yPos(v),18,'#8050ce22',P,2)+txt(578,yPos(v)-24,fmt(v),P,21)+
      '<rect data-pull="" x="543" width="77" height="340" fill="transparent"/>'
    const svg=track+curve(x,a,f,{mark:[8],limits,base:compared?reference:null})+handle
    return frame(svg,'上下拖动紫点，观察绿色拟合线。橙线表示误差。'+(compared?'灰线是紫点为 9 时的结果。':'试试把最右点从 9 拉到 16。'),
      compared?(v>9?'右端上升，左端下降':'右端下降，左端上升'):t===3?'平方误差最小':'让橙线整体缩短',
      compared?`紫点从 9 变到 ${v}，左端的预测从 ${fmt(reference(-4))} 变到 ${fmt(f(-4))}。直线既会移动，也会改变斜率。`:
      '横坐标的均值是 0，所以直线穿过 (0, 平均值)。播放时斜率逐渐移到最小二乘解。',
      {斜率:fmt(w),截距:fmt(b),均方误差:fmt(mse)},'预测 = '+fmt(w)+' × x + '+fmt(b)+'<br>目标是让残差平方和最小。',`
x = np.arange(-4,5)
y = np.array(${py(a)})
b = y.mean()
>w = (x @ y) / (x @ x) * ${t}/3
result = np.mean((y - w*x - b)**2)`,mse)
  })
  experiments.linear.drag={
    min:1,max:16,
    fromY:py=>1+(yPos(1)-py)*15/(yPos(1)-yPos(16))
  }
  define('multiple','多元线性回归','回归','同样的面积，楼层能解释租金差吗？','换一层看绿线。两个输入共同决定一张平面，这里每次看其中一条截线。','楼层',[1,3,5],['只用均值','加入面积','加入楼层'],(t,v)=>{
    const X=[1,3,5].flatMap(k=>seq(5,i=>[1,30+10*i,k]))
    const y=X.map((r,i)=>dot(r,[5,.55,3])+[1,-2,0,2,-1][i%5])
    const w=least(X.map(r=>r.slice(0,t+1)),y), f=z=>dot(w,[1,z,v]),sel=X.map(r=>r[2]===v)
    const mse=mean(X.map((r,i)=>(dot(w,r)-y[i])**2))
    return frame(curve(X.slice(0,5).map(r=>r[1]),y.filter((_,i)=>sel[i]),f),'横轴为面积（㎡），纵轴为月租（百元），只画所选楼层',
      ['所有房子同价','同面积报同价','每层有独立的加价'][t],'用全部 15 套房拟合，图上只展示其中 5 套。'+(t===2?'每增加一层，同面积预测租金增加 '+fmt(w[2]*100)+' 元。':'楼层还没参与计算，换楼层时预测不变。'),
      {面积系数:fmt(w[1]||0),楼层系数:fmt(w[2]||0),总体MSE:fmt(mse)},`租金 = ${fmt(w[0])} + ${fmt(w[1]||0)} × 面积 + ${fmt(w[2]||0)} × 楼层`,`
X = np.array(${py(X)})[:, :${t+1}]
y = np.array(${py(y)})
>w = np.linalg.lstsq(X,y,rcond=None)[0]
print(w @ [1,50,${v}][:${t+1}])
result = np.mean((X @ w-y)**2)`,mse)
  })
  define('loglinear','对数线性回归','回归','每天按比例增长，怎样拟合成直线？','切换增长倍数，比较取对数前后相邻点的高度差。','每日倍数',[1.5,1.15,1.85],['原始数量','取自然对数','拟合直线','还原数量'],(t,v)=>{
    const z=seq(8), a=z.map(i=>Math.round(10*v**i+[0,1,-2,1,3,-3,2,0][i])), log=a.map(Math.log)
    const [b,w]=least(z.map(i=>[1,i]),log), h=i=>b+w*i
    const raw=t===0||t===3,Y=raw?a:log,f=t===0?()=>mean(a):t===1?()=>mean(log):t===2?h:i=>Math.exp(h(i))
    return frame(curve(z,Y,f),'横轴为天数，纵轴为'+(raw?'数量':'数量的自然对数')+'，绿线为当前估计',
      ['固定数量追不上增长','乘法变成加法','每一天增加近似固定值','直线变成增长曲线'][t],
      '在对数尺度做最小二乘，再用指数函数回到原尺度。这里用于拟合正数，优化的是对数误差平方和。',
      {当前尺度:raw?'数量':'ln 数量',第7天:fmt(f(7))},t<2?'ln(a × b) = ln a + ln b':`ln ŷ = ${fmt(b)} + ${fmt(w)} × 天数<br>每天约乘 ${fmt(Math.exp(w))}`,`
x = np.arange(8)
y = np.array(${py(a)})
log_y = np.log(y)
w,b = np.polyfit(x,log_y,1)
>result = ${['y.mean()','log_y.mean()','b+7*w','np.exp(b+7*w)'][t]}`,f(7))
  })
  define('ridge','岭回归','回归','允许多一点残差，斜率能缩小多少？','换一个惩罚强度。灰线保留了没有惩罚时的拟合结果。','最终 λ',[60,10,240],['普通回归','加入惩罚','再收缩','目标强度'],(t,v)=>{
    const l=v*t/3,b=mean(y),w=dot(x,y)/(dot(x,x)+l),s=dot(x,y)/dot(x,x)
    const e=sum(x.map((z,i)=>(y[i]-w*z-b)**2))
    return frame(curve(x,y,z=>b+w*z,{base:z=>b+s*z}),'灰线为普通回归，绿线为岭回归','用斜率换误差',
      '普通回归只看残差。现在斜率越大，付出的代价也越高。每步都重新求解，截距不受惩罚。',{λ:fmt(l),斜率:fmt(w),残差平方和:fmt(e)},
      `目标 = 残差平方和 + λw²<br>${fmt(e)} + ${fmt(l*w*w)} = ${fmt(e+l*w*w)}`,`
x = np.arange(-4,5)
y = np.array(${py(y)})
lam = ${l}
>result = (x@y)/(x@x + lam)`,w)
  })
  for(const rbf of [false,true]) {
    const name=rbf?'RBF 径向基网络':'KRR 核岭回归'
    const a=[1,2,5,4,1,1.5,4,5,2], centers=rbf?[-3,0,3]:x
    define(rbf?'rbf':'krr',name,'回归',rbf?'三个局部响应，能拼出几座山峰？':'每个点都能影响附近，怎样拼出一条曲线？',
      rbf?'这里固定三个隐层中心，只训练输出权重。调宽响应，看山峰怎样重叠。':'试试增大核宽度。距离越远，两个位置的相似度越低。','高斯宽度',[1.2,.55,2.5],
      centers.map((_,i)=>'叠加第 '+(i+1)+' 项'),(t,v)=>{
        const features=z=>centers.map(c=>Math.exp(-.5*((c-z)/v)**2)),A=x.map(features)
        const w=rbf?least(A,a):solve(A.map((r,i)=>r.map((q,j)=>q+.15*(i===j))),a)
        const terms=centers.slice(0,t+1).map((_,i)=>z=>w[i]*features(z)[i])
        const f=z=>sum(terms.map(h=>h(z)))
        return frame(curve(x,a,f,{extra:[terms[t]],mark:[centers[t]+4]}),'蓝点为目标，淡紫为本项贡献，绿线为已叠加的总和',
          '中心在 x = '+centers[t],(rbf?'每个隐层单元只对自己附近的输入响应。输出层给各单元不同权重。':'以每个训练点为中心算高斯核，用 λ = 0.15 解出整组系数。')+'权重已经一起算好，播放逐项展示预测。',
          {本项权重:fmt(w[t]),已加项数:t+1,'x = 0 预测':fmt(f(0))},(rbf?'最小二乘拟合输出权重':'(K + λI) α = y')+'<br>预测 = Σ 权重 × 高斯响应',`
x = np.arange(-4,5)
c = np.array(${py(centers)})
y = np.array(${py(a)})
def features(z):
    return np.exp(-0.5*((z-c)/${v})**2)
A = features(x[:,None])
w = ${rbf?'np.linalg.lstsq(A,y,rcond=None)[0]':'np.linalg.solve(A+.15*np.eye(len(x)),y)'}
>result = w[:${t+1}] @ features(0)[:${t+1}]`,f(0))
      })
  }
  define('knnr','K 近邻回归','回归','用附近的成交价，能估出这套房的价格吗？','改变待估面积。留意邻居换人时，估价会突然跳到另一个值。','面积（㎡）',[56,33,82],['最近 1 套','最近 3 套','最近 5 套','最近 7 套'],(t,v)=>{
    const a=[25,35,42,50,60,68,75,80,90],price=[42,55,70,103,88,99,130,122,149],k=t*2+1
    const ids=z=>seq(a.length).sort((i,j)=>Math.abs(a[i]-z)-Math.abs(a[j]-z)).slice(0,k)
    const f=z=>mean(ids(z).map(i=>price[i])), X=z=>52+(z-25)*526/65,Y=z=>311-z*274/149
    return frame(curve(a,price,f,{mark:ids(v)})+line(X(v),311,X(v),Y(f(v)),D,2,'6 4')+ball(X(v),Y(f(v)),8,D),
      '面积 → 价格（万元） · 紫点为邻居，黑点为估价，绿线为预测','把选中的价格取平均','先按面积差排序，等距时取原编号靠前的房子。邻居报出的是数值，每套各占一份。',{邻居数:k,最低价:Math.min(...ids(v).map(i=>price[i])),估价:fmt(f(v))},
      `(${ids(v).map(i=>price[i]).join(' + ')}) ÷ ${k} = ${fmt(f(v))}`,`
x = np.array(${py(a)})
y = np.array(${py(price)})
idx = np.argsort(abs(x-${v}), kind='stable')[:${k}]
>result = y[idx].mean()`,f(v))
  })
  define('svr','SVR 支持向量回归','回归','管道里的点都不罚，直线会怎样走？','改变 ε，看哪些点会停止产生误差。这里对一维斜率按 0.01 网格搜索。','容忍 ε',[.7,.2,1.5],[.03,.1,.3,1].map(c=>'C = '+c),(t,v)=>{
    const C=[.03,.1,.3,1][t], a=[1,2,2.2,3.6,5,4.8,5.2,6,11]
    const opts=seq(401,i=>{
      const w=(i-200)/100,r=x.map((z,j)=>a[j]-w*z),s=r.flatMap(z=>[z-v,z+v]).sort((a,b)=>a-b)
      const b=(s[8]+s[9])/2,e=sum(r.map(z=>Math.max(0,Math.abs(z-b)-v)))
      return [w*w/2+C*e,w,b,e]
    })
    const [cost,w,b,e]=opts[low(opts.map(r=>r[0]))]
    return frame(curve(x,a,z=>w*z+b,{tube:v}),'紫线围成容忍带，橙线是超出部分','只惩罚超出的距离','每个斜率下取上下界的中位数作截距。C 越大，超出管道的距离越贵，模型就越愿意增加斜率。',{斜率:fmt(w),超出总长:fmt(e),目标值:fmt(cost)},
      '目标 = w² / 2 + C × Σ max(0, |误差| − ε)',`
x = np.arange(-4,5)
y = np.array(${py(a)})
def objective(w):
    r = y - w*x
    b = np.median(np.r_[r-${v},r+${v}])
>    excess = np.maximum(abs(r-b)-${v},0)
    return w*w/2 + ${C}*excess.sum()
result = min(map(objective,np.arange(-200,201)/100))`,cost)
  })
}
