import { api } from './api';

// OCUPADA · PAGO PENDIENTE y link de suscripción para quien ya ocupa la baulera (02/12/2026).
export type DesdeCobro = 'hoy' | 'proximo_1';
export interface LinkSuscripcion { planId: string; initPoint: string; monto: number; desde: DesdeCobro; creadaAt: string; vence: string }

const quiet = { skipErrorAlert: true } as object;
const ruta = (roomId: string, accion: string) => `/admin/pago-pendiente/${encodeURIComponent(roomId)}/${accion}`;

// Baulera que figura libre o bloqueada pero tiene a alguien adentro → ocupada con pago pendiente.
export const marcarPagoPendiente = async (roomId: string, d: { nombre: string; email?: string; telefono?: string; dni?: string }): Promise<void> => {
  await api.post(ruta(roomId, 'marcar'), d, quiet);
};

// El cliente regularizó por otro medio: saca la marca (la baulera sigue ocupada).
export const marcarAlDia = async (roomId: string, nota: string): Promise<void> => {
  await api.post(ruta(roomId, 'al-dia'), { nota }, quiet);
};

// Link de suscripción (débito automático) para quien ya ocupa. Vale 48 horas; uno solo vivo.
export const generarLinkSuscripcion = async (roomId: string, p: { monto?: number; desde: DesdeCobro }): Promise<LinkSuscripcion> =>
  (await api.post(ruta(roomId, 'link'), p, quiet)).data;

// Horas que le quedan a un link (0 o menos = vencido).
export const horasRestantes = (vence: string): number => Math.ceil((Date.parse(vence) - Date.now()) / 3600_000);
