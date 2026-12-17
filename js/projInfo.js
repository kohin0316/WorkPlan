// ========== projInfo 项目管理 ==========
const PROJINFO_PAGE_ID = 'page-projinfo';

function renderProjInfoPage() {
  if (document.getElementById(PROJINFO_PAGE_ID)) return;

  const page = document.createElement('div');
  page.id = PROJINFO_PAGE_ID;
  page.className = 'page';
  page.style.display = 'none';
  page.innerHTML = `
    <div style="padding:16px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
        <h2 style="margin:0;">项目列表</h2>
        <button onclick="openProjListModal()" class="setting-btn">+ 新增项目</button>
      </div>
      <table id="projlist-table" style="width:100%;border-collapse:collapse;font-size:13px;">
        <thead>
          <tr style="background:#f5f5f5;">
            <th style="border:1px solid #ddd;padding:6px;">ID</th>
            <th style="border:1px solid #ddd;padding:6px;">项目编码</th>
            <th style="border:1px solid #ddd;padding:6px;">项目名称</th>
            <th style="border:1px solid #ddd;padding:6px;">计划开始</th>
            <th style="border:1px solid #ddd;padding:6px;">计划结束</th>
            <th style="border:1px solid #ddd;padding:6px;">实际开始</th>
            <th style="border:1px solid #ddd;padding:6px;">实际结束</th>
            <th style="border:1px solid #ddd;padding:6px;">计划人天</th>
            <th style="border:1px solid #ddd;padding:6px;">实际人天</th>
            <th style="border:1px solid #ddd;padding:6px;">状态</th>
            <th style="border:1px solid #ddd;padding:6px;">操作</th>
          </tr>
        </thead>
        <tbody id="projlist-tbody"></tbody>
      </table>
    </div>
  `;
  const modal = document.getElementById('schedule-modal');
  if (modal) { document.body.insertBefore(page, modal); } else { document.body.appendChild(page); }
  loadProjListTable();
}

let _expandedProjectId = null;

async function loadProjListTable() {
  const tbody = document.getElementById('projlist-tbody');
  if (!tbody) return;
  const db = await openDB();
  const list = await new Promise(resolve => {
    db.transaction('projList').objectStore('projList').getAll().onsuccess = e => resolve(e.target.result || []);
  });
  list.sort((a, b) => a.id - b.id);
  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="11" style="text-align:center;color:#bbb;padding:12px;">暂无项目数据</td></tr>';
    return;
  }
  tbody.innerHTML = list.map(d => `
    <tr data-id="${d.id}" ondblclick="dblclickToggleProjSubTables(${d.id}, '${d.projectCode || ''}')" style="cursor:pointer;">
      <td style="border:1px solid #ddd;padding:6px;text-align:center;">${d.id}</td>
      <td style="border:1px solid #ddd;padding:6px;">${d.projectCode || ''}</td>
      <td style="border:1px solid #ddd;padding:6px;">${d.projectName || ''}</td>
      <td style="border:1px solid #ddd;padding:6px;">${d.start_date || ''}</td>
      <td style="border:1px solid #ddd;padding:6px;">${d.end_date || ''}</td>
      <td style="border:1px solid #ddd;padding:6px;">${d.act_start_date || ''}</td>
      <td style="border:1px solid #ddd;padding:6px;">${d.act_end_date || ''}</td>
      <td style="border:1px solid #ddd;padding:6px;text-align:right;">${d.manday || 0}</td>
      <td style="border:1px solid #ddd;padding:6px;text-align:right;">${d.act_manday || 0}</td>
      <td style="border:1px solid #ddd;padding:6px;text-align:center;">
        <span style="padding:2px 6px;border-radius:3px;font-size:12px;${stateStyle(d.state)}">${stateText(d.state)}</span>
      </td>
      <td style="border:1px solid #ddd;padding:6px;text-align:center;">
        <button onclick="event.stopPropagation();editProjList(${d.id})" style="padding:2px 8px;cursor:pointer;">编辑</button>
        <button onclick="event.stopPropagation();removeProjList(${d.id})" style="padding:2px 8px;cursor:pointer;color:#ff4d4f;">删除</button>
      </td>
    </tr>
  `).join('');
}

