const electron = require("electron");
const { BrowserWindow, Tray, Menu, ipcMain, nativeImage } = electron;
const path = require("path");
const si = require("systeminformation");
const os = require("os");

const app = electron.app;

console.log("Electron app:", app);
console.log("Electron version:", process.versions.electron);

let mainWindow;
let tray;
let updateInterval;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 420,
    height: 520,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    alwaysOnTop: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
    show: false,
  });

  mainWindow.loadFile("index.html");

  // Позиция в правом верхнем углу
  const { width } = require("electron").screen.getPrimaryDisplay().workAreaSize;
  mainWindow.setPosition(width - 450, 40);

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function createTray() {
  // Создаем простую иконку для трея (можно заменить на свою)
  const iconPath = path.join(__dirname, "icon.png");
  let trayIcon;

  try {
    // Попробуем загрузить иконку, если она есть
    trayIcon = nativeImage.createFromPath(iconPath);
  } catch (e) {
    // Создаем простую иконку программно если файла нет
    const icon = nativeImage.createEmpty();
    trayIcon = icon;
  }

  tray = new Tray(trayIcon);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Показать",
      click: () => {
        mainWindow.show();
      },
    },
    {
      label: "Скрыть",
      click: () => {
        mainWindow.hide();
      },
    },
    { type: "separator" },
    {
      label: "Выход",
      click: () => {
        clearInterval(updateInterval);
        app.quit();
      },
    },
  ]);

  tray.setToolTip("Elegant Monitor");
  tray.setContextMenu(contextMenu);

  tray.on("click", () => {
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
    }
  });
}

async function getSystemData() {
  try {
    // Получаем все данные параллельно для скорости
    const [cpu, mem, fs, network, processes, temperature, time] =
      await Promise.all([
        si.currentLoad(),
        si.mem(),
        si.fsSize(),
        si.networkStats(),
        si.processes(),
        si.cpuTemperature(),
        si.time(),
      ]);

    // Получаем нагрузку на диск
    const diskStats = await si.disksIO().catch(() => ({ rIO: 0, wIO: 0 }));

    // Получаем топ-3 процесса по загрузке CPU
    let topProcesses = [];
    if (processes.list && processes.list.length > 0) {
      // Сортируем по убыванию загрузки CPU
      const sorted = processes.list
        .filter(p => p.cpu !== undefined && p.name)
        .sort((a, b) => b.cpu - a.cpu)
        .slice(0, 3);
      
      topProcesses = sorted.map(p => ({
        name: p.name.length > 20 ? p.name.substring(0, 20) + "..." : p.name,
        cpu: p.cpu.toFixed(1),
        pid: p.pid
      }));
    }

    // Если процессов меньше 3, заполняем заглушками
    while (topProcesses.length < 3) {
      topProcesses.push({
        name: `Процесс ${topProcesses.length + 1}`,
        cpu: "0.0",
        pid: 0
      });
    }

    return {
      cpu: {
        usage: cpu.currentLoad.toFixed(1),
        cores: cpu.cpus ? cpu.cpus.length : os.cpus().length,
        temperature: temperature.main ? temperature.main.toFixed(1) : "N/A",
      },
      memory: {
        used: (mem.used / 1024 / 1024 / 1024).toFixed(2),
        total: (mem.total / 1024 / 1024 / 1024).toFixed(2),
        percentage: ((mem.used / mem.total) * 100).toFixed(1),
      },
      disk: fs[0]
        ? {
            used: (fs[0].used / 1024 / 1024 / 1024).toFixed(2),
            total: (fs[0].size / 1024 / 1024 / 1024).toFixed(2),
            percentage: ((fs[0].used / fs[0].size) * 100).toFixed(1),
          }
        : {
            used: "0",
            total: "0",
            percentage: "0",
          },
      network: {
        rx: (network[0]?.rx_sec || 0) / 1024, // KB/s
        tx: (network[0]?.tx_sec || 0) / 1024,
      },
      processes: {
        total: processes.all || 0,
        running: processes.running || 0,
      },
      topProcesses: topProcesses,
      diskIO: {
        read: diskStats.rIO || 0,
        write: diskStats.wIO || 0,
      },
      uptime: os.uptime(),
    };
  } catch (error) {
    console.error("Ошибка получения данных:", error);
    // Возвращаем данные по умолчанию в случае ошибки
    return {
      cpu: { usage: "0", cores: os.cpus().length, temperature: "N/A" },
      memory: {
        used: "0",
        total: (os.totalmem() / 1024 / 1024 / 1024).toFixed(2),
        percentage: "0",
      },
      disk: { used: "0", total: "0", percentage: "0" },
      network: { rx: 0, tx: 0 },
      processes: { total: 0, running: 0 },
      topProcesses: [
        { name: "Нет данных", cpu: "0.0", pid: 0 },
        { name: "Нет данных", cpu: "0.0", pid: 0 },
        { name: "Нет данных", cpu: "0.0", pid: 0 }
      ],
      diskIO: { read: 0, write: 0 },
      uptime: os.uptime(),
    };
  }
}

function startMonitoring() {
  // Отправляем данные сразу при запуске
  getSystemData().then((data) => {
    if (mainWindow) {
      mainWindow.webContents.send("update-data", data);
    }
  });

  // Затем каждые 2 секунды
  updateInterval = setInterval(async () => {
    const data = await getSystemData();
    if (mainWindow) {
      mainWindow.webContents.send("update-data", data);
    }
  }, 2000);
}

app.whenReady().then(() => {
  createWindow();
  createTray();
  startMonitoring();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    clearInterval(updateInterval);
    app.quit();
  }
});

// IPC обработчики
ipcMain.on("minimize-window", () => {
  if (mainWindow) {
    mainWindow.minimize();
  }
});

ipcMain.on("enter-fullscreen", () => {
  if (mainWindow) {
    mainWindow.setResizable(true);
    mainWindow.maximize();
    mainWindow.setResizable(false);
  }
});

ipcMain.on("exit-fullscreen", () => {
  if (mainWindow) {
    mainWindow.setResizable(true);
    mainWindow.unmaximize();
    mainWindow.setResizable(false);
  }
});

ipcMain.on("close-window", () => {
  if (mainWindow) {
    mainWindow.hide();
  }
});

ipcMain.on("get-initial-data", async (event) => {
  const data = await getSystemData();
  event.reply("initial-data", data);
});
