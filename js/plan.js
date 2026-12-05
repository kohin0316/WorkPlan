// ========== 计划页面 ==========
let currentPlanDate = '';
let renderToken = 0;

function getWeekDates(dateStr) {
  const d = new Date(dateStr);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const mon = new Date(d); mon.setDate(diff);
  const arr = [];
  for (let i = 0; i < 7; i++) {
    const nd = new Date(mon);
    nd.setDate(mon.getDate() + i);
    arr.push(nd);
  }
  return arr;
}

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const WEEK_TEXT = ['周一','周二','周三','周四','周五','周六','周日'];
const VALID_TASK_TYPES = ['normal', 'urgent', 'delayed'];

// ========== 打开计划页 ==========
async function openPlan(dateStr) {
  currentPlanDate = dateStr;
  renderToken++;
  const token = renderToken;
  
  document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
  document.getElementById('page-plan').style.display = 'flex';
  
  await renderPlanAll(dateStr, token);
}

// ========== 总渲染 ==========
async function renderPlanAll(dateStr, token) {
  const d = new Date(dateStr);
  document.getElementById('plan-date-main').textContent = `${d.getMonth()+1}月${d.getDate()}日`;
  document.getElementById('plan-date-week').textContent = WEEK_TEXT[(d.getDay()===0?7:d.getDay())-1];
  
  await renderTimeline(dateStr, token);
  if (token !== renderToken) return;
  await renderTasks(dateStr, token);
  if (token !== renderToken) return;
  await renderWeekGrid(dateStr, token);
}
 
// ========== 左栏：时间轴 ==========
async function renderTimeline(dateStr, token) {
  const hoursEl = document.getElementById('timeline-hours');
  const eventsEl = document.getElementById('timeline-events');
  
  hoursEl.innerHTML = '';
  eventsEl.innerHTML = '';
  
  // 1. 创建背景网格线（13个整点行）
  for (let h = 8; h <= 20; h++) {
    const label = document.createElement('div');
    label.className = 'hour-row';
    label.textContent = `${String(h).padStart(2,'0')}:00`;
    hoursEl.appendChild(label);
    
    const slot = document.createElement('div');
    slot.className = 'hour-slot';
    slot.dataset.hour = h;
    slot.onclick = () => addScheduleByHour(h);
    eventsEl.appendChild(slot);
  }
  
  // 2. 加载数据
  const monthKey = dateStr.slice(0, 7);
  const monthData = await loadMonth(monthKey);
  if (token !== renderToken) return;
  
  const dayData = monthData[dateStr] || { schedules: [], tasks: [] };
  if (!dayData.schedules || dayData.schedules.length === 0) return;
  
  // 3. 等浏览器 reflow 后再取尺寸
  await new Promise(r => setTimeout(r, 0));
  
  const eventsRect = eventsEl.getBoundingClientRect();
  const hourHeight = eventsRect.height / 13; // 13格(8-20)
  const totalWidth = eventsRect.width;
  
  // 4. 解析每个事件的分钟数
  const baseMinutes = 8 * 60; // 08:00
  const parsed = [];
  
  dayData.schedules.forEach((sch, index) => {
    const fromStr = sch.from || sch.time || '08:00';
    const [fH, fM] = fromStr.split(':').map(Number);
    let tMins;
    if (sch.to) {
      const [tH, tM2] = sch.to.split(':').map(Number);
      tMins = tH * 60 + tM2;
    } else {
      tMins = fH * 60 + fM + 60;
    }
    const fMins = fH * 60 + fM;
    // 只显示 08:00-20:00 范围内
    if (fMins < baseMinutes || fMins >= 20 * 60) return;
    parsed.push({ index, sch, fMins, tMins });
  });
  
  if (parsed.length === 0) return;
  
  // 5. 重叠检测：分配列
  parsed.sort((a, b) => a.fMins - b.fMins);
  const cols = []; // cols[i] = 第i列当前占用到的分钟数
  parsed.forEach(p => {
    let col = 0;
    while (cols[col] && cols[col] > p.fMins) col++;
    cols[col] = p.tMins;
    p.col = col;
  });
  
  const maxCol = Math.max(...parsed.map(p => p.col)) + 1;
  const colWidth = totalWidth / Math.max(maxCol, 4); // 至少4列宽，最多均分
  
  // 6. 渲染事件块
  parsed.forEach(p => {
    const top = ((p.fMins - baseMinutes) / 60) * hourHeight;
    const hgt = Math.max(((p.tMins - p.fMins) / 60) * hourHeight, 18);
    
    const block = document.createElement('div');
    block.className = 'event-block';
    block.style.top = top + 'px';
    block.style.height = hgt + 'px';
    block.style.left = (p.col * colWidth) + 'px';
    block.style.width = (colWidth - 2) + 'px'; // -2留缝隙
    block.style.zIndex = 5 + p.col;
    
    const lbl = p.sch.from ? (p.sch.to ? `${p.sch.from}-${p.sch.to}` : p.sch.from) : p.sch.time;
    block.innerHTML = `<span class="event-time">${lbl}</span><span class="event-text">${p.sch.text || ''}</span><span class="event-del" onclick="event.stopPropagation(); removeSchedule(${p.index}, ${token})">×</span>`;
    eventsEl.appendChild(block);
  });
}

