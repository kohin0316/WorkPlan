// ========== 设置页面 ==========
const SETTING_PAGE_ID = 'page-setting';

// ========== 拼音工具 ==========
function toPinyinFull(str) {
  if (!str) return '';
  try {
    return pinyinPro.pinyin(str, { toneType: 'none', type: 'string', v: true }).replace(/\s+/g, '');
  } catch(e) { return str; }
}

function toPinyinInitial(str) {
  if (!str) return '';
  try {
    return pinyinPro.pinyin(str, { pattern: 'first', toneType: 'none', type: 'string' }).replace(/\s+/g, '');
  } catch(e) { return str; }
}

function renderSettingPage() {
  if (document.getElementById(SETTING_PAGE_ID)) return;

  const page = document.createElement('div');
  page.id = SETTING_PAGE_ID;
  page.className = 'page';
  page.style.display = 'none';
  page.innerHTML = `
    <div class="setting-container">
      <h2 style="margin:16px 0;">设置</h2>
      
      <!-- 功能1：每日任务管理（项目） -->
      <div class="setting-section">
        <div class="setting-section-header">
          <span class="setting-section-title">每日任务管理</span>
        </div>
        <div id="project-list" class="project-list"></div> 
      </div>

      <!-- 功能2：人员管理（staff） -->
      <div class="setting-section">
        <div class="setting-section-header">
          <span class="setting-section-title">人员管理</span>
        </div>
        <div id="staff-list" class="project-list"></div>
      </div>

      <!-- 功能3：任务类型管理（projtask） -->
      <div class="setting-section">
        <div class="setting-section-header">
          <span class="setting-section-title">任务类型管理</span>
        </div>
        <div id="projtask-list" class="project-list"></div>
      </div>

      <!-- 功能4+5：节假日设定 & 导出每日任务 左右排版 -->
      <div class="setting-section">
        <div class="setting-section-header">
          <span class="setting-section-title">节假日与导出</span>
        </div>
        <div style="display:flex;gap:16px;">
          <!-- 左：节假日设定 -->
          <div style="flex:1;min-width:0;">
            <div style="font-size:13px;font-weight:500;margin-bottom:6px;color:#666;">节假日设定</div>
            <div style="display:flex;align-items:center;gap:8px;">
              <input type="file" id="holiday-file-input" accept=".txt" style="min-width:0;">
              <button onclick="importHolidayFile()" class="setting-btn" style="white-space:nowrap;">导入TXT</button>
              <button onclick="clearHolidayData()" class="setting-btn-danger">清空</button>
            </div>
            <div id="holiday-status" style="font-size:12px;color:#999;margin-top:4px;"></div>
          </div>
          <!-- 右：导出每日任务 -->
          <div style="flex:1;min-width:0;">
            <div style="font-size:13px;font-weight:500;margin-bottom:6px;color:#666;">导出每日任务</div>
            <div style="display:flex;align-items:center;gap:8px;">
              <select id="export-month-select" class="export-month-select">
                <option value="">选择月份</option>
              </select>
              <button onclick="exportDailyTasks()" class="setting-btn" style="white-space:nowrap;">导出TXT</button>
            </div>
            <div id="export-status" style="font-size:12px;color:#999;margin-top:4px;"></div>
          </div>
        </div>
      </div>

      <!-- 功能6：工作日设定 -->
      <div class="setting-section">
        <div class="setting-section-header">
          <span class="setting-section-title">工作日设定</span>
        </div>
        <div id="monthly-workdays-list"></div>
      </div>
  `;
  document.body.insertBefore(page, document.getElementById('schedule-modal'));

  // 初始化月份下拉
  const monthSelect = page.querySelector('#export-month-select');
  const now = new Date();
  for (let i = -11; i <= 3; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = val;
    monthSelect.appendChild(opt);
  }
  monthSelect.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  loadProjectList();
  loadStaffList();
  loadProjtaskList();
}

