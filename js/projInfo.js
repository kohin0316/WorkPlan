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
  if (modal) {
    document.body.insertBefore(page, modal);
  } else {
    document.body.appendChild(page);
  }
  loadProjListTable();
}

async function loadProjListTable() {
  const tbody = document.getElementById('projlist-tbody');
  if (!tbody) return;
  const db = await openDB();
  const list = await new Promise(resolve => {
    db.transaction('projList').objectStore('projList').getAll().onsuccess = e => resolve(e.target.result || []);
  });
  list.sort((a, b) => b.id - a.id);
  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="11" style="text-align:center;color:#bbb;padding:12px;">暂无项目数据</td></tr>';
    return;
  }
  tbody.innerHTML = list.map(d => `
    <tr data-id="${d.id}">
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
        <button onclick="editProjList(${d.id})" style="padding:2px 8px;cursor:pointer;">编辑</button>
        <button onclick="openProjStaffModal(${d.id})" style="padding:2px 8px;cursor:pointer;color:#1890ff;">添加人员</button>
        <button onclick="openProjTaskModal(${d.id})" style="padding:2px 8px;cursor:pointer;color:#52c41a;">添加任务</button>
        <button onclick="removeProjList(${d.id})" style="padding:2px 8px;cursor:pointer;color:#ff4d4f;">删除</button>
        <button onclick="toggleProjStaffSubTable(${d.id}, '${d.projectCode || ''}')" style="padding:2px 8px;cursor:pointer;color:#999;" title="人员明细">👤</button>
        <button onclick="toggleProjTaskSubTable(${d.id}, '${d.projectCode || ''}')" style="padding:2px 8px;cursor:pointer;color:#999;" title="任务明细">📋</button>
      </td>
    </tr>
  `).join('');
}

async function toggleProjStaffSubTable(projectId, projectCode) {
  const tr = document.querySelector(`#projlist-tbody tr[data-id="${projectId}"]`);
  if (!tr) return;
  const nextTr = tr.nextElementSibling;
  if (nextTr && nextTr.classList.contains('projstaff-sub-row')) {
    nextTr.remove();
    return;
  }
  let insertAfter = tr;
  if (nextTr && nextTr.classList.contains('projtask-sub-row')) {
    insertAfter = nextTr;
  }
  const subTr = document.createElement('tr');
  subTr.className = 'projstaff-sub-row';
  subTr.innerHTML = '<td colspan="11" style="padding:0;border:none;"><div style="text-align:center;color:#bbb;padding:12px;">加载中...</div></td>';
  insertAfter.after(subTr);
  await loadProjStaffSubTable(projectId, projectCode, subTr);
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

function openProjListModal(id, data) {
  closeProjListModal();
  const overlay = document.createElement('div');
  overlay.id = 'projlist-modal-overlay';
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.4);z-index:1000;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:#fff;border-radius:8px;padding:20px;width:480px;max-height:80vh;overflow-y:auto;">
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
      <div style="text-align:right;margin-top:16px;display:flex;gap:8px;justify-content:flex-end;">
        <button onclick="closeProjListModal()" style="padding:4px 14px;border:1px solid #ddd;background:#fff;cursor:pointer;">取消</button>
        <button onclick="saveProjList(${id || 'null'})" style="padding:4px 14px;border:none;background:#1890ff;color:#fff;cursor:pointer;">确定</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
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
  closeProjListModal();
  loadProjListTable();
}

function editProjList(id) {
  const db = openDB().then(db => {
    db.transaction('projList').objectStore('projList').get(id).onsuccess = e => {
      const d = e.target.result; if (d) openProjListModal(d.id, d);
    };
  });
}

async function removeProjList(id) {
  if (!confirm('确定删除该项目？')) return;
  const db = await openDB();
  await new Promise(r => { const tx = db.transaction('projList', 'readwrite'); tx.objectStore('projList').delete(id); tx.oncomplete = r; });
  loadProjListTable();
}

function showProjInfoPage() {
  renderProjInfoPage();
  document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
  const page = document.getElementById(PROJINFO_PAGE_ID);
  if (page) {
    page.style.display = 'block';
    loadProjListTable();
  }
}

