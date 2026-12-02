import { useEffect, useState, type ReactNode } from 'react';
import { addExpense, getCaja, setFacturado, voidExpense, type CajaMes, type ExpenseType } from '@/services/caja.services';
import { errorDe, fechaCorta, hoyAR, mesLargo, pesos } from '@/services/transfers.services';

// CAJA DEL MES (Dashboard). El servidor decide quién la ve: si responde 403, el bloque no aparece.
const TIPOS: Record<ExpenseType, string> = { operativo: 'Operativo (resta del fee)', obra: 'Obra (no resta)', no_computa: 'No computa (no resta)' };
const mover = (m: string, n: number) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm - 1 + n, 1)).toISOString().slice(0, 7); };

function Fila({ label, valor, sub, fuerte }: { label: string; valor: string; sub?: ReactNode; fuerte?: boolean }) {
  return (
    <div className={`flex items-start justify-between gap-4 py-1.5 ${fuerte ? 'border-t border-gray-200 font-bold text-gray-900' : 'text-gray-700'}`}>
      <div className="text-sm">{label}{sub && <span className="block text-[11px] font-normal text-gray-400">{sub}</span>}</div>
      <div className="text-sm tabular-nums whitespace-nowrap">{valor}</div>
    </div>
  );
}

export default function CajaDelMes() {
  const mesHoy = hoyAR().slice(0, 7);
  const [month, setMonth] = useState(mesHoy);
  const [d, setD] = useState<CajaMes | null>(null);
  const [estado, setEstado] = useState<'cargando' | 'ok' | 'error' | 'sin_permiso'>('cargando');
  const [panel, setPanel] = useState<'' | 'gasto' | 'facturado' | 'lista'>('');
  const [msg, setMsg] = useState('');
  const [guardando, setGuardando] = useState(false);
  const vacio = { date: hoyAR(), month, provider: '', amountNet: '', type: 'operativo' as ExpenseType, fixed: false, note: '' };
  const [g, setG] = useState(vacio);
  const [fact, setFact] = useState('');

  const cargar = async (m: string, refresh = false) => {
    setEstado('cargando');
    try {
      const r = await getCaja(m, refresh);
      setD(r); setFact(r.close ? String(r.close.invoicedNet) : ''); setEstado('ok');
    } catch (e) {
      const st = (e as { response?: { status?: number } })?.response?.status;
      // 404: el servidor todavía no tiene la caja publicada → tampoco se muestra.
      setD(null); setEstado(st === 403 || st === 404 ? 'sin_permiso' : 'error');
    }
  };
  useEffect(() => { setPanel(''); setMsg(''); cargar(month); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [month]);

  const hacer = async (fn: () => Promise<unknown>, porDefecto: string) => {
    setMsg(''); setGuardando(true);
    try { await fn(); setPanel(''); await cargar(month); }
    catch (e) { setMsg(errorDe(e, porDefecto).texto); }
    finally { setGuardando(false); }
  };
  const guardarGasto = () => hacer(() => addExpense({ ...g, amountNet: Number(g.amountNet), note: g.note || undefined }), 'No se pudo cargar el gasto.');
  const abrirGasto = () => { setG({ ...vacio, month, date: month === mesHoy ? hoyAR() : `${month}-01` }); setMsg(''); setPanel(panel === 'gasto' ? '' : 'gasto'); };
  const guardarFacturado = () => {
    const n = fact.trim() === '' ? null : Number(fact);
    if (n === null && !window.confirm('¿Sacar el facturado real? El fee vuelve a ser estimado.')) return;
    hacer(() => setFacturado(month, n), 'No se pudo guardar el facturado.');
  };
  const anularGasto = (id: string, nombre: string) => { if (window.confirm(`¿Anular el gasto de ${nombre}? Queda registrado como anulado.`)) hacer(() => voidExpense(id), 'No se pudo anular.'); };

  if (estado === 'sin_permiso') return null;
  const c = d?.caja;
  const campo = 'w-full text-sm border border-gray-300 rounded-lg px-2.5 py-2';
  const rotulo = 'block text-[11px] font-semibold text-gray-600 mb-0.5';
  const boton = 'text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50';

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-10">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Caja de {mesLargo(month)}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Todo entero en su fecha, sin repartir entre meses · visible solo para los dueños</p>
        </div>
        <div className="flex items-center gap-2">
          {c && <span className={`text-[11px] font-bold px-2 py-1 rounded-full ${c.estado === 'confirmado' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>{c.estado === 'confirmado' ? 'CONFIRMADO' : 'ESTIMADO'}</span>}
          <button className={boton} aria-label="Mes anterior" onClick={() => setMonth(mover(month, -1))}>‹</button>
          <button className={`${boton} disabled:opacity-40`} aria-label="Mes siguiente" disabled={month >= mesHoy} onClick={() => setMonth(mover(month, 1))}>›</button>
          <button className={boton} onClick={() => cargar(month, true)} disabled={estado === 'cargando'}>Actualizar</button>
        </div>
      </div>

      {estado === 'cargando' && <p className="text-sm text-gray-500 py-4">Leyendo Mercado Pago…</p>}
      {estado === 'error' && <p className="text-sm text-red-700 py-4">No se pudo leer la caja. Probá con Actualizar.</p>}
      {estado === 'ok' && d?.mpError && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">Mercado Pago no respondió ({d.mpError}). No muestro un total para no darte un número equivocado.</p>
      )}

      {estado === 'ok' && c && d?.mp && (
        <>
          {d.mp.viejo && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-2">Mercado Pago no responde. Este dato es de las {new Date(d.mp.at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })}.</p>}
          <Fila label="Mercado Pago" valor={pesos(c.mercadoPago)} sub={`${d.mp.cantidad} cobros · cuenta ${d.mp.cuenta.nombre || d.mp.cuenta.id}`} />
          {/* MES EN CURSO: lo cobrado es hasta hoy; no todas las suscripciones debitan el 1°. Dato aparte: no entra en ningún total. */}
          {d.pendienteMp && d.pendienteMp.suscripciones > 0 && (
            <p className="text-[11px] text-sky-900 bg-sky-50 border border-sky-200 rounded-lg px-3 py-2 mb-1">
              <b>Mes en curso: es lo cobrado hasta hoy.</b> Esperado del mes por Mercado Pago: <b>{pesos(d.pendienteMp.mensual)}</b> ({d.pendienteMp.suscripciones} suscripciones activas).
              {d.pendienteMp.faltan && (d.pendienteMp.faltan.cantidad > 0
                ? <> Falta debitar: <b>{pesos(d.pendienteMp.faltan.total)}</b> ({d.pendienteMp.faltan.cantidad} {d.pendienteMp.faltan.cantidad === 1 ? 'suscripción' : 'suscripciones'}{d.pendienteMp.faltan.proximo ? `; el próximo débito es el ${fechaCorta(d.pendienteMp.faltan.proximo)}` : ''}).</>
                : <> Ya se debitaron todas las de este mes.</>)}
            </p>
          )}
          <Fila label="Transferencias" valor={pesos(c.transferencias)} sub={d.transfers.length === 1 ? '1 cargada' : `${d.transfers.length} cargadas`} />
          {c.devoluciones > 0 && <Fila label="Devoluciones" valor={pesos(-c.devoluciones)} />}
          <Fila fuerte label="Cobrado sin IVA" valor={pesos(c.cobradoSinIva)} />
          {c.facturadoNeto !== null && <Fila label="Facturado real sin IVA" valor={pesos(c.facturadoNeto)} sub={`El fee usa este número. Diferencia con lo cobrado: ${pesos(c.diferencia || 0)}`} />}
          <Fila label="Gastos cargados" valor={pesos(-c.gastosOperativos)} sub={c.gastosObra || c.gastosNoComputa ? `Aparte, sin restar: obra ${pesos(c.gastosObra)} · no computa ${pesos(c.gastosNoComputa)}` : undefined} />
          {c.faltantes.length > 0 && <Fila label="Gastos fijos que faltan (estimados)" valor={pesos(-c.gastosEstimados)} sub={c.faltantes.map((x) => `${x.provider} ${pesos(x.amountNet)} (de ${mesLargo(x.fromMonth)})`).join(' · ')} />}
          <Fila fuerte label="Resultado" valor={pesos(c.resultado)} />
          <div className="mt-2 rounded-xl bg-green-50 border border-green-200 px-4 py-3 flex items-center justify-between gap-4">
            <div><p className="text-sm font-bold text-green-900">Fee (20 %)</p><p className="text-[11px] text-green-800">+ IVA {pesos(c.feeIva)} = {pesos(c.feeTotal)} a facturar</p></div>
            <p className="text-2xl font-bold text-green-800 tabular-nums">{pesos(c.fee)}</p>
          </div>
          <p className="text-[11px] text-gray-400 mt-2">
            {d.mp.comisiones > 0 ? `Comisiones de Mercado Pago: ${pesos(d.mp.comisiones)} (dato, no se restan). ` : ''}
            {d.mp.otros.cantidad > 0 ? `Otros movimientos de la cuenta: ${d.mp.otros.cantidad} por ${pesos(d.mp.otros.total)} (no se suman). ` : ''}
            Leído a las {new Date(d.mp.at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })}.
          </p>
        </>
      )}

      {estado === 'ok' && (
        <div className="flex flex-wrap gap-2 mt-3">
          <button className={boton} onClick={abrirGasto}>Cargar gasto</button>
          <button className={boton} onClick={() => setPanel(panel === 'lista' ? '' : 'lista')}>Ver gastos ({d?.gastos.filter((x) => !x.voidedAt).length || 0})</button>
          <button className={boton} onClick={() => setPanel(panel === 'facturado' ? '' : 'facturado')}>Cargar facturado real</button>
        </div>
      )}
      {msg && <p className="text-sm font-semibold text-red-700 mt-2">{msg}</p>}

      {panel === 'gasto' && (
        <div className="mt-3 border border-gray-200 rounded-xl p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className={rotulo}>Proveedor o concepto</label><input className={campo} value={g.provider} onChange={(e) => setG({ ...g, provider: e.target.value })} placeholder="Ej.: Sueldos, Edenor" /></div>
            <div><label className={rotulo}>Importe sin IVA</label><input type="number" className={campo} value={g.amountNet} onChange={(e) => setG({ ...g, amountNet: e.target.value })} /></div>
            <div><label className={rotulo}>Fecha</label><input type="date" max={hoyAR()} className={campo} value={g.date} onChange={(e) => setG({ ...g, date: e.target.value })} /></div>
            <div><label className={rotulo}>Mes al que corresponde</label><input type="month" className={campo} value={g.month} onChange={(e) => setG({ ...g, month: e.target.value })} /></div>
            <div><label className={rotulo}>Tipo</label><select className={campo} value={g.type} onChange={(e) => setG({ ...g, type: e.target.value as ExpenseType })}>{(Object.keys(TIPOS) as ExpenseType[]).map((t) => <option key={t} value={t}>{TIPOS[t]}</option>)}</select></div>
            <div><label className={rotulo}>Nota (opcional)</label><input className={campo} value={g.note} onChange={(e) => setG({ ...g, note: e.target.value })} /></div>
          </div>
          {g.type === 'operativo' && <label className="flex items-center gap-2 text-sm text-gray-700 mt-3"><input type="checkbox" checked={g.fixed} onChange={(e) => setG({ ...g, fixed: e.target.checked })} /> Se repite todos los meses</label>}
          <p className="text-[11px] text-gray-400 mt-2">Una nota de crédito se carga con importe negativo.</p>
          <button onClick={guardarGasto} disabled={guardando} className="mt-3 text-sm font-semibold px-4 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white disabled:opacity-50">{guardando ? 'Guardando…' : 'Guardar gasto'}</button>
        </div>
      )}

      {panel === 'facturado' && (
        <div className="mt-3 border border-gray-200 rounded-xl p-4">
          <label className={rotulo}>Facturado por CORDIS en {mesLargo(month)}, sin IVA y con las notas de crédito restadas</label>
          <input type="number" className={campo} value={fact} onChange={(e) => setFact(e.target.value)} placeholder="Sale de la planilla de Hernán. Vacío = sin cargar" />
          <button onClick={guardarFacturado} disabled={guardando} className="mt-3 text-sm font-semibold px-4 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white disabled:opacity-50">{guardando ? 'Guardando…' : 'Guardar'}</button>
        </div>
      )}

      {panel === 'lista' && (
        <div className="mt-3 border border-gray-200 rounded-xl px-4 py-2">
          {!d?.gastos.length && <p className="text-sm text-gray-500 py-2">No hay gastos cargados en este mes.</p>}
          {d?.gastos.map((x) => (
            <div key={x.id} className={`flex items-start justify-between gap-3 py-2 border-b border-gray-100 last:border-0 text-sm ${x.voidedAt ? 'text-gray-400' : 'text-gray-700'}`}>
              <div className={x.voidedAt ? 'line-through' : ''}>{x.provider}<span className="block text-[11px] text-gray-400">{fechaCorta(x.date)} · {TIPOS[x.type]}{x.fixed ? ' · fijo' : ''}{x.note ? ` · ${x.note}` : ''} · cargó {x.createdBy}{x.voidedAt ? ` · anuló ${x.voidedBy}` : ''}</span></div>
              <div className="text-right whitespace-nowrap">{pesos(x.amountNet)}{!x.voidedAt && <button onClick={() => anularGasto(x.id, x.provider)} className="block ml-auto text-[11px] text-rose-700 underline">Anular</button>}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
