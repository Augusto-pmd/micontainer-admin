import type { Baja } from '@/services/bajas.services';

// CONTRATO DE BAJA para imprimir (16/12/2026, pedido Augusto). Se arma solo desde el registro de la
// baja: no consulta nada. TODO texto que viene de la base pasa por esc().
//
// BORRADOR: el texto de las cláusulas es una PROPUESTA para que Augusto (y quien él consulte) lo
// revise. No es un texto legal validado. La razón social sí está confirmada.
export const EMPRESA = {
  marca: 'Mi Container',
  razonSocial: 'CORDIS MS S.A.',   // confirmado por Augusto el 16/12/2026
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

// logoUrl: dirección ABSOLUTA del logo (la ventana de impresión es una página en blanco). Sin logo,
// el encabezado sale con el nombre de la marca en texto.
export function armarContratoBaja(b: Baja, ahora: Date = new Date(), logoUrl = ''): string {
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
/* GRÁFICA DE MI CONTAINER (16/12/2026): logo, negro y verde de marca (#5ECA00), tipografía de palo seco. */
@page { size: A4; margin: 16mm 18mm 14mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 10.5pt; line-height: 1.5; color: #111; margin: 0; }
.hoja { max-width: 174mm; margin: 0 auto; padding: 8mm 0; }
.cab { display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; border-bottom: 2.5px solid #111; position: relative; }
.cab::after { content: ''; position: absolute; left: 0; bottom: -2.5px; width: 34mm; height: 2.5px; background: #5ECA00; }
.logo { height: 25mm; width: auto; display: block; margin: -4mm 0 -4mm -4mm; } /* el PNG trae aire alrededor */
.marca { font-size: 18pt; font-weight: 800; letter-spacing: .5px; text-transform: uppercase; }
.marca span { color: #5ECA00; }
.num { text-align: right; font-size: 9pt; color: #444; line-height: 1.35; }
.num b { display: block; font-size: 15pt; color: #111; letter-spacing: .5px; }
.num i { font-style: normal; text-transform: uppercase; letter-spacing: 1.5px; font-size: 7.5pt; color: #5ECA00; font-weight: 700; }
h1 { font-size: 15pt; font-weight: 800; margin: 20px 0 2px; letter-spacing: 2.5px; text-transform: uppercase; }
.sub { font-size: 9pt; color: #555; margin: 0 0 16px; letter-spacing: .3px; }
table { width: 100%; border-collapse: collapse; margin: 12px 0 16px; font-size: 9.5pt; }
th, td { border-bottom: 1px solid #d9d9d9; padding: 6px 8px; text-align: left; vertical-align: top; }
tr:first-child th, tr:first-child td { border-top: 1px solid #111; }
tr:last-child th, tr:last-child td { border-bottom: 1px solid #111; }
th { width: 34%; font-weight: 700; text-transform: uppercase; font-size: 7.8pt; letter-spacing: .8px; color: #333; background: #f5f5f5; }
ol { margin: 6px 0 0; padding-left: 0; list-style: none; counter-reset: c; }
li { margin-bottom: 8px; text-align: justify; padding-left: 9mm; position: relative; counter-increment: c; }
li::before { content: counter(c); position: absolute; left: 0; top: 1px; width: 5.5mm; height: 5.5mm; line-height: 5.5mm; text-align: center; font-size: 8pt; font-weight: 800; color: #111; border: 1.5px solid #5ECA00; border-radius: 1.2mm; }
.hueco { display: inline-block; border-bottom: 1px solid #111; height: 1em; vertical-align: baseline; }
.obs { margin-top: 12px; font-size: 9.5pt; padding: 6px 10px; border-left: 3px solid #5ECA00; background: #f5f5f5; }
.firmas { display: flex; gap: 14mm; margin-top: 26mm; font-size: 9pt; }
.firma { flex: 1; border-top: 1.5px solid #111; padding-top: 5px; font-weight: 700; text-transform: uppercase; letter-spacing: .8px; font-size: 8pt; }
.firma small { display: block; color: #555; margin-top: 12px; font-weight: 400; text-transform: none; letter-spacing: 0; font-size: 8.5pt; }
.pie { margin-top: 12mm; padding-top: 6px; border-top: 1px solid #d9d9d9; font-size: 7.5pt; color: #666; display: flex; justify-content: space-between; gap: 8mm; }
.pie b { color: #111; letter-spacing: 1.5px; text-transform: uppercase; font-size: 7pt; }
.anulada { border: 2px solid #b00; color: #b00; font-weight: 800; text-align: center; padding: 6px; margin: 10px 0; letter-spacing: 1px; }
.noprint { text-align: center; padding: 10px; background: #f5f5f5; }
.noprint button { font-size: 14px; padding: 8px 16px; cursor: pointer; }
@media print { .noprint { display: none; } .hoja { padding: 0; } }
</style></head><body>
<div class="noprint"><button onclick="window.print()">Imprimir / Guardar como PDF</button></div>
<div class="hoja">
<div class="cab">
  ${logoUrl ? `<img class="logo" src="${esc(logoUrl)}" alt="${esc(EMPRESA.marca)}">` : '<div class="marca"><span>Mi</span>Container</div>'}
  <div class="num"><i>Baja N°</i><b>${n}</b>${esc(EMPRESA.lugar)}<br>${esc(emitido)}</div>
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
<div class="pie"><span><b>${esc(EMPRESA.marca)}</b> · ${esc(EMPRESA.razonSocial)} · Guardá lo que querés</span><span>Baja N° ${n} · Baulera ${esc(b.baulera.codigo)} · emitido el ${esc(emitido)}</span></div>
</div>
</body></html>`;
}
