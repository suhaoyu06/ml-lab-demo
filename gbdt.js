// 一个特征的回归实验。样本按 x = 0, 1, … 排序，数组中存放真实值 y。
const datasets = [
  [2, 1.5, 2.5, 2, 3, 5, 5.5, 4.5, 6, 5, 8, 9, 8.5, 7.5, 9, 4.5, 3.5, 4, 3, 4.5],
  [5, 7, 8, 9, 7.5, 6, 4, 2, 1.5, 2.5, 4, 6, 8, 8.5, 7.5, 6.5, 5, 3.5, 2, 1],
  [9, 7.5, 6.5, 6, 4, 3.5, 3, 2, 2.5, 1, 2, 1.5, 2.5, 3, 4.5, 5, 5.5, 6.5, 8, 9.5],
]
// 同一组 x 上另设一组模拟观测值，代表未用于拟合的样本。只用于比较，不参与切分。
const validationSets = [
  [2, 2, 2, 2, 2, 5, 5, 5, 5, 5, 8, 8, 8, 8, 8, 4, 4, 4, 4, 4],
  [5, 6.8, 8, 8.4, 7.6, 6, 4, 2.4, 1.6, 2, 3.5, 5.5, 7.4, 8.3, 8, 6.8, 5, 3.2, 2, 1.6],
  [9, 7.6, 6.3, 5.2, 4.2, 3.4, 2.7, 2.2, 1.9, 1.7, 1.7, 1.9, 2.2, 2.7, 3.4, 4.2, 5.2, 6.3, 7.6, 9],
]
let metric = 'validation'
const phases = ['初始预测', '算残差', '拟合小树', '叠加预测', '看误差']
const STEP = { BASE: 0, RESIDUAL: 1, TREE: 2, UPDATE: 3, ERROR: 4 }

let y, rate, depth, treeCount, model, py
let t = 0
let pick = 11
let timer = null
let comparison = null
let compareRound = 0
let lastStep = null
let animation = null

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function squaredError(values) {
  const average = mean(values)
  return values.reduce((sum, value) => sum + (value - average) ** 2, 0)
}

// CART 回归树。每个节点覆盖连续区间 [start, end)，选取让两侧残差
// 各自围绕均值的平方误差之和最小的切分。并列时保留靠左的切分。
function fitTree(residuals, start, end, remainingDepth) {
  const values = residuals.slice(start, end)
  const node = { start, end, value: mean(values), trials: [] }
  if (!remainingDepth || values.length === 1) return node

  let best = squaredError(values)
  let cut = null
  for (let i = start + 1; i < end; i++) {
    const loss = squaredError(residuals.slice(start, i)) + squaredError(residuals.slice(i, end))
    node.trials.push({ cut: i, loss })
    if (loss < best - 1e-12) {
      best = loss
      cut = i
    }
  }

  if (cut !== null) {
    node.threshold = cut - 0.5
    node.left = fitTree(residuals, start, cut, remainingDepth - 1)
    node.right = fitTree(residuals, cut, end, remainingDepth - 1)
  }
  return node
}

function leafFor(tree, x) {
  let node = tree
  while (node.left) node = x <= node.threshold ? node.left : node.right
  return node
}

// 单样本损失为 (y - F)² / 2，它对预测 F 的负梯度是 y - F。
// 每棵树只学当前还差多少。MSE 用来观察所有训练样本上的平均平方误差。
function train(targets, eta, maxDepth, count) {
  const base = mean(targets)
  let prediction = targets.map(() => base)
  const errors = [squaredError(targets) / targets.length]
  const rounds = []
  for (let m = 0; m < count; m++) {
    const before = prediction
    const residuals = targets.map((v, i) => v - before[i])
    const tree = fitTree(residuals, 0, targets.length, maxDepth)
    const output = targets.map((_, x) => leafFor(tree, x).value)
    prediction = before.map((v, i) => v + eta * output[i])
    const loss = mean(targets.map((v, i) => (v - prediction[i]) ** 2))
    rounds.push({ before, residuals, tree, output, prediction })
    errors.push(loss)
  }
  return { base, rounds, errors }
}

// 生成与当前参数一致、可直接复制运行的 Python。递归返回按 x 排序的叶子预测。
function pythonSource() {
  const lines = [
    '# 样本按 x = 0, 1, ... 排序，每一项是对应的 y',
    `y = [${y.slice(0, 10).join(', ')},`,
    `     ${y.slice(10).join(', ')}]`,
    `depth, trees = ${depth}, ${treeCount}`,
    '',
    'def mean(a):',
    '    return sum(a) / len(a)',
    '',
    'def sse(a):',
    '    avg = mean(a)',
    '    return sum((v - avg)**2 for v in a)',
    '',
    'def fit(r, d):',
    '    # 第 i 个切口在相邻两个 x 的中点',
    '    best, cut = sse(r), 0',
    '    for i in range(1, len(r)):',
    '        loss = sse(r[:i]) + sse(r[i:])',
    '        if loss < best - 1e-12:',
    '            best, cut = loss, i',
    '    if d == 0 or cut == 0:',
    '        return [mean(r)] * len(r)',
    '    left = fit(r[:cut], d - 1)',
    '    right = fit(r[cut:], d - 1)',
    '    return left + right',
    '',
    'def boost(eta):',
    '    F = [mean(y)] * len(y)',
    '    errors = [sse(y) / len(y)]',
    '    for m in range(trees):',
    '        r = [a - b for a, b in zip(y, F)]',
    '        h = fit(r, depth)',
    '        F = [v + eta * step',
    '             for v, step in zip(F, h)]',
    '        mse = mean([(a - b)**2',
    '                    for a, b in zip(y, F)])',
    '        errors.append(mse)',
  ]
  if (comparison) {
    // 验证集只参与打分，不进入残差或切分计算。
    lines.splice(lines.indexOf('    for m in range(trees):'), 0, '    validation = [validation_mse(F)]')
    lines.push('        validation.append(validation_mse(F))',
      '    return errors, validation', '',
      '# 同一组 x 的另一组模拟观测值，仅供验证',
      `valid = [${validationSets[$('data').selectedIndex].join(', ')}]`,
      'def validation_mse(F):',
      '    return mean([(a-b)**2 for a, b in zip(valid, F)])', '')
    lines.push(`for eta in [${comparison.map(item => item.eta).join(', ')}]:`,
      '    training, validation = boost(eta)',
      '    print(eta, training, validation)')
  } else {
    lines.push('    return F, errors', '', `predictions, errors = boost(${rate})`, 'print(predictions, errors)')
  }
  return lines.join('\n')
}

function rebuild(reset = false) {
  stop()
  y = datasets[$('data').selectedIndex]
  rate = Number($('rate').value)
  treeCount = Number($('trees').value)
  depth = Number($('depth').value)
  model = train(y, rate, depth, treeCount)
  stopTrees()
  iteration = reset ? 1 : Math.min(iteration,treeCount)
  // 比较参数时保留步骤和样本。减少树数时，落到最后一棵树的相同步骤。
  if (reset) t = 0
  else if (t > treeCount * 4) t = (treeCount - 1) * 4 + stepAt(t)
  if (comparison) prepareComparison(reset ? treeCount : Math.min(compareRound, treeCount))
  py = pythonSource()
  render()
}

