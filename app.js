const colors = ['#3266ed', '#e86427', '#009780', '#8a54d8', '#d43c78']

// Python 是供阅读和复制的对照代码。调整它的行数时，同步检查 renderStep 中的高亮行号。
const py = `import numpy as np

def kmeans(X, k):
    rng = np.random.default_rng()
    ids = rng.choice(len(X), k, replace=False)
    C = X[ids].copy()
    while True:
        D = np.linalg.norm(
            X[:, None] - C, axis=2)
        y = D.argmin(axis=1)
        new = np.array([
            X[y == j].mean(axis=0)
            if (y == j).any() else C[j]
            for j in range(k)])
        if np.array_equal(new, C):
            return y, C
        C = new`

// 每帧的 s 表示算法步骤。初始化只执行一次，之后每轮重复后四步。
const STEP = {
  INIT: 0,
  DISTANCE: 1,
  ASSIGN: 2,
  MOVE: 3,
  CHECK: 4,
}

let X = []           // 二维样本，X[i] = [x, y]
let frames = []      // 本次实验的完整执行记录
let t = 0            // 当前帧下标，从 0 开始
let pick = 0         // 选中样本的下标
let timer = null
let focusCenter = null // 点击距离条时查看指定中心，默认展开最近的中心
let traceEnd = null    // 追踪样本时，第二次分配完成后自动暂停
let resume = null      // 挑战前的实验进度
let animation = null
let lastFrame = null

let challenge = false
let game
let drag = null

// 固定入口 test.html 用相同的种子和操作顺序重现实验。
let seed = location.search === '?seed=2027' ? 2027 : Math.floor(Math.random() * 4294967296)
let dataSeed = seed

function nextSeed(value) {
  return (Math.imul(value, 1664525) + 1013904223) >>> 0
}

function seededRandom() {
  seed = nextSeed(seed)
  return seed / 4294967296
}

const rand = seededRandom

function noise() {
  return rand() + rand() + rand() - 1.5
}

function generate() {
  dataSeed = seed
  const dataset = $('data').selectedIndex
  X = Array.from({ length: 120 }, (_, i) => {
    // 三种分布都先抽取角度，保持固定场景的随机数调用顺序。
    const angle = rand() * Math.PI
    const side = i % 2

    switch (dataset) {
      case 0: { // 团状分布，依次在三个位置附近生成样本
        const group = i % 3
        return [
          [2.6, 7.4, 5.3][group] + noise() * 1.6,
          [2, 2.3, 4.55][group] + noise() * 0.96,
        ]
      }
      case 1: // 双月牙，交替生成上、下半圆
        return [
          4 + 2 * Math.cos(angle) + 2 * side + noise() * 0.32,
          2.6 + 2 * Math.sin(angle) * (side ? -1 : 1) + 0.9 * side + noise() * 0.32,
        ]
      default: { // 同心圆，交替使用内圈和外圈半径
        const radius = side ? 2.55 : 1.22
        return [
          5 + radius * Math.cos(angle * 2) + noise() * 0.24,
          3 + radius * Math.sin(angle * 2) + noise() * 0.24,
        ]
      }
    }
  })
  init()
}

// K-Means 使用原始坐标计算欧氏距离。保留两位小数只用于显示。
function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}

function nearestIndex(distances) {
  // 与 NumPy 的 argmin 一致，距离相等时选择最先出现的下标。
  return distances.indexOf(Math.min(...distances))
}

function init() {
  stop()
  challenge = false
  traceEnd = null
  resume = null
  focusCenter = null
  t = 0
  pick = 0
  frames = []

  const k = Number($('k').value)
  const ids = []
  while (ids.length < k) {
    const id = Math.floor(rand() * X.length)
    if (!ids.includes(id)) ids.push(id)
  }
  frames = runKMeans(X, ids)
  render()
}

function runKMeans(rows, ids) {
  const log = []
  // 沿用 Python 里的记号。C[j] 是第 j 个中心，y[i] 是样本 i 所属的簇。
  let C = ids.map(i => rows[i])
  let y = null
  let round = 1

  function addFrame(s, extra = {}) {
    // 帧保存对数组的引用。更新时用 map 生成新数组，原地修改会影响回放中的旧帧。
    log.push({ s, C, y, round, ...extra })
  }

  addFrame(STEP.INIT, { ids })
  for (; round <= 300; round++) {
    // D[i][j] 是样本 i 到中心 j 的距离。分配之前，颜色仍对应上一次的 y。
    const D = rows.map(point => C.map(center => distance(center, point)))
    addFrame(STEP.DISTANCE, { D })

    y = D.map(nearestIndex)
    addFrame(STEP.ASSIGN, { D })

    const old = C
    C = centroids(old, y, rows)
    addFrame(STEP.MOVE, { old })

    const shift = Math.max(...C.map((center, j) => distance(center, old[j])))
    addFrame(STEP.CHECK, { shift })
    if (shift === 0) break
  }

  return log
}