async function dblclickToggleProjSubTables(projectId, projectCode) {
  if (_expandedProjectId === projectId) { removeSubRowsByProjectId(projectId); _expandedProjectId = null; return; }
  if (_expandedProjectId !== null) removeSubRowsByProjectId(_expandedProjectId);
  const tr = document.querySelector(`#projlist-tbody tr[data-id="${projectId}"]`);
  if (!tr) return;
  const staffSubTr = document.createElement('tr');
  staffSubTr.className = 'projstaff-sub-row';
  staffSubTr.innerHTML = '<td colspan="11" style="padding:0;border:none;"><div style="text-align:center;color:#bbb;padding:12px;">加载人员中...</div></td>';
  tr.after(staffSubTr);
  await loadProjStaffSubTable(projectId, projectCode, staffSubTr);
  const taskSubTr = document.createElement('tr');
  taskSubTr.className = 'projtask-sub-row';
  taskSubTr.innerHTML = '<td colspan="11" style="padding:0;border:none;"><div style="text-align:center;color:#bbb;padding:12px;">加载任务中...</div></td>';
  staffSubTr.after(taskSubTr);
  await loadProjTaskSubTable(projectId, projectCode, taskSubTr);
  _expandedProjectId = projectId;
}

function removeSubRowsByProjectId(projectId) {
  const tr = document.querySelector(`#projlist-tbody tr[data-id="${projectId}"]`);
  if (!tr) return;
  let next = tr.nextElementSibling;
  while (next && (next.classList.contains('projstaff-sub-row') || next.classList.contains('projtask-sub-row'))) {
    const toRemove = next; next = next.nextElementSibling; toRemove.remove();
  }
}

async function toggleProjStaffSubTable(projectId, projectCode) {
  if (_expandedProjectId === projectId) { removeSubRowsByProjectId(projectId); _expandedProjectId = null; return; }
  if (_expandedProjectId !== null) removeSubRowsByProjectId(_expandedProjectId);
  const tr = document.querySelector(`#projlist-tbody tr[data-id="${projectId}"]`);
  if (!tr) return;
  let insertAfter = tr; const nextTr = tr.nextElementSibling;
  if (nextTr && nextTr.classList.contains('projtask-sub-row')) insertAfter = nextTr;
  const subTr = document.createElement('tr'); subTr.className = 'projstaff-sub-row';
  subTr.innerHTML = '<td colspan="11" style="padding:0;border:none;"><div style="text-align:center;color:#bbb;padding:12px;">加载中...</div></td>';
  insertAfter.after(subTr); await loadProjStaffSubTable(projectId, projectCode, subTr);
  _expandedProjectId = projectId;
}

function stateStyle(state) {
  switch(state) {
    case '进行中': return 'background:#e6f7ff;color:#1890ff;';
    case '已完成': return 'background:#f6ffed;color:#52c41a;';
    case '已取消': return 'background:#fff1f0;color:#ff4d4f;';
    default: return 'background:#f5f5f5;color:#999;';
  }
}
function stateText(state) { return state || '未开始'; }