function number(value) {
  if (Math.abs(value) < 1e-12) return '0'
  if (Math.abs(value) < 0.0001) return value.toExponential(2)
  return String(Number(value.toFixed(4)))
}

function signed(value) {
  return (value > 1e-12 ? '+' : '') + number(value)
}

function correction(value) {
  return value > 0 ? '调高' : '调低'
}

const blue = '#365de6'
const teal = '#008674'
const orange = '#df5d25'
const slate = '#586e90'
const ink = '#182b4a'

function label(x, yPos, content, color = slate, size = 12, weight = 500) {
  return `<text x="${x}" y="${yPos}" text-anchor="middle" fill="${color}" ` +
    `font-size="${size}" font-weight="${weight}">${content}</text>`
}

function legend(entries) {
  return entries.map(([text, color], i) => {
    const x = (i + 0.5) * 600 / entries.length
    return `<circle cx="${x - 47}" cy="19" r="5" fill="${color}"/>` + label(x + 5, 24, text, ink, 13, 600)
  }).join('')
}

function axisX(i, max = y.length - 1) {
  return 52 + 514 * i / max
}

function grid(min, max, divisions, lastX, axisName) {
  const toY = value => 316 - (value - min) * 264 / (max - min)
  let svg = ''
  for (let i = 0; i <= divisions; i++) {
    const value = min + (max - min) * i / divisions
    const yPos = toY(value)
    svg += `<path d="M37 ${yPos}H581" stroke="${value === 0 ? '#9aaec9' : '#e1e7f1'}"/>`
    svg += label(21, yPos + 4, Number(value.toFixed(2)))
  }
  for (let i = 0; i <= lastX; i++) {
    if (lastX > 10 && i % 2 && i !== lastX) continue
    svg += label(axisX(i, lastX), 338, i)
  }
  svg += label(307, 357, axisName, slate, 12)
  return { svg, toY }
}

function staircase(prediction, toY, color, dashed) {
  let path = `M39 ${toY(prediction[0])}`
  for (let i = 1; i < prediction.length; i++) {
    path += `H${axisX(i - 0.5)}V${toY(prediction[i])}`
  }
  return `<path d="${path}H579" fill="none" stroke="${color}" stroke-linejoin="round" ` +
    `stroke-dasharray="${dashed ? '6 4' : 'none'}" stroke-width="${dashed ? 2 : 3}"/>`
}

function predictionChart(round, updated, progress = 1) {
  const target = updated ? round.prediction : round.before
  const values = target.map((v, i) => round.before[i] + (v - round.before[i]) * progress)
  const lower = Math.min(0, Math.floor(Math.min(...target, ...round.before)))
  const upper = Math.max(10, Math.ceil(Math.max(...target, ...round.before)))
  const chart = grid(lower, upper, 5, y.length - 1, '特征 x')
  const toY = chart.toY
  const entries = [[`真实值 y`, blue], [updated ? '新预测' : '当前预测', teal]]
  if (updated) entries.push(['上一轮预测', slate])
  let svg = legend(entries) + chart.svg
  if (updated) svg += staircase(round.before, toY, slate, true)
  svg += staircase(values, toY, teal, false)

  y.forEach((target, i) => {
    const x = axisX(i)
    const selected = i === pick
    const actualY = toY(target)
    const predictedY = toY(values[i])
    svg += `<path d="M${x} ${predictedY}V${actualY}" stroke="${selected ? ink : '#b2c4de'}" ` +
      `stroke-width="${selected ? 2.5 : 1.6}" stroke-dasharray="4 3"/>`
    if (selected) {
      svg += `<circle cx="${x}" cy="${predictedY}" r="5" fill="${teal}" stroke="white" stroke-width="2"/>`
      svg += `<circle cx="${x}" cy="${actualY}" r="11" fill="white" stroke="${ink}" stroke-width="2"/>`
    }
    svg += `<circle cx="${x}" cy="${actualY}" r="6" fill="${blue}" stroke="white" stroke-width="1.6"/>`
  })
  const x = axisX(pick) + (pick < y.length / 2 ? 65 : -65)
  const top = Math.max(66, Math.min(299, (toY(y[pick]) + toY(values[pick])) / 2))
  const gap = y[pick] - values[pick]
  svg += `<rect x="${x - 54}" y="${top - 13}" width="108" height="26" rx="7" fill="${ink}"/>`
  return svg + label(x, top + 4, `残差 ${signed(gap)}`, 'white', 12, 600)
}

// 实线从旧模型过渡到加入新树后的预测。用同一插值计算数值标签和虚线。
function showUpdate(round) {
  if (lastStep === STEP.UPDATE || typeof requestAnimationFrame !== 'function' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) {
    $('plot').innerHTML = predictionChart(round, true)
    return
  }
  const start = performance.now()
  function draw(now) {
    const progress = Math.min(1, Math.max(0, (now - start) / 650))
    $('plot').innerHTML = predictionChart(round, true, 1 - (1 - progress) ** 3)
    animation = progress < 1 ? requestAnimationFrame(draw) : null
  }
  draw(start)
}

// 每个节点对应训练时的一个真实区间。选中样本的路径和叶子使用同一高亮色。
// 从左到右给叶子编号，树和阶梯图共用同一份对应关系。
function leafNames(root) {
  const names = new Map()
  for (let i = root.start; i < root.end;) {
    const leaf = leafFor(root,i)
    names.set(leaf, String.fromCharCode(65 + names.size))
    i = leaf.end
  }
  return names
}

function treeChart(root, roundNumber, trace, active, names) {
  let edges = ''
  let activeEdges = ''
  let nodes = ''
  function visit(node, left, right, level, parent) {
    const x = (left + right) / 2
    const yPos = 74 + level * 109
    const onPath = trace ? pick >= node.start && pick < node.end : node === active
    const color = onPath ? blue : '#ccd7eb'
    const width = node.left ? 136 : 125
    const start = x - width / 2
    if (parent) {
      const middle = yPos - 54
      const path = `<path d="M${parent} ${yPos - 80}V${middle}H${x}V${yPos - 29}" ` +
        `fill="none" stroke="${color}" stroke-width="${onPath ? 3 : 1.8}"/>`
      if (onPath) activeEdges += path
      else edges += path
      edges += label((parent + x) / 2, middle - 6, x < parent ? '是' : '否', onPath ? blue : slate)
    }
    const clickable = trace || (names && !node.left)
    const sample = pick >= node.start && pick < node.end ? pick : node.start
    nodes += clickable ? `<g data-sample="${sample}" class="tree-node">` : '<g>'
    nodes += `<rect x="${start}" y="${yPos - 29}" width="${width}" height="58" rx="12" ` +
      `stroke="${color}" stroke-width="1.5" fill="${onPath ? blue : '#f5f8fe'}"/>`
    const prefix = names?.has(node) ? names.get(node)+'  ' : ''
    const title = node.left ? `x ≤ ${node.threshold} ?` : prefix + signed(node.value)
    nodes += label(x, yPos - 3, title, onPath ? 'white' : prefix ? purple : ink, title.length>10?13:16, 700)
    nodes += label(x, yPos + 16, `x = ${node.start}${node.end-node.start>1?'–'+(node.end-1):''}`, onPath ? '#eff4ff' : slate, 13)
    nodes += '</g>'
    if (node.left) {
      visit(node.left, left, x, level + 1, x)
      visit(node.right, x, right, level + 1, x)
    }
  }
  visit(root, 0, 600, 0, null)
  return (trace ? label(300, 22, `第 ${roundNumber} 棵回归树 · x = ${pick} 的路径`, blue, 14, 650) : '') + edges + activeEdges + nodes
}