// SVG 的 y 轴向下，数学坐标的 y 轴向上。绘图和点击选点共用这个坐标变换。
function pos([x, y]) {
  return [30 + 54 * x, 340 - 54 * y]
}

// 比较到两个中心的平方距离，二次项抵消，等距线就是两中心的垂直平分线。
// 对矩形依次裁切，保留比其他所有中心都近的部分，得到该中心的 Voronoi 分区。
function region(centers, j) {
  let polygon = [[0, 0], [10, 0], [10, 6], [0, 6]]
  const [cx, cy] = centers[j]
  for (const [index, [x, y]] of centers.entries()) {
    if (index === j) continue
    if (x === cx && y === cy) {
      if (index < j) return []
      continue
    }

    const side = ([u, v]) => (u - (x + cx) / 2) * (x - cx) + (v - (y + cy) / 2) * (y - cy)
    const inside = []
    polygon.forEach((a, i) => {
      const b = polygon[(i + 1) % polygon.length]
      const start = side(a)
      const end = side(b)
      if (start <= 0) inside.push(a)
      if ((start <= 0) !== (end <= 0)) {
        const ratio = start / (start - end)
        inside.push(a.map((v, axis) => v + ratio * (b[axis] - v)))
      }
    })
    polygon = inside
  }
  return polygon
}

function regionMarkup(centers) {
  if (!$('regions').checked || challenge) return ''
  return centers.map((_, j) => {
    const points = region(centers, j).map(pos).join(' ')
    return `<polygon points="${points}" fill="${colors[j]}" fill-opacity=".115" ` +
      `stroke="${colors[j]}" stroke-opacity=".36" stroke-width="1" stroke-dasharray="4 3"/>`
  }).join('')
}

function gridMarkup() {
  let grid = ''
  for (let x = 0; x <= 10; x++) {
    const [px] = pos([x, 0])
    grid += `<path d="M${px} 16v324"/><text x="${px}" y="356">${x}</text>`
  }
  for (let y = 0; y <= 6; y++) {
    const [, py] = pos([0, y])
    grid += `<path d="M30 ${py}h540"/><text x="15" y="${py + 4}">${y}</text>`
  }
  return `<g stroke="#8194b9" stroke-opacity=".19" fill="#627591" font-size="10.5" text-anchor="middle">${grid}</g>`
}

// 初始中心可能挨得很近。只移动编号，用引线指回实际坐标。
function markerPositions(centers) {
  const points = centers.map(pos)
  const labels = []
  for (const point of points) {
    const crowded = points.some(other => other !== point && distance(point, other) < 27)
    let label = point
    if (crowded) {
      const [x, y] = point
      const offsets = [[0, -30], [0, 30], [30, 0], [-30, 0], [26, -26], [-26, 26], [26, 26], [-26, -26]]
      const candidates = offsets.map(([dx, dy]) => [x + dx, y + dy])
      label = candidates.find(([u, v]) =>
        u > 26 && u < 575 && v > 14 && v < 337 &&
        points.every(p => distance(p, [u, v]) > 26) &&
        labels.every(p => distance(p, [u, v]) > 27)
      ) || point
    }
    labels.push(label)
  }
  return labels
}

function markerMarkup(centers) {
  return markerPositions(centers).map(([x, y], j) => {
    const [cx, cy] = pos(centers[j])
    const pointer = x === cx && y === cy ? '' :
      `<path d="M${cx} ${cy}L${x} ${y}" stroke="${colors[j]}" stroke-width="2"/>` +
      `<circle cx="${cx}" cy="${cy}" r="5" fill="${colors[j]}" stroke="white"/>`
    const movable = challenge && !game.done && game.y.includes(j)
    const handle = movable ? `data-handle="${j}" class="handle"` : ''
    return `<g ${handle}>` + pointer + `<g transform="translate(${x} ${y})" fill="${colors[j]}">` +
      `<circle r="18" opacity=".18"/><circle r="12" stroke="white" stroke-width="2.5"/>` +
      `<text y="4.5" fill="white" font-size="13" font-weight="750" text-anchor="middle">${j + 1}</text></g></g>`
  }).join('')
}

function segment(from, to, color, solid) {
  const [x1, y1] = pos(from)
  const [x2, y2] = pos(to)
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" ` +
    `stroke-width="${solid ? 2.8 : 1.6}" stroke-dasharray="${solid ? 'none' : '5 4'}"/>`
}