// ========== 项目编辑弹窗 ==========
function openProjListModal(id, data) {
  closeProjListModal();
  const overlay = document.createElement('div');
  overlay.id = 'projlist-modal-overlay';
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.4);z-index:1000;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:#fff;border-radius:8px;padding:20px;width:600px;max-height:85vh;overflow-y:auto;">
      <h3 style="margin:0 0 16px;font-size:15px;">${id ? '编辑项目' : '新增项目'}</h3>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><label style="font-size:12px;color:#666;">项目编码</label><input id="pl-projectCode" type="text" value="${data?.projectCode || ''}" style="width:100%;padding:4px;border:1px solid #ddd;box-sizing:border-box;"></div>
        <div><label style="font-size:12px;color:#666;">项目名称</label><input id="pl-projectName" type="text" value="${data?.projectName || ''}" style="width:100%;padding:4px;border:1px solid #ddd;box-sizing:border-box;"></div>
        <div><label style="font-size:12px;color:#666;">计划开始</label><input id="pl-start_date" type="date" value="${data?.start_date || ''}" style="width:100%;padding:4px;border:1px solid #ddd;box-sizing:border-box;"></div>
        <div><label style="font-size:12px;color:#666;">计划结束</label><input id="pl-end_date" type="date" value="${data?.end_date || ''}" style="width:100%;padding:4px;border:1px solid #ddd;box-sizing:border-box;"></div>
        <div><label style="font-size:12px;color:#666;">实际开始</label><input id="pl-act_start_date" type="date" value="${data?.act_start_date || ''}" style="width:100%;padding:4px;border:1px solid #ddd;box-sizing:border-box;"></div>
        <div><label style="font-size:12px;color:#666;">实际结束</label><input id="pl-act_end_date" type="date" value="${data?.act_end_date || ''}" style="width:100%;padding:4px;border:1px solid #ddd;box-sizing:border-box;"></div>
        <div><label style="font-size:12px;color:#666;">计划人天</label><input id="pl-manday" type="number" step="0.5" value="${data?.manday || ''}" style="width:100%;padding:4px;border:1px solid #ddd;box-sizing:border-box;"></div>
        <div><label style="font-size:12px;color:#666;">实际人天</label><input id="pl-act_manday" type="number" step="0.5" value="${data?.act_manday || ''}" style="width:100%;padding:4px;border:1px solid #ddd;box-sizing:border-box;"></div>
        <div style="grid-column:span 2;"><label style="font-size:12px;color:#666;">状态</label>
          <select id="pl-state" style="width:100%;padding:4px;border:1px solid #ddd;box-sizing:border-box;">
            <option value="">未开始</option>
            <option value="进行中" ${data?.state === '进行中' ? 'selected' : ''}>进行中</option>
            <option value="已完成" ${data?.state === '已完成' ? 'selected' : ''}>已完成</option>
            <option value="已取消" ${data?.state === '已取消' ? 'selected' : ''}>已取消</option>
          </select>
        </div>
      </div>
      ${id ? `
      <div style="margin-top:14px;padding-top:14px;border-top:1px solid #eee;">
        <div style="font-size:13px;font-weight:500;margin-bottom:8px;">👤 人员分配</div>
        <div id="proj-modal-staff-area" style="border:1px solid #ddd;padding:8px;max-height:150px;overflow-y:auto;">加载中...</div>
        <div style="font-size:13px;font-weight:500;margin-top:12px;margin-bottom:8px;">📋 任务分配</div>
        <div id="proj-modal-task-area" style="border:1px solid #ddd;padding:8px;max-height:150px;overflow-y:auto;">加载中...</div>
      </div>` : ''}
      <div style="text-align:right;margin-top:16px;display:flex;gap:8px;justify-content:flex-end;">
        <button onclick="closeProjListModal()" style="padding:4px 14px;border:1px solid #ddd;background:#fff;cursor:pointer;">取消</button>
        <button onclick="saveProjList(${id || 'null'})" style="padding:4px 14px;border:none;background:#1890ff;color:#fff;cursor:pointer;">确定</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  if (id && data) { renderProjModalStaffArea(data.projectCode); renderProjModalTaskArea(data.projectCode); }
}

async function renderProjModalStaffArea(projectCode) {
  const el = document.getElementById('proj-modal-staff-area'); if (!el) return;
  const db = await openDB();
  const staffList = await new Promise(r => db.transaction('staff').objectStore('staff').getAll().onsuccess = e => r(e.target.result || []));
  const assignedStaff = await new Promise(r => db.transaction('projstaff').objectStore('projstaff').getAll().onsuccess = e => r(e.target.result || []));
  const assignedCodes = assignedStaff.filter(s => s.projectCode === projectCode).map(s => s.staffCode);
  if (staffList.length === 0) { el.innerHTML = '<span style="color:#bbb;">暂无人员数据</span>'; return; }
  el.innerHTML = staffList.map(s => `<label style="display:inline-block;padding:3px 8px;cursor:pointer;"><input type="checkbox" class="modal-staff-cb" value="${s.code}" data-assigned="${assignedCodes.includes(s.code)}" ${assignedCodes.includes(s.code) ? 'checked' : ''} style="margin-right:4px;"><span style="font-size:12px;">${s.name}(${s.code})</span></label>`).join('');
}

