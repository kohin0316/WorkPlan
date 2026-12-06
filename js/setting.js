// ========== 设置页面 ==========
const SETTING_PAGE_ID = 'page-setting';

function renderSettingPage() {
  if (document.getElementById(SETTING_PAGE_ID)) return;

  const page = document.createElement('div');
  page.id = SETTING_PAGE_ID;
  page.className = 'page';
  page.style.display = 'none';
  page.innerHTML = `
    <div class="setting-container">
      <h2 style="margin:16px 0;">设置</h2>
      
      <!-- 功能1：项目管理 -->
      <div class="setting-section">
        <div class="setting-section-header">
          <span class="setting-section-title">项目管理</span>
        </div>
        <div id="project-list" class="project-list">
        </div> 
      </div>

      <!-- 功能2：导入节假日设定 -->
      <div class="setting-section">
        <div class="setting-section-header">
          <span class="setting-section-title">节假日设定</span>
        </div>
        <div class="setting-placeholder" style="display:flex;align-items:center;gap:8px;padding:8px 0;">
          <input type="file" id="holiday-file-input" accept=".txt" style="min-width:0;">
          <button onclick="importHolidayFile()" class="setting-btn" style="white-space:nowrap;">导入TXT</button>
          <button onclick="clearHolidayData()" class="setting-btn-danger">清空</button>
        </div>
        <div id="holiday-status" style="font-size:12px;color:#999;margin-top:4px;"></div>
      </div>

      <!-- 功能3：导出每日任务 -->
      <div class="setting-section">
        <div class="setting-section-header">
          <span class="setting-section-title">导出每日任务</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;padding:8px 0;">
          <select id="export-month-select" class="export-month-select"  >
            <option value="">选择月份</option>
          </select>
          <button onclick="exportDailyTasks()" class="setting-btn" style="white-space:nowrap;">导出TXT</button>
        </div>
        <div id="export-status" style="font-size:12px;color:#999;margin-top:4px;"></div>
      </div>
    </div>
  `;
  document.body.insertBefore(page, document.getElementById('schedule-modal'));

  // 初始化月份下拉（最近12个月 + 未来3个月）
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
}