function errorChart(lines, through, comparing) {
  const max = Math.ceil(Math.max(...lines.flatMap(line => line.errors)))
  const { svg, toY } = grid(0, max, 4, treeCount, '已加入的树数')
  const entries = lines.map(line => [comparing ? `采纳 ${Math.round(line.eta * 100)}%` : '训练集 MSE', line.color])
  let curves = ''
  for (const { color, errors } of lines) {
    const points = errors.slice(0, through + 1).map((value, i) => [axisX(i, treeCount), toY(value)])
    curves += `<polyline fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="3" points="${points.join(' ')}"/>`
    points.forEach(([x, py], i) => {
      curves += `<circle cx="${x}" cy="${py}" r="${i === through ? 6 : 4}" fill="${color}" stroke="white" stroke-width="1.5"/>`
    })
  }
  return legend(entries) + svg + curves
}

function formula(symbols, calculation, result) {
  return `<div class="equation">${symbols}</div>` +
    `<div class="calculation">${calculation}</div>` +
    `<div class="calculation result">${result}</div>`
}

function variables(rows) {
  $('variables').innerHTML = rows.map(([name, value]) =>
    `<div><b>${name}</b><span>${value}</span></div>`
  ).join('')
}

// 横向位置始终对应 x。柱高是单点残差，横线是该叶子共享的输出。
function explainRound(round, step, m) {
  const { residuals, before, prediction, tree, output } = round
  const fitted = step >= STEP.TREE
  const updated = step >= STEP.UPDATE
  const leaf = leafFor(tree, pick)
  const scale = 38 / residualLimit()
  const delta = rate * output[pick]
  const items = [
    ['旧预测', number(before[pick])],
    ['单点残差', signed(residuals[pick])],
    ['组内平均', fitted ? signed(output[pick]) : '待分组'],
    ['实际加上', updated ? signed(delta) : '待更新'],
  ]
  if (step === STEP.ERROR) {
    $('bridge').innerHTML = `<p>第 ${m} 棵树加入后 · 训练 MSE</p><b>${number(model.errors[m-1])} → ${number(model.errors[m])}</b>`
    return
  }
  let html = '<div class="flow">' + items.map(([name,value], i) =>
    `<div class="${step === i ? 'current' : ''}">${name}<b>${value}</b></div>`).join('') + '</div>'
  if (step === STEP.BASE) {
    $('bridge').innerHTML = html + '<p>先猜均值 → 算差值 → 用树分组求平均 → 加回一部分，重复纠错。</p>'
    return
  }
  let svg = '<path d="M0 44H400" stroke="#96a5be"/>'
  residuals.forEach((r,i) => {
    const x = i * 20
    const group = leafFor(tree,i)
    if (fitted && i === group.start) {
      svg += `<rect x="${x+1}" width="${20*(group.end-i)-2}" height="88" rx="5" fill="${group===leaf?'#dce5ff':'#eff3f9'}"/>`
    }
    const h = Math.abs(scale*r)
    svg += `<rect x="${x+4}" y="${44-Math.max(0,scale*r)}" width="12" height="${Math.max(.5,h)}" fill="${r>0?teal:orange}" opacity="${!fitted||group===leaf?1:.35}" stroke="${i===pick?ink:'none'}" stroke-width="2"/>`
    if (i%2===0 || i===pick) svg += label(x+10,103,i,i===pick?ink:slate,11)
  })
  svg += '<path d="M0 44H400" stroke="#8495b0"/>'
  if (fitted) residuals.forEach((_,i) => {
    const g = leafFor(tree,i)
    if (i===g.start) svg += `<path d="M${20*i+1} ${44-scale*g.value}H${20*g.end-1}" stroke="${g===leaf?blue:slate}" stroke-width="3"/>`
  })
  html += `<svg viewBox="0 0 400 108" aria-label="各样本残差，点击切换样本">${svg}</svg>`
  html += fitted ? `<p>蓝底 x = ${leaf.start}–${leaf.end-1} · ${leaf.end-leaf.start} 个残差的均值（蓝线）为 ${signed(output[pick])}</p>` :
    '<p>每根柱子是一个点的残差。零线上方要调高，下方要调低。点击柱子可以换样本。</p>'
  if (updated) html += `<b>新预测 ${number(prediction[pick])} · 更新后还差 ${signed(y[pick]-prediction[pick])}</b>`
  if (updated && Math.abs(y[pick] - prediction[pick]) > Math.abs(residuals[pick]) + 1e-10) {
    html += '<p class="insight">这个点反而离目标更远了！同组共用一个修正，整体误差下降时，个别点也可能变差。</p>'
  }
  $('bridge').innerHTML = html
}

$('bridge').onclick = event => {
  if (growth) {
    const node = event.target.closest('[data-sample]')
    if (node) {
      growth.trace = true
      chooseSample(Number(node.dataset.sample))
    }
    return
  }
  const svg = event.target.closest('svg')
  if (!svg) return
  const rect = svg.getBoundingClientRect()
  chooseSample(Math.min(y.length-1, Math.max(0, Math.floor((event.clientX-rect.left)*y.length/rect.width))))
}

// 训练时记录各节点的候选切口。按训练顺序逐个展开，试切不会修改模型。
let growth = null

function beginGrowth(round) {
  const splits = []
  function collect(node) {
    if (!node.left) return
    splits.push(node)
    collect(node.left)
    collect(node.right)
  }
  collect(round.tree)
  growth = { round, splits, count: 0, trial: null, trace: false, scanning: false }
}

function currentSplit() {
  return growth?.splits[growth.count]
}

function partialTree(node) {
  if (!node.left) return node
  if (growth.splits.indexOf(node) >= growth.count) return { ...node, left: null, right: null }
  return { ...node, left: partialTree(node.left), right: partialTree(node.right) }
}

