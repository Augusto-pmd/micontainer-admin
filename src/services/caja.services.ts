import { api } from './api';
import type { Transfer } from './transfers.services';

export type ExpenseType = 'operativo' | 'obra' | 'no_computa';
export interface Expense {
  id: string; month: string; date: string; provider: string; amountNet: number;
  type: ExpenseType; fixed: boolean; note: string | null; createdBy: string; voidedAt?: string | null; voidedBy?: string | null;
}
export interface Caja {
  estado: 'estimado' | 'confirmado';
  mercadoPago: number; transferencias: number; devoluciones: number;
  cobradoTotal: number; cobradoSinIva: number;
  facturadoNeto: number | null; diferencia: number | null;
  gastosOperativos: number; gastosEstimados: number; gastosObra: number; gastosNoComputa: number;
  faltantes: Array<{ provider: string; amountNet: number; fromMonth: string }>;
  resultado: number; fee: number; feeIva: number; feeTotal: number;
}
export interface CajaMes {
  month: string;
  mpError: string | null;
  caja: Caja | null;
  mp: { cantidad: number; comisiones: number; otros: { cantidad: number; total: number }; cuenta: { id: string; nombre: string }; at: string; viejo: boolean } | null;
  // Solo en el mes en curso: lo esperado por suscripciones y lo que falta debitar (dato aparte).
  pendienteMp?: { suscripciones: number; mensual: number; faltan: { cantidad: number; total: number; proximo: string | null } | null } | null;
  transfers: Transfer[];
  gastos: Expense[];
  close: { invoicedNet: number } | null;
}

const quiet = { skipErrorAlert: true } as object;
export const getCaja = async (month: string, refresh = false): Promise<CajaMes> =>
  (await api.get(`/admin/caja/${month}${refresh ? '?refresh=1' : ''}`, quiet)).data;

export interface NewExpense { date: string; month: string; provider: string; amountNet: number; type: ExpenseType; fixed: boolean; note?: string }
export const addExpense = async (p: NewExpense): Promise<Expense> => (await api.post('/admin/caja/expenses', p, quiet)).data;
export const voidExpense = async (id: string): Promise<Expense> => (await api.post(`/admin/caja/expenses/${id}/void`, {}, quiet)).data;
export const setFacturado = async (month: string, invoicedNet: number | null): Promise<void> => { await api.put(`/admin/caja/${month}/close`, { invoicedNet }, quiet); };
