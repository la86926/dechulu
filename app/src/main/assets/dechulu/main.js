// Arranque: espera a que WhatsApp Web termine de cargar, registra un diagnóstico y monta el botón.
(() => {
  const WAAS = window.WAAS;
  if (!WAAS || WAAS._started) return;
  WAAS._started = true;

  async function waitForWA(maxMs = window.DECHULU_APP ? Infinity : 180000) {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      try {
        if (WAAS.wa.hasLoader()) {
          const CC = WAAS.wa.ns("WAWebChatCollection");
          if (CC && CC.ChatCollection && WAAS.wa.isLoggedIn()) return Date.now() - t0;
        }
      } catch (e) { /* aún cargando */ }
      await new Promise((r) => setTimeout(r, 1000));
    }
    throw new Error(WAAS.t ? WAAS.t("wa.loadTimeout") : "WhatsApp Web no terminó de cargar en 3 minutos (¿sesión cerrada o código cambiado?)");
  }

  (async () => {
    try {
      WAAS.mountUI(); // el botón aparece aunque WA no esté listo, para poder guardar el registro
    } catch (e) {
      WAAS.error("ui:error-montaje", e);
    }
    try {
      const ms = await waitForWA();
      WAAS.info("wa:listo", { ms });
      if (WAAS.appReady) WAAS.appReady(); // APK: abre DeChulu cuando ya hay sesión
      if (window.DECHULU_APP) {
        // Si la sesión se cierra, se aparta el panel para que se vea otra vez la vinculación.
        setInterval(() => {
          let ok = false;
          try { ok = WAAS.wa.isLoggedIn(); } catch (e) { ok = false; }
          if (ok) WAAS.appReady(); else if (WAAS.appLoggedOut) WAAS.appLoggedOut();
        }, 3000);
      }
      // Las opciones (AB props) de la cuenta llegan unos segundos después de cargar la interfaz.
      await new Promise((r) => setTimeout(r, 8000));
      await WAAS.wa.diagnose();
      WAAS.wa.preloadForward(); // la ventana de Reenviar queda lista para el primer envío
    } catch (e) {
      WAAS.error("wa:no-listo", e);
    }
  })();
})();
