const { ipcRenderer } = require("electron");

// Запрос начальных данных
ipcRenderer.send("get-initial-data");

// Получение начальных данных
ipcRenderer.on("initial-data", (event, data) => {
  updateUI(data);
});

// Получение обновленных данных
ipcRenderer.on("update-data", (event, data) => {
  updateUI(data);
});

// Обновление интерфейса
function updateUI(data) {
  console.log("Получены данные:", data); // Для отладки

  // CPU
  const cpuUsage = parseFloat(data.cpu.usage) || 0;
  document.getElementById("cpu-usage").textContent = `${cpuUsage}%`;
  document.getElementById("cpu-progress").style.width = `${cpuUsage}%`;
  document.getElementById("cpu-cores").textContent = data.cpu.cores || "0";
  document.getElementById("cpu-temp").textContent = `${data.cpu.temperature}°C`;

  // Память
  const memPercentage = parseFloat(data.memory.percentage) || 0;
  document.getElementById(
    "mem-usage"
  ).textContent = `${data.memory.used}/${data.memory.total} GB`;
  document.getElementById("mem-progress").style.width = `${memPercentage}%`;
  document.getElementById("mem-percentage").textContent = `${memPercentage}%`;

  // Диск
  const diskPercentage = parseFloat(data.disk.percentage) || 0;
  document.getElementById(
    "disk-usage"
  ).textContent = `${data.disk.used}/${data.disk.total} GB`;
  document.getElementById("disk-progress").style.width = `${diskPercentage}%`;
  document.getElementById("disk-percentage").textContent = `${diskPercentage}%`;

  // Сеть
  const rxElement = document.getElementById("network-rx");
  const txElement = document.getElementById("network-tx");

  const rxSpeed = data.network.rx || 0;
  const txSpeed = data.network.tx || 0;

  rxElement.textContent = `${formatSpeed(rxSpeed)}`;
  txElement.textContent = `${formatSpeed(txSpeed)}`;

  // Анимация активности сети
  if (rxSpeed > 1 || txSpeed > 1) {
    rxElement.classList.add("network-active");
    txElement.classList.add("network-active");
  } else {
    rxElement.classList.remove("network-active");
    txElement.classList.remove("network-active");
  }

  // Процессы
  document.getElementById("processes-total").textContent =
    data.processes.total || "0";
  document.getElementById("processes-running").textContent =
    data.processes.running || "0";

  // Топ-3 приложения
  if (data.topProcesses && Array.isArray(data.topProcesses)) {
    const topAppsList = document.getElementById("top-apps-list");
    const topAppsItems = topAppsList?.querySelectorAll(".top-app-item");
    
    if (topAppsItems && topAppsItems.length === 3) {
      let totalLoad = 0;
      
      data.topProcesses.forEach((process, index) => {
        if (index < 3) {
          const item = topAppsItems[index];
          const appName = item.querySelector(".app-name");
          const appUsage = item.querySelector(".app-usage");
          const progressFill = item.querySelector(".progress-fill");
          
          if (appName) appName.textContent = process.name;
          if (appUsage) appUsage.textContent = `${process.cpu}% CPU`;
          if (progressFill) {
            const cpuValue = parseFloat(process.cpu) || 0;
            progressFill.style.width = `${Math.min(cpuValue, 100)}%`;
          }
          
          totalLoad += parseFloat(process.cpu) || 0;
        }
      });
      
      // Общая нагрузка
      const totalElement = document.getElementById("top-apps-total");
      if (totalElement) {
        totalElement.textContent = `${totalLoad.toFixed(1)}%`;
      }
    }
  }

  // Аптайм
  if (data.uptime) {
    updateUptime(data.uptime);
  }

  // Время
  updateTime();
}

// Форматирование скорости сети
function formatSpeed(speed) {
  if (speed === 0) return "0 KB/s";

  if (speed < 1024) {
    return `${speed.toFixed(1)} KB/s`;
  } else {
    return `${(speed / 1024).toFixed(1)} MB/s`;
  }
}

// Обновление времени
function updateTime() {
  const now = new Date();
  const timeString = now.toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const timeElement = document.getElementById("time");
  if (timeElement) {
    timeElement.textContent = timeString;
  }
}

// Обновление аптайма
function updateUptime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const uptimeElement = document.getElementById("uptime");
  if (uptimeElement) {
    uptimeElement.textContent = `Uptime: ${hours}h ${minutes}m`;
  }
}

// Обработчики кнопок
document.addEventListener("DOMContentLoaded", () => {
  const minimizeBtn = document.getElementById("minimize-btn");
  const fullscreenBtn = document.getElementById("fullscreen-btn");
  const closeBtn = document.getElementById("close-btn");

  if (minimizeBtn) {
    minimizeBtn.addEventListener("click", () => {
      ipcRenderer.send("minimize-window");
    });
  }

  if (fullscreenBtn) {
    fullscreenBtn.addEventListener("click", () => {
      const container = document.querySelector('.container');
      const isFullscreen = container.classList.contains('fullscreen-mode');
      
      if (isFullscreen) {
        container.classList.remove('fullscreen-mode');
        fullscreenBtn.innerHTML = '<i class="fas fa-expand"></i>';
        ipcRenderer.send("exit-fullscreen");
      } else {
        container.classList.add('fullscreen-mode');
        fullscreenBtn.innerHTML = '<i class="fas fa-compress"></i>';
        ipcRenderer.send("enter-fullscreen");
      }
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      ipcRenderer.send("close-window");
    });
  }

  // Инициализация
  updateTime();
  setInterval(updateTime, 1000);

  // Запрашиваем данные каждые 2 секунды на всякий случай
  setInterval(() => {
    ipcRenderer.send("get-initial-data");
  }, 2000);
});