function drawCuts(root, node, trial, r, names) {
  const limit = residualLimit()
  const x = i => 40 + 27*i
  const py = v => 131 - 91*v/limit
  let svg = label(135,21,'柱子 · 每个样本的残差',ink,15,650) +
    label(435,21,'紫线 · 每组的平均残差',purple,15,650)
  const shade = (a,b,color) => `<rect x="${x(a)}" y="34" width="${27*(b-a)}" height="194" rx="5" fill="${color}"/>`
  if (node) {
    svg += shade(node.start,trial?.cut ?? node.end,'#edf2ff')
    if (trial) svg += shade(trial.cut,node.end,'#fff2df')
  }
  for (const v of [-limit,0,limit]) {
    svg += label(18,py(v)+5,v) + `<path d="M40 ${py(v)}H580" stroke="${v?'#dbe3ef':'#8c9bb4'}"/>`
  }
  svg += label(20,245,'x',ink,14,700)
  let path = ''
  let segments = ''
  for (let i=0;i<r.length;i++) {
    const leaf = leafFor(root,i)
    const active = !node || (i>=node.start && i<node.end)
    const h = Math.abs(py(r[i])-py(0))
    svg += `<rect x="${x(i)+5}" y="${Math.min(py(0),py(r[i]))}" width="17" height="${h}" fill="${r[i]>0?teal:orange}" opacity="${active?0.78:0.25}" stroke="${growth.trace && i===pick?ink:'none'}" stroke-width="3"/>`
    svg += label(x(i+.5),245,i,slate,13)
    if (i===leaf.start) {
      if (names) {
        const selected = growth.trace && leaf === leafFor(root,pick)
        const mid = x((i+leaf.end)/2)
        const color = selected ? blue : purple
        segments += `<path d="M${x(i)} ${py(leaf.value)}H${x(leaf.end)}" stroke="${color}" stroke-width="${selected?7:3.5}"/>` +
          `<rect x="${x(i)+1}" y="254" width="${27*(leaf.end-i)-2}" height="27" rx="6" fill="${selected?blue:'#f0eaff'}"/>` +
          label(mid,273,names.get(leaf),selected?'white':purple,17,700)
      }
      const divided = trial && active
      const left = divided ? mean(r.slice(i,trial.cut)) : leaf.value
      path += (i===0?'M40 ':'V') + py(left)
      if (divided) path += `H${x(trial.cut)}V${py(mean(r.slice(trial.cut,leaf.end)))}`
      path += 'H'+x(leaf.end)
      if (i) svg += `<path d="M${x(i)} 34V228" stroke="#647595" stroke-dasharray="4 4"/>`
    }
  }
  svg += `<path d="${path}" stroke="${purple}" fill="none" stroke-width="3.5"/>`
  if (!node) {
    const selected = leafFor(root,pick)
    const message = growth.trace ? `叶子 ${names.get(selected)} 的输出 = 蓝色线段的高度 = ${signed(selected.value)}` : '同一个字母，表示同一组样本'
    return svg + segments + label(300,310,message,growth.trace?blue:purple,17,700) +
      label(300,342,`整条阶梯 × ${rate}，就是本轮要加回的修正`,ink,16)
  }
  const losses = node.trials.map(item=>item.loss)
  const low = Math.min(...losses)
  const span = Math.max(...losses)-low
  const cy = loss => 333 - 46*(loss-low)/(span || 1)
  svg += label(300,271,'每个切口的组内平方误差之和 · 越低越好',ink,15,650)
  svg += `<polyline points="${node.trials.map(item=>x(item.cut)+','+cy(item.loss)).join(' ')}" fill="none" stroke="#9aaccc" stroke-width="2"/>`
  for (const item of node.trials) {
    const best = item.cut===node.right.start
    svg += `<circle cx="${x(item.cut)}" cy="${cy(item.loss)}" r="${best?6:4}" fill="${best?teal:slate}"/>`
  }
  if (trial) {
    const cx=x(trial.cut)
    svg += `<path d="M${cx} 34V227 M${cx} 280V${cy(trial.loss)}" stroke="${blue}" stroke-width="2.5" stroke-dasharray="6 3"/><circle cx="${cx}" cy="${cy(trial.loss)}" r="9" fill="none" stroke="${blue}" stroke-width="3"/>`
  }
  return svg + label(x(node.right.start),355,node.threshold,teal,15,700)
}

function renderGrowth(m) {
  const { round, count, splits, trial, trace } = growth
  const r = round.residuals
  const root = partialTree(round.tree)
  const node = currentSplit()
  const active = node && leafFor(root,node.start)
  const bridge = $('bridge')
  const top = trace ? 0 : 36
  const bottom = count > 1 ? 335 : count ? 226 : 115
  const names = node ? null : leafNames(root)
  const snapshot = `<svg class="growth" viewBox="0 ${top} 600 ${bottom-top}" aria-label="拟合残差的回归树">${treeChart(root,m,trace,active,names)}</svg>`
  $('plot').innerHTML = drawCuts(root,node,trial,r,names)
  $('sample').parentElement.hidden = !trace
  $('pathMode').hidden = !!node
  $('pathMode').textContent = trace ? '收起样本路径' : '查看单个样本的路径'
  $('undoCut').disabled = !count
  $('cutRange').disabled = !node
  $('scanCuts').disabled = !node
  $('scanCuts').textContent = growth.scanning ? '暂停试切' : '逐个试切'
  $('steps').textContent = `第 ${m} 棵 · 已切 ${count} / ${splits.length} 刀`
  if (!node) {
    const leaf = leafFor(root,pick)
    const group = r.slice(leaf.start,leaf.end)
    const sum = group.reduce((a,b)=>a+b,0)
    $('title').textContent = '紫色阶梯就是这棵小树的预测'
    $('desc').textContent = count ? `每片叶子预测一组样本的残差。点叶子 ${names.get(leaf)}，看它的输出 ${signed(leaf.value)} 对应哪一段台阶。` : '继续切分无法降低误差，所有样本共用一个平均残差。'
    if (trace) $('desc').textContent = `沿蓝线走到叶子 ${names.get(leaf)}。这组 ${group.length} 个点都用 ${signed(leaf.value)} 预测残差，所以蓝色台阶在整组内一样高。`
    bridge.innerHTML = snapshot + (trace ? `<p class="insight">x = ${pick} 自己还差 ${signed(r[pick])}。同组 ${group.length} 个点合计 ${signed(sum)}，平均 ${signed(leaf.value)}。${r[pick]*leaf.value < -1e-12?'这次调整会让这个点偏得更远，因为树要尽量减小整组的平方误差。':''}</p>` : '')
    $('mathLabel').textContent = `以 x = ${pick} 所在的叶子为例`
    $('math').innerHTML = formula('叶子输出 = 组内残差之和 ÷ 点数',`${number(sum)} ÷ ${group.length}`,`h(${pick}) ≈ ${signed(leaf.value)}`)
    $('hint').textContent = '点击任意柱子查看它落在哪片叶子'
    renderPython(py,[21,24,31])
    return
  }
  const {start,end} = node
  const best = node.trials.find(item=>item.cut===node.right.start)
  const base = squaredError(r.slice(start,end))
  const optimal = trial===best
  const range = $('cutRange')
  range.min = start
  range.max = end-1
  range.value = trial?.cut ?? start
  range.setAttribute?.('aria-valuetext',trial ? `切在 ${trial.cut-.5}` : '还未切分')
  $('title').textContent = !trial ? (count?'继续切蓝色这组':'小树从一组残差开始') : optimal ? `为什么切在 ${node.threshold}？` : `试着切在 ${trial.cut-.5}`
  $('desc').textContent = !trial
    ? `x = ${start}–${end-1} 共 ${end-start} 个点，平均残差为 ${signed(node.value)}。试着在相邻两个 x 的中点切开，让两段紫线分别靠近各自的柱顶。`
    : `左组 x = ${start}–${trial.cut-1}，均值 ${signed(mean(r.slice(start,trial.cut)))}。右组 x = ${trial.cut}–${end-1}，均值 ${signed(mean(r.slice(trial.cut,end)))}。` +
      (optimal ? `比较了 ${node.trials.length} 个切口，这里误差最小。` : '试切只做比较，确认时采用最低误差的切口。')
  $('hint').textContent = '点图或拖动试切 · 绿点标出最佳切口'
  $('mathLabel').textContent = '这次切分能减少多少误差？'
  const loss = trial?.loss ?? base
  $('math').innerHTML = formula('组内 SSE = Σ (残差 − 组内平均残差)²',trial ?
    `左右两组 SSE ≈ ${number(squaredError(r.slice(start,trial.cut)))} + ${number(squaredError(r.slice(trial.cut,end)))}` :
    `先算这一组的 SSE ≈ ${number(base)}`,`减少 ≈ ${number(base-loss)}`)
  bridge.innerHTML = `<div class="cutScore"><div>切分前<b>${number(base)}</b></div><div>试切后<b>${trial?number(loss):'—'}</b></div><div>最低误差<b>${number(best.loss)}</b></div></div><p>只看当前组，把每根柱顶到紫线的距离平方后相加。</p><p><strong>已确认的树</strong> · 蓝色节点正在试切，确认后长出分支。</p>` + snapshot
  $('explore').textContent = optimal ? `确认切在 ${node.threshold}，长出两个分支 →` : '看误差最小的切口 →'
  variables([['当前范围',`${start}–${end-1}`],['试切位置',trial?trial.cut-.5:'—'],['当前 SSE',number(loss)],['最优位置',node.threshold],['最低 SSE',number(best.loss)]])
  renderPython(py,trial?[16,17,18,19]:[13,15])
}

