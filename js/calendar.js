const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
let current = new Date();
let selectedDateStr = null;

// ========== 工具函数 ==========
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
function toDateOnlyString(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
function toTimeOnlyString(date) {
  return `${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
}
function getMonthRange(year, month) {
  return { from: new Date(year, month, 1, 0, 0), to: new Date(year, month + 1, 0, 23, 59) };
}
function getDayRange(date) {
  const d = new Date(date);
  return { from: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0), to: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59) };
}

// 全局缓存 holiday 日期集合
let _holidayDatesCache = null;

async function loadHolidayDates() {
  if (_holidayDatesCache) return _holidayDatesCache;
  const holidays = await loadAllHolidays();
  _holidayDatesCache = new Set(holidays);
  return _holidayDatesCache;
}

function clearHolidayCache() {
  _holidayDatesCache = null;
}

// ========== 弹窗控件模式切换 ==========
function setModalInputMode(mode, targetDateStr) {
  const fromEl = document.getElementById('schedule-from');
  const toEl = document.getElementById('schedule-to');
  const rowEl = document.getElementById('modal-datetime-row');
  const durationRow = document.getElementById('modal-duration-row');
  
  durationRow.style.display = (mode === 'daily') ? 'block' : 'none';

  if (mode === 'daily') {
    rowEl.style.display = 'none';
    fromEl.removeAttribute('type');
    toEl.removeAttribute('type');
  } else if (mode === 'month' || mode === 'week') {
    rowEl.style.display = 'flex';
    fromEl.setAttribute('type', 'date');
    toEl.setAttribute('type', 'date');
  } else if (mode === 'schedule') {
    rowEl.style.display = 'flex';
    fromEl.setAttribute('type', 'time');
    toEl.setAttribute('type', 'time');
  } else {
    rowEl.style.display = 'flex';
    fromEl.setAttribute('type', 'datetime-local');
    toEl.setAttribute('type', 'datetime-local');
  }
}

function getStoredDatetime(mode, fromVal, toVal, targetDateStr) {
  if (mode === 'daily') {
    return { from: targetDateStr, to: targetDateStr };
  } else if (mode === 'month' || mode === 'week') {
    return {
      from: fromVal ? fromVal + 'T00:00:00' : '',
      to: toVal ? toVal + 'T23:59:59' : ''
    };
  } else if (mode === 'schedule') {
    return {
      from: targetDateStr + 'T' + (fromVal || '00:00'),
      to: targetDateStr + 'T' + (toVal || '00:00')
    };
  } else {
    return { from: fromVal || '', to: toVal || '' };
  }
}

// ========== Daily任务延续 ==========
function isDailyTaskActive(task, dateStr) {
  if (task.planType !== 'Daily') return true;
  if (!task.done && !task.dtFinish) return true;
  if (task.dtFinish === dateStr) return true;
  return false;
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
  await loadHolidayDates();
  
  if (!selectedDateStr) selectedDateStr = new Date().toISOString().slice(0, 10);
  const year = current.getFullYear(), month = current.getMonth();
  const todayStr = new Date().toISOString().slice(0, 10);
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

  // ★ 修改：cellContent 增加 dateStr 参数，用于判断 holiday
  async function cellContent(d, cellYear, cellMonth, dayData, dateStr, tasksForDay) {
    const scheds = dayData?.schedules || [];
    const totalTasks = tasksForDay ? tasksForDay.length : 0;
    const doneTasks = tasksForDay ? tasksForDay.filter(t => t.done).length : 0;
    let taskStatHtml = '';
    if (totalTasks > 0) {
      if (doneTasks === totalTasks) taskStatHtml = `<div class="task-stat task-stat-all-done">任务：${totalTasks}  √</div>`;
      else taskStatHtml = `<div class="task-stat">任务：${totalTasks - doneTasks}/${totalTasks}</div>`;
    }
    
    // ★ 判断是否为节假日，插入右上角图标
    const isHoliday = _holidayDatesCache && _holidayDatesCache.has(dateStr);
    const holidayIcon = isHoliday 
      ? `<img src="image/holiday.png" class="holiday-icon" alt="holiday">` 
      : '';
    
    let html = `<span class="cell-day">${d}日</span>${holidayIcon}`;
    if (scheds.length > 0) {
      const showScheds = scheds.slice(0, 2);
      const extra = scheds.length > 2 ? `<span class="cal-more">+${scheds.length - 2}</span>` : '';
      const schedColorMap = {};
      for (const s of scheds) {
        if (s.projectId) schedColorMap[s.projectId] = await getProjectColor(s.projectId);
      }
      html += `<div class="cal-sched-wrap">${showScheds.map(s => {
        const c = s.projectId ? schedColorMap[s.projectId] : null;
        const style = c ? `background:${c}62; border:unset;border-left: 2px solid ${c};padding-left:2px;` : '';
        return `<div class="cal-sched-item" style="${style}">${s.from || ''} ${s.text || ''}</div>`;
      }).join('')}${extra}</div>`;
    }
    html += taskStatHtml;
    return html;
  }

  // ★ 修改：三处调用 cellContent 都补上 dateStr 参数
  for (let i = prevMonthDays - 1; i >= 0; i--) {
    const d = prevMonthLastDate - i;
    const ds = `${prevYear}-${String(prevMonthNum).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    calendar.innerHTML += `<div class="calendar-cell other-month ${selectedDateStr===ds?'selected-day':''}" onclick="selectCalendarDate('${ds}')">${await cellContent(d,prevYear,prevMonthNum,monthData[ds]||{},ds,dayTasksCache[ds])}</div>`;
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const dd = monthData[ds]||{};
    const activeTasks = dayTasksCache[ds] || [];
    const hasSched = (dd.schedules?.length>0);
    const hasData = hasSched || activeTasks.length > 0;
    let cellClass = '';
    if (hasData) cellClass = activeTasks.some(t => t.planType !== 'Daily') ? 'has-data non-daily' : 'has-data';
    cellClass += ds===todayStr?' today' : '';
    cellClass += selectedDateStr===ds?' selected-day' : '';
    calendar.innerHTML += `<div class="calendar-cell ${cellClass}" onclick="selectCalendarDate('${ds}')">${await cellContent(d,year,month+1,dd,ds,activeTasks)}</div>`;
  }
  for (let d = 1; d <= nextMonthDays; d++) {
    const ds = `${nextMonthYear}-${String(nextMonth).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    calendar.innerHTML += `<div class="calendar-cell other-month ${selectedDateStr===ds?'selected-day':''}" onclick="selectCalendarDate('${ds}')">${await cellContent(d,nextMonthYear,nextMonth,monthData[ds]||{},ds,dayTasksCache[ds])}</div>`;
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

  // ===== 左栏：日程（修复跨小时合并）=====
  let schHtml = `<div class="panel-title-row"><span class="panel-title">${dateStr} 日程</span><span class="panel-add-btn" onclick="openCalendarScheduleModal('schedule')">+</span></div>`;
  schHtml += `<div class="schedule-vertical-wrap" style="position:relative;">`;

  const schedColors = {};
  for (const s of (dayData.schedules||[])) {
    if (s.projectId) schedColors[s.projectId] = await getProjectColor(s.projectId);
  }

  function timeToMinutes(t) {
    const str = (t || '').includes('T') ? (t || '').split('T')[1] : (t || '');
    const [h, m = 0] = str.split(':').map(Number);
    return h * 60 + m;
  }

  // 时间轴范围：9:00 ~ 19:00
  const AXIS_START = 9 * 60; // 540
  const AXIS_END = 19 * 60;  // 1140
  const AXIS_TOTAL = AXIS_END - AXIS_START; // 600 分钟
  const HOUR_HEIGHT = 60; // 每小时高度 px（根据实际 CSS 调整）

  // 先渲染小时背景刻度线
  for (let h = 9; h <= 19; h++) {
    const hourLabel = String(h).padStart(2,'0') + ':00';
    schHtml += `<div class="schedule-v-hour" style="position:relative;height:${HOUR_HEIGHT}px;">
      <div class="schedule-v-label" style="position:absolute;left:0;top:0;width:45px;font-size:11px;color:#999;">${hourLabel}</div>
      <div class="schedule-v-slots" style="position:absolute;left:50px;right:0;top:0;bottom:0;border-left:1px solid #eee;"></div>
    </div>`;
  }

  // 再叠加日程块（绝对定位到整个容器）
  schHtml += `<div style="position:absolute;top:0;left:50px;right:0;bottom:0;">`;
  (dayData.schedules || []).forEach((s, idx) => {
    const sStart = timeToMinutes(s.from);
    const sEnd = timeToMinutes(s.to || s.from);
    // 裁剪到时间轴范围内
    const segStart = Math.max(sStart, AXIS_START);
    const segEnd = Math.min(sEnd, AXIS_END);
    if (segEnd <= AXIS_START || segStart >= AXIS_END) return; // 完全在范围外

    const c = s.projectId ? schedColors[s.projectId] : null;
    const itemBg = c ? c + '22' : '#e6f7ff';
    const itemBorder = c || '#1890ff';

    // 计算绝对位置（相对于整个 9~19 轴）
    const topPct = ((segStart - AXIS_START) / AXIS_TOTAL) * 100;
    const heightPct = ((segEnd - segStart) / AXIS_TOTAL) * 100;

    const displayStart = (s.from || '').includes('T') ? (s.from || '').split('T')[1].slice(0,5) : (s.from || '').slice(0,5);
    const displayEnd = (s.to || '').includes('T') ? (s.to || '').split('T')[1].slice(0,5) : (s.to || '').slice(0,5);
    const timeLabel = displayStart + (displayEnd && displayEnd !== displayStart ? '~' + displayEnd : '');

    schHtml += `<div class="schedule-v-item" onclick="event.stopPropagation();editScheduleItem('${dateStr}', ${idx})" 
      style="position:absolute;top:${topPct}%;height:${heightPct}%;left:0;right:0;background:${itemBg};border-left:2px solid ${itemBorder};padding:2px 4px;font-size:11px;cursor:pointer;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-start;line-height:1.2;z-index:2;box-sizing:border-box;border-radius:2px;margin-right:2px;">
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${timeLabel} ${s.text||''}</span>
    </div>`;
  });
  schHtml += `</div>`;
  schHtml += `</div>`;
  document.getElementById('side-schedule').innerHTML = schHtml;

  // ===== 右栏：月计划 =====
  const monthPlans = await loadMonthPlan(year, month);
  let mph = `<div class="panel-title-row"><span class="panel-title">月计划</span><span class="panel-add-btn" onclick="openCalendarScheduleModal('month')">+</span></div>`;
  if (monthPlans.length === 0) mph += `<div style="color:#bbb;font-size:12px;">（暂无）</div>`;
  else {
    mph += `<div class="tasks-grid">`;
    for (const t of monthPlans) {
      const idx = monthPlans.indexOf(t);
      const durTag = t.duration != null ? ` <span class="duration-tag">  ${t.duration}h  </span>` : '';
      const c = t.projectId ? await getProjectColor(t.projectId) : null;
      const borderStyle = c ? `border-left:3px solid ${c};` : '';
      mph += `<div class="task-item-card ${t.done?'task-done':''}" onclick="editPlanItem('month', ${idx})" style="cursor:pointer;${borderStyle}">
        <span class="task-check" onclick="event.stopPropagation();toggleMonthPlan(${idx})">${t.done?'✓':'○'}</span>
        <span class="task-text">${t.text||''}</span>${durTag}
        <span class="task-del" onclick="event.stopPropagation();deleteMonthPlan(${idx})">✕</span>
      </div>`;
    }
    mph += `</div>`;
  }
  document.getElementById('side-month-plan').innerHTML = mph;

  // ===== 右栏：周计划 =====
  const weekPlans = await loadWeekPlan(year, month);
  let wph = `<div class="panel-title-row"><span class="panel-title">周计划</span></div>`;
  if (weekPlans.length === 0) wph += `<div style="color:#bbb;font-size:12px;">（暂无）</div>`;
  else {
    wph += `<div class="tasks-grid">`;
    for (const t of weekPlans) {
      const idx = weekPlans.indexOf(t);
      const durTag = t.duration != null ? ` <span class="duration-tag">  ${t.duration}h  </span>` : '';
      const c = t.projectId ? await getProjectColor(t.projectId) : null;
      const borderStyle = c ? `border-left:3px solid ${c};` : '';
      wph += `<div class="task-item-card ${t.done?'task-done':''}" style="cursor:default;${borderStyle}">
        <span class="task-check" onclick="event.stopPropagation();toggleWeekPlan(${idx})">${t.done?'✓':'○'}</span>
        <span class="task-text">${t.text||''}</span>${durTag}
      </div>`;
    }
    wph += `</div>`;
  }
  document.getElementById('side-week-plan').innerHTML = wph;

  // ===== 右栏：当天任务 =====
  const dayTasksWithDaily = await getDayTasksWithDaily(dateStr);
  let tHtml = `<div class="panel-title-row"><span class="panel-title">${dateStr} 当天任务</span><span class="panel-add-btn" onclick="openAddDailyTask('${dateStr}')">+</span></div>`;
  if (dayTasksWithDaily.length === 0) tHtml += `<div style="color:#bbb;font-size:12px;">（暂无任务）</div>`;
  else {
    tHtml += `<div class="tasks-grid-daily">`;
    const taskColors = {};
    for (const t of dayTasksWithDaily) {
      if (t.projectId) taskColors[t.projectId] = await getProjectColor(t.projectId);
    }
    dayTasksWithDaily.forEach((t,i)=> {
      const continuedTag = t._isContinued ? ' 📌' : '';
      const delayDays = getDelayDays(t);
      const delayTag = delayDays > 0 ? ` <span style="color:#ff4d4f;font-size:11px;">Delay:${delayDays}天</span>` : '';
      const durationTag = t.duration != null ? ` <span class="duration-tag"> ${t.duration}h </span>` : '';
      const projColor = t.projectId ? taskColors[t.projectId] : null;
      const borderStyle = projColor ? `border-left:3px solid ${projColor};` : '';
      const targetDs = t._sourceDateStr || dateStr;
      const safeText = encodeURIComponent(t.text || '');
      const isDaily = t.planType === 'Daily';
      if (isDaily) {
        tHtml += `<div class="task-item-card ${t.done?'task-done':''}" onclick="editTaskItem('${targetDs}', '${safeText}', '${t.from||''}', '${t.planType||''}')" style="cursor:pointer;${borderStyle}">
          <span class="task-check" onclick="event.stopPropagation();toggleTaskFromCalendar('${dateStr}',${i})">${t.done?'✓':'○'}</span>
          <span class="task-text">${t.text||''}${continuedTag}${delayTag}</span>${durationTag}
          <span class="task-del" onclick="event.stopPropagation();deleteTaskFromCalendar('${dateStr}',${i})">✕</span>
        </div>`;
      } else {
        tHtml += `<div class="task-item-card ${t.done?'task-done':''}" style="cursor:default;${borderStyle}">
          <span class="task-check" onclick="event.stopPropagation();toggleTaskFromCalendar('${dateStr}',${i})">${t.done?'✓':'○'}</span>
          <span class="task-text">${t.text||''}${continuedTag}${delayTag}</span>${durationTag}
        </div>`;
      }
    });
    tHtml += `</div>`;
  }
  document.getElementById('side-tasks').innerHTML = tHtml;
}

// ========== 弹窗 ==========
function resetScheduleModalFields() {
  document.getElementById('schedule-from').value = '';
  document.getElementById('schedule-to').value = '';
  document.getElementById('schedule-duration').value = '';
  document.getElementById('schedule-text').value = '';
}

async function openCalendarScheduleModal(type) {
  resetScheduleModalFields();
  const rd = selectedDateStr ? parseLocalDatetime(selectedDateStr+'T00:00:00') : current;
  const m = document.getElementById('schedule-modal');
  m.removeAttribute('data-edit-index');
  m.removeAttribute('data-edit-key');
  m.setAttribute('data-schedule-type', type);
  m.setAttribute('data-target-date', selectedDateStr || '');

  if (type === 'month') {
    setModalInputMode('month');
    document.getElementById('schedule-modal-title').innerText = '添加月计划';
    document.getElementById('schedule-from').value = toDateOnlyString(getMonthRange(current.getFullYear(), current.getMonth()).from);
    document.getElementById('schedule-to').value = toDateOnlyString(getMonthRange(current.getFullYear(), current.getMonth()).to);
  } else if (type === 'week') {
    setModalInputMode('week');
    document.getElementById('schedule-modal-title').innerText = '添加周计划';
    const wr = getWeekRangeLocal(rd);
    document.getElementById('schedule-from').value = wr.mondayStr;
    document.getElementById('schedule-to').value = wr.sundayStr;
  } else if (type === 'schedule') {
    setModalInputMode('schedule', selectedDateStr);
    document.getElementById('schedule-modal-title').innerText = '添加日程';
    document.getElementById('schedule-from').value = '09:00';
    document.getElementById('schedule-to').value = '10:00';
  }
  await loadProjectOptions();
  m.style.display = 'flex';
}
async function openAddDailyTask(dateStr) {
  resetScheduleModalFields();
  setModalInputMode('daily');
  document.getElementById('schedule-modal-title').innerText = '添加当天任务';
  const m = document.getElementById('schedule-modal');
  m.removeAttribute('data-edit-index');
  m.removeAttribute('data-edit-key');
  m.setAttribute('data-schedule-type', 'daily');
  m.setAttribute('data-target-date', dateStr);

  await loadProjectOptions();
  m.style.display = 'flex';
}

// ========== 编辑函数 ==========
async function editPlanItem(type, index) {
  const year = current.getFullYear(), month = current.getMonth();
  const plans = type === 'month' ? await loadMonthPlan(year, month) : await loadWeekPlan(year, month);
  const t = plans[index]; if (!t || !t._dateStr) return;
  resetScheduleModalFields();
  setModalInputMode(type);
  const m = document.getElementById('schedule-modal');
  m.setAttribute('data-schedule-type', type);
  m.setAttribute('data-target-date', t._dateStr);
  m.setAttribute('data-edit-index', index);
  document.getElementById('schedule-modal-title').innerText = type === 'month' ? '编辑月计划' : '编辑周计划';
  document.getElementById('schedule-from').value = t.from ? t.from.slice(0, 10) : '';
  document.getElementById('schedule-to').value = t.to ? t.to.slice(0, 10) : '';
  document.getElementById('schedule-duration').value = t.duration ?? '';
  document.getElementById('schedule-text').value = t.text || '';

  await loadProjectOptions(t.projectId || null);
  m.style.display = 'flex';
}

async function editTaskItem(dateStr, encodedText, from, planType) {
  const decodedText = decodeURIComponent(encodedText);
  const dayTasks = await getDayTasksWithDaily(dateStr);
  const t = dayTasks.find(x => x.text === decodedText && (x.from||'') === from && (x.planType||'') === planType);
  if (!t) return;
  resetScheduleModalFields();
  const mode = planType === 'Daily' ? 'daily' : 'schedule';
  setModalInputMode(mode);
  const m = document.getElementById('schedule-modal');
  m.setAttribute('data-schedule-type', mode);
  m.setAttribute('data-target-date', dateStr);
  m.setAttribute('data-edit-key', decodedText + '|' + from + '|' + planType);
  document.getElementById('schedule-modal-title').innerText = planType === 'Daily' ? '编辑当天任务' : '编辑任务';
  if (planType === 'Daily') {
  } else {
    document.getElementById('schedule-from').value = t.from ? t.from.slice(0, 10) : '';
    document.getElementById('schedule-to').value = t.to ? t.to.slice(0, 10) : '';
  }
  document.getElementById('schedule-duration').value = t.duration ?? '';
  document.getElementById('schedule-text').value = t.text || '';

  await loadProjectOptions(t.projectId || null);
  m.style.display = 'flex';  
}

async function editScheduleItem(dateStr, index) {
  const mk = dateStr.slice(0, 7);
  const md = await loadMonth(mk);
  const s = (md[dateStr]?.schedules || [])[index];
  if (!s) return;
  resetScheduleModalFields();
  setModalInputMode('schedule', dateStr);
  const m = document.getElementById('schedule-modal');
  m.setAttribute('data-schedule-type', 'schedule');
  m.setAttribute('data-target-date', dateStr);
  m.setAttribute('data-edit-index', index);
  document.getElementById('schedule-modal-title').innerText = '编辑日程';
  document.getElementById('schedule-from').value = (s.from || '').includes('T') ? (s.from || '').split('T')[1].slice(0, 5) : (s.from || '').slice(0, 5);
  document.getElementById('schedule-to').value = (s.to || '').includes('T') ? (s.to || '').split('T')[1].slice(0, 5) : (s.to || '').slice(0, 5);
  document.getElementById('schedule-text').value = s.text || '';
  await loadProjectOptions(s.projectId || null);
  m.style.display = 'flex';
}

// ========== 保存 ==========
async function confirmScheduleModal() {
  const fromRaw = document.getElementById('schedule-from').value;
  const toRaw = document.getElementById('schedule-to').value;
  const text = document.getElementById('schedule-text').value.trim();
  const durationVal = parseFloat(document.getElementById('schedule-duration').value);
  const duration = isNaN(durationVal) ? null : durationVal;
  const projectId = document.getElementById('schedule-project').value || null;
  if (!text) { alert('请填写内容'); return; }
  const m = document.getElementById('schedule-modal');
  const type = m.getAttribute('data-schedule-type');
  const targetDateStr = m.getAttribute('data-target-date');
  const editIndex = m.getAttribute('data-edit-index');
  const editKey = m.getAttribute('data-edit-key');
  closeScheduleModal();

  try {
    const { from, to } = getStoredDatetime(type, fromRaw, toRaw, targetDateStr);

    if (editIndex !== null || editKey) {
      if (type === 'schedule' && targetDateStr && editIndex !== null) {
        const idx = Number(editIndex);
        const mk = targetDateStr.slice(0, 7), md = await loadMonth(mk);
        if (md[targetDateStr]?.schedules?.[idx]) {
          md[targetDateStr].schedules[idx] = {
            from: from.split('T')[1]?.slice(0, 5) || '',
            to: to.split('T')[1]?.slice(0, 5) || '',
            text,
            projectId
          };
          await saveMonth(mk, md);
        }
      } else if (type === 'daily' && targetDateStr && editKey) {
        const mk = targetDateStr.slice(0, 7), md = await loadMonth(mk);
        const [ekText, ekFrom, ekPlanType] = editKey.split('|');
        const idx = (md[targetDateStr]?.tasks || []).findIndex(x => x.text === ekText && (x.from || '') === ekFrom && (x.planType || '') === ekPlanType);
        if (idx >= 0) {
          md[targetDateStr].tasks[idx].text = text;
          md[targetDateStr].tasks[idx].from = from;
          md[targetDateStr].tasks[idx].to = to;
          md[targetDateStr].tasks[idx].duration = duration;
          md[targetDateStr].tasks[idx].projectId = projectId;
          await saveMonth(mk, md);
        }
      } else if ((type === 'month' || type === 'week') && editIndex !== null) {
      const idx = Number(editIndex);
      const year = current.getFullYear(), month = current.getMonth();
      const plans = type === 'month' ? await loadMonthPlan(year, month) : await loadWeekPlan(year, month);
      const t = plans[idx]; if (!t || !t._dateStr) return;
      
      const oldDateStr = t._dateStr;
      const oldToStr = t.to ? t.to.slice(0, 10) : '';
      const newToStr = to.slice(0, 10);
      const oldMk = oldDateStr.slice(0, 7);
      const md = await loadMonth(oldMk);
      
      // 找到原任务索引
      const taskIdx = (md[oldDateStr]?.tasks || []).findIndex(x => x.text === t.text && x.from === t.from && x.planType === t.planType);
      if (taskIdx < 0) return;
      
      // 构建更新后的任务对象
      const updatedTask = {
        ...md[oldDateStr].tasks[taskIdx],
        text,
        from,
        to,
        duration,
        projectId
      };
      
      if (oldToStr !== newToStr) {
        // ★ 结束日期变了：从旧 key 删除
        md[oldDateStr].tasks.splice(taskIdx, 1);
        // 确保旧日期节点干净
        if (!md[oldDateStr].tasks) md[oldDateStr].tasks = [];
        
        // ★ 以新的结束日期作为 key 重新保存
        if (!md[newToStr]) md[newToStr] = { schedules: [] };
        if (!md[newToStr].tasks) md[newToStr].tasks = [];
        md[newToStr].tasks.push(updatedTask);
        
        await saveMonth(oldMk, md);
        
        // 如果新结束日期在不同月份，还要保存新月份的数据
        const newMk = newToStr.slice(0, 7);
        if (newMk !== oldMk) {
          const newMd = await loadMonth(newMk);
          if (!newMd[newToStr]) newMd[newToStr] = { schedules: [] };
          if (!newMd[newToStr].tasks) newMd[newToStr].tasks = [];
          // 避免重复，先移除再添加
          const dupIdx = newMd[newToStr].tasks.findIndex(x => x.text === text && x.from === from && x.planType === t.planType);
          if (dupIdx >= 0) newMd[newToStr].tasks.splice(dupIdx, 1);
          newMd[newToStr].tasks.push(updatedTask);
          await saveMonth(newMk, newMd);
        }
      } else {
        // ★ 结束日期没变：原地更新
        md[oldDateStr].tasks[taskIdx] = updatedTask;
        await saveMonth(oldMk, md);
      }
    }
    } else {
      if (type === 'schedule' && targetDateStr) {
        const mk = targetDateStr.slice(0, 7), md = await loadMonth(mk);
        if (!md[targetDateStr]) md[targetDateStr] = { tasks: [] };
        if (!md[targetDateStr].schedules) md[targetDateStr].schedules = [];
        md[targetDateStr].schedules.push({
          from: from.split('T')[1]?.slice(0, 5) || '',
          to: to.split('T')[1]?.slice(0, 5) || '',
          text,
          projectId
        });
        await saveMonth(mk, md);
      } else if (type === 'daily' && targetDateStr) {
        const mk = targetDateStr.slice(0, 7), md = await loadMonth(mk);
        if (!md[targetDateStr]) md[targetDateStr] = { schedules: [] };
        if (!md[targetDateStr].tasks) md[targetDateStr].tasks = [];
        md[targetDateStr].tasks.push({ text, planType: 'Daily', done: false, dtFinish: null, from, to, duration, projectId });
        await saveMonth(mk, md);
      } else if (type === 'month') {
        const endDateStr = to.slice(0, 10);
        const mk = endDateStr.slice(0, 7), md = await loadMonth(mk);
        if (!md[endDateStr]) md[endDateStr] = { schedules: [] };
        if (!md[endDateStr].tasks) md[endDateStr].tasks = [];
        md[endDateStr].tasks.push({ text, planType: '', done: false, from, to, duration, projectId });
        await saveMonth(mk, md);
      } else if (type === 'week') {
        const wr = getWeekRangeLocal(parseLocalDatetime(from));
        const sundayStr = wr.sundayStr;
        const mk = sundayStr.slice(0, 7), md = await loadMonth(mk);
        if (!md[sundayStr]) md[sundayStr] = { schedules: [] };
        if (!md[sundayStr].tasks) md[sundayStr].tasks = [];
        md[sundayStr].tasks.push({ text, planType: '', done: false, from, to, duration, projectId });
        await saveMonth(mk, md);
      }
    }
    clearProjectsCache();
    await renderCalendar();
    if (selectedDateStr) await renderSidePanelsForDate(selectedDateStr); else renderSidePanelsPlaceholder();
  } catch (e) { console.error(e); alert('保存失败'); }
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
    } else { task.done = !task.done; if (!task.done) task.dtFinish = null; }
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

// ========== 搜索功能 ==========
async function doSearchFromCalendar() {
  const keyword = document.getElementById('calendar-search-input').value.trim();
  if (!keyword) return;
  document.getElementById('calendar-search-input-inpage').value = keyword;
  document.getElementById('calendar-search-page').style.display = 'flex';
  await doSearch(keyword);
}
async function doSearchFromInpage() {
  const keyword = document.getElementById('calendar-search-input-inpage').value.trim();
  if (!keyword) return;
  await doSearch(keyword);
}
function closeSearchPage() {
  document.getElementById('calendar-search-page').style.display = 'none';
  document.getElementById('calendar-search-input').value = '';
  document.getElementById('calendar-search-input-inpage').value = '';
  document.getElementById('calendar-search-results').innerHTML = '';
}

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
            results.push({ dateStr, text: t.text || '', planType: t.planType || '', from: t.from || '', to: t.to || '', dtFinish: t.dtFinish || '', done: t.done || false, duration: t.duration ?? null });
          }
        });
        (day.schedules || []).forEach(s => {
          if ((s.text || '').toLowerCase().includes(keyword)) {
            results.push({ dateStr, text: s.text || '', planType: 'schedule', from: dateStr + 'T' + (s.from || ''), to: dateStr + 'T' + (s.to || ''), dtFinish: '', done: false, duration: null });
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
      const durTag = r.duration != null ? `<span style="background:#1890ff32;font-size:11px;margin-left:4px;">  ${r.duration}h  </span>` : '';
      let metaHtml = '';
      if (isSchedule) {
        metaHtml = `<span class="sr-from">开始：${r.from ? formatDisplayTime(r.from).slice(0, 16) : '-'}</span><span class="sr-to">结束：${r.to ? formatDisplayTime(r.to).slice(0, 16) : '-'}</span>`;
      } else if (isDaily) {
        metaHtml = `<span class="sr-date">日期：${r.dateStr}</span><span class="sr-dtFinish">实际结束：${r.dtFinish || '-'}</span>`;
      } else {
        metaHtml = `<span class="sr-from">开始：${r.from ? r.from.slice(0, 10) : '-'}</span><span class="sr-to">结束：${r.to ? r.to.slice(0, 10) : '-'}</span><span class="sr-dtFinish">实际结束：${r.dtFinish || '-'}</span>`;
      }
      return `<div class="search-result-card"><div class="sr-content"><span class="sr-type ${typeClass}">${typeLabel}</span> ${r.text}${r.done ? ' ✓' : ''}${durTag}</div><div class="sr-meta">${metaHtml}</div></div>`;
    }).join('');
  }
}
function formatDisplayTime(datetimeStr) { return datetimeStr ? datetimeStr.replace('T', ' ') : '-'; }

// ========== 项目颜色辅助 ==========
let _projectsCache = null;
async function getProjectColor(projectId) {
  if (!projectId) return null;
  if (!_projectsCache) _projectsCache = await getAllProjects();
  const p = _projectsCache.find(x => Number(x.id) === Number(projectId));
  return p ? p.color : null;
}
function clearProjectsCache() { _projectsCache = null; }
async function loadProjectOptions(selectedId) {
  const select = document.getElementById('schedule-project');
  if (!select) return;
  select.innerHTML = '<option value="">无</option>';
  try {
    const projects = await getAllProjects();
    projects.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      if (selectedId && Number(p.id) === Number(selectedId)) opt.selected = true;
      select.appendChild(opt);
    });
  } catch(e) {
    console.error('加载项目失败', e);
  }
}