const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
let current = new Date();
let selectedDateStr = null;

// ========== 本地时区解析 ==========
function parseLocalDatetime(datetimeStr) {
  const [datePart, timePart] = datetimeStr.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [h = 0, min = 0] = (timePart || '').split(':').map(Number);
  return new Date(y, m - 1, d, h, min);
}

function getDelayDays(task) {
  if (task.planType !== 'Daily' || !task.done || !task.dtFinish || !task.to) return 0;
  const finishDate = task.dtFinish.slice(0, 10);
  const endDate = task.to.slice(0, 10);
  if (finishDate <= endDate) return 0;
  const diff = Math.floor((new Date(finishDate) - new Date(endDate)) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

function getWeekRangeLocal(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const mon = new Date(d); mon.setDate(d.getDate() + diffToMonday);
  const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
  const fmt = (dt) => `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
  return { mondayStr: fmt(mon), sundayStr: fmt(sun) };
}

function toDatetimeLocalString(date) {
  const y = date.getFullYear(), m = String(date.getMonth() + 1).padStart(2, '0'), d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0'), min = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:${min}`;
}
function getMonthRange(year, month) {
  return { from: new Date(year, month, 1, 0, 0), to: new Date(year, month + 1, 0, 23, 59) };
}
function getDayRange(date) {
  const d = new Date(date);
  return { from: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0), to: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59) };
}

// ========== Daily任务延续 ==========
function isDailyTaskActive(task, dateStr) {
  if (task.planType !== 'Daily') return true;
  if (!task.done && !task.dtFinish) return true;
  if (task.dtFinish === dateStr) return true;
  return false;
}
function markDailyTaskDone(task, dateStr) {
  if (task.planType === 'Daily' && !task.done) { task.done = true; task.dtFinish = dateStr; }
  else { task.done = !task.done; }
}

// ========== 扫描所有历史月份，找未完成的Daily ==========
async function scanUnfinishedDailyTasks(upToDateStr) {
  const results = [];
  const now = new Date();
  for (let y = 2024; y <= now.getFullYear(); y++) {
    const maxMonth = y === now.getFullYear() ? now.getMonth() + 1 : 12;
    for (let m = 1; m <= maxMonth; m++) {
      const mk = `${y}-${String(m).padStart(2,'0')}`;
      const md = await loadMonth(mk);
      if (!md) continue;
      const daysInMonth = new Date(y, m, 0).getDate();
      for (let d = 1; d <= daysInMonth; d++) {
        const ds = `${mk}-${String(d).padStart(2,'0')}`;
        if (ds > upToDateStr) continue;
        (md[ds]?.tasks || []).forEach(t => {
          if (t.planType === 'Daily' && !t.done && !t.dtFinish) {
            results.push({ ...t, _sourceDateStr: ds, _isContinued: true });
          }
        });
      }
    }
  }
  return results;
}

// ========== 获取某天完整任务 ==========
async function getDayTasksWithDaily(dateStr) {
  const today = new Date().toISOString().slice(0, 10);
  const isFuture = dateStr > today;
  const mk = dateStr.slice(0, 7);
  const md = await loadMonth(mk);
  const ownTasks = md[dateStr]?.tasks || [];
  const nonDaily = ownTasks.filter(t => t.planType !== 'Daily');

  const dailyForThisDay = ownTasks.filter(t => {
    if (t.planType !== 'Daily') return false;
    const taskFromDate = (t.from || '').slice(0, 10);
    if (t.done && t.dtFinish) return taskFromDate <= dateStr && dateStr <= t.dtFinish;
    return taskFromDate <= dateStr;
  });

  if (isFuture) return [...nonDaily, ...dailyForThisDay];

  const unfinished = await scanUnfinishedDailyTasks(dateStr);
  const ownKeys = new Set(dailyForThisDay.filter(t => !t.done).map(t => t.text + '|' + t.from));
  const continued = unfinished.filter(t => !ownKeys.has(t.text + '|' + t.from));

  return [...nonDaily, ...dailyForThisDay, ...continued];
}