function measurement(frame, selected) {
  const from = pos(X[pick])
  const to = pos(frame.C[selected])
  const color = colors[selected]
  const value = distanceValues(frame.D[pick])[selected]
  const width = value.length * 7.5 + 14
  const length = distance(from, to)
  if (length < width + 45) return ''

  // 数字靠近中心一侧，给黑圈样本的编号和途经的其他中心留出空间。
  for (const ratio of [0.6, 0.45, 0.75]) {
    const [x, y] = from.map((v, axis) => v + ratio * (to[axis] - v))
    const clear = frame.C.map(pos).every(([cx, cy]) =>
      Math.abs(cx - x) > width / 2 + 15 || Math.abs(cy - y) > 26
    )
    if (clear && length * ratio > 72) {
      return `<g transform="translate(${x} ${y})">` +
        `<rect x="${-width / 2}" y="-10" width="${width}" height="20" rx="6" fill="white" stroke="${color}"/>` +
        `<text y="4" fill="#14233e" font-size="12" font-weight="650" text-anchor="middle">${value}</text></g>`
    }
  }
  return ''
}

function selectionMarkup(centers) {
  const [x, y] = pos(X[pick])
  // 标签放在远离中心的一侧，尤其避免重心挑战时挡住答案选项。
  const markers = [...centers.map(pos), ...markerPositions(centers)]
  const locations = [[14, -31], [-69, -31], [14, 11], [-69, 11], [-27, -40], [-27, 19]]
  const [labelX, labelY] = locations.find(([dx, dy]) =>
    x + dx >= 2 && x + dx < 543 && y + dy >= 0 && y + dy < 330 &&
    markers.every(([cx, cy]) => Math.abs(cx - x - dx - 27) > 42 || Math.abs(cy - y - dy - 10) > 25)
  ) || locations[0]
  const radius = markers.some(center => distance(center, [x, y]) < 5) ? 16 : 9
  return `<g transform="translate(${x} ${y})">` +
    '<circle class="selection" r="10" fill="none" stroke="#12254a" stroke-width="2"/>' +
    `<circle r="${radius}" fill="none" stroke="white" stroke-width="5"/>` +
    `<circle r="${radius}" fill="none" stroke="#12254a" stroke-width="2"/>` +
    `<rect x="${labelX}" y="${labelY}" width="55" height="21" rx="5" fill="#14233e"/>` +
    `<text x="${labelX + 27.5}" y="${labelY + 14}" font-size="11.5" font-weight="600" ` +
    `fill="white" text-anchor="middle">X[${pick}]</text></g>`
}

// 每次进入移动帧都从当前时刻开始计时，中心和分区沿用同一组插值坐标。
function animateMove(old, centers) {
  const start = performance.now()
  function draw(now) {
    const progress = Math.min(1, Math.max(0, (now - start) / 540))
    const eased = 1 - (1 - progress) ** 3
    const moving = centers.map((center, j) =>
      center.map((value, axis) => old[j][axis] + (value - old[j][axis]) * eased)
    )
    $('cells').innerHTML = regionMarkup(moving)
    $('markers').innerHTML = markerMarkup(moving)
    animation = progress < 1 ? requestAnimationFrame(draw) : null
  }
  animation = requestAnimationFrame(draw)
}

function renderPlot(frame, selected, reveal) {
  if (animation !== null) {
    cancelAnimationFrame(animation)
    animation = null
  }

  const { C, y, D, old } = frame
  const moving = old && lastFrame !== frame && typeof requestAnimationFrame === 'function' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  const centers = moving ? old : C
  let svg = (challenge ? '<rect width="600" height="362" fill="transparent"/>' : '') + `<g id="cells">${regionMarkup(centers)}</g>` + gridMarkup()

  if (old) {
    old.forEach((center, j) => {
      const [x, py] = pos(center)
      svg += `<circle cx="${x}" cy="${py}" r="8" stroke="${colors[j]}" fill="none" stroke-dasharray="3 2"/>`
      svg += segment(center, C[j], colors[j], true)
    })
  }

  // 空心点尚未分簇。分配后点的颜色只由 y 决定，底色始终来自当前中心的位置。
  X.forEach((point, i) => {
    const [cx, cy] = pos(point)
    const color = y ? colors[y[i]] : '#657eaa'
    svg += `<circle class="dot" cx="${cx}" cy="${cy}" r="4.65" opacity=".95" ` +
      `fill="${y ? color : '#fff'}" stroke="${y ? '#fff' : color}" stroke-width="${y ? 1.1 : 1.8}"/>`
  })

  if (D) {
    C.forEach((center, j) => {
      svg += segment(X[pick], center, colors[j], reveal && selected === j)
    })
    if (reveal) svg += measurement(frame, selected)
  }

  svg += `<g id="markers">${markerMarkup(centers)}</g>`
  if (D || old || traceEnd !== null) svg += selectionMarkup(C)
  $('plot').innerHTML = svg
  if (moving) animateMove(old, C)
  lastFrame = frame
}

