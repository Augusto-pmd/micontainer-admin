import type { Baja } from '@/services/bajas.services';

// CONTRATO DE BAJA para imprimir (16/12/2026, pedido Augusto). Se arma solo desde el registro de la
// baja: no consulta nada. TODO texto que viene de la base pasa por esc().
//
// BORRADOR: el texto de las cláusulas y los datos de la empresa son una PROPUESTA para que Augusto
// (y quien él consulte) los revise. No es un texto legal validado.
export const EMPRESA = {
  marca: 'Mi Container',
  razonSocial: 'CORDIS MS S.A.',   // A CONFIRMAR: quién figura como empresa (CORDIS MS S.A. / Mi Container S.R.L.)
  lugar: 'Nordelta, Tigre, Provincia de Buenos Aires',
};

const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
// 'YYYY-MM-DD' o ISO → dd/mm/aaaa. Un ISO con hora se pasa a hora argentina.
const fecha = (v: unknown): string => {
  let s = String(v ?? '');
  if (/T\d{2}:\d{2}/.test(s) && Number.isFinite(Date.parse(s))) s = new Date(Date.parse(s) - 3 * 3600_000).toISOString();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};
const plata = (n: number): string => `$${Math.round(n).toLocaleString('es-AR')}`;
const hueco = (ancho = 22): string => `<span class="hueco" style="min-width:${ancho}ch"></span>`;
const o = (v: string, ancho?: number): string => (v ? `<b>${esc(v)}</b>` : hueco(ancho));

