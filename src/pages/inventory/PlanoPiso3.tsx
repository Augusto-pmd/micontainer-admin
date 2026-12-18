import type { StorageRoom } from '@/types/storageRoom';
import { CELDAS_PISO3, PLANO_PISO3 } from './piso3Celdas';

// PLANO DEL PISO 3 dentro de Inventario (pedido Augusto, 02/12/2026): las mismas bauleras, los mismos
// colores y el mismo clic que la grilla, pero cada una en su lugar real. Las que el plano trae y el
// sistema todavía no tiene cargadas se ven en línea punteada y no se pueden tocar.
export type EstadoCobro = 'recobro' | 'rojo' | 'naranja' | 'gap' | null;

const COLOR: Record<string, { fill: string; stroke: string; ink: string }> = {
  available: { fill: '#dcfce7', stroke: '#4ade80', ink: '#166534' },
  occupied:  { fill: '#fee2e2', stroke: '#f87171', ink: '#991b1b' },
  reserved:  { fill: '#fef9c3', stroke: '#facc15', ink: '#854d0e' },
  blocked:   { fill: '#f3f4f6', stroke: '#9ca3af', ink: '#4b5563' },
  pendiente: { fill: '#fcd34d', stroke: '#b45309', ink: '#451a03' }, // ocupada con pago pendiente
  recobro:   { fill: '#ede9fe', stroke: '#8b5cf6', ink: '#5b21b6' },
  rojo:      { fill: '#fecaca', stroke: '#dc2626', ink: '#7f1d1d' },
  naranja:   { fill: '#ffedd5', stroke: '#f97316', ink: '#9a3412' },
  gap:       { fill: '#e0f2fe', stroke: '#0ea5e9', ink: '#075985' },
};
const ROTULO: Record<string, string> = { available: 'Disponible', occupied: 'Ocupada', reserved: 'Reservada', blocked: 'Bloqueada' };
const AVISO: Record<string, string> = { recobro: 'RECOBRO EN CURSO', rojo: 'PAGO RECHAZADO O DEUDA', naranja: 'PAGO RECHAZADO', gap: 'PROPORCIONAL SIN COBRAR' };
const MARCA: Record<string, string> = { recobro: '$ ⟳', rojo: '$ !', naranja: '$ !', gap: '$ ◔' };

const codigo = (r: StorageRoom) => String(r.space || '').trim().toUpperCase();
export const estaEnPlanoPiso3 = (r: StorageRoom) => CELDAS_PISO3.some((c) => c.code === codigo(r));

export default function PlanoPiso3({ rooms, visibles, estadoDe, onClick }: {
  rooms: StorageRoom[];              // todas las del piso (sin filtrar)
  visibles: Set<string | number>;    // ids que pasan el filtro/búsqueda: el resto se atenúa
  estadoDe: (r: StorageRoom) => EstadoCobro;
  onClick: (r: StorageRoom) => void;
}) {
  const porCodigo = new Map(rooms.map((r) => [codigo(r), r]));
  const sinCargar = CELDAS_PISO3.filter((c) => !porCodigo.has(c.code));
  const repetidas = [...new Set(CELDAS_PISO3.filter((c) => c.dup).map((c) => c.code))];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-3 text-xs text-gray-500">
        {sinCargar.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-sm border border-dashed border-gray-400 bg-white" />
            {sinCargar.length} del plano todavía sin cargar en el sistema
          </span>
        )}
        {repetidas.length > 0 && <span className="text-amber-700">El plano repite el número {repetidas.join(', ')} en dos lugares</span>}
      </div>
      <svg viewBox={`0 0 ${PLANO_PISO3.w} ${PLANO_PISO3.h}`} className="w-full max-w-[440px] mx-auto block" role="group" aria-label="Plano del piso 3">
        {CELDAS_PISO3.map((c, i) => {
          const room = porCodigo.get(c.code);
          if (!room) {
            return (
              <g key={i}>
                <title>{`${c.code} · en el plano${c.m2 ? ` (módulo ${c.mod}, ${String(c.m2).replace('.', ',')} m²)` : ''} · todavía no está cargada en el sistema`}</title>
                <polygon points={c.pts} fill="#ffffff" stroke="#9ca3af" strokeWidth={0.4} strokeDasharray="1.4 1" />
                <text x={c.cx} y={c.cy + 1.2} textAnchor="middle" fontSize={3.4} fill="#9ca3af">{c.code}</text>
              </g>
            );
          }
          const estado = estadoDe(room);
          const pendiente = room.status === 'occupied' && !!(room as unknown as { pagoPendiente?: boolean }).pagoPendiente;
          const col = COLOR[estado || (pendiente ? 'pendiente' : room.status)] || COLOR.available;
          const apagada = !visibles.has(room.id);
          const alto = Math.abs(Number(c.pts.split(' ')[2].split(',')[1]) - Number(c.pts.split(' ')[1].split(',')[1]));
          const dosLineas = alto >= 14;
          const titulo = `${room.space} · ${estado ? AVISO[estado] : pendiente ? 'Ocupada · PAGO PENDIENTE' : ROTULO[room.status] || room.status}${room.areaM2 ? ` · ${room.areaM2} m²` : ''}${(room as unknown as { bajaProgramada?: string }).bajaProgramada ? ` · BAJA: la conserva hasta el ${String((room as unknown as { bajaProgramada?: string }).bajaProgramada).split('-').reverse().join('/')}` : ''}${c.dup ? ' · OJO: el plano repite este número' : ''} — tocá para ver detalle`;
          return (
            <g key={i} role="button" tabIndex={0} aria-label={titulo} style={{ cursor: 'pointer', opacity: apagada ? 0.25 : 1 }}
              className={estado ? 'titila' : undefined}
              onClick={() => onClick(room)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(room); } }}>
              <title>{titulo}</title>
              <polygon points={c.pts} fill={col.fill} stroke={c.dup ? '#d97706' : col.stroke} strokeWidth={c.dup ? 0.9 : 0.7} strokeDasharray={c.dup ? '2 1' : undefined} />
              <text x={c.cx} y={c.cy + (dosLineas ? -0.4 : 1.2)} textAnchor="middle" fontSize={3.4} fontWeight={700} fill={col.ink}>{room.space}</text>
              {dosLineas && (
                <text x={c.cx} y={c.cy + 3.8} textAnchor="middle" fontSize={2.8} fontWeight={estado ? 700 : 400} fill={col.ink} opacity={estado ? 1 : 0.65}>
                  {estado ? MARCA[estado] : pendiente ? '$ pend.' : room.areaM2 ? `${room.areaM2}m²` : ''}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