function tryCut(cut) {
  const node = currentSplit()
  if (!node) return
  stop()
  growth.trial = cut <= node.start ? null : node.trials[Math.min(node.trials.length-1,cut-node.start-1)]
  render()
}

function advanceCut() {
  const node = currentSplit()
  if (!node) return go(t+1)
  stop()
  if (growth.trial?.cut === node.right.start) {
    growth.count++
    growth.trial = null
  } else growth.trial = node.trials.find(item=>item.cut===node.right.start)
  render()
}

function scanCuts(continuous) {
  const node = currentSplit()
  const speed = parseFloat($('speed').value)
  const reduced = typeof matchMedia==='function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  let i = reduced ? node.trials.length : 0
  growth.scanning = true
  function tick() {
    if (i < node.trials.length) {
      growth.trial = node.trials[i++]
      timer = setTimeout(tick,180/speed)
    } else {
      growth.trial = node.trials.find(item=>item.cut===node.right.start)
      growth.scanning = false
      timer = continuous ? setTimeout(()=>{
        advanceCut()
        if (currentSplit()) timer = setTimeout(()=>scanCuts(true),1200/speed)
        else timer = setTimeout(()=>go(t+1,true),3000/speed)
        render()
      },2000/speed) : null
    }
    render()
  }
  tick()
}

$('cutRange').oninput = event => tryCut(Number(event.target.value))
$('scanCuts').onclick = () => {
  const pause = growth.scanning
  stop()
  if (pause) render()
  else scanCuts(false)
}
$('undoCut').onclick = () => {
  stop()
  growth.count--
  growth.trace = false
  growth.trial = null
  render()
}
$('pathMode').onclick = () => {
  growth.trace = !growth.trace
  go(t)
}

function renderStep(step, m) {
  const round = model.rounds[m - 1]
  $('explore').textContent = [
    '这个点还差多少？',
    '哪些点会一起调整？',
    `采纳 ${Math.round(rate * 100)}% 后，会猜多少？`,
    '所有点合起来，误差变小了吗？',
    m === treeCount ? '比较不同的学习率' : '下一棵树还要学什么？',
  ][step] + ' →'
  $('mathLabel').textContent = ['为什么从均值开始？', '残差是怎么算的？', '这组的建议是怎么算的？', '这一步实际加了多少？', '整体误差降了多少？'][step]
  if (step !== STEP.TREE) explainRound(round, step, m)
  const before = round.before[pick]
  const residual = round.residuals[pick]
  const output = round.output[pick]
  const after = round.prediction[pick]
  const prevMSE = model.errors[m - 1]
  const mse = model.errors[m]
  const updated = step >= STEP.UPDATE
  const title = $('title')
  const desc = $('desc')
  const math = $('math')
  const hint = $('hint')
  const plot = $('plot')
  const rows = [['x', pick], ['y[x]', y[pick]], ['η', rate], ['F 旧预测', number(before)]]

  $('steps').textContent = step === STEP.ERROR ? `已加入 ${m} 棵树` : `x = ${pick} · y = ${y[pick]}`
  $('sample').parentElement.hidden = step === STEP.ERROR
  if (step >= STEP.RESIDUAL) rows.push(['r[x]', signed(residual)])
  if (step >= STEP.TREE) rows.push(['h[x]', signed(output)])
  if (updated) rows.push(['η × h[x]', signed(rate * output)], ['F 新预测', number(after)])
  rows.push(['训练 MSE', number(updated ? mse : prevMSE)])
  variables(rows)
  renderProgress(t, 1 + treeCount * 4, timer, step === STEP.BASE ? '起点' : `第 ${m} 棵`,
    `MSE ${number(updated ? mse : prevMSE)}`)

  switch (step) {
    case STEP.BASE: {
      const sum = y.reduce((total, v) => total + v, 0)
      title.textContent = '先猜一个数'
      desc.textContent = `所有样本先猜同一个数。猜平均值能让平方误差最小。黑圈的真实值是 ${y[pick]}，现在预测为 ${number(before)}。`
      math.innerHTML = formula('F₀ = (Σ yᵢ) / n', `${sum} ÷ ${y.length}`, `F₀ = ${number(before)}`)
      hint.textContent = '点一个蓝点，看看预测差了多少'
      plot.innerHTML = predictionChart(round, false)
      renderPython(py, [27, 28])
      break
    }

    case STEP.RESIDUAL:
      title.textContent = '这次还差多少？'
      desc.textContent = `真实值减去预测值，就是残差。${Math.abs(residual) < 1e-12 ? '这个点已经猜中了。' :
        `这个点还需要${correction(residual)}约 ${number(Math.abs(residual))}。`}下一棵树要学的是这组差值。`
      math.innerHTML = formula('rᵢ = yᵢ − F(xᵢ)', `${y[pick]} − ${number(before)}`, `r[${pick}] ≈ ${signed(residual)}`) +
        '<div class="detail">单点损失取 ½(y − F)² 时，负梯度恰好等于残差。</div>'
      hint.textContent = '蓝点到预测线的差，就是对应的残差柱'
      plot.innerHTML = predictionChart(round, false)
      renderPython(py, [30])
      break

    case STEP.TREE: {
      if (growth?.round !== round) beginGrowth(round)
      renderGrowth(m)
      break
    }

    case STEP.UPDATE: {
      const term = output < 0 ? `(${number(output)})` : number(output)
      title.textContent = '按学习率加回修正'
      desc.textContent = `学习率 η 决定这次采纳多少修正。第 ${m} 棵树给出 ${signed(output)}，取其中的 ${Math.round(rate * 100)}%，预测从 ${number(before)} 变成 ${number(after)}。`
      math.innerHTML = formula('F<sub>新</sub>(x) = F<sub>旧</sub>(x) + η · h(x)',
        `${number(before)} + ${rate} × ${term}`, `F(${pick}) ≈ ${number(after)}`)
      hint.textContent = '实线是加入这棵树后的预测'
      showUpdate(round)
      renderPython(py, [32, 33])
      break
    }

    case STEP.ERROR: {
      const reduction = 100 * (1 - mse / model.errors[0])
      title.textContent = m === treeCount ? '这一组树学完了' : '预测更准了吗？'
      desc.textContent = `加入第 ${m} 棵树后，训练集均方误差（MSE）从 ${number(prevMSE)} 变为 ${number(mse)}。` +
        (m === treeCount ? '换个学习率，比较同样多棵树能学到多少。' : '用新的预测再算一次残差，下一棵树就知道要学什么。')
      math.innerHTML = formula('MSE = Σ (yᵢ − F(xᵢ))² / n', `${number(mse * y.length)} ÷ ${y.length} ≈ ${number(mse)}`,
        `相对起点下降 ${reduction.toFixed(1)}%`)
      hint.textContent = '点曲线上的轮次，回看当时的误差'
      plot.innerHTML = errorChart([{ color: blue, errors: model.errors }], m, false)
      renderPython(py, [34, 35, 36])
      break
    }
  }
}