// ========== 扫描整月 ==========
async function scanMonthTasks(year, month, filterFn) {
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthData = await loadMonth(monthKey);
  const results = [];
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${monthKey}-${String(d).padStart(2, '0')}`;
    const dayTasks = (monthData[dateStr]?.tasks || []).filter(t => t.planType !== 'Daily');
    dayTasks.forEach(t => { if (filterFn(t, dateStr)) results.push({ ...t, _dateStr: dateStr }); });
  }
  return results;
}

// ========== 渲染日历 ==========
async function renderCalendar() {
  if (!selectedDateStr) selectedDateStr = new Date().toISOString().slice(0, 10);

  const year = current.getFullYear();
  const month = current.getMonth();
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  document.getElementById('title').innerText = `${year}年 ${month + 1}月`;

  const calendar = document.getElementById('calendar');
  calendar.innerHTML = '';
  WEEKDAY_LABELS.forEach(d => { calendar.innerHTML += `<div class="calendar-cell weekday">${d}</div>`; });

  const rawFirstDay = new Date(year, month, 1).getDay();
  const firstDay = rawFirstDay === 0 ? 6 : rawFirstDay - 1;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = 35;
  const prevMonthDays = firstDay;
  const nextMonthDays = totalCells - prevMonthDays - daysInMonth;
  const prevMonthLastDate = new Date(year, month, 0).getDate();
  const nextMonth = month === 11 ? 1 : month + 2;
  const nextMonthYear = month === 11 ? year + 1 : year;
  const prevMonthNum = month === 0 ? 12 : month;
  const prevYear = month === 0 ? year - 1 : year;
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthData = await loadMonth(monthKey);

  const dayTasksCache = {};
  const allDates = [];
  for (let i = prevMonthDays - 1; i >= 0; i--) allDates.push(`${prevYear}-${String(prevMonthNum).padStart(2,'0')}-${String(prevMonthLastDate - i).padStart(2,'0')}`);
  for (let d = 1; d <= daysInMonth; d++) allDates.push(`${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
  for (let d = 1; d <= nextMonthDays; d++) allDates.push(`${nextMonthYear}-${String(nextMonth).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
  await Promise.all(allDates.map(async ds => { dayTasksCache[ds] = await getDayTasksWithDaily(ds); }));

  function cellContent(d, cellYear, cellMonth, dayData, dateStr, tasksForDay) {
    const scheds = dayData?.schedules || [];
    const totalTasks = tasksForDay ? tasksForDay.length : 0;
    const doneTasks = tasksForDay ? tasksForDay.filter(t => t.done).length : 0;
    let taskStatHtml = '';
    if (totalTasks > 0) {
      if (doneTasks === totalTasks) {
        taskStatHtml = `<div class="task-stat task-stat-all-done">任务：√</div>`;
      } else {
        taskStatHtml = `<div class="task-stat">任务：${totalTasks - doneTasks}/${totalTasks}</div>`;
      }
    }
    let html = `<span class="cell-day">${d}日</span>`;
    if (scheds.length > 0) {
      const showScheds = scheds.slice(0, 2);
      const extra = scheds.length > 2 ? `<span class="cal-more">+${scheds.length - 2}</span>` : '';
      html += `<div class="cal-sched-wrap">${showScheds.map(s => `<div class="cal-sched-item">${s.from || ''} ${s.text || ''}</div>`).join('')}${extra}</div>`;
    }
    html += taskStatHtml;
    return html;
  }

  for (let i = prevMonthDays - 1; i >= 0; i--) {
    const d = prevMonthLastDate - i;
    const ds = `${prevYear}-${String(prevMonthNum).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    calendar.innerHTML += `<div class="calendar-cell other-month ${selectedDateStr===ds?'selected-day':''}" onclick="selectCalendarDate('${ds}')">${cellContent(d,prevYear,prevMonthNum,monthData[ds]||{},ds,dayTasksCache[ds])}</div>`;
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const dd = monthData[ds]||{};
    const activeTasks = dayTasksCache[ds] || [];
    const hasSched = (dd.schedules?.length>0);
    const hasDaily = activeTasks.some(t => t.planType === 'Daily');
    const hasNonDaily = activeTasks.some(t => t.planType !== 'Daily');
    const hasData = hasSched || activeTasks.length > 0;
    
    let cellClass = '';
    if (hasData) cellClass = hasNonDaily ? 'has-data non-daily' : 'has-data';
    cellClass += ds===todayStr?' today' : '';
    cellClass += selectedDateStr===ds?' selected-day' : '';
    
    calendar.innerHTML += `<div class="calendar-cell ${cellClass}" onclick="selectCalendarDate('${ds}')">${cellContent(d,year,month+1,dd,ds,activeTasks)}</div>`;
  }
  for (let d = 1; d <= nextMonthDays; d++) {
    const ds = `${nextMonthYear}-${String(nextMonth).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    calendar.innerHTML += `<div class="calendar-cell other-month ${selectedDateStr===ds?'selected-day':''}" onclick="selectCalendarDate('${ds}')">${cellContent(d,nextMonthYear,nextMonth,monthData[ds]||{},ds,dayTasksCache[ds])}</div>`;
  }

  if (selectedDateStr) await renderSidePanelsForDate(selectedDateStr);
  else renderSidePanelsPlaceholder();
}

async function selectCalendarDate(dateStr) { selectedDateStr = dateStr; await renderSidePanelsForDate(dateStr); refreshSelectedHighlight(); }
function refreshSelectedHighlight() {
  document.querySelectorAll('#calendar .calendar-cell').forEach(cell => {
    const o = cell.getAttribute('onclick')||'';
    if (o.includes(`selectCalendarDate('${selectedDateStr}')`)) cell.classList.add('selected-day'); else cell.classList.remove('selected-day');
  });
}

// ========== 侧边面板 ==========
async function renderSidePanelsForDate(dateStr, cachedMonthData) {
  const year = current.getFullYear(), month = current.getMonth();
  const monthKey = `${year}-${String(month+1).padStart(2,'0')}`;
  const monthData = cachedMonthData || await loadMonth(monthKey);
  const dayData = monthData[dateStr] || {};

  const monthPlans = await loadMonthPlan(year, month);
  let mph = `<div class="panel-title-row"><span class="panel-title">月计划</span><span class="panel-add-btn" onclick="openCalendarScheduleModal('month')">+</span></div>`;
  if (monthPlans.length === 0) mph += `<div style="color:#bbb;font-size:12px;">（暂无月计划）</div>`;
  else {
    mph += `<div class="tasks-grid">`;
    monthPlans.forEach((t,i)=> {
      mph += `<div class="task-item-card ${t.done?'task-done':''}" onclick="editPlanItem('month', ${i})" style="cursor:pointer;">
        <span class="task-check" onclick="event.stopPropagation();toggleMonthPlan(${i})">${t.done?'✓':'○'}</span>
        <span class="task-text">${t.text||''}</span>
        <span class="task-del" onclick="event.stopPropagation();deleteMonthPlan(${i})">✕</span>
      </div>`;
    });
    mph += `</div>`;
  }
  document.getElementById('side-month-plan').innerHTML = mph;

  const weekPlans = await loadWeekPlan(year, month);
  let wph = `<div class="panel-title-row"><span class="panel-title">周计划</span></div>`;
  if (weekPlans.length === 0) wph += `<div style="color:#bbb;font-size:12px;">（暂无周计划）</div>`;
  else {
    wph += `<div class="tasks-grid">`;
    weekPlans.forEach((t,i)=> {
      wph += `<div class="task-item-card ${t.done?'task-done':''}" style="cursor:default;">
        <span class="task-check" onclick="event.stopPropagation();toggleWeekPlan(${i})">${t.done?'✓':'○'}</span>
        <span class="task-text">${t.text||''}</span>
      </div>`;
    });
    wph += `</div>`;
  }
  document.getElementById('side-week-plan').innerHTML = wph;

  let schHtml = `<div class="panel-title-row"><span class="panel-title">${dateStr} 日程</span><span class="panel-add-btn" onclick="openCalendarScheduleModal('schedule')">+</span></div>`;
  schHtml += `<div class="schedule-timeline-wrap"><div class="schedule-labels">`;
  for(let h=9;h<20;h++) schHtml+=`<div class="schedule-label-col">${String(h).padStart(2,'0')}</div>`;
  schHtml += `</div><div class="schedule-body" style="position:relative;">`;
  for(let h=9;h<20;h++) schHtml+=`<div class="schedule-hour-slot"></div>`;

  const timelineStart = 9, timelineEnd = 20, totalHours = timelineEnd - timelineStart;
  (dayData.schedules||[]).forEach((s,i)=> {
    const startStr = (s.from || '').includes('T') ? (s.from || '').split('T')[1] : (s.from || '');
    const endStr = (s.to || '').includes('T') ? (s.to || '').split('T')[1] : (s.to || '');
    const [sh, sm = 0] = startStr.split(':').map(Number);
    const [eh, em = 0] = endStr.split(':').map(Number);
    const leftPct = ((sh - timelineStart) + sm / 60) / totalHours * 100;
    const widthPct = ((eh - sh) + (em - sm) / 60) / totalHours * 100;
    schHtml += `<div class="cal-sched-block" onclick="editScheduleItem('${dateStr}', ${i})" style="position:absolute;top:4px;left:${leftPct}%;width:${widthPct}%;height:25%;box-sizing:border-box;display:flex;flex-direction:column;line-height:1.3;background:#e6f7ff;border:1px solid #91d5ff;overflow:hidden;cursor:pointer;">
      <div style="font-size:10px;opacity:0.7;">${startStr}-${endStr}</div>
      <div style="font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${s.text||''}</div>
      <span class="cal-sched-del" style="position:absolute;top:1px;right:3px;font-size:10px;cursor:pointer;" onclick="event.stopPropagation();deleteScheduleFromCalendar('${dateStr}',${i})">✕</span>
    </div>`;
  });
  schHtml += `</div></div>`;
  document.getElementById('side-schedule').innerHTML = schHtml;

  const dayTasksWithDaily = await getDayTasksWithDaily(dateStr);
  let tHtml = `<div class="panel-title-row"><span class="panel-title">${dateStr} 当天任务</span><span class="panel-add-btn" onclick="openAddDailyTask('${dateStr}')">+</span></div>`;
  if (dayTasksWithDaily.length === 0) tHtml += `<div style="color:#bbb;font-size:12px;">（暂无任务）</div>`;
  else {
    tHtml += `<div class="tasks-grid-daily">`;
    dayTasksWithDaily.forEach((t,i)=> {
      const continuedTag = t._isContinued ? ' 📌' : '';
      const delayDays = getDelayDays(t);
      const delayTag = delayDays > 0 ? ` <span style="color:#ff4d4f;font-size:11px;">Delay: ${delayDays}天</span>` : '';
      const targetDs = t._sourceDateStr || dateStr;
      const safeText = encodeURIComponent(t.text || '');
      const isDaily = t.planType === 'Daily';
      if (isDaily) {
        tHtml += `<div class="task-item-card ${t.done?'task-done':''}" onclick="editTaskItem('${targetDs}', '${safeText}', '${t.from||''}', '${t.planType||''}')" style="cursor:pointer;">
          <span class="task-check" onclick="event.stopPropagation();toggleTaskFromCalendar('${dateStr}',${i})">${t.done?'✓':'○'}</span>
          <span class="task-text">${t.text||''}${continuedTag}${delayTag}</span>
          <span class="task-del" onclick="event.stopPropagation();deleteTaskFromCalendar('${dateStr}',${i})">✕</span>
        </div>`;
      } else {
        tHtml += `<div class="task-item-card ${t.done?'task-done':''}" style="cursor:default;">
          <span class="task-check" onclick="event.stopPropagation();toggleTaskFromCalendar('${dateStr}',${i})">${t.done?'✓':'○'}</span>
          <span class="task-text">${t.text||''}${continuedTag}${delayTag}</span>
        </div>`;
      }
    });
    tHtml += `</div>`;
  }
  document.getElementById('side-tasks').innerHTML = tHtml;
}

// ========== 弹窗 ==========
function openCalendarScheduleModal(type) {
  const rd = selectedDateStr ? parseLocalDatetime(selectedDateStr+'T00:00:00') : current;
  let fd, td;
  if (type === 'month') { const r=getMonthRange(current.getFullYear(),current.getMonth()); fd=r.from; td=r.to; document.getElementById('schedule-modal-title').innerText='添加月计划'; }
  else if (type === 'week') { const wr=getWeekRangeLocal(rd); fd=parseLocalDatetime(wr.mondayStr+'T00:00'); td=parseLocalDatetime(wr.sundayStr+'T23:59'); document.getElementById('schedule-modal-title').innerText='添加周计划'; }
  else { const r=getDayRange(rd); fd=r.from; td=r.to; document.getElementById('schedule-modal-title').innerText='添加日程'; }
  document.getElementById('schedule-from').value=toDatetimeLocalString(fd);
  document.getElementById('schedule-to').value=toDatetimeLocalString(td);
  document.getElementById('schedule-text').value='';
  const m=document.getElementById('schedule-modal');
  m.removeAttribute('data-edit-index');
  m.removeAttribute('data-edit-key');
  m.setAttribute('data-schedule-type',type);
  m.setAttribute('data-target-date',selectedDateStr||'');
  m.style.display='flex';
}
function openAddDailyTask(dateStr) {
  document.getElementById('schedule-modal-title').innerText='添加当天任务';
  document.getElementById('schedule-from').value=toDatetimeLocalString(parseLocalDatetime(dateStr+'T09:00'));
  document.getElementById('schedule-to').value=toDatetimeLocalString(parseLocalDatetime(dateStr+'T18:00'));
  document.getElementById('schedule-text').value='';
  const m=document.getElementById('schedule-modal');
  m.removeAttribute('data-edit-index');
  m.removeAttribute('data-edit-key');
  m.setAttribute('data-schedule-type','daily');
  m.setAttribute('data-target-date',dateStr);
  m.style.display='flex';
}

// ========== 编辑函数 ==========
async function editPlanItem(type, index) {
  const year = current.getFullYear(), month = current.getMonth();
  const plans = type === 'month' ? await loadMonthPlan(year, month) : await loadWeekPlan(year, month);
  const t = plans[index]; if (!t || !t._dateStr) return;
  const m = document.getElementById('schedule-modal');
  m.removeAttribute('data-edit-index');
  m.removeAttribute('data-edit-key');
  m.setAttribute('data-schedule-type', type);
  m.setAttribute('data-target-date', t._dateStr);
  m.setAttribute('data-edit-index', index);
  document.getElementById('schedule-modal-title').innerText = type === 'month' ? '编辑月计划' : '编辑周计划';
  document.getElementById('schedule-from').value = t.from ? toDatetimeLocalString(parseLocalDatetime(t.from)) : '';
  document.getElementById('schedule-to').value = t.to ? toDatetimeLocalString(parseLocalDatetime(t.to)) : '';
  document.getElementById('schedule-text').value = t.text || '';
  m.style.display = 'flex';
}

async function editTaskItem(dateStr, encodedText, from, planType) {
  const decodedText = decodeURIComponent(encodedText);
  const dayTasks = await getDayTasksWithDaily(dateStr);
  const t = dayTasks.find(x => x.text === decodedText && (x.from||'') === from && (x.planType||'') === planType);
  if (!t) return;
  const m = document.getElementById('schedule-modal');
  m.removeAttribute('data-edit-index');
  m.removeAttribute('data-edit-key');
  m.setAttribute('data-schedule-type', planType === 'Daily' ? 'daily' : 'schedule');
  m.setAttribute('data-target-date', dateStr);
  m.setAttribute('data-edit-key', decodedText + '|' + from + '|' + planType);
  document.getElementById('schedule-modal-title').innerText = planType === 'Daily' ? '编辑当天任务' : '编辑任务';
  document.getElementById('schedule-from').value = t.from ? toDatetimeLocalString(parseLocalDatetime(t.from)) : '';
  document.getElementById('schedule-to').value = t.to ? toDatetimeLocalString(parseLocalDatetime(t.to)) : '';
  document.getElementById('schedule-text').value = t.text || '';
  m.style.display = 'flex';
}

function editScheduleItem(dateStr, index) {
  loadMonth(dateStr.slice(0,7)).then(md => {
    const s = (md[dateStr]?.schedules||[])[index];
    if (!s) return;
    const m = document.getElementById('schedule-modal');
    m.removeAttribute('data-edit-index');
    m.removeAttribute('data-edit-key');
    m.setAttribute('data-schedule-type', 'schedule');
    m.setAttribute('data-target-date', dateStr);
    m.setAttribute('data-edit-index', index);
    document.getElementById('schedule-modal-title').innerText = '编辑日程';
    document.getElementById('schedule-from').value = s.from ? toDatetimeLocalString(parseLocalDatetime(dateStr+'T'+s.from)) : '';
    document.getElementById('schedule-to').value = s.to ? toDatetimeLocalString(parseLocalDatetime(dateStr+'T'+s.to)) : '';
    document.getElementById('schedule-text').value = s.text || '';
    m.style.display = 'flex';
  });
}

// ========== 保存 ==========
async function confirmScheduleModal() {
  const from = document.getElementById('schedule-from').value;
  const to = document.getElementById('schedule-to').value;
  const text = document.getElementById('schedule-text').value.trim();
  if (!text) { alert('请填写内容'); return; }
  const m = document.getElementById('schedule-modal');
  const type = m.getAttribute('data-schedule-type');
  const targetDateStr = m.getAttribute('data-target-date');
  const editIndex = m.getAttribute('data-edit-index');
  const editKey = m.getAttribute('data-edit-key');
  closeScheduleModal();

  try {
    if (editIndex !== null || editKey) {
      if (type === 'schedule' && targetDateStr && editIndex !== null) {
        const idx = Number(editIndex);
        const mk = targetDateStr.slice(0,7), md = await loadMonth(mk);
        if (md[targetDateStr]?.schedules?.[idx]) {
          md[targetDateStr].schedules[idx] = {
            from: from.includes('T') ? from.split('T')[1].slice(0,5) : from,
            to: to.includes('T') ? to.split('T')[1].slice(0,5) : to,
            text
          };
          await saveMonth(mk, md);
        }
      } else if (type === 'daily' && targetDateStr && editKey) {
        const mk = targetDateStr.slice(0,7), md = await loadMonth(mk);
        const [ekText, ekFrom, ekPlanType] = editKey.split('|');
        const idx = (md[targetDateStr]?.tasks||[]).findIndex(x => x.text === ekText && (x.from||'') === ekFrom && (x.planType||'') === ekPlanType);
        if (idx >= 0) {
          md[targetDateStr].tasks[idx].text = text;
          md[targetDateStr].tasks[idx].from = from;
          md[targetDateStr].tasks[idx].to = to;
          await saveMonth(mk, md);
        }
      } else if ((type === 'month' || type === 'week') && editIndex !== null) {
        const idx = Number(editIndex);
        const year = current.getFullYear(), month = current.getMonth();
        const plans = type === 'month' ? await loadMonthPlan(year, month) : await loadWeekPlan(year, month);
        const t = plans[idx]; if (!t || !t._dateStr) return;
        const mk = t._dateStr.slice(0,7), md = await loadMonth(mk);
        const taskIdx = (md[t._dateStr]?.tasks||[]).findIndex(x => x.text === t.text && x.from === t.from && x.planType === t.planType);
        if (taskIdx >= 0) {
          md[t._dateStr].tasks[taskIdx].text = text;
          md[t._dateStr].tasks[taskIdx].from = from;
          md[t._dateStr].tasks[taskIdx].to = to;
          await saveMonth(mk, md);
        }
      }
    } else {
      if (type === 'schedule' && targetDateStr) {
        const mk = targetDateStr.slice(0,7), md = await loadMonth(mk);
        if (!md[targetDateStr]) md[targetDateStr]={tasks:[]};
        if (!md[targetDateStr].schedules) md[targetDateStr].schedules=[];
        md[targetDateStr].schedules.push({from:from.includes('T')?from.split('T')[1].slice(0,5):from, to:to.includes('T')?to.split('T')[1].slice(0,5):to, text});
        await saveMonth(mk, md);
      } else if (type === 'daily' && targetDateStr) {
        const mk = targetDateStr.slice(0,7), md = await loadMonth(mk);
        if (!md[targetDateStr]) md[targetDateStr]={schedules:[]};
        if (!md[targetDateStr].tasks) md[targetDateStr].tasks=[];
        md[targetDateStr].tasks.push({text, planType:'Daily', done:false, dtFinish:null, from, to});
        await saveMonth(mk, md);
      } else if (type === 'month') {
        const toDate = parseLocalDatetime(to);
        const endDateStr = `${toDate.getFullYear()}-${String(toDate.getMonth()+1).padStart(2,'0')}-${String(toDate.getDate()).padStart(2,'0')}`;
        const mk = endDateStr.slice(0,7), md = await loadMonth(mk);
        if (!md[endDateStr]) md[endDateStr]={schedules:[]};
        if (!md[endDateStr].tasks) md[endDateStr].tasks=[];
        md[endDateStr].tasks.push({text, planType:'', done:false, from, to});
        await saveMonth(mk, md);
      } else if (type === 'week') {
        const fromDate = parseLocalDatetime(from);
        const wr = getWeekRangeLocal(fromDate);
        const sundayStr = wr.sundayStr;
        const mk = sundayStr.slice(0,7), md = await loadMonth(mk);
        if (!md[sundayStr]) md[sundayStr]={schedules:[]};
        if (!md[sundayStr].tasks) md[sundayStr].tasks=[];
        md[sundayStr].tasks.push({text, planType:'', done:false, from, to});
        await saveMonth(mk, md);
      }
    }
    await renderCalendar();
    if (selectedDateStr) await renderSidePanelsForDate(selectedDateStr); else renderSidePanelsPlaceholder();
  } catch(e) { console.error(e); alert('保存失败'); }
}

// ========== 读取函数 ==========
async function loadMonthPlan(year, month) {
  const currentMonthStr = `${year}-${String(month + 1).padStart(2, '0')}`;
  return scanMonthTasks(year, month, (t) => {
    if (t.planType === 'Daily') return false;
    const toMonth = t.to ? t.to.slice(0, 7) : '';
    return toMonth === currentMonthStr;
  });
}
async function loadWeekPlan(year, month) {
  const resolvedDate = selectedDateStr ? parseLocalDatetime(selectedDateStr + 'T00:00:00') : current;
  const currentWeek = getWeekRangeLocal(resolvedDate).sundayStr;
  return scanMonthTasks(year, month, (t) => {
    if (t.planType === 'Daily') return false;
    const toDate = t.to ? parseLocalDatetime(t.to) : null;
    if (!toDate) return false;
    return getWeekRangeLocal(toDate).sundayStr === currentWeek;
  });
}

// ========== toggle/delete ==========
async function toggleMonthPlan(index) {
  const year=current.getFullYear(), month=current.getMonth();
  const plans = await loadMonthPlan(year, month);
  const t = plans[index]; if (!t || !t._dateStr) return;
  const mk=t._dateStr.slice(0,7), md=await loadMonth(mk);
  const idx=(md[t._dateStr]?.tasks||[]).findIndex(x=>x.text===t.text&&x.from===t.from&&x.planType===t.planType);
  if(idx>=0){ md[t._dateStr].tasks[idx].done=!md[t._dateStr].tasks[idx].done; await saveMonth(mk,md); }
  await renderCalendar(); if(selectedDateStr) await renderSidePanelsForDate(selectedDateStr); else renderSidePanelsPlaceholder();
}
async function deleteMonthPlan(index) {
  if(!confirm('删除？')) return;
  const year=current.getFullYear(), month=current.getMonth();
  const plans = await loadMonthPlan(year, month);
  const t = plans[index]; if (!t || !t._dateStr) return;
  const mk=t._dateStr.slice(0,7), md=await loadMonth(mk);
  const idx=(md[t._dateStr]?.tasks||[]).findIndex(x=>x.text===t.text&&x.from===t.from&&x.planType===t.planType);
  if(idx>=0){ md[t._dateStr].tasks.splice(idx,1); await saveMonth(mk,md); }
  await renderCalendar(); if(selectedDateStr) await renderSidePanelsForDate(selectedDateStr); else renderSidePanelsPlaceholder();
}
async function toggleWeekPlan(index) {
  const year=current.getFullYear(), month=current.getMonth();
  const plans = await loadWeekPlan(year, month);
  const t = plans[index]; if (!t || !t._dateStr) return;
  const mk=t._dateStr.slice(0,7), md=await loadMonth(mk);
  const idx=(md[t._dateStr]?.tasks||[]).findIndex(x=>x.text===t.text&&x.from===t.from&&x.planType===t.planType);
  if(idx>=0){ md[t._dateStr].tasks[idx].done=!md[t._dateStr].tasks[idx].done; await saveMonth(mk,md); }
  await renderCalendar(); if(selectedDateStr) await renderSidePanelsForDate(selectedDateStr); else renderSidePanelsPlaceholder();
}
async function deleteWeekPlan(index) {
  if(!confirm('删除？')) return;
  const year=current.getFullYear(), month=current.getMonth();
  const plans = await loadWeekPlan(year, month);
  const t = plans[index]; if (!t || !t._dateStr) return;
  const mk=t._dateStr.slice(0,7), md=await loadMonth(mk);
  const idx=(md[t._dateStr]?.tasks||[]).findIndex(x=>x.text===t.text&&x.from===t.from&&x.planType===t.planType);
  if(idx>=0){ md[t._dateStr].tasks.splice(idx,1); await saveMonth(mk,md); }
  await renderCalendar(); if(selectedDateStr) await renderSidePanelsForDate(selectedDateStr); else renderSidePanelsPlaceholder();
}
async function toggleTaskFromCalendar(dateStr, index) {
  const dayTasks = await getDayTasksWithDaily(dateStr);
  const t = dayTasks[index]; if (!t) return;
  const targetDs = t._sourceDateStr || dateStr;
  const mk = targetDs.slice(0, 7), md = await loadMonth(mk);
  const idx = (md[targetDs]?.tasks || []).findIndex(x => x.text === t.text && x.from === t.from && x.planType === t.planType);
  if (idx >= 0) {
    const task = md[targetDs].tasks[idx];
    if (task.planType === 'Daily') {
      if (!task.done) { task.done = true; task.dtFinish = dateStr; }
      else { task.done = false; task.dtFinish = null; }
    } else {
      task.done = !task.done;
      if (!task.done) task.dtFinish = null;
    }
    await saveMonth(mk, md);
  }
  await renderSidePanelsForDate(dateStr); renderCalendar();
}
async function deleteTaskFromCalendar(dateStr, index) {
  if(!confirm('删除？')) return;
  const dayTasks = await getDayTasksWithDaily(dateStr);
  const t = dayTasks[index]; if (!t) return;
  const targetDs = t._sourceDateStr || dateStr;
  const mk = targetDs.slice(0, 7), md = await loadMonth(mk);
  const idx = (md[targetDs]?.tasks || []).findIndex(x => x.text === t.text && x.from === t.from && x.planType === t.planType);
  if (idx >= 0) { md[targetDs].tasks.splice(idx, 1); await saveMonth(mk, md); }
  await renderSidePanelsForDate(dateStr); renderCalendar();
}
async function deleteScheduleFromCalendar(dateStr, index) {
  const mk=dateStr.slice(0,7), md=await loadMonth(mk);
  md[dateStr]?.schedules?.splice(index,1);
  await saveMonth(mk, md); await renderSidePanelsForDate(dateStr); renderCalendar();
}
async function renderSidePanelsPlaceholder() {
  const year=current.getFullYear(), month=current.getMonth();
  const mp = await loadMonthPlan(year, month), wp = await loadWeekPlan(year, month);
  let mph = `<div class="panel-title-row"><span class="panel-title">月计划</span><span class="panel-add-btn" onclick="openCalendarScheduleModal('month')">+</span></div>` + (mp.length?`<div class="tasks-grid">${mp.map((t,i)=>`<div class="task-item-card ${t.done?'task-done':''}" onclick="editPlanItem('month', ${i})" style="cursor:pointer;"><span class="task-check" onclick="event.stopPropagation();toggleMonthPlan(${i})">${t.done?'✓':'○'}</span><span class="task-text">${t.text||''}</span><span class="task-del" onclick="event.stopPropagation();deleteMonthPlan(${i})">✕</span></div>`).join('')}</div>`:`<div style="color:#bbb;">（暂无）</div>`);
  let wph = `<div class="panel-title-row"><span class="panel-title">周计划</span></div>` + (wp.length?`<div class="tasks-grid">${wp.map((t,i)=>`<div class="task-item-card ${t.done?'task-done':''}" style="cursor:default;"><span class="task-check" onclick="event.stopPropagation();toggleWeekPlan(${i})">${t.done?'✓':'○'}</span><span class="task-text">${t.text||''}</span></div>`).join('')}</div>`:`<div style="color:#bbb;">（暂无）</div>`);
  document.getElementById('side-month-plan').innerHTML = mph;
  document.getElementById('side-week-plan').innerHTML = wph;
  document.getElementById('side-schedule').innerHTML = `<div class="panel-title-row"><span class="panel-title">日程</span></div>`;
  document.getElementById('side-tasks').innerHTML = `<div class="panel-title-row"><span class="panel-title">当天任务</span></div>`;
}

function changeMonth(offset) { current.setMonth(current.getMonth()+offset); renderCalendar(); }
function closeScheduleModal() { document.getElementById('schedule-modal').style.display='none'; }

// ========== 搜索功能（独立页面版） ==========

// ★ 从日历顶部输入框触发
async function doSearchFromCalendar() {
  const keyword = document.getElementById('calendar-search-input').value.trim();
  if (!keyword) return;
  document.getElementById('calendar-search-input-inpage').value = keyword;
  document.getElementById('calendar-search-page').style.display = 'flex';
  await doSearch(keyword);
}

// 内页搜索按钮
async function doSearchFromInpage() {
  const keyword = document.getElementById('calendar-search-input-inpage').value.trim();
  if (!keyword) return;
  await doSearch(keyword);
}

// 清空内页输入
function clearSearchInput() {
  document.getElementById('calendar-search-input-inpage').value = '';
  document.getElementById('calendar-search-results').innerHTML = '';
}

// 关闭搜索页
function closeSearchPage() {
  document.getElementById('calendar-search-page').style.display = 'none';
  document.getElementById('calendar-search-input').value = '';
  document.getElementById('calendar-search-input-inpage').value = '';
  document.getElementById('calendar-search-results').innerHTML = '';
}

// 核心搜索逻辑
async function doSearch(keyword) {
  if (!keyword) return;
  keyword = keyword.toLowerCase();
  const results = [];
  const now = new Date();

  for (let y = now.getFullYear() - 1; y <= now.getFullYear() + 1; y++) {
    for (let m = 1; m <= 12; m++) {
      const mk = `${y}-${String(m).padStart(2, '0')}`;
      const md = await loadMonth(mk);
      if (!md) continue;
      Object.keys(md).forEach(dateStr => {
        const day = md[dateStr];
        if (!day) return;
        (day.tasks || []).forEach(t => {
          if ((t.text || '').toLowerCase().includes(keyword)) {
            results.push({
              dateStr,
              text: t.text || '',
              planType: t.planType || '',
              from: t.from || '',
              to: t.to || '',
              dtFinish: t.dtFinish || '',
              done: t.done || false,
            });
          }
        });
        (day.schedules || []).forEach(s => {
          if ((s.text || '').toLowerCase().includes(keyword)) {
            results.push({
              dateStr,
              text: s.text || '',
              planType: 'schedule',
              from: dateStr + 'T' + (s.from || ''),
              to: dateStr + 'T' + (s.to || ''),
              dtFinish: '',
              done: false,
            });
          }
        });
      });
    }
  }

  const container = document.getElementById('calendar-search-results');
  if (results.length === 0) {
    container.innerHTML = `<div class="search-result-empty">没有找到 "${keyword}" 相关的内容</div>`;
  } else {
    container.innerHTML = results.map(r => {
      const typeLabel = r.planType === 'Daily' ? '当天任务' : r.planType === 'schedule' ? '日程' : '计划';
      const typeClass = r.planType === 'Daily' ? 'sr-type-daily' : r.planType === 'schedule' ? 'sr-type-schedule' : 'sr-type-plan';
      const isSchedule = r.planType === 'schedule';
      const isDaily = r.planType === 'Daily';

      let metaHtml = '';
      if (isSchedule) {
        // 日程：只显示开始日期、结束日期
        metaHtml = `
          <span class="sr-from">开始：${r.from ? formatDisplayTime(r.from).slice(0, 16) : '-'}</span>
          <span class="sr-to">结束：${r.to ? formatDisplayTime(r.to).slice(0, 16) : '-'}</span>`;
      } else if (isDaily) {
        // Daily：显示日期（dateStr）+ 实际结束日期
        metaHtml = `
          <span class="sr-date">日期：${r.dateStr}</span>
          <span class="sr-dtFinish">实际结束：${r.dtFinish || '-'}</span>`;
      } else {
        // 非Daily计划：开始日期 + 结束日期 + 实际结束日期
        metaHtml = `
          <span class="sr-from">开始：${r.from ? r.from.slice(0, 10) : '-'}</span>
          <span class="sr-to">结束：${r.to ? r.to.slice(0, 10) : '-'}</span>
          <span class="sr-dtFinish">实际结束：${r.dtFinish || '-'}</span>`;
      }

      return `<div class="search-result-card">
        <div class="sr-content"><span class="sr-type ${typeClass}">${typeLabel}</span> ${r.text}${r.done ? ' ✓' : ''}</div>
        <div class="sr-meta">${metaHtml}</div>
      </div>`;
    }).join('');
  }
}

function formatDisplayTime(datetimeStr) {
  if (!datetimeStr) return '-';
  return datetimeStr.replace('T', ' ');
}