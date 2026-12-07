// Textos del núcleo (conversión y envío). DeChulu está solo en español.
(() => {
  const WAAS = (window.WAAS = window.WAAS || {});
  const ES = {
    "conv.videoTimeout": "Tiempo agotado cargando el video",
    "conv.videoReadErr": "El navegador no pudo leer el video",
    "conv.videoReadErrDetail": "El navegador no pudo leer el video (código {code}: {msg})",
    "conv.unsupportedFormat": "formato no soportado",
    "conv.seekTimeout": "Tiempo agotado buscando el segundo {sec}",
    "conv.noRvfc": "sin requestVideoFrameCallback",
    "conv.playbackNoFrames": "La reproducción no entregó cuadros",
    "conv.playbackStopped": "La reproducción se detuvo",
    "conv.readingFrames": "Leyendo cuadros {cur}/{total}",
    "conv.noVideoImage": "El video no tiene imagen (¿es solo audio?)",
    "conv.noImageDecoder": "Este navegador no puede leer GIF animados (falta ImageDecoder). Usa Chrome o Edge actualizados.",
    "conv.unsupportedImg": "El navegador no puede leer imágenes {type}",
    "conv.readingGif": "Leyendo cuadros del GIF {cur}/{total}",
    "conv.readImgErr": "El navegador no pudo leer la imagen ({msg})",
    "conv.invalidWebp": "El canvas no devolvió un WebP válido",
    "conv.noWebpSupport": "Este navegador no puede generar WebP (devolvió {type}). Usa Chrome o Edge.",
    "conv.webpNoData": "WebP sin datos de imagen",
    "conv.encoding": "Codificando ({side} px, {fps} fps, calidad {q}) {cur}/{total}",
    "conv.tooBig": "No cabe en 1 MB ni con la calidad mínima ({kb} KB). Elige menos fps o menos resolución.",
    "conv.audioReadErr": "No se pudo leer el audio. ¿El archivo tiene sonido? ({msg})",
    "conv.audioShort": "El audio dura {dur} s y el tramo empieza en {start} s",
    "conv.noAudioEncoder": "Este navegador no tiene WebCodecs (AudioEncoder). Usa Chrome o Edge actualizados.",
    "conv.noOpus": "El navegador no puede codificar Opus con WebCodecs",
    "conv.oggSegments": "Página Ogg con demasiados segmentos",
    "conv.readingImage": "Leyendo la imagen…",
    "conv.imageReady": "Imagen lista",
    "conv.calculating": "Calculando opciones…",
    "conv.optionsReady": "Opciones listas",
    "conv.calcFirst": "Primero calcula las opciones del tramo",
    "conv.audioChanged": "La duración del audio cambió: vuelve a calcular las opciones",
    "conv.audioTooLong": "Con {sec} s el audio no cabe en 1 MB (límite de WhatsApp). Máximo unos {min} minutos.",
    "conv.extractingAudio": "Extrayendo audio…",
    "conv.encodingAudio": "Codificando audio…",
    "conv.audioTooBig": "El audio pesa {kb} KB (máximo 1000 KB)",
    "conv.audioUnplayable": "El audio generado no se puede reproducir: {msg}",
    "conv.done": "Listo",
    "conv.noComboFits": "Ninguna combinación cabe en 1 MB para este tramo",
    "wa.modUnavailable": "Módulo {name} no disponible y no hay requireLazy",
    "wa.modTimeout": "Tiempo agotado cargando el módulo {name}",
    "wa.noSelfWid": "No se pudo obtener tu propio número",
    "wa.invalidAudio": "WhatsApp no considera válido el audio subido (isCompleteStickerAudio={val})",
    "wa.sendFailed": "WhatsApp no pudo enviar el sticker ({res})",
    "wa.msgError": "El mensaje quedó en estado de error (ack {ack})",
    "wa.findingChat": "Buscando chat…",
    "wa.noOpenChat": "Abre primero un chat",
    "wa.noSelfChat": "No se encontró tu chat propio",
    "wa.uploadingAudio": "Subiendo audio…",
    "wa.sendingSticker": "Enviando sticker…",
    "wa.waitingAck": "Esperando confirmación del servidor…",
    "wa.openingForward": "Abriendo Reenviar…",
    "wa.loadTimeout": "WhatsApp Web no terminó de cargar en 3 minutos (¿sesión cerrada o código cambiado?)"
  };
  WAAS.lang = "es";
  WAAS.t = (key, vars) => {
    let s = ES[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll("{" + k + "}", v == null ? "" : String(v));
    return s;
  };
})();