export function armarContratoBaja(b: Baja, ahora: Date = new Date()): string {
  const n = String(b.numero).padStart(4, '0');
  const entregada = b.estado === 'entregada';
  const efecto = fecha(b.ocupaHasta) || fecha(b.entregadaAt) || fecha(b.solicitadaAt);
  const emitido = fecha(new Date(ahora.getTime()).toISOString());

  const clausulas: string[] = [];
  clausulas.push(b.pedidaPor === 'cliente'
    ? `<b>Baja del servicio.</b> El Cliente solicita la baja del servicio de guarda correspondiente a la baulera <b>${esc(b.baulera.codigo)}</b>, con efecto al ${o(efecto, 12)}.`
    : `<b>Baja del servicio.</b> La Empresa deja constancia de la baja del servicio de guarda correspondiente a la baulera <b>${esc(b.baulera.codigo)}</b>, con efecto al ${o(efecto, 12)}.`);
  clausulas.push(entregada
    ? `<b>Restitución de la baulera.</b> El Cliente restituyó la baulera el ${o(fecha(b.entregadaAt), 12)}, vacía y sin pertenencias en su interior. La Empresa la recibe de conformidad.`
    : `<b>Restitución de la baulera.</b> El Cliente se compromete a retirar la totalidad de sus pertenencias y a restituir la baulera vacía a más tardar el ${o(fecha(b.ocupaHasta), 12)}. Si a esa fecha la baulera no fue restituida, el servicio se seguirá devengando hasta su restitución efectiva.`);
  clausulas.push(b.saldo === null || b.saldo === undefined
    ? `<b>Estado de cuenta.</b> Saldo pendiente a la fecha: $ ${hueco(16)}.`
    : b.saldo > 0
      ? `<b>Estado de cuenta.</b> A la fecha se registra un saldo pendiente de <b>${plata(b.saldo)}</b>, que el Cliente reconoce y se compromete a cancelar.`
      : `<b>Estado de cuenta.</b> A la fecha no se registra deuda por este servicio.`);
  clausulas.push(`<b>Débito automático.</b> La adhesión al débito automático de este servicio en Mercado Pago queda cancelada y no se generarán nuevos cargos por la baulera indicada.`);
  clausulas.push(`<b>Accesos.</b> Desde la restitución de la baulera quedan sin efecto las credenciales y autorizaciones de acceso asociadas a ella.`);
  clausulas.push(`<b>Ejemplares.</b> Se firman dos ejemplares de un mismo tenor, uno para cada parte.`);

  const fila = (k: string, v: string) => `<tr><th>${k}</th><td>${v}</td></tr>`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Contrato de baja N° ${n} · ${esc(b.baulera.codigo)}</title>
<style>
@page { size: A4; margin: 18mm 18mm 16mm; }
* { box-sizing: border-box; }
body { font-family: Georgia, 'Times New Roman', serif; font-size: 11.5pt; line-height: 1.45; color: #111; margin: 0; }
.hoja { max-width: 174mm; margin: 0 auto; padding: 8mm 0; }
.cab { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #111; padding-bottom: 6px; }
.marca { font-family: Arial, Helvetica, sans-serif; font-size: 17pt; font-weight: 700; letter-spacing: .3px; }
.num { font-family: Arial, Helvetica, sans-serif; text-align: right; font-size: 10pt; }
.num b { font-size: 13pt; }
h1 { font-family: Arial, Helvetica, sans-serif; font-size: 14pt; margin: 16px 0 2px; text-align: center; letter-spacing: .5px; }
.sub { text-align: center; font-size: 10pt; color: #444; margin: 0 0 14px; }
table { width: 100%; border-collapse: collapse; margin: 10px 0 14px; font-family: Arial, Helvetica, sans-serif; font-size: 10pt; }
th, td { border: 1px solid #999; padding: 5px 8px; text-align: left; vertical-align: top; }
th { width: 34%; background: #f1f1f1; font-weight: 600; }
ol { margin: 6px 0 0; padding-left: 20px; }
li { margin-bottom: 7px; text-align: justify; }
.hueco { display: inline-block; border-bottom: 1px solid #111; height: 1em; vertical-align: baseline; }
.obs { margin-top: 10px; font-size: 10.5pt; }
.firmas { display: flex; gap: 14mm; margin-top: 26mm; font-family: Arial, Helvetica, sans-serif; font-size: 9.5pt; }
.firma { flex: 1; border-top: 1px solid #111; padding-top: 5px; }
.firma small { display: block; color: #444; margin-top: 12px; }
.pie { margin-top: 12mm; font-family: Arial, Helvetica, sans-serif; font-size: 8pt; color: #666; text-align: center; }
.anulada { border: 2px solid #b00; color: #b00; font-family: Arial, Helvetica, sans-serif; font-weight: 700; text-align: center; padding: 6px; margin: 10px 0; }
.noprint { text-align: center; padding: 10px; background: #f5f5f5; }
.noprint button { font-size: 14px; padding: 8px 16px; cursor: pointer; }
@media print { .noprint { display: none; } .hoja { padding: 0; } }
</style></head><body>
<div class="noprint"><button onclick="window.print()">Imprimir / Guardar como PDF</button></div>
<div class="hoja">
<div class="cab">
  <div class="marca">${esc(EMPRESA.marca)}</div>
  <div class="num">Baja N° <b>${n}</b><br>${esc(EMPRESA.lugar)}, ${esc(emitido)}</div>
</div>
<h1>CONTRATO DE BAJA</h1>
<p class="sub">Constancia de baja del servicio y restitución de la baulera</p>
${b.estado === 'anulada' ? '<div class="anulada">BAJA ANULADA — SIN EFECTO</div>' : ''}
<p>Entre <b>${esc(EMPRESA.razonSocial)}</b> («${esc(EMPRESA.marca)}», en adelante <b>la Empresa</b>) y <b>${esc(b.cliente.nombre) || hueco(30)}</b>, DNI/CUIT ${o(b.cliente.dni, 14)} (en adelante <b>el Cliente</b>), se deja constancia de lo siguiente:</p>
<table>
${fila('Baulera', `<b>${esc(b.baulera.codigo)}</b>${b.baulera.m2 ? ` · ${esc(String(b.baulera.m2).replace('.', ','))} m²` : ''}`)}
${fila('Cliente', `${esc(b.cliente.nombre)}${b.cliente.telefono ? ` · Tel. ${esc(b.cliente.telefono)}` : ''}${b.cliente.email ? ` · ${esc(b.cliente.email)}` : ''}`)}
${fila('Inicio del servicio', esc(fecha(b.inicio)) || hueco(12))}
${fila('Baja solicitada por', b.pedidaPor === 'cliente' ? 'El Cliente' : 'La Empresa')}
${fila('Fecha de la solicitud', esc(fecha(b.solicitadaAt)))}
${fila('Servicio abonado hasta', esc(fecha(b.ocupaHasta)) || '—')}
${fila('Restitución de la baulera', entregada ? esc(fecha(b.entregadaAt)) : 'Pendiente')}
</table>
<ol>
${clausulas.map((c) => `<li>${c}</li>`).join('\n')}
</ol>
${b.motivo ? `<p class="obs"><b>Motivo de la baja:</b> ${esc(b.motivo)}</p>` : ''}
<div class="firmas">
  <div class="firma">Firma del Cliente<small>Aclaración:</small><small>DNI:</small></div>
  <div class="firma">Por ${esc(EMPRESA.marca)}<small>Aclaración:</small><small>Cargo:</small></div>
</div>
<p class="pie">Baja N° ${n} · Baulera ${esc(b.baulera.codigo)} · Documento generado por el sistema de ${esc(EMPRESA.marca)} el ${esc(emitido)}</p>
</div>
</body></html>`;
}