// ========== 添加人员弹窗（只读展示，不可编辑子表格） ==========
async function openProjStaffModal(projectId) {
  closeProjStaffModal();
  const db = await openDB();
  const project = await new Promise(resolve => { db.transaction('projList').objectStore('projList').get(projectId).onsuccess = e => resolve(e.target.result); });
  const staffList = await new Promise(resolve => { db.transaction('staff').objectStore('staff').getAll().onsuccess = e => resolve(e.target.result || []); });
  const assignedStaff = await new Promise(resolve => { db.transaction('projstaff').objectStore('projstaff').getAll().onsuccess = e => resolve(e.target.result || []); });
  const assignedCodes = assignedStaff.filter(s => s.projectCode === project.projectCode).map(s => s.staffCode);

  const overlay = document.createElement('div');
  overlay.id = 'projstaff-modal-overlay';
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.4);z-index:1000;display:flex;align-items:center;justify-content:center;';
  
  let html = `
    <div style="background:#fff;border-radius:8px;padding:20px;width:500px;max-height:80vh;overflow-y:auto;">
      <h3 style="margin:0 0 12px;font-size:15px;">添加人员 - ${project.projectName || project.projectCode}</h3>
      <div style="font-size:12px;color:#666;margin-bottom:10px;">勾选要添加/移除的人员（已分配的取消勾选即可移除）：</div>
      <div style="max-height:300px;overflow-y:auto;border:1px solid #ddd;padding:8px;">
  `;
  
  if (staffList.length === 0) {
    html += '<div style="color:#bbb;text-align:center;padding:12px;">暂无人员数据</div>';
  } else {
    staffList.forEach(s => {
      const checked = assignedCodes.includes(s.code) ? 'checked' : '';
      // 不再 disabled，已分配的也可以取消勾选
      html += `
        <label style="display:block;padding:4px 0;cursor:pointer;">
          <input type="checkbox" class="projstaff-checkbox" value="${s.code}" data-assigned="${assignedCodes.includes(s.code)}" ${checked} style="margin-right:6px;">
          <span style="font-size:13px;">${s.name} (${s.code})</span>
          ${assignedCodes.includes(s.code) ? '<span style="font-size:11px;color:#52c41a;margin-left:4px;">已分配</span>' : ''}
        </label>
      `;
    });
  }
  
  html += `
      </div>
      <div style="text-align:right;margin-top:16px;display:flex;gap:8px;justify-content:flex-end;">
        <button onclick="closeProjStaffModal()" style="padding:4px 14px;border:1px solid #ddd;background:#fff;cursor:pointer;">取消</button>
        <button onclick="saveProjStaff(${project.id}, '${project.projectCode}')" style="padding:4px 14px;border:none;background:#1890ff;color:#fff;cursor:pointer;">保存</button>
      </div>
    </div>
  `;
  overlay.innerHTML = html;
  document.body.appendChild(overlay);
}

function closeProjStaffModal() { const m = document.getElementById('projstaff-modal-overlay'); if (m) m.remove(); }

// ========== 保存项目人员（支持新增和移除，单事务） ==========
async function saveProjStaff(projectId, projectCode) {
  const allCheckboxes = document.querySelectorAll('.projstaff-checkbox');
  
  // 所有读取操作先完成
  const db = await openDB();
  const assignedStaff = await new Promise(resolve => db.transaction('projstaff').objectStore('projstaff').getAll().onsuccess = e => resolve(e.target.result || []));
  const assignedMap = {};
  assignedStaff.filter(s => s.projectCode === projectCode).forEach(s => assignedMap[s.staffCode] = s);
  const allDtl = await new Promise(resolve => db.transaction('projstaffdtl').objectStore('projstaffdtl').getAll().onsuccess = e => resolve(e.target.result || []));
  
  // 开启写事务，所有写操作同步发起
  const tx = db.transaction(['projstaff', 'projstaffdtl'], 'readwrite');
  const staffStore = tx.objectStore('projstaff');
  const dtlStore = tx.objectStore('projstaffdtl');
  
  for (const cb of allCheckboxes) {
    const staffCode = cb.value;
    const isChecked = cb.checked;
    const wasAssigned = cb.dataset.assigned === 'true';
    
    if (isChecked && !wasAssigned) {
      staffStore.add({ projectCode: projectCode, staffCode: staffCode, totalManday: 0, remark: '' });
    } else if (!isChecked && wasAssigned) {
      const ps = assignedMap[staffCode];
      if (ps) {
        staffStore.delete(ps.id);
        allDtl.filter(d => d.projstaffId === ps.id).forEach(d => dtlStore.delete(d.id));
      }
    }
  }
  
  // 事务完成回调
  tx.oncomplete = () => {
    closeProjStaffModal();
    loadProjListTable();
  };
  tx.onerror = () => {
    console.error('保存失败:', tx.error);
    alert('保存失败，请重试');
  };
}

