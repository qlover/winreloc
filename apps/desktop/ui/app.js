const titleEl = document.querySelector('#title')
const crumbEl = document.querySelector('#crumb')
const backEl = document.querySelector('#back')
const langEl = document.querySelector('#lang')
const themeEl = document.querySelector('#theme')
const modeQuickEl = document.querySelector('#mode-quick')
const modeManualEl = document.querySelector('#mode-manual')
const noticeEl = document.querySelector('#notice')
const listEl = document.querySelector('#list')
const destLabelEl = document.querySelector('#dest-label')
const destPathEl = document.querySelector('#dest-path')
const drivesEl = document.querySelector('#drives')
const summaryEl = document.querySelector('#summary')
const startEl = document.querySelector('#start')
const confirmEl = document.querySelector('#confirm')
const confirmTitleEl = document.querySelector('#confirm-title')
const confirmLeadEl = document.querySelector('#confirm-lead')
const confirmStepsEl = document.querySelector('#confirm-steps')
const confirmListEl = document.querySelector('#confirm-list')
const confirmHintEl = document.querySelector('#confirm-hint')
const confirmCancelEl = document.querySelector('#confirm-cancel')
const confirmOkEl = document.querySelector('#confirm-ok')
const pickerEl = document.querySelector('#picker')
const pickFormEl = document.querySelector('#pick-form')
const pickTitleEl = document.querySelector('#pick-title')
const pickLeadEl = document.querySelector('#pick-lead')
const pickPathEl = document.querySelector('#pick-path')
const pickBrowseEl = document.querySelector('#pick-browse')
const pickErrorEl = document.querySelector('#pick-error')
const pickCancelEl = document.querySelector('#pick-cancel')
const pickOkEl = document.querySelector('#pick-ok')

const messages = {
  zh: {
    title: '迁出用户目录',
    quick: '快速迁移',
    manual: '手动迁移',
    back: '返回上一层',
    lang: 'EN',
    themeToDark: '暗色',
    themeToLight: '浅色',
    colName: '目录',
    colSize: '大小',
    colStatus: '状态',
    measuring: '统计中',
    waiting: '等待',
    migrating: '迁移中',
    done: '完成',
    fail: '失败',
    recommend: '推荐',
    sensitive: '敏感',
    enter: '进入',
    empty: '这一层没有可以迁移的目录。',
    folderHint: '这一层要再进去才能选',
    migratingName: '正在迁移 {name}',
    finished: '已完成 {n} 个',
    manualEmpty: '手动迁移只迁你勾选的目录',
    picked: '已选 {n} 个 · {size}',
    pending: ' · 还有 {n} 个正在统计',
    dest: '目标位置',
    destTo: '将放到 {path}',
    other: '其他位置',
    otherHint: '自己指定目录',
    free: '可用 {size}',
    none: '没有可用的非系统盘',
    start: '开始迁移',
    busy: '迁移中',
    confirmTitle: '确认迁移',
    confirmLead: '将把下面 {n} 个目录迁到 {path}。',
    confirmSteps: '先复制到目标盘，核对后删掉原目录，再在原位置留下 junction。',
    confirmHint: '开始前请退出仍占用这些目录的程序。开始后不要改动源目录和目标目录，也不要关闭窗口。',
    cancel: '取消',
    confirmOk: '确认迁移',
    pickTitle: '选择目标位置',
    pickLead: '勾选的目录会按原来的相对路径放到这里。系统盘不能作为目标。',
    pickPlaceholder: '例如 E:\\Archive',
    pickUse: '使用此位置',
    browse: '浏览',
    pickEmpty: '请填写完整路径，例如 E:\\Archive',
    pickSystem: '这是系统盘上的位置，请换一个盘。',
    pickUnknown: '这个盘不是可用的固定磁盘。',
  },
  en: {
    title: 'Move profile folders',
    quick: 'Quick',
    manual: 'Manual',
    back: 'Back',
    lang: '中文',
    themeToDark: 'Dark',
    themeToLight: 'Light',
    colName: 'Folder',
    colSize: 'Size',
    colStatus: 'Status',
    measuring: 'Sizing',
    waiting: 'Waiting',
    migrating: 'Moving',
    done: 'Done',
    fail: 'Failed',
    recommend: 'Suggested',
    sensitive: 'Sensitive',
    enter: 'Open',
    empty: 'Nothing here can be moved.',
    folderHint: 'Open a folder here before choosing',
    migratingName: 'Moving {name}',
    finished: '{n} finished',
    manualEmpty: 'Manual move includes only what you check',
    picked: '{n} selected · {size}',
    pending: ' · {n} still sizing',
    dest: 'Destination',
    destTo: 'Goes to {path}',
    other: 'Other folder',
    otherHint: 'Choose a folder',
    free: '{size} free',
    none: 'No drive other than the system drive',
    start: 'Start move',
    busy: 'Moving',
    confirmTitle: 'Confirm move',
    confirmLead: 'Move these {n} folders to {path}.',
    confirmSteps: 'Copy to the target drive, check the copy, delete the original, then leave a junction in its place.',
    confirmHint: 'Close programs still using these folders. After it starts, do not change the source or the target, and do not close the window.',
    cancel: 'Cancel',
    confirmOk: 'Move',
    pickTitle: 'Choose a folder',
    pickLead: 'Checked folders keep their relative path under this location. The system drive cannot be the destination.',
    pickPlaceholder: 'For example E:\\Archive',
    pickUse: 'Use this folder',
    browse: 'Browse',
    pickEmpty: 'Enter a full path, for example E:\\Archive',
    pickSystem: 'That folder is on the system drive. Choose another drive.',
    pickUnknown: 'That drive is not a fixed disk.',
  },
}

