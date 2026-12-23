// Zitun pour ordinateur : une fenêtre qui ouvre https://zitun.app.
// Tout le logiciel vit sur zitun.app (mises à jour automatiques) ; ce programme n'ajoute que la fenêtre,
// l'icône, la visio (caméra, micro, partage d'écran), les liens extérieurs et l'enregistrement des fichiers.
const { app, BrowserWindow, shell, session, Menu, dialog, desktopCapturer } = require("electron");
const path = require("node:path");

const ORIGIN = "https://zitun.app";
const START = `${ORIGIN}/dashboard`;
const VISIO = "https://8x8.vc";

let win = null;

function isZitun(url) {
  try {
    const o = new URL(url).origin;
    return o === ORIGIN || o === "https://www.zitun.app";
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
  return `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html lang="fr"><meta charset="utf-8"><title>Zitun</title>
<body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#0A2148;color:#fff;font-family:system-ui,sans-serif;text-align:center">
<div style="max-width:420px;padding:24px"><h1 style="font-size:22px">Pas de connexion internet</h1>
<p style="opacity:.75;line-height:1.5">Zitun a besoin d'internet. Vérifiez la connexion puis réessayez.</p>
<button onclick="location.href='${START}'" style="margin-top:12px;padding:12px 22px;border:0;border-radius:12px;background:#38bdf8;color:#0A2148;font-weight:700;font-size:15px;cursor:pointer">Réessayer</button></div></body></html>`)}`;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 380,
    minHeight: 560,
    title: "Zitun",
    backgroundColor: "#0A2148",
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

  // Liens qui ouvrent une nouvelle fenêtre : une page Zitun ou la visio reste dans l'application, le reste
  // (WhatsApp, paiement, e-mail…) s'ouvre dans le navigateur de l'ordinateur.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isZitun(url) || url.startsWith(`${VISIO}/`)) return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: "#ffffff" } };
    openOutside(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    // Connexion Google : elle passe par d'autres adresses puis revient sur zitun.app.
    if (isZitun(url) || url.startsWith(`${VISIO}/`) || /^https:\/\/(accounts\.google\.com|[a-z0-9-]+\.supabase\.co|[a-z0-9.-]+\.lovable\.(app|dev|cloud))\//.test(url)) return;
    e.preventDefault();
    openOutside(url);
  });

  // Ouverture sans réseau : page d'attente avec « Réessayer ».
  win.webContents.on("did-fail-load", (_e, code, _desc, url, isMain) => {
    if (isMain && code !== -3 && isZitun(url)) win.loadURL(offlinePage());
  });

  win.loadURL(START);
}

// Une seule fenêtre Zitun : relancer le programme ramène celle qui est ouverte.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId("app.zitun");
    const ses = session.defaultSession;
    // Caméra, micro, partage d'écran et notifications : seulement pour zitun.app et la visio 8x8.
    const trusted = (u) => isZitun(u) || (typeof u === "string" && u.startsWith(`${VISIO}/`));
    ses.setPermissionRequestHandler((wc, permission, cb, details) => {
      const ok = trusted(details.requestingUrl || wc.getURL()) && ["media", "display-capture", "notifications", "clipboard-sanitized-write", "fullscreen"].includes(permission);
      cb(ok);
    });
    ses.setPermissionCheckHandler((_wc, permission, origin) => trusted(`${origin}/`) && ["media", "notifications", "fullscreen"].includes(permission));
    // Partage d'écran pendant la visio : on partage l'écran principal.
    ses.setDisplayMediaRequestHandler(
      (request, cb) => {
        if (!trusted(request.securityOrigin ? `${request.securityOrigin}/` : request.frame?.url)) return cb({});
        desktopCapturer
          .getSources({ types: ["screen"] })
          .then((s) => cb(s[0] ? { video: s[0] } : {}))
          .catch(() => cb({}));
      },
      { useSystemPicker: true },
    );
    // Bulletins, exports, pièces jointes : on demande où enregistrer.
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