// ========== 加载人员子表格（恢复可编辑，无操作列） ==========
async function loadProjStaffSubTable(projectId, projectCode, subTr) {
  const db = await openDB();
  const projStaffList = await new Promise(resolve => {
    db.transaction('projstaff').objectStore('projstaff').getAll().onsuccess = e => resolve(e.target.result || []);
  });
  const staffOfProject = projStaffList.filter(s => s.projectCode === projectCode);
  
  if (staffOfProject.length === 0) {
    subTr.innerHTML = '<td colspan="11" style="padding:12px 0 12px 40px;border:none;color:#bbb;font-size:12px;">暂无人员</td>';
    return;
  }
  
  const project = await new Promise(resolve => { db.transaction('projList').objectStore('projList').get(projectId).onsuccess = e => resolve(e.target.result); });
  const actStart = project.act_start_date || project.start_date || '';
  const actEnd = project.act_end_date || project.end_date || '';
  const months = getMonthRange(actStart, actEnd);
  
  const staffMap = {};
  const staffList = await new Promise(resolve => { db.transaction('staff').objectStore('staff').getAll().onsuccess = e => resolve(e.target.result || []); });
  staffList.forEach(s => staffMap[s.code] = s.name);
  
  const staffDtlList = await new Promise(resolve => {
    db.transaction('projstaffdtl').objectStore('projstaffdtl').getAll().onsuccess = e => resolve(e.target.result || []);
  });
  
  let html = `<td colspan="11" style="padding:0;border:none;background:#fafafa;">
    <div style="margin-left:40px;margin-right:10px;padding:8px 0;">
      <div style="font-size:12px;color:#666;margin-bottom:6px;font-weight:500;">👤 项目人员安排</div>
      <div style="display:inline-block;">
      <table style="border-collapse:collapse;font-size:12px;width:auto;">
        <colgroup>
          <col style="width:160px;">
          <col style="width:60px;">
          ${months.map(() => '<col style="width:90px;">').join('')}
        </colgroup>
        <thead><tr style="background:#f0f0f0;">
          <th style="border:1px solid #ddd;padding:5px;text-align:left;">人员</th>
          <th style="border:1px solid #ddd;padding:5px;text-align:center;">总工数</th>`;
  months.forEach(m => { html += `<th style="border:1px solid #ddd;padding:5px;text-align:center;">${m}<br><span style="font-size:10px;color:#999;">计/实</span></th>`; });
  html += `</tr></thead><tbody>`;
  
  for (const ps of staffOfProject) {
    const dtlOfStaff = staffDtlList.filter(d => d.projstaffId === ps.id);
    html += `<tr>
      <td style="border:1px solid #ddd;padding:5px;white-space:nowrap;">${staffMap[ps.staffCode] || ps.staffCode} (${ps.staffCode})</td>
      <td style="border:1px solid #ddd;padding:5px;text-align:center;"><input data-field="totalManday" data-id="${ps.id}" value="${ps.totalManday || 0}" style="width:45px;padding:2px;border:1px solid #ddd;text-align:center;font-size:13px;" onblur="updateProjStaffField(${ps.id}, 'totalManday', this.value)"></td>`;
    
    months.forEach(m => {
      const dtl = dtlOfStaff.find(d => d.yearMonth === m);
      const planDays = dtl ? (dtl.planDays || 0) : 0;
      const actDays = dtl ? (dtl.actDays || 0) : 0;
      html += `<td style="border:1px solid #ddd;padding:3px;text-align:center;">
        <input data-field="planDays" data-projstaff-id="${ps.id}" data-month="${m}" value="${planDays}" style="width:35px;padding:1px;border:1px solid #ddd;text-align:center;font-size:13px;" onblur="updateProjStaffDtl(${ps.id}, '${m}', 'planDays', this.value)">
        <span style="color:#ccc;font-size:10px;">/</span>
        <input data-field="actDays" data-projstaff-id="${ps.id}" data-month="${m}" value="${actDays}" style="width:35px;padding:1px;border:1px solid #ddd;text-align:center;font-size:13px;" onblur="updateProjStaffDtl(${ps.id}, '${m}', 'actDays', this.value)">
      </td>`;
    });
    
    html += `</tr>`;
  }
  
  html += `</table></div></div></td>`;
  subTr.innerHTML = html;
}