function prepareComparison(round = treeCount) {
  const middle = rate === 0.1 || rate === 1 ? 0.5 : rate
  const valid = validationSets[$('data').selectedIndex]
  const evaluate = prediction => mean(valid.map((v, x) => (v - prediction[x]) ** 2))
  comparison = [0.1, middle, 1].map((eta, i) => {
    const fit = eta === rate ? model : train(y, eta, depth, treeCount)
    const validation = [evaluate(fit.rounds[0].before), ...fit.rounds.map(row => evaluate(row.prediction))]
    return { eta, color: [orange, blue, teal][i], errors: fit.errors, validation }
  })
  compareRound = round
}

function renderComparison() {
  const m = compareRound
  const training = metric === 'errors'
  const best = key => comparison.reduce((a, b) => a[key][m] <= b[key][m] ? a : b)
  const trainBest = best('errors')
  const validBest = best('validation')
  const score = (line, key) => {
    const win = m && line[key][m] === best(key)[key][m]
    return `<td class="${win ? 'lowest' : ''}">${number(line[key][m])}${win ? ' ✓' : ''}</td>`
  }
  $('training').setAttribute('aria-pressed', String(training))
  $('validation').setAttribute('aria-pressed', String(!training))
  $('explore').textContent = training ? '换成验证集，谁更准？ →' : '再看训练集，谁更准？ →'
  $('steps').textContent = `已加 ${m} 棵`
  $('title').textContent = '学得最快，新数据也最准吗？'
  $('desc').textContent = !m ? '三组都从平均值出发。点下一步，看每组采纳不同比例的修正后，会走到哪里。'
    : trainBest !== validBest
      ? `训练时，学习率 ${trainBest.eta} 的误差最低。换一组没用来训练的数据，${validBest.eta} 更准。步子大，也可能把训练数据里的波动学进去。`
      : `第 ${m} 轮，学习率 ${validBest.eta} 在两组数据上都取得最低误差。换个树数再看，领先的未必一直是它。`
  $('bridge').innerHTML = '<table><thead><tr><th>每次采纳</th><th>训练误差</th><th>验证误差</th></tr></thead><tbody>' +
    comparison.map(line =>
      `<tr><th style="color:${line.color}">● ${Math.round(line.eta * 100)}%${line.eta === rate ? ' · 当前' : ''}</th>${score(line,'errors')}${score(line,'validation')}</tr>`
    ).join('') + '</tbody></table><p>训练集用来长树，验证集只用来打分。这里用相同的 20 个 x 和另一组模拟目标值做验证。</p>'
  if (m > 0) {
    const scores = trainBest.validation.slice(0, m + 1)
    const low = scores.indexOf(Math.min(...scores))
    if (low < m && scores[low] + 1e-5 < scores[m]) {
      $('bridge').innerHTML += `<p class="insight">学习率 ${trainBest.eta} 这组，${low ? `第 ${low} 棵时` : '起初'}验证误差只有 ${number(scores[low])}，到第 ${m} 棵反而升到 ${number(scores[m])}。</p>`
    }
  }
  const first = model.rounds[0]
  const h = first.output[pick]
  $('mathLabel').textContent = `第一棵树建议 ${signed(h)}，各组加多少？`
  $('math').innerHTML = `<div>以 x = ${pick} 为例，起点都是 ${number(model.base)}。</div><div class="values">` +
    comparison.map(({eta, color}) => `<div class="value-row"><span style="color:${color}">●</span><span>${eta} × (${signed(h)})</span><b>${signed(eta*h)}</b></div>`).join('') +
    '</div><div class="detail">从第二棵树起，每组根据自己的剩余误差重新长树。树的切分也可能随之改变。</div>'
  $('plot').innerHTML = errorChart(comparison.map(line => ({...line, errors: line[metric]})), m, true)
  $('sample').parentElement.hidden = true
  $('hint').textContent = '切换训练集和验证集，拖动进度条看每轮变化'
  renderProgress(m, treeCount + 1, timer, `${m} 棵树`, training ? '训练 MSE' : '验证 MSE')
  const lines = py.split('\n').length
  renderPython(py, [lines - 2, lines - 1, lines])
  variables(comparison.map(({eta, errors, validation}) =>
    [`η = ${eta}`, `训练 ${number(errors[m])} · 验证 ${number(validation[m])}`]))
}

$('explore').onclick = () => {
  if (currentSplit()) return advanceCut()
  if (comparison) {
    metric = metric === 'validation' ? 'errors' : 'validation'
    go(compareRound)
  } else if (t === lastIndex()) $('compare').onclick()
  else go(t + 1)
}

$('training').onclick = () => { metric = 'errors'; renderComparison() }
$('validation').onclick = () => { metric = 'validation'; renderComparison() }

function stepAt(index) {
  return index === 0 ? STEP.BASE : 1 + (index - 1) % 4
}

// 总览以整棵树为单位，详情以算法步骤为单位。二者共用同一份训练记录。
let detail = false
let iteration = 1
let autoplay = null

function stopTrees() {
  stopSum()
  clearTimeout(autoplay)
  autoplay = null
}

// 三图共用横轴。残差跨轮固定比例，避免误差缩小时柱子反而变长。
function residualLimit() {
  return Math.max(1, Math.ceil(Math.max(...model.rounds.flatMap(row => row.residuals.map(Math.abs)))))
}

const purple = '#8042cb'
const overviewX = i => 36 + 16 * i
const predictionY = v => 184 - 16.4 * v

