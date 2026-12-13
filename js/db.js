// ========== IndexedDB 封装 ==========
const DB_NAME = 'ScheduleDB';
const DB_VERSION = 10;
let db = null;

function openDB() {
  return new Promise((resolve, reject) => {
    if (db) return resolve(db);
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains('months')) database.createObjectStore('months');
      if (!database.objectStoreNames.contains('archives')) database.createObjectStore('archives');
      if (!database.objectStoreNames.contains('projects')) {
        const projectStore = database.createObjectStore('projects', { keyPath: 'id', autoIncrement: true });
        projectStore.createIndex('name', 'name', { unique: false });
      }
      if (!database.objectStoreNames.contains('holidays')) {
        database.createObjectStore('holidays', { keyPath: 'date' });
      }
      // staff 表：code = name的拼音（全拼），由应用层生成后存入
      if (!database.objectStoreNames.contains('staff')) {
        database.createObjectStore('staff', { keyPath: 'code' });
        // code: 拼音全拼（如 zhangsan），由 name 自动生成后存入
        // name: 姓名
      }

      // projtask 表：id 自增，code = name 发音首字母
      if (!database.objectStoreNames.contains('projtask')) {
        database.createObjectStore('projtask', { keyPath: 'id', autoIncrement: true });
        // id: 自增主键
        // code: name发音首字母（如 XM → 项目）
        // name: 任务名称
        // isMonthly: 是否月度任务（0/1）
      }
      if (!database.objectStoreNames.contains('projList')) {
        const store = database.createObjectStore('projList', { keyPath: 'id', autoIncrement: true });
        store.createIndex('projectCode', 'projectCode', { unique: true });
        store.createIndex('state', 'state', { unique: false });
      }
      if (!database.objectStoreNames.contains('monthlyworkdays')) {
        const store = database.createObjectStore('monthlyworkdays', { keyPath: 'id', autoIncrement: true });
        // id: 自增主键
        // yearMonth: 月份（如 '2024-01'）
        // workDays: 实际工作天数（如 22）
        // remark: 备注
      }

      // 2. projstaff — 项目参与人员及总工数
      if (!database.objectStoreNames.contains('projstaff')) {
        const store = database.createObjectStore('projstaff', { keyPath: 'id', autoIncrement: true });
        // id: 自增主键
        // projectCode: 项目编码（关联 projList.projectCode）
        // staffCode: 人员编码（关联 staff.code）
        // totalManday: 分配到该人员的总工数
        // remark: 备注
      }

      // 3. projstaffdtl — 项目-人员-每月工数计划/实际
      if (!database.objectStoreNames.contains('projstaffdtl')) {
        const store = database.createObjectStore('projstaffdtl', { keyPath: 'id', autoIncrement: true });
        // id: 自增主键
        // projstaffId: 关联 projstaff.id
        // yearMonth: 月份（如 '2024-01'）
        // planDays: 计划天数
        // actDays: 实际天数
        // remark: 备注
      }

      // 4. projtaskdtl — 项目任务安排（月度任务展开）
      if (!database.objectStoreNames.contains('projtaskdtl')) {
        const store = database.createObjectStore('projtaskdtl', { keyPath: 'id', autoIncrement: true });
        // id: 自增主键
        // projectCode: 项目编码（关联 projList.projectCode）
        // taskId: 任务ID（关联 projtask.id）
        // taskMonth: 月份标记（如 '2024-01'），isMonthly=1 的任务按实际起止月份逐月展开，每月一条
        // state: 状态（未开始/进行中/已完成/已取消）
        // remark: 备注
      }
    };
    req.onsuccess = e => { db = e.target.result; resolve(db); };
    req.onerror = e => reject(e.target.error);
  });
}

// ---- months store ----
function loadMonth(monthKey) {
  return new Promise(async resolve => {
    try {
      const database = await openDB();
      const tx = database.transaction('months', 'readonly');
      const req = tx.objectStore('months').get(monthKey);
      req.onsuccess = () => resolve(req.result || {});
      req.onerror = () => resolve({});
    } catch (e) { console.error('loadMonth error:', e); resolve({}); }
  });
}

function saveMonth(monthKey, data) {
  return new Promise(async resolve => {
    try {
      const database = await openDB();
      const tx = database.transaction('months', 'readwrite');
      tx.objectStore('months').put(data, monthKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch (e) { console.error('saveMonth error:', e); resolve(); }
  });
}

function getAllMonths() {
  return new Promise(async resolve => {
    try {
      const database = await openDB();
      const tx = database.transaction('months', 'readonly');
      const store = tx.objectStore('months');
      const req = store.getAllKeys();
      req.onsuccess = async () => {
        const keys = req.result;
        const result = {};
        for (const key of keys) result[key] = await loadMonth(key);
        resolve(result);
      };
      req.onerror = () => resolve({});
    } catch (e) { console.error('getAllMonths error:', e); resolve({}); }
  });
}

function clearAllMonths() {
  return new Promise(async resolve => {
    try {
      const database = await openDB();
      const tx = database.transaction('months', 'readwrite');
      tx.objectStore('months').clear();
      tx.oncomplete = resolve;
      tx.onerror = () => resolve();
    } catch (e) { console.error('clearAllMonths error:', e); resolve(); }
  });
}

function saveHolidays(holidays) {
  return new Promise(async (resolve, reject) => {
    try {
      const database = await openDB();
      const tx = database.transaction('holidays', 'readwrite'); // ✅ 改成 holidays
      const store = tx.objectStore('holidays');

      store.clear();

      holidays.forEach(dateStr => {
        store.put({ date: dateStr }); // ✅ keyPath 内联，不传第二个参数
      });

      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e.target.error);
    } catch (e) {
      console.error('saveHolidays error:', e);
      reject(e);
    }
  });
}
function loadAllHolidays() {
  return new Promise(async resolve => {
    try {
      const database = await openDB();
      const tx = database.transaction('holidays', 'readonly');
      const store = tx.objectStore('holidays');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result.map(item => item.date) || []);
      req.onerror = () => resolve([]);
    } catch (e) { console.error('loadAllHolidays error:', e); resolve([]); }
  });
}