async function renderProjModalTaskArea(projectCode) {
  const el = document.getElementById('proj-modal-task-area'); if (!el) return;
  const db = await openDB();
  const taskList = await new Promise(r => db.transaction('projtask').objectStore('projtask').getAll().onsuccess = e => r(e.target.result || []));
  const assignedTasks = await new Promise(r => db.transaction('projtaskdtl').objectStore('projtaskdtl').getAll().onsuccess = e => r(e.target.result || []));
  const assignedTaskIds = assignedTasks.filter(t => t.projectCode === projectCode).map(t => t.taskId);
  if (taskList.length === 0) { el.innerHTML = '<span style="color:#bbb;">暂无任务数据</span>'; return; }
  el.innerHTML = taskList.map(t => `<label style="display:inline-block;padding:3px 8px;cursor:pointer;"><input type="checkbox" class="modal-task-cb" value="${t.id}" data-monthly="${t.isMonthly}" data-assigned="${assignedTaskIds.includes(t.id)}" ${assignedTaskIds.includes(t.id) ? 'checked' : ''} style="margin-right:4px;"><span style="font-size:12px;">${t.name}(${t.code})${t.isMonthly ? ' <span style="color:#ff9800;">[月]</span>' : ''}</span></label>`).join('');
}

function closeProjListModal() { const m = document.getElementById('projlist-modal-overlay'); if (m) m.remove(); }

async function saveProjList(id) {
  const data = {
    projectCode: document.getElementById('pl-projectCode').value.trim(),
    projectName: document.getElementById('pl-projectName').value.trim(),
    start_date: document.getElementById('pl-start_date').value,
    end_date: document.getElementById('pl-end_date').value,
    act_start_date: document.getElementById('pl-act_start_date').value,
    act_end_date: document.getElementById('pl-act_end_date').value,
    manday: parseFloat(document.getElementById('pl-manday').value) || 0,
    act_manday: parseFloat(document.getElementById('pl-act_manday').value) || 0,
    state: document.getElementById('pl-state').value
  };
  if (!data.projectCode) return alert('请输入项目编码');
  if (!data.projectName) return alert('请输入项目名称');
  const db = await openDB();
  if (id) data.id = id;
  await new Promise(r => { const tx = db.transaction('projList', 'readwrite'); tx.objectStore('projList').put(data); tx.oncomplete = r; });
  if (id) { await saveProjModalStaff(data.projectCode); await saveProjModalTask(data.projectCode, data.act_start_date || data.start_date, data.act_end_date || data.end_date); }
  closeProjListModal(); loadProjListTable();
}

async function saveProjModalStaff(projectCode) {
  const cbs = document.querySelectorAll('.modal-staff-cb'); if (cbs.length === 0) return;
  const db = await openDB();
  const assignedStaff = await new Promise(r => db.transaction('projstaff').objectStore('projstaff').getAll().onsuccess = e => r(e.target.result || []));
  const assignedMap = {}; assignedStaff.filter(s => s.projectCode === projectCode).forEach(s => assignedMap[s.staffCode] = s);
  const allDtl = await new Promise(r => db.transaction('projstaffdtl').objectStore('projstaffdtl').getAll().onsuccess = e => r(e.target.result || []));
  const tx = db.transaction(['projstaff', 'projstaffdtl'], 'readwrite');
  const staffStore = tx.objectStore('projstaff'); const dtlStore = tx.objectStore('projstaffdtl');
  for (const cb of cbs) {
    const code = cb.value; const checked = cb.checked; const wasAssigned = cb.dataset.assigned === 'true';
    if (checked && !wasAssigned) { staffStore.add({ projectCode, staffCode: code, totalManday: 0, remark: '' }); }
    else if (!checked && wasAssigned) { const ps = assignedMap[code]; if (ps) { staffStore.delete(ps.id); allDtl.filter(d => d.projstaffId === ps.id).forEach(d => dtlStore.delete(d.id)); } }
  }
  await new Promise(r => { tx.oncomplete = r; });
}

