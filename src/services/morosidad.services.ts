import { api } from './api';

// ESTUDIO DE MOROSIDAD (solo dueños; el servidor decide). Solo lectura.
export interface MesMorosidad {
  mes: string; parcial: boolean; error: boolean;
  cuotas: number; monto: number;
  primerIntento: number; atrasoMismoMes: number; atrasoMesSiguiente: number; atrasoDespues: number;
  sinPagar: number; enReintento: number; enMora: number; incobrable: number;
  montoSinPagar: number; montoIncobrable: number;
  pctNoATermino: number | null; pctSinCobrar: number | null; demoraMediana: number | null;
}
export type EstadoAbierto = 'en_reintento' | 'en_mora' | 'incobrable';
export interface CasoAbierto {
  baulera: string; cliente: string; mes: string; monto: number; dias: number;
  estado: EstadoAbierto; motivo: string; intentos: number; sinDebito: boolean; sigueAdentro: boolean | null;
}
export interface Morosidad {
  at: string; hoy: string; desde: string; hasta: string;
  criterio: { diasReintento: number; diasIncobrable: number; diasMismaCuota: number };
  ocupacion: { ocupadas: number; habilitadas: number; bloqueadas: number; total: number; pct: number | null; pctSobreTotal: number | null; pagoPendiente: number };
  totales: {
    meses: number; cuotas: number; monto: number; primerIntento: number; conAtraso: number; porLink: number; porTransferencia: number; porOtroPago?: number;
    sinPagar: number; montoSinPagar: number; incobrable: number; montoIncobrable: number;
    pctNoATermino: number | null; pctRecuperado: number | null; pctSinCobrar: number | null; pctMontoSinCobrar: number | null; pctMontoIncobrable: number | null;
  };
  meses: MesMorosidad[];
  demoras: { casos: number; mediana: number | null; promedio: number | null; tramos: Array<{ tramo: string; n: number }> };
  motivos: Array<{ motivo: string; n: number }>;
  abierta: {
    cantidad: number; total: number; enReintento: number; enMora: number; incobrable: number; tramos: Array<{ tramo: string; n: number; monto: number }>; casos: CasoAbierto[];
    debitoCortado?: Array<{ baulera: string; desde: string; mesesSinDebito: number; estimado: number }>;
  };
  reincidencia: { clientes: number; conAtraso: number; reincidentes: number; pctDeLosAtrasos: number | null };
  calidad: {
    pagosLeidos: number; debitos: number; vinculo: { baulera: number; suscripcion: number; pagador: number; ninguno: number };
    cuotasSinDebito: number; altasNoConcretadas: number; mesesConError: string[]; cuenta: { id: string; nombre: string };
  };
}

const quiet = { skipErrorAlert: true, timeout: 120_000 } as object;
export const getMorosidad = async (meses: number, refresh = false): Promise<Morosidad> =>
  (await api.get(`/admin/morosidad?meses=${meses}${refresh ? '&refresh=1' : ''}`, quiet)).data;

// PLANILLA para Excel (separador ; y coma decimal, como lo abre un Excel en español).
const celda = (v: string | number | null): string => {
  if (v === null) return '';
  if (typeof v === 'number') return String(v).replace('.', ',');
  return /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};
export function planillaMorosidad(d: Morosidad): string {
  const filas: Array<Array<string | number | null>> = [
    ['ESTUDIO DE MOROSIDAD', `${d.desde} a ${d.hasta}`, `leído el ${d.at.slice(0, 10)}`],
    [],
    ['MES POR MES'],
    ['Mes', 'Cuotas', 'Importe', 'Al primer intento', 'Con atraso (mismo mes)', 'Con atraso (mes siguiente)', 'Con atraso (más tarde)', 'Sin pagar', 'En reintento', 'En mora', 'Incobrable', 'Importe sin pagar', 'Importe incobrable', '% no pagó a término', '% sin cobrar', 'Demora mediana (días)', 'Nota'],
    ...d.meses.map((m) => [m.mes, m.cuotas, m.monto, m.primerIntento, m.atrasoMismoMes, m.atrasoMesSiguiente, m.atrasoDespues, m.sinPagar, m.enReintento, m.enMora, m.incobrable, m.montoSinPagar, m.montoIncobrable, m.pctNoATermino, m.pctSinCobrar, m.demoraMediana, m.error ? 'No se pudo leer' : m.parcial ? 'Mes en curso' : '']),
    [],
    ['CUÁNTO TARDAN EN PAGAR'], ['Tramo', 'Cuotas'],
    ...d.demoras.tramos.map((t) => [t.tramo, t.n]),
    [],
    ['MOTIVOS DE RECHAZO'], ['Motivo', 'Cuotas'],
    ...d.motivos.map((t) => [t.motivo, t.n]),
    [],
    ['DEUDA ABIERTA HOY'],
    ['Baulera', 'Cliente', 'Mes', 'Importe', 'Días', 'Estado', 'Motivo', 'Intentos de débito', 'Sigue ocupando'],
    ...d.abierta.casos.map((c) => [c.baulera, c.cliente, c.mes, c.monto, c.dias, c.estado.replace(/_/g, ' '), c.motivo, c.intentos, c.sigueAdentro === null ? 'sin dato' : c.sigueAdentro ? 'sí' : 'no']),
    [],
    ['DÉBITO CORTADO (Mercado Pago dejó de intentar y la baulera sigue ocupada; no está sumado arriba)'],
    ['Baulera', 'Última cuota intentada', 'Meses sin débito desde entonces', 'Importe estimado'],
    ...(d.abierta.debitoCortado || []).map((c) => [c.baulera, c.desde, c.mesesSinDebito, c.estimado]),
  ];
  return '﻿' + filas.map((f) => f.map(celda).join(';')).join('\r\n');
}