function clearAllHolidays() {
  return new Promise(async resolve => {
    try {
      const database = await openDB();
      const tx = database.transaction('holidays', 'readwrite');
      tx.objectStore('holidays').clear();
      tx.oncomplete = resolve;
      tx.onerror = () => resolve();
    } catch (e) { console.error('clearAllHolidays error:', e); resolve(); }
  });
}

// ---- archives store ----
function saveArchive(key, data) {
  return new Promise(async resolve => {
    try {
      const database = await openDB();
      const tx = database.transaction('archives', 'readwrite');
      tx.objectStore('archives').put(data, key);
      tx.oncomplete = resolve;
      tx.onerror = () => resolve();
    } catch (e) { console.error('saveArchive error:', e); resolve(); }
  });
}

function loadArchive(key) {
  return new Promise(async resolve => {
    try {
      const database = await openDB();
      const tx = database.transaction('archives', 'readonly');
      const req = tx.objectStore('archives').get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch (e) { console.error('loadArchive error:', e); resolve(null); }
  });
}

function clearAllArchives() {
  return new Promise(async resolve => {
    try {
      const database = await openDB();
      const tx = database.transaction('archives', 'readwrite');
      tx.objectStore('archives').clear();
      tx.oncomplete = resolve;
      tx.onerror = () => resolve();
    } catch (e) { console.error('clearAllArchives error:', e); resolve(); }
  });
}

// ---- 自动备份 ----
let backupTimer = null;
function autoBackup() {
  clearTimeout(backupTimer);
  backupTimer = setTimeout(async () => {
    try {
      const allData = await getAllMonths();
      const backup = { version: 1, lastBackup: new Date().toISOString(), data: allData };
      await saveArchive('_latest_backup', backup);
      const el = document.getElementById('status');
      if (el) el.innerText = `✅ 最后自动备份：${new Date().toLocaleString()}`;
    } catch (e) {
      console.error('autoBackup error:', e);
    }
  }, 1000);
}

// ---- 导出备份（按年度，弹窗选年份）----
async function exportBackup(file) {
  try {
    const db = await openDB();
    
    // months：用 cursor 同时拿 key 和 value
    const monthsData = await new Promise((resolve, reject) => {
      const tx = db.transaction('months', 'readonly');
      const store = tx.objectStore('months');
      const req = store.openCursor();
      const result = [];
      req.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          result.push({ key: cursor.key, value: cursor.value });
          cursor.continue();
        } else {
          resolve(result);
        }
      };
      req.onerror = () => reject(req.error);
    });

    // projects：直接 getAll 即可（projects 有自增 id 作为 keyPath）
    const projectsData = await new Promise((resolve, reject) => {
      const tx = db.transaction('projects', 'readonly');
      const store = tx.objectStore('projects');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });

    const exportObj = {
      version: 3,
      exportTime: new Date().toISOString(),
      months: monthsData,
      projects: projectsData
    };

    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `schedule-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    alert('导出成功！');
  } catch (e) {
    console.error('导出失败:', e);
    alert('导出失败: ' + e.message);
  }
}

// ---- 从文件导入（合并到当前数据）----
async function importBackup(file) {
 if (!file) return;
  
  try {
    const text = await file.text();
    const importObj = JSON.parse(text);
    
    if (!importObj.months || !Array.isArray(importObj.months)) {
      alert('备份文件格式错误：缺少 months 数据');
      return;
    }
    if (!importObj.projects || !Array.isArray(importObj.projects)) {
      alert('备份文件格式错误：缺少 projects 数据');
      return;
    }

    const db = await openDB();
    
    // 导入 projects（有 keyPath，直接 put）
    await new Promise((resolve, reject) => {
      const tx = db.transaction('projects', 'readwrite');
      const store = tx.objectStore('projects');
      store.clear();
      importObj.projects.forEach(p => store.put(p));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    // 导入 months（out-of-line key，必须显式传 key）
    await new Promise((resolve, reject) => {
      const tx = db.transaction('months', 'readwrite');
      const store = tx.objectStore('months');
      store.clear();
      importObj.months.forEach(m => {
        // m = { key: "2026-12", value: { "2026-12-01": {...}, ... } }
        store.put(m.value, m.key);
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    clearProjectsCache();
    await renderCalendar();
    if (selectedDateStr) await renderSidePanelsForDate(selectedDateStr);
    
    alert(`导入成功！共导入 ${importObj.months.length} 个月份数据，${importObj.projects.length} 个项目`);
  } catch (e) {
    console.error('导入失败:', e);
    alert('导入失败: ' + e.message);
  }
}

// ---- 清空所有数据 ----
async function clearAllData() {
  if (!confirm('⚠️ 确定清空所有数据？此操作不可恢复！')) return;
  await clearAllMonths();
  alert('已清空');
  if (typeof renderCalendar === 'function') renderCalendar();
}

// ========== Projects ==========
async function getAllProjects() {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction('projects', 'readonly');
    const req = tx.objectStore('projects').getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function addProject(name, color) {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction('projects', 'readwrite');
    const req = tx.objectStore('projects').add({ name, color });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function updateProject(id, name, color) {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction('projects', 'readwrite');
    const req = tx.objectStore('projects').put({ id, name, color });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function deleteProject(id) {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction('projects', 'readwrite');
    const req = tx.objectStore('projects').delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}