async function saveProjModalTask(projectCode, actStart, actEnd) {
  const cbs = document.querySelectorAll('.modal-task-cb'); if (cbs.length === 0) return;
  const db = await openDB(); const months = getMonthRangeProj(actStart, actEnd);
  const assignedTasks = await new Promise(r => db.transaction('projtaskdtl').objectStore('projtaskdtl').getAll().onsuccess = e => r(e.target.result || []));
  const assignedOfProject = assignedTasks.filter(t => t.projectCode === projectCode);
  const tx = db.transaction('projtaskdtl', 'readwrite'); const store = tx.objectStore('projtaskdtl');
  for (const cb of cbs) {
    const taskId = parseInt(cb.value); const isMonthly = cb.dataset.monthly === '1'; const checked = cb.checked; const wasAssigned = cb.dataset.assigned === 'true';
    if (checked && !wasAssigned) { if (isMonthly && months.length > 0) { months.forEach(m => store.add({ projectCode, taskId, taskMonth: m, state: '未开始', remark: '' })); } else { store.add({ projectCode, taskId, taskMonth: '', state: '未开始', remark: '' }); } }
    else if (!checked && wasAssigned) { assignedOfProject.filter(d => d.taskId === taskId).forEach(d => store.delete(d.id)); }
  }
  await new Promise(r => { tx.oncomplete = r; });
}

function editProjList(id) { openDB().then(db => { db.transaction('projList').objectStore('projList').get(id).onsuccess = e => { const d = e.target.result; if (d) openProjListModal(d.id, d); }; }); }
async function removeProjList(id) { if (!confirm('确定删除该项目？')) return; const db = await openDB(); await new Promise(r => { const tx = db.transaction('projList', 'readwrite'); tx.objectStore('projList').delete(id); tx.oncomplete = r; }); loadProjListTable(); }

function showProjInfoPage() {
  renderProjInfoPage();
  document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
  const page = document.getElementById(PROJINFO_PAGE_ID);
  if (page) { page.style.display = 'block'; loadProjListTable(); }
}