function getMonthRange(startDate, endDate) {
  if (!startDate || !endDate) return [];
  const months = [];
  const start = new Date(startDate.replace(/-/g, '/'));
  const end = new Date(endDate.replace(/-/g, '/'));
  let current = new Date(start.getFullYear(), start.getMonth(), 1);
  while (current <= end) {
    months.push(`${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}`);
    current.setMonth(current.getMonth() + 1);
  }
  return months;
}

async function updateProjStaffField(id, field, value) {
  const db = await openDB();
  const store = db.transaction('projstaff', 'readwrite').objectStore('projstaff');
  const data = await new Promise(resolve => { store.get(id).onsuccess = e => resolve(e.target.result); });
  if (!data) return;
  data[field] = field === 'totalManday' ? (parseFloat(value) || 0) : value;
  store.put(data);
}

async function updateProjStaffDtl(projstaffId, yearMonth, field, value) {
  const db = await openDB();
  const store = db.transaction('projstaffdtl', 'readwrite').objectStore('projstaffdtl');
  const all = await new Promise(resolve => { store.getAll().onsuccess = e => resolve(e.target.result || []); });
  let dtl = all.find(d => d.projstaffId === projstaffId && d.yearMonth === yearMonth);
  if (!dtl) {
    dtl = { projstaffId: projstaffId, yearMonth: yearMonth, planDays: 0, actDays: 0, remark: '' };
  }
  dtl[field] = parseFloat(value) || 0;
  store.put(dtl);
}

async function removeProjStaff(id, projectCode) {
  if (!confirm('确定移除该人员？')) return;
  const db = await openDB();
  const tx = db.transaction(['projstaff', 'projstaffdtl'], 'readwrite');
  tx.objectStore('projstaff').delete(id);
  const dtlList = await new Promise(resolve => { tx.objectStore('projstaffdtl').getAll().onsuccess = e => resolve(e.target.result || []); });
  dtlList.filter(d => d.projstaffId === id).forEach(d => tx.objectStore('projstaffdtl').delete(d.id));
  tx.oncomplete = () => loadProjListTable();
}

// ========== 添加任务弹窗 ==========
async function openProjTaskModal(projectId) {
  closeProjTaskModal();
  const db = await openDB();
  const project = await new Promise(resolve => { db.transaction('projList').objectStore('projList').get(projectId).onsuccess = e => resolve(e.target.result); });
  const taskList = await new Promise(resolve => { db.transaction('projtask').objectStore('projtask').getAll().onsuccess = e => resolve(e.target.result || []); });
  const assignedTasks = await new Promise(resolve => { db.transaction('projtaskdtl').objectStore('projtaskdtl').getAll().onsuccess = e => resolve(e.target.result || []); });
  const assignedTaskIds = assignedTasks.filter(t => t.projectCode === project.projectCode).map(t => t.taskId);

  const overlay = document.createElement('div');
  overlay.id = 'projtask-modal-overlay';
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.4);z-index:1000;display:flex;align-items:center;justify-content:center;';
  
  let html = `
    <div style="background:#fff;border-radius:8px;padding:20px;width:500px;max-height:80vh;overflow-y:auto;">
      <h3 style="margin:0 0 12px;font-size:15px;">添加任务 - ${project.projectName || project.projectCode}</h3>
      <div style="font-size:12px;color:#666;margin-bottom:10px;">勾选要添加到项目的任务：</div>
      <div style="max-height:300px;overflow-y:auto;border:1px solid #ddd;padding:8px;">
  `;
  
  if (taskList.length === 0) {
    html += '<div style="color:#bbb;text-align:center;padding:12px;">暂无任务数据</div>';
  } else {
    taskList.forEach(t => {
      const checked = assignedTaskIds.includes(t.id) ? 'checked' : '';
      const disabled = assignedTaskIds.includes(t.id) ? 'disabled' : '';
      const monthlyTag = t.isMonthly ? ' <span style="color:#ff9800;font-size:11px;">[月度]</span>' : '';
      html += `
        <label style="display:block;padding:4px 0;cursor:pointer;">
          <input type="checkbox" class="projtask-checkbox" value="${t.id}" data-monthly="${t.isMonthly}" ${checked} ${disabled} style="margin-right:6px;">
          <span style="font-size:13px;">${t.name} (${t.code})${monthlyTag}</span>
        </label>
      `;
    });
  }
  
  html += `
      </div>
      <div style="text-align:right;margin-top:16px;display:flex;gap:8px;justify-content:flex-end;">
        <button onclick="closeProjTaskModal()" style="padding:4px 14px;border:1px solid #ddd;background:#fff;cursor:pointer;">取消</button>
        <button onclick="saveProjTask(${project.id}, '${project.projectCode}')" style="padding:4px 14px;border:none;background:#52c41a;color:#fff;cursor:pointer;">保存</button>
      </div>
    </div>
  `;
  overlay.innerHTML = html;
  document.body.appendChild(overlay);
}

