import { useEffect, useMemo, useState } from 'react';
import { diaAR, editarBaja, getBajas, numeroBaja, type Baja, type CambiosBaja, type EstadoBaja } from '@/services/bajas.services';
import { errorDe, fechaCorta, pesos } from '@/services/transfers.services';
import { armarContratoBaja } from './contratoBaja';
import MiContainerLogo from '@/assets/img/MiContainerLogo.png';

// BAJAS (16/12/2026, pedido Augusto): un solo lugar con todas las bajas de clientes. Cada baja nace
// sola cuando el cliente cancela, o cuando se usa «Dar de baja» o «Liberar baulera / dar de baja».
// Desde acá se completa lo que falte (motivo, saldo, quién la pidió) y se imprime el contrato.
const ESTADO: Record<EstadoBaja, { label: string; cls: string }> = {
  solicitada: { label: 'Solicitada · sigue ocupando', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  entregada:  { label: 'Baulera entregada',           cls: 'bg-green-100 text-green-800 border-green-200' },
  anulada:    { label: 'Anulada',                     cls: 'bg-gray-100 text-gray-500 border-gray-200' },
};
const norm = (s: unknown) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const campo = 'w-full text-sm border border-gray-300 rounded px-2 py-1.5';
const rotulo = 'block text-[11px] font-semibold text-gray-600 mb-0.5';

export default function Bajas() {
  const [bajas, setBajas] = useState<Baja[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState<'todas' | EstadoBaja>('todas');
  const [edit, setEdit] = useState<Baja | null>(null);

  const cargar = () => getBajas().then((l) => { setBajas(l); setError(''); }).catch(() => setError('No se pudieron leer las bajas. Probá de nuevo.'));
  useEffect(() => { cargar(); }, []);

  const lista = useMemo(() => {
    const t = norm(q).trim();
    return (bajas || []).filter((b) => (estado === 'todas' || b.estado === estado)
      && (!t || [b.cliente.nombre, b.cliente.dni, b.cliente.email, b.baulera.codigo, numeroBaja(b.numero)].some((v) => norm(v).includes(t))
        || norm(b.baulera.codigo).replace(/[^a-z0-9]/g, '').includes(t.replace(/[^a-z0-9]/g, '') || '\u0000')));
  }, [bajas, q, estado]);
  const cuenta = (e: EstadoBaja) => (bajas || []).filter((b) => b.estado === e).length;

  const imprimir = (b: Baja) => {
    const w = window.open('', '_blank');
    if (!w) { setError('El navegador bloqueó la ventana del contrato. Permití las ventanas emergentes para este sitio.'); return; }
    w.document.write(armarContratoBaja(b, new Date(), new URL(MiContainerLogo, window.location.href).href));
    w.document.close();
    w.focus();
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Bajas</h1>
      <p className="text-sm text-gray-500 mb-5">Todas las bajas de clientes. Se registran solas cuando el cliente cancela, o al usar «Dar de baja» o «Liberar baulera / dar de baja». Desde acá se completan y se imprime el contrato de baja.</p>

      <div className="grid grid-cols-3 gap-3 mb-5 max-w-2xl">
        {(['solicitada', 'entregada', 'anulada'] as EstadoBaja[]).map((e) => (
          <div key={e} className="border border-gray-200 rounded-lg p-3 bg-white">
            <div className="text-2xl font-bold text-gray-900">{cuenta(e)}</div>
            <div className="text-xs text-gray-500 mt-0.5">{ESTADO[e].label}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 mb-4">
        <input className="text-sm border border-gray-300 rounded-lg px-3 py-2 w-72" placeholder="Buscar por cliente, DNI, baulera o N° de baja" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="text-sm border border-gray-300 rounded-lg px-3 py-2" value={estado} onChange={(e) => setEstado(e.target.value as 'todas' | EstadoBaja)}>
          <option value="todas">Todos los estados</option>
          <option value="solicitada">Solicitadas</option>
          <option value="entregada">Entregadas</option>
          <option value="anulada">Anuladas</option>
        </select>
      </div>

      {error && <p className="text-sm font-semibold text-red-700 mb-3">{error}</p>}
      {bajas === null && !error ? (
        <div className="text-center py-16 text-gray-400">Cargando bajas…</div>
      ) : lista.length === 0 ? (
        <div className="text-center py-16 text-gray-400">{(bajas || []).length === 0 ? 'Todavía no hay bajas registradas.' : 'No hay bajas con ese filtro.'}</div>
      ) : (
        <div className="bg-white rounded-xl border overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500 uppercase">
              <tr>
                <th className="px-4 py-3">N°</th><th className="px-4 py-3">Solicitada</th><th className="px-4 py-3">Baulera</th><th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Pedida por</th><th className="px-4 py-3">Ocupa hasta</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {lista.map((b) => (
                <tr key={b.id} className={b.estado === 'anulada' ? 'text-gray-400' : ''}>
                  <td className="px-4 py-3 font-mono font-semibold">{numeroBaja(b.numero)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{fechaCorta(diaAR(b.solicitadaAt))}</td>
                  <td className="px-4 py-3 font-semibold whitespace-nowrap">{b.baulera.codigo}{b.baulera.m2 ? <span className="font-normal text-xs text-gray-400"> · {b.baulera.m2} m²</span> : null}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{b.cliente.nombre || <span className="italic text-gray-400">Sin nombre</span>}</div>
                    <div className="text-xs text-gray-400">{[b.cliente.dni && `DNI ${b.cliente.dni}`, b.cliente.telefono].filter(Boolean).join(' · ')}</div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {b.incompleta && b.estado !== 'anulada' && <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">faltan datos</span>}
                      {b.historica && <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-600 border border-gray-200">anterior al registro</span>}
                      {b.saldo ? <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">debe {pesos(b.saldo)}</span> : null}
                    </div>
                  </td>
                  <td className="px-4 py-3">{b.pedidaPor === 'cliente' ? 'El cliente' : 'La empresa'}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{b.ocupaHasta ? fechaCorta(b.ocupaHasta) : '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold border ${ESTADO[b.estado].cls}`}>{ESTADO[b.estado].label}</span>
                    {b.estado === 'entregada' && b.entregadaAt && <div className="text-[11px] text-gray-400 mt-0.5">el {fechaCorta(diaAR(b.entregadaAt))}</div>}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button onClick={() => setEdit(b)} className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 mr-2">Completar</button>
                    <button onClick={() => imprimir(b)} className="text-xs font-bold px-2.5 py-1.5 rounded-lg text-white bg-gray-800 hover:bg-gray-900">Imprimir contrato</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-4 py-2 text-xs text-gray-400 border-t">{lista.length} {lista.length === 1 ? 'baja' : 'bajas'}{lista.length !== (bajas || []).length ? ` (de ${(bajas || []).length})` : ''}</div>
        </div>
      )}

      {edit && <EditarBaja baja={edit} onCerrar={() => setEdit(null)} onGuardada={(b) => { setBajas((l) => (l || []).map((x) => (x.id === b.id ? b : x))); setEdit(null); }} onImprimir={imprimir} />}
    </div>
  );
}

function EditarBaja({ baja, onCerrar, onGuardada, onImprimir }: { baja: Baja; onCerrar: () => void; onGuardada: (b: Baja) => void; onImprimir: (b: Baja) => void }) {
  const inicial = () => ({
    pedidaPor: baja.pedidaPor, estado: baja.estado, motivo: baja.motivo || '', nota: baja.nota || '',
    saldo: baja.saldo === null || baja.saldo === undefined ? '' : String(baja.saldo),
    inicio: baja.inicio || '', ocupaHasta: baja.ocupaHasta || '', entregadaEl: diaAR(baja.entregadaAt),
    nombre: baja.cliente.nombre, dni: baja.cliente.dni, email: baja.cliente.email, telefono: baja.cliente.telefono,
  });
  const [f, setF] = useState(inicial);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof ReturnType<typeof inicial>, v: string) => setF((x) => ({ ...x, [k]: v }));

  const guardar = async (despues?: (b: Baja) => void) => {
    const o = inicial();
    const c: CambiosBaja = {};
    if (f.pedidaPor !== o.pedidaPor) c.pedidaPor = f.pedidaPor;
    if (f.estado !== o.estado) c.estado = f.estado;
    if (f.motivo !== o.motivo) c.motivo = f.motivo;
    if (f.nota !== o.nota) c.nota = f.nota;
    if (f.saldo !== o.saldo) c.saldo = f.saldo === '' ? null : Number(f.saldo);
    if (f.inicio !== o.inicio) c.inicio = f.inicio || null;
    if (f.ocupaHasta !== o.ocupaHasta) c.ocupaHasta = f.ocupaHasta || null;
    if (f.entregadaEl !== o.entregadaEl) c.entregadaEl = f.entregadaEl || null;
    const cli: CambiosBaja['cliente'] = {};
    (['nombre', 'dni', 'email', 'telefono'] as const).forEach((k) => { if (f[k] !== o[k]) cli[k] = f[k]; });
    if (Object.keys(cli).length) c.cliente = cli;
    if (!Object.keys(c).length) { (despues || onCerrar as (b: Baja) => void)(baja); return; }
    setError(''); setGuardando(true);
    try { const b = await editarBaja(baja.id, c); onGuardada(b); despues?.(b); }
    catch (e) { setError(errorDe(e, 'No se pudo guardar.').texto); }
    finally { setGuardando(false); }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center overflow-auto py-8 px-3" onClick={onCerrar}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-xl" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-4 border-b flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">Baja N° {numeroBaja(baja.numero)} · {baja.baulera.codigo}</h2>
          <button onClick={onCerrar} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
        </div>
        <div className="px-5 py-4 space-y-3">
          <p className="text-xs text-gray-500">Completar estos datos no cambia nada en la baulera ni en Mercado Pago: es solo lo que sale en el contrato.</p>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={rotulo}>¿Quién pidió la baja?</label>
              <select className={campo} value={f.pedidaPor} onChange={(e) => set('pedidaPor', e.target.value)}><option value="cliente">El cliente</option><option value="empresa">La empresa</option></select></div>
            <div><label className={rotulo}>Estado</label>
              <select className={campo} value={f.estado} onChange={(e) => set('estado', e.target.value)}><option value="solicitada">Solicitada · sigue ocupando</option><option value="entregada">Baulera entregada</option><option value="anulada">Anulada (fue un error o se arrepintió)</option></select></div>
            <div><label className={rotulo}>Inicio del servicio</label><input type="date" className={campo} value={f.inicio} onChange={(e) => set('inicio', e.target.value)} /></div>
            <div><label className={rotulo}>Tiene pago hasta</label><input type="date" className={campo} value={f.ocupaHasta} onChange={(e) => set('ocupaHasta', e.target.value)} /></div>
            <div><label className={rotulo}>Entregó la baulera el</label><input type="date" className={campo} value={f.entregadaEl} onChange={(e) => set('entregadaEl', e.target.value)} /></div>
            <div><label className={rotulo}>Saldo que debe ($) — 0 si no debe</label><input type="number" min={0} className={campo} value={f.saldo} onChange={(e) => set('saldo', e.target.value)} placeholder="vacío = se completa a mano" /></div>
            <div className="col-span-2"><label className={rotulo}>Motivo de la baja (sale en el contrato)</label><input className={campo} value={f.motivo} onChange={(e) => set('motivo', e.target.value)} /></div>
            <div className="col-span-2"><label className={rotulo}>Nombre y apellido / razón social</label><input className={campo} value={f.nombre} onChange={(e) => set('nombre', e.target.value)} /></div>
            <div><label className={rotulo}>DNI / CUIT</label><input className={campo} value={f.dni} onChange={(e) => set('dni', e.target.value)} /></div>
            <div><label className={rotulo}>Teléfono</label><input className={campo} value={f.telefono} onChange={(e) => set('telefono', e.target.value)} /></div>
            <div className="col-span-2"><label className={rotulo}>Email</label><input className={campo} value={f.email} onChange={(e) => set('email', e.target.value)} /></div>
            <div className="col-span-2"><label className={rotulo}>Nota interna (no sale en el contrato)</label><textarea rows={2} className={campo} value={f.nota} onChange={(e) => set('nota', e.target.value)} /></div>
          </div>
          {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
        </div>
        <div className="px-5 py-3 border-t flex flex-wrap justify-end gap-2">
          <button onClick={onCerrar} disabled={guardando} className="text-sm px-3 py-2 rounded-lg border border-gray-300 text-gray-700">Cancelar</button>
          <button onClick={() => guardar()} disabled={guardando} className="text-sm font-bold px-3 py-2 rounded-lg text-white bg-green-600 hover:bg-green-700 disabled:opacity-50">{guardando ? 'Guardando…' : 'Guardar'}</button>
          <button onClick={() => guardar(onImprimir)} disabled={guardando} className="text-sm font-bold px-3 py-2 rounded-lg text-white bg-gray-800 hover:bg-gray-900 disabled:opacity-50">Guardar e imprimir</button>
        </div>
      </div>
    </div>
  );
}