// ========== 项目管理（原有） ==========
async function loadProjectList() {
  const container = document.getElementById('project-list');
  if (!container) return;
  try {
    const projects = await getAllProjects();
    let html = '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">';
    if (projects.length === 0) {
      html += '<div style="color:#bbb;font-size:12px;padding:8px 0;">（暂无项目，点击下方添加）</div>';
    } else {
      projects.forEach(p => {
        html += `<div class="project-tag" data-id="${p.id}" style="background:${p.color || '#1890ff'};">
          <span class="project-name">${p.name || ''}</span>
          <button class="project-delete-btn" onclick="event.stopPropagation();removeProject(${p.id})">✕</button>
        </div>`;
      });
    }
    html += '<button onclick="openProjectModal()" class="setting-btn">+ 新增</button></div>';
    container.innerHTML = html;

    container.querySelectorAll('.project-tag[data-id]').forEach(tag => {
      tag.addEventListener('click', function(e) {
        if (e.target.classList.contains('project-delete-btn')) return;
        editProject(Number(this.dataset.id));
      });
    });
  } catch(e) {
    container.innerHTML = '<div style="color:#bbb;font-size:12px;">加载失败</div>';
  }
}

function openProjectModal(id, name, color) {
  closeProjectModal();
  const overlay = document.createElement('div');
  overlay.id = 'project-modal-overlay';
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.4);z-index:1000;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:#fff;border-radius:8px;padding:16px;width:300px;">
      <h3 style="margin:0 0 12px;font-size:14px;">${id ? '编辑项目' : '添加项目'}</h3>
      <div style="margin-bottom:8px;">
        <label style="font-size:12px;color:#666;">项目名称</label>
        <input id="project-name-input" type="text" value="${name || ''}" placeholder="请输入项目名称" style="width:100%;padding:4px;border:1px solid #ddd;margin-top:2px;box-sizing:border-box;font-family:inherit;">
      </div>
      <div style="margin-bottom:12px;">
        <label style="font-size:12px;color:#666;">颜色</label>
        <div style="display:flex;align-items:center;gap:8px;margin-top:4px;">
          <input id="project-color-input" type="color" value="${color || '#1890ff'}" style="width:40px;height:28px;border:none;cursor:pointer;padding:0;">
          <span id="project-color-text" style="font-size:12px;color:#999;">${color || '#1890ff'}</span>
        </div>
      </div>
      <div style="text-align:right;display:flex;gap:8px;justify-content:flex-end;">
        <button onclick="closeProjectModal()" style="padding:4px 12px;border:1px solid #ddd;background:#fff;cursor:pointer;">取消</button>
        <button onclick="saveProject(${id || 'null'})" style="padding:4px 12px;border:none;background:#1890ff;color:#fff;cursor:pointer;">确定</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const colorInput = document.getElementById('project-color-input');
  const colorText = document.getElementById('project-color-text');
  if (colorInput && colorText) {
    colorInput.addEventListener('input', function() { colorText.textContent = this.value; });
  }
}

function closeProjectModal() { const m = document.getElementById('project-modal-overlay'); if (m) m.remove(); }

async function saveProject(id) {
  const name = document.getElementById('project-name-input').value.trim();
  const color = document.getElementById('project-color-input').value;
  if (!name) { alert('请输入项目名称'); return; }
  try {
    if (id) await updateProject(id, name, color); else await addProject(name, color);
    closeProjectModal(); await loadProjectList();
    const ps = document.getElementById('schedule-project');
    if (ps && ps.options.length > 0) await loadProjectOptions(ps.value || null);
  } catch(e) { alert('保存失败：' + (e.message || '未知错误')); }
  if (window.clearProjectsCache) clearProjectsCache();
}

function editProject(id) {
  getAllProjects().then(projects => { const p = projects.find(x => x.id === id); if (p) openProjectModal(p.id, p.name, p.color); });
}

async function removeProject(id) {
  if (!confirm('确定删除该项目？')) return;
  try { await deleteProject(id); await loadProjectList(); const ps = document.getElementById('schedule-project'); if (ps) await loadProjectOptions(null); }
  catch(e) { alert('删除失败'); }
  if (window.clearProjectsCache) clearProjectsCache();
}