const state = {
  lang: localStorage.getItem('winreloc-lang') || 'zh',
  theme: localStorage.getItem('winreloc-theme') || 'light',
  mode: 'quick',
  profilePath: '',
  crumb: '',
  atRoot: true,
  parent: null,
  rows: [],
  warnings: [],
  drives: [],
  letter: '',
  destKind: 'drive',
  customPath: '',
  touched: new Set(),
  listToken: 0,
  dialog: false,
  picking: false,
  moving: false,
  doneCount: 0,
}

function t(key, vars) {
  const text = (messages[state.lang] || messages.zh)[key] || key
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (_, name) => (vars[name] == null ? '' : String(vars[name])))
}

function invoke(name, args) {
  const core = window.__TAURI__ && window.__TAURI__.core
  if (!core) return Promise.reject(new Error('窗口还没有连上程序内部的功能'))
  return core.invoke(name, args)
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char])
}

function errorMessage(error) {
  if (typeof error === 'string') return error
  return error && error.message ? error.message : t('fail')
}

function later(fn, ms) {
  setTimeout(fn, ms)
}

function applyChrome() {
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en'
  document.documentElement.dataset.theme = state.theme
  try {
    localStorage.setItem('winreloc-lang', state.lang)
    localStorage.setItem('winreloc-theme', state.theme)
  } catch (error) {}
  titleEl.textContent = t('title')
  langEl.textContent = t('lang')
  themeEl.textContent = state.theme === 'dark' ? t('themeToLight') : t('themeToDark')
  backEl.textContent = t('back')
  modeQuickEl.textContent = t('quick')
  modeManualEl.textContent = t('manual')
  modeQuickEl.classList.toggle('is-on', state.mode === 'quick')
  modeManualEl.classList.toggle('is-on', state.mode === 'manual')
  destLabelEl.textContent = t('dest')
  confirmTitleEl.textContent = t('confirmTitle')
  confirmStepsEl.textContent = t('confirmSteps')
  confirmHintEl.textContent = t('confirmHint')
  confirmCancelEl.textContent = t('cancel')
  confirmOkEl.textContent = t('confirmOk')
  pickTitleEl.textContent = t('pickTitle')
  pickLeadEl.textContent = t('pickLead')
  pickPathEl.placeholder = t('pickPlaceholder')
  pickBrowseEl.textContent = t('browse')
  pickCancelEl.textContent = t('cancel')
  pickOkEl.textContent = t('pickUse')
}

function hiddenRow(row) {
  const label = row.label || ''
  return label === '已是链接（跳过）' || label === '系统目录' || label === '临时目录' || label.startsWith('云占位') || label.startsWith('未知重解析')
}