function format(value) {
  return value.toFixed(2)
}

function formatPoint(point) {
  return `(${point.map(format).join(', ')})`
}

function sse({ C, y }, rows=X) {
  return rows.reduce((sum, point, i) => sum + distance(point, C[y[i]]) ** 2, 0)
}

// 距离很接近时，增加显示位数，避免把不同的候选值显示成相同的最小值。
function distanceValues(row) {
  const min = Math.min(...row)
  let digits = 2
  while (digits < 6 && row.some(d => d > min && d.toFixed(digits) === min.toFixed(digits))) {
    digits++
  }
  return row.map(d => d.toFixed(digits))
}

function renderVariables(frame, reveal) {
  const { s, C, y, D, ids, old, shift } = frame
  const rows = [['X.shape', `(${X.length}, 2)`], ['k', C.length]]
  if (ids) rows.push(['ids', `[${ids.join(', ')}]`])
  if (!ids) rows.push([`X[${pick}]`, formatPoint(X[pick])])

  // 在 Python 执行 C = new 之前，C 仍指向本轮开始时的中心。
  const before = old || (s === STEP.CHECK && frames[t - 1].old)
  if (D) {
    const values = reveal ? `[${distanceValues(D[pick]).join(', ')}]` : '答题后揭晓'
    rows.push([`D[${pick}]`, values])
  }
  if (y) rows.push([`y[${pick}]`, s === STEP.DISTANCE ? `${y[pick]}（上一轮）` : y[pick]])
  if (shift !== undefined) rows.push(['最大位移', formatShift(shift)])

  C.forEach((center, j) => {
    if (before) {
      rows.push([`C[${j}] → new[${j}]`, `${formatPoint(before[j])} → ${formatPoint(center)}`])
    } else {
      rows.push([`C[${j}]`, formatPoint(center)])
    }
  })
  $('variables').innerHTML = rows.map(([name, value]) =>
    `<div><b>${name}</b><span>${value}</span></div>`
  ).join('')
}

function badge(j) {
  return `<span class="number" style="--tone:${colors[j]}">${j + 1}</span>`
}

function initialFormula({ C, ids }) {
  const rows = C.map((point, j) =>
    `<div class="value-row">${badge(j)}<span>X[${ids[j]}]</span><b>${formatPoint(point)}</b></div>`
  )
  return `<div class="equation">C = X[ids]</div>` +
    `<div class="calculation">ids = [${ids.join(', ')}]</div><div class="values">${rows.join('')}</div>`
}

function distanceFormula(frame, selected, nearest, reveal) {
  const symbolic = '<div class="equation">d = <span class="radical">√<span>(x₁ − μ₁)² + (x₂ − μ₂)²</span></span></div>'
  if (!reveal) return symbolic + '<div class="detail">比较黑圈到各中心的虚线长度，选出最短的一条。</div>'

  const row = frame.D[pick]
  const values = distanceValues(row)
  const max = Math.max(...row)
  const bars = row.map((value, j) => {
    const label = j === nearest ? '<small>最近</small>' : ''
    const percent = max ? 100 * value / max : 0
    return `<button class="value-row" data-center="${j}" aria-pressed="${j === selected}" ` +
      `aria-label="查看到中心 ${j + 1} 的距离计算" style="--tone:${colors[j]}">` +
      `${badge(j)}<span class="bar"><i style="width:${percent}%"></i></span>` +
      `<b>${label}${values[j]}</b></button>`
  })

  const [x, y] = X[pick].map(format)
  const [cx, cy] = frame.C[selected].map(format)
  const digits = values[selected].split('.')[1].length
  const deltas = X[pick].map((v, axis) => Math.abs(v - frame.C[selected][axis]).toFixed(digits + 1))
  const terms = digits > 2 ? `${deltas[0]}² + ${deltas[1]}²` : `(${x} − ${cx})² + (${y} − ${cy})²`
  const formula = `<div class="equation numbers"><span class="radical">√` +
    `<span>${terms}</span></span> ≈ <b>${values[selected]}</b></div>`
  const assignment = `<div class="calculation result">y[${pick}] = argmin(D[${pick}]) = ${nearest}</div>`
  const top = frame.s === STEP.ASSIGN ? assignment : symbolic

  return top + `<div class="values">${bars.join('')}</div>` + formula
}

