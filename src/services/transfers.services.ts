import { api } from './api';

export interface Transfer {
  id: string;
  status: 'approved' | 'cancelled';
  bauleraCodigo: string;
  customerName: string;
  amount: number;
  paidOn: string;      // 'YYYY-MM-DD'
  periods: string[];   // 'YYYY-MM'
  receipt: string | null;
  createdBy: string;
  voidedBy?: string | null;
  voidReason?: string | null;
}
export interface MissingTransfer { roomId: string; baulera: string; cliente: string; ultimoMes: string | null }

const quiet = { skipErrorAlert: true } as object;

export const getRoomTransfers = async (roomId: string): Promise<Transfer[]> =>
  (await api.get(`/admin/transfers/room/${encodeURIComponent(roomId)}`, quiet)).data.data;

export const getMissingTransfers = async (): Promise<{ month: string; desdeDia: number; activo: boolean; data: MissingTransfer[] }> =>
  (await api.get('/admin/transfers/missing', quiet)).data;

export interface NewTransfer { roomId: string; amount: number; paidOn: string; firstPeriod: string; months: number; receipt?: string; confirmar?: boolean }
export const addTransfer = async (p: NewTransfer): Promise<Transfer> => (await api.post('/admin/transfers', p, quiet)).data;

export const voidTransfer = async (id: string, reason: string): Promise<Transfer> =>
  (await api.post(`/admin/transfers/${id}/void`, { reason }, quiet)).data;

// Hoy en hora argentina ('YYYY-MM-DD') — toISOString() solo daría el día siguiente después de las 21.
export const hoyAR = (): string => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
export const mesLargo = (m: string): string => {
  const [y, mm] = m.split('-').map(Number);
  return new Date(y, mm - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
};
export const fechaCorta = (f: string): string => f.split('-').reverse().join('/');
export const pesos = (n: number): string => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;

// Error del backend: texto para mostrar, y avisos si lo que pide es una confirmación.
export const errorDe = (e: unknown, porDefecto: string): { texto: string; code?: string; avisos: string[] } => {
  const d = (e as { response?: { data?: { error?: string; code?: string; avisos?: string[] } } })?.response?.data;
  return { texto: d?.error || porDefecto, code: d?.code, avisos: d?.avisos || [] };
};
