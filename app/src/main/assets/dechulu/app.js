// DeChulu dentro del APK de Android: activa el modo teléfono del panel (pantalla completa, botón flotante).
window.DECHULU_APP = true;

// WhatsApp Web está hecho para computadora: se fija un ancho de escritorio para que la página entre
// completa en la pantalla (sin cortes ni zoom exagerado) y se pueda ampliar con dos dedos.
(function fixViewport() {
  const WANT = "width=1100, user-scalable=yes";
  const apply = () => {
    let m = document.querySelector('meta[name="viewport"]');
    if (!m) {
      if (!document.head) return;
      m = document.createElement("meta");
      m.name = "viewport";
      document.head.appendChild(m);
    }
    if (m.getAttribute("content") !== WANT) m.setAttribute("content", WANT);
  };
  apply();
  try { new MutationObserver(apply).observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ["content"] }); } catch (e) { /* */ }
})();
