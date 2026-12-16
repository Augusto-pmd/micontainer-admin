import { useEffect, useState } from 'react';

// AVISO DE VERSIÓN NUEVA (16/12/2026, pedido Augusto). El panel se carga una vez y queda en la
// memoria del navegador: después de una publicación, quien lo tenía abierto sigue trabajando con la
// versión anterior sin saberlo (pasó el 02/12 y el 16/12). Este aviso lo detecta solo:
//  - compara el archivo principal que está corriendo con el que hoy entrega el servidor;
//  - revisa al volver a la pestaña y cada 5 minutos (como mucho una vez por minuto);
//  - si hay una versión más nueva, muestra una barra con el botón «Actualizar».
// NO recarga solo: el operador puede estar cargando algo y lo perdería. Garantiza el aviso, no la
// actualización. Si la revisión falla (sin conexión), no molesta y reintenta después.
const CADA_MS = 5 * 60_000;
const MINIMO_ENTRE_MS = 60_000;

// Nombre del archivo principal dentro de un HTML o de una dirección (cambia en cada publicación).
export const archivoPrincipal = (texto: string): string | null => {
  const m = String(texto || '').match(/assets\/index-[A-Za-z0-9_-]+\.js/);
  return m ? m[0] : null;
};

export default function AvisoVersion() {
  const [hayNueva, setHayNueva] = useState(false);

  useEffect(() => {
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src*="assets/index-"]');
    const corriendo = script ? archivoPrincipal(script.src) : null;
    if (!corriendo) return; // en desarrollo no hay versión publicada con la que comparar
    let ultima = 0;
    let listo = false;
    const revisar = async () => {
      if (listo || Date.now() - ultima < MINIMO_ENTRE_MS) return;
      ultima = Date.now();
      try {
        const r = await fetch('/', { cache: 'no-store' });
        if (!r.ok) return;
        const publicado = archivoPrincipal(await r.text());
        if (publicado && publicado !== corriendo) { listo = true; setHayNueva(true); }
      } catch { /* sin conexión: se reintenta en la próxima pasada */ }
    };
    const alVolver = () => { if (document.visibilityState === 'visible') void revisar(); };
    const reloj = window.setInterval(() => void revisar(), CADA_MS);
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('focus', alVolver);
    return () => {
      window.clearInterval(reloj);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('focus', alVolver);
    };
  }, []);

  if (!hayNueva) return null;
  return (
    <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[2000] flex items-center gap-3 rounded-xl bg-gray-900 text-white shadow-2xl px-4 py-3 max-w-[92vw]">
      <span className="text-sm">
        <b>Hay una versión nueva del sistema.</b> Cuando termines lo que estás haciendo, actualizá para usarla.
      </span>
      <button onClick={() => window.location.reload()} className="shrink-0 text-sm font-bold px-3 py-1.5 rounded-lg bg-green-500 hover:bg-green-400 text-gray-900">
        Actualizar
      </button>
    </div>
  );
}