function closeProjTaskModal() { const m = document.getElementById('projtask-modal-overlay'); if (m) m.remove(); }

async function saveProjTask(projectId, projectCode) {
  const checkboxes = document.querySelectorAll('.projtask-checkbox:checked:not([disabled])');
  if (checkboxes.length === 0) { alert('请至少选择一个任务'); return; }
  
  const db = await openDB();
  const project = await new Promise(resolve => { db.transaction('projList').objectStore('projList').get(projectId).onsuccess = e => resolve(e.target.result); });
  const actStart = project.act_start_date || project.start_date || '';
  const actEnd = project.act_end_date || project.end_date || '';
  const months = getMonthRange(actStart, actEnd);
  
  const tx = db.transaction('projtaskdtl', 'readwrite');
  const store = tx.objectStore('projtaskdtl');
  
  for (const cb of checkboxes) {
    const taskId = parseInt(cb.value);
    const isMonthly = cb.dataset.monthly === '1';
    if (isMonthly && months.length > 0) {
      months.forEach(m => {
        store.add({ projectCode: projectCode, taskId: taskId, taskMonth: m, state: '未开始', remark: '' });
      });
    } else {
      store.add({ projectCode: projectCode, taskId: taskId, taskMonth: '', state: '未开始', remark: '' });
    }
  }
  tx.oncomplete = () => {
    closeProjTaskModal();
    loadProjListTable();
  };
}