// ========== 人员管理 staff ==========
async function loadStaffList() {
  const container = document.getElementById('staff-list');
  if (!container) return;
  const db = await openDB();
  const list = await new Promise(resolve => {
    db.transaction('staff').objectStore('staff').getAll().onsuccess = e => resolve(e.target.result || []);
  });

  let html = '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">';
  if (list.length === 0) {
    html += '<div style="color:#bbb;font-size:12px;padding:8px 0;">（暂无人员，点击下方添加）</div>';
  } else {
    list.forEach(d => {
      html += `<div class="project-tag" data-code="${d.code}" style="background:#c4e4b4;">
        <span class="project-name">${d.name} <small style="opacity:.7;">(${d.code})</small></span>
        <button class="project-delete-btn" onclick="event.stopPropagation();removeStaff('${d.code}')">✕</button>
      </div>`;
    });
  }
  html += '<button onclick="openStaffModal()" class="setting-btn">+ 新增</button></div>';
  container.innerHTML = html;

  container.querySelectorAll('.project-tag[data-code]').forEach(tag => {
    tag.addEventListener('click', function(e) {
      if (e.target.classList.contains('project-delete-btn')) return;
      editStaff(this.dataset.code);
    });
  });
}

function openStaffModal(code, name) {
  closeStaffModal();
  const overlay = document.createElement('div');
  overlay.id = 'staff-modal-overlay';
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.4);z-index:1000;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:#fff;border-radius:8px;padding:16px;width:300px;">
      <h3 style="margin:0 0 12px;font-size:14px;">${code ? '编辑人员' : '添加人员'}</h3>
      <div style="margin-bottom:8px;">
        <label style="font-size:12px;color:#666;">姓名</label>
        <input id="staff-name-input" type="text" value="${name || ''}" placeholder="输入姓名自动生成编码" style="width:100%;padding:4px;border:1px solid #ddd;margin-top:2px;box-sizing:border-box;font-family:inherit;">
      </div>
      <div style="margin-bottom:12px;">
        <label style="font-size:12px;color:#666;">编码（拼音全拼）</label>
        <input id="staff-code-input" type="text" value="${code || ''}" ${code ? 'readonly' : ''} placeholder="自动生成" style="width:100%;padding:4px;border:1px solid #ddd;margin-top:2px;box-sizing:border-box;font-family:inherit;${code ? 'background:#f5f5f5;' : ''}">
      </div>
      <div style="text-align:right;display:flex;gap:8px;justify-content:flex-end;">
        <button onclick="closeStaffModal()" style="padding:4px 12px;border:1px solid #ddd;background:#fff;cursor:pointer;">取消</button>
        <button onclick="saveStaff('${code || ''}')" style="padding:4px 12px;border:none;background:#1890ff;color:#fff;cursor:pointer;">确定</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  // 新增时：name 输入自动生成全拼 code
  if (!code) {
    document.getElementById('staff-name-input').addEventListener('input', function() {
      document.getElementById('staff-code-input').value = toPinyinFull(this.value.trim());
    });
  }
}

function closeStaffModal() { const m = document.getElementById('staff-modal-overlay'); if (m) m.remove(); }

async function saveStaff(oldCode) {
  const name = document.getElementById('staff-name-input').value.trim();
  const code = document.getElementById('staff-code-input').value.trim();
  if (!name) return alert('请输入姓名');
  if (!code) return alert('编码不能为空');
  const db = await openDB();
  if (oldCode && oldCode !== code) {
    await new Promise(r => { const tx = db.transaction('staff', 'readwrite'); tx.objectStore('staff').delete(oldCode); tx.oncomplete = r; });
  }
  await new Promise(r => { const tx = db.transaction('staff', 'readwrite'); tx.objectStore('staff').put({ code, name }); tx.oncomplete = r; });
  closeStaffModal(); loadStaffList();
}

function editStaff(code) {
  const db = openDB().then(db => {
    db.transaction('staff').objectStore('staff').get(code).onsuccess = e => {
      const d = e.target.result; if (d) openStaffModal(d.code, d.name);
    };
  });
}

async function removeStaff(code) {
  if (!confirm('确定删除该人员？')) return;
  const db = await openDB();
  await new Promise(r => { const tx = db.transaction('staff', 'readwrite'); tx.objectStore('staff').delete(code); tx.oncomplete = r; });
  loadStaffList();
}

