// ========== 主入口 ==========
async function init() {
  await openDB(); 
  renderCalendar();
  autoBackup();
}

// ========== 页面路由 ==========
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => {
    p.style.display = 'none';
    // 清除可能残留的内联布局样式
    p.style.flexDirection = '';
    p.style.height = '';
  });
  
  const target = document.getElementById('page-' + name);
  if (name === 'calendar') {
    target.style.display = 'flex';  // 日历页用 block，不用 flex 
  } else {
    target.style.display = 'block';
  }
}

// ========== 全局事件绑定（供 HTML inline 调用）==========
window.showPage = showPage;
window.changeMonth = changeMonth;
// window.openPlan = openPlan;          // 实际实现在 plan.js 中
// window.addSchedule = addSchedule;
// window.removeSchedule = removeSchedule;
// window.addTask = addTask;
// window.toggleTask = toggleTask;
// window.removeTask = removeTask;
window.exportBackup = exportBackup;
window.handleImport = async function(event) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const count = await importBackupToCurrent(file);
    alert(`✅ 已导入 ${count} 个月的数据`);
    renderCalendar();
  } catch (err) { alert('❌ 导入失败：文件格式不正确'); }
  event.target.value = '';
};
window.restoreFromBackup = restoreFromBackup;
window.clearAllData = clearAllData;
window.handleHistoryImport = handleHistoryImport;
window.searchHistory = searchHistory;
window.clearHistoryData = clearHistoryData;

// 启动
init();