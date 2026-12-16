import { api } from './api';

// REGISTRO DE BAJAS (16/12/2026). Cada baja nace sola en el servidor (cuando el cliente cancela en
// Mercado Pago, con «Dar de baja» o con «Liberar baulera / dar de baja») y guarda una foto de los
// datos de ese momento. Acá se listan, se completan y se imprime el contrato de baja.
export type EstadoBaja = 'solicitada' | 'entregada' | 'anulada';
export interface Baja {
  id: string; numero: number; estado: EstadoBaja;
  pedidaPor: 'cliente' | 'empresa';
  origen: string;
  solicitadaAt: string;           // ISO
  ocupaHasta: string | null;      // 'YYYY-MM-DD'
  entregadaAt: string | null;     // ISO
  cliente: { nombre: string; dni: string; email: string; telefono: string };
  baulera: { codigo: string; roomId: string; m2: number; precio: number };
  reservationId: string | null;
  inicio: string | null;          // 'YYYY-MM-DD'
  saldo: number | null;
  motivo: string; nota: string; operador: string;
  historica?: boolean; incompleta?: boolean;
  anuladaMotivo?: string;
}
export interface CambiosBaja {
  motivo?: string; nota?: string; saldo?: number | null; pedidaPor?: 'cliente' | 'empresa';
  ocupaHasta?: string | null; inicio?: string | null; entregadaEl?: string | null; estado?: EstadoBaja;
  cliente?: Partial<Baja['cliente']>;
}

const quiet = { skipErrorAlert: true } as object;
export const getBajas = async (): Promise<Baja[]> => (await api.get('/admin/bajas', quiet)).data.data;
export const editarBaja = async (id: string, cambios: CambiosBaja): Promise<Baja> => (await api.patch(`/admin/bajas/${encodeURIComponent(id)}`, cambios, quiet)).data;

// 'YYYY-MM-DD' de una fecha ISO, en hora argentina (toISOString solo daría el día siguiente a la noche).
export const diaAR = (iso: string | null | undefined): string => {
  const s = String(iso || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t - 3 * 3600_000).toISOString().slice(0, 10) : '';
};
export const numeroBaja = (n: number): string => String(n).padStart(4, '0');
