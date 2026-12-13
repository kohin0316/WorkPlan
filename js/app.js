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
    p.style.flexDirection = '';
    p.style.height = '';
  });
  
  if (name === 'calendar') {
    document.getElementById('page-calendar').style.display = 'flex';
  } else if (name === 'projinfo') {
    showProjInfoPage();  // showProjInfoPage 内部已经处理显示
  } else {
    document.getElementById('page-' + name).style.display = 'block';
  }
}

// ========== 全局事件绑定（供 HTML inline 调用）==========
window.showPage = showPage;
window.changeMonth = changeMonth;  
window.handleImport = async function(event) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const count = await importBackup(file);
    alert(`✅ 已导入 ${count} 个月的数据`);
    renderCalendar();
  } catch (err) { alert('❌ 导入失败：文件格式不正确'); }
  event.target.value = '';
}; 
window.clearAllData = clearAllData; 

// 启动
init();