// ========== 加载任务子表格（纯展示checkbox，无操作列） ==========
async function loadProjTaskSubTable(projectId, projectCode, subTr) {
  const db = await openDB();
  const taskDtlList = await new Promise(resolve => { db.transaction('projtaskdtl').objectStore('projtaskdtl').getAll().onsuccess = e => resolve(e.target.result || []); });
  const dtlOfProject = taskDtlList.filter(t => t.projectCode === projectCode);
  
  if (dtlOfProject.length === 0) {
    subTr.innerHTML = '<td colspan="11" style="padding:12px 0 12px 40px;border:none;color:#bbb;font-size:12px;">暂无任务</td>';
    return;
  }
  
  const taskMap = {};
  const taskList = await new Promise(resolve => { db.transaction('projtask').objectStore('projtask').getAll().onsuccess = e => resolve(e.target.result || []); });
  taskList.forEach(t => taskMap[t.id] = { name: t.name, code: t.code, isMonthly: t.isMonthly });
  
  const project = await new Promise(resolve => { db.transaction('projList').objectStore('projList').get(projectId).onsuccess = e => resolve(e.target.result); });
  const actStart = project.act_start_date || project.start_date || '';
  const actEnd = project.act_end_date || project.end_date || '';
  const months = getMonthRange(actStart, actEnd);
  
  const nonMonthly = dtlOfProject.filter(d => !taskMap[d.taskId]?.isMonthly);
  const monthly = dtlOfProject.filter(d => taskMap[d.taskId]?.isMonthly);
  
  const monthlyByTask = {};
  monthly.forEach(d => {
    if (!monthlyByTask[d.taskId]) monthlyByTask[d.taskId] = [];
    monthlyByTask[d.taskId].push(d);
  });
  
  let html = `<td colspan="11" style="padding:0;border:none;background:#fafafa;">
    <div style="margin-left:40px;margin-right:10px;padding:8px 0;">
      <div style="font-size:12px;color:#666;margin-bottom:6px;font-weight:500;">📋 项目任务安排</div>
      <div style="display:inline-block;">
      <table style="border-collapse:collapse;font-size:12px;text-align:center;width:auto;">
        <thead>
          <tr style="background:#f0f0f0;">
  `;
  
  nonMonthly.forEach(d => {
    const task = taskMap[d.taskId] || {};
    html += `<th rowspan="2" style="border:1px solid #ddd;padding:8px;min-width:80px;vertical-align:middle;">${task.name} <span style="font-size:10px;color:#999;">${task.code}</span></th>`;
  });
  Object.keys(monthlyByTask).forEach(taskId => {
    const task = taskMap[taskId] || {};
    html += `<th colspan="${months.length}" style="border:1px solid #ddd;padding:6px;background:#fff7e6;">${task.name} <span style="font-size:10px;color:#999;">${task.code}</span></th>`;
  });
  
  html += `</tr><tr style="background:#fafafa;">`;
  months.forEach(m => {
    html += `<th style="border:1px solid #ddd;padding:6px 10px;font-size:11px;">${m}</th>`;
  });
  
  html += `</tr></thead><tbody><tr>`;
  
  nonMonthly.forEach(d => {
    const checked = d.state === '已完成' ? 'checked' : '';
    html += `<td style="border:1px solid #ddd;padding:8px;">
      <input type="checkbox" data-id="${d.id}" ${checked} onchange="updateProjTaskDtlState(${d.id}, this.checked)" style="cursor:pointer;transform:scale(1.1);">
    </td>`;
  });
  Object.keys(monthlyByTask).forEach(taskId => {
    const dtlList = monthlyByTask[taskId].sort((a, b) => (a.taskMonth || '').localeCompare(b.taskMonth || ''));
    months.forEach(m => {
      const dtl = dtlList.find(d => d.taskMonth === m);
      if (dtl) {
        const checked = dtl.state === '已完成' ? 'checked' : '';
        html += `<td style="border:1px solid #ddd;padding:8px;background:#fffdf7;">
          <input type="checkbox" data-id="${dtl.id}" ${checked} onchange="updateProjTaskDtlState(${dtl.id}, this.checked)" style="cursor:pointer;transform:scale(1.1);">
        </td>`;
      } else {
        html += `<td style="border:1px solid #ddd;padding:8px;color:#eee;">-</td>`;
      }
    });
  });
  
  html += `</tr></tbody></table></div></div></td>`;
  subTr.innerHTML = html;
}

async function updateProjTaskDtlState(id, checked) {
  const db = await openDB();
  const store = db.transaction('projtaskdtl', 'readwrite').objectStore('projtaskdtl');
  const data = await new Promise(resolve => { store.get(id).onsuccess = e => resolve(e.target.result); });
  if (!data) return;
  data.state = checked ? '已完成' : '未开始';
  store.put(data);
}

async function removeProjTaskDtl(taskId, projectCode) {
  if (!confirm('确定移除该任务？')) return;
  const db = await openDB();
  const store = db.transaction('projtaskdtl', 'readwrite').objectStore('projtaskdtl');
  const all = await new Promise(resolve => { store.getAll().onsuccess = e => resolve(e.target.result || []); });
  all.filter(d => d.taskId == taskId && d.projectCode === projectCode).forEach(d => store.delete(d.id));
  setTimeout(() => loadProjListTable(), 300);
}

async function toggleProjTaskSubTable(projectId, projectCode) {
  const tr = document.querySelector(`#projlist-tbody tr[data-id="${projectId}"]`);
  if (!tr) return;
  const nextTr = tr.nextElementSibling;
  if (nextTr && nextTr.classList.contains('projtask-sub-row')) {
    nextTr.remove();
    return;
  }
  let insertAfter = tr;
  if (nextTr && nextTr.classList.contains('projstaff-sub-row')) {
    insertAfter = nextTr;
  }
  const subTr = document.createElement('tr');
  subTr.className = 'projtask-sub-row';
  subTr.innerHTML = '<td colspan="11" style="padding:0;border:none;"><div style="text-align:center;color:#bbb;padding:12px;">加载中...</div></td>';
  insertAfter.after(subTr);
  await loadProjTaskSubTable(projectId, projectCode, subTr);
}