function meanFormula({ C, y, old }, j, count) {
  const sums = [0, 1].map(axis => {
    const sum = X.reduce((total, point, i) => total + (y[i] === j ? point[axis] : 0), 0)
    return format(sum)
  })
  return '<div class="equation">μ′ = (Σ xᵢ) / n</div>' +
    `<div class="calculation">(${sums[0]} / ${count}, ${sums[1]} / ${count})</div>` +
    `<div class="calculation result">≈ ${formatPoint(C[j])}</div>` +
    `<div class="detail">${badge(j)} 原中心 ${formatPoint(old[j])}　→　新中心 ${formatPoint(C[j])}</div>`
}

function formatShift(shift) {
  return shift > 0 && shift < 0.005 ? shift.toExponential(1) : format(shift)
}

function checkFormula({ C, shift }) {
  const { old } = frames[t - 1]
  const moves = C.map((point, j) => formatShift(distance(point, old[j])))
  return '<div class="equation">Δ = max ‖μ′ − μ‖₂</div>' +
    `<div class="calculation">max(${moves.join(', ')})</div>` +
    `<div class="calculation result">Δ ${shift === 0 ? '=' : '≈'} ${formatShift(shift)}</div>`
}

function describeDistances(frame, nearest) {
  const previous = frame.y?.[pick]
  if (previous !== undefined && previous !== nearest) {
    return `X[${pick}] 没动，离它最近的中心却从 ${previous + 1} 变成了 ${nearest + 1}。现在的颜色还属于上一轮，下一步看它换簇。`
  }
  if (previous !== undefined) {
    return `点的颜色记录上一轮的归属。重新量一遍，X[${pick}] 仍然离中心 ${nearest + 1} 最近。点距离条可以查看计算过程。`
  }
  return `从黑圈出发，分别量出到 ${frame.C.length} 个中心的直线距离。点下面的距离条，看看每个数是怎么算出来的。`
}

// 每一步的自然语言、计算过程和 Python 行号由同一个帧决定。
function renderStep(frame, nearest, selected, reveal) {
  const { s, C, y, D, shift } = frame
  const title = $('title')
  const math = $('math')
  const desc = $('desc')
  $('steps').textContent = D ? `X[${pick}] = ${formatPoint(X[pick])}` : `${X.length} 个样本 · K = ${C.length}`

  switch (s) {
    case STEP.INIT:
      title.textContent = '选择初始中心'
      desc.textContent = `先随机挑出 ${C.length} 个样本当中心。` + ($('regions').checked
        ? '每块底色里的点，都离同一个中心最近。试着重新选中心，看分界线怎么变。'
        : '空心点还没有分簇。点一个样本，就能看到它离每个中心有多远。')
      math.innerHTML = initialFormula(frame)
      renderPython(py, [4, 5, 6])
      break

    case STEP.DISTANCE:
      title.textContent = '计算距离'
      desc.textContent = describeDistances(frame, nearest)
      math.innerHTML = distanceFormula(frame, selected, nearest, reveal)
      renderPython(py, [8, 9])
      break

    case STEP.ASSIGN: {
      const previous = frames[t - 1].y?.[pick]
      const tied = D[pick].filter(value => value === D[pick][nearest]).length > 1
      let reason = `最短的线连到中心 ${nearest + 1}，所以 X[${pick}] 归到这一簇。`
      if (tied) {
        reason = `有多个中心并列最近，argmin 选最先出现的中心 ${nearest + 1}。`
      } else if (previous !== undefined && previous !== nearest) {
        reason = `X[${pick}] 从中心 ${previous + 1} 换到了更近的中心 ${nearest + 1}。`
      }
      title.textContent = '分配类别'
      desc.textContent = reason + `Python 从 0 编号，所以 y[${pick}] = ${nearest}。`
      math.innerHTML = distanceFormula(frame, selected, nearest, reveal)
      renderPython(py, [10])
      break
    }

    case STEP.MOVE: {
      const j = y[pick]
      const size = y.filter(label => label === j).length
      title.textContent = '移动中心'
      desc.textContent = `第 ${j + 1} 簇有 ${size} 个样本。把它们的横、纵坐标分别取平均，就得到新中心。` +
        (traceEnd !== null ? `留意 X[${pick}]，它自己没动。` : '这样能让这簇的距离平方和最小。')
      math.innerHTML = meanFormula(frame, j, size)
      renderPython(py, [11, 12, 13, 14])
      break
    }

    case STEP.CHECK:
      math.innerHTML = checkFormula(frame)
      if (shift === 0) {
        title.textContent = '已收敛'
        desc.textContent = `所有中心都停下来了！${frame.round} 轮后，簇内距离平方和（SSE）为 ${format(sse(frame))}。` +
          '换一组起点试试，还能得到更小的值吗？'
        renderPython(py, [15, 16])
      } else {
        title.textContent = '检查收敛'
        const question = traceEnd !== null ? `X[${pick}] 还会属于原来的簇吗？` : '下一轮要用新位置重新计算距离。'
        desc.textContent = `移动最远的中心走了约 ${formatShift(shift)} 个单位。` + question
        renderPython(py, [15, 17])
      }
      break
  }
}

