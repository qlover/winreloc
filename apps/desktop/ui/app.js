const rowsEl = document.querySelector('#rows')
const crumbEl = document.querySelector('#crumb')
const backEl = document.querySelector('#back')
const noticeEl = document.querySelector('#notice')
const moreEl = document.querySelector('#more-line')
const drivesEl = document.querySelector('#drives')
const summaryEl = document.querySelector('#summary')
const startEl = document.querySelector('#start')
const progressEl = document.querySelector('#progress')
const jobsEl = document.querySelector('#jobs')
const confirmEl = document.querySelector('#confirm')
const confirmTextEl = document.querySelector('#confirm-text')
const confirmListEl = document.querySelector('#confirm-list')
const confirmOkEl = document.querySelector('#confirm-ok')
const modeQuickEl = document.querySelector('#mode-quick')
const modeManualEl = document.querySelector('#mode-manual')

const state = {
  parent: null,
  rows: [],
  showAll: false,
  letter: '',
  drives: [],
  mode: 'quick',
  touched: new Set(),
  listToken: 0,
}

const previewLimit = 20

function invoke(name, args) {
  const core = window.__TAURI__ && window.__TAURI__.core
  if (!core) {
    return Promise.reject(new Error('窗口还没有连上程序内部的功能'))
  }
  return core.invoke(name, args)
}

async function loadList(target) {
  state.listToken += 1
  noticeEl.hidden = true
  rowsEl.innerHTML = '<tr><td colspan="4" class="empty">正在读取这一层…</td></tr>'
  let body
  try {
    body = await invoke('list_dir', { path: target })
  } catch (error) {
    noticeEl.hidden = false
    noticeEl.textContent = errorMessage(error)
    rowsEl.innerHTML = '<tr><td colspan="4" class="empty">读取失败</td></tr>'
    return
  }
  state.parent = body.parent
  state.rows = body.rows
  state.touched = new Set()
  state.showAll = body.rows.length <= previewLimit
  crumbEl.textContent = body.crumb
  backEl.hidden = body.atRoot === true
  if (body.warnings?.length) {
    noticeEl.hidden = false
    noticeEl.textContent = body.warnings.join(' ')
  }
  applyModeChecks()
  renderRows()
  renderSummary()
  const token = state.listToken
  void fillSizes(token, body.rows.filter((row) => row.pending))
}

function visibleRows() {
  return state.showAll ? state.rows : state.rows.slice(0, previewLimit)
}

function renderRows() {
  const visible = visibleRows()
  if (visible.length === 0) {
    rowsEl.innerHTML = '<tr><td colspan="4" class="empty">这一层没有可以迁移的子目录。</td></tr>'
  } else {
    rowsEl.innerHTML = visible.map((row, index) => {
      const name = row.canOpen
        ? `<button type="button" class="name-button" data-open="${index}">${escapeHtml(row.name)}</button>`
        : escapeHtml(row.name)
      const check = row.canCheck
        ? `<input type="checkbox" data-check="${index}" ${row.checked ? 'checked' : ''}>`
        : ''
      return `<tr>
        <td class="check">${check}</td>
        <td title="${escapeHtml(row.relative || row.path)}">${name}</td>
        <td class="size${row.pending ? ' pending' : ''}">${escapeHtml(row.sizeText)}</td>
        <td>${escapeHtml(row.label)}</td>
      </tr>`
    }).join('')
  }
  const hidden = state.rows.length - visible.length
  moreEl.hidden = hidden <= 0
  moreEl.innerHTML = hidden > 0
    ? `还有 ${hidden} 个目录未显示。<button type="button" id="show-rest" class="ghost">显示其余</button>`
    : ''
}

function rowIsVisible(row) {
  if (state.showAll) return true
  const index = state.rows.indexOf(row)
  return index >= 0 && index < previewLimit
}

function applyModeChecks() {
  for (const row of state.rows) {
    if (state.touched.has(row.path)) continue
    row.checked = state.mode === 'quick' && row.recommend === true && rowIsVisible(row)
  }
}

function sizingNote() {
  const left = state.rows.filter((row) => row.pending).length
  return left === 0 ? '' : `正在统计 ${left} 个目录的大小。`
}

function renderSummary() {
  const picked = state.rows.filter((row) => row.checked)
  const bytes = picked.reduce((sum, row) => sum + (row.measured ? row.sizeBytes : 0), 0)
  const waiting = sizingNote()
  if (state.mode === 'quick') {
    summaryEl.textContent = picked.length === 0
      ? `快速迁移会在大小出来后勾选推荐目录。${waiting}`
      : `快速迁移已勾选 ${picked.length} 个，合计 ${formatRough(bytes)}。0 B 的推荐目录也会包含。${waiting}`
  } else {
    summaryEl.textContent = picked.length === 0
      ? `手动迁移只迁移你勾选的目录。${waiting}`
      : `手动迁移已勾选 ${picked.length} 个，合计 ${formatRough(bytes)}。${waiting}`
  }
  const hidden = state.showAll ? 0 : Math.max(0, state.rows.length - previewLimit)
  const folded = hidden > 0 && state.mode === 'quick'
    ? `还有 ${hidden} 个目录没展开，展开后才会勾选其中的推荐目录。`
    : ''
  const waitingSize = picked.some((row) => row.pending || row.measured === false)
  startEl.disabled = picked.length === 0 || state.letter === '' || waitingSize
  if (folded) summaryEl.textContent = `${summaryEl.textContent}${folded}`
}

