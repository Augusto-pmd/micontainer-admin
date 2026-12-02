import { useEffect, useState } from 'react';
import { generarDeuda, getDeudaCompleta, type DeudaCompletaRes } from '@/services/reservation.admin.services';
import { errorDe, mesLargo, pesos } from '@/services/transfers.services';

// DEUDA COMPLETA en la ficha de la baulera (pedido Augusto 02/12/2026, caso A1-007): todos los meses
// sin pagar, cada uno al precio de ese mes, y UN solo link por el total. El cálculo lo hace el
// servidor; acá se puede destildar un mes o corregir un importe antes de generar el link.
const ORIGEN: Record<string, string> = { mercado_pago: 'importe que intentó cobrar Mercado Pago', tarifa: 'tarifa de ese mes', ficha: 'precio especial de la ficha', sin_precio: 'sin tarifa de ese mes' };

export default function DeudaCompleta({ roomId, baulera, cliente, telefono, emailFicha, reservationId, onGenerada }: {
  roomId: string; baulera: string; cliente?: string; telefono?: string; emailFicha?: string; reservationId?: string; onGenerada?: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [d, setD] = useState<DeudaCompletaRes | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [tildes, setTildes] = useState<Record<string, boolean>>({});
  const [montos, setMontos] = useState<Record<string, string>>({});
  const [email, setEmail] = useState('');
  const [generando, setGenerando] = useState(false);
  const [link, setLink] = useState('');

  useEffect(() => { setAbierto(false); setD(null); setError(''); setLink(''); }, [roomId]);

  const cargar = async () => {
    setAbierto(true); setCargando(true); setError(''); setLink('');
    try {
      const r = await getDeudaCompleta(roomId);
      setD(r);
      setTildes(Object.fromEntries(r.meses.map((m) => [m.periodo, m.sugerido])));
      setMontos(Object.fromEntries(r.meses.map((m) => [m.periodo, m.monto ? String(m.monto) : ''])));
      setEmail((r.email || emailFicha || '').trim().toLowerCase());
    } catch (e) { setD(null); setError(errorDe(e, 'No se pudo calcular la deuda.').texto); }
    finally { setCargando(false); }
  };

  const elegidos = (d?.meses || []).filter((m) => tildes[m.periodo]);
  const sinImporte = elegidos.filter((m) => !(Number(montos[m.periodo]) > 0));
  const total = elegidos.reduce((s, m) => s + (Number(montos[m.periodo]) || 0), 0);
  const rango = elegidos.length ? (elegidos.length === 1 ? mesLargo(elegidos[0].periodo) : `${mesLargo(elegidos[0].periodo)} a ${mesLargo(elegidos[elegidos.length - 1].periodo)}`) : '';

  const generar = async () => {
    setError('');
    if (!elegidos.length) { setError('Tildá al menos un mes.'); return; }
    if (sinImporte.length) { setError(`Falta el importe de ${sinImporte.map((m) => mesLargo(m.periodo)).join(', ')}.`); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setError('Poné el email del cliente para mandarle el link.'); return; }
    const viejo = d?.linkPendiente;
    if (!window.confirm(
      `¿Generar UN link de ${pesos(total)} para ${cliente || email}?\n\n` +
      `• Cubre ${elegidos.length} ${elegidos.length === 1 ? 'mes' : 'meses'}: ${rango}\n` +
      `• Es un pago único: no toca el débito automático\n` +
      (viejo ? `• ANULA el link anterior de ${pesos(viejo.monto)} (enviado el ${String(viejo.sentAt).slice(0, 10).split('-').reverse().join('/')}), para que no queden dos links vivos\n` : '') +
      (elegidos.some((m) => !m.sugerido) ? `• OJO: incluye un mes que Mercado Pago todavía puede cobrar solo\n` : ''),
    )) return;
    setGenerando(true);
    const pedido = {
      bauleraCodigo: baulera, monto: total, tipo: 'mes_adeudado' as const, email, cliente, reservationId,
      periodos: elegidos.map((m) => m.periodo), reemplazarDeudaId: viejo?.id,
    };
    try {
      let out;
      try { out = await generarDeuda(pedido); }
      catch (e) {
        const x = (e as { response?: { status?: number; data?: { yaCobrado?: boolean; error?: string } } })?.response;
        // El servidor avisa si Mercado Pago ya cobró uno de esos meses: el operador decide.
        if (x?.status === 409 && x.data?.yaCobrado && window.confirm(`${x.data.error}\n\n¿Generar el link igual?`)) out = await generarDeuda({ ...pedido, forzar: true });
        else throw e;
      }
      setLink(out.initPoint);
      onGenerada?.();
    } catch (e) { setError(errorDe(e, 'No se pudo generar el link.').texto); }
    finally { setGenerando(false); }
  };

  const mensaje = `Hola${cliente ? ' ' + cliente.split(' ')[0] : ''}! Te paso el link para regularizar tu baulera ${baulera} de Mi Container (${rango}): ${link}`;
  const wa = (() => { let p = String(telefono || '').replace(/\D/g, ''); if (p && !p.startsWith('54')) p = '549' + p.replace(/^0/, ''); return `https://wa.me/${p}?text=${encodeURIComponent(mensaje)}`; })();
  const campo = 'text-xs border border-gray-300 rounded px-2 py-1.5';

  return (
    <div className="mb-4 rounded-lg border border-gray-200 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-gray-800">Deuda completa</p>
          <p className="text-[11px] text-gray-500">Todos los meses sin pagar, cada uno a su precio, en un solo link</p>
        </div>
        <button onClick={cargar} disabled={cargando} className="text-xs font-bold px-3 py-1.5 rounded-lg text-white bg-gray-800 hover:bg-gray-900 disabled:opacity-50">
          {cargando ? 'Calculando…' : abierto ? 'Recalcular' : 'Ver deuda completa'}
        </button>
      </div>

      {error && <p className="text-xs font-semibold text-red-700 mt-2">{error}</p>}

      {abierto && d && (
        <div className="mt-2">
          {d.avisos.map((a, i) => <p key={i} className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 mb-1.5">{a}</p>)}
          {d.estado === 'ok' && d.meses.length === 0 && <p className="text-xs font-semibold text-green-700">No registra meses adeudados{d.ultimoPago ? ` (último mes pago: ${mesLargo(d.ultimoPago)})` : ''}.</p>}
          {d.meses.length > 0 && !link && (
            <>
              <ul className="divide-y divide-gray-100">
                {d.meses.map((m) => (
                  <li key={m.periodo} className="py-1.5 flex items-start gap-2">
                    <input type="checkbox" className="mt-1" checked={!!tildes[m.periodo]} onChange={(e) => setTildes({ ...tildes, [m.periodo]: e.target.checked })} aria-label={`Incluir ${mesLargo(m.periodo)}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-gray-800">{mesLargo(m.periodo).replace(/^./, (c) => c.toUpperCase())}</p>
                      <p className="text-[10px] text-gray-500">{m.nota} · {ORIGEN[m.origen]}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-gray-500">$</span>
                      <input type="number" min={0} value={montos[m.periodo] ?? ''} onChange={(e) => setMontos({ ...montos, [m.periodo]: e.target.value })}
                        className={`${campo} w-28 text-right ${tildes[m.periodo] && !(Number(montos[m.periodo]) > 0) ? 'border-red-400' : ''}`} aria-label={`Importe de ${mesLargo(m.periodo)}`} />
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between border-t border-gray-200 pt-2 mt-1">
                <span className="text-sm font-bold text-gray-900">Total ({elegidos.length} {elegidos.length === 1 ? 'mes' : 'meses'})</span>
                <span className="text-sm font-bold text-gray-900 tabular-nums">{pesos(total)}</span>
              </div>
              <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                <label className="text-[10px] font-bold text-gray-700">Email del cliente</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value.trim().toLowerCase())} className={`${campo} flex-1 min-w-[170px]`} />
              </div>
              <button onClick={generar} disabled={generando || !elegidos.length}
                className="mt-2 w-full text-xs font-bold px-3 py-2 rounded-lg text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-50">
                {generando ? 'Generando…' : `Generar un solo link por ${pesos(total)}`}
              </button>
            </>
          )}
          {link && (
            <div className="rounded-md bg-green-50 border border-green-300 px-2.5 py-2">
              <p className="text-xs font-bold text-green-800">✓ Link generado por {pesos(total)} ({rango}). Es un pago único.</p>
              <div className="flex gap-1.5 mt-1.5">
                <input readOnly value={link} onFocus={(e) => e.target.select()} className="flex-1 text-[10px] border border-green-200 rounded px-1.5 py-1 bg-white text-gray-600" />
                <button onClick={() => window.open(wa, '_blank')} className="text-xs font-semibold bg-[#25D366] hover:bg-[#1ebe5b] text-white px-2 py-1 rounded">WhatsApp</button>
                <button onClick={() => navigator.clipboard?.writeText(link)} className="text-xs font-semibold bg-green-600 hover:bg-green-700 text-white px-2 py-1 rounded">Copiar</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