function centroids(old, y, rows=X) {
  return old.map((center, j) => {
    const group = rows.filter((_, i) => y[i] === j)
    if (group.length === 0) return center

    // 分别求横、纵坐标的均值，得到新中心。
    return [0, 1].map(axis => {
      const sum = group.reduce((total, point) => total + point[axis], 0)
      return sum / group.length
    })
  })
}

// 保留玩家的中心，用它们决定下一轮的归属。评分时固定本轮标签。
function startRound(C, round, history) {
  const y = X.map(x => nearestIndex(C.map(c => distance(x, c))))
  const best = centroids(C, y)
  game = { C: C.slice(), y, best, round, history, active: Math.min(...y), done: false,
    placed: C.map((_, j) => !y.includes(j)), initial: sse({ C, y }) }
  render()
}

function placeCenter(point) {
  if (game.done) return
  game.C[game.active] = point
  game.placed[game.active] = true
  const next = game.placed.indexOf(false)
  if (next >= 0) game.active = next
  render()
}

function renderGame() {
  const { C, y, best, active, placed, done, round, history, initial } = game
  const loss = sse(game)
  const optimum = sse({ C: best, y })
  const points = Math.round(100 * (optimum + 1e-9) / (loss + 1e-9))
  const final = round === 3
  const quiz = $('quiz')
  const occupied = new Set(y)
  const remaining = placed.filter(value => !value).length
  renderControls({ s: STEP.MOVE, round })
  renderPlot({ C, y }, active, true)
  if (done) best.forEach((center, j) => {
    if (!occupied.has(j)) return
    const [x, py] = pos(center)
    $('plot').innerHTML += segment(C[j], center, colors[j], true) +
      `<path d="M${x-9} ${py}h18M${x} ${py-9}v18" stroke="#14233e" stroke-width="4"/>`
  })
  $('title').textContent = done ? '你的中心偏了多远？' : '把中心放到同色点的重心'
  $('steps').textContent = `第 ${round} / 3 轮`
  $('desc').textContent = done
    ? '黑十字是同色点的平均位置。分组不变时，中心偏离均值 d，误差会增加「样本数 × d²」。' +
      (final ? '三轮结束，看看你的总分吧！' : '下一轮按你的落点重新分组。')
    : '按住任意编号，拖到同色点的平均位置，松手放下。提交前可以反复调整。远处的点也会拉动重心，别只盯着最密的地方。'
  $('hint').textContent = done ? '编号是你的落点，十字是最优位置' : remaining
    ? `拖动编号，松手放下 · 还需放置 ${remaining} 个`
    : '已全部放好，可以提交或继续拖动'
  $('math').innerHTML = done
    ? `起始 SSE ${format(initial)} → 你的 ${format(loss)}<br>本轮最低 ${format(optimum)} · 得分 ${points}/100<div class="detail">得分 ≈ 最低 SSE ÷ 你的 SSE × 100</div>`
    : 'SSE = Σ ‖样本 − 所属中心‖²<br>目标是让所有点的距离平方和尽量小'
  $('variables').innerHTML = C.map((c,j) => `<div>中心 ${j+1} · ${y.filter(v=>v===j).length} 点 · ${formatPoint(c)}${!occupied.has(j) ? ' · 空簇，保留原位' : done ? ' → 均值 '+formatPoint(best[j]) : ''}</div>`).join('')
  renderPython(py, [11,12,13,14])
  quiz.innerHTML = `<strong>${done ? '累计 '+(history+points)+' / '+round*100 : '第 '+round+' 轮 · 拖动中心，或选编号后点击画布'}</strong>`
  C.forEach((_, j) => {
    const b = document.createElement('button')
    b.textContent = !y.includes(j) ? (j+1)+' 空簇保留' : done ? (j+1)+' 偏差 '+format(distance(C[j],best[j])) : (placed[j]?'✓ ':'')+'中心 '+(j+1)
    b.style.color = colors[j]
    if (active === j && !done) b.style.borderColor = colors[j]
    b.disabled = done || !y.includes(j)
    b.onclick = () => { game.active = j; render() }
    quiz.append(b)
  })
  const b = document.createElement('button')
  b.className = 'next-question'
  b.disabled = !placed.every(Boolean)
  b.textContent = !done ? '提交落点' : final ? '再战一次' : '重新分簇 →'
  b.onclick = () => {
    if (!done) { game.done = true; render() }
    else if (final) startRound(frames[0].C, 1, 0)
    else startRound(C, round+1, history+points)
  }
  quiz.append(b)
}