async function fillSizes(token, rows) {
  let cursor = 0
  async function worker() {
    while (cursor < rows.length) {
      if (token !== state.listToken) return
      const row = rows[cursor]
      cursor += 1
      try {
        const update = await invoke('measure_row', { path: row.path })
        if (token !== state.listToken) return
        const current = state.rows.find((item) => item.path === row.path)
        if (!current) continue
        const keep = state.touched.has(current.path) ? current.checked : undefined
        Object.assign(current, update)
        current.checked = keep !== undefined
          ? keep
          : state.mode === 'quick' && update.recommend === true && rowIsVisible(current)
        renderRows()
        renderSummary()
      } catch (error) {
        if (token !== state.listToken) return
        const current = state.rows.find((item) => item.path === row.path)
        if (!current) continue
        current.pending = false
        current.sizeText = '未统计'
        current.label = errorMessage(error)
        renderRows()
        renderSummary()
      }
    }
  }
  await Promise.all([worker(), worker()])
}

function setMode(mode) {
  state.mode = mode
  modeQuickEl.classList.toggle('is-on', mode === 'quick')
  modeManualEl.classList.toggle('is-on', mode === 'manual')
  if (mode === 'manual') {
    state.touched = new Set()
    for (const row of state.rows) row.checked = false
  } else {
    applyModeChecks()
  }
  renderRows()
  renderSummary()
}

function formatRough(bytes) {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`
}

function renderDrives() {
  drivesEl.innerHTML = state.drives.map((drive) => `
    <label class="drive">
      <span><input type="radio" name="drive" value="${drive.letter}" ${drive.letter === state.letter ? 'checked' : ''}>${drive.letter}:</span>
      <span>可用 ${escapeHtml(drive.freeText)}</span>
    </label>
  `).join('')
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char])
}

document.body.addEventListener('click', (event) => {
  const open = event.target.closest('[data-open]')
  if (open) {
    const row = visibleRows()[Number(open.dataset.open)]
    if (row) void loadList(row.path)
    return
  }
  if (event.target.id === 'show-rest') {
    state.showAll = true
    applyModeChecks()
    renderRows()
    renderSummary()
  }
})

document.body.addEventListener('change', (event) => {
  const check = event.target.dataset.check
  if (check !== undefined) {
    const row = visibleRows()[Number(check)]
    if (row) {
      row.checked = event.target.checked
      state.touched.add(row.path)
    }
    renderSummary()
    return
  }
  if (event.target.name === 'drive') {
    state.letter = event.target.value
    renderSummary()
  }
})

backEl.addEventListener('click', () => {
  void loadList(state.parent)
})

modeQuickEl.addEventListener('click', () => setMode('quick'))
modeManualEl.addEventListener('click', () => setMode('manual'))

function pickedRows() {
  return state.rows.filter((row) => row.checked)
}

function openConfirm() {
  const picked = pickedRows()
  if (picked.length === 0 || state.letter === '' || startEl.disabled) return
  confirmOkEl.disabled = false
  confirmTextEl.textContent = `将把下面 ${picked.length} 个目录迁到 ${state.letter}:，原位置会留下 junction。`
  confirmListEl.innerHTML = picked.map((row) => `<li>${escapeHtml(row.name)}</li>`).join('')
  confirmEl.hidden = false
}

async function beginMove() {
  const paths = pickedRows().map((row) => row.path)
  confirmEl.hidden = true
  startEl.disabled = true
  confirmOkEl.disabled = true
  try {
    await invoke('start_move', { paths, letter: state.letter })
  } catch (error) {
    noticeEl.hidden = false
    noticeEl.textContent = errorMessage(error)
    confirmOkEl.disabled = false
    renderSummary()
    return
  }
  progressEl.hidden = false
  pollJobs()
}

startEl.addEventListener('click', () => {
  openConfirm()
})

document.querySelector('#confirm-cancel').addEventListener('click', () => {
  confirmEl.hidden = true
})

confirmOkEl.addEventListener('click', () => {
  void beginMove()
})

function errorMessage(error) {
  if (typeof error === 'string') return error
  return error && error.message ? error.message : '没有完成'
}

async function pollJobs() {
  let body
  try {
    body = await invoke('job_status')
  } catch (error) {
    noticeEl.hidden = false
    noticeEl.textContent = errorMessage(error)
    renderSummary()
    return
  }
  jobsEl.innerHTML = body.jobs.map((job) => {
    const status = job.status === 'done' ? '完成' : job.status === 'fail' ? '失败' : job.status === 'skip' ? '跳过' : '进行中'
    const amount = job.total > 0 ? `　${formatRough(job.copied)} / ${formatRough(job.total)}` : ''
    return `<li>${escapeHtml(job.name)}　${status}${amount}　${escapeHtml(job.message || '')}</li>`
  }).join('')
  if (body.running) {
    setTimeout(pollJobs, 500)
    return
  }
  renderSummary()
}

async function boot() {
  let body
  try {
    body = await invoke('drives')
  } catch (error) {
    noticeEl.hidden = false
    noticeEl.textContent = errorMessage(error)
    return
  }
  state.drives = body.drives
  const preferred = body.drives.find((drive) => drive.letter !== 'C') ?? body.drives[0]
  state.letter = preferred ? preferred.letter : ''
  crumbEl.textContent = body.profilePath
  renderDrives()
  await loadList(null)
}

void boot()