function shownRows() {
  return state.rows.filter((row) => !hiddenRow(row) && row.phase !== 'gone')
}

function pickedRows() {
  return shownRows().filter((row) => row.checked && row.phase !== 'leaving' && row.phase !== 'gone')
}

function currentPath() {
  if (state.atRoot || !state.crumb || state.crumb.includes(':\\')) return state.profilePath || state.crumb
  const root = state.profilePath.replace(/[\\/]+$/, '')
  return `${root}\\${state.crumb}`
}

function targetPath() {
  if (state.destKind === 'custom' && state.customPath) return state.customPath.replace(/[\\/]+$/, '')
  if (!state.letter) return ''
  const name = (state.profilePath || '').split('\\').filter(Boolean).pop() || ''
  return `${state.letter}:\\Users\\${name}`
}

function hasTarget() {
  return targetPath() !== ''
}

function pathError(path) {
  const value = path.trim()
  if (!/^[a-zA-Z]:[\\/][^\\/]/.test(value)) return 'pickEmpty'
  const letter = value[0].toUpperCase()
  if (letter === 'C') return 'pickSystem'
  if (!state.drives.some((drive) => drive.letter.toUpperCase() === letter)) return 'pickUnknown'
  return ''
}

function formatRough(bytes) {
  const amount = Number(bytes) || 0
  if (amount < 1024) return `${amount} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = amount / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`
}

function summaryText() {
  const shown = shownRows()
  if (!state.atRoot && shown.length > 0 && shown.every((row) => !row.canCheck && !row.pending)) return t('folderHint')
  const active = shown.find((row) => row.phase === 'move')
  if (state.moving) return active ? t('migratingName', { name: active.name }) : t('finished', { n: state.doneCount })
  const pending = shown.filter((row) => row.pending).length
  const picked = pickedRows()
  if (state.mode === 'manual' && picked.length === 0) return t('manualEmpty')
  const bytes = picked.reduce((sum, row) => sum + (row.measured ? Number(row.sizeBytes) || 0 : 0), 0)
  const base = t('picked', { n: picked.length, size: formatRough(bytes) })
  return pending ? base + t('pending', { n: pending }) : base
}

function canStart() {
  if (state.moving || state.dialog || state.picking || !hasTarget()) return false
  const picked = pickedRows()
  if (picked.length === 0) return false
  return picked.every((row) => !row.pending && row.measured && row.canCheck && row.phase !== 'move' && row.phase !== 'wait' && row.phase !== 'done' && row.phase !== 'leaving')
}

function statusOf(row) {
  if (row.phase === 'fail') return { text: row.fail || t('fail'), kind: 'fail' }
  if (row.phase === 'done' || row.phase === 'leaving') return { text: t('done'), kind: 'done' }
  if (row.phase === 'move') return { text: t('migrating'), kind: 'move' }
  if (row.phase === 'wait') return { text: t('waiting'), kind: 'wait' }
  if (row.pending) return { text: t('measuring'), kind: 'measure' }
  if (row.canOpen && !row.canCheck) return { text: t('enter'), kind: 'enter' }
  if (row.sensitive) return { text: t('sensitive'), kind: 'sensitive' }
  if (row.recommend) return { text: t('recommend'), kind: 'recommend' }
  if (!row.canCheck && row.label) return { text: row.label, kind: 'fail' }
  return { text: '', kind: '' }
}

function statusHtml(row) {
  const status = statusOf(row)
  if (!status.text) return ''
  if (status.kind === 'recommend') return `<span class="chip">${escapeHtml(status.text)}</span>`
  if (status.kind === 'sensitive') return `<span class="chip sensitive">${escapeHtml(status.text)}</span>`
  if (status.kind === 'enter') return `<span class="chip enter">${escapeHtml(status.text)}</span>`
  if (status.kind === 'done') return `<span class="status-word ok">${escapeHtml(status.text)}</span>`
  if (status.kind === 'fail') return `<span class="status-word danger" title="${escapeHtml(status.text)}">${escapeHtml(status.text)}</span>`
  return `<span class="status-word">${escapeHtml(status.text)}</span>`
}

