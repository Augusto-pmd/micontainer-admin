import { useEffect, useState } from 'react';
import { addTransfer, errorDe, fechaCorta, getRoomTransfers, hoyAR, mesLargo, pesos, voidTransfer, type Transfer } from '@/services/transfers.services';

// Bloque "Transferencias" de la ficha de la baulera (Inventario): historial, cargar y anular.
export default function TransferenciasBaulera({ roomId, precio, onCambio }: { roomId: string; precio: number; onCambio?: () => void }) {
  const [lista, setLista] = useState<Transfer[] | null>(null);
  const [error, setError] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [f, setF] = useState({ paidOn: hoyAR(), amount: precio ? String(precio) : '', firstPeriod: hoyAR().slice(0, 7), months: '1', receipt: '' });
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  const cargar = () => getRoomTransfers(roomId).then(setLista).catch(() => setError('No se pudieron leer las transferencias.'));
  useEffect(() => {
    setLista(null); setError(''); setAbierto(false);
    setF({ paidOn: hoyAR(), amount: precio ? String(precio) : '', firstPeriod: hoyAR().slice(0, 7), months: '1', receipt: '' });
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  const guardar = async (confirmar = false) => {
    setError(''); setGuardando(true);
    try {
      await addTransfer({ roomId, amount: Number(f.amount), paidOn: f.paidOn, firstPeriod: f.firstPeriod, months: Number(f.months), receipt: f.receipt || undefined, confirmar });
      setAbierto(false);
      await cargar();
      onCambio?.();
    } catch (e) {
      const r = errorDe(e, 'No se pudo registrar la transferencia.');
      if (r.code === 'confirmar' && !confirmar) {
        if (window.confirm(`Antes de registrar:\n\n• ${r.avisos.join('\n• ')}\n\n¿La registro igual?`)) { setGuardando(false); return guardar(true); }
      } else setError(r.texto);
    } finally { setGuardando(false); }
  };

  const anular = async (t: Transfer) => {
    const motivo = window.prompt(`¿Anular la transferencia de ${pesos(t.amount)} del ${fechaCorta(t.paidOn)}?\nQueda en el historial como anulada. Escribí el motivo:`);
    if (!motivo?.trim()) return;
    setError('');
    try { await voidTransfer(t.id, motivo.trim()); await cargar(); onCambio?.(); }
    catch (e) { setError(errorDe(e, 'No se pudo anular.').texto); }
  };

  const ultimo = (lista || []).filter((t) => t.status === 'approved').flatMap((t) => t.periods).sort().pop();
  const campo = 'w-full text-xs border border-gray-300 rounded px-2 py-1.5';
  const rotulo = 'block text-[10px] font-bold text-gray-600 mb-0.5';

  return (
    <div className="mb-4 rounded-lg border border-gray-200 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-gray-800">Transferencias</p>
          <p className="text-[11px] text-gray-500">{lista === null ? 'Cargando…' : ultimo ? <>Último mes pagado: <b>{mesLargo(ultimo)}</b></> : 'Sin transferencias cargadas'}</p>
        </div>
        {!abierto && (
          <button onClick={() => setAbierto(true)} className="text-xs font-bold px-3 py-1.5 rounded-lg text-white bg-gray-800 hover:bg-gray-900">Registrar transferencia</button>
        )}
      </div>

      {abierto && (
        <div className="mt-2 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div><label className={rotulo}>Fecha en que entró</label><input type="date" max={hoyAR()} className={campo} value={f.paidOn} onChange={(e) => set('paidOn', e.target.value)} /></div>
            <div><label className={rotulo}>Importe recibido</label><input type="number" min={1} className={campo} value={f.amount} onChange={(e) => set('amount', e.target.value)} /></div>
            <div><label className={rotulo}>Primer mes que cubre</label><input type="month" className={campo} value={f.firstPeriod} onChange={(e) => set('firstPeriod', e.target.value)} /></div>
            <div><label className={rotulo}>Cantidad de meses</label><input type="number" min={1} max={24} className={campo} value={f.months} onChange={(e) => set('months', e.target.value)} /></div>
          </div>
          <div><label className={rotulo}>N° de comprobante (opcional)</label><input className={campo} value={f.receipt} onChange={(e) => set('receipt', e.target.value)} /></div>
          <p className="text-[10px] text-amber-800">Cargala después de ver la plata en el banco: el sistema no lo comprueba.</p>
          <div className="flex gap-2">
            <button onClick={() => guardar()} disabled={guardando} className="text-xs font-bold px-3 py-1.5 rounded-lg text-white bg-green-600 hover:bg-green-700 disabled:opacity-50">{guardando ? 'Guardando…' : 'Guardar'}</button>
            <button onClick={() => setAbierto(false)} disabled={guardando} className="text-xs px-3 py-1.5 rounded-lg border border-gray-300 text-gray-700">Cancelar</button>
          </div>
        </div>
      )}

      {error && <p className="text-xs font-semibold text-red-700 mt-2">{error}</p>}

      {(lista || []).length > 0 && (
        <ul className="mt-2 divide-y divide-gray-100">
          {lista!.map((t) => (
            <li key={t.id} className={`py-1.5 flex items-start justify-between gap-2 text-xs ${t.status === 'cancelled' ? 'text-gray-400' : 'text-gray-700'}`}>
              <div className={t.status === 'cancelled' ? 'line-through' : ''}>
                <b>{pesos(t.amount)}</b> · {fechaCorta(t.paidOn)} · {t.periods.length === 1 ? mesLargo(t.periods[0]) : `${mesLargo(t.periods[0])} a ${mesLargo(t.periods[t.periods.length - 1])}`}
                <span className="block text-[10px] text-gray-400">{t.receipt ? `Comprobante ${t.receipt} · ` : ''}cargó {t.createdBy}{t.status === 'cancelled' ? ` · anuló ${t.voidedBy}: ${t.voidReason}` : ''}</span>
              </div>
              {t.status === 'approved' && <button onClick={() => anular(t)} className="text-[11px] text-rose-700 underline">Anular</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
