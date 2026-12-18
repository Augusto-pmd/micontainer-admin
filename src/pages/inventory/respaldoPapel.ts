import type { StorageRoom } from '@/types/storageRoom';
import type { AdminReservation } from '@/services/reservation.admin.services';
import type { CobroRechazado, DeudaPendiente } from '@/services/pricing.services';
import type { MissingTransfer } from '@/services/transfers.services';

// RESPALDO EN PAPEL (pedido Augusto, 02/12/2026): una planilla para imprimir con todo lo que hace
// falta para seguir operando si el sistema no anda: quién ocupa cada baulera, desde cuándo, hasta
// cuándo, cuánto paga y cómo, qué está libre y qué hay pendiente de cobro.
// Arma el HTML; no consulta nada. TODO texto que viene de la base pasa por esc() (nombres, notas).
export interface DatosRespaldo {
  rooms: StorageRoom[];
  reservas: AdminReservation[];
  rechazos: CobroRechazado[];
  deudas: DeudaPendiente[];
  faltanTransferencia: MissingTransfer[];
  sucursal: string;
  impresoPor: string;
  ahora: Date;
}

const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
// Datos basura de fichas viejas ("-", "0") se imprimen vacíos para que no se lean como un dato.
const dato = (v: unknown): string => { const s = String(v ?? '').trim(); return /[a-z0-9]{2,}/i.test(s) ? s : ''; };
const plata = (n: unknown): string => (Number(n) > 0 ? `$${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 0 })}` : '');
// 'YYYY-MM-DD' o ISO → dd/mm/aaaa, sin pasar por Date (el parse UTC corre un día en Argentina).
const fecha = (v: unknown): string => { const m = String(v ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const sumarMeses = (desde: string, meses: number): string => {
  const m = desde.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m || !(meses > 0)) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + meses, Number(m[3])));
  return d.toISOString().slice(0, 10);
};
const codigo = (r: StorageRoom): string => String(r.space || (r as { name?: string }).name || r.id);
const clave = (c: unknown): string => String(c ?? '').trim().toUpperCase();
const ordenCodigo = (a: string, b: string): number => a.localeCompare(b, undefined, { numeric: true });
const PISO = (f: unknown): string => (String(f) === 'PB' ? 'Planta baja' : `Piso ${f}`);
const ESTADO: Record<string, string> = { available: 'Disponible', reserved: 'Reservada (link enviado)', blocked: 'Bloqueada', occupied: 'Ocupada' };

interface Fila { baulera: string; piso: string; m2: string; cliente: string; dni: string; tel: string; email: string; desde: string; hasta: string; precio: string; paga: string; obs: string }

export function filasOcupadas(d: DatosRespaldo): Fila[] {
  const porId = new Map(d.reservas.filter((r) => r.status === 'active').map((r) => [r.id, r]));
  const porRoom = new Map(d.reservas.filter((r) => r.status === 'active' && r.storageRoomId).map((r) => [String(r.storageRoomId), r]));
  const rechazo = new Map(d.rechazos.map((r) => [clave(r.baulera), r]));
  const deuda = new Map(d.deudas.map((x) => [clave(x.baulera), x]));
  const sinTransf = new Map(d.faltanTransferencia.map((x) => [clave(x.baulera), x]));
  return d.rooms.filter((r) => r.status === 'occupied').map((room) => {
    const x = room as unknown as Record<string, unknown>;
    const t = (x['tenant'] || {}) as Record<string, unknown>;
    const res = porId.get(String(x['reservationId'] || '')) || porRoom.get(String(room.id));
    const modo = res?.paymentMode || '';
    const desdeIso = String(res?.startDate || t['startDate'] || x['assignedAt'] || '');
    const conFin = modo === 'onetime' || modo === 'transfer';
    const obs: string[] = [];
    const rj = rechazo.get(clave(codigo(room)));
    if (rj && rj.origen === 'morosidad') obs.push(`DEBE ${rj.mesesAdeudados} ${rj.mesesAdeudados === 1 ? 'mes' : 'meses'}: ${plata(rj.totalAdeudado || 0)} (desde ${rj.debeDesde}), ya sin débito`);
    else if (rj) obs.push(`PAGO RECHAZADO ${plata(rj.monto)} el ${fecha(rj.fechaRechazo)}`);
    const de = deuda.get(clave(codigo(room)));
    if (de) obs.push(`Deuda con link enviado: ${plata(de.monto)} (${de.periodo})`);
    if (t['manualDebt'] === true) obs.push(`DEBE${t['debtNote'] ? `: ${t['debtNote']}` : ''}`);
    const st = sinTransf.get(clave(codigo(room)));
    if (st) obs.push(`Falta la transferencia del mes${st.ultimoMes ? ` (última: ${st.ultimoMes})` : ''}`);
    if (res?.mpSubscriptionStatus === 'paused') obs.push('Débito de Mercado Pago PAUSADO');
    if (x['bajaProgramada']) obs.push(`BAJA: tiene pago hasta el ${fecha(x['bajaProgramada'])}`);
    if (x['pagoPendiente']) obs.push(`PAGO PENDIENTE${x['pagoPendienteDesde'] ? ` desde el ${fecha(x['pagoPendienteDesde'])}` : ''}: sigue adentro sin un pago vigente`);
    return {
      baulera: codigo(room), piso: PISO(room.floor), m2: String(room.areaM2 ?? ''),
      cliente: dato(t['fullName']) || dato(x['currentTenant']) || dato(res?.customerName),
      dni: dato(t['dni']) || dato(t['cuit']) || dato(res?.customerDni) || dato(x['tenantDni']),
      tel: dato(t['phone']) || dato(res?.customerPhone),
      email: dato(t['email']) || dato(res?.customerEmail) || dato(x['tenantEmail']),
      desde: fecha(desdeIso),
      hasta: x['bajaProgramada'] ? fecha(x['bajaProgramada']) : conFin ? fecha(sumarMeses(desdeIso, Number(res?.duration) || 0)) : res ? 'Mensual, sin fin' : '',
      precio: plata(room.price ?? res?.monthly),
      paga: x['pagoPendiente'] ? 'PAGO PENDIENTE' : modo === 'transfer' || (!res && x['paymentMethod'] === 'transferencia') ? 'Transferencia'
        : modo === 'onetime' ? `Pago único (${res?.duration} meses)`
        : res ? 'Débito Mercado Pago'
        : 'Sin débito (efectivo o transf.)',
      obs: obs.join(' · '),
    };
  }).sort((a, b) => ordenCodigo(a.baulera, b.baulera));
}