// ========== 人员子表格（含统计行+实时累计比例） ==========
async function loadProjStaffSubTable(projectId, projectCode, subTr) {
  const db = await openDB();
  const projStaffList = await new Promise(r => db.transaction('projstaff').objectStore('projstaff').getAll().onsuccess = e => r(e.target.result || []));
  const staffOfProject = projStaffList.filter(s => s.projectCode === projectCode);
  if (staffOfProject.length === 0) { subTr.innerHTML = '<td colspan="11" style="padding:12px 0 12px 40px;border:none;color:#bbb;font-size:12px;">暂无人员</td>'; return; }
  const project = await new Promise(r => db.transaction('projList').objectStore('projList').get(projectId).onsuccess = e => r(e.target.result));
  const months = getMonthRangeProj(project.act_start_date || project.start_date || '', project.act_end_date || project.end_date || '');
  const staffMap = {}; (await new Promise(r => db.transaction('staff').objectStore('staff').getAll().onsuccess = e => r(e.target.result || []))).forEach(s => staffMap[s.code] = s.name);
  const staffDtlList = await new Promise(r => db.transaction('projstaffdtl').objectStore('projstaffdtl').getAll().onsuccess = e => r(e.target.result || []));

  // 总工数：项目级别的总人天（预计+实际）
  const totalManday = parseFloat(project.manday) || 0;
  const totalActManday = parseFloat(project.act_manday) || 0;

  let html = `<td colspan="11" style="padding:0;border:none;background:#fafafa;"><div style="margin-left:40px;margin-right:10px;padding:8px 0;"><div style="font-size:12px;color:#666;margin-bottom:6px;font-weight:500;">👤 项目人员安排</div><div style="display:inline-block;"><table id="staff-table-${projectId}" style="border-collapse:collapse;font-size:12px;width:auto;"><colgroup><col style="width:160px;"><col style="width:60px;">${months.map(() => '<col style="width:100px;">').join('')}</colgroup><thead><tr style="background:#f0f0f0;"><th style="border:1px solid #ddd;padding:5px;text-align:left;">人员</th><th style="border:1px solid #ddd;padding:5px;text-align:center;">总工数</th>`;
  months.forEach(m => { html += `<th style="border:1px solid #ddd;padding:5px;text-align:center;">${m}<br><span style="font-size:10px;color:#999;">计/实</span></th>`; });
  html += `</tr></thead><tbody>`;

  for (const ps of staffOfProject) {
    const dtlOfStaff = staffDtlList.filter(d => d.projstaffId === ps.id);
    html += `<tr data-staff-id="${ps.id}"><td style="border:1px solid #ddd;padding:5px;white-space:nowrap;">${staffMap[ps.staffCode] || ps.staffCode} (${ps.staffCode})</td><td style="border:1px solid #ddd;padding:5px;text-align:center;font-size:12px;">${ps.totalManday || 0}</td>`;
    months.forEach((m, mi) => {
      const dtl = dtlOfStaff.find(d => d.yearMonth === m);
      const planDays = dtl ? (parseFloat(dtl.planDays) || 0) : 0;
      const actDays = dtl ? (parseFloat(dtl.actDays) || 0) : 0;
      html += `<td style="border:1px solid #ddd;padding:3px;text-align:center;" data-month-idx="${mi}">
        <input data-field="planDays" data-projstaff-id="${ps.id}" data-month="${m}" data-month-idx="${mi}" value="${planDays}" style="width:35px;padding:1px;border:1px solid #ddd;text-align:center;font-size:13px;" onblur="updateProjStaffDtl(${ps.id}, '${m}', 'planDays', this.value)" oninput="recalcStaffSummary(${projectId}, ${totalManday}, ${totalActManday})">
        <span style="color:#ccc;font-size:10px;">/</span>
        <input data-field="actDays" data-projstaff-id="${ps.id}" data-month="${m}" data-month-idx="${mi}" value="${actDays}" style="width:35px;padding:1px;border:1px solid #ddd;text-align:center;font-size:13px;" onblur="updateProjStaffDtl(${ps.id}, '${m}', 'actDays', this.value)" oninput="recalcStaffSummary(${projectId}, ${totalManday}, ${totalActManday})">
      </td>`;
    });
    html += `</tr>`;
  }

  // ===== 统计行 =====
  html += `<tr id="staff-summary-${projectId}" style="background:#e8f4ff;font-weight:500;">`;
  html += `<td style="border:1px solid #ddd;padding:5px;">📊 合计</td><td style="border:1px solid #ddd;padding:5px;text-align:center;font-size:13px;">${totalActManday}</td>`;
  months.forEach((m, mi) => {
    html += `<td id="staff-summary-cell-${projectId}-${mi}" style="border:1px solid #ddd;padding:3px;text-align:center;font-size:11px;line-height:1.4;">-</td>`;
  });
  html += `</tr>`;
  html += `</tbody></table></div></div></td>`;
  subTr.innerHTML = html;

  // 首次渲染后计算一次
  recalcStaffSummary(projectId, totalManday, totalActManday);
}