function stepPath(heights) {
  let d = `M28 ${heights[0]}`
  heights.slice(1).forEach((v, i) => { d += `H${overviewX(i) + 8}V${v}` })
  return d + 'H348'
}

function overviewChart(target, line, limit, previous = null, mini = false) {
  const py = limit ? v => 102 - 82 * v / limit : predictionY
  const x = overviewX
  function stairs(values, color, dashed = false) {
    return `<path d="${stepPath(values.map(py))}" stroke="${color}" stroke-width="${mini ? 7 : dashed ? 2 : 3}" fill="none" ${dashed ? 'stroke-dasharray="5 4"' : ''}/>`
  }
  let svg = '<svg viewBox="0 0 360 208" aria-hidden="true">'
  for (const tick of limit ? [-limit, 0, limit] : [0, 5, 10]) {
    svg += `<path d="M28 ${py(tick)}H348" stroke="${tick === 0 ? '#9aaac0' : '#e3e9f1'}"/>`
    if (!mini) svg += label(14, py(tick) + 4, tick)
  }
  if (target) {
    svg += `<rect x="${x(pick) - 8}" y="14" width="16" height="174" rx="5" fill="#365de6" opacity=".09"/>`
    target.forEach((v, i) => {
      const base = limit ? 0 : line[i]
      svg += `<path class="gap" d="M${x(i)} ${py(base)}V${py(v)}" stroke="${limit ? (v < 0 ? orange : teal) : blue}" opacity=".32" stroke-width="${limit ? 9 : 2}"/>`
      if (!limit) svg += `<circle cx="${x(i)}" cy="${py(v)}" r="3.7" fill="${blue}"/>`
    })
    for (const i of [0, 5, 10, 15, 19]) {
      if (Math.abs(i - pick) > 1) svg += label(x(i), 202, i)
    }
    svg += label(x(pick), 202, pick, blue, 13, 750)
  }
  if (previous) svg += stairs(previous, slate, true)
  const color = limit ? purple : teal
  svg += '<g class="curve">' + stairs(line, color)
  if (!mini) svg += `<circle cx="${x(pick)}" cy="${py(line[pick])}" r="5" fill="${color}" stroke="white" stroke-width="1.6"/>`
  return svg + '</g></svg>'
}

// 把前两幅图的真实坐标映到第三幅图。先搬来旧预测，再把修正从零轴搬到旧预测上。
// 修正的高度同时换算纵轴比例、乘以学习率，负数会向下叠加。
let sumFrame = null
function stopSum() {
  if (sumFrame !== null) cancelAnimationFrame(sumFrame)
  sumFrame = null
  $('panels').querySelector('.flight')?.remove()
  $('panels').removeAttribute('data-phase')
}

function animateSum(r, limit) {
  if (typeof requestAnimationFrame !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const panels = $('panels')
  const [first, second, result] = panels.querySelectorAll('svg')
  const toResult = result.getScreenCTM()?.inverse()
  if (!toResult) return
  const offset = svg => toResult.multiply(svg.getScreenCTM())
  const oldPos = offset(first)
  const treePos = offset(second)
  // 窄屏时三图竖排，仅在第三幅图内演示叠加，避免曲线穿过文字。
  const stacked = matchMedia('(max-width: 800px)').matches
  const before = r.before.map(predictionY)
  const after = r.prediction.map(predictionY)
  const tree = r.output.map(v => 102 - 82 * v / limit)
  result.insertAdjacentHTML('beforeend', `<g class="flight" pointer-events="none">
    <path fill="none" stroke="${teal}" stroke-width="3.2"/>
    <path fill="${purple}" fill-opacity=".2" stroke="${purple}" stroke-width="1.3"/>
    <path fill="none" stroke="${purple}" stroke-width="3"/>
  </g>`)
  const [base, band, correction] = result.querySelector('.flight').children
  const start = performance.now()
  function draw(now) {
    const ms = now - start
    if (ms >= 2300) return stopSum()
    const ease = (delay, duration) => {
      const t = Math.max(0, Math.min(1, (ms - delay) / duration))
      return t * t * (3 - 2 * t)
    }
    const transfer = ease(140, 680)
    const merge = ease(stacked ? 350 : 1000, stacked ? 1450 : 880)
    const finish = ease(1860, 360)
    panels.dataset.phase = ms < 830 ? 'old' : ms < 1860 ? 'add' : 'result'
    const move = (pos, progress) => stacked ? '' : `translate(${pos.e * (1-progress)} ${pos.f * (1-progress)})`
    base.setAttribute('transform', move(oldPos, transfer))
    base.setAttribute('d', stepPath(before.map((v, i) => v + finish * (after[i] - v))))
    const origin = before.map(v => stacked ? v : 102 + (v - 102) * merge)
    const edge = tree.map((v, i) => stacked
      ? before[i] + merge * (after[i] - before[i])
      : v + merge * (after[i] - v))
    const ribbon = origin.map((v, i) => `M${28 + 16*i} ${v}h16V${edge[i]}h-16Z`).join('')
    for (const item of [band, correction]) {
      item.setAttribute('transform', move(treePos, merge))
      item.setAttribute('opacity', ease(stacked ? 320 : 790, 180) * (1 - finish))
    }
    band.setAttribute('d', ribbon)
    correction.setAttribute('d', stepPath(edge))
    sumFrame = requestAnimationFrame(draw)
  }
  draw(start)
}

function renderOverview(motion = true) {
  stopSum()
  const m = iteration
  const r = model.rounds[m - 1]
  const limit = residualLimit()
  const old = number(r.before[pick])
  const output = signed(r.output[pick])
  const delta = signed(rate * r.output[pick])
  const updated = number(r.prediction[pick])
  const panel = (title, caption, graph, note) =>
    `<article class="card"><h3>${title}</h3><p>${caption}</p>${graph}<div>${note}</div></article>`
  $('panels').innerHTML = panel(m === 1 ? '① 先猜一个平均值' : '① 上一轮的总预测',
    '蓝点是真实值，绿线是预测。竖线越长，差得越多。',
    overviewChart(y, r.before, 0), `旧预测　${old}`) +
    panel(`② 第 ${m} 棵树拟合残差`, '每根柱子是真实值减去旧预测。紫色台阶是这组残差的平均值。',
      overviewChart(r.residuals, r.output, limit), `${rate} × (${output}) ≈ ${delta}`) +
    panel('③ 把修正加回去', '灰虚线是旧预测。正的修正往上加，负的往下减，得到新的绿线。',
      overviewChart(y, r.prediction, 0, r.before), `新预测　${updated}`)
  $('track').value = pick
  $('sumText').innerHTML = `<b>${old}</b> ＋ <b>(${delta})</b> ≈ <b>${updated}</b>　<span>真实值 ${y[pick]}</span>`
  if (motion) animateSum(r, limit)
  $('iteration').textContent = `第 ${m} / ${treeCount} 棵 · 逐项相加`
  $('prevTree').disabled = m===1
  $('nextTree').disabled = m===treeCount
  $('runTrees').disabled = treeCount===1
  $('runTrees').textContent = autoplay ? '暂停' : m===treeCount ? '重新演示' : '连续演示'
  let terms = `<span>均值<b>${number(model.base)}</b></span>`
  model.rounds.forEach((row,i) => {
    if (i === m) terms += `<span>＝ 第 ${m} 轮预测</span><span class="pending">待加入</span>`
    const values = row.output.map(v=>v*rate)
    terms += `<span class="term ${i>=m?'future':''}">${i<m?"＋":""}<button data-round="${i+1}" aria-pressed="${i+1===m}">${overviewChart(null,values,limit*rate,null,true)}${rate} × 树 ${i+1}</button></span>`
  })
  $('terms').innerHTML = terms + (m===treeCount ? `<span>＝ 第 ${m} 轮预测</span>` : "")
  $('outcome').textContent = `训练均方误差（越低越好）　${number(model.errors[m-1])} → ${number(model.errors[m])}　·　${m===treeCount?'已加完所有树。点击小图回看任一轮。':'点击小图切换轮次，浅色项尚未加入。'}`
}

function showRound(m, play = false) {
  stopTrees()
  iteration = m
  if (play && m < treeCount) autoplay = setTimeout(()=>showRound(m+1,true),3500)
  renderOverview()
}

$('terms').onclick = event => {
  const b = event.target.closest('[data-round]')
  if (b) showRound(Number(b.dataset.round))
}
$('prevTree').onclick = () => showRound(iteration-1)
$('nextTree').onclick = () => showRound(iteration+1)
$('runTrees').onclick = () => {
  if (!autoplay) return showRound(iteration === treeCount ? 1 : iteration, true)
  stopTrees()
  renderOverview(false)
}
$('replaySum').onclick = () => showRound(iteration)
function followPoint(i) {
  pick = i
  showRound(iteration)
}
$('track').onchange = event => followPoint(Number(event.target.value))
$('panels').onclick = event => {
  const svg = event.target.closest('svg')
  if (!svg) return
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse())
  followPoint(Math.max(0, Math.min(y.length - 1, Math.round((point.x - overviewX(0)) / (overviewX(1) - overviewX(0))))))
}
$('viewMode').onclick = () => {
  stopTrees()
  stop()
  detail = !detail
  if (detail) t = iteration*4-2
  else iteration = Math.max(1,Math.ceil(t/4))
  render()
}

