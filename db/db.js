// ========== IndexedDB 封装 ==========
const DB_NAME = 'ScheduleDB';
const DB_VERSION = 2;
let db = null;

function openDB() {
  return new Promise((resolve, reject) => {
    if (db) return resolve(db);
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains('months')) database.createObjectStore('months');
      if (!database.objectStoreNames.contains('archives')) database.createObjectStore('archives');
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
    const allData = await getAllMonths();
    const backup = { version: 1, lastBackup: new Date().toISOString(), data: allData };
    await saveArchive('_latest_backup', backup);
    const el = document.getElementById('status');
    if (el) el.innerText = `✅ 最后自动备份：${new Date().toLocaleString()}`;
  }, 1000);
}

// ---- 导出备份（按年度）----
// year: 数字年份，如 2026；不传则默认当前年份
// ---- 导出备份（按年度，弹窗选年份）----
function exportBackup() {
  getAllMonths().then(allData => {
    // 收集所有已有年份
    const years = new Set();
    for (const key of Object.keys(allData)) {
      const y = key.slice(0, 4);
      if (y) years.add(y);
    }
    if (years.size === 0) { alert('暂无数据可导出'); return; }
    
    const sortedYears = [...years].sort().reverse();
    const choice = prompt(`请选择要导出的年份：\n${sortedYears.join(', ')}\n\n直接回车导出今年(${new Date().getFullYear()})，输入年份后确定`);
    
    // 解析选择
    let targetYear;
    if (choice === null) return; // 取消
    if (choice.trim() === '') {
      targetYear = new Date().getFullYear();
    } else if (sortedYears.includes(choice.trim())) {
      targetYear = choice.trim();
    } else {
      alert(`年份无效，可选：${sortedYears.join(', ')}`);
      return;
    }
    
    // 只提取该年份的数据
    const yearData = {};
    for (const [key, value] of Object.entries(allData)) {
      if (key.startsWith(String(targetYear))) yearData[key] = value;
    }
    
    if (Object.keys(yearData).length === 0) { alert(`${targetYear}年无数据`); return; }
    
    const backup = { version: 1, exportedAt: new Date().toISOString(), year: Number(targetYear), data: yearData };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `schedule-backup-${targetYear}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  });
}

// ---- 从文件导入（合并到当前数据）----
async function importBackupToCurrent(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async e => {
      try {
        const imported = JSON.parse(e.target.result);
        const data = imported.data || imported;
        for (const [monthKey, monthValue] of Object.entries(data)) {
          const existing = await loadMonth(monthKey);
          await saveMonth(monthKey, { ...existing, ...monthValue });
        }
        resolve(Object.keys(data).length);
      } catch (err) { reject(err); }
    };
    reader.readAsText(file);
  });
}

// ---- 从自动备份恢复 ----
async function restoreFromBackup() {
  const backup = await loadArchive('_latest_backup');
  if (!backup) { alert('❌ 没有找到自动备份'); return; }
  if (!confirm(`恢复 ${new Date(backup.lastBackup).toLocaleString()} 的备份？当前数据会被覆盖。`)) return;
  await clearAllMonths();
  for (const [monthKey, monthData] of Object.entries(backup.data)) {
    await saveMonth(monthKey, monthData);
  }
  alert('✅ 数据已恢复！');
  if (typeof renderCalendar === 'function') renderCalendar();
}

// ---- 清空所有数据 ----
async function clearAllData() {
  if (!confirm('⚠️ 确定清空所有数据？此操作不可恢复！')) return;
  await clearAllMonths();
  alert('已清空');
  if (typeof renderCalendar === 'function') renderCalendar();
}