function renderList() {
  const top = listEl.scrollTop
  const rows = shownRows()
  const head = `<div class="cols"><span></span><span>${t('colName')}</span><span>${t('colSize')}</span><span>${t('colStatus')}</span></div>`
  const body = rows.length === 0
    ? `<p class="empty">${t('empty')}</p>`
    : rows.map((row) => {
      const leaving = row.phase === 'leaving' ? ' is-leaving' : ''
      const filling = row.phase === 'move' || row.phase === 'done' || row.phase === 'leaving'
      const pct = row.phase === 'done' || row.phase === 'leaving' ? 100 : (row.pct || 0)
      const tint = !filling && row.checked ? ' is-picked' : ''
      const style = filling ? ` style="background:linear-gradient(90deg,var(--fill) ${pct}%,var(--row) ${pct}%)"` : ''
      const busy = state.moving || row.pending || row.phase === 'move' || row.phase === 'wait' || row.phase === 'done' || row.phase === 'leaving'
      const box = row.canCheck
        ? `<input data-check="${escapeHtml(row.path)}" type="checkbox" ${row.checked ? 'checked' : ''} ${busy ? 'disabled' : ''}>`
        : '<span></span>'
      const openable = row.canOpen && !row.pending && !row.phase
      const name = openable
        ? `<button type="button" class="name-button" data-open="${escapeHtml(row.path)}">${escapeHtml(row.name)}</button>`
        : `<span class="name">${escapeHtml(row.name)}</span>`
      const sizeLabel = row.measured ? (row.sizeText || '') : '—'
      const size = row.pending ? '<span class="size-pulse"></span>' : `<span class="size">${escapeHtml(sizeLabel)}</span>`
      return `<div class="row-slot${leaving}"><div class="row-line${tint}"${style}>${box}${name}${size}<span class="status">${statusHtml(row)}</span></div></div>`
    }).join('')
  listEl.innerHTML = head + body
  listEl.scrollTop = top
}

function shortName(path) {
  const parts = path.replace(/[\\/]+$/, '').split(/[\\/]/)
  return parts[parts.length - 1] || path
}

function renderDest() {
  const path = targetPath()
  destPathEl.textContent = path ? t('destTo', { path }) : t('none')
  destPathEl.title = path
  const cards = state.drives.filter((drive) => drive.letter.toUpperCase() !== 'C').map((drive) => {
    const on = state.destKind === 'drive' && drive.letter === state.letter
    return `<button type="button" class="dest${on ? ' is-on' : ''}" data-letter="${escapeHtml(drive.letter)}" ${state.moving ? 'disabled' : ''}>
      <span class="dest-name">${escapeHtml(drive.letter)}:</span>
      <span class="dest-meta">${escapeHtml(t('free', { size: drive.freeText }))}</span>
    </button>`
  })
  const customOn = state.destKind === 'custom'
  const customName = state.customPath ? shortName(state.customPath) : t('other')
  const customMeta = state.customPath ? state.customPath : t('otherHint')
  cards.push(`<button type="button" class="dest${customOn ? ' is-on' : ''}" data-act="pick" ${state.moving ? 'disabled' : ''}>
    <span class="dest-name">${escapeHtml(customName)}</span>
    <span class="dest-meta${state.customPath ? ' path' : ''}">${escapeHtml(customMeta)}</span>
  </button>`)
  drivesEl.innerHTML = cards.join('')
}

function renderSummary() {
  summaryEl.textContent = summaryText()
  const ready = canStart()
  startEl.disabled = !ready
  startEl.textContent = state.moving ? t('busy') : t('start')
  backEl.hidden = state.atRoot
  backEl.disabled = state.moving
  modeQuickEl.disabled = state.moving
  modeManualEl.disabled = state.moving
  if (state.warnings.length) {
    noticeEl.hidden = false
    noticeEl.textContent = state.warnings.join(' ')
  } else {
    noticeEl.hidden = true
    noticeEl.textContent = ''
  }
}

function render() {
  applyChrome()
  crumbEl.textContent = currentPath()
  renderList()
  renderDest()
  renderSummary()
  confirmEl.hidden = !state.dialog
  pickerEl.hidden = !state.picking
  if (state.dialog) fillConfirm()
}