function render() {
  const overview = !detail && !comparison
  const growing = !comparison && stepAt(t) === STEP.TREE
  if (!growing) growth = null
  $('cutTools').hidden = !growing
  $('pathMode').hidden = true
  $('overview').hidden = !overview
  $('detailLab').hidden = overview
  $('detailSteps').hidden = !detail || Boolean(comparison)
  $('viewMode').hidden = Boolean(comparison)
  $('viewMode').textContent = detail ? '← 返回多树总览' : '查看单棵树与 Python →'
  if (animation !== null) {
    cancelAnimationFrame(animation)
    animation = null
  }
  $('metricBar').hidden = !comparison
  $('phases').hidden = Boolean(comparison)
  $('etaNote').textContent = comparison
    ? `每棵树的修正分别采纳 ${comparison.map(line => Math.round(line.eta * 100) + '%').join('、')}`
    : `每棵树给出修正，学习率 ${rate} 表示采纳 ${Math.round(rate * 100)}%`
  $('compareLabel').textContent = comparison ? '返回实验' : '对比学习率'
  $('compare').setAttribute('aria-pressed', String(Boolean(comparison)))
  $('sample').value = pick
  if (overview) renderOverview()
  if (comparison) {
    renderComparison()
    lastStep = null
  } else {
    const step = stepAt(t)
    renderPhases(phases, step)
    renderStep(step, Math.max(1, Math.ceil(t / 4)))
    lastStep = step
  }
}

function index() {
  return comparison ? compareRound : t
}

function lastIndex() {
  return comparison ? treeCount : treeCount * 4
}

function stop() {
  if (growth) growth.scanning = false
  clearTimeout(timer)
  timer = null
}

function go(value, play = false) {
  stop()
  if (comparison) compareRound = value
  else t = value
  if (play && value < lastIndex()) {
    const delay = (comparison ? 1500 : 3800) / parseFloat($('speed').value)
    timer = setTimeout(() => {
      if (currentSplit()) scanCuts(true)
      else go(value + 1, true)
    }, delay)
  }
  render()
}

function chooseSample(i) {
  pick = i
  go(t)
}

$('sample').innerHTML = datasets[0].map((_, i) => `<option value="${i}">x = ${i}</option>`).join('')
$('track').innerHTML = $('sample').innerHTML
$('sample').onchange = event => chooseSample(Number(event.target.value))
$('data').onchange = () => rebuild(true)
for (const id of ['rate', 'depth', 'trees']) $(id).onchange = () => rebuild()

$('compare').onclick = () => {
  stopTrees()
  stop()
  if (comparison) comparison = null
  else { metric = 'validation'; prepareComparison() }
  py = pythonSource()
  render()
}

$('phases').onclick = event => {
  const button = event.target.closest('[data-step]')
  if (!button) return
  const step = Number(button.dataset.step)
  const start = Math.max(0, Math.ceil(t / 4) - 1) * 4
  go(step === STEP.BASE ? 0 : start + step)
  if (event.detail === 0) $('phases').querySelector('[aria-current]').focus()
}

$('plot').onclick = event => {
  const step = stepAt(t)
  if (!comparison && step === STEP.TREE) {
    const point = new DOMPoint(event.clientX,event.clientY).matrixTransform($('plot').getScreenCTM().inverse())
    const pos = (point.x-40)/27
    if (currentSplit()) return tryCut(Math.round(pos))
    growth.trace = true
    return chooseSample(Math.max(0,Math.min(y.length-1,Math.floor(pos))))
  }
  const screen = new DOMPoint(event.clientX, event.clientY)
  const point = screen.matrixTransform($('plot').getScreenCTM().inverse())
  const fraction = Math.max(0, Math.min(1, (point.x - axisX(0)) / (axisX(1, 1) - axisX(0))))
  if (comparison || step === STEP.ERROR) {
    const round = Math.round(fraction * treeCount)
    go(comparison ? round : Math.min(round * 4, t))
  } else {
    chooseSample(Math.round(fraction * (y.length - 1)))
  }
}

$('plot').onkeydown = event => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
  event.preventDefault()
  const delta = event.key === 'ArrowLeft' ? -1 : 1
  if (currentSplit()) return tryCut((growth.trial?.cut ?? currentSplit().start)+delta)
  if (growth) growth.trace = true
  if (comparison || stepAt(t) === STEP.ERROR) {
    const change = comparison ? delta : delta * 4
    go(Math.min(lastIndex(), Math.max(0, index() + change)))
  } else {
    chooseSample((pick + delta + y.length) % y.length)
  }
}

$('back').onclick = () => {
  if (growth?.trial) return tryCut(currentSplit().start)
  if (growth?.count) return $('undoCut').onclick()
  go(index() - 1)
}
$('next').onclick = () => currentSplit() ? advanceCut() : go(index() + 1)
$('time').oninput = event => go(Number(event.target.value))
$('play').onclick = () => {
  if (timer) go(index())
  else go(index() === lastIndex() ? 0 : index(), true)
}

bindCodePanel(() => py)
rebuild()
