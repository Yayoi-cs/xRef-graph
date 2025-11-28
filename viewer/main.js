const { app, BrowserWindow } = require("electron");
const { readFileSync, existsSync } = require("fs");
const { basename } = require("path");

let win;
let jsonPath = process.argv.find((arg) => arg.endsWith(".json"));

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
    title: "XRef Graph",
  });

  win.loadFile("index.html");

  //  win.webContents.openDevTools();

  win.webContents.on("did-finish-load", () => {
    if (jsonPath && existsSync(jsonPath)) {
      try {
        const json = readFileSync(jsonPath, "utf8");
        const graph = JSON.parse(json);
        win.webContents.send("load-graph", graph);
        if (graph.binary_name) {
          win.setTitle(`XRef Graph - ${basename(graph.binary_name)}`);
        }
      } catch (err) {
        console.error("Error loading JSON:", err);
        win.webContents.send("load-error", err.message);
      }
    } else {
      console.log("No JSON path provided or file doesn't exist");
    }
  });
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
