// PENDA Boutique pour ordinateur : une fenêtre qui ouvre https://penda.space.
// Tout le logiciel vit sur penda.space (mises à jour automatiques) ; ce programme n'ajoute que la fenêtre,
// l'icône, l'ouverture des liens extérieurs dans le navigateur et l'enregistrement des fichiers.
const { app, BrowserWindow, shell, session, Menu, dialog } = require("electron");
const path = require("node:path");

const ORIGIN = "https://penda.space";
const START = `${ORIGIN}/boutique/caisse`;

let win = null;

function isPenda(url) {
  try {
    return new URL(url).origin === ORIGIN;
  } catch {
    return false;
  }
}

function openOutside(url) {
  try {
    const u = new URL(url);
    // Seulement des liens web, e-mail, WhatsApp et téléphone : jamais un fichier ou un programme local.
    if (["https:", "http:", "mailto:", "tel:", "whatsapp:"].includes(u.protocol)) shell.openExternal(url);
  } catch {
    /* lien invalide : ignoré */
  }
}

function offlinePage() {
  return `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html lang="fr"><meta charset="utf-8"><title>PENDA Boutique</title>
<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#1a1230;color:#fff;font-family:system-ui,sans-serif;text-align:center">
<div style="max-width:420px;padding:24px"><h1 style="font-size:22px">Pas de connexion internet</h1>
<p style="opacity:.75;line-height:1.5">La première ouverture de PENDA a besoin d'internet. Ensuite, la caisse fonctionne même sans connexion.</p>
<button onclick="location.href='${START}'" style="margin-top:12px;padding:12px 22px;border:0;border-radius:12px;background:#a78bfa;color:#1a1230;font-weight:700;font-size:15px;cursor:pointer">Réessayer</button></div></body></html>`)}`;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 380,
    minHeight: 560,
    title: "PENDA Boutique",
    backgroundColor: "#1a1230",
    icon: path.join(__dirname, "build", "icon.png"),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  win.once("ready-to-show", () => win.show());

  // Liens qui ouvrent une nouvelle fenêtre : un document PENDA reste dans l'application, le reste
  // (WhatsApp, Wave, e-mail…) s'ouvre dans le navigateur de l'ordinateur.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isPenda(url)) return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: "#ffffff" } };
    openOutside(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    // Connexion Google : elle passe par d'autres adresses puis revient sur penda.space.
    if (isPenda(url) || /^https:\/\/(accounts\.google\.com|[a-z0-9-]+\.supabase\.co|[a-z0-9.-]+\.lovable\.(app|dev|cloud))\//.test(url)) return;
    e.preventDefault();
    openOutside(url);
  });

  // Première ouverture sans réseau (ensuite, le service de PENDA garde la caisse pour le hors-ligne).
  win.webContents.on("did-fail-load", (_e, code, _desc, url, isMain) => {
    if (isMain && code !== -3 && isPenda(url)) win.loadURL(offlinePage());
  });

  win.loadURL(START);
}

// Une seule fenêtre PENDA : relancer le programme ramène celle qui est ouverte.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId("space.penda.boutique");
    const ses = session.defaultSession;
    // Caméra pour scanner les codes-barres et notifications : seulement pour penda.space.
    ses.setPermissionRequestHandler((wc, permission, cb, details) => {
      const ok = isPenda(details.requestingUrl || wc.getURL()) && ["media", "notifications", "clipboard-sanitized-write", "fullscreen"].includes(permission);
      cb(ok);
    });
    // Exports (ventes, produits, tickets) : on demande où enregistrer.
    ses.on("will-download", (_e, item) => {
      const file = dialog.showSaveDialogSync(win, { defaultPath: path.join(app.getPath("downloads"), item.getFilename()) });
      if (file) item.setSavePath(file);
      else item.cancel();
    });

    // Menu discret (touche Alt sur Windows) : garde Ctrl+R pour actualiser, le zoom et copier-coller.
    const mac = process.platform === "darwin";
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        ...(mac ? [{ role: "appMenu" }] : []),
        { role: "editMenu", label: "Édition" },
        {
          label: "Affichage",
          submenu: [
            { role: "reload", label: "Actualiser" },
            { role: "togglefullscreen", label: "Plein écran" },
            { type: "separator" },
            { role: "resetZoom", label: "Taille normale" },
            { role: "zoomIn", label: "Agrandir" },
            { role: "zoomOut", label: "Réduire" },
          ],
        },
        ...(mac ? [{ role: "windowMenu", label: "Fenêtre" }] : []),
      ]),
    );

    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
