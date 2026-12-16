import { useEffect, useState } from 'react';
import { cambiarDebeDesde, generarLinkSuscripcion, horasRestantes, marcarAlDia, marcarPagoPendiente, type DesdeCobro, type LinkSuscripcion } from '@/services/pagoPendiente.services';
import { errorDe, fechaCorta, hoyAR, mesLargo, pesos } from '@/services/transfers.services';
import { getLeads, type Lead } from '@/services/leads.services';

const campo = 'w-full text-xs border border-gray-300 rounded px-2 py-1.5';
const rotulo = 'block text-[10px] font-bold text-gray-600 mb-0.5';
const norm = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

type RoomPP = { id: string | number; space?: string; name?: string; price?: string | number; pagoPendiente?: boolean; pagoPendienteDesde?: string; pagoPendienteMotivo?: string; resuscripcion?: LinkSuscripcion | null };

// Ficha de una baulera OCUPADA: cartel de pago pendiente (si lo tiene) y link de suscripción.
export default function SuscripcionBaulera({ room, cliente, telefono, onCambio, onResuelta }: {
  room: RoomPP; cliente?: string; telefono?: string;
  onCambio?: () => void;     // se generó un link: refrescar sin cerrar la ficha
  onResuelta?: () => void;   // se sacó la marca: refrescar el inventario
}) {
  const roomId = String(room.id);
  const baulera = String(room.space || room.name || '');
  const vivo = (l?: LinkSuscripcion | null) => (l && horasRestantes(l.vence) > 0 ? l : null);
  const [link, setLink] = useState<LinkSuscripcion | null>(vivo(room.resuscripcion));
  const [abierto, setAbierto] = useState(false);
  const [monto, setMonto] = useState(String(Number(room.price) || ''));
  const [desde, setDesde] = useState<DesdeCobro>('hoy');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    setLink(vivo(room.resuscripcion)); setAbierto(false); setError(''); setCopiado(false);
    setMonto(String(Number(room.price) || '')); setDesde('hoy');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  const generar = async () => {
    if (link && !window.confirm('Ya hay un link de suscripción vivo para esta baulera.\n\nSi generás otro, el anterior deja de funcionar. ¿Sigo?')) return;
    setError(''); setOcupado(true);
    try {
      const l = await generarLinkSuscripcion(roomId, { monto: Number(monto) > 0 ? Number(monto) : undefined, desde });
      setLink(l); setAbierto(false); onCambio?.();
    } catch (e) { setError(errorDe(e, 'No se pudo generar el link.').texto); }
    finally { setOcupado(false); }
  };

  const alDia = async () => {
    const nota = window.prompt(`¿Marcar ${baulera} AL DÍA?\n\nUsalo solo si ya regularizó por otro medio. La baulera sigue ocupada y deja de figurar con pago pendiente.\n\nEscribí cómo pagó (queda en el historial):`);
    if (!nota?.trim()) return;
    setError(''); setOcupado(true);
    try { await marcarAlDia(roomId, nota.trim()); onResuelta?.(); }
    catch (e) { setError(errorDe(e, 'No se pudo marcar al día.').texto); }
    finally { setOcupado(false); }
  };

  // Corregir desde qué mes debe (de eso depende qué meses arma «Deuda completa»).
  const cambiarDesde = async () => {
    const actual = String(room.pagoPendienteDesde || '').slice(0, 7);
    const mes = window.prompt(`¿Desde qué mes debe ${baulera}?\n\nEscribilo como AAAA-MM (por ejemplo ${hoyAR().slice(0, 7)}). Con ese dato «Deuda completa» arma los meses atrasados.`, actual);
    if (!mes?.trim() || mes.trim() === actual) return;
    setError(''); setOcupado(true);
    try { await cambiarDebeDesde(roomId, mes.trim()); onResuelta?.(); }
    catch (e) { setError(errorDe(e, 'No se pudo cambiar el mes.').texto); }
    finally { setOcupado(false); }
  };
  const desdeTxt = (() => { const d = String(room.pagoPendienteDesde || ''); return !d ? '' : d.endsWith('-01') ? ` desde ${mesLargo(d.slice(0, 7))}` : ` desde el ${fechaCorta(d)}`; })();

  const mensaje = link ? `Hola${cliente ? ' ' + cliente.split(' ')[0] : ''}! Te paso el link para adherir el débito automático de tu baulera ${baulera} de Mi Container (${pesos(link.monto)} por mes). El link vale 48 horas: ${link.initPoint}` : '';
  const wa = (() => { let p = String(telefono || '').replace(/\D/g, ''); if (p && !p.startsWith('54')) p = '549' + p.replace(/^0/, ''); return `https://wa.me/${p}?text=${encodeURIComponent(mensaje)}`; })();
  const copiar = async () => { try { await navigator.clipboard.writeText(link!.initPoint); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* el campo queda para copiar a mano */ } };
  const horas = link ? horasRestantes(link.vence) : 0;

  return (
    <>
      {room.pagoPendiente && (
        <div className="mb-4 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-amber-900">Ocupada · pago pendiente{desdeTxt} <button onClick={cambiarDesde} disabled={ocupado} className="text-[11px] font-normal underline text-amber-800 disabled:opacity-50">cambiar</button></p>
              <p className="text-xs text-amber-800 mt-0.5">
                {room.pagoPendienteMotivo === 'baja_vencida' ? 'Se dio de baja y venció el período que tenía pago, pero la baulera no fue liberada.' : room.pagoPendienteMotivo === 'reventa_sin_pagar' ? 'Ya ocupaba la baulera, se le hizo una venta nueva con link y no lo pagó en 48 horas.' : 'Hay alguien adentro sin un pago vigente.'}
                {' '}No se ofrece en la web ni se puede vender. Mandale el link de suscripción, o usá «Liberar baulera / dar de baja» cuando haya retirado sus cosas.
              </p>
            </div>
            <button onClick={alDia} disabled={ocupado} className="shrink-0 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-amber-500 text-amber-900 hover:bg-amber-100 disabled:opacity-50">Marcar al día</button>
          </div>
        </div>
      )}

      <div className="mb-4 rounded-lg border border-gray-200 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-gray-800">Suscripción (débito automático)</p>
            <p className="text-[11px] text-gray-500">{link ? <>Link enviado · <b className={horas <= 6 ? 'text-red-700' : ''}>vence en {horas} h</b> · {pesos(link.monto)} por mes</> : 'Para quien ocupa la baulera y no tiene el débito adherido'}</p>
          </div>
          {!abierto && (
            <button onClick={() => { setAbierto(true); setError(''); }} className="text-xs font-bold px-3 py-1.5 rounded-lg text-white bg-gray-800 hover:bg-gray-900">{link ? 'Generar otro' : 'Enviar link de suscripción'}</button>
          )}
        </div>

        {abierto && (
          <div className="mt-2 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div><label className={rotulo}>Importe mensual</label><input type="number" min={1} className={campo} value={monto} onChange={(e) => setMonto(e.target.value)} /></div>
              <div>
                <label className={rotulo}>Empieza a cobrar</label>
                <select className={campo} value={desde} onChange={(e) => setDesde(e.target.value as DesdeCobro)}>
                  <option value="hoy">Hoy (resto del mes)</option>
                  <option value="proximo_1">El próximo 1°</option>
                </select>
              </div>
            </div>
            <p className="text-[10px] text-gray-500">
              {desde === 'hoy' ? 'Al adherirse, Mercado Pago le cobra la parte proporcional de este mes y después el mes completo cada 1°.' : 'Al adherirse no se le cobra nada; el primer débito es el mes completo, alrededor del próximo 1°.'}
              {' '}Los meses atrasados se cobran aparte, con «Deuda completa».
            </p>
            <div className="flex gap-2">
              <button onClick={generar} disabled={ocupado || !(Number(monto) > 0)} className="text-xs font-bold px-3 py-1.5 rounded-lg text-white bg-green-600 hover:bg-green-700 disabled:opacity-50">{ocupado ? 'Generando…' : 'Generar link'}</button>
              <button onClick={() => setAbierto(false)} disabled={ocupado} className="text-xs px-3 py-1.5 rounded-lg border border-gray-300 text-gray-700">Cancelar</button>
            </div>
          </div>
        )}

        {error && <p className="text-xs font-semibold text-red-700 mt-2">{error}</p>}

        {link && !abierto && (
          <div className="mt-2 rounded border border-green-200 bg-green-50 px-2 py-2">
            <p className="text-[11px] text-green-900 mb-1">Cuando se adhiera, la baulera queda al día sola. El link vale 48 horas.</p>
            <div className="flex items-center gap-1.5">
              <input readOnly value={link.initPoint} onFocus={(e) => e.target.select()} className="flex-1 text-[10px] border border-green-200 rounded px-1.5 py-1 bg-white text-gray-600" />
              <button onClick={() => window.open(wa, '_blank')} className="text-xs font-semibold bg-[#25D366] hover:bg-[#1ebe5b] text-white px-2 py-1 rounded">WhatsApp</button>
              <button onClick={copiar} className="text-xs font-semibold bg-green-600 hover:bg-green-700 text-white px-2 py-1 rounded">{copiado ? 'Copiado ✓' : 'Copiar'}</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

// Ficha de una baulera LIBRE o BLOQUEADA que en realidad tiene a alguien adentro.
export function MarcarPagoPendiente({ roomId, baulera, onCambio }: { roomId: string; baulera: string; onCambio?: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const [f, setF] = useState({ nombre: '', email: '', telefono: '', dni: '' });
  const [debeDesde, setDebeDesde] = useState(hoyAR().slice(0, 7));
  const [clientes, setClientes] = useState<Lead[] | null>(null);
  const [q, setQ] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => { setAbierto(false); setError(''); setQ(''); setF({ nombre: '', email: '', telefono: '', dni: '' }); setDebeDesde(hoyAR().slice(0, 7)); }, [roomId]);
  const abrir = () => {
    setAbierto(true);
    if (!clientes) getLeads().then((r) => setClientes(r.clientes || [])).catch(() => setClientes([]));
  };
  const t = norm(q);
  const coincidencias = t.length < 2 ? [] : (clientes || []).filter((c) => norm(c.name).includes(t) || norm(c.email).includes(t) || (t.replace(/\D/g, '').length >= 4 && c.phone.replace(/\D/g, '').includes(t.replace(/\D/g, '')))).slice(0, 6);
  const elegir = (c: Lead) => { setF({ nombre: c.name || '', email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email || '') ? c.email.trim() : '', telefono: c.phone || '', dni: '' }); setQ(''); };

  const guardar = async () => {
    setError(''); setGuardando(true);
    try {
      await marcarPagoPendiente(roomId, { nombre: f.nombre.trim(), email: f.email.trim() || undefined, telefono: f.telefono.trim() || undefined, dni: f.dni.trim() || undefined, debeDesde: debeDesde || undefined });
      onCambio?.();
    } catch (e) { setError(errorDe(e, 'No se pudo marcar.').texto); }
    finally { setGuardando(false); }
  };

  return (
    <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
      <h3 className="text-xs font-semibold text-amber-800 uppercase tracking-widest mb-1">¿Hay alguien adentro?</h3>
      {!abierto ? (
        <>
          <p className="text-xs text-amber-900 mb-2">Si una persona sigue ocupando {baulera} sin un pago vigente, marcala así: deja de ofrecerse y queda lista para mandarle el link de suscripción.</p>
          <button onClick={abrir} className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-sm font-semibold">Marcar ocupada con pago pendiente</button>
        </>
      ) : (
        <div className="space-y-2">
          <div className="relative">
            <label className={rotulo}>Buscar un cliente que ya existe (opcional)</label>
            <input className={campo} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, email o teléfono" />
            {coincidencias.length > 0 && (
              <ul className="absolute z-10 left-0 right-0 bg-white border border-gray-300 rounded shadow mt-0.5 max-h-40 overflow-auto">
                {coincidencias.map((c) => (
                  <li key={c.id}><button type="button" onClick={() => elegir(c)} className="w-full text-left text-xs px-2 py-1.5 hover:bg-amber-50">{c.name || c.email}<span className="text-gray-400"> · {c.email || c.phone}</span></button></li>
                ))}
              </ul>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2"><label className={rotulo}>Nombre y apellido de quien la ocupa</label><input className={campo} value={f.nombre} onChange={(e) => set('nombre', e.target.value)} /></div>
            <div><label className={rotulo}>Email</label><input type="email" className={campo} value={f.email} onChange={(e) => set('email', e.target.value)} /></div>
            <div><label className={rotulo}>Teléfono</label><input className={campo} value={f.telefono} onChange={(e) => set('telefono', e.target.value)} /></div>
            <div><label className={rotulo}>DNI (opcional)</label><input className={campo} value={f.dni} onChange={(e) => set('dni', e.target.value)} /></div>
            <div><label className={rotulo}>Debe desde (mes)</label><input type="month" max={hoyAR().slice(0, 7)} className={campo} value={debeDesde} onChange={(e) => setDebeDesde(e.target.value)} /></div>
            <p className="col-span-2 text-[10px] text-amber-900">Poné el primer mes que no pagó: con ese dato «Deuda completa» arma un solo link con todos los meses atrasados.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={guardar} disabled={guardando || f.nombre.trim().length < 3} className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-sm font-semibold disabled:opacity-50">{guardando ? 'Guardando…' : 'Confirmar'}</button>
            <button onClick={() => setAbierto(false)} disabled={guardando} className="px-3 py-1.5 text-gray-600 text-sm">Cancelar</button>
          </div>
          {error && <p className="text-xs font-semibold text-red-700">{error}</p>}
        </div>
      )}
    </div>
  );
}