export function armarRespaldoHtml(d: DatosRespaldo): string {
  const filas = filasOcupadas(d);
  const noOcupadas = d.rooms.filter((r) => r.status !== 'occupied').sort((a, b) => ordenCodigo(codigo(a), codigo(b)));
  const cuenta = (s: string) => d.rooms.filter((r) => r.status === s).length;
  const facturacion = d.rooms.filter((r) => r.status === 'occupied').reduce((s, r) => s + (Number(r.price) || 0), 0);
  const cuando = `${d.ahora.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })} a las ${d.ahora.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })} hs`;
  const conObs = filas.filter((f) => f.obs);

  const pisos = [...new Set(filas.map((f) => f.piso))];
  const tablaOcupadas = pisos.map((p) => {
    const fs = filas.filter((f) => f.piso === p);
    return `<h3>${esc(p)} — ${fs.length} ocupadas</h3>
<table><thead><tr><th>Baulera</th><th>m²</th><th>Cliente</th><th>DNI / CUIT</th><th>Teléfono</th><th>Email</th><th>Desde</th><th>Hasta</th><th class="r">$ / mes</th><th>Cómo paga</th><th>Observaciones</th></tr></thead><tbody>
${fs.map((f) => `<tr><td class="b">${esc(f.baulera)}</td><td>${esc(f.m2)}</td><td>${esc(f.cliente) || '<i>sin nombre</i>'}</td><td>${esc(f.dni)}</td><td>${esc(f.tel)}</td><td class="s">${esc(f.email)}</td><td>${esc(f.desde)}</td><td>${esc(f.hasta)}</td><td class="r">${esc(f.precio)}</td><td>${esc(f.paga)}</td><td class="o">${esc(f.obs)}</td></tr>`).join('\n')}
</tbody></table>`;
  }).join('\n');

  // Índice por cliente: para encontrar a alguien por el nombre cuando no hay buscador.
  const porCliente = new Map<string, { nombre: string; bauleras: string[]; tel: string; total: number }>();
  for (const f of filas) {
    const k = f.cliente.toLowerCase() || `(sin nombre ${f.baulera})`;
    const c = porCliente.get(k) || { nombre: f.cliente || '(sin nombre)', bauleras: [], tel: f.tel, total: 0 };
    c.bauleras.push(f.baulera); c.tel = c.tel || f.tel;
    c.total += Number(String(f.precio).replace(/\D/g, '')) || 0;
    porCliente.set(k, c);
  }
  const indice = [...porCliente.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Respaldo Mi Container ${esc(cuando)}</title>
<style>
@page { size: A4 landscape; margin: 9mm; }
* { box-sizing: border-box; }
body { font-family: Arial, Helvetica, sans-serif; font-size: 8.5pt; color: #111; margin: 0; padding: 10px; }
h1 { font-size: 15pt; margin: 0; }
h2 { font-size: 11pt; margin: 14px 0 4px; padding-bottom: 2px; border-bottom: 1.5px solid #111; }
h3 { font-size: 9pt; margin: 9px 0 3px; }
.sub { color: #444; margin: 2px 0 8px; }
.res { display: flex; flex-wrap: wrap; gap: 5px 18px; border: 1px solid #999; padding: 6px 9px; margin-bottom: 4px; }
.res b { font-size: 10.5pt; }
table { width: 100%; border-collapse: collapse; }
thead { display: table-header-group; }
tr { page-break-inside: avoid; }
th, td { border: 1px solid #999; padding: 2px 4px; text-align: left; vertical-align: top; }
th { background: #eee; font-size: 7.5pt; }
td.b { font-weight: bold; white-space: nowrap; }
td.s { font-size: 7.5pt; word-break: break-all; }
td.o { font-size: 7.5pt; font-weight: bold; }
.r { text-align: right; white-space: nowrap; }
.cols { column-count: 2; column-gap: 14px; }
.cols table { break-inside: auto; }
.linea td { height: 20px; }
.pie { margin-top: 10px; font-size: 7.5pt; color: #444; }
.corte { page-break-before: always; }
.noprint { margin: 12px 0; }
.noprint button { font-size: 11pt; padding: 8px 16px; }
@media print { .noprint { display: none; } body { padding: 0; } }
</style></head><body>
<div class="noprint"><button onclick="window.print()">Imprimir / Guardar como PDF</button></div>
<h1>Mi Container — Respaldo del sistema</h1>
<p class="sub">${esc(d.sucursal)} · datos del <b>${esc(cuando)}</b> · impreso por ${esc(d.impresoPor)} · lo que haya cambiado después de esa hora no figura.</p>
<div class="res">
<span>Bauleras: <b>${d.rooms.length}</b></span><span>Ocupadas: <b>${cuenta('occupied')}</b></span><span>Disponibles: <b>${cuenta('available')}</b></span>
<span>Reservadas: <b>${cuenta('reserved')}</b></span><span>Bloqueadas: <b>${cuenta('blocked')}</b></span>
<span>Clientes: <b>${indice.length}</b></span><span>Suma de precios mensuales de las ocupadas: <b>${plata(facturacion) || '$0'}</b></span>
<span>Con algo pendiente de cobro: <b>${conObs.length}</b></span>
</div>

<h2>1. Bauleras ocupadas: quién, desde cuándo y cuánto paga</h2>
${tablaOcupadas || '<p>No hay bauleras ocupadas.</p>'}

<h2 class="corte">2. Pendientes de cobro (${conObs.length})</h2>
${conObs.length ? `<table><thead><tr><th>Baulera</th><th>Cliente</th><th>Teléfono</th><th class="r">$ / mes</th><th>Qué pasa</th></tr></thead><tbody>
${conObs.map((f) => `<tr><td class="b">${esc(f.baulera)}</td><td>${esc(f.cliente)}</td><td>${esc(f.tel)}</td><td class="r">${esc(f.precio)}</td><td>${esc(f.obs)}</td></tr>`).join('\n')}
</tbody></table>` : '<p>No hay pagos rechazados, deudas ni transferencias pendientes registradas.</p>'}

<h2>3. Bauleras sin ocupar (${noOcupadas.length})</h2>
<div class="cols"><table><thead><tr><th>Baulera</th><th>m²</th><th>Estado</th><th class="r">$ / mes</th><th>Motivo</th></tr></thead><tbody>
${noOcupadas.map((r) => { const x = r as unknown as Record<string, unknown>; return `<tr><td class="b">${esc(codigo(r))}</td><td>${esc(r.areaM2)}</td><td>${esc(ESTADO[r.status] || r.status)}</td><td class="r">${esc(plata(r.price))}</td><td>${esc(r.status === 'blocked' ? `${x['blockReason'] || ''}${x['blockedUntil'] ? ` (hasta ${fecha(x['blockedUntil'])})` : ''}` : '')}</td></tr>`; }).join('\n')}
</tbody></table></div>

<h2 class="corte">4. Clientes por orden alfabético (${indice.length})</h2>
<div class="cols"><table><thead><tr><th>Cliente</th><th>Bauleras</th><th>Teléfono</th><th class="r">$ / mes</th></tr></thead><tbody>
${indice.map((c) => `<tr><td>${esc(c.nombre)}</td><td class="b">${esc(c.bauleras.join(', '))}</td><td>${esc(c.tel)}</td><td class="r">${esc(plata(c.total))}</td></tr>`).join('\n')}
</tbody></table></div>

<h2>5. Anotaciones mientras el sistema no funcione</h2>
<p class="sub">Altas, bajas, pagos recibidos y cambios de baulera. Cargarlos en el sistema apenas vuelva.</p>
<table><thead><tr><th style="width:11%">Fecha y hora</th><th style="width:9%">Baulera</th><th style="width:22%">Cliente</th><th style="width:16%">Qué pasó</th><th style="width:12%">Importe y medio</th><th>Detalle</th><th style="width:10%">Quién anotó</th></tr></thead><tbody>
${'<tr class="linea"><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>\n'.repeat(14)}
</tbody></table>

<p class="pie"><b>Contiene datos personales de clientes.</b> Guardar bajo llave y destruir la copia anterior al imprimir una nueva. «Desde» es la fecha de inicio registrada; «Hasta» solo tiene fecha en los pagos por adelantado. «$ / mes» es el precio de la ficha de la baulera. Este listado no reemplaza los registros de Mercado Pago ni del banco.</p>
</body></html>`;
}
