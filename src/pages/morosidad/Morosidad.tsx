import { useEffect, useState, type ReactNode } from 'react';
import { getMorosidad, planillaMorosidad, NIVEL, type Deudor, type EstadoAbierto, type MesMorosidad, type Morosidad as Estudio } from '@/services/morosidad.services';
import { mesLargo, pesos } from '@/services/transfers.services';

// MOROSIDAD (16/12/2026, pedido Augusto). Primero lo que hay que controlar: cuánto deben hoy,
// quién y hace cuánto. Después el estudio: cuánto se cobra a término, cuánto tarda en pagar el
// que se atrasa y cuánto queda sin cobrar. Lee los débitos directo de Mercado Pago.
// Solo informa: no cambia nada. El servidor decide quién la ve (solo dueños).
const COLOR = { bien: '#15803d', tarde: '#e0a008', mal: '#b91c1c' };
const ESTADO: Record<EstadoAbierto, { label: string; cls: string }> = {
  en_reintento: { label: NIVEL.en_reintento, cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  en_mora:      { label: NIVEL.en_mora,      cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  mora_grave:   { label: NIVEL.mora_grave,   cls: 'bg-orange-100 text-orange-900 border-orange-300' },
  incobrable:   { label: NIVEL.incobrable,   cls: 'bg-red-50 text-red-800 border-red-200' },
};
const ORDEN_NIVEL: EstadoAbierto[] = ['en_mora', 'mora_grave', 'incobrable', 'en_reintento'];
const situacion = (c: Deudor): string => (c.sigueAdentro === false ? 'Ya no ocupa la baulera' : c.mesesSinDebito >= c.meses ? 'Sin débito automático' : c.mesesSinDebito > 0 ? `Débito rechazado; después, ${c.mesesSinDebito} ${c.mesesSinDebito === 1 ? 'mes' : 'meses'} sin débito` : 'Débito rechazado');
const pc = (n: number | null): string => (n === null ? '—' : `${n.toLocaleString('es-AR', { maximumFractionDigits: 1 })} %`);
const num = (n: number | null, unidad = ''): string => (n === null ? '—' : `${n.toLocaleString('es-AR', { maximumFractionDigits: 1 })}${unidad}`);
const mesCorto = (m: string): string => { const t = mesLargo(m); return t.charAt(0).toUpperCase() + t.slice(1); };
const mesBreve = (m: string): string => { const [y, mm] = m.split('-').map(Number); return new Date(y, mm - 1, 1).toLocaleDateString('es-AR', { month: 'short', year: 'numeric' }).replace('.', ''); };
const hora = (iso: string): string => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });

function Tarjeta({ titulo, valor, detalle }: { titulo: string; valor: string; detalle: ReactNode }) {
  return (
    <div className="border border-gray-200 rounded-xl p-4 bg-white">
      <div className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">{titulo}</div>
      <div className="text-2xl font-bold text-gray-900 mt-1 tabular-nums">{valor}</div>
      <div className="text-xs text-gray-500 mt-1 leading-snug">{detalle}</div>
    </div>
  );
}
function Bloque({ titulo, bajada, children }: { titulo: string; bajada?: ReactNode; children: ReactNode }) {
  return (
    <section className="bg-white border border-gray-200 rounded-2xl p-5 mb-5">
      <h2 className="text-base font-bold text-gray-900">{titulo}</h2>
      {bajada && <p className="text-xs text-gray-500 mt-0.5 mb-3">{bajada}</p>}
      {children}
    </section>
  );
}
// Barras horizontales de una sola medida (un solo color: lo que cambia es el largo).
function Barras({ filas, total, unidad }: { filas: Array<{ nombre: string; n: number; extra?: string }>; total: number; unidad: string }) {
  const max = Math.max(1, ...filas.map((f) => f.n));
  return (
    <div className="space-y-1.5">
      {filas.map((f) => (
        <div key={f.nombre} className="grid grid-cols-[minmax(0,13rem)_1fr_auto] items-center gap-3 text-sm" title={`${f.nombre}: ${f.n} ${unidad}${total ? ` (${pc(Math.round((f.n / total) * 1000) / 10)})` : ''}`}>
          <div className="text-gray-700 truncate">{f.nombre}</div>
          <div className="h-3 bg-gray-100 rounded"><div className="h-3 rounded bg-gray-700" style={{ width: `${(f.n / max) * 100}%`, minWidth: f.n ? 3 : 0 }} /></div>
          <div className="text-gray-900 tabular-nums whitespace-nowrap w-28 text-right">{f.n}{total ? <span className="text-gray-400"> · {pc(Math.round((f.n / total) * 1000) / 10)}</span> : null}{f.extra ? <span className="text-gray-400"> · {f.extra}</span> : null}</div>
        </div>
      ))}
    </div>
  );
}
// Cómo terminó el mes: tres tramos sobre el total de cuotas, con 2 px de separación.
function BarraMes({ m }: { m: MesMorosidad }) {
  const tarde = m.atrasoMismoMes + m.atrasoMesSiguiente + m.atrasoDespues;
  if (!m.cuotas) return <div className="h-3" />;
  const tramos = [
    { n: m.primerIntento, color: COLOR.bien, nombre: 'al primer intento' },
    { n: tarde, color: COLOR.tarde, nombre: 'con atraso' },
    { n: m.sinPagar, color: COLOR.mal, nombre: 'sin pagar' },
  ].filter((t) => t.n > 0);
  return (
    <div className="flex h-3 w-full gap-[2px]" role="img" aria-label={tramos.map((t) => `${t.n} ${t.nombre}`).join(', ')}>
      {tramos.map((t) => <div key={t.nombre} className="h-3 rounded-sm" style={{ width: `${(t.n / m.cuotas) * 100}%`, minWidth: 3, background: t.color }} title={`${t.n} ${t.nombre} (${pc(Math.round((t.n / m.cuotas) * 1000) / 10)})`} />)}
    </div>
  );
}