// ========== 中栏：任务列表 ==========
async function renderTasks(dateStr, token) {
  const listEl = document.getElementById('tasks-list');
  // ★只清 listEl 内部，不影响外面的添加按钮
  listEl.innerHTML = '<div class="empty-list">加载中...</div>';
  
  let monthData;
  try {
    monthData = await loadMonth(dateStr.slice(0, 7));
  } catch (e) {
    if (token !== renderToken) return;
    listEl.innerHTML = '<div class="empty-list">加载失败</div>';
    return;
  }
  if (token !== renderToken) return;
  
  const dayData = monthData[dateStr] || { schedules: [], tasks: [] };
  const tasks = dayData.tasks || [];
  
  listEl.innerHTML = '';
  
  if (tasks.length === 0) {
    listEl.innerHTML = '<div class="empty-list">暂无任务</div>';
    return;
  }
  
  tasks.forEach((t, i) => {
    const div = document.createElement('div');
    const safeType = VALID_TASK_TYPES.includes(t.type) ? t.type : 'normal';
    div.className = `task-item ${t.done ? 'done' : ''} ${safeType !== 'normal' ? safeType : ''}`.trim();
    div.innerHTML = `
      <input type="checkbox" ${t.done ? 'checked' : ''} onchange="toggleTask(${i}, ${token})">
      <span class="task-text">${t.text || ''}</span>
      <span class="task-del" onclick="removeTask(${i}, ${token})">×</span>
    `;
    listEl.appendChild(div);
  });
}

// ========== 右栏：本周安排（4行×2列） ==========
async function renderWeekGrid(dateStr, token) {
  const week = getWeekDates(dateStr);
  const start = week[0];
  const end = week[6];
  document.getElementById('week-range-title').textContent = 
    `${start.getMonth()+1}.${start.getDate()} - ${end.getMonth()+1}.${end.getDate()} 本周安排`;
    
  const grid = document.getElementById('week-grid');
  grid.innerHTML = '';
  
  for (let i = 0; i < 7; i += 2) {
    if (token !== renderToken) return;
    const row = document.createElement('div');
    row.className = 'week-row';
    row.style.flex = '1'; // ★每行均分高度
    row.style.minHeight = '0';
    
    for (let j = 0; j < 2; j++) {
      if (i + j >= 7) {
        const empty = document.createElement('div');
        empty.className = 'week-cell empty';
        empty.style.flex = '1';
        row.appendChild(empty);
        break;
      }
      const d = week[i + j];
      const key = formatDate(d);
      const cell = document.createElement('div');
      cell.className = 'week-cell';
      cell.style.flex = '1';
      cell.onclick = () => openPlan(key);
      
      let html = `<div class="week-day">${WEEK_TEXT[i+j]} ${d.getDate()}日</div>`;
      
      const monthData = await loadMonth(key.slice(0, 7));
      if (token !== renderToken) return;
      
      const dayData = monthData[key];
      if (dayData) {
        const schedules = dayData.schedules || [];
        const tasks = dayData.tasks || [];
        schedules.forEach(s => {
          const lbl = s.from ? (s.to ? `${s.from}-${s.to}` : s.from) : (s.time || '');
          html += `<div class="week-event">📅 ${lbl} ${s.text || ''}</div>`;
        });
        tasks.forEach(t => {
          html += `<div class="week-event">✅ ${t.text || ''}</div>`;
        });
      }
      cell.innerHTML = html;
      row.appendChild(cell);
    }
    grid.appendChild(row);
  }
}

// ========== 交互方法 ==========
async function addScheduleByHour(hour) {
  openScheduleModal({ hour });
  scheduleModalCallback = async (data) => {
    const monthKey = currentPlanDate.slice(0, 7);
    const monthData = await loadMonth(monthKey);
    if (!monthData[currentPlanDate]) monthData[currentPlanDate] = { schedules: [], tasks: [] };
    if (!monthData[currentPlanDate].schedules) monthData[currentPlanDate].schedules = [];
    monthData[currentPlanDate].schedules.push({ from: data.from, to: data.to, text: data.text });
    await saveMonth(monthKey, monthData);
    renderToken++;
    await renderPlanAll(currentPlanDate, renderToken);
    if (typeof renderCalendar === 'function') renderCalendar();
  };
}