// 实时重新计算统计行
function recalcStaffSummary(projectId, totalManday, totalActManday) {
  const table = document.getElementById(`staff-table-${projectId}`);
  if (!table) return;
  const monthCells = table.querySelectorAll('tbody tr[data-staff-id] td[data-month-idx]');
  if (monthCells.length === 0) return;

  // 统计每月所有人员的plan/act之和
  const monthCount = table.querySelectorAll('thead th').length - 2; // 减去"人员"和"总工数"两列
  const monthlyPlan = []; const monthlyAct = [];
  for (let i = 0; i < monthCount; i++) { monthlyPlan.push(0); monthlyAct.push(0); }

  // 遍历每个人每行的input
  const rows = table.querySelectorAll('tbody tr[data-staff-id]');
  rows.forEach(row => {
    const inputs = row.querySelectorAll('input[data-month-idx]');
    inputs.forEach(input => {
      const mi = parseInt(input.dataset.monthIdx);
      const val = parseFloat(input.value) || 0;
      if (input.dataset.field === 'planDays') monthlyPlan[mi] += val;
      else monthlyAct[mi] += val;
    });
  });

  // 更新统计行
  let cumPlan = 0, cumAct = 0;
  for (let mi = 0; mi < monthCount; mi++) {
    cumPlan += monthlyPlan[mi];
    cumAct += monthlyAct[mi];
    const planRatio = totalManday > 0 ? (cumPlan / totalActManday * 100).toFixed(1) : '0.0';
    const actRatio = totalActManday > 0 ? (cumAct / totalActManday * 100).toFixed(1) : '0.0';
    const cell = document.getElementById(`staff-summary-cell-${projectId}-${mi}`);
    if (cell) {
      cell.innerHTML = `<span style="color:#1890ff;font-size:13px;">${planRatio}%</span>/<span style="color:#52c41a;font-size:13px;">${actRatio}%</span>`;
    }
  }
}
function getMonthRangeProj(startDate, endDate) {
  if (!startDate || !endDate) return [];
  const months = []; const start = new Date(startDate.replace(/-/g, '/')); const end = new Date(endDate.replace(/-/g, '/'));
  let current = new Date(start.getFullYear(), start.getMonth(), 1);
  while (current <= end) { months.push(`${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}`); current.setMonth(current.getMonth() + 1); }
  return months;
}

async function updateProjStaffField(id, field, value) {
  const db = await openDB(); const store = db.transaction('projstaff', 'readwrite').objectStore('projstaff');
  const data = await new Promise(r => store.get(id).onsuccess = e => r(e.target.result));
  if (!data) return; data[field] = field === 'totalManday' ? (parseFloat(value) || 0) : value; store.put(data);
}
async function updateProjStaffDtl(projstaffId, yearMonth, field, value) {
  const db = await openDB(); const store = db.transaction('projstaffdtl', 'readwrite').objectStore('projstaffdtl');
  const all = await new Promise(r => store.getAll().onsuccess = e => r(e.target.result || []));
  let dtl = all.find(d => d.projstaffId === projstaffId && d.yearMonth === yearMonth);
  if (!dtl) { dtl = { projstaffId, yearMonth, planDays: 0, actDays: 0, remark: '' }; }
  dtl[field] = parseFloat(value) || 0; store.put(dtl);
}