const phases = ['选中心', '算距离', '分配类别', '移动中心', '检查收敛']

// 当前轮分配前后，或移动中心后下一轮即将发生的变化。
function changedSamples(round) {
  const index = (round - 1) * 4 + STEP.ASSIGN
  const previous = frames[index - 1]?.y
  if (!previous) return []
  const assigned = frames[index].y
  const changes = []
  previous.forEach((label, i) => {
    if (assigned[i] !== label) changes.push(i)
  })
  return changes
}

function renderControls(frame) {
  renderProgress(t, frames.length, timer, `第 ${frame.round} 轮`, `SSE ${frame.y ? format(sse(frame)) : '—'}`)
  $('modeLabel').textContent = challenge ? '返回实验' : '重心挑战'
  $('quiz').hidden = !challenge
  $('startCompare').hidden = challenge
  $('chart').querySelector('footer').hidden = challenge
  $('regionsLabel').hidden = challenge
  for (const id of ['data', 'k', 'regen', 'init']) {
    $(id).disabled = challenge
    $(id).title = challenge ? '返回实验后可修改' : ''
  }
  $('plot').setAttribute('aria-label', challenge ? '拖动中心编号，松手放置' : '点击样本或使用左右方向键查看距离')
  renderPhases(phases, frame.s, challenge)

  const nextRound = frame.s === STEP.MOVE || frame.s === STEP.CHECK
  const changes = challenge ? [] : changedSamples(frame.round + Number(nextRound))
  $('trace').hidden = frame.s !== STEP.INIT
  $('switchPoint').hidden = changes.length === 0
  if (changes.length) $('switchPoint').textContent = `查看换簇点 (${changes.length}) →`
  const hint = $('hint')
  if (challenge) {
    hint.textContent = ''
  } else if (changes.length && frame.s === STEP.ASSIGN) {
    hint.textContent = '本轮有样本换了簇'
  } else if (changes.length) {
    hint.textContent = $('regions').checked ? '点色和底色不同，重新分配时会换簇' : '有样本离其他中心更近了'
  } else if (frame.s === STEP.INIT) {
    hint.textContent = '点击样本看距离，或跟随演示'
  } else if (traceEnd !== null) {
    hint.textContent = `正在追踪 X[${pick}]，第二次分配后暂停`
  } else if (frame.s === STEP.MOVE) {
    hint.textContent = '点选样本，查看所在簇的新中心'
  } else {
    hint.textContent = '点击任意样本，比较它到各中心的距离'
  }
}

function render() {
  if (challenge) return renderGame()
  const frame = frames[t]
  const nearest = frame.D && nearestIndex(frame.D[pick])
  const selected = focusCenter ?? nearest
  const reveal = true

  renderPlot(frame, selected, reveal)
  renderStep(frame, nearest, selected, reveal)
  renderVariables(frame, reveal)
  renderControls(frame)

}

function stop() {
  clearTimeout(timer)
  timer = null
}

function go(index) {
  stop()
  if (t !== index) traceEnd = null
  if (t !== index) focusCenter = null
  t = index
  render()
}

function tick() {
  if (t === traceEnd || t === frames.length - 1) {
    traceEnd = null
    stop()
  } else {
    const speed = parseFloat($('speed').value)
    timer = setTimeout(() => {
      focusCenter = null
      t++
      tick()
    }, (traceEnd === null ? 3000 : 3400) / speed)
  }
  render()
}

function question() {
  stop()
  if (!challenge) resume = { t, pick, focusCenter, traceEnd }
  traceEnd = null
  challenge = true
  focusCenter = null
  startRound(frames[0].C, 1, 0)
}

$('mode').onclick = () => {
  if (challenge) {
    cancelDrag()
    challenge = false
    t = resume.t
    pick = resume.pick
    focusCenter = resume.focusCenter
    traceEnd = resume.traceEnd
    resume = null
    render()
  } else {
    question()
  }
}

$('play').onclick = () => {
  if (timer) {
    go(t)
  } else {
    if (t === frames.length - 1) {
      t = 0
      focusCenter = null
    }
    tick()
  }
}

$('back').onclick = () => go(t - 1)
$('next').onclick = () => go(t + 1)
$('time').oninput = event => go(Number(event.target.value))

// 改 K 和重选中心保留原样本，切换数据集和换数据则重新生成 X。
$('init').onclick = init
$('k').onchange = init
$('regen').onclick = generate
$('data').onchange = generate