function fillConfirm() {
  const picked = pickedRows()
  confirmLeadEl.textContent = t('confirmLead', { n: picked.length, path: targetPath() })
  confirmListEl.innerHTML = picked.map((row) => `<li>${escapeHtml(row.name)}</li>`).join('')
}

function destinationValue() {
  return state.destKind === 'custom' ? state.customPath : state.letter
}

function applyModeChecks() {
  for (const row of state.rows) {
    if (state.touched.has(row.path) || row.phase) continue
    row.checked = state.mode === 'quick' && row.recommend === true && !row.sensitive && !hiddenRow(row)
  }
}

function setMode(mode) {
  if (state.moving || state.mode === mode) return
  state.mode = mode
  if (mode === 'manual') {
    state.touched = new Set()
    for (const row of state.rows) {
      if (!row.phase) row.checked = false
    }
  } else {
    applyModeChecks()
  }
  render()
}

async function loadList(target) {
  if (state.moving) return
  state.listToken += 1
  const token = state.listToken
  state.dialog = false
  state.picking = false
  state.warnings = []
  noticeEl.hidden = true
  listEl.innerHTML = `<p class="empty">${t('measuring')}</p>`
  let body
  try {
    body = await invoke('list_dir', { path: target })
  } catch (error) {
    if (token !== state.listToken) return
    state.warnings = [errorMessage(error)]
    state.rows = []
    render()
    return
  }
  if (token !== state.listToken) return
  state.parent = body.parent
  state.rows = body.rows
  state.crumb = body.crumb
  state.atRoot = body.atRoot === true
  state.warnings = body.warnings || []
  state.touched = new Set()
  state.doneCount = 0
  if (state.atRoot && body.crumb) state.profilePath = body.crumb
  applyModeChecks()
  render()
  void fillSizes(token, state.rows.filter((row) => row.pending && !hiddenRow(row)))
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
        if (!current || current.phase) continue
        const keep = state.touched.has(current.path) ? current.checked : undefined
        Object.assign(current, update)
        current.checked = keep !== undefined
          ? keep
          : state.mode === 'quick' && update.recommend === true && !update.sensitive && !state.moving
        render()
      } catch (error) {
        if (token !== state.listToken) return
        const current = state.rows.find((item) => item.path === row.path)
        if (!current) continue
        current.pending = false
        current.measured = false
        current.canCheck = false
        current.sizeText = '—'
        current.label = errorMessage(error)
        render()
      }
    }
  }
  await Promise.all([worker(), worker()])
}

function finishRow(row) {
  if (row.settled) return
  row.settled = true
  row.phase = 'done'
  row.pct = 100
  later(() => {
    row.phase = 'leaving'
    render()
    later(() => {
      row.phase = 'gone'
      row.checked = false
      state.doneCount += 1
      render()
    }, 460)
  }, 360)
}

function applyJobs(jobs, running) {
  const used = new Set()
  for (const row of state.rows) {
    const index = jobs.findIndex((item, jobIndex) => item.name === row.name && !used.has(jobIndex))
    const job = index >= 0 ? jobs[index] : null
    if (!job) {
      if (state.moving && row.checked && !row.phase) row.phase = 'wait'
      continue
    }
    used.add(index)
    if (job.status === 'fail') {
      row.phase = 'fail'
      row.fail = job.message || t('fail')
      row.checked = true
      continue
    }
    if (job.status === 'done' || job.status === 'skip') {
      finishRow(row)
      continue
    }
    row.phase = 'move'
    const total = Number(job.total) || 0
    const copied = Number(job.copied) || 0
    row.pct = total > 0 ? Math.max(8, Math.min(99, Math.round((copied / total) * 100))) : 8
    if (!running && row.phase === 'move') {
      row.phase = 'fail'
      row.fail = job.message || t('fail')
    }
  }
}

async function pollJobs() {
  if (!state.moving) return
  let body
  try {
    body = await invoke('job_status')
  } catch (error) {
    state.warnings = [errorMessage(error)]
    render()
    later(pollJobs, 700)
    return
  }
  applyJobs(body.jobs || [], body.running)
  if (!body.running) state.moving = false
  render()
  if (body.running) later(pollJobs, 500)
}

