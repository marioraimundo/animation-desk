const { app, BrowserWindow, Menu, shell, dialog, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { execFile } = require("child_process");

const IS_TEST = process.argv.some((arg) => arg.startsWith("--test") || arg === "--open-xsheet");

// Testes rodam com userData isolado e podem rodar em paralelo.
if (IS_TEST) {
  const testKey = (process.argv.find((arg) => arg.startsWith("--test")) || "--test-open")
    .replace(/[^a-z0-9_-]/gi, "");
  const testUserData = path.join(os.tmpdir(), "AnimationDesk-tests", testKey);
  fs.rmSync(testUserData, { recursive: true, force: true });
  fs.mkdirSync(testUserData, { recursive: true });
  app.setPath("userData", testUserData);
}

function focusAfterEffects() {
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class AeActivate {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder text, int max);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  public static IntPtr Find(uint pid) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h,l) => {
      uint wp; GetWindowThreadProcessId(h, out wp);
      if (wp == pid && IsWindowVisible(h)) {
        var c = new StringBuilder(256); GetClassName(h,c,256);
        if (c.ToString().StartsWith("AE_CApplication")) { found = h; return false; }
      }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  public static void Activate(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    SetWindowPos(h, (IntPtr)(-1), 0,0,0,0, 0x0001|0x0002);
    SetForegroundWindow(h);
    System.Threading.Thread.Sleep(400);
    SetWindowPos(h, (IntPtr)(-2), 0,0,0,0, 0x0001|0x0002);
  }
}
"@
$ae = Get-Process AfterFX -ErrorAction SilentlyContinue | Select-Object -First 1
if ($ae) {
  $h = [AeActivate]::Find([uint32]$ae.Id)
  if ($h -ne [IntPtr]::Zero) { [AeActivate]::Activate($h) }
}
`;
  try {
    const scriptPath = path.join(os.tmpdir(), "animationdesk-activate-ae.ps1");
    fs.writeFileSync(scriptPath, script, "utf8");
    execFile(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", scriptPath],
      () => {}
    );
  } catch (_) { /* ignore */ }
}

ipcMain.on("ad:finish-save", () => {
  if (IS_TEST) return;
  focusAfterEffects();
  setTimeout(() => {
    app.quit();
  }, 200);
});

let mainWindow = null;
let parseAbr = null;
try {
  parseAbr = require("./abr-parser.cjs").parseAbr;
} catch (err) {
  console.error("ABR parser not available:", err.message);
}

function brushDisplayName(raw, index) {
  if (!raw) return `Brush ${index + 1}`;
  const text = String(raw);
  const equals = text.lastIndexOf("=");
  const name = (equals >= 0 ? text.slice(equals + 1) : text).trim();
  return name || `Brush ${index + 1}`;
}

function parseAbrFile(filePath) {
  if (!parseAbr) {
    throw new Error("ABR parser não carregado. Rode npm run build:abr:app.");
  }
  if (!fs.existsSync(filePath)) {
    throw new Error("Arquivo não encontrado: " + filePath);
  }

  const buffer = fs.readFileSync(filePath);
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength
  );
  const parsed = parseAbr(arrayBuffer);
  const brushes = parsed.slice(0, 400).map((brush, index) => {
    return {
      id: brush.id || `abr_${index}`,
      index: index,
      name: brushDisplayName(brush.name, index),
      width: brush.width,
      height: brush.height,
      spacing: Number(brush.spacing) || 25,
      angle: Number(brush.angle) || 0,
      roundness: Number(brush.roundness) || 100,
      diameter: Number(brush.diameter) || Math.max(brush.width, brush.height),
      dataUrl: brush.dataUrl
    };
  });

  return {
    path: filePath,
    fileName: path.basename(filePath),
    version: `${buffer.readUInt16BE(0)}.${buffer.readUInt16BE(2)}`,
    total: parsed.length,
    brushes: brushes
  };
}

async function openBrushesFromDialog() {
  if (!mainWindow) return { canceled: true };
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Import Photoshop Brushes",
    filters: [{ name: "Photoshop Brushes", extensions: ["abr"] }],
    properties: ["openFile"]
  });
  if (result.canceled || !result.filePaths.length) return { canceled: true };
  return parseAbrFile(result.filePaths[0]);
}

ipcMain.handle("abr:open", openBrushesFromDialog);
ipcMain.handle("abr:parse-path", (_event, filePath) => parseAbrFile(filePath));

function projectDirFromArgs() {
  const args = process.argv.slice(1);
  const tsv = args.find((arg) => arg.toLowerCase().endsWith("project.tsv"));
  if (tsv && fs.existsSync(tsv)) {
    return path.dirname(tsv);
  }
  const dir = args.find((arg) => fs.existsSync(arg) && fs.statSync(arg).isDirectory());
  if (dir) return dir;
  return path.join(os.homedir(), "Documents", "AnimationDesk", "project");
}

function saveProjectFromMenu() {
  if (!mainWindow) return;
  mainWindow.webContents
    .executeJavaScript("window.__AD_SAVE_PROJECT__ && window.__AD_SAVE_PROJECT__()")
    .catch((err) => console.error("Save Project failed:", err));
}

function openShortcutsFromMenu() {
  if (!mainWindow) return;
  mainWindow.webContents
    .executeJavaScript(
      "document.querySelector('[data-action=\"shortcuts\"]') && document.querySelector('[data-action=\"shortcuts\"]').click()"
    )
    .catch((err) => console.error("Open shortcuts failed:", err));
}

function createWindow() {
  const projectDir = projectDirFromArgs();

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: "#14161b",
    title: "Animation Desk",
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      sandbox: false,
      spellcheck: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, "..", "spikes", "cep-canvas", "index.html"), {
    query: { projectDir }
  });

  // When launched from the effect's Launch button, AE keeps the foreground.
  // Bring the app to the front once the window is ready.
  mainWindow.once("ready-to-show", () => {
    if (!mainWindow) return;
    mainWindow.show();
    mainWindow.maximize();
    try { app.focus({ steal: true }); } catch (_) { /* ignore */ }
    mainWindow.moveTop();
    mainWindow.setAlwaysOnTop(true);
    mainWindow.focus();
    setTimeout(() => {
      if (!mainWindow) return;
      mainWindow.setAlwaysOnTop(false);
      mainWindow.focus();
    }, 700);
  });

  const menu = Menu.buildFromTemplate([
    {
      label: "File",
      submenu: [
        {
          label: "Save Project",
          accelerator: "CmdOrCtrl+S",
          click: saveProjectFromMenu
        },
        {
          label: "Import Brushes (.ABR)...",
          click: () => {
            if (!mainWindow) return;
            mainWindow.webContents
              .executeJavaScript("window.__AD_OPEN_BRUSHES__ && window.__AD_OPEN_BRUSHES__()")
              .catch((err) => console.error("Import brushes failed:", err));
          }
        },
        {
          label: "Open Project Folder",
          click: () => shell.openPath(projectDir)
        },
        { type: "separator" },
        { role: "quit" }
      ]
    },
    {
      label: "View",
      submenu: [
        {
          label: "Reload UI",
          click: () => mainWindow && mainWindow.reload()
        },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" }
      ]
    },
    {
      label: "Help",
      submenu: [
        {
          label: "Keyboard Shortcuts",
          click: openShortcutsFromMenu
        },
        {
          label: "About Animation Desk",
          click: () =>
            dialog.showMessageBox(mainWindow, {
              type: "info",
              title: "Animation Desk",
              message: "Animation Desk — companion app prototype",
              detail:
                "Desenhe e edite o projeto; o efeito Animation Desk no After Effects lê o project.tsv e renderiza no layer."
            })
        }
      ]
    }
  ]);

  Menu.setApplicationMenu(menu);

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  if (process.argv.includes("--test")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }

      try {
        const env = await mainWindow.webContents.executeJavaScript(`({
          desktop: !!(window.process && window.process.versions && window.process.versions.electron),
          requireType: typeof require,
          cepNode: !!window.cep_node,
          hasSave: !!window.__AD_SAVE_PROJECT__,
          ready: window.__AD_APP_READY__ === true
        })`);
        console.log("TEST_ENV:" + JSON.stringify(env));

        let ready = false;
        const start = Date.now();
        while (Date.now() - start < 15000) {
          ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
          if (ready) break;
          await sleep(250);
        }
        console.log("TEST_READY:" + ready);

        const result = await mainWindow.webContents.executeJavaScript(
          "window.__AD_SAVE_PROJECT__ && window.__AD_SAVE_PROJECT__()"
        );
        console.log("TEST_SAVE_RESULT:" + JSON.stringify(result));

        const shortcuts = await mainWindow.webContents.executeJavaScript(`(function () {
          function press(key, opts) {
            opts = opts || {};
            document.dispatchEvent(new KeyboardEvent('keydown', Object.assign({
              key: key,
              code: opts.code || '',
              bubbles: true,
              cancelable: true
            }, opts)));
          }
          var out = {};
          var label = document.getElementById('tool-label');
          var state = window.__AD_DEBUG__.state;

          press('b', { altKey: true });
          out.altB = label.textContent;
          press('s', { altKey: true });
          out.altS = label.textContent;

          press('g');
          out.gDrawing = state.selectedDrawingIndex;
          press('f');
          out.fDrawing = state.selectedDrawingIndex;

          var onion = state.onion.enabled;
          press('l', { shiftKey: true });
          out.shiftLTogglesOnion = state.onion.enabled !== onion;
          press('l', { shiftKey: true });

          press('2', { ctrlKey: true });
          out.ctrl2OnionAfter = state.onion.after;
          press('3', { shiftKey: true });
          out.shift3OnionBefore = state.onion.before;

          var size = Number(document.getElementById('brush-size').value);
          press(']');
          out.bracketIncreasesBrush = Number(document.getElementById('brush-size').value) > size;

          press('b');
          out.holdB = label.textContent;
          document.dispatchEvent(new KeyboardEvent('keyup', { key: 'b', bubbles: true, cancelable: true }));
          out.releaseB = label.textContent;

          document.querySelector('[data-action="shortcuts"]').click();
          out.shortcutsDialog = !!document.getElementById('shortcuts-dialog').open;
          press('Escape');
          out.escapeClosesDialog = !document.getElementById('shortcuts-dialog').open;

          return out;
        })()`);
        console.log("TEST_SHORTCUTS:" + JSON.stringify(shortcuts));

        let abr = { skipped: true, reason: "Default Brushes.abr não encontrado" };
        const defaultAbr =
          "C:\\Program Files\\Adobe\\Adobe Photoshop 2026\\Required\\Default Brushes.abr";
        if (fs.existsSync(defaultAbr)) {
          try {
            const loaded = await mainWindow.webContents.executeJavaScript(
              `window.__AD_LOAD_ABR_PATH__(${JSON.stringify(defaultAbr)})`
            );
            const brushed = await mainWindow.webContents.executeJavaScript(`(function () {
              var state = window.__AD_DEBUG__.state;
              var first = state.brushLibrary.brushes[0];
              if (!first) return { error: "nenhuma ponta carregada" };

              window.__AD_SELECT_BRUSH__(first.id);
              window.__AD_SET_ENGINE__('pixel');
              document.querySelector('.tool[data-tool="brush"]').click();

              var preview = document.getElementById('preview');
              var rect = preview.getBoundingClientRect();
              var x0 = rect.left + rect.width * 0.40;
              var y0 = rect.top + rect.height * 0.60;

              function pointer(type, x, y, pressure) {
                preview.dispatchEvent(new PointerEvent(type, {
                  bubbles: true, cancelable: true, pointerId: 9, pointerType: 'pen',
                  clientX: x, clientY: y, pressure: pressure
                }));
              }

              var drawing = state.layers[0].drawings[0];
              pointer('pointerdown', x0, y0, 0.55);
              for (var i = 1; i <= 6; i++) {
                pointer('pointermove', x0 + i * 12, y0 + Math.sin(i) * 10, 0.55 + i * 0.05);
              }
              pointer('pointerup', x0 + 72, y0, 0.8);

              var stroke = drawing.strokes[drawing.strokes.length - 1];
              var data = drawing.canvas.getContext('2d')
                .getImageData(0, 0, drawing.canvas.width, drawing.canvas.height).data;
              var painted = 0;
              for (var p = 3; p < data.length; p += 4 * 41) {
                if (data[p] > 0) painted++;
              }

              return {
                firstName: first.name,
                firstSize: first.width + "x" + first.height,
                total: state.brushLibrary.brushes.length,
                picker: document.getElementById('btn-brush-library').textContent,
                cards: document.querySelectorAll('.brush-card').length,
                strokeBrushId: stroke ? stroke.brushId : null,
                strokeEngine: stroke ? stroke.engine : null,
                points: stroke ? stroke.points.length : 0,
                paintedSamples: painted
              };
            })()`);
            abr = { skipped: false, loaded: loaded, brushTest: brushed };
          } catch (err) {
            abr = { skipped: false, error: String(err && err.message ? err.message : err) };
          }
        }
        console.log("TEST_ABR:" + JSON.stringify(abr));

        let abrLegacy = { skipped: true, reason: "Legacy Brushes.abr não encontrado" };
        const legacyAbr =
          "C:\\Program Files\\Adobe\\Adobe Photoshop 2026\\Presets\\Brushes\\Legacy Brushes.abr";
        if (fs.existsSync(legacyAbr)) {
          try {
            const loaded = await mainWindow.webContents.executeJavaScript(
              `window.__AD_LOAD_ABR_PATH__(${JSON.stringify(legacyAbr)})`
            );
            const brushed = await mainWindow.webContents.executeJavaScript(`(function () {
              var state = window.__AD_DEBUG__.state;
              var first = state.brushLibrary.brushes[0];
              if (!first) return { error: "nenhuma ponta v10 carregada" };

              window.__AD_SELECT_BRUSH__(first.id);
              window.__AD_SET_ENGINE__('pixel');
              document.querySelector('.tool[data-tool="brush"]').click();

              var preview = document.getElementById('preview');
              var rect = preview.getBoundingClientRect();
              var x0 = rect.left + rect.width * 0.35;
              var y0 = rect.top + rect.height * 0.82;

              function pointer(type, x, y, pressure) {
                preview.dispatchEvent(new PointerEvent(type, {
                  bubbles: true, cancelable: true, pointerId: 11, pointerType: 'pen',
                  clientX: x, clientY: y, pressure: pressure
                }));
              }

              var drawing = state.layers[0].drawings[0];
              pointer('pointerdown', x0, y0, 0.5);
              for (var i = 1; i <= 5; i++) {
                pointer('pointermove', x0 + i * 11, y0 + Math.cos(i) * 8, 0.5 + i * 0.06);
              }
              pointer('pointerup', x0 + 55, y0, 0.8);

              var stroke = drawing.strokes[drawing.strokes.length - 1];
              var data = drawing.canvas.getContext('2d')
                .getImageData(0, 0, drawing.canvas.width, drawing.canvas.height).data;
              var painted = 0;
              for (var p = 3; p < data.length; p += 4 * 43) {
                if (data[p] > 0) painted++;
              }

              return {
                total: state.brushLibrary.brushes.length,
                firstName: first.name,
                firstSize: first.width + "x" + first.height,
                cards: document.querySelectorAll('.brush-card').length,
                strokeBrushId: stroke ? stroke.brushId : null,
                points: stroke ? stroke.points.length : 0,
                paintedSamples: painted
              };
            })()`);
            abrLegacy = { skipped: false, loaded: loaded, brushTest: brushed };
          } catch (err) {
            abrLegacy = { skipped: false, error: String(err && err.message ? err.message : err) };
          }
        }
        console.log("TEST_ABR_LEGACY:" + JSON.stringify(abrLegacy));

        const logText = await mainWindow.webContents.executeJavaScript(
          "document.getElementById('log').innerText"
        );
        console.log("TEST_UI_LOG:" + String(logText).replace(/\n/g, " | "));

        const resultPath = path.join(os.homedir(), "Documents", "AnimationDesk", "test-result.json");
        fs.writeFileSync(
          resultPath,
          JSON.stringify({ env, ready, result, shortcuts, abr, abrLegacy, log: String(logText) }, null, 2),
          "utf8"
        );
        console.log("TEST_RESULT_FILE:" + resultPath);

        app.quit();
      } catch (err) {
        console.error("TEST_ERROR:", err);
        app.exit(1);
      }
    });
  }

  if (process.argv.includes("--test-persist")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }

      const resultPath = path.join(projectDir, "test-persist-result.json");
      const defaultAbr =
        "C:\\Program Files\\Adobe\\Adobe Photoshop 2026\\Required\\Default Brushes.abr";

      try {
        let ready = false;
        const start = Date.now();
        while (Date.now() - start < 15000) {
          ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
          if (ready) break;
          await sleep(250);
        }
        if (!ready) throw new Error("UI não ficou ready");
        if (path.resolve(projectDir) === path.resolve(path.join(os.homedir(), "Documents", "AnimationDesk", "project"))) {
          throw new Error("--test-persist precisa de um projectDir temporário");
        }

        let abrLoaded = 0;
        if (fs.existsSync(defaultAbr)) {
          abrLoaded = await mainWindow.webContents.executeJavaScript(
            `window.__AD_LOAD_ABR_PATH__(${JSON.stringify(defaultAbr)})`
          );
        }

        const drawn = await mainWindow.webContents.executeJavaScript(`(function () {
          var state = window.__AD_DEBUG__.state;
          var preview = document.getElementById('preview');
          var rect = preview.getBoundingClientRect();
          var drawing = state.layers[0].drawings[0];

          function pointer(type, x, y, pressure) {
            preview.dispatchEvent(new PointerEvent(type, {
              bubbles: true, cancelable: true, pointerId: 21, pointerType: 'pen',
              clientX: x, clientY: y, pressure: pressure
            }));
          }

          function stroke(x0, y0) {
            pointer('pointerdown', x0, y0, 0.40);
            for (var i = 1; i <= 8; i++) {
              pointer('pointermove', x0 + i * 10, y0 + Math.sin(i) * 10, 0.40 + i * 0.05);
            }
            pointer('pointerup', x0 + 80, y0, 0.80);
          }

          document.querySelector('.tool[data-tool="brush"]').click();

          window.__AD_SET_ENGINE__('vector');
          stroke(rect.left + rect.width * 0.30, rect.top + rect.height * 0.58);

          var first = state.brushLibrary.brushes[0];
          if (first) {
            window.__AD_SELECT_BRUSH__(first.id);
            window.__AD_SET_ENGINE__('pixel');
            stroke(rect.left + rect.width * 0.30, rect.top + rect.height * 0.72);
          }

          document.querySelector('.tool[data-tool="rect"]').click();
          pointer('pointerdown', rect.left + rect.width * 0.72, rect.top + rect.height * 0.22, 0.6);
          pointer('pointermove', rect.left + rect.width * 0.88, rect.top + rect.height * 0.38, 0.6);
          pointer('pointerup', rect.left + rect.width * 0.88, rect.top + rect.height * 0.38, 0.6);

          document.querySelector('.tool[data-tool="paint"]').click();
          pointer('pointerdown', rect.left + rect.width * 0.80, rect.top + rect.height * 0.30, 0.6);
          pointer('pointerup', rect.left + rect.width * 0.80, rect.top + rect.height * 0.30, 0.6);

          var paintCountBefore = drawing.strokes.filter(function (s) { return s.tool === 'paint'; }).length;
          state.paintMode = 'unpainted';
          pointer('pointerdown', rect.left + rect.width * 0.80, rect.top + rect.height * 0.30, 0.6);
          pointer('pointerup', rect.left + rect.width * 0.80, rect.top + rect.height * 0.30, 0.6);
          var paintCountAfter = drawing.strokes.filter(function (s) { return s.tool === 'paint'; }).length;
          state.paintMode = 'paint';
          var paintUnpaintedSkipped = paintCountAfter === paintCountBefore;

          document.querySelector('.tool[data-tool="pencil"]').click();
          pointer('pointerdown', rect.left + rect.width * 0.15, rect.top + rect.height * 0.15, 0.5);
          pointer('pointermove', rect.left + rect.width * 0.25, rect.top + rect.height * 0.20, 0.7);
          pointer('pointerup', rect.left + rect.width * 0.25, rect.top + rect.height * 0.20, 0.8);

          var pencilStroke = drawing.strokes.filter(function (s) { return s.tool === 'pencil'; })[0];
          if (pencilStroke && pencilStroke.points[0]) {
            pencilStroke.points[0].width = 30;
          }

          document.querySelector('.tool[data-tool="polyline"]').click();
          pointer('pointerdown', rect.left + rect.width * 0.15, rect.top + rect.height * 0.82, 0.6);
          pointer('pointerup', rect.left + rect.width * 0.15, rect.top + rect.height * 0.82, 0.6);
          pointer('pointerdown', rect.left + rect.width * 0.25, rect.top + rect.height * 0.90, 0.6);
          pointer('pointerup', rect.left + rect.width * 0.25, rect.top + rect.height * 0.90, 0.6);
          pointer('pointerdown', rect.left + rect.width * 0.35, rect.top + rect.height * 0.84, 0.6);
          pointer('pointerup', rect.left + rect.width * 0.35, rect.top + rect.height * 0.84, 0.6);
          document.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Enter', bubbles: true, cancelable: true
          }));

          var polyStroke = drawing.strokes.filter(function (s) { return s.tool === 'polyline'; })[0];
          if (polyStroke && polyStroke.points[1]) {
            polyStroke.points[1].out = { x: 30, y: -40 };
            polyStroke.points[1].in = { x: -30, y: 40 };
          }

          document.querySelector('.tool[data-tool="text"]').click();
          pointer('pointerdown', rect.left + rect.width * 0.45, rect.top + rect.height * 0.80, 0.6);
          pointer('pointerup', rect.left + rect.width * 0.45, rect.top + rect.height * 0.80, 0.6);
          document.getElementById('text-value').value = 'AD';
          document.getElementById('text-size').value = '24';
          document.getElementById('btn-text-ok').click();

          document.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'c', ctrlKey: true, bubbles: true, cancelable: true
          }));
          document.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'v', ctrlKey: true, bubbles: true, cancelable: true
          }));

          var pasted = state.layers[0].drawings[state.selectedDrawingIndex];

          window.__AD_DEBUG__.setDrawingMark(drawing, 'breakdown');

          return {
            strokes: drawing.strokes.length,
            engines: drawing.strokes.map(function (s) { return s.engine; }),
            tools: drawing.strokes.map(function (s) { return s.tool; }),
            brushIds: drawing.strokes.map(function (s) { return s.brushId; }),
            drawings: state.layers[0].drawings.length,
            pastedName: pasted.name,
            pastedStrokes: pasted.strokes.length,
            pastedTools: pasted.strokes.map(function (s) { return s.tool; }),
            paintUnpaintedSkipped: paintUnpaintedSkipped
          };
        })()`);

        const saved = await mainWindow.webContents.executeJavaScript("window.__AD_SAVE_PROJECT__()");
        if (!saved || saved.error) throw new Error("saveProject: " + JSON.stringify(saved));

        const strokesPath = path.join(projectDir, "strokes.json");
        if (!fs.existsSync(strokesPath)) throw new Error("strokes.json não foi criado");
        const strokeData = JSON.parse(fs.readFileSync(strokesPath, "utf8"));
        const savedDrawing = strokeData.layers[0].drawings[0];
        const savedPasted = strokeData.layers[0].drawings[1];
        const savedPaint = savedDrawing.strokes.filter((s) => s.tool === "paint")[0];
        const savedBase = savedDrawing.base
          ? fs.existsSync(path.join(projectDir, savedDrawing.base))
          : false;

        const reloaded = await mainWindow.webContents.executeJavaScript(`window.__AD_RELOAD_PROJECT__().then(function () {
          var state = window.__AD_DEBUG__.state;
          var drawing = state.layers[0].drawings[0];
          var pasted = state.layers[0].drawings[1];
          var painted = 0;
          if (drawing.canvas) {
            var data = drawing.canvas.getContext('2d')
              .getImageData(0, 0, drawing.canvas.width, drawing.canvas.height).data;
            for (var i = 3; i < data.length; i += 4 * 53) {
              if (data[i] > 0) painted++;
            }
          }
          var textAction = drawing.strokes.filter(function (s) { return s.tool === 'text'; })[0];
          var polyAction = drawing.strokes.filter(function (s) { return s.tool === 'polyline'; })[0];
          var pencilAction = drawing.strokes.filter(function (s) { return s.tool === 'pencil'; })[0];
          var paintAction = drawing.strokes.filter(function (s) { return s.tool === 'paint'; })[0];
          return {
            strokes: drawing.strokes.length,
            engines: drawing.strokes.map(function (s) { return s.engine; }),
            tools: drawing.strokes.map(function (s) { return s.tool; }),
            shapes: drawing.strokes.filter(function (s) { return s.tool === 'shape'; }).length,
            brushIds: drawing.strokes.map(function (s) { return s.brushId; }),
            text: textAction ? textAction.text : null,
            textSize: textAction ? textAction.fontSize : null,
            polylinePoints: polyAction ? polyAction.points.length : null,
            polyHandles: polyAction && polyAction.points[1] && polyAction.points[1].out ? true : false,
            pencilEngine: pencilAction ? pencilAction.engine : null,
            pencilWidth: pencilAction && pencilAction.points[0] ? pencilAction.points[0].width : null,
            paintPatch: !!(paintAction && paintAction.patchUrl),
            paintBounds: paintAction && paintAction.bounds ? paintAction.bounds : null,
            drawings: state.layers[0].drawings.length,
            pastedName: pasted ? pasted.name : null,
            pastedStrokes: pasted ? pasted.strokes.length : null,
            pastedTools: pasted ? pasted.strokes.map(function (s) { return s.tool; }) : null,
            mark: drawing.mark,
            hasCanvas: !!drawing.canvas,
            hasBase: !!drawing.baseImage,
            paintedSamples: painted,
            projectBrushes: state.brushLibrary.brushes.length,
            projectBrushName: state.brushLibrary.brushes.length
              ? state.brushLibrary.brushes[0].name
              : null
          };
        })`);

        const summary = {
          ok: true,
          projectDir: projectDir,
          ready: ready,
          abrLoaded: abrLoaded,
          drawn: drawn,
          saved: saved,
          strokesFile: {
            layers: strokeData.layers.length,
            brushes: strokeData.brushes.length,
            drawings: strokeData.layers[0].drawings.length,
            drawingStrokes: savedDrawing.strokes.length,
            mark: savedDrawing.mark,
            tools: savedDrawing.strokes.map((s) => s.tool),
            paintPatch: !!(savedPaint && savedPaint.patchUrl),
            pastedStrokes: savedPasted ? savedPasted.strokes.length : null,
            base: savedDrawing.base,
            baseExists: savedBase
          },
          reloaded: reloaded
        };

        summary.ok = savedDrawing.mark === "breakdown" && reloaded.mark === "breakdown" &&
          drawn.paintUnpaintedSkipped === true;

        fs.writeFileSync(resultPath, JSON.stringify(summary, null, 2), "utf8");
        console.log("TEST_PERSIST:" + JSON.stringify(summary));
        app.quit();
      } catch (err) {
        const failure = { ok: false, error: String(err && err.stack ? err.stack : err) };
        try {
          fs.writeFileSync(resultPath, JSON.stringify(failure, null, 2), "utf8");
        } catch (_) { /* ignore */ }
        console.error("TEST_PERSIST_ERROR:", err);
        app.exit(1);
      }
    });
  }

  if (process.argv.includes("--test-load")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }

      const resultPath = path.join(projectDir, "test-load-result.json");
      try {
        let ready = false;
        const start = Date.now();
        while (Date.now() - start < 15000) {
          ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
          if (ready) break;
          await sleep(250);
        }

        const rawSummary = await mainWindow.webContents.executeJavaScript(`JSON.stringify((function () {
          var state = window.__AD_DEBUG__.state;
          var drawing = state.layers[0].drawings[0];
          var painted = 0;
          if (drawing.canvas) {
            var data = drawing.canvas.getContext('2d')
              .getImageData(0, 0, drawing.canvas.width, drawing.canvas.height).data;
            for (var i = 3; i < data.length; i += 4 * 53) {
              if (data[i] > 0) painted++;
            }
          }
          return {
            ready: window.__AD_APP_READY__ === true,
            strokes: drawing.strokes.length,
            engines: drawing.strokes.map(function (s) { return s.engine; }),
            brushIds: drawing.strokes.map(function (s) { return s.brushId; }),
            hasCanvas: !!drawing.canvas,
            hasBase: !!drawing.baseImage,
            paintedSamples: painted,
            layerOpacity: state.layers[0].opacity,
            layerBlend: state.layers[0].blend,
            projectBrushes: state.brushLibrary.brushes.length,
            projectBrushName: state.brushLibrary.brushes.length
              ? state.brushLibrary.brushes[0].name
              : null
          };
        })())`);
        const summary = JSON.parse(rawSummary);

        summary.ok = true;
        summary.projectDir = projectDir;
        fs.writeFileSync(resultPath, JSON.stringify(summary, null, 2), "utf8");
        console.log("TEST_LOAD:" + JSON.stringify(summary));
        app.quit();
      } catch (err) {
        const failure = { ok: false, error: String(err && err.stack ? err.stack : err) };
        try { fs.writeFileSync(resultPath, JSON.stringify(failure, null, 2), "utf8"); } catch (_) { /* ignore */ }
        console.error("TEST_LOAD_ERROR:", err);
        app.exit(1);
      }
    });
  }

  if (process.argv.includes("--test-modifiers")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }

      const resultPath = path.join(os.homedir(), "Documents", "AnimationDesk", "test-modifiers-result.json");
      try {
        let ready = false;
        const start = Date.now();
        while (Date.now() - start < 15000) {
          ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
          if (ready) break;
          await sleep(250);
        }
        if (!ready) throw new Error("app not ready");

        const raw = await mainWindow.webContents.executeJavaScript(`JSON.stringify((function () {
          try {
          var state = window.__AD_DEBUG__.state;
          var preview = document.getElementById('preview');
          var rect = preview.getBoundingClientRect();
          var layer = null;
          for (var li = 0; li < state.layers.length; li++) {
            if (state.layers[li].id === state.selectedLayerId) { layer = state.layers[li]; break; }
          }
          if (!layer) layer = state.layers[0];
          if (!layer || !layer.drawings.length) {
            return { ok: false, error: 'sem layer/drawing' };
          }
          var drawing = layer.drawings[state.selectedDrawingIndex] || layer.drawings[0];
          var before = drawing.strokes.length;

          function pointer(type, x, y, opts) {
            opts = opts || {};
            preview.dispatchEvent(new PointerEvent(type, {
              bubbles: true,
              cancelable: true,
              pointerId: 41,
              pointerType: 'pen',
              clientX: x,
              clientY: y,
              button: opts.button || 0,
              pressure: 0.6,
              shiftKey: !!opts.shiftKey,
              altKey: !!opts.altKey,
              ctrlKey: !!opts.ctrlKey
            }));
          }

          document.querySelector('.tool[data-tool="brush"]').click();

          var x0 = rect.left + rect.width * 0.25;
          var y0 = rect.top + rect.height * 0.30;
          pointer('pointerdown', x0, y0, { shiftKey: true });
          pointer('pointermove', x0 + 80, y0 + 40, { shiftKey: true });
          pointer('pointermove', x0 + 160, y0 + 90, { shiftKey: true });
          pointer('pointerup', x0 + 200, y0 + 30, { shiftKey: true });

          var straight = drawing.strokes[drawing.strokes.length - 1];
          var straightPoints = straight ? straight.points.length : 0;

          var x1 = rect.left + rect.width * 0.55;
          var y1 = rect.top + rect.height * 0.45;
          pointer('pointerdown', x1, y1, { shiftKey: true, altKey: true });
          pointer('pointermove', x1 + 120, y1 + 70, { shiftKey: true, altKey: true });
          pointer('pointerup', x1 + 150, y1 + 20, { shiftKey: true, altKey: true });

          var horizontal = drawing.strokes[drawing.strokes.length - 1];
          var hStart = horizontal ? horizontal.points[0] : null;
          var hEnd = horizontal ? horizontal.points[horizontal.points.length - 1] : null;

          // Ctrl fecha a forma
          var closedStartX = rect.left + rect.width * 0.15;
          var closedStartY = rect.top + rect.height * 0.62;
          pointer('pointerdown', closedStartX, closedStartY, { ctrlKey: true });
          pointer('pointermove', closedStartX + 60, closedStartY, { ctrlKey: true });
          pointer('pointermove', closedStartX + 60, closedStartY + 60, { ctrlKey: true });
          pointer('pointerup', closedStartX, closedStartY + 60, { ctrlKey: true });
          var closedStroke = drawing.strokes[drawing.strokes.length - 1];
          var closedGap = null;
          if (closedStroke && closedStroke.points.length >= 2) {
            var closedFirst = closedStroke.points[0];
            var closedLast = closedStroke.points[closedStroke.points.length - 1];
            closedGap = Math.sqrt(
              (closedFirst.x - closedLast.x) * (closedFirst.x - closedLast.x) +
              (closedFirst.y - closedLast.y) * (closedFirst.y - closedLast.y)
            );
          }

          // Alt conecta ao ponto mais proximo da arte existente
          var altDx = null;
          var altDy = null;
          if (hEnd) {
            var altRect = preview.getBoundingClientRect();
            function altClientX(cx) { return altRect.left + cx * altRect.width / preview.width; }
            function altClientY(cy) { return altRect.top + cy * altRect.height / preview.height; }
            pointer('pointerdown', altClientX(hEnd.x + 8), altClientY(hEnd.y + 8), { altKey: true });
            pointer('pointermove', altClientX(hEnd.x + 40), altClientY(hEnd.y + 40), { altKey: true });
            pointer('pointerup', altClientX(hEnd.x + 40), altClientY(hEnd.y + 40), { altKey: true });
            var altStroke = drawing.strokes[drawing.strokes.length - 1];
            if (altStroke && altStroke.points.length) {
              altDx = altStroke.points[0].x - hEnd.x;
              altDy = altStroke.points[0].y - hEnd.y;
            }
          }

          var addedCount = drawing.strokes.length - before;

          // Select: handles de borda, canto e rotacao fora do canto
          var straightIndex = drawing.strokes.indexOf(straight);
          var selectionOriginalWidth = null;
          var selectionScaledWidth = null;
          var handleLeft = null;
          var handleRight = null;
          var handleCorner = null;
          var handleOutside = null;

          if (straightIndex >= 0) {
            var selBounds = window.__AD_DEBUG__.selectionBounds(drawing, [straightIndex]);
            if (selBounds) {
              selectionOriginalWidth = selBounds.w;
              handleLeft = window.__AD_DEBUG__.selectionHandleAt({ x: selBounds.x - 4, y: selBounds.y + selBounds.h / 2 }, selBounds);
              handleRight = window.__AD_DEBUG__.selectionHandleAt({ x: selBounds.x + selBounds.w + 4, y: selBounds.y + selBounds.h / 2 }, selBounds);
              handleCorner = window.__AD_DEBUG__.selectionHandleAt({ x: selBounds.x - 4, y: selBounds.y - 4 }, selBounds);
              handleOutside = window.__AD_DEBUG__.selectionHandleAt({ x: selBounds.x - 20, y: selBounds.y - 20 }, selBounds);

              document.querySelector('.tool[data-tool="select"]').click();
              state.selectedStrokeIndices = [straightIndex];
              state.selectedStrokeIndex = straightIndex;
              window.__AD_DEBUG__.drawPreview();

              var pr = preview.getBoundingClientRect();
              function clientX(cx) { return pr.left + cx * pr.width / preview.width; }
              function clientY(cy) { return pr.top + cy * pr.height / preview.height; }
              var edgeX = selBounds.x - 4;
              var edgeY = selBounds.y + selBounds.h / 2;
              pointer('pointerdown', clientX(edgeX), clientY(edgeY), {});
              pointer('pointermove', clientX(edgeX - selBounds.w), clientY(edgeY), {});
              pointer('pointerup', clientX(edgeX - selBounds.w), clientY(edgeY), {});

              var scaledBounds = window.__AD_DEBUG__.selectionBounds(drawing, [straightIndex]);
              selectionScaledWidth = scaledBounds ? scaledBounds.w : null;
            }
          }

          var aspectBefore = null;
          var aspectAfter = null;
          if (straightIndex >= 0 && selectionScaledWidth) {
            var cornerBounds = window.__AD_DEBUG__.selectionBounds(drawing, [straightIndex]);
            if (cornerBounds && cornerBounds.h > 0) {
              aspectBefore = cornerBounds.w / cornerBounds.h;
              document.querySelector('.tool[data-tool="select"]').click();
              state.selectedStrokeIndices = [straightIndex];
              state.selectedStrokeIndex = straightIndex;
              window.__AD_DEBUG__.drawPreview();
              var pr2 = preview.getBoundingClientRect();
              function clientX2(cx) { return pr2.left + cx * pr2.width / preview.width; }
              function clientY2(cy) { return pr2.top + cy * pr2.height / preview.height; }
              var cornerX = cornerBounds.x + cornerBounds.w + 4;
              var cornerY = cornerBounds.y + cornerBounds.h + 4;
              pointer('pointerdown', clientX2(cornerX), clientY2(cornerY), {});
              pointer('pointermove', clientX2(cornerX + 100), clientY2(cornerY + 10), { shiftKey: true });
              pointer('pointerup', clientX2(cornerX + 100), clientY2(cornerY + 10), { shiftKey: true });
              var aspectBounds = window.__AD_DEBUG__.selectionBounds(drawing, [straightIndex]);
              if (aspectBounds && aspectBounds.h > 0) {
                aspectAfter = aspectBounds.w / aspectBounds.h;
              }
            }
          }

          window.__AD_DEBUG__.setStabilizer('pulled', 10, true);
          var pulledStroke = {};
          window.__AD_DEBUG__.beginStabilizer(pulledStroke, { x: 0, y: 0, pressure: 0.5 });
          var pulled = window.__AD_DEBUG__.stabilizePoint(pulledStroke, { x: 100, y: 0, pressure: 0.5 });

          window.__AD_DEBUG__.setStabilizer('average', 3, true);
          var averageStroke = {};
          window.__AD_DEBUG__.beginStabilizer(averageStroke, { x: 0, y: 0, pressure: 0.5 });
          window.__AD_DEBUG__.stabilizePoint(averageStroke, { x: 10, y: 0, pressure: 0.5 });
          var average = window.__AD_DEBUG__.stabilizePoint(averageStroke, { x: 20, y: 0, pressure: 0.5 });

          window.__AD_DEBUG__.setStabilizer('off', 6, true);

          // Onion: modo por frame + cores configuraveis
          var onionBackup = JSON.parse(JSON.stringify(state.onion));
          var starts = [];
          var acc = 0;
          for (var di = 0; di < layer.drawings.length; di++) {
            starts.push(acc);
            acc += Math.max(1, Number(layer.drawings[di].duration) || 1);
          }
          var boundary = -1;
          for (var bi = 1; bi < starts.length; bi++) {
            if (starts[bi] > 0 && starts[bi] < acc) { boundary = bi; break; }
          }

          var onionRed = 0;
          var onionGreen = 0;
          if (boundary > 0) {
            state.onion.enabled = true;
            state.onion.mode = 'frame';
            state.onion.opacity = 1;
            state.onion.markedOnly = false;
            state.onion.beforeColor = '#ff0000';
            state.onion.afterColor = '#00ff00';

            state.onion.before = 1;
            state.onion.after = 0;
            state.currentFrame = starts[boundary];
            window.__AD_DEBUG__.drawPreview();
            var redData = preview.getContext('2d').getImageData(0, 0, preview.width, preview.height).data;
            for (var rp = 0; rp < redData.length; rp += 4) {
              if (redData[rp] > 180 && redData[rp + 1] < 80 && redData[rp + 2] < 80) onionRed++;
            }

            state.onion.before = 0;
            state.onion.after = 1;
            state.currentFrame = starts[boundary] - 1;
            window.__AD_DEBUG__.drawPreview();
            var greenData = preview.getContext('2d').getImageData(0, 0, preview.width, preview.height).data;
            for (var gp = 0; gp < greenData.length; gp += 4) {
              if (greenData[gp] < 80 && greenData[gp + 1] > 140 && greenData[gp + 2] < 80) onionGreen++;
            }
          }
          state.onion = onionBackup;
          window.__AD_DEBUG__.updateOnionUi();
          window.__AD_DEBUG__.drawPreview();

          var markValue = null;
          var markPersisted = null;
          if (drawing) {
            window.__AD_DEBUG__.setDrawingMark(drawing, 'key');
            markValue = drawing.mark;
            var markData = window.__AD_DEBUG__.buildStrokeData({});
            var markLayers = markData.layers || [];
            for (var ml = 0; ml < markLayers.length; ml++) {
              if (markLayers[ml].id !== state.selectedLayerId) continue;
              for (var md = 0; md < markLayers[ml].drawings.length; md++) {
                if (markLayers[ml].drawings[md].name === drawing.name) {
                  markPersisted = markLayers[ml].drawings[md].mark;
                }
              }
            }
            window.__AD_DEBUG__.setDrawingMark(drawing, '');
          }

          var smoothStroke = { points: [
            { x: 0, y: 0, pressure: 0.5 },
            { x: 10, y: 20, pressure: 0.5 },
            { x: 20, y: 0, pressure: 0.5 },
            { x: 30, y: 20, pressure: 0.5 },
            { x: 40, y: 0, pressure: 0.5 }
          ] };
          var smoothYBefore = Math.abs(smoothStroke.points[1].y) + Math.abs(smoothStroke.points[2].y) + Math.abs(smoothStroke.points[3].y);
          window.__AD_DEBUG__.smoothStrokePoints(smoothStroke, 2);
          var smoothYAfter = Math.abs(smoothStroke.points[1].y) + Math.abs(smoothStroke.points[2].y) + Math.abs(smoothStroke.points[3].y);
          var smoothEndpoints = smoothStroke.points[0].x === 0 &&
            smoothStroke.points[smoothStroke.points.length - 1].x === 40;

          var simplifyTarget = { points: [
            { x: 0, y: 0, pressure: 0.5 },
            { x: 10, y: 1, pressure: 0.5 },
            { x: 20, y: -1, pressure: 0.5 },
            { x: 30, y: 1, pressure: 0.5 },
            { x: 40, y: 0, pressure: 0.5 }
          ] };
          window.__AD_DEBUG__.simplifyStrokePoints(simplifyTarget, 3);
          var simplifiedCount = simplifyTarget.points.length;

          var cutTestStroke = { tool: 'brush', engine: 'pixel', points: [
            { x: 0, y: 50, pressure: 0.5, width: 4 },
            { x: 100, y: 50, pressure: 0.5, width: 4 }
          ] };
          var cutPolygon = [
            { x: 40, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 100 }, { x: 40, y: 100 }
          ];
          var cutParts = window.__AD_DEBUG__.cutStrokeWithPolygon(cutTestStroke, cutPolygon);
          var cutPartCount = cutParts.length;
          var cutOutside = true;
          for (var cp = 0; cp < cutParts.length; cp++) {
            for (var cpp = 0; cpp < cutParts[cp].points.length; cpp++) {
              var cutPoint = cutParts[cp].points[cpp];
              if (cutPoint.x > 40.01 && cutPoint.x < 59.99) cutOutside = false;
            }
          }

          // Cutter UI: desenha um traco e corta o meio com um laco
          document.querySelector('.tool[data-tool="brush"]').click();
          var cutterBaseX = rect.left + rect.width * 0.10;
          var cutterBaseY = rect.top + rect.height * 0.86;
          pointer('pointerdown', cutterBaseX, cutterBaseY, {});
          pointer('pointermove', cutterBaseX + 240, cutterBaseY, {});
          pointer('pointerup', cutterBaseX + 240, cutterBaseY, {});
          var cutterStroke = drawing.strokes[drawing.strokes.length - 1];
          var cutterBeforeCount = drawing.strokes.length;
          var cutterMidX = cutterStroke.points[0].x +
            (cutterStroke.points[cutterStroke.points.length - 1].x - cutterStroke.points[0].x) / 2;
          var cutterY = cutterStroke.points[0].y;
          var cutterRect = preview.getBoundingClientRect();
          function cutterClientX(cx) { return cutterRect.left + cx * cutterRect.width / preview.width; }
          function cutterClientY(cy) { return cutterRect.top + cy * cutterRect.height / preview.height; }

          document.querySelector('.tool[data-tool="cutter"]').click();
          pointer('pointerdown', cutterClientX(cutterMidX - 20), cutterClientY(cutterY - 30), {});
          pointer('pointermove', cutterClientX(cutterMidX + 20), cutterClientY(cutterY - 30), {});
          pointer('pointermove', cutterClientX(cutterMidX + 20), cutterClientY(cutterY + 30), {});
          pointer('pointerup', cutterClientX(cutterMidX - 20), cutterClientY(cutterY + 30), {});
          var cutterAfterCount = drawing.strokes.length;

          var brushButton = document.querySelector('.tool[data-tool="brush"]');
          brushButton.dispatchEvent(new MouseEvent('mouseenter'));
          var tooltip = document.getElementById('tool-tooltip');
          var tooltipVisible = !!(tooltip && !tooltip.classList.contains('hidden'));
          var tooltipText = tooltip ? tooltip.textContent : '';
          var tooltipHasText = tooltipText.indexOf('Pincel') >= 0;
          brushButton.dispatchEvent(new MouseEvent('mouseleave'));
          var tooltipHidden = !!(tooltip && tooltip.classList.contains('hidden'));

          var guideBackup = JSON.parse(JSON.stringify(state.guides));
          state.guides.grid = false;
          state.guides.thirds = false;
          state.guides.center = false;
          state.guides.safe = false;
          state.guides.perspective = false;
          window.__AD_DEBUG__.drawPreview();
          var guideOffData = preview.getContext('2d').getImageData(0, 0, preview.width, preview.height).data;
          var guideOff = 0;
          for (var go = 0; go < guideOffData.length; go += 4) {
            if (guideOffData[go] < 240 && guideOffData[go + 1] < 240 && guideOffData[go + 2] > 200) guideOff++;
          }
          var perspectiveOff = 0;
          for (var po = 0; po < guideOffData.length; po += 4) {
            if (guideOffData[po] > 180 && guideOffData[po + 1] > 200 && guideOffData[po + 2] < 220) perspectiveOff++;
          }
          state.guides.grid = true;
          state.guides.spacing = 64;
          window.__AD_DEBUG__.drawPreview();
          var guideOnData = preview.getContext('2d').getImageData(0, 0, preview.width, preview.height).data;
          var guideOn = 0;
          for (var gi = 0; gi < guideOnData.length; gi += 4) {
            if (guideOnData[gi] < 240 && guideOnData[gi + 1] < 240 && guideOnData[gi + 2] > 200) guideOn++;
          }
          var guideDelta = guideOn - guideOff;

          state.guides.grid = false;
          state.guides.safe = true;
          window.__AD_DEBUG__.drawPreview();
          var safeData = preview.getContext('2d').getImageData(0, 0, preview.width, preview.height).data;
          var safeOn = 0;
          for (var si = 0; si < safeData.length; si += 4) {
            if (safeData[si] > 200 && safeData[si + 1] < 170 && safeData[si + 2] < 140) safeOn++;
          }
          var safeOff = 0;
          for (var so = 0; so < guideOffData.length; so += 4) {
            if (guideOffData[so] > 200 && guideOffData[so + 1] < 170 && guideOffData[so + 2] < 140) safeOff++;
          }
          var safeDelta = safeOn - safeOff;
          state.guides.safe = false;

          state.guides.perspective = true;
          state.guides.horizon = 0.5;
          state.guides.vp1 = 0.25;
          state.guides.vp2 = 0.75;
          window.__AD_DEBUG__.drawPreview();
          var perspectiveData = preview.getContext('2d').getImageData(0, 0, preview.width, preview.height).data;
          var perspectiveOn = 0;
          for (var pi = 0; pi < perspectiveData.length; pi += 4) {
            var pdr = perspectiveData[pi];
            var pdg = perspectiveData[pi + 1];
            var pdb = perspectiveData[pi + 2];
            if (pdr > 180 && pdg > 200 && pdb < 220) {
              perspectiveOn++;
            }
          }
          var perspectiveDelta = perspectiveOn - perspectiveOff;
          state.guides.perspective = false;

          state.guides = guideBackup;
          window.__AD_DEBUG__.updateGuidesUi();
          window.__AD_DEBUG__.drawPreview();

          var flipOn = false;
          var flipOff = false;
          window.__AD_DEBUG__.toggleFlipView();
          flipOn = !!(state.flipView && preview.classList.contains('flipped'));
          window.__AD_DEBUG__.toggleFlipView();
          flipOff = !!(!state.flipView && !preview.classList.contains('flipped'));

          document.querySelector('.tool[data-tool="brush"]').click();
          var panBeforeX = state.view.panX;
          var panRect = preview.getBoundingClientRect();
          pointer('pointerdown', panRect.left + panRect.width * 0.5, panRect.top + panRect.height * 0.5, { button: 1 });
          var middlePanStarted = state.panning === true && state.tool === 'brush';
          pointer('pointermove', panRect.left + panRect.width * 0.5 + 40, panRect.top + panRect.height * 0.5 + 10, {});
          var middlePanMoved = state.view.panX !== panBeforeX;
          pointer('pointerup', panRect.left + panRect.width * 0.5 + 40, panRect.top + panRect.height * 0.5 + 10, { button: 1 });
          var middlePanEnded = state.panning === false;

          window.__AD_DEBUG__.resetView();
          var zoomBefore = state.view.zoom;
          pointer('pointerdown', panRect.left + panRect.width * 0.5, panRect.top + panRect.height * 0.5, { button: 1, ctrlKey: true });
          var ctrlZoomStarted = state.zooming === true;
          pointer('pointermove', panRect.left + panRect.width * 0.5 + 120, panRect.top + panRect.height * 0.5, { ctrlKey: true });
          var ctrlZoomIn = state.view.zoom > zoomBefore;
          pointer('pointermove', panRect.left + panRect.width * 0.5 - 120, panRect.top + panRect.height * 0.5, { ctrlKey: true });
          var ctrlZoomOut = state.view.zoom < zoomBefore;
          pointer('pointerup', panRect.left + panRect.width * 0.5 - 120, panRect.top + panRect.height * 0.5, { button: 1, ctrlKey: true });
          var ctrlZoomEnded = state.zooming === false;
          window.__AD_DEBUG__.resetView();

          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true, cancelable: true }));
          var panShortcut = state.tool === 'pan';

          return {
            added: addedCount,
            straightPoints: straightPoints,
            straightTool: straight ? straight.tool : null,
            horizontalSameY: !!(hStart && hEnd && Math.abs(hStart.y - hEnd.y) < 1.5),
            horizontalSameX: !!(hStart && hEnd && Math.abs(hStart.x - hEnd.x) < 1.5),
            pulledX: pulled ? pulled.x : null,
            averageX: average ? average.x : null,
            stabilizer: state.stabilizer.mode,
            closedGap: closedGap,
            altDx: altDx,
            altDy: altDy,
            handleLeft: handleLeft ? handleLeft.edge : null,
            handleRight: handleRight ? handleRight.edge : null,
            handleCorner: handleCorner ? handleCorner.corner : null,
            handleOutside: handleOutside ? handleOutside.mode : null,
            selectionOriginalWidth: selectionOriginalWidth,
            selectionScaledWidth: selectionScaledWidth,
            aspectBefore: aspectBefore,
            aspectAfter: aspectAfter,
            markValue: markValue,
            markPersisted: markPersisted,
            smoothYBefore: smoothYBefore,
            smoothYAfter: smoothYAfter,
            smoothEndpoints: smoothEndpoints,
            simplifiedCount: simplifiedCount,
            cutPartCount: cutPartCount,
            cutOutside: cutOutside,
            cutterBeforeCount: cutterBeforeCount,
            cutterAfterCount: cutterAfterCount,
            tooltipVisible: tooltipVisible,
            tooltipHidden: tooltipHidden,
            tooltipHasText: tooltipHasText,
            guideDelta: guideDelta,
            safeDelta: safeDelta,
            perspectiveDelta: perspectiveDelta,
            flipOn: flipOn,
            flipOff: flipOff,
            middlePanStarted: middlePanStarted,
            ctrlZoomStarted: ctrlZoomStarted,
            ctrlZoomIn: ctrlZoomIn,
            ctrlZoomOut: ctrlZoomOut,
            ctrlZoomEnded: ctrlZoomEnded,
            middlePanMoved: middlePanMoved,
            middlePanEnded: middlePanEnded,
            panShortcut: panShortcut,
            onionRed: onionRed,
            onionGreen: onionGreen
          };
          } catch (err) {
            return { ok: false, error: String(err), stack: err && err.stack ? String(err.stack) : null };
          }
        })())`);

        const summary = JSON.parse(raw);
        summary.ok = summary.added === 4
          && summary.straightPoints === 2
          && summary.straightTool === "brush"
          && (summary.horizontalSameY || summary.horizontalSameX)
          && Math.abs(summary.pulledX - 90) < 0.01
          && Math.abs(summary.averageX - 10) < 0.01
          && summary.closedGap !== null
          && summary.closedGap < 0.1
          && summary.altDx !== null
          && Math.abs(summary.altDx) < 0.1
          && Math.abs(summary.altDy) < 0.1
          && summary.handleLeft === "left"
          && summary.handleRight === "right"
          && summary.handleCorner === 0
          && summary.handleOutside === "rotate"
          && summary.selectionOriginalWidth > 0
          && summary.selectionScaledWidth > summary.selectionOriginalWidth * 1.6
          && summary.aspectBefore > 0
          && summary.aspectAfter > 0
          && Math.abs(summary.aspectAfter - summary.aspectBefore) / summary.aspectBefore < 0.08
          && summary.markValue === "key"
          && summary.markPersisted === "key"
          && summary.smoothYAfter < summary.smoothYBefore
          && summary.smoothEndpoints === true
          && summary.simplifiedCount === 2
          && summary.cutPartCount === 2
          && summary.cutOutside === true
          && summary.cutterAfterCount === summary.cutterBeforeCount + 1
          && summary.tooltipVisible === true
          && summary.tooltipHidden === true
          && summary.tooltipHasText === true
          && summary.guideDelta > 1000
          && summary.safeDelta > 500
          && summary.perspectiveDelta > 1000
          && summary.flipOn === true
          && summary.flipOff === true
          && summary.middlePanStarted === true
          && summary.middlePanMoved === true
          && summary.middlePanEnded === true
          && summary.ctrlZoomStarted === true
          && summary.ctrlZoomIn === true
          && summary.ctrlZoomOut === true
          && summary.ctrlZoomEnded === true
          && summary.panShortcut === true
          && summary.onionRed > 0
          && summary.onionGreen > 0;
        fs.writeFileSync(resultPath, JSON.stringify(summary, null, 2), "utf8");
        console.log("TEST_MODIFIERS:" + JSON.stringify(summary));
        app.quit();
      } catch (err) {
        const failure = { ok: false, error: String(err && err.stack ? err.stack : err) };
        try { fs.writeFileSync(resultPath, JSON.stringify(failure, null, 2), "utf8"); } catch (_) { /* ignore */ }
        console.error("TEST_MODIFIERS_ERROR:", err);
        app.exit(1);
      }
    });
  }

  if (process.argv.includes("--test-state")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }

      const resultPath = path.join(os.homedir(), "Documents", "AnimationDesk", "test-state-result.json");
      try {
        let ready = false;
        const start = Date.now();
        while (Date.now() - start < 25000) {
          ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
          if (ready) break;
          await sleep(250);
        }
        if (!ready) throw new Error("app not ready");

        const raw = await mainWindow.webContents.executeJavaScript(`JSON.stringify((function () {
          try {
            var state = window.__AD_DEBUG__.state;
            var preview = null;
            for (var i = 0; i < state.layers.length; i++) {
              if (state.layers[i].reference) { preview = state.layers[i]; break; }
            }
            var loaded = 0;
            if (preview) {
              for (var j = 0; j < preview.drawings.length; j++) {
                if (preview.drawings[j].image) loaded++;
              }
            }
            return {
              ok: true,
              width: state.width,
              height: state.height,
              fps: state.fps,
              layers: state.layers.map(function (layer) {
                return { name: layer.name, reference: !!layer.reference, drawings: layer.drawings.length };
              }),
              previewDrawings: preview ? preview.drawings.length : 0,
              previewImagesLoaded: loaded,
              previewVisible: preview ? preview.visible : null,
              previewOpacity: preview ? preview.opacity : null
            };
          } catch (err) {
            return { ok: false, error: String(err && err.stack ? err.stack : err) };
          }
        })())`);

        const summary = JSON.parse(raw);
        fs.writeFileSync(resultPath, JSON.stringify(summary, null, 2), "utf8");
        console.log("TEST_STATE:" + JSON.stringify(summary));
        app.quit();
      } catch (err) {
        const failure = { ok: false, error: String(err && err.stack ? err.stack : err) };
        try { fs.writeFileSync(resultPath, JSON.stringify(failure, null, 2), "utf8"); } catch (_) { /* ignore */ }
        console.error("TEST_STATE_ERROR:", err);
        app.exit(1);
      }
    });
  }

  if (process.argv.includes("--test-paint")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }

      const resultPath = path.join(os.homedir(), "Documents", "AnimationDesk", "test-paint-result.json");
      try {
        let ready = false;
        const start = Date.now();
        while (Date.now() - start < 20000) {
          ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
          if (ready) break;
          await sleep(250);
        }
        if (!ready) throw new Error("app not ready");

        const raw = await mainWindow.webContents.executeJavaScript(`JSON.stringify((function () {
          try {
            var D = window.__AD_DEBUG__;
            var summary = {};

            function makeCanvas(fill) {
              var canvas = document.createElement('canvas');
              canvas.width = 32;
              canvas.height = 32;
              var ctx = canvas.getContext('2d');
              ctx.fillStyle = fill;
              ctx.fillRect(0, 0, 32, 32);
              return { canvas: canvas, ctx: ctx };
            }

            // Plain paint still works.
            var paint = makeCanvas('#ffffff');
            var paintAction = {
              tool: 'paint', action: 'fill', engine: 'pixel', color: '#00ff00',
              size: 1, opacity: 1, brushId: 'round', spacing: 25, tipAngle: 0, roundness: 100,
              tolerance: 0, gapClose: 0, points: [{ x: 16, y: 16 }]
            };
            var paintOk = D.floodFill(paint.ctx, paintAction);
            var painted = paint.ctx.getImageData(16, 16, 1, 1).data;

            // Unpaint erases the clicked region.
            var erase = makeCanvas('#ff0000');
            var eraseAction = {
              tool: 'paint', action: 'fill', engine: 'pixel', mode: 'unpaint', color: '#000000',
              size: 1, opacity: 1, brushId: 'round', spacing: 25, tipAngle: 0, roundness: 100,
              tolerance: 0, gapClose: 0, points: [{ x: 16, y: 16 }]
            };
            var eraseOk = D.floodFill(erase.ctx, eraseAction);
            var erased = erase.ctx.getImageData(16, 16, 1, 1).data;
            var erasedCorner = erase.ctx.getImageData(1, 1, 1, 1).data;
            summary.patchUrl = !!eraseAction.patchUrl;
            summary.bounds = eraseAction.bounds ? eraseAction.bounds.w : 0;

            // History replay of the unpaint uses destination-out.
            var replay = makeCanvas('#ff0000');
            D.drawRasterPatch(replay.ctx, eraseAction);
            var replayed = replay.ctx.getImageData(16, 16, 1, 1).data;

            // Ink recolors every line of the clicked color and leaves others alone.
            var inkDrawing = {
              strokes: [
                { tool: 'brush', color: '#000000', size: 4, opacity: 1, points: [{ x: 0, y: 0 }, { x: 32, y: 0 }] },
                { tool: 'brush', color: '#000000', size: 4, opacity: 1, points: [{ x: 0, y: 12 }, { x: 32, y: 12 }] },
                { tool: 'brush', color: '#ff0000', size: 4, opacity: 1, points: [{ x: 0, y: 24 }, { x: 32, y: 24 }] }
              ]
            };
            var inkCount = D.applyInk(inkDrawing, { x: 16, y: 0 }, '#0000ff');
            var inkMiss = D.applyInk(inkDrawing, { x: 16, y: 60 }, '#00ff00');
            summary.inkCount = inkCount;
            summary.inkColors = inkDrawing.strokes.map(function (s) { return s.color; });
            summary.inkMiss = inkMiss;

            // Hide lines renders only fills (and erasers), keeping the line pixels clear.
            var fillPatch = document.createElement('canvas');
            fillPatch.width = 16;
            fillPatch.height = 16;
            var fillCtx = fillPatch.getContext('2d');
            fillCtx.fillStyle = '#00ff00';
            fillCtx.fillRect(0, 0, 16, 16);
            var hideDrawing = {
              canvas: makeCanvas('#ffffff').canvas,
              strokes: [
                { tool: 'brush', color: '#000000', size: 2, opacity: 1, points: [{ x: 0, y: 2 }, { x: 31, y: 2 }] },
                { tool: 'paint', action: 'fill', color: '#00ff00', opacity: 1, rotation: 0,
                  bounds: { x: 0, y: 16, w: 16, h: 16 }, patchCanvas: fillPatch, points: [{ x: 8, y: 20 }] }
              ]
            };
            var hiddenCanvas = D.linesHiddenImage(hideDrawing);
            var hiddenCtx = hiddenCanvas.getContext('2d');
            var hiddenLine = hiddenCtx.getImageData(8, 2, 1, 1).data;
            var hiddenFill = hiddenCtx.getImageData(8, 20, 1, 1).data;
            summary.hiddenLineAlpha = hiddenLine[3];
            summary.hiddenFill = [hiddenFill[0], hiddenFill[1], hiddenFill[2], hiddenFill[3]];

            // The hide-lines flag travels in the TSV layer row (column 9).
            var hideLayer = null;
            for (var li = 0; li < D.state.layers.length; li++) {
              if (!D.state.layers[li].reference) { hideLayer = D.state.layers[li]; break; }
            }
            var hideBefore = hideLayer ? !!hideLayer.hideLines : null;
            if (hideLayer) hideLayer.hideLines = true;
            var manifestText = D.buildManifest();
            if (hideLayer) hideLayer.hideLines = hideBefore;
            var hideRow = manifestText.split('\\n').filter(function (line) {
              return hideLayer && line.indexOf('L\\t' + hideLayer.id + '\\t') === 0;
            })[0] || '';
            summary.manifestHideField = hideRow ? hideRow.split('\\t')[8] : null;

            // Palette: add/remove with persistence, then restore the test changes.
            var paletteBefore = D.state.palette.slice();
            var colorBefore = D.state.currentColor;
            D.setCurrentColor('#0a1b2c');
            D.addPaletteSwatch();
            summary.paletteAdded = D.state.palette.indexOf('#0a1b2c') >= 0;
            try {
              var savedPalette = JSON.parse(localStorage.getItem('ad.palette') || '[]');
              summary.paletteSaved = savedPalette.indexOf('#0a1b2c') >= 0;
            } catch (e) {
              summary.paletteSaved = null;
            }
            var paletteCountAfterAdd = D.state.palette.length;
            D.removePaletteSwatch();
            summary.paletteRemoved = paletteCountAfterAdd - D.state.palette.length;
            D.state.palette = paletteBefore;
            D.setCurrentColor(colorBefore || '#111111');
            D.savePaletteState();
            D.renderPalette();
            summary.paletteRestored = D.state.palette.length === paletteBefore.length;

            // Light table: pin a real drawing and resolve the target.
            var ltLayer = null;
            for (var ltl = 0; ltl < D.state.layers.length; ltl++) {
              var candidateLayer = D.state.layers[ltl];
              if (!candidateLayer.reference && candidateLayer.drawings.length) {
                ltLayer = candidateLayer;
                break;
              }
            }
            summary.lightTableTested = !!ltLayer;
            summary.lightTableOk = !summary.lightTableTested;
            if (summary.lightTableTested) {
              var ltBefore = {
                enabled: D.state.lightTable.enabled,
                layerId: D.state.lightTable.layerId,
                drawingName: D.state.lightTable.drawingName,
                opacity: D.state.lightTable.opacity
              };
              D.state.lightTable.enabled = true;
              D.state.lightTable.layerId = ltLayer.id;
              D.state.lightTable.drawingName = ltLayer.drawings[0].name;
              D.state.lightTable.opacity = 0.4;

              var ltTarget = D.lightTableTarget();
              summary.lightTableTarget = !!(ltTarget && ltTarget.drawing === ltLayer.drawings[0]);
              D.renderLightTableUi();
              summary.lightTableLayerOptions = document.getElementById('lighttable-layer').options.length;
              summary.lightTableDrawingOptions = document.getElementById('lighttable-drawing').options.length;
              D.drawLightTable();
              summary.lightTableDrawn = true;

              // Persistence: loading before layers exist keeps the pinned target.
              D.saveLightTableState();
              var ltLayersBackup = D.state.layers;
              D.state.layers = [];
              D.loadLightTableState();
              summary.lightTablePersisted = D.state.lightTable.layerId === ltLayer.id &&
                D.state.lightTable.drawingName === ltLayer.drawings[0].name;
              D.state.layers = ltLayersBackup;

              D.state.lightTable = ltBefore;
              D.saveLightTableState();
              D.renderLightTableUi();

              var nonReferenceLayers = D.state.layers.filter(function (layer) {
                return !layer.reference;
              }).length;
              summary.lightTableOk = summary.lightTableTarget === true &&
                summary.lightTableDrawn === true &&
                summary.lightTablePersisted === true &&
                summary.lightTableLayerOptions === nonReferenceLayers &&
                summary.lightTableDrawingOptions === ltLayer.drawings.length;
            }

            // Import image: builds a comp-sized layer with a base image.
            var imageCanvas = document.createElement('canvas');
            imageCanvas.width = 16;
            imageCanvas.height = 16;
            var imageCtx = imageCanvas.getContext('2d');
            imageCtx.fillStyle = '#ff00ff';
            imageCtx.fillRect(0, 0, 16, 16);

            var importCountBefore = D.state.layers.length;
            var importLayer = D.addImageLayer(imageCanvas, 'import-test.png');
            summary.importAdded = D.state.layers.length - importCountBefore;
            summary.importLayer = importLayer.name;
            summary.importBase = !!importLayer.drawings[0].baseImage;
            summary.importHasCanvas = !!importLayer.drawings[0].canvas;
            summary.importDuration = importLayer.drawings[0].duration;
            summary.importSelected = D.state.selectedLayerId === importLayer.id;
            var importManifest = D.buildManifest();
            var importRow = importManifest.split('\\n').filter(function (line) {
              return line.indexOf('L\\t' + importLayer.id + '\\t') === 0;
            })[0] || '';
            summary.importManifest = importRow !== '';
            summary.importHideField = importRow ? importRow.split('\\t')[8] : null;

            // Brush ring: hidden by default, sized to the brush at the current zoom.
            var ring = document.getElementById('brush-ring');
            var previewNode = document.getElementById('preview');
            var previewRect = previewNode.getBoundingClientRect();
            var savedTool = D.state.tool;
            D.state.tool = 'brush';
            D.hideBrushRing();
            summary.brushRingHidden = ring.hidden === true;
            D.updateBrushRing({
              clientX: previewRect.left + previewRect.width / 2,
              clientY: previewRect.top + previewRect.height / 2
            });
            summary.brushRingShown = ring.hidden === false;
            summary.brushRingWidth = Math.round(parseFloat(ring.style.width) || 0);
            var ringBrushSize = Number(document.getElementById('brush-size').value) || 12;
            summary.brushRingExpected = Math.round(
              Math.max(3, ringBrushSize * (previewRect.width / D.state.width))
            );
            D.hideBrushRing();
            summary.brushRingCleared = ring.hidden === true;
            D.state.tool = savedTool;

            // Close Gap / Invisible Stroke: barrier blocks flood fill but is not rendered.
            var gapBarrier = {
              tool: 'gap',
              points: [{ x: 16, y: 0 }, { x: 16, y: 32 }],
              size: 3,
              color: '#ff2fa0'
            };
            var gapFillAction = {
              tool: 'paint', action: 'fill', engine: 'pixel', color: '#ff0000',
              size: 1, opacity: 1, brushId: 'round', spacing: 25, tipAngle: 0,
              roundness: 100, tolerance: 0, gapClose: 0, points: [{ x: 8, y: 16 }]
            };
            var gapCanvas = document.createElement('canvas');
            gapCanvas.width = 32;
            gapCanvas.height = 32;
            var gapCtx = gapCanvas.getContext('2d');
            var gapFillOk = D.floodFill(gapCtx, gapFillAction, { strokes: [gapBarrier] });
            var gapLeft = gapCtx.getImageData(8, 16, 1, 1).data;
            var gapRight = gapCtx.getImageData(24, 16, 1, 1).data;
            summary.gapFillOk = gapFillOk === true;
            summary.gapLeftFilled = gapLeft[0] === 255 && gapLeft[3] === 255;
            summary.gapRightBlocked = gapRight[3] === 0;

            var overlayCanvas = document.createElement('canvas');
            overlayCanvas.width = 32;
            overlayCanvas.height = 32;
            D.drawBarrierHelpers(overlayCanvas.getContext('2d'), {
              strokes: [{ tool: 'gap', points: [{ x: 16, y: 16 }], size: 3 }]
            });
            summary.barrierOverlay =
              overlayCanvas.getContext('2d').getImageData(16, 16, 1, 1).data[3] > 0;

            var captureLayer = null;
            for (var cl = 0; cl < D.state.layers.length; cl++) {
              var candidate = D.state.layers[cl];
              if (!candidate.reference && candidate.id === D.state.selectedLayerId &&
                  candidate.drawings[D.state.selectedDrawingIndex]) {
                captureLayer = candidate;
                break;
              }
            }
            if (!captureLayer) {
              for (var cl2 = 0; cl2 < D.state.layers.length; cl2++) {
                if (!D.state.layers[cl2].reference && D.state.layers[cl2].drawings.length) {
                  captureLayer = D.state.layers[cl2];
                  D.state.selectedLayerId = captureLayer.id;
                  D.state.selectedDrawingIndex = 0;
                  break;
                }
              }
            }
            summary.gapCaptureTested = !!captureLayer;
            summary.gapCaptureOk = !summary.gapCaptureTested;
            if (captureLayer) {
              var captureDrawing = captureLayer.drawings[D.state.selectedDrawingIndex];
              var gapCountBefore = captureDrawing.strokes.length;
              var captureRect = previewNode.getBoundingClientRect();
              var gapX = captureRect.left + captureRect.width * 0.5;
              var gapY1 = captureRect.top + captureRect.height * 0.2;
              var gapY2 = captureRect.top + captureRect.height * 0.8;
              D.state.tool = 'gap';
              previewNode.dispatchEvent(new PointerEvent('pointerdown', {
                bubbles: true, cancelable: true, pointerId: 95, pointerType: 'pen',
                clientX: gapX, clientY: gapY1, pressure: 0.5, button: 0
              }));
              previewNode.dispatchEvent(new PointerEvent('pointermove', {
                bubbles: true, cancelable: true, pointerId: 95, pointerType: 'pen',
                clientX: gapX, clientY: gapY2, pressure: 0.5
              }));
              previewNode.dispatchEvent(new PointerEvent('pointerup', {
                bubbles: true, cancelable: true, pointerId: 95, pointerType: 'pen',
                clientX: gapX, clientY: gapY2, pressure: 0.5, button: 0
              }));
              var gapStroke = captureDrawing.strokes[captureDrawing.strokes.length - 1];
              summary.gapCaptureAdded = captureDrawing.strokes.length === gapCountBefore + 1;
              summary.gapCaptureTool = gapStroke ? gapStroke.tool : null;
              summary.gapCapturePoints = gapStroke ? gapStroke.points.length : 0;
              D.state.tool = savedTool;
              D.drawPreview();
              summary.gapCaptureOk = summary.gapCaptureAdded === true &&
                summary.gapCaptureTool === 'gap' && summary.gapCapturePoints === 2;
            }

            summary.paintOk = paintOk === true;
            summary.painted = [painted[0], painted[1], painted[2], painted[3]];
            summary.eraseOk = eraseOk === true;
            summary.erased = [erased[0], erased[1], erased[2], erased[3]];
            summary.erasedCornerAlpha = erasedCorner[3];
            summary.replayAlpha = replayed[3];

            summary.ok = summary.paintOk === true
              && summary.painted[0] === 0 && summary.painted[1] === 255 && summary.painted[3] === 255
              && summary.eraseOk === true
              && summary.erased[3] === 0
              && summary.erasedCornerAlpha === 0
              && summary.replayAlpha === 0
              && summary.patchUrl === true
              && summary.bounds === 32
              && summary.inkCount === 2
              && summary.inkColors[0] === '#0000ff'
              && summary.inkColors[1] === '#0000ff'
              && summary.inkColors[2] === '#ff0000'
              && summary.inkMiss === 0
              && summary.hiddenLineAlpha === 0
              && summary.hiddenFill[0] === 0
              && summary.hiddenFill[1] === 255
              && summary.hiddenFill[3] === 255
              && summary.manifestHideField === '1'
              && summary.paletteAdded === true
              && summary.paletteSaved === true
              && summary.paletteRemoved === 1
              && summary.paletteRestored === true
              && summary.lightTableOk === true
              && summary.importAdded === 1
              && summary.importLayer === 'import-test'
              && summary.importBase === true
              && summary.importHasCanvas === true
              && summary.importDuration >= 1
              && summary.importSelected === true
              && summary.importManifest === true
              && summary.importHideField === '0'
              && summary.brushRingHidden === true
              && summary.brushRingShown === true
              && summary.brushRingWidth === summary.brushRingExpected
              && summary.brushRingCleared === true
              && summary.gapFillOk === true
              && summary.gapLeftFilled === true
              && summary.gapRightBlocked === true
              && summary.barrierOverlay === true
              && summary.gapCaptureOk === true;

            return summary;
          } catch (err) {
            return { ok: false, error: String(err && err.stack ? err.stack : err) };
          }
        })())`);

        const summary = JSON.parse(raw);
        fs.writeFileSync(resultPath, JSON.stringify(summary, null, 2), "utf8");
        console.log("TEST_PAINT:" + JSON.stringify(summary));
        app.quit();
      } catch (err) {
        const failure = { ok: false, error: String(err && err.stack ? err.stack : err) };
        try { fs.writeFileSync(resultPath, JSON.stringify(failure, null, 2), "utf8"); } catch (_) { /* ignore */ }
        console.error("TEST_PAINT_ERROR:", err);
        app.exit(1);
      }
    });
  }

  if (process.argv.includes("--test-vertex")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }

      const resultPath = path.join(os.homedir(), "Documents", "AnimationDesk", "test-vertex-result.json");
      try {
        let ready = false;
        const start = Date.now();
        while (Date.now() - start < 20000) {
          ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
          if (ready) break;
          await sleep(250);
        }
        if (!ready) throw new Error("app not ready");

        const raw = await mainWindow.webContents.executeJavaScript(`JSON.stringify((function () {
          try {
            var D = window.__AD_DEBUG__;
            var summary = {};
            var layer = null;

            for (var i = 0; i < D.state.layers.length; i++) {
              var candidate = D.state.layers[i];
              if (!candidate.reference && candidate.drawings.length) {
                layer = candidate;
                break;
              }
            }
            if (!layer) return { ok: false, error: "sem layer de desenho" };

            var drawing = layer.drawings[0];
            D.state.selectedLayerId = layer.id;
            D.state.selectedDrawingIndex = 0;
            D.state.currentFrame = 0;
            if (!drawing.strokes) drawing.strokes = [];

            var stroke = {
              id: 'test-vertex-stroke',
              tool: 'brush',
              engine: 'vector',
              color: '#111111',
              size: 4,
              opacity: 1,
              brushId: 'round',
              spacing: 25,
              tipAngle: 0,
              roundness: 100,
              points: []
            };
            for (var p = 0; p < 6; p++) {
              stroke.points.push({ x: 100 + p * 30, y: 100 + (p % 2) * 20, pressure: 0.5 });
            }
            drawing.strokes.push(stroke);
            var strokeIndex = drawing.strokes.length - 1;
            D.state.selectedStrokeIndex = strokeIndex;
            D.state.selectedStrokeIndices = [strokeIndex];

            D.setSelectedVertices([0, 2, 4], stroke);
            summary.selected = D.state.selectedVertexIndices.slice();
            summary.active = D.state.selectedVertexIndex;

            D.toggleSelectedVertex(2, stroke);
            summary.afterToggleOff = D.state.selectedVertexIndices.slice();
            D.toggleSelectedVertex(1, stroke);
            summary.afterToggleOn = D.state.selectedVertexIndices.slice();

            var before = stroke.points.map(function (point) {
              return { x: point.x, y: point.y };
            });
            D.nudgeSelectedVertex(5, 7);
            summary.moved = [0, 1, 4].every(function (index) {
              return stroke.points[index].x === before[index].x + 5 &&
                stroke.points[index].y === before[index].y + 7;
            });
            summary.untouched = stroke.points[2].x === before[2].x &&
              stroke.points[2].y === before[2].y;

            D.setSelectedVertices([0, 3], stroke);
            D.setSelectedVertexWidth(13, false);
            summary.widths = [stroke.points[0].width, stroke.points[3].width];

            D.setSelectedVertices([1, 2], stroke);
            var countBefore = stroke.points.length;
            D.removeSelectedVertex();
            summary.removedCount = countBefore - stroke.points.length;
            summary.removedSelection = D.state.selectedVertexIndices.length;

            drawing.strokes.pop();
            D.state.selectedStrokeIndex = -1;
            D.state.selectedStrokeIndices = [];
            D.state.selectedVertexIndex = -1;
            D.state.selectedVertexIndices = [];
            D.drawPreview();

            summary.ok = summary.selected.join(',') === '0,2,4' &&
              summary.active === 4 &&
              summary.afterToggleOff.join(',') === '0,4' &&
              summary.afterToggleOn.join(',') === '0,1,4' &&
              summary.moved === true &&
              summary.untouched === true &&
              summary.widths[0] === 13 &&
              summary.widths[1] === 13 &&
              summary.removedCount === 2 &&
              summary.removedSelection === 0;

            return summary;
          } catch (err) {
            return { ok: false, error: String(err && err.stack ? err.stack : err) };
          }
        })())`);

        const summary = JSON.parse(raw);
        fs.writeFileSync(resultPath, JSON.stringify(summary, null, 2), "utf8");
        console.log("TEST_VERTEX:" + JSON.stringify(summary));
        app.quit();
      } catch (err) {
        const failure = { ok: false, error: String(err && err.stack ? err.stack : err) };
        try { fs.writeFileSync(resultPath, JSON.stringify(failure, null, 2), "utf8"); } catch (_) { /* ignore */ }
        console.error("TEST_VERTEX_ERROR:", err);
        app.exit(1);
      }
    });
  }

  if (process.argv.includes("--test-new-project")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }

      const resultPath = path.join(os.homedir(), "Documents", "AnimationDesk", "test-new-project-result.json");
      try {
        let ready = false;
        const start = Date.now();
        while (Date.now() - start < 20000) {
          ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
          if (ready) break;
          await sleep(250);
        }
        if (!ready) throw new Error("app not ready");

        const raw = await mainWindow.webContents.executeJavaScript(`JSON.stringify((function () {
          try {
            var D = window.__AD_DEBUG__;
            var state = D.state;
            var drawing = state.layers[0] && state.layers[0].drawings[0];
            var fs = require("fs");
            var path = require("path");
            var summary = {
              layerCount: state.layers.length,
              drawingDuration: drawing ? drawing.duration : -1,
              width: state.width,
              height: state.height,
              fps: state.fps,
              sourceFolder: state.sourceFolder,
              manifestCreated: fs.existsSync(path.join(state.sourceFolder || "", "project.tsv"))
            };
            summary.ok = summary.layerCount === 1 &&
              summary.drawingDuration === 90 &&
              summary.width === 1920 &&
              summary.height === 1080 &&
              summary.fps === 30 &&
              summary.manifestCreated === false;
            return summary;
          } catch (err) {
            return { ok: false, error: String(err && err.stack ? err.stack : err) };
          }
        })())`);

        const summary = JSON.parse(raw);
        summary.sourceFolderOk = !!summary.sourceFolder &&
          path.resolve(summary.sourceFolder) === path.resolve(projectDir);
        summary.ok = summary.ok === true && summary.sourceFolderOk === true;
        fs.writeFileSync(resultPath, JSON.stringify(summary, null, 2), "utf8");
        console.log("TEST_NEW_PROJECT:" + JSON.stringify(summary));
        app.quit();
      } catch (err) {
        const failure = { ok: false, error: String(err && err.stack ? err.stack : err) };
        try { fs.writeFileSync(resultPath, JSON.stringify(failure, null, 2), "utf8"); } catch (_) { /* ignore */ }
        console.error("TEST_NEW_PROJECT_ERROR:", err);
        app.exit(1);
      }
    });
  }

  if (process.argv.includes("--test-preview")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }

      const resultPath = path.join(os.homedir(), "Documents", "AnimationDesk", "test-preview-result.json");
      try {
        let ready = false;
        const start = Date.now();
        while (Date.now() - start < 20000) {
          ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
          if (ready) break;
          await sleep(250);
        }
        if (!ready) throw new Error("app not ready");

        const raw = await mainWindow.webContents.executeJavaScript(`JSON.stringify((function () {
          try {
            var D = window.__AD_DEBUG__;
            var state = D.state;
            var fs = require('fs');
            var path = require('path');
            var os = require('os');
            var dir = path.join(os.tmpdir(), 'ad-preview-test');
            fs.mkdirSync(dir, { recursive: true });

            var previewDir = path.join(dir, 'preview');
            fs.mkdirSync(previewDir, { recursive: true });

            var summary = {};
            var files = [];
            for (var i = 1; i <= 3; i++) {
              var name = 'frame_' + ('000' + i).slice(-4) + '.png';
              var canvas = document.createElement('canvas');
              canvas.width = 16;
              canvas.height = 16;
              var ctx = canvas.getContext('2d');
              ctx.fillStyle = i === 1 ? '#ff0000' : (i === 2 ? '#00ff00' : '#0000ff');
              ctx.fillRect(0, 0, 16, 16);
              var data = canvas.toDataURL('image/png').split(',')[1];
              fs.writeFileSync(path.join(previewDir, name), Buffer.from(data, 'base64'));
              files.push({ file: name, duration: 1, frame: i - 1 });
            }
            fs.writeFileSync(path.join(previewDir, 'preview.json'), JSON.stringify({
              width: 16, height: 16, fps: 24, frameCount: 3, frames: files
            }), 'utf8');

            D.removeCompPreviewLayer();
            var loaded = D.loadCompPreviewLayer(dir, { silent: true });
            var layer = null;
            for (var li = 0; li < state.layers.length; li++) {
              if (state.layers[li].reference) { layer = state.layers[li]; break; }
            }

            summary.loaded = loaded;
            summary.hasLayer = !!layer;
            summary.layerName = layer ? layer.name : null;
            summary.locked = layer ? layer.locked : null;
            summary.reference = layer ? layer.reference : null;
            summary.drawings = layer ? layer.drawings.length : 0;
            summary.duration = D.sceneDurationFrames();

            var manifest = D.buildManifest();
            summary.manifestHasPreview = manifest.indexOf('ae-comp-preview') >= 0;
            var strokeData = D.buildStrokeData({});
            summary.strokeHasPreview = JSON.stringify(strokeData).indexOf('ae-comp-preview') >= 0;

            D.removeCompPreviewLayer();
            try { fs.rmSync(previewDir, { recursive: true, force: true }); } catch (e) {}

            summary.ok = summary.loaded === true
              && summary.hasLayer === true
              && summary.layerName === 'AE Comp Preview'
              && summary.locked === true
              && summary.reference === true
              && summary.drawings === 3
              && summary.duration >= 3
              && summary.manifestHasPreview === false
              && summary.strokeHasPreview === false;

            return summary;
          } catch (err) {
            return { ok: false, error: String(err && err.stack ? err.stack : err) };
          }
        })())`);

        const summary = JSON.parse(raw);
        fs.writeFileSync(resultPath, JSON.stringify(summary, null, 2), "utf8");
        console.log("TEST_PREVIEW:" + JSON.stringify(summary));
        app.quit();
      } catch (err) {
        const failure = { ok: false, error: String(err && err.stack ? err.stack : err) };
        try { fs.writeFileSync(resultPath, JSON.stringify(failure, null, 2), "utf8"); } catch (_) { /* ignore */ }
        console.error("TEST_PREVIEW_ERROR:", err);
        app.exit(1);
      }
    });
  }

  if (process.argv.includes("--test-comp")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }

      const resultPath = path.join(os.homedir(), "Documents", "AnimationDesk", "test-comp-result.json");
      try {
        let ready = false;
        const start = Date.now();
        while (Date.now() - start < 20000) {
          ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
          if (ready) break;
          await sleep(250);
        }
        if (!ready) throw new Error("app not ready");

        const raw = await mainWindow.webContents.executeJavaScript(`JSON.stringify((function () {
          try {
            var D = window.__AD_DEBUG__;
            var state = D.state;
            var fs = require('fs');
            var path = require('path');
            var dir = state.sourceFolder;
            if (!dir) return { ok: false, error: 'sem projectDir' };

            var compPath = path.join(dir, 'comp.json');
            var manifestPath = path.join(dir, 'project.tsv');
            var hadComp = fs.existsSync(compPath);
            var compBackup = hadComp ? fs.readFileSync(compPath, 'utf8') : null;
            var manifestBackup = fs.readFileSync(manifestPath, 'utf8');

            var summary = {};
            fs.writeFileSync(compPath, JSON.stringify({
              width: 1920, height: 1080, fps: 30, durationFrames: 90
            }), 'utf8');

            var saved = window.__AD_SAVE_PROJECT__();
            summary.saved = !!(saved && !saved.error);

            var manifest = fs.readFileSync(manifestPath, 'utf8');
            var lines = manifest.split(/\\r?\\n/);
            var cLine = null;
            for (var i = 0; i < lines.length; i++) {
              if (lines[i].indexOf('C\\t') === 0) { cLine = lines[i]; break; }
            }
            var parts = cLine ? cLine.split('\\t') : [];
            summary.width = Number(parts[1]);
            summary.height = Number(parts[2]);
            summary.fps = Number(parts[3]);
            summary.stateWidth = state.width;
            summary.stateHeight = state.height;
            summary.stateFps = state.fps;
            summary.fpsInput = document.getElementById('fps').value;
            summary.fpsDisabled = document.getElementById('fps').disabled;

            // Restore the project files.
            fs.writeFileSync(manifestPath, manifestBackup, 'utf8');
            if (hadComp) fs.writeFileSync(compPath, compBackup, 'utf8');
            else if (fs.existsSync(compPath)) fs.unlinkSync(compPath);

            summary.ok = summary.saved === true
              && summary.width === 1920
              && summary.height === 1080
              && summary.fps === 30
              && summary.stateWidth === 1920
              && summary.stateHeight === 1080
              && summary.stateFps === 30
              && summary.fpsDisabled === true
              && summary.fpsInput === '30';

            return summary;
          } catch (err) {
            return { ok: false, error: String(err && err.stack ? err.stack : err) };
          }
        })())`);

        const summary = JSON.parse(raw);
        fs.writeFileSync(resultPath, JSON.stringify(summary, null, 2), "utf8");
        console.log("TEST_COMP:" + JSON.stringify(summary));
        app.quit();
      } catch (err) {
        const failure = { ok: false, error: String(err && err.stack ? err.stack : err) };
        try { fs.writeFileSync(resultPath, JSON.stringify(failure, null, 2), "utf8"); } catch (_) { /* ignore */ }
        console.error("TEST_COMP_ERROR:", err);
        app.exit(1);
      }
    });
  }

  if (process.argv.includes("--test-layout")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }

      const resultPath = path.join(os.homedir(), "Documents", "AnimationDesk", "test-layout-result.json");
      try {
        let ready = false;
        const start = Date.now();
        while (Date.now() - start < 20000) {
          ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
          if (ready) break;
          await sleep(250);
        }
        if (!ready) throw new Error("app not ready");

        const raw = await mainWindow.webContents.executeJavaScript(`JSON.stringify((function () {
          try {
            var D = window.__AD_DEBUG__;
            var summary = {};
            var root = document.documentElement;
            var inspector = document.getElementById('right-dock');
            var dock = document.getElementById('bottom-dock');

            function varValue(name) {
              return getComputedStyle(root).getPropertyValue(name).trim();
            }

            D.toggleSidebar(false);
            D.setSidebarWidth(340);
            summary.sidebarVar = varValue('--sidebar-w');
            summary.sidebarWidth = Math.round(inspector.getBoundingClientRect().width);

            D.setDockHeight(300);
            summary.dockVar = varValue('--dock-h');
            summary.dockHeight = Math.round(dock.getBoundingClientRect().height);

            D.toggleSidebar(true);
            summary.collapsedClass = document.body.classList.contains('sidebar-collapsed');
            summary.inspectorHidden = getComputedStyle(inspector).display === 'none';
            D.toggleSidebar(false);
            summary.inspectorVisible = getComputedStyle(inspector).display !== 'none';

            var logPanel = document.querySelector('[data-panel="log"]');
            D.floatPanel(logPanel);
            summary.floating = logPanel.classList.contains('floating');
            summary.placeholder = !!document.querySelector('.dock-placeholder[data-for="log"]');
            var rect = logPanel.getBoundingClientRect();
            summary.floatRect = { w: Math.round(rect.width), h: Math.round(rect.height) };

            D.dockPanel(logPanel);
            summary.dockedBack = !logPanel.classList.contains('floating') &&
              !document.querySelector('.dock-placeholder[data-for="log"]');

            var tools = document.getElementById('tool-palette');
            D.setToolsWidth(78);
            summary.toolsVar = varValue('--tools-w');
            summary.toolsDockWidth = Math.round(tools.getBoundingClientRect().width);
            D.floatToolPalette();
            summary.toolsFloating = tools.classList.contains('floating');
            summary.toolsBodyClass = document.body.classList.contains('tools-floating');
            summary.toolsWidth = Math.round(tools.getBoundingClientRect().width);
            D.dockToolPalette();
            summary.toolsDocked = !tools.classList.contains('floating') &&
              !document.body.classList.contains('tools-floating');

            // Short workspace: 1 column, icons shrink; wider bar gives more columns.
            D.setToolsWidth(46);
            D.setDockHeight(480);
            D.applyToolsFit();
            summary.toolsFitVar = varValue('--tools-effective');
            summary.toolsFitCols = tools.style.getPropertyValue('--tool-cols');
            summary.toolsFitSize = tools.style.getPropertyValue('--tool-size');
            summary.toolsFitMulti = tools.classList.contains('tools-multi');
            summary.toolsFitTight = tools.classList.contains('tools-tight');

            // Force an extremely short workspace: the scrolling fallback must kick in.
            D.setDockHeight(700);
            D.setToolsWidth(46);
            D.applyToolsFit();
            summary.toolsOverflowTight = tools.classList.contains('tools-tight');
            summary.toolsOverflowSize = tools.style.getPropertyValue('--tool-size');
            D.setDockHeight(480);
            D.applyToolsFit();
            summary.toolsRestoredTight = tools.classList.contains('tools-tight');

            D.setDockHeight(300);
            D.setToolsWidth(114);
            D.applyToolsFit();
            summary.toolsWideCols = tools.style.getPropertyValue('--tool-cols');
            summary.toolsWideSize = tools.style.getPropertyValue('--tool-size');
            summary.toolsWideMulti = tools.classList.contains('tools-multi');
            summary.toolsWideTight = tools.classList.contains('tools-tight');

            var saved = JSON.parse(localStorage.getItem('ad.layout') || 'null');
            summary.persistedWidth = saved ? saved.sidebarWidth : null;
            summary.persistedDock = saved ? saved.dockHeight : null;
            summary.panelOrder = saved && Array.isArray(saved.panelOrder) ? saved.panelOrder : null;

            summary.ok = summary.sidebarVar === '340px'
              && summary.sidebarWidth === 340
              && summary.dockVar === '300px'
              && summary.dockHeight === 300
              && summary.collapsedClass === true
              && summary.inspectorHidden === true
              && summary.inspectorVisible === true
              && summary.floating === true
              && summary.placeholder === true
              && summary.floatRect.w >= 260
              && summary.dockedBack === true
              && summary.toolsFloating === true
              && summary.toolsBodyClass === true
              && summary.toolsWidth >= 40
              && summary.toolsDocked === true
              && summary.toolsVar === '78px'
              && summary.toolsDockWidth === 78
              && summary.toolsFitVar === '46px'
              && summary.toolsFitCols === '1'
              && parseInt(summary.toolsFitSize, 10) >= 20
              && parseInt(summary.toolsFitSize, 10) <= 32
              && summary.toolsFitMulti === false
              && summary.toolsOverflowTight === true
              && summary.toolsOverflowSize === '20px'
              && summary.toolsWideCols === '3'
              && summary.toolsWideSize === '32px'
              && summary.toolsWideMulti === true
              && summary.toolsWideTight === false
              && summary.persistedWidth === 340
              && summary.persistedDock === 300
              && summary.panelOrder && summary.panelOrder.length === 6;

            D.resetLayout();
            return summary;
          } catch (err) {
            return { ok: false, error: String(err && err.stack ? err.stack : err) };
          }
        })())`);

        const summary = JSON.parse(raw);
        fs.writeFileSync(resultPath, JSON.stringify(summary, null, 2), "utf8");
        console.log("TEST_LAYOUT:" + JSON.stringify(summary));
        app.quit();
      } catch (err) {
        const failure = { ok: false, error: String(err && err.stack ? err.stack : err) };
        try { fs.writeFileSync(resultPath, JSON.stringify(failure, null, 2), "utf8"); } catch (_) { /* ignore */ }
        console.error("TEST_LAYOUT_ERROR:", err);
        app.exit(1);
      }
    });
  }

  if (process.argv.includes("--test-xsheet")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }

      const resultPath = path.join(os.homedir(), "Documents", "AnimationDesk", "test-xsheet-result.json");
      try {
        let ready = false;
        const start = Date.now();
        while (Date.now() - start < 15000) {
          ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
          if (ready) break;
          await sleep(250);
        }
        if (!ready) throw new Error("app not ready");

        const raw = await mainWindow.webContents.executeJavaScript(`JSON.stringify((function () {
          try {
            var D = window.__AD_DEBUG__;
            var state = D.state;
            var summary = {};

            if (!state.layers.length || !state.layers[0].drawings.length) {
              return { ok: false, error: 'sem layers/drawings' };
            }

            // Timeline block resize: drag the right edge of the first block.
            D.setTimelineView('timeline');
            var firstBlock = document.querySelector('.frame-grid .drawing-block');
            var resizeHandle = firstBlock ? firstBlock.querySelector('.drawing-resize') : null;
            var timeDurBefore = state.layers[0] && state.layers[0].drawings[0]
              ? state.layers[0].drawings[0].duration : -1;
            if (resizeHandle) {
              var rh = resizeHandle.getBoundingClientRect();
              var rx = rh.left + 3;
              var ry = rh.top + Math.max(4, rh.height / 2);
              resizeHandle.dispatchEvent(new PointerEvent('pointerdown', {
                bubbles: true, cancelable: true, pointerId: 72, pointerType: 'mouse',
                clientX: rx, clientY: ry, button: 0
              }));
              document.dispatchEvent(new PointerEvent('pointermove', {
                bubbles: true, cancelable: true, pointerId: 72, pointerType: 'mouse',
                clientX: rx + 44, clientY: ry
              }));
              document.dispatchEvent(new PointerEvent('pointerup', {
                bubbles: true, cancelable: true, pointerId: 72, pointerType: 'mouse',
                clientX: rx + 44, clientY: ry, button: 0
              }));
            }
            summary.timelineDragBefore = timeDurBefore;
            summary.timelineDragAfter = state.layers[0] && state.layers[0].drawings[0]
              ? state.layers[0].drawings[0].duration : -1;

            D.setTimelineView('xsheet');

            var area = document.getElementById('xsheet-area');
            var timelineBody = document.querySelector('.timeline-body');
            var table = document.getElementById('xsheet-table');
            var total = D.sceneDurationFrames();

            summary.xsheetVisible = area && !area.hidden;
            summary.timelineHidden = timelineBody && timelineBody.hidden;
            summary.rows = table.querySelectorAll('tbody tr').length;
            summary.totalFrames = total;
            summary.headColumns = table.querySelectorAll('thead th').length;
            summary.layerCount = state.layers.length;
            summary.startCells = table.querySelectorAll('tbody td.start').length;
            summary.holdCells = table.querySelectorAll('tbody td.hold').length;
            summary.drawingCount = state.layers.reduce(function (sum, layer) {
              return sum + layer.drawings.length;
            }, 0);

            var currentRow = table.querySelector('tbody tr.current');
            summary.currentRowBefore = currentRow ? Number(currentRow.dataset.frame) : -1;

            // Click a hold cell: frame stays, drawing gets selected.
            var holdCell = table.querySelector('tbody td.hold');
            var holdFrame = holdCell ? Number(holdCell.dataset.frame) : -1;
            if (holdCell) {
              holdCell.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            }
            summary.holdFrame = holdFrame;
            summary.frameAfterHoldClick = state.currentFrame;
            var currentRowAfter = table.querySelector('tbody tr.current');
            summary.currentRowFrame = currentRowAfter ? Number(currentRowAfter.dataset.frame) : -1;

            var layer = null;
            for (var li = 0; li < state.layers.length; li++) {
              if (state.layers[li].id === state.selectedLayerId) { layer = state.layers[li]; break; }
            }
            var drawing = layer ? layer.drawings[state.selectedDrawingIndex] : null;
            summary.selectedDrawing = drawing ? drawing.name : null;
            summary.selectedCoversFrame = false;
            if (layer && drawing) {
              var cursor = 0;
              for (var di = 0; di < layer.drawings.length; di++) {
                var item = layer.drawings[di];
                if (item === drawing) {
                  summary.selectedCoversFrame = holdFrame >= cursor && holdFrame < cursor + item.duration;
                  break;
                }
                cursor += item.duration;
              }
            }

            // Exposure presets.
            document.querySelector('[data-set-exposure="2"]').click();
            summary.exposureAfter2 = drawing ? drawing.duration : -1;

            document.getElementById('btn-exposure-plus').click();
            summary.exposureAfterPlus = drawing ? drawing.duration : -1;

            document.getElementById('btn-exposure-minus').click();
            summary.exposureAfterMinus = drawing ? drawing.duration : -1;

            // Xsheet drag: adjust exposure by dragging a start cell vertically.
            var startCell = table.querySelector('tbody td.start');
            var dragBefore = drawing ? drawing.duration : -1;
            if (startCell) {
              var cellRect = startCell.getBoundingClientRect();
              var startY = cellRect.top + 4;
              startCell.dispatchEvent(new PointerEvent('pointerdown', {
                bubbles: true, cancelable: true, pointerId: 71, pointerType: 'mouse',
                clientX: cellRect.left + 6, clientY: startY, button: 0
              }));
              document.dispatchEvent(new PointerEvent('pointermove', {
                bubbles: true, cancelable: true, pointerId: 71, pointerType: 'mouse',
                clientX: cellRect.left + 6, clientY: startY + cellRect.height * 2
              }));
              document.dispatchEvent(new PointerEvent('pointerup', {
                bubbles: true, cancelable: true, pointerId: 71, pointerType: 'mouse',
                clientX: cellRect.left + 6, clientY: startY + cellRect.height * 2, button: 0
              }));
            }
            summary.exposureDragBefore = dragBefore;
            summary.exposureDragAfter = drawing ? drawing.duration : -1;

            // Key + Clear exposure buttons.
            document.getElementById('btn-key').click();
            summary.keyMark = drawing ? drawing.mark : null;
            document.getElementById('btn-key').click();
            summary.keyMarkOff = drawing ? drawing.mark : null;

            // Drawing rename + unique suffix on conflict.
            var nameField = document.getElementById('drawing-name');
            var otherDrawing = null;
            for (var ndi = 0; ndi < layer.drawings.length; ndi++) {
              if (layer.drawings[ndi] !== drawing) { otherDrawing = layer.drawings[ndi]; break; }
            }
            nameField.value = 'renamed_test';
            nameField.dispatchEvent(new Event('change', { bubbles: true }));
            summary.renamed = drawing ? drawing.name : null;

            var conflictName = otherDrawing ? otherDrawing.name : 'renamed_test';
            nameField.value = conflictName;
            nameField.dispatchEvent(new Event('change', { bubbles: true }));
            summary.renameConflict = drawing ? drawing.name : null;
            summary.renameUniqueOk = !!drawing && drawing.name !== conflictName &&
              layer.drawings.filter(function (item) {
                return item.name === drawing.name;
              }).length === 1;

            var confirmBackup = window.confirm;
            window.confirm = function () { return true; };
            document.getElementById('btn-clear').click();
            window.confirm = confirmBackup;
            summary.clearedPath = drawing ? drawing.path : null;
            summary.clearedStrokes = drawing ? drawing.strokes.length : -1;
            summary.clearedHasCanvas = !!(drawing && drawing.canvas);

            // Insert / Overwrite mode.
            var modeBefore = state.exposureMode;
            var countBefore = layer ? layer.drawings.length : -1;
            document.getElementById('btn-exposure-mode').click();
            var modeAfter = state.exposureMode;
            document.getElementById('btn-add-drawing').click();
            var countAfter = layer ? layer.drawings.length : -1;
            var modeLabel = document.getElementById('btn-exposure-mode').textContent;

            summary.modeBefore = modeBefore;
            summary.modeAfter = modeAfter;
            summary.countBeforeOverwrite = countBefore;
            summary.countAfterOverwrite = countAfter;
            summary.modeLabel = modeLabel;

            // Toolbar must be clickable (the canvas used to overlap it).
            summary.toolbarHits = {};
            ['view-timeline', 'view-xsheet', 'btn-add-layer', 'btn-hold'].forEach(function (id) {
              var node = document.getElementById(id);
              if (!node) { summary.toolbarHits[id] = 'missing'; return; }
              var nr = node.getBoundingClientRect();
              var hit = document.elementFromPoint(nr.x + nr.width / 2, nr.y + nr.height / 2);
              summary.toolbarHits[id] = hit ? (hit.id || String(hit.className)) : null;
            });

            // Restore insert mode for the next run.
            document.getElementById('btn-exposure-mode').click();

            D.setTimelineView('timeline');
            summary.xsheetHiddenAfterToggle = area.hidden;
            summary.timelineVisibleAfterToggle = !timelineBody.hidden;

            // Timeline reorder: drag the first block past the second one.
            var reorderRow = document.querySelector('.frame-row[data-layer-id="' + layer.id + '"]');
            var reorderBlocks = reorderRow ? reorderRow.querySelectorAll('.drawing-block') : [];
            summary.reorderFrom = layer.drawings.slice(0, 3).map(function (d) {
              return d.name;
            }).join(',');
            if (reorderBlocks.length >= 3) {
              var firstRect = reorderBlocks[0].getBoundingClientRect();
              var thirdRect = reorderBlocks[2].getBoundingClientRect();
              var sx = firstRect.left + Math.min(10, firstRect.width / 2);
              var sy = firstRect.top + firstRect.height / 2;
              var tx = thirdRect.left + 2;
              reorderBlocks[0].dispatchEvent(new PointerEvent('pointerdown', {
                bubbles: true, cancelable: true, pointerId: 73, pointerType: 'mouse',
                clientX: sx, clientY: sy, button: 0
              }));
              document.dispatchEvent(new PointerEvent('pointermove', {
                bubbles: true, cancelable: true, pointerId: 73, pointerType: 'mouse',
                clientX: sx + 12, clientY: sy
              }));
              document.dispatchEvent(new PointerEvent('pointermove', {
                bubbles: true, cancelable: true, pointerId: 73, pointerType: 'mouse',
                clientX: tx, clientY: sy
              }));
              document.dispatchEvent(new PointerEvent('pointerup', {
                bubbles: true, cancelable: true, pointerId: 73, pointerType: 'mouse',
                clientX: tx, clientY: sy, button: 0
              }));
            }
            summary.reorderTo = layer.drawings.slice(0, 3).map(function (d) {
              return d.name;
            }).join(',');
            summary.reorderMoved = summary.reorderTo !== summary.reorderFrom &&
              summary.reorderTo.split(',')[1] === summary.reorderFrom.split(',')[0];

            // Cross-layer move: drag the last block of this layer onto another layer.
            var otherLayer = null;
            for (var ol = 0; ol < state.layers.length; ol++) {
              var candidate = state.layers[ol];
              if (!candidate.reference && candidate.id !== layer.id) {
                otherLayer = candidate;
                break;
              }
            }
            var sourceRowNow = document.querySelector('.frame-row[data-layer-id="' + layer.id + '"]');
            var targetRowNow = otherLayer
              ? document.querySelector('.frame-row[data-layer-id="' + otherLayer.id + '"]')
              : null;
            var sourceBlocksNow = sourceRowNow ? sourceRowNow.querySelectorAll('.drawing-block') : [];
            var movingBlock = sourceBlocksNow.length ? sourceBlocksNow[sourceBlocksNow.length - 1] : null;
            summary.moveTested = !!(movingBlock && targetRowNow && otherLayer);
            summary.moveOk = !summary.moveTested;
            if (summary.moveTested) {
              summary.moveName = layer.drawings[layer.drawings.length - 1].name;
              summary.moveSourceBefore = layer.drawings.length;
              summary.moveTargetBefore = otherLayer.drawings.length;

              var mb = movingBlock.getBoundingClientRect();
              var tr = targetRowNow.getBoundingClientRect();
              var mx = mb.left + Math.min(10, mb.width / 2);
              var my = mb.top + mb.height / 2;
              var dropX = tr.left + 2;
              var dropY = tr.top + tr.height / 2;
              movingBlock.dispatchEvent(new PointerEvent('pointerdown', {
                bubbles: true, cancelable: true, pointerId: 74, pointerType: 'mouse',
                clientX: mx, clientY: my, button: 0
              }));
              document.dispatchEvent(new PointerEvent('pointermove', {
                bubbles: true, cancelable: true, pointerId: 74, pointerType: 'mouse',
                clientX: mx + 12, clientY: my
              }));
              document.dispatchEvent(new PointerEvent('pointermove', {
                bubbles: true, cancelable: true, pointerId: 74, pointerType: 'mouse',
                clientX: dropX, clientY: dropY
              }));
              document.dispatchEvent(new PointerEvent('pointerup', {
                bubbles: true, cancelable: true, pointerId: 74, pointerType: 'mouse',
                clientX: dropX, clientY: dropY, button: 0
              }));

              summary.moveSourceAfter = layer.drawings.length;
              summary.moveTargetAfter = otherLayer.drawings.length;
              summary.moveLanded = !!(otherLayer.drawings[0] &&
                otherLayer.drawings[0].name === summary.moveName);
              summary.moveOk = summary.moveSourceAfter === summary.moveSourceBefore - 1 &&
                summary.moveTargetAfter === summary.moveTargetBefore + 1 &&
                summary.moveLanded === true;
            }

            summary.ok = summary.xsheetVisible === true
              && summary.timelineHidden === true
              && summary.rows === summary.totalFrames
              && summary.headColumns === summary.layerCount + 1
              && summary.startCells === summary.drawingCount
              && summary.holdCells > 0
              && summary.currentRowFrame === summary.frameAfterHoldClick
              && summary.selectedCoversFrame === true
              && summary.exposureAfter2 === 2
              && summary.exposureAfterPlus === 3
              && summary.exposureAfterMinus === 2
              && summary.timelineDragAfter === summary.timelineDragBefore + 2
              && summary.exposureDragAfter === summary.exposureDragBefore + 2
              && summary.keyMark === 'key'
              && summary.keyMarkOff === ''
              && summary.renamed === 'renamed_test'
              && summary.renameUniqueOk === true
              && summary.clearedPath === ''
              && summary.clearedStrokes === 0
              && summary.clearedHasCanvas === true
              && summary.modeAfter === 'overwrite'
              && summary.countAfterOverwrite === summary.countBeforeOverwrite
              && summary.toolbarHits['view-xsheet'] === 'view-xsheet'
              && summary.toolbarHits['btn-add-layer'] === 'btn-add-layer'
              && summary.toolbarHits['btn-hold'] === 'btn-hold'
              && summary.xsheetHiddenAfterToggle === true
              && summary.timelineVisibleAfterToggle === true
              && summary.reorderMoved === true
              && summary.moveOk === true;

            return summary;
          } catch (err) {
            return { ok: false, error: String(err && err.stack ? err.stack : err) };
          }
        })())`);

        const summary = JSON.parse(raw);
        fs.writeFileSync(resultPath, JSON.stringify(summary, null, 2), "utf8");
        console.log("TEST_XSHEET:" + JSON.stringify(summary));
        app.quit();
      } catch (err) {
        const failure = { ok: false, error: String(err && err.stack ? err.stack : err) };
        try { fs.writeFileSync(resultPath, JSON.stringify(failure, null, 2), "utf8"); } catch (_) { /* ignore */ }
        console.error("TEST_XSHEET_ERROR:", err);
        app.exit(1);
      }
    });
  }

  if (process.argv.includes("--open-xsheet")) {
    mainWindow.webContents.on("did-finish-load", async () => {
      function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
      }
      let ready = false;
      const start = Date.now();
      while (Date.now() - start < 20000) {
        ready = await mainWindow.webContents.executeJavaScript("window.__AD_APP_READY__ === true");
        if (ready) break;
        await sleep(250);
      }
      await mainWindow.webContents.executeJavaScript(
        "window.__AD_DEBUG__.setTimelineView('xsheet'); true"
      );
    });
  }


  mainWindow.webContents.on("did-finish-load", () => {
    if (mainWindow) {
      mainWindow.maximize();
      setTimeout(() => {
        if (mainWindow) mainWindow.maximize();
      }, 300);
    }
    mainWindow.webContents
      .executeJavaScript("window.__AD_APP_READY__ === true")
      .then((ready) => {
        if (!ready) {
          console.log("Animation Desk UI loaded; waiting for project state.");
        }
      })
      .catch(() => {});
  });
}

const gotSingleInstanceLock = IS_TEST ? true : app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.moveTop();
    mainWindow.setAlwaysOnTop(true);
    mainWindow.focus();
    setTimeout(() => {
      if (mainWindow) mainWindow.setAlwaysOnTop(false);
    }, 700);
  });

  app.whenReady().then(createWindow);
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