$('phases').onclick = event => {
  const button = event.target.closest('[data-step]')
  if (!button || challenge) return
  const step = Number(button.dataset.step)
  const round = frames[t].round
  go(step === STEP.INIT ? 0 : (round - 1) * 4 + step)
  if (event.detail === 0) $('phases').querySelector('[aria-current]').focus()
}

$('regions').onchange = () => go(t)

$('math').onclick = event => {
  const button = event.target.closest('[data-center]')
  if (!button) return
  focusCenter = Number(button.dataset.center)
  go(t)
  if (event.detail === 0) $('math').querySelector('[aria-pressed="true"]').focus()
}

function inspectSample(index) {
  pick = index
  traceEnd = null
  focusCenter = null
  const { s } = frames[t]
  if (s === STEP.INIT) go(1)
  else if (s === STEP.CHECK) go(t + 1 < frames.length ? t + 1 : t - 3)
  else go(t)
}

$('trace').onclick = () => {
  stop()
  const changes = changedSamples(2)
  // 有些初始化第一轮分配就稳定了，仍可追踪一个普通样本观察前后两轮。
  pick = changes[0] ?? X.findIndex((_, i) => !frames[0].ids.includes(i))
  focusCenter = null
  t = 1
  traceEnd = Math.min(4 + STEP.ASSIGN, frames.length - 1)
  tick()
}

$('switchPoint').onclick = () => {
  const { s, round } = frames[t]
  const changes = changedSamples(s >= STEP.MOVE ? round + 1 : round)
  if (!changes.length) return
  traceEnd = null
  pick = changes[(changes.indexOf(pick) + 1) % changes.length]
  focusCenter = null
  if (s === STEP.MOVE) go(t + 2)
  else if (s === STEP.CHECK) go(t + 1)
  else go(t)
}

// SVG 会随窗口缩放，指针坐标先转换到画布，再逆用 pos 还原为数学坐标。
function plotPoint(event) {
  return new DOMPoint(event.clientX, event.clientY).matrixTransform($('plot').getScreenCTM().inverse())
}

function centerAt(point) {
  return [Math.max(0, Math.min(10, (point.x - 30) / 54)), Math.max(0, Math.min(6, (340 - point.y) / 54))]
}

// 捕获指针的画布不会随编号重绘而替换。拖动期间只预览，松手才写入游戏状态。
$('plot').onpointerdown = event => {
  if (!challenge || game.done || drag || event.button !== 0 || event.isPrimary === false) return
  const handle = event.target.closest('[data-handle]')
  if (!handle) return
  const j = Number(handle.dataset.handle)
  $('plot').setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, j, start: plotPoint(event), active: game.active }
  game.active = j
  $('plot').classList.add('dragging')
  event.preventDefault()
}

$('plot').onpointermove = event => {
  if (!drag || drag.id !== event.pointerId) return
  const preview = game.C.slice()
  preview[drag.j] = centerAt(plotPoint(event))
  $('markers').innerHTML = markerMarkup(preview)
  $('hint').textContent = `中心 ${drag.j + 1} · ${formatPoint(preview[drag.j])} · 松手放下`
}

function cancelDrag(event) {
  if (!drag || (event && event.pointerId !== drag.id)) return
  game.active = drag.active
  drag = null
  $('plot').classList.remove('dragging')
  render()
}

$('plot').onpointercancel = cancelDrag
$('plot').onlostpointercapture = cancelDrag
$('plot').onpointerup = event => {
  if (!drag || drag.id !== event.pointerId) return
  const point = plotPoint(event)
  const { start, j } = drag
  drag = null
  $('plot').classList.remove('dragging')
  // 重合中心的编号可能被引线移开。原地按一下表示保留真实位置。
  placeCenter(Math.hypot(point.x - start.x, point.y - start.y) < 2 ? game.C[j] : centerAt(point))
}

$('plot').onclick = event => {
  // 捕获后浏览器还会在画布上合成一次 click，不能把下一个中心也放在同一位置。
  if (challenge && (event.target === $('plot') || event.target.closest('[data-handle]'))) return
  const point = plotPoint(event)
  if (challenge) return placeCenter(centerAt(point))
  const distances = X.map(sample => distance(pos(sample), [point.x, point.y]))
  inspectSample(nearestIndex(distances))
}

$('plot').onkeydown = event => {
  if (challenge || !['ArrowRight', 'ArrowLeft'].includes(event.key)) return
  event.preventDefault()
  const change = event.key === 'ArrowRight' ? 1 : -1
  inspectSample((pick + change + X.length) % X.length)
}

bindCodePanel(() => py)
generate()