async function addSchedule() {
  openScheduleModal({});
  scheduleModalCallback = async (data) => {
    const monthKey = currentPlanDate.slice(0, 7);
    const monthData = await loadMonth(monthKey);
    if (!monthData[currentPlanDate]) monthData[currentPlanDate] = { schedules: [], tasks: [] };
    if (!monthData[currentPlanDate].schedules) monthData[currentPlanDate].schedules = [];
    monthData[currentPlanDate].schedules.push({ from: data.from, to: data.to, text: data.text });
    await saveMonth(monthKey, monthData);
    renderToken++;
    await renderPlanAll(currentPlanDate, renderToken);
    if (typeof renderCalendar === 'function') renderCalendar();
  };
}

async function removeSchedule(index, token) {
  if (event) event.stopPropagation();
  const monthKey = currentPlanDate.slice(0, 7);
  const monthData = await loadMonth(monthKey);
  if (token !== renderToken) return;
  monthData[currentPlanDate].schedules.splice(index, 1);
  await saveMonth(monthKey, monthData);
  renderToken++;
  await renderPlanAll(currentPlanDate, renderToken);
  if (typeof renderCalendar === 'function') renderCalendar();
}

async function addTask() {
  const text = prompt('请输入任务内容：');
  if (!text) return;
  let type = prompt('类型（normal/urgent/delayed），默认 normal：') || 'normal';
  if (!VALID_TASK_TYPES.includes(type)) type = 'normal';
  const monthKey = currentPlanDate.slice(0, 7);
  const monthData = await loadMonth(monthKey);
  if (!monthData[currentPlanDate]) monthData[currentPlanDate] = { schedules: [], tasks: [] };
  if (!monthData[currentPlanDate].tasks) monthData[currentPlanDate].tasks = [];
  monthData[currentPlanDate].tasks.push({ text, type, done: false });
  await saveMonth(monthKey, monthData);
  renderToken++;
  await renderPlanAll(currentPlanDate, renderToken);
  if (typeof renderCalendar === 'function') renderCalendar();
}

async function toggleTask(index, token) {
  const monthKey = currentPlanDate.slice(0, 7);
  const monthData = await loadMonth(monthKey);
  if (token !== renderToken) return;
  monthData[currentPlanDate].tasks[index].done = !monthData[currentPlanDate].tasks[index].done;
  await saveMonth(monthKey, monthData);
  renderToken++;
  await renderPlanAll(currentPlanDate, renderToken);
}

async function removeTask(index, token) {
  const monthKey = currentPlanDate.slice(0, 7);
  const monthData = await loadMonth(monthKey);
  if (token !== renderToken) return;
  monthData[currentPlanDate].tasks.splice(index, 1);
  await saveMonth(monthKey, monthData);
  renderToken++;
  await renderPlanAll(currentPlanDate, renderToken);
  if (typeof renderCalendar === 'function') renderCalendar();
}

function closePlan() {
  document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
  document.getElementById('page-calendar').style.display = 'block';
  if (typeof renderCalendar === 'function') renderCalendar();
}

// ========== 日程弹窗 ==========
let scheduleModalCallback = null;
let scheduleModalIndex = null;

function openScheduleModal(opts = {}) {
  document.getElementById('schedule-from').value = opts.from || (opts.hour ? `${String(opts.hour).padStart(2,'0')}:00` : '');
  document.getElementById('schedule-to').value = opts.to || '';
  document.getElementById('schedule-text').value = opts.text || '';
  document.getElementById('schedule-modal-title').textContent = opts.index !== undefined ? '编辑日程' : '添加日程';
  scheduleModalIndex = opts.index !== undefined ? opts.index : null;
  document.getElementById('schedule-modal').style.display = 'flex';
  document.getElementById('schedule-text').onkeydown = (e) => {
    if (e.key === 'Enter') confirmScheduleModal();
  };
}

function closeScheduleModal() {
  document.getElementById('schedule-modal').style.display = 'none';
  scheduleModalCallback = null;
  scheduleModalIndex = null;
}

function confirmScheduleModal() {
 const from = document.getElementById('schedule-from').value;
  const to = document.getElementById('schedule-to').value;
  const text = document.getElementById('schedule-text').value;
  if (!from || !text) { alert('请填写开始时间和内容'); return; }
  const cb = scheduleModalCallback; // ★先保存引用
  closeScheduleModal();             // ★再清空
  if (cb) cb({ from, to, text });   // ★用保存的引用调用
}

window.openPlan = openPlan;
window.addSchedule = addSchedule;
window.addScheduleByHour = addScheduleByHour;
window.removeSchedule = removeSchedule;
window.addTask = addTask;
window.toggleTask = toggleTask;
window.removeTask = removeTask;
window.closePlan = closePlan;