// ========== 任务类型管理 projtask ==========
async function loadProjtaskList() {
  const container = document.getElementById('projtask-list');
  if (!container) return;
  const db = await openDB();
  const list = await new Promise(resolve => {
    db.transaction('projtask').objectStore('projtask').getAll().onsuccess = e => resolve(e.target.result || []);
  });
  list.sort((a, b) => a.id - b.id);

  let html = '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">';
  if (list.length === 0) {
    html += '<div style="color:#bbb;font-size:12px;padding:8px 0;">（暂无任务类型，点击下方添加）</div>';
  } else {
    list.forEach(d => {
      html += `<div class="project-tag" data-id="${d.id}" style="background:#e5d2ff;">
        <span class="project-name">${d.name} <small style="opacity:.7;">${d.code}${d.isMonthly ? ' · 月度' : ''}</small></span>
        <button class="project-delete-btn" onclick="event.stopPropagation();removeProjtask(${d.id})">✕</button>
      </div>`;
    });
  }
  html += '<button onclick="openProjtaskModal()" class="setting-btn">+ 新增</button></div>';
  container.innerHTML = html;

  container.querySelectorAll('.project-tag[data-id]').forEach(tag => {
    tag.addEventListener('click', function(e) {
      if (e.target.classList.contains('project-delete-btn')) return;
      editProjtask(Number(this.dataset.id));
    });
  });
}

function openProjtaskModal(id, code, name, isMonthly) {
  closeProjtaskModal();
  const overlay = document.createElement('div');
  overlay.id = 'projtask-modal-overlay';
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.4);z-index:1000;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:#fff;border-radius:8px;padding:16px;width:300px;">
      <h3 style="margin:0 0 12px;font-size:14px;">${id ? '编辑任务类型' : '添加任务类型'}</h3>
      <div style="margin-bottom:8px;">
        <label style="font-size:12px;color:#666;">任务名称</label>
        <input id="projtask-name-input" type="text" value="${name || ''}" placeholder="输入名称自动生成编码" style="width:100%;padding:4px;border:1px solid #ddd;margin-top:2px;box-sizing:border-box;font-family:inherit;">
      </div>
      <div style="margin-bottom:8px;">
        <label style="font-size:12px;color:#666;">编码（首字母）</label>
        <input id="projtask-code-input" type="text" value="${code || ''}" ${id ? 'readonly' : ''} placeholder="自动生成" style="width:100%;padding:4px;border:1px solid #ddd;margin-top:2px;box-sizing:border-box;font-family:inherit;${id ? 'background:#f5f5f5;' : ''}">
      </div>
      <div style="margin-bottom:12px;">
        <label style="font-size:12px;color:#666;"><input type="checkbox" id="projtask-monthly-input" ${isMonthly ? 'checked' : ''}> 是否月度任务</label>
      </div>
      <div style="text-align:right;display:flex;gap:8px;justify-content:flex-end;">
        <button onclick="closeProjtaskModal()" style="padding:4px 12px;border:1px solid #ddd;background:#fff;cursor:pointer;">取消</button>
        <button onclick="saveProjtask(${id || 'null'})" style="padding:4px 12px;border:none;background:#1890ff;color:#fff;cursor:pointer;">确定</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  // 新增时：name 输入自动生成首字母 code
  if (!id) {
    document.getElementById('projtask-name-input').addEventListener('input', function() {
      document.getElementById('projtask-code-input').value = toPinyinInitial(this.value.trim());
    });
  }
}

function closeProjtaskModal() { const m = document.getElementById('projtask-modal-overlay'); if (m) m.remove(); }

async function saveProjtask(id) {
  const name = document.getElementById('projtask-name-input').value.trim();
  const code = document.getElementById('projtask-code-input').value.trim();
  const isMonthly = document.getElementById('projtask-monthly-input').checked ? 1 : 0;
  if (!name) return alert('请输入任务名称');
  if (!code) return alert('编码不能为空');
  const db = await openDB();
  const data = { code, name, isMonthly };
  if (id) data.id = id;
  await new Promise(r => { const tx = db.transaction('projtask', 'readwrite'); tx.objectStore('projtask').put(data); tx.oncomplete = r; });
  closeProjtaskModal(); loadProjtaskList();
}

