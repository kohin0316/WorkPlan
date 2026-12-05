let historyData = null; // 导入的年份数据，存内存中

function handleHistoryImport(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const imported = JSON.parse(e.target.result);
      historyData = imported.data || imported;
      document.getElementById('history-info').innerText = `✅ 已加载 ${Object.keys(historyData).length} 个月的数据，共 ${countRecords(historyData)} 条记录`;
    } catch (err) { alert('❌ 导入失败：文件格式不正确'); }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function countRecords(data) {
  let count = 0;
  for (const month of Object.values(data)) {
    for (const day of Object.values(month)) {
      count += (day.schedules ? day.schedules.length : 0) + (day.tasks ? day.tasks.length : 0);
    }
  }
  return count;
}

function searchHistory() {
  const keyword = document.getElementById('history-keyword').value.trim().toLowerCase();
  if (!keyword) { alert('请输入搜索关键字'); return; }
  if (!historyData) { alert('请先导入年份 JSON 文件'); return; }

  const results = [];
  for (const [dateStr, dayData] of Object.entries(flattenHistoryData(historyData))) {
    // 搜索日程
    if (dayData.schedules) {
      dayData.schedules.forEach(s => {
        if ((s.text && s.text.toLowerCase().includes(keyword)) || (s.time && s.time.includes(keyword))) {
          results.push({ date: dateStr, type: '日程', text: (s.time ? `[${s.time}] ` : '') + s.text });
        }
      });
    }
    // 搜索任务
    if (dayData.tasks) {
      dayData.tasks.forEach(t => {
        if (t.text && t.text.toLowerCase().includes(keyword)) {
          const typeLabel = t.type === 'urgent' ? '紧急' : t.type === 'delayed' ? '延期' : '普通';
          results.push({ date: dateStr, type: `任务(${typeLabel})`, text: t.text });
        }
      });
    }
  }

  const ul = document.getElementById('history-result');
  ul.innerHTML = '';
  if (results.length === 0) { ul.innerHTML = '<li>没有找到匹配的记录</li>'; return; }
  results.forEach(r => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="match-date">${r.date}</span> <span class="match-text">[${r.type}] ${r.text}</span>`;
    ul.appendChild(li);
  });
}

// 将 { monthKey: { dateStr: dayData } } 扁平化为 { dateStr: dayData }
function flattenHistoryData(data) {
  const flat = {};
  for (const monthValue of Object.values(data)) {
    for (const [dateStr, dayData] of Object.entries(monthValue)) {
      flat[dateStr] = dayData;
    }
  }
  return flat;
}

function clearHistoryData() {
  if (!confirm('确定清除已导入的历史查询数据？')) return;
  historyData = null;
  document.getElementById('history-info').innerText = '';
  document.getElementById('history-result').innerHTML = '';
  document.getElementById('history-keyword').value = '';
  alert('✅ 历史数据已清除');
}