function openConfirm() {
  if (!canStart()) return
  state.dialog = true
  state.picking = false
  render()
}

async function beginMove() {
  const picked = pickedRows()
  const destination = destinationValue()
  if (picked.length === 0 || !destination) return
  state.dialog = false
  state.moving = true
  state.doneCount = 0
  for (const row of picked) {
    row.phase = 'wait'
    row.pct = 0
    row.fail = ''
    row.settled = false
  }
  render()
  try {
    await invoke('start_move', { paths: picked.map((row) => row.path), destination })
  } catch (error) {
    state.moving = false
    for (const row of picked) row.phase = ''
    state.warnings = [errorMessage(error)]
    render()
    return
  }
  pollJobs()
}

function openPicker() {
  if (state.moving || state.dialog) return
  state.picking = true
  pickPathEl.value = state.customPath
  pickErrorEl.hidden = true
  render()
  pickPathEl.focus()
}

function closePicker() {
  state.picking = false
  pickErrorEl.hidden = true
  render()
}

function useCustomPath(raw) {
  const error = pathError(raw)
  if (error) {
    pickErrorEl.hidden = false
    pickErrorEl.textContent = t(error)
    return
  }
  state.customPath = raw.trim().replace(/[\\/]+$/, '').replace(/\//g, '\\')
  state.destKind = 'custom'
  state.picking = false
  pickErrorEl.hidden = true
  render()
}

async function browseFolder() {
  let picked
  try {
    picked = await invoke('pick_folder', { title: t('pickTitle') })
  } catch (error) {
    pickErrorEl.hidden = false
    pickErrorEl.textContent = errorMessage(error)
    return
  }
  if (!picked) return
  pickPathEl.value = picked
  const error = pathError(picked)
  if (error) {
    pickErrorEl.hidden = false
    pickErrorEl.textContent = t(error)
    return
  }
  pickErrorEl.hidden = true
}

listEl.addEventListener('click', (event) => {
  const open = event.target.closest('[data-open]')
  if (!open || state.moving) return
  void loadList(open.dataset.open)
})

listEl.addEventListener('change', (event) => {
  const path = event.target.dataset.check
  if (!path || state.moving) return
  const row = state.rows.find((item) => item.path === path)
  if (!row) return
  row.checked = event.target.checked
  state.touched.add(row.path)
  renderSummary()
  renderList()
})

drivesEl.addEventListener('click', (event) => {
  const button = event.target.closest('button')
  if (!button || state.moving) return
  if (button.dataset.act === 'pick') {
    openPicker()
    return
  }
  if (button.dataset.letter) {
    state.destKind = 'drive'
    state.letter = button.dataset.letter
    render()
  }
})

backEl.addEventListener('click', () => {
  if (state.moving) return
  void loadList(state.parent)
})

langEl.addEventListener('click', () => {
  state.lang = state.lang === 'zh' ? 'en' : 'zh'
  render()
})

themeEl.addEventListener('click', () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark'
  render()
})

modeQuickEl.addEventListener('click', () => setMode('quick'))
modeManualEl.addEventListener('click', () => setMode('manual'))
startEl.addEventListener('click', openConfirm)
confirmCancelEl.addEventListener('click', () => {
  state.dialog = false
  render()
})
confirmOkEl.addEventListener('click', () => {
  void beginMove()
})
pickCancelEl.addEventListener('click', closePicker)
pickBrowseEl.addEventListener('click', () => {
  void browseFolder()
})
pickFormEl.addEventListener('submit', (event) => {
  event.preventDefault()
  useCustomPath(pickPathEl.value)
})

async function boot() {
  applyChrome()
  let body
  try {
    body = await invoke('drives')
  } catch (error) {
    state.warnings = [errorMessage(error)]
    render()
    return
  }
  state.drives = body.drives || []
  state.profilePath = body.profilePath || ''
  const others = state.drives.filter((drive) => drive.letter.toUpperCase() !== 'C')
  const preferred = others.find((drive) => drive.letter.toUpperCase() === 'D') || others[0]
  state.letter = preferred ? preferred.letter : ''
  state.destKind = state.letter ? 'drive' : ''
  crumbEl.textContent = state.profilePath
  render()
  await loadList(null)
}

void boot()