// ========== 任务子表格 ==========
async function loadProjTaskSubTable(projectId, projectCode, subTr) {
  const db = await openDB();
  const taskDtlList = await new Promise(r => db.transaction('projtaskdtl').objectStore('projtaskdtl').getAll().onsuccess = e => r(e.target.result || []));
  const dtlOfProject = taskDtlList.filter(t => t.projectCode === projectCode);
  if (dtlOfProject.length === 0) { subTr.innerHTML = '<td colspan="11" style="padding:12px 0 12px 40px;border:none;color:#bbb;font-size:12px;">暂无任务</td>'; return; }
  const taskMap = {}; (await new Promise(r => db.transaction('projtask').objectStore('projtask').getAll().onsuccess = e => r(e.target.result || []))).forEach(t => taskMap[t.id] = { name: t.name, code: t.code, isMonthly: t.isMonthly });
  const project = await new Promise(r => db.transaction('projList').objectStore('projList').get(projectId).onsuccess = e => r(e.target.result));
  const months = getMonthRangeProj(project.act_start_date || project.start_date || '', project.act_end_date || project.end_date || '');
  const nonMonthly = dtlOfProject.filter(d => !taskMap[d.taskId]?.isMonthly);
  const monthly = dtlOfProject.filter(d => taskMap[d.taskId]?.isMonthly);
  const monthlyByTask = {}; monthly.forEach(d => { if (!monthlyByTask[d.taskId]) monthlyByTask[d.taskId] = []; monthlyByTask[d.taskId].push(d); });
  let html = `<td colspan="11" style="padding:0;border:none;background:#fafafa;"><div style="margin-left:40px;margin-right:10px;padding:8px 0;"><div style="font-size:12px;color:#666;margin-bottom:6px;font-weight:500;">📋 项目任务安排</div><div style="display:inline-block;"><table style="border-collapse:collapse;font-size:12px;text-align:center;width:auto;"><thead><tr style="background:#f0f0f0;">`;
  nonMonthly.forEach(d => { const task = taskMap[d.taskId] || {}; html += `<th rowspan="2" style="border:1px solid #ddd;padding:8px;min-width:80px;vertical-align:middle;">${task.name} <span style="font-size:10px;color:#999;">${task.code}</span></th>`; });
  Object.keys(monthlyByTask).forEach(taskId => { const task = taskMap[taskId] || {}; html += `<th colspan="${months.length}" style="border:1px solid #ddd;padding:6px;background:#fff7e6;">${task.name} <span style="font-size:10px;color:#999;">${task.code}</span></th>`; });
  html += `</tr><tr style="background:#fafafa;">`;
  months.forEach(m => { html += `<th style="border:1px solid #ddd;padding:6px 10px;font-size:11px;">${m}</th>`; });
  html += `</tr></thead><tbody><tr>`;
  nonMonthly.forEach(d => { const checked = d.state === '已完成' ? 'checked' : ''; html += `<td style="border:1px solid #ddd;padding:8px;"><input type="checkbox" data-id="${d.id}" ${checked} onchange="updateProjTaskDtlState(${d.id}, this.checked)" style="cursor:pointer;transform:scale(1.1);"></td>`; });
  Object.keys(monthlyByTask).forEach(taskId => {
    const dtlList = monthlyByTask[taskId].sort((a, b) => (a.taskMonth || '').localeCompare(b.taskMonth || ''));
    months.forEach(m => { const dtl = dtlList.find(d => d.taskMonth === m); if (dtl) { const checked = dtl.state === '已完成' ? 'checked' : ''; html += `<td style="border:1px solid #ddd;padding:8px;background:#fffdf7;"><input type="checkbox" data-id="${dtl.id}" ${checked} onchange="updateProjTaskDtlState(${dtl.id}, this.checked)" style="cursor:pointer;transform:scale(1.1);"></td>`; } else { html += `<td style="border:1px solid #ddd;padding:8px;color:#eee;">-</td>`; } });
  });
  html += `</tr></tbody></table></div></div></td>`;
  subTr.innerHTML = html;
}

async function updateProjTaskDtlState(id, checked) {
  const db = await openDB(); const store = db.transaction('projtaskdtl', 'readwrite').objectStore('projtaskdtl');
  const data = await new Promise(r => store.get(id).onsuccess = e => r(e.target.result));
  if (!data) return; data.state = checked ? '已完成' : '未开始'; store.put(data);
}

async function toggleProjTaskSubTable(projectId, projectCode) {
  if (_expandedProjectId === projectId) { removeSubRowsByProjectId(projectId); _expandedProjectId = null; return; }
  if (_expandedProjectId !== null) removeSubRowsByProjectId(_expandedProjectId);
  const tr = document.querySelector(`#projlist-tbody tr[data-id="${projectId}"]`); if (!tr) return;
  let insertAfter = tr; const nextTr = tr.nextElementSibling;
  if (nextTr && nextTr.classList.contains('projstaff-sub-row')) insertAfter = nextTr;
  const subTr = document.createElement('tr'); subTr.className = 'projtask-sub-row';
  subTr.innerHTML = '<td colspan="11" style="padding:0;border:none;"><div style="text-align:center;color:#bbb;padding:12px;">加载中...</div></td>';
  insertAfter.after(subTr); await loadProjTaskSubTable(projectId, projectCode, subTr);
  _expandedProjectId = projectId;
}