// ========== 项目管理 ==========
async function loadProjectList() {
  const container = document.getElementById('project-list');
  if (!container) return;
  try {
    const projects = await getAllProjects();
    if (projects.length === 0) {
      container.innerHTML = '<div style="color:#bbb;font-size:12px;padding:8px 0;">（暂无项目，点击下方添加）</div>';
      return;
    }
    container.innerHTML = '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">' + projects.map(p => `
      <div class="project-tag" data-id="${p.id}" style="background:${p.color || '#1890ff'};">
        <span class="project-name" class="roject-name">${p.name || ''}</span>
        <button class="project-delete-btn" onclick="event.stopPropagation();removeProject(${p.id})" class="project-del-btn">✕</button>
      </div>
    `).join('') + '<button onclick="openProjectModal()" class="setting-btn">+ 新增</button></div>';

    // 点击标签（除删除按钮外）进入编辑
    container.querySelectorAll('.project-tag').forEach(tag => {
      tag.addEventListener('click', function(e) {
        if (e.target.classList.contains('project-delete-btn')) return;
        const id = Number(this.dataset.id);
        editProject(id);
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
    colorInput.addEventListener('input', function() {
      colorText.textContent = this.value;
    });
  }
}

function closeProjectModal() {
  const existing = document.getElementById('project-modal-overlay');
  if (existing) existing.remove();
}

async function saveProject(id) {
  const name = document.getElementById('project-name-input').value.trim();
  const color = document.getElementById('project-color-input').value;
  if (!name) { alert('请输入项目名称'); return; }
  try {
    if (id) {
      await updateProject(id, name, color);
    } else {
      await addProject(name, color);
    }
    closeProjectModal();
    await loadProjectList();
    const projectSelect = document.getElementById('schedule-project');
    if (projectSelect && projectSelect.options.length > 0) {
      const currentVal = projectSelect.value;
      await loadProjectOptions(currentVal || null);
    }
  } catch(e) {
    alert('保存失败：' + (e.message || '未知错误'));
  }
  if (window.clearProjectsCache) clearProjectsCache();
}

function editProject(id) {
  getAllProjects().then(projects => {
    const p = projects.find(x => x.id === id);
    if (p) openProjectModal(p.id, p.name, p.color);
  });
}

async function removeProject(id) {
  if (!confirm('确定删除该项目？')) return;
  try {
    await deleteProject(id);
    await loadProjectList();
    const projectSelect = document.getElementById('schedule-project');
    if (projectSelect) await loadProjectOptions(null);
  } catch(e) {
    alert('删除失败');
  }
  if (window.clearProjectsCache) clearProjectsCache();
}

// ========== 导出每日任务 ==========
async function exportDailyTasks() {
  const month = document.getElementById('export-month-select').value;
  const statusEl = document.getElementById('export-status');
  if (!month) {
    if (statusEl) statusEl.innerHTML = '<span style="color:#ff4d4f;">请选择月份</span>';
    return;
  }

  try {
    const db = await openDB();
    const tx = db.transaction('months', 'readonly');
    const store = tx.objectStore('months');

    const record = await new Promise((resolve, reject) => {
      const req = store.get(month);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    if (!record || typeof record !== 'object') {
      if (statusEl) statusEl.innerHTML = '<span style="color:#999;">该月无数据</span>';
      return;
    }

    // 遍历按日期分组的结构，提取 tasks 中 planType === "Daily" 的
    let dailyTasks = [];
    Object.keys(record).forEach(dateKey => {
      const dayData = record[dateKey];
      if (!dayData || !Array.isArray(dayData.tasks)) return;
      dayData.tasks.forEach(task => {
        if (task && (task.planType || '').toString() === 'Daily') {
          dailyTasks.push({
            date: task.dtFinish || task.from || dateKey,
            type: task.planType,
            content: (task.text || task.content || '').toString(),
            duration: task.duration != null ? task.duration : ''
          });
        }
      });
    });

    if (dailyTasks.length === 0) {
      if (statusEl) statusEl.innerHTML = '<span style="color:#999;">该月无 Daily 任务</span>';
      return;
    }

    // 生成 TSV（Tab 分隔，带 BOM）
    let tsv = '日期\ttype\t内容\tduration\n';
    dailyTasks.forEach(t => {
      const safeContent = t.content.replace(/\t/g, ' ').replace(/\n/g, ' ');
      tsv += `${t.date}\t${t.type}\t${safeContent}\t${t.duration}\n`;
    });

    // 下载
    const blob = new Blob(['\uFEFF' + tsv], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `每日任务_${month}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    if (statusEl) statusEl.innerHTML = `<span style="color:#52c41a;">✅ 已导出 ${month} 共 ${dailyTasks.length} 条 Daily 任务</span>`;
  } catch (e) {
    console.error('导出失败:', e);
    if (statusEl) statusEl.innerHTML = `<span style="color:#ff4d4f;">导出失败: ${e.message}</span>`;
  }
}

// ========== 页面切换集成 ==========
const _originalShowPage = window.showPage;
window.showPage = function(page) {
  if (page === 'setting') {
    renderSettingPage();
    document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
    const settingPage = document.getElementById(SETTING_PAGE_ID);
    if (settingPage) settingPage.style.display = 'block';
    loadProjectList();
  } else if (_originalShowPage) {
    _originalShowPage(page);
  }
};

// ========== 节假日导入 ==========
async function importHolidayFile() {
  const input = document.getElementById('holiday-file-input');
  const statusEl = document.getElementById('holiday-status');
  if (!input.files || input.files.length === 0) {
    if (statusEl) statusEl.innerHTML = '<span style="color:#ff4d4f;">请先选择TXT文件</span>';
    return;
  }
  try {
    const text = await input.files[0].text();
    const dates = text.split(';').map(s => s.trim()).filter(s => s.length > 0);
    if (dates.length === 0) {
      if (statusEl) statusEl.innerHTML = '<span style="color:#ff4d4f;">文件中没有有效日期</span>';
      return;
    }
    await saveHolidays(dates);
    if (statusEl) statusEl.innerHTML = `<span style="color:#52c41a;">✅ 已导入 ${dates.length} 个节假日日期</span>`;
    input.value = '';
    if (typeof renderCalendar === 'function') renderCalendar();
  } catch (e) {
    console.error('导入节假日失败:', e);
    if (statusEl) statusEl.innerHTML = `<span style="color:#ff4d4f;">导入失败: ${e.message}</span>`;
  }
}

async function clearHolidayData() {
  if (!confirm('确定清空所有节假日数据？')) return;
  await clearAllHolidays();
  const statusEl = document.getElementById('holiday-status');
  if (statusEl) statusEl.innerHTML = '<span style="color:#999;">已清空节假日数据</span>';
  if (typeof renderCalendar === 'function') renderCalendar();
}