function editProjtask(id) {
  const db = openDB().then(db => {
    db.transaction('projtask').objectStore('projtask').get(id).onsuccess = e => {
      const d = e.target.result; if (d) openProjtaskModal(d.id, d.code, d.name, d.isMonthly);
    };
  });
}

async function removeProjtask(id) {
  if (!confirm('确定删除该任务类型？')) return;
  const db = await openDB();
  await new Promise(r => { const tx = db.transaction('projtask', 'readwrite'); tx.objectStore('projtask').delete(id); tx.oncomplete = r; });
  loadProjtaskList();
}

// ========== 导出每日任务 ==========
async function exportDailyTasks() {
  const month = document.getElementById('export-month-select').value;
  const statusEl = document.getElementById('export-status');
  if (!month) { if (statusEl) statusEl.innerHTML = '<span style="color:#ff4d4f;">请选择月份</span>'; return; }
  try {
    const db = await openDB();
    const tx = db.transaction('months', 'readonly');
    const store = tx.objectStore('months');
    const record = await new Promise((resolve, reject) => {
      const req = store.get(month);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (!record || typeof record !== 'object') { if (statusEl) statusEl.innerHTML = '<span style="color:#999;">该月无数据</span>'; return; }
    let dailyTasks = [];
    Object.keys(record).forEach(dateKey => {
      const dayData = record[dateKey];
      if (!dayData || !Array.isArray(dayData.tasks)) return;
      dayData.tasks.forEach(task => {
        if (task && (task.planType || '').toString() === 'Daily') {
          dailyTasks.push({ date: task.dtFinish || task.from || dateKey, content: (task.text || task.content || '').toString(), duration: task.duration != null ? task.duration : '' });
        }
      });
    });
    if (dailyTasks.length === 0) { if (statusEl) statusEl.innerHTML = '<span style="color:#999;">该月无 Daily 任务</span>'; return; }
    let tsv = '日期\t内容\tduration\n';
    dailyTasks.forEach(t => { tsv += `${t.date}\t${t.content.replace(/\t/g,' ').replace(/\n/g,' ')}\t${t.duration}\n`; });
    const blob = new Blob(['\uFEFF' + tsv], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `每日任务_${month}.txt`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
    if (statusEl) statusEl.innerHTML = `<span style="color:#52c41a;">✅ 已导出 ${month} 共 ${dailyTasks.length} 条</span>`;
  } catch (e) { if (statusEl) statusEl.innerHTML = `<span style="color:#ff4d4f;">导出失败: ${e.message}</span>`; }
}

// ========== 页面切换集成 ==========
const _originalShowPage = window.showPage;
window.showPage = function(page) {
  if (page === 'setting') {
    renderSettingPage();
    document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
    const settingPage = document.getElementById(SETTING_PAGE_ID);
    if (settingPage) settingPage.style.display = 'block';
    loadProjectList(); loadStaffList(); loadProjtaskList();loadMonthlyWorkdaysList();
  } else if (_originalShowPage) {
    _originalShowPage(page);
  }
};

// ========== 节假日导入 ==========
async function importHolidayFile() {
  const input = document.getElementById('holiday-file-input');
  const statusEl = document.getElementById('holiday-status');
  if (!input.files || input.files.length === 0) { if (statusEl) statusEl.innerHTML = '<span style="color:#ff4d4f;">请先选择TXT文件</span>'; return; }
  try {
    const text = await input.files[0].text();
    const dates = text.split(';').map(s => s.trim()).filter(s => s.length > 0);
    if (dates.length === 0) { if (statusEl) statusEl.innerHTML = '<span style="color:#ff4d4f;">文件中没有有效日期</span>'; return; }
    await saveHolidays(dates);
    if (statusEl) statusEl.innerHTML = `<span style="color:#52c41a;">✅ 已导入 ${dates.length} 个节假日日期</span>`;
    input.value = '';
    if (typeof renderCalendar === 'function') renderCalendar();
  } catch (e) { if (statusEl) statusEl.innerHTML = `<span style="color:#ff4d4f;">导入失败: ${e.message}</span>`; }
}

async function clearHolidayData() {
  if (!confirm('确定清空所有节假日数据？')) return;
  await clearAllHolidays();
  const statusEl = document.getElementById('holiday-status');
  if (statusEl) statusEl.innerHTML = '<span style="color:#999;">已清空节假日数据</span>';
  if (typeof renderCalendar === 'function') renderCalendar();
}

// ========== 功能6：工作日设定（monthlyworkdays） ==========
async function loadMonthlyWorkdaysList() {
  const container = document.getElementById('monthly-workdays-list');
  if (!container) return;
  const db = await openDB();
  const list = await new Promise(resolve => {
    db.transaction('monthlyworkdays').objectStore('monthlyworkdays').getAll().onsuccess = e => resolve(e.target.result || []);
  });
  list.sort((a, b) => (a.year || '').localeCompare(b.year || ''));

  let html = '<table style="width:100%;border-collapse:collapse;font-size:13px;">';
  html += '<thead><tr style="background:#f5f5f5;">';
  html += '<th style="border:1px solid #ddd;padding:6px;">年份</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">1月</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">2月</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">3月</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">4月</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">5月</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">6月</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">7月</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">8月</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">9月</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">10月</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">11月</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">12月</th>';
  html += '<th style="border:1px solid #ddd;padding:6px;">操作</th>';
  html += '</tr></thead><tbody>';

  if (list.length === 0) {
    html += '<tr><td colspan="14" style="text-align:center;color:#bbb;padding:12px;">暂无数据，点击下方添加</td></tr>';
  } else {
    list.forEach(d => {
      html += `<tr data-id="${d.id}">`;
      html += `<td style="border:1px solid #ddd;padding:4px;"><input data-field="year" value="${d.year || ''}" style="width:60px;padding:2px;border:1px solid #ddd;box-sizing:border-box;"></td>`;
      for (let i = 1; i <= 12; i++) {
        const val = d['m' + i] != null ? d['m' + i] : '';
        html += `<td style="border:1px solid #ddd;padding:4px;"><input data-field="m${i}" value="${val}" style="width:40px;padding:2px;border:1px solid #ddd;box-sizing:border-box;text-align:center;"></td>`;
      }
      html += `<td style="border:1px solid #ddd;padding:4px;text-align:center;"><button onclick="removeMonthlyWorkday(${d.id})" style="padding:2px 8px;cursor:pointer;color:#ff4d4f;border:none;background:transparent;">删除</button></td>`;
      html += '</tr>';
    });
  }
  html += '</tbody></table>';
  html += '<button onclick="addMonthlyWorkdayRow()" class="setting-btn" style="margin-top:8px;">+ 新建</button>';
  container.innerHTML = html;

  // 单元格输入后自动保存
  container.querySelectorAll('input[data-field]').forEach(input => {
    input.addEventListener('blur', function() {
      const tr = this.closest('tr');
      const id = Number(tr.dataset.id);
      const field = this.dataset.field;
      saveMonthlyWorkdayField(id, field, this.value);
    });
  });
}

async function addMonthlyWorkdayRow() {
  const db = await openDB();
  const data = { year: '', m1: '', m2: '', m3: '', m4: '', m5: '', m6: '', m7: '', m8: '', m9: '', m10: '', m11: '', m12: '' };
  await new Promise(r => { const tx = db.transaction('monthlyworkdays', 'readwrite'); tx.objectStore('monthlyworkdays').add(data); tx.oncomplete = r; });
  loadMonthlyWorkdaysList();
}

async function saveMonthlyWorkdayField(id, field, value) {
  const db = await openDB();
  const store = db.transaction('monthlyworkdays', 'readwrite').objectStore('monthlyworkdays');
  const data = await new Promise(resolve => { store.get(id).onsuccess = e => resolve(e.target.result); });
  if (!data) return;
  if (field === 'year') data[field] = value; else data[field] = value === '' ? '' : Number(value);
  store.put(data);
}

async function removeMonthlyWorkday(id) {
  if (!confirm('确定删除该年数据？')) return;
  const db = await openDB();
  await new Promise(r => { const tx = db.transaction('monthlyworkdays', 'readwrite'); tx.objectStore('monthlyworkdays').delete(id); tx.oncomplete = r; });
  loadMonthlyWorkdaysList();
}