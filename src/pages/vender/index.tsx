import { useEffect, useState } from "react";
import { createManualSale, createOneTimeSale, createPlanSale, createTransferSale } from "../../services/sales.services";
import { errorDe, hoyAR, mesLargo, pesos } from "../../services/transfers.services";
import { getFreeRoomsByM2, type FreeRoom } from "../../services/reservation.admin.services";
import { getAllStorageRoomsServices } from "../../services/storageRoom.services";
import { getLeads, type Lead } from "../../services/leads.services";
import { getCustomerByIdServices } from "../../services/customer.services";

// Búsqueda sin tildes ni mayúsculas ("Pérez" = "perez").
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Hay fichas históricas con "-" o un teléfono en el campo email: eso no es un email.
const esEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim());

// Lo mismo con el teléfono: menos de 6 dígitos ("-") se toma como vacío.
const telOk = (s: string) => (s.replace(/\D/g, "").length >= 6 ? s.trim() : "");

export default function Vender() {
  const [form, setForm] = useState({
    name: "", email: "", phone: "", dni: "",
    m2: "", storageRoomId: "", bauleraCodigo: "",
    startDate: "", endDate: "", durationMonths: "1",
    promoMonths: "0", promoUnit: "months", discountPct: "0", priceOverride: "",
    // 3 RUTAS SEPARADAS: subscription -> /sell · onetime -> /sell-onetime · plan -> /sell-plan
    paymentMode: "subscription",
    // TRANSFERENCIA: la plata ya entró al banco (4ta ruta, /sell-transfer)
    amount: "", paidOn: hoyAR(), firstPeriod: hoyAR().slice(0, 7), receipt: "",
  });
  const [opId, setOpId] = useState(() => crypto.randomUUID());
  const [vendida, setVendida] = useState<{ baulera: string; total: number } | null>(null);
  const [freeRooms, setFreeRooms] = useState<FreeRoom[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  // Medidas REALES de la sucursal (listado, no tipeo a mano — evita errores de carga).
  const [sizes, setSizes] = useState<Array<{ m2: number; libres: number }>>([]);
  useEffect(() => {
    (async () => {
      try {
        const res: any = await getAllStorageRoomsServices({ limit: 250 } as any);
        const rooms: any[] = res?.data || res?.rooms || (Array.isArray(res) ? res : []);
        const map = new Map<number, number>();
        rooms.forEach((r) => {
          const m2 = Number(r.areaM2) || 0;
          if (m2 <= 0) return; // excluye las anuladas (0 m²)
          map.set(m2, (map.get(m2) || 0) + (r.status === "available" ? 1 : 0));
        });
        setSizes([...map.entries()].map(([m2, libres]) => ({ m2, libres })).sort((a, b) => a.m2 - b.m2));
      } catch { /* si falla, el select queda vacío pero editable */ }
    })();
  }, []);
  // CLIENTE EXISTENTE (01/12/2026): para revender a un cliente sin recargar sus datos.
  // Fuente: GET /leads — trae a TODOS los clientes (deduplicados por persona). No se usa
  // GET /customer?search= porque ordena por createdAt y deja afuera a los ~99 clientes
  // históricos que no tienen ese campo.
  const [clientes, setClientes] = useState<Lead[]>([]);
  const [clientesError, setClientesError] = useState(false);
  const [q, setQ] = useState("");
  const [elegido, setElegido] = useState<Lead | null>(null);
  useEffect(() => {
    getLeads()
      .then((r) => setClientes(r.clientes || []))
      .catch(() => setClientesError(true));
  }, []);
  const coincidencias = (() => {
    const t = norm(q);
    if (t.length < 2) return [];
    const tDig = t.replace(/\D/g, "");
    return clientes.filter((c) =>
      norm(c.name).includes(t) ||
      norm(c.email).includes(t) ||
      (tDig.length >= 4 && c.phone.replace(/\D/g, "").includes(tDig)) ||
      (c.bauleras || []).some((b) => norm(b).includes(t))
    ).slice(0, 8);
  })();
  const elegirCliente = async (c: Lead) => {
    setElegido(c);
    setQ("");
    setForm((f) => ({ ...f, name: c.name, email: esEmail(c.email) ? c.email.trim() : "", phone: telOk(c.phone), dni: "" }));
    // El DNI no viene en /leads: se completa desde la ficha del cliente.
    try {
      const full: any = await getCustomerByIdServices(c.id);
      const dni = String(full?.dni || full?.cuit || "");
      const phone = telOk(String(full?.phone || ""));
      setForm((f) => ({ ...f, dni: f.dni || dni, phone: f.phone || phone }));
    } catch { /* si falla, el DNI queda para cargar a mano */ }
  };
  const limpiarCliente = () => {
    setElegido(null);
    setForm((f) => ({ ...f, name: "", email: "", phone: "", dni: "" }));
  };

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    initPoint: string; monthly: number; duration: number; paymentMode?: string; total?: number;
    // Mes gratis (modelo 31/07): UN SOLO link. El backend manda las fechas del ciclo y la
    // estimación de lo que MP va a cobrar de proporcional al terminar el período gratis.
    gratis?: string; finGratis?: string; primerDebito?: string; trialDays?: number;
    proporcionalDias?: number; proporcionalEstimado?: number; proporcionalFecha?: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const buscarBauleras = async (m2v?: number) => {
    const m2 = m2v ?? Number(form.m2);
    if (!m2) return;
    setLoadingRooms(true);
    try {
      const rooms = await getFreeRoomsByM2(m2);
      setFreeRooms(rooms);
    } catch {
      setFreeRooms([]);
    } finally {
      setLoadingRooms(false);
    }
  };

  // Venta por TRANSFERENCIA: registra la venta ya cobrada. El mismo opId viaja en los reintentos: si la
  // primera llegó al servidor, la segunda se rechaza en vez de vender dos veces.
  const registrarTransferencia = async (confirmar = false): Promise<void> => {
    setError("");
    if (!esEmail(form.email)) { setError("El email del cliente no es válido: revisalo"); return; }
    if (!form.m2) { setError("Carga la medida (m2)"); return; }
    if (!(Number(form.amount) > 0)) { setError("Carga el importe recibido"); return; }
    if (!form.paidOn || !form.firstPeriod) { setError("Carga la fecha y el primer mes que cubre"); return; }
    if (!confirmar && !window.confirm(`Vas a registrar una venta YA COBRADA por transferencia:\n\n• ${form.name || form.email}\n• ${form.bauleraCodigo || `baulera de ${form.m2} m² (automática)`}\n• ${pesos(Number(form.amount))}\n\n¿Ya viste la plata en el banco?`)) return;
    setSubmitting(true);
    try {
      const r = await createTransferSale({
        m2: Number(form.m2), storageRoomId: form.storageRoomId || undefined, bauleraCodigo: form.bauleraCodigo || undefined,
        name: form.name, email: form.email, phone: form.phone, dni: form.dni,
        durationMonths: Number(form.durationMonths) || 1, discountPct: Number(form.discountPct) || 0,
        priceOverride: form.priceOverride ? Number(form.priceOverride) : undefined,
        amount: Number(form.amount), paidOn: form.paidOn, firstPeriod: form.firstPeriod, receipt: form.receipt || undefined, opId, confirmar,
      });
      setVendida({ baulera: r.bauleraCodigo, total: r.total });
    } catch (e) {
      const x = errorDe(e, "No se pudo registrar la venta. Revisá Ventas en curso antes de reintentar.");
      if (x.code === "confirmar" && !confirmar) {
        if (window.confirm(`${x.avisos.join("\n")}\n\n¿La registro igual?`)) { setSubmitting(false); return registrarTransferencia(true); }
      } else setError(x.texto);
    } finally { setSubmitting(false); }
  };
  const otraVenta = () => {
    setVendida(null); setElegido(null); setOpId(crypto.randomUUID()); setFreeRooms([]);
    setForm((f) => ({ ...f, name: "", email: "", phone: "", dni: "", m2: "", storageRoomId: "", bauleraCodigo: "", amount: "", receipt: "" }));
  };

  const generar = async () => {
    setError("");
    setResult(null);
    if (!form.email) { setError("Carga el email del cliente"); return; }
    if (!esEmail(form.email)) { setError("El email del cliente no es válido: revisalo"); return; }
    if (!form.m2) { setError("Carga la medida (m2)"); return; }
    if (form.paymentMode === "onetime" && !(Number(form.durationMonths) >= 1)) { setError("Carga la cantidad de meses para el pago único"); return; }
    setSubmitting(true);
    try {
      const payload = {
        m2: Number(form.m2),
        storageRoomId: form.storageRoomId || undefined,
        bauleraCodigo: form.bauleraCodigo || undefined,
        name: form.name, email: form.email, phone: form.phone, dni: form.dni,
        startDate: form.startDate || undefined,
        endDate: form.endDate || undefined,
        durationMonths: form.durationMonths ? Number(form.durationMonths) : undefined,
        // El período gratis SOLO existe en la ruta plan. Suscripción y pago único mandan 0 SIEMPRE
        // (el mecanismo viejo de "promo gratis" en la suscripción no funcionaba y queda muerto).
        promoMonths: form.paymentMode === "plan" ? (Number(form.promoMonths) || 1) : 0,
        promoUnit: form.paymentMode === "plan" ? (form.promoUnit as "days" | "months") : undefined,
        discountPct: Number(form.discountPct) || 0,
        priceOverride: form.priceOverride ? Number(form.priceOverride) : undefined,
      };
      // Cada modo llama a SU endpoint (rutas separadas — no se cruzan)
      const r = form.paymentMode === "onetime"
        ? await createOneTimeSale(payload)
        : form.paymentMode === "plan"
          ? await createPlanSale(payload)
          : await createManualSale({ ...payload, paymentMode: "subscription" });
      setResult({
        initPoint: r.initPoint, monthly: r.monthly, duration: r.duration, paymentMode: form.paymentMode, total: r.total,
        gratis: r.gratis, finGratis: r.finGratis, primerDebito: r.primerDebito, trialDays: r.trialDays,
        proporcionalDias: r.proporcionalDias, proporcionalEstimado: r.proporcionalEstimado, proporcionalFecha: r.proporcionalFecha,
      });
    } catch (e: any) {
      setError(e?.response?.data?.error || e?.message || "No se pudo generar el link");
    } finally {
      setSubmitting(false);
    }
  };

  const link = result?.initPoint || "";
  const msg = `Hola${form.name ? " " + form.name : ""}! Te dejo el link para activar tu baulera en Mi Container: ${link}`;

  // CICLO del mes gratis (modelo 31/07): gratis DESDE HOY; al terminar, MP cobra solo el
  // proporcional hasta el 1°; después mes completo cada 1°. Fechas calculadas por el backend.
  const fFecha = (s?: string | null) => (s ? s.split("-").reverse().slice(0, 2).join("/") : "");
  const cicloPlan = result?.paymentMode === "plan" && result.finGratis
    ? { finGratisTxt: fFecha(result.finGratis), primerDebitoTxt: fFecha(result.primerDebito) }
    : null;
  // Normaliza el telefono a formato internacional para wa.me (Argentina: 549...)
  const waPhone = (() => {
    let p = form.phone.replace(/\D/g, "");
    if (p && !p.startsWith("54")) {
      p = p.replace(/^0/, "");      // saca 0 inicial (ej. 011)
      p = "549" + p;                 // movil Argentina
    }
    return p;
  })();
  const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
  const mailUrl = `mailto:${form.email}?subject=${encodeURIComponent("Tu link de pago - Mi Container")}&body=${encodeURIComponent(msg)}`;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  };

  const input = "w-full px-3 py-2.5 border border-gray-300 rounded-lg text-base focus:ring-2 focus:ring-green-500 focus:border-green-500 outline-none";
  const label = "block text-sm font-medium text-gray-700 mb-1";

  return (
    <div className="max-w-xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Vender</h1>
      <p className="text-sm text-gray-500 mb-6">Buscá un cliente existente o cargá uno nuevo, elegí la baulera, generá el link de pago y enviáselo.</p>

      <div className="space-y-5">
        <section className="bg-white rounded-xl border border-gray-200 p-4">
          <h2 className="font-semibold text-gray-800 mb-3">Cliente</h2>
          {elegido ? (
            <div className="flex items-center justify-between gap-2 bg-green-50 border border-green-200 rounded-lg px-3 py-2 mb-3 text-sm">
              <span className="text-green-900">
                <b>Cliente existente:</b> {elegido.name || elegido.email}
                {(elegido.bauleras || []).length > 0 && <span className="text-green-700"> · ya tiene {elegido.bauleras!.join(", ")}</span>}
              </span>
              <button type="button" onClick={limpiarCliente} className="text-green-800 underline whitespace-nowrap">Cambiar</button>
            </div>
          ) : (
            <div className="relative mb-3">
              <label className={label}>Buscar cliente existente</label>
              <input className={input} value={q} onChange={(e) => setQ(e.target.value)}
                placeholder={clientesError ? "No se pudo cargar la lista: cargá los datos a mano" : "Nombre, email, teléfono o baulera…"}
                disabled={clientesError} />
              {coincidencias.length > 0 && (
                <ul className="absolute z-10 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-72 overflow-auto">
                  {coincidencias.map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => elegirCliente(c)} className="w-full text-left px-3 py-2 hover:bg-green-50">
                        <div className="text-sm font-medium text-gray-900">{c.name || "(sin nombre)"}</div>
                        <div className="text-xs text-gray-500">{[c.email, c.phone, (c.bauleras || []).join(", ")].filter(Boolean).join(" · ")}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {norm(q).length >= 2 && coincidencias.length === 0 && (
                <p className="text-xs text-gray-500 mt-1">No hay coincidencias: es un cliente nuevo, cargá los datos abajo.</p>
              )}
            </div>
          )}
          {elegido && !esEmail(elegido.email) && (
            <p className="text-xs text-amber-700 mb-3">La ficha de este cliente no tiene un email válido: cargalo abajo para poder venderle.</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className={label}>Nombre</label><input className={input} value={form.name} onChange={(e) => set("name", e.target.value)} /></div>
            <div><label className={label}>Email *</label><input className={input} type="email" value={form.email} onChange={(e) => set("email", e.target.value)} /></div>
            <div><label className={label}>Telefono</label><input className={input} value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="549..." /></div>
            <div><label className={label}>DNI</label><input className={input} value={form.dni} onChange={(e) => set("dni", e.target.value)} /></div>
          </div>
        </section>

        <section className="bg-white rounded-xl border border-gray-200 p-4">
          <h2 className="font-semibold text-gray-800 mb-3">Baulera</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label}>Medida (m2) *</label>
              {/* Listado de medidas REALES (pedido Lucas 12/07): evita tipeos incorrectos si vende alguien nuevo */}
              <select
                className={input}
                value={form.m2}
                onChange={(e) => {
                  set("m2", e.target.value);
                  set("storageRoomId", "");
                  set("bauleraCodigo", "");
                  if (e.target.value) buscarBauleras(Number(e.target.value));
                }}
              >
                <option value="">Elegí la medida…</option>
                {sizes.map((s) => (
                  <option key={s.m2} value={s.m2}>{s.m2} m² {s.libres > 0 ? `· ${s.libres} libre${s.libres > 1 ? "s" : ""}` : "· sin stock"}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>Baulera (opcional)</label>
              <select className={input} value={form.storageRoomId} onChange={(e) => {
                const id = e.target.value;
                const r = freeRooms.find((x) => x.id === id);
                set("storageRoomId", id);
                set("bauleraCodigo", r?.space || r?.name || "");
              }}>
                <option value="">{loadingRooms ? "Buscando..." : freeRooms.length ? "Automatica / elegir" : "Pone la medida y tabula"}</option>
                {freeRooms.map((r) => (<option key={r.id} value={r.id}>{r.space || r.name || r.id}</option>))}
              </select>
            </div>
          </div>
        </section>

        <section className="bg-white rounded-xl border border-gray-200 p-4">
          <h2 className="font-semibold text-gray-800 mb-3">Forma de pago y precio</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
            <button type="button" onClick={() => set("paymentMode", "subscription")}
              className={`py-2.5 rounded-lg text-sm font-semibold border ${form.paymentMode === "subscription" ? "bg-green-600 text-white border-green-600" : "bg-white text-gray-700 border-gray-300"}`}>
              Suscripción mensual
            </button>
            <button type="button" onClick={() => { set("paymentMode", "onetime"); if (!(Number(form.durationMonths) > 1)) set("durationMonths", "6"); }}
              className={`py-2.5 rounded-lg text-sm font-semibold border ${form.paymentMode === "onetime" ? "bg-gray-800 text-white border-gray-800" : "bg-white text-gray-700 border-gray-300"}`}>
              Pago único (N meses)
            </button>
            <button type="button" onClick={() => { set("paymentMode", "plan"); if (!(Number(form.promoMonths) > 0)) set("promoMonths", "1"); }}
              className={`py-2.5 rounded-lg text-sm font-semibold border ${form.paymentMode === "plan" ? "bg-violet-700 text-white border-violet-700" : "bg-white text-gray-700 border-gray-300"}`}>
              Mes gratis (plan)
            </button>
            <button type="button" onClick={() => { set("paymentMode", "transfer"); set("durationMonths", "1"); }}
              className={`py-2.5 rounded-lg text-sm font-semibold border ${form.paymentMode === "transfer" ? "bg-sky-700 text-white border-sky-700" : "bg-white text-gray-700 border-gray-300"}`}>
              Transferencia
            </button>
          </div>
          <p className="text-xs text-gray-400 mb-3">
            {form.paymentMode === "subscription" && "Cobro mensual automático por Mercado Pago (suscripción). Corre hasta que el cliente la dé de baja."}
            {form.paymentMode === "transfer" && "El cliente YA pagó por transferencia. No genera link ni débito automático: la baulera queda ocupada y los meses siguientes se cargan desde la ficha en Inventario."}
            {form.paymentMode === "onetime" && "El cliente paga TODOS los meses de una (un solo cobro, sin débito automático). Vence al final y hay que renovar a mano. 12+ meses aplica el descuento anual de la tarifa."}
            {form.paymentMode === "plan" && "MES GRATIS = 2 links. Link 2 (pago único): el PROPORCIONAL de los días que quedan de ESTE mes (hoy → 1°) — esos días no se regalan; se paga ahora o después. El período GRATIS arranca ese 1° y dura la promo. Link 1 (suscripción): hoy paga $0 y el primer débito completo cae el 1° al terminar el gratis — y de ahí SIEMPRE el 1°."}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {form.paymentMode === "transfer" ? (
              <>
                <div><label className={label}>Fecha en que entró *</label><input className={input} type="date" max={hoyAR()} value={form.paidOn} onChange={(e) => set("paidOn", e.target.value)} /></div>
                <div><label className={label}>Importe recibido *</label><input className={input} type="number" min={1} value={form.amount} onChange={(e) => set("amount", e.target.value)} /></div>
                <div><label className={label}>Primer mes que cubre *</label><input className={input} type="month" value={form.firstPeriod} onChange={(e) => set("firstPeriod", e.target.value)} /></div>
                <div><label className={label}>Cantidad de meses *</label><input className={input} type="number" min={1} max={24} value={form.durationMonths} onChange={(e) => set("durationMonths", e.target.value)} /></div>
                <div className="sm:col-span-2"><label className={label}>N° de comprobante (opcional)</label><input className={input} value={form.receipt} onChange={(e) => set("receipt", e.target.value)} /></div>
              </>
            ) : (
              <div><label className={label}>Desde</label><input className={input} type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} /></div>
            )}
            {form.paymentMode === "onetime" && (
              <div><label className={label}>Meses a pagar de una *</label><input className={input} type="number" min={1} value={form.durationMonths} onChange={(e) => set("durationMonths", e.target.value)} /></div>
            )}
            {form.paymentMode === "plan" && (
              <div>
                <label className={label}>Tiempo gratis * <span className="font-normal text-gray-400">(personalizable por promo)</span></label>
                <div className="flex gap-2">
                  <input className={input} type="number" min={1} value={form.promoMonths} onChange={(e) => set("promoMonths", e.target.value)} />
                  <select className={input} value={form.promoUnit} onChange={(e) => set("promoUnit", e.target.value)}>
                    <option value="months">meses</option>
                    <option value="days">días</option>
                  </select>
                </div>
              </div>
            )}
            {form.paymentMode === "plan" && (
              <div className="sm:col-span-2">
                <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  El período gratis arranca <b>HOY MISMO</b>. Cuando termina, Mercado Pago cobra solo el
                  <b> proporcional de los días que faltan hasta el 1°</b>, y de ahí en adelante el mes completo
                  siempre el 1°. Un solo link: no hay nada más que cobrarle aparte.
                </p>
              </div>
            )}
            <div><label className={label}>Descuento (%)</label><input className={input} type="number" value={form.discountPct} onChange={(e) => set("discountPct", e.target.value)} /></div>
            <div><label className={label}>Precio manual mensual (opcional)</label><input className={input} type="number" value={form.priceOverride} onChange={(e) => set("priceOverride", e.target.value)} placeholder="usa tarifa si vacio" /></div>
          </div>
          {form.paymentMode === "onetime" && Number(form.m2) > 0 && Number(form.durationMonths) >= 1 && (
            <p className="text-xs text-gray-500 mt-2">El total exacto lo calcula el sistema con la tarifa vigente × {form.durationMonths} meses (menos descuentos) y te lo muestra al generar el link.</p>
          )}
        </section>

        {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">{error}</div>}

        {vendida && (
          <section className="bg-green-50 border border-green-200 rounded-xl p-4">
            <p className="text-sm text-green-900"><b>Venta registrada.</b> Baulera {vendida.baulera} · {pesos(vendida.total)} por transferencia · cubre desde {mesLargo(form.firstPeriod)}.</p>
            <button onClick={otraVenta} className="w-full mt-3 text-sm text-gray-500 underline">Cargar otra venta</button>
          </section>
        )}

        {!vendida && form.paymentMode === "transfer" && (
          <button onClick={() => registrarTransferencia()} disabled={submitting}
            className="w-full bg-sky-700 hover:bg-sky-800 text-white font-semibold py-3 rounded-xl disabled:opacity-50">
            {submitting ? "Registrando..." : "Registrar venta"}
          </button>
        )}

        {!result && !vendida && form.paymentMode !== "transfer" && (
          <button onClick={generar} disabled={submitting}
            className="w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-3 rounded-xl disabled:opacity-50">
            {submitting ? "Generando link..." : "Generar link de pago"}
          </button>
        )}

        {result && !vendida && form.paymentMode !== "transfer" && (
          <section className="bg-green-50 border border-green-200 rounded-xl p-4">
            <p className="text-sm text-gray-700 mb-1">
              {result.paymentMode === "onetime"
                ? `Link generado · PAGO ÚNICO $${(result.total || 0).toLocaleString("es-AR")} (${result.duration} ${result.duration === 1 ? "mes" : "meses"} de una)`
                : result.paymentMode === "plan"
                  ? `Link generado · $${result.monthly.toLocaleString("es-AR")}/mes · hoy paga $0`
                  : `Link generado · $${result.monthly.toLocaleString("es-AR")}/mes · suscripción mensual`}
            </p>
            {/* CICLO completo del mes gratis, para que el operador sepa qué le va a pasar al cliente */}
            {result.paymentMode === "plan" && cicloPlan && (
              <div className="rounded-lg px-3 py-2 mb-2 text-xs border bg-emerald-50 border-emerald-200 text-emerald-900">
                <b>Ciclo:</b> <b>GRATIS desde HOY</b> hasta el <b>{cicloPlan.finGratisTxt}</b> ·{" "}
                {(result.proporcionalDias ?? 0) > 0
                  ? <>el <b>{cicloPlan.finGratisTxt}</b> MP le cobra el <b>proporcional de {result.proporcionalDias} días</b> (aprox. ${(result.proporcionalEstimado || 0).toLocaleString("es-AR")}, hasta el {cicloPlan.primerDebitoTxt}) · </>
                  : <>el gratis termina justo un 1°, así que no hay proporcional · </>}
                primer mes completo el <b>{cicloPlan.primerDebitoTxt}</b> y de ahí SIEMPRE el 1°.
                {result.trialDays ? <> (cupón del plan en MP: {result.trialDays} días sin débito)</> : null}
                <br /><span className="text-[11px] opacity-80">El monto exacto del proporcional lo calcula Mercado Pago; el de acá es una estimación para avisarle al cliente.</span>
              </div>
            )}
            <div className="bg-white border border-gray-200 rounded-lg p-2 text-xs break-all text-gray-600 mb-3">{result.initPoint}</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button onClick={copiar} className="bg-gray-800 text-white py-2.5 rounded-lg text-sm font-medium">{copied ? "Copiado!" : "Copiar link"}</button>
              <a href={waUrl} target="_blank" rel="noreferrer" className="bg-green-500 text-white py-2.5 rounded-lg text-sm font-medium text-center">Enviar por WhatsApp</a>
              <a href={mailUrl} className="bg-blue-600 text-white py-2.5 rounded-lg text-sm font-medium text-center">Enviar por mail</a>
            </div>

            <p className="text-xs text-gray-500 mt-3">El link vale 48 horas. Si no se paga en ese plazo, se cae solo y la baulera vuelve a estar disponible.</p>
            <button onClick={() => setResult(null)} className="w-full mt-3 text-sm text-gray-500 underline">Generar otra venta</button>
          </section>
        )}
      </div>
    </div>
  );
}