export default function Morosidad() {
  const [meses, setMeses] = useState(12);
  const [d, setD] = useState<Estudio | null>(null);
  const [estado, setEstado] = useState<'cargando' | 'ok' | 'error' | 'sin_permiso'>('cargando');
  const [msg, setMsg] = useState('');
  const [filtro, setFiltro] = useState<'todos' | EstadoAbierto>('todos');

  const cargar = async (n: number, refresh = false) => {
    setEstado('cargando'); setMsg('');
    try { setD(await getMorosidad(n, refresh)); setEstado('ok'); }
    catch (e) {
      const r = (e as { response?: { status?: number; data?: { error?: string } } })?.response;
      setEstado(r?.status === 403 ? 'sin_permiso' : 'error');
      setMsg(r?.status === 404 ? 'El servidor todavía no tiene publicado el estudio.' : r?.data?.error || 'No se pudo armar el estudio. Probá con Actualizar.');
    }
  };
  useEffect(() => { cargar(meses); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [meses]);

  const descargar = () => {
    if (!d) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([planillaMorosidad(d)], { type: 'text/csv;charset=utf-8' }));
    a.download = `morosidad-${d.desde}-a-${d.hasta}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const boton = 'text-xs font-semibold px-3 py-2 rounded-lg border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-40';
  const th = 'px-2 py-2 text-[11px] font-semibold text-gray-500 uppercase tracking-wide text-right first:text-left leading-tight align-bottom';
  const td = 'px-2 py-2 text-sm text-right tabular-nums first:text-left whitespace-nowrap';
  const t = d?.totales;
  const casos = d?.abierta.casos || [];
  const deudores = d?.abierta.deudores || [];
  const visibles = deudores.filter((c) => filtro === 'todos' || c.nivel === filtro);
  const mg = d?.criterio.mesesMoraGrave ?? 4, inc = d?.criterio.mesesIncobrable ?? 6;
  const queEs: Record<EstadoAbierto, string> = {
    en_mora: `hasta ${mg - 1} meses seguidos`, mora_grave: inc - mg > 1 ? `${mg} a ${inc - 1} meses seguidos` : `${mg} meses seguidos`,
    incobrable: `${inc} meses seguidos o más, o ya se fue`, en_reintento: `rebotó hace ${d?.criterio.diasReintento ?? 12} días o menos`,
  };
  const sinVincular = d ? d.calidad.vinculo.pagador + d.calidad.vinculo.ninguno : 0;
  const sinDato = d?.calidad.ocupadasSinDato || [];

  return (
    <div>
      <div className="flex items-start justify-between flex-wrap gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Morosidad</h1>
          <p className="text-sm text-gray-500 max-w-3xl">Cuánto te deben hoy, quién y hace cuánto; y después, cómo se comporta el cobro. Se arma con los débitos de Mercado Pago, los links de deuda y las transferencias. Solo informa: no cambia nada. Visible solo para los dueños.</p>
        </div>
        <div className="flex items-center gap-2">
          <select className={boton} value={meses} onChange={(e) => setMeses(Number(e.target.value))} aria-label="Período">
            {[6, 12, 18, 24].map((n) => <option key={n} value={n}>Últimos {n} meses</option>)}
          </select>
          <button className={boton} onClick={() => cargar(meses, true)} disabled={estado === 'cargando'}>Actualizar</button>
          <button className={boton} onClick={descargar} disabled={!d || estado !== 'ok'}>Descargar planilla</button>
        </div>
      </div>

      {estado === 'cargando' && <p className="text-sm text-gray-500 py-6">Leyendo Mercado Pago… La primera vez puede tardar hasta un minuto.</p>}
      {estado === 'sin_permiso' && <p className="text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">Esta página es solo para los dueños.</p>}
      {estado === 'error' && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{msg} No muestro números para no darte un dato equivocado.</p>}

      {estado === 'ok' && d && t && (
        <>
          {d.calidad.mesesConError.length > 0 && (
            <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">
              Mercado Pago no respondió para {d.calidad.mesesConError.map(mesCorto).join(', ')}. Esos meses quedan fuera de los totales y la deuda de hoy puede estar incompleta. Probá con Actualizar.
            </p>
          )}

          <section className="bg-white border border-gray-200 rounded-2xl p-5 mb-6">
            <div className="flex items-end justify-between flex-wrap gap-3">
              <div>
                <div className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Te deben hoy</div>
                <div className="text-4xl font-bold text-gray-900 tabular-nums mt-1">{pesos(d.abierta.total)}</div>
                <div className="text-sm text-gray-600 mt-1">{deudores.length} {deudores.length === 1 ? 'baulera' : 'bauleras'} · {d.abierta.cantidad} {d.abierta.cantidad === 1 ? 'mes adeudado' : 'meses adeudados'}</div>
              </div>
              <p className="text-[11px] text-gray-400 max-w-xs sm:text-right">Todo lo que se debe a hoy, incluido el mes en curso. No cambia con el período elegido arriba.</p>
            </div>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mt-4">
              {ORDEN_NIVEL.map((nv) => {
                const n = (d.abierta.porNivel || []).find((x) => x.nivel === nv) || { clientes: 0, cuotas: 0, monto: 0 };
                const activo = filtro === nv;
                return (
                  <button key={nv} onClick={() => setFiltro(activo ? 'todos' : nv)} aria-pressed={activo} className={`text-left border rounded-xl p-3 transition-colors ${activo ? 'border-gray-900 ring-1 ring-gray-900' : 'border-gray-200 hover:border-gray-400'}`}>
                    <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full border ${ESTADO[nv].cls}`}>{ESTADO[nv].label}</span>
                    <div className="text-xl font-bold text-gray-900 tabular-nums mt-1.5">{pesos(n.monto)}</div>
                    <div className="text-xs text-gray-600">{n.clientes} {n.clientes === 1 ? 'baulera' : 'bauleras'} · {n.cuotas} {n.cuotas === 1 ? 'mes' : 'meses'}</div>
                    <div className="text-[11px] text-gray-400 mt-0.5">{queEs[nv]}</div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between mt-5 mb-1">
              <h2 className="text-base font-bold text-gray-900">Quién debe</h2>
              {filtro !== 'todos' && <button onClick={() => setFiltro('todos')} className="text-xs font-semibold text-gray-600 underline">Ver todas ({deudores.length})</button>}
            </div>
            {deudores.length === 0 ? <p className="text-sm text-gray-500">Nadie debe nada a hoy.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead><tr className="border-b border-gray-200"><th className={th}>Baulera</th><th className={`${th} !text-left`}>Cliente</th><th className={th}>Meses</th><th className={th}>Debe desde</th><th className={th}>Importe</th><th className={`${th} !text-left`}>Nivel</th><th className={`${th} !text-left`}>Situación</th></tr></thead>
                  <tbody>
                    {visibles.map((c) => (
                      <tr key={`${c.baulera}-${c.desde}-${String(c.sigueAdentro)}`} className="border-b border-gray-100">
                        <td className={`${td} font-semibold text-gray-900`}>{c.baulera}</td>
                        <td className={`${td} !text-left max-w-[16rem] truncate`}>{c.cliente || '—'}</td>
                        <td className={`${td} font-semibold text-gray-900`}>{c.meses}</td>
                        <td className={`${td} capitalize`}>{mesBreve(c.desde)}</td>
                        <td className={`${td} font-semibold text-gray-900`}>{pesos(c.total)}</td>
                        <td className={`${td} !text-left`}><span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${ESTADO[c.nivel].cls}`}>{ESTADO[c.nivel].label}</span></td>
                        <td className={`${td} !text-left text-gray-600`}>{situacion(c)}</td>
                      </tr>
                    ))}
                  </tbody>
                  {filtro === 'todos' && (
                    <tfoot><tr><td className={`${td} font-bold text-gray-900`} colSpan={2}>Total</td><td className={`${td} font-bold text-gray-900`}>{d.abierta.cantidad}</td><td className={td} /><td className={`${td} font-bold text-gray-900`}>{pesos(d.abierta.total)}</td><td className={td} colSpan={2} /></tr></tfoot>
                  )}
                </table>
              </div>
            )}
            <p className="text-[11px] text-gray-400 mt-2">Se cobra desde la ficha de cada baulera, en Inventario, con «Deuda completa».</p>

            {casos.length > 0 && (
              <details className="mt-3">
                <summary className="text-xs font-semibold text-gray-700 cursor-pointer select-none">Ver el detalle mes por mes ({casos.length} {casos.length === 1 ? 'mes' : 'meses'})</summary>
                <div className="overflow-x-auto mt-2">
                  <table className="w-full">
                    <thead><tr className="border-b border-gray-200"><th className={th}>Baulera</th><th className={`${th} !text-left`}>Cliente</th><th className={th}>Mes</th><th className={th}>Importe</th><th className={th}>Días</th><th className={`${th} !text-left`}>Nivel</th><th className={`${th} !text-left`}>Motivo</th></tr></thead>
                    <tbody>
                      {[...casos].sort((a, b) => a.baulera.localeCompare(b.baulera) || a.mes.localeCompare(b.mes)).map((c, k) => (
                        <tr key={`${c.baulera}-${c.mes}-${k}`} className="border-b border-gray-100">
                          <td className={`${td} font-semibold text-gray-900`}>{c.baulera}</td>
                          <td className={`${td} !text-left max-w-[16rem] truncate`}>{c.cliente || '—'}</td>
                          <td className={`${td} capitalize`}>{mesBreve(c.mes)}</td><td className={td}>{pesos(c.monto)}</td><td className={td}>{c.dias}</td>
                          <td className={`${td} !text-left`}><span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${ESTADO[c.estado].cls}`}>{ESTADO[c.estado].label}</span></td>
                          <td className={`${td} !text-left text-gray-600`}>{c.motivo}{!c.sinDebito && c.intentos > 1 ? ` · ${c.intentos} intentos` : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
          </section>

          <h2 className="text-lg font-bold text-gray-900 mb-1">Cómo se comporta el cobro</h2>
          <p className="text-xs text-gray-500 mb-3">Los porcentajes son de los {t.meses} meses cerrados del período elegido ({mesCorto(d.desde)} a {mesCorto(d.hasta)}); el mes en curso todavía se está cobrando y no entra.</p>
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mb-5">
            <Tarjeta titulo="Ocupación hoy" valor={pc(d.ocupacion.pct)} detalle={<>{d.ocupacion.ocupadas} de {d.ocupacion.habilitadas} habilitadas{d.ocupacion.bloqueadas ? ` · ${d.ocupacion.bloqueadas} bloqueadas aparte` : ''}</>} />
            <Tarjeta titulo="No pagan a término" valor={pc(t.pctNoATermino)} detalle={<>{t.cuotas - t.primerIntento} de {t.cuotas} cuotas no entraron al primer intento</>} />
            <Tarjeta titulo="De esas, terminan pagando" valor={pc(t.pctRecuperado)} detalle={<>{t.conAtraso} pagaron con atraso{t.porLink || t.porTransferencia || t.porOtroPago ? ` (${t.porLink} con link de deuda, ${t.porOtroPago || 0} con otro pago a mano, ${t.porTransferencia} por transferencia)` : ''}</>} />
            <Tarjeta titulo="Cuánto tardan" valor={d.demoras.mediana === null ? '—' : `${num(d.demoras.mediana)} días`} detalle={<>la mitad de los atrasados paga en ese plazo o menos · promedio {num(d.demoras.promedio)} días</>} />
            <Tarjeta titulo="Queda sin cobrar" valor={pc(t.pctMontoSinCobrar)} detalle={<>{pesos(t.montoSinPagar)} de {pesos(t.monto)} · {t.sinPagar} cuotas</>} />
            <Tarjeta titulo="Incobrable del período" valor={pesos(t.montoIncobrable)} detalle={<>{pc(t.pctMontoIncobrable)} de lo que correspondía cobrar · {t.incobrable} cuotas</>} />
          </div>

          <Bloque titulo="Mes por mes" bajada="Cada cuota es el mes de una baulera: el que Mercado Pago intentó debitar, o el que quedó sin débito con la baulera ocupada. Se cuenta en el mes en que venció, aunque se haya pagado después.">
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600 mb-2">
              {[['Al primer intento', COLOR.bien], ['Con atraso', COLOR.tarde], ['Sin pagar', COLOR.mal]].map(([n, c]) => (
                <span key={n} className="inline-flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: c }} />{n}</span>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className={th}>Mes</th><th className={`${th} w-36`}><span className="sr-only">Gráfico</span></th><th className={th}>Cuotas</th><th className={th}>Al primer intento</th>
                    <th className={th}>Con atraso, mismo mes</th><th className={th}>Pagó al mes siguiente</th><th className={th}>Pagó más tarde</th>
                    <th className={th}>Sin pagar</th><th className={th}>No pagó a término</th><th className={th}>Sin cobrar</th><th className={th}>Importe sin cobrar</th>
                  </tr>
                </thead>
                <tbody>
                  {[...d.meses].reverse().map((m) => (
                    <tr key={m.mes} className="border-b border-gray-100">
                      <td className={td}><span className="font-semibold text-gray-900 capitalize">{mesBreve(m.mes)}</span>{m.parcial && <span className="ml-2 text-[10px] font-bold text-sky-800 bg-sky-50 border border-sky-200 rounded-full px-1.5 py-0.5">EN CURSO</span>}</td>
                      {m.error ? <td className={`${td} text-amber-800`} colSpan={10}>Mercado Pago no respondió para este mes.</td> : (
                        <>
                          <td className="px-2 py-2 w-36"><BarraMes m={m} /></td>
                          <td className={td}>{m.cuotas}</td><td className={td}>{m.primerIntento}</td>
                          <td className={td}>{m.atrasoMismoMes}</td><td className={td}>{m.atrasoMesSiguiente}</td><td className={td}>{m.atrasoDespues}</td>
                          <td className={`${td} ${m.sinPagar ? 'font-semibold text-gray-900' : ''}`} title={m.sinPagar ? `${m.enReintento} en reintento · ${m.enMora} en mora · ${m.moraGrave ?? 0} en mora grave · ${m.incobrable} incobrable` : undefined}>{m.sinPagar}</td>
                          <td className={td}>{pc(m.pctNoATermino)}</td><td className={td}>{pc(m.pctSinCobrar)}</td><td className={td}>{m.montoSinPagar ? pesos(m.montoSinPagar) : '—'}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Bloque>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <Bloque titulo="Cuánto tardan en pagar" bajada={`Días entre el primer intento de débito y el pago, en las ${d.demoras.casos} cuotas que se pagaron con atraso.`}>
              {d.demoras.casos ? <Barras filas={d.demoras.tramos.map((x) => ({ nombre: x.tramo, n: x.n }))} total={d.demoras.casos} unidad="cuotas" /> : <p className="text-sm text-gray-500">No hubo pagos con atraso en el período.</p>}
            </Bloque>
            <Bloque titulo="Por qué rebota el débito" bajada="Motivo que informó Mercado Pago en el primer rechazo de cada cuota.">
              {d.motivos.length ? <Barras filas={d.motivos.slice(0, 7).map((x) => ({ nombre: x.motivo, n: x.n }))} total={d.motivos.reduce((s, x) => s + x.n, 0)} unidad="cuotas" /> : <p className="text-sm text-gray-500">No hubo rechazos en el período.</p>}
            </Bloque>
          </div>

          <Bloque titulo="¿Son siempre los mismos?">
            <p className="text-sm text-gray-700">
              De <b>{d.reincidencia.clientes}</b> clientes con débito en el período, <b>{d.reincidencia.conAtraso}</b> tuvieron al menos una cuota que no entró a término
              {d.reincidencia.conAtraso > 0 && <> y <b>{d.reincidencia.reincidentes}</b> repitieron (dos o más). Esos {d.reincidencia.reincidentes} explican el <b>{pc(d.reincidencia.pctDeLosAtrasos)}</b> de todas las cuotas con problema</>}.
            </p>
          </Bloque>

          <Bloque titulo="Cómo se mide y qué tan completo es el dato">
            <ul className="text-xs text-gray-600 space-y-1 list-disc pl-4">
              <li><b>Cuota:</b> el mes de una baulera que Mercado Pago intentó debitar. Los reintentos del mismo mes son la misma cuota.</li>
              <li><b>Niveles de deuda:</b> por meses <b>seguidos</b> adeudados de la misma baulera. Hasta {mg - 1}: en mora. Desde {mg}: mora grave. Desde {inc}: incobrable. El que ya no ocupa la baulera y quedó debiendo también es incobrable.</li>
              <li><b>Con atraso:</b> el primer intento rebotó y se pagó después: por un reintento, un pago manual de la suscripción, un link de deuda, una transferencia cargada u otro pago por Mercado Pago que nombra la baulera y es por el mismo importe.</li>
              <li><b>En reintento:</b> rebotó hace {d.criterio.diasReintento} días o menos; Mercado Pago todavía reintenta solo.</li>
              <li><b>Pago pendiente:</b> las {d.ocupacion.pagoPendiente} bauleras «ocupada · pago pendiente» suman sus meses adeudados aunque ya no haya débito ({d.calidad.cuotasSinDebito} cuotas).</li>
              <li><b>Sin débito:</b> si la baulera sigue ocupada por quien venía pagando y Mercado Pago dejó de intentar el cobro (más de 35 días sin intentos), cada mes posterior cuenta como cuota sin pagar, a la tarifa de ese mes ({d.calidad.cuotasDebitoCortado ?? 0} cuotas). Es el criterio de «Deuda completa». Si ese mes tiene una transferencia cargada, no cuenta.</li>
              <li><b>No cuenta como mora:</b> una venta que no se concretó (el débito del alta rebotó y el cliente nunca entró): {d.calidad.altasNoConcretadas} en el período.</li>
              <li><b>Lo que no ve:</b> pagos hechos por fuera de Mercado Pago (efectivo) o transferencias sin cargar, y pagos por Mercado Pago que no nombran la baulera o son por otro importe: esas cuotas figuran sin pagar. {sinDato.length > 0 ? <>Tampoco sabe nada de {sinDato.length} {sinDato.length === 1 ? 'baulera ocupada que no tiene' : 'bauleras ocupadas que no tienen'} ningún débito ni transferencia en lo leído: {sinDato.join(', ')}.</> : null}</li>
              <li><b>Fuente:</b> {d.calidad.pagosLeidos} pagos leídos de la cuenta de Mercado Pago, de los cuales {d.calidad.debitos} son débitos de suscripción. Identificados por baulera: {d.calidad.vinculo.baulera}; por suscripción: {d.calidad.vinculo.suscripcion}; solo por pagador: {d.calidad.vinculo.pagador}; sin identificar: {d.calidad.vinculo.ninguno}.</li>
            </ul>
            {d.calidad.debitos > 0 && sinVincular / d.calidad.debitos > 0.2 && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-3">Atención: {pc(Math.round((sinVincular / d.calidad.debitos) * 1000) / 10)} de los débitos no trae la baulera ni la suscripción. Los porcentajes generales valen, pero el detalle por cliente puede mezclar bauleras de un mismo pagador.</p>
            )}
            <p className="text-[11px] text-gray-400 mt-3">Leído a las {hora(d.at)}. Los meses cerrados se vuelven a leer cada 6 horas; «Actualizar» los lee de nuevo ahora.</p>
          </Bloque>
        </>
      )}
    </div>
  );
}
