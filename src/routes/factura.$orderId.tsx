import { createFileRoute, Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { Printer, ArrowLeft, CheckCircle2, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  calculateOrderTotals,
  formatArcaDate,
  formatCbteNumber,
  formatCuit,
  parseOrderMetadata,
} from "@/lib/invoicing";

const getPublicOrderInvoice = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ orderId: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const { data: order, error } = await supabase
      .from("orders")
      .select("id, created_at, customer_name, customer_phone, customer_email, customer_address, notes, items, total_ars, status")
      .eq("id", data.orderId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return order ?? null;
  });

export const Route = createFileRoute("/factura/$orderId")({
  head: () => ({
    meta: [
      { title: "Comprobante Electrónico — Le Radial Neumáticos" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  loader: async ({ params }) => {
    try {
      const order = await getPublicOrderInvoice({ data: { orderId: params.orderId } });
      return { order };
    } catch {
      return { order: null };
    }
  },
  component: PublicInvoicePage,
});

function fmtMoney(n: number): string {
  return `$ ${Number(n || 0).toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function PublicInvoicePage() {
  const { order } = Route.useLoaderData();

  if (!order) {
    return (
      <div className="min-h-screen bg-neutral-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border p-8 text-center shadow-sm space-y-4">
          <h1 className="text-xl font-black text-neutral-900">Comprobante no encontrado</h1>
          <p className="text-sm text-neutral-600">
            El enlace de la factura no es válido o el pedido fue eliminado. Si necesitás una copia, escribinos por WhatsApp.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link to="/" className="rounded-full bg-neutral-900 px-5 py-2.5 text-xs font-bold uppercase text-white">
              Ir a la tienda
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const parsed = parseOrderMetadata(order.notes);
  const fiscal = parsed.fiscal;
  const arca = parsed.arca;

  const invoiceLetter: "A" | "B" = arca?.cbte_letra || fiscal?.invoice_type || "B";
  const cbteCode = invoiceLetter === "A" ? "COD. 001" : "COD. 006";
  const isOfficialArca = Boolean(arca?.cae);

  const items = Array.isArray(order.items) ? (order.items as any[]) : [];
  const baseTotal =
    fiscal?.base_total ??
    items.reduce((s, it) => s + Number(it.price_ars || 0) * Number(it.qty || 1), 0);
  const paymentMethod = fiscal?.payment_method || "card";
  const calc = calculateOrderTotals(baseTotal, paymentMethod, invoiceLetter);

  const finalTotal = Number(arca?.imp_total ?? order.total_ars ?? calc.finalTotal);
  const discountArs = fiscal?.discount_ars ?? 0;
  const ivaArs = invoiceLetter === "A" ? Number(arca?.imp_iva ?? fiscal?.iva_ars ?? calc.ivaAmount) : 0;
  const netArs =
    invoiceLetter === "A"
      ? Number(arca?.imp_neto ?? fiscal?.subtotal_ars ?? calc.subtotalAfterDiscount)
      : Number((finalTotal / 1.21).toFixed(2));
  const includedIvaB = invoiceLetter === "B" ? Number((finalTotal - netArs).toFixed(2)) : 0;

  const shortRef = order.id.slice(0, 8).toUpperCase();
  const cbteNumberStr = arca ? formatCbteNumber(arca.pto_vta, arca.cbte_nro) : `LR-${shortRef}`;
  const fechaStr = arca?.fecha_cbte
    ? formatArcaDate(arca.fecha_cbte)
    : new Date(order.created_at || Date.now()).toLocaleDateString("es-AR");

  const issuerCuit = formatCuit(arca?.cuit_emisor || "20-32103312-2");
  const customerName = fiscal?.business_name || order.customer_name;
  const docLabel = fiscal?.doc_type || (invoiceLetter === "A" ? "CUIT" : "DNI / CUIT");
  const docValue =
    fiscal?.doc_type === "CUIT"
      ? formatCuit(fiscal.doc_number)
      : parsed.dni || "Consumidor Final";
  const ivaConditionLabel =
    invoiceLetter === "A"
      ? "IVA Responsable Inscripto"
      : fiscal?.iva_condition === "monotributo"
        ? "Responsable Monotributo"
        : fiscal?.iva_condition === "exento"
          ? "IVA Sujeto Exento"
          : "Consumidor Final";

  const qrImgUrl = arca?.qr_url
    ? `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=${encodeURIComponent(arca.qr_url)}`
    : "";

  return (
    <div className="min-h-screen bg-neutral-100 py-6 px-3 sm:px-6 print:bg-white print:p-0">
      {/* Barra de acciones (oculta al imprimir) */}
      <div className="mx-auto mb-4 flex max-w-[820px] flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-4 py-2 text-xs font-bold text-neutral-800 hover:bg-neutral-50 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver a Le Radial
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-full bg-neutral-900 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-sm hover:bg-neutral-700 transition cursor-pointer"
        >
          <Printer className="h-4 w-4" />
          Imprimir / Guardar PDF
        </button>
      </div>

      {/* Hoja de Factura */}
      <div className="mx-auto max-w-[820px] overflow-hidden rounded-xl border border-neutral-300 bg-white shadow-md print:max-w-full print:rounded-none print:border-0 print:shadow-none">
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[11px] font-black uppercase tracking-wider ${
            isOfficialArca ? "bg-slate-900 text-white" : "bg-amber-100 text-amber-900"
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {isOfficialArca ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ORIGINAL — COMPROBANTE ELECTRÓNICO AUTORIZADO POR ARCA
              </>
            ) : (
              <>
                <Clock className="h-3.5 w-3.5" />
                COMPROBANTE INTERNO DE PEDIDO — PENDIENTE DE EMISIÓN CAE ARCA
              </>
            )}
          </span>
          <span>
            {arca?.mode === "arca_homo"
              ? "HOMOLOGACIÓN"
              : isOfficialArca
                ? "PRODUCCIÓN"
                : "PRE-FACTURA"}
          </span>
        </div>

        {/* Cabecera 3 columnas estilo oficial ARCA */}
        <div className="grid grid-cols-1 border-b-2 border-neutral-900 sm:grid-cols-[1fr_92px_1fr]">
          <div className="p-5 space-y-1 text-xs text-neutral-700">
            <img
              src="/images/logo-leradial.png"
              alt="Le Radial Neumáticos"
              className="mb-2 h-10 w-auto object-contain"
            />
            <p className="font-black text-neutral-900 text-sm">
              LE RADIAL NEUMATICOS (SOSA GUILLERMO JESUS)
            </p>
            <p><strong>Domicilio:</strong> LOPEZ 1396, CP 2600, Venado Tuerto, Santa Fe</p>
            <p><strong>Condición IVA:</strong> IVA Responsable Inscripto</p>
            <p><strong>Tel:</strong> +54 9 11 2395-1455 · ventas@leradial.com.ar</p>
          </div>

          <div className="flex flex-col items-center justify-center border-y border-neutral-200 bg-neutral-50 py-3 sm:border-x sm:border-y-0">
            <div className="flex h-14 w-14 flex-col items-center justify-center rounded-lg border-2 border-neutral-900 bg-white">
              <span className="text-3xl font-black leading-none text-neutral-900">{invoiceLetter}</span>
              <span className="mt-0.5 text-[9px] font-extrabold text-neutral-600">{cbteCode}</span>
            </div>
          </div>

          <div className="p-5 space-y-1 text-xs text-neutral-700">
            <h1 className="text-xl font-black tracking-tight text-neutral-900">
              {isOfficialArca ? "FACTURA" : "COMPROBANTE"}
            </h1>
            <p><strong>N° Comprobante:</strong> {cbteNumberStr}</p>
            <p><strong>Fecha de Emisión:</strong> {fechaStr}</p>
            <p><strong>CUIT Emisor:</strong> {issuerCuit}</p>
            <p><strong>Ref. Pedido:</strong> #{shortRef}</p>
          </div>
        </div>

        {/* Datos del cliente */}
        <div className="grid gap-1.5 border-b border-neutral-200 bg-neutral-50 px-5 py-3.5 text-xs text-neutral-700 sm:grid-cols-2">
          <p><strong>Cliente / Razón Social:</strong> {customerName}</p>
          <p><strong>{docLabel}:</strong> {docValue}</p>
          <p><strong>Condición frente al IVA:</strong> {ivaConditionLabel}</p>
          <p>
            <strong>Condición de venta:</strong>{" "}
            {paymentMethod === "transfer" ? "Transferencia Bancaria (-15%)" : "Mercado Pago / Tarjeta"}
          </p>
          {order.customer_address && <p><strong>Domicilio:</strong> {order.customer_address}</p>}
          {order.customer_phone && <p><strong>Teléfono:</strong> {order.customer_phone}</p>}
        </div>

        {/* Tabla de ítems */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-neutral-900 text-white uppercase tracking-wider text-[11px]">
                <th className="px-5 py-2.5">Descripción</th>
                <th className="px-4 py-2.5 text-right">Cant.</th>
                <th className="px-4 py-2.5 text-right">Precio Unit.</th>
                <th className="px-5 py-2.5 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, idx) => {
                const qty = Number(it.qty) || 1;
                const unit = Number(it.price_ars) || 0;
                const title = [it.brand, it.model, it.size].filter(Boolean).join(" ") || "Neumático";
                return (
                  <tr key={idx} className="border-b border-neutral-200">
                    <td className="px-5 py-2.5 font-medium text-neutral-900">{title}</td>
                    <td className="px-4 py-2.5 text-right">{qty}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">{fmtMoney(unit)}</td>
                    <td className="px-5 py-2.5 text-right font-bold whitespace-nowrap">{fmtMoney(qty * unit)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Totales */}
        <div className="flex justify-end border-b border-neutral-200 px-5 py-4">
          <div className="w-full max-w-xs space-y-1.5 text-xs">
            <div className="flex justify-between text-neutral-600">
              <span>Subtotal lista</span>
              <span>{fmtMoney(baseTotal)}</span>
            </div>
            {discountArs > 0 && (
              <div className="flex justify-between font-bold text-emerald-700">
                <span>Descuento Transferencia (15%)</span>
                <span>-{fmtMoney(discountArs)}</span>
              </div>
            )}
            {invoiceLetter === "A" ? (
              <>
                <div className="flex justify-between text-neutral-700">
                  <span>Importe Neto Gravado</span>
                  <span>{fmtMoney(netArs)}</span>
                </div>
                <div className="flex justify-between font-bold text-neutral-900">
                  <span>IVA 21%</span>
                  <span>{fmtMoney(ivaArs)}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between text-[11px] text-neutral-500">
                <span>IVA Contenido (Ley 27.743 · 21%)</span>
                <span>{fmtMoney(includedIvaB)}</span>
              </div>
            )}
            <div className="flex justify-between border-t-2 border-neutral-900 pt-2 text-base font-black text-neutral-900">
              <span>TOTAL</span>
              <span>{fmtMoney(finalTotal)}</span>
            </div>
          </div>
        </div>

        {/* Pie ARCA con QR + CAE */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-neutral-50 px-5 py-4">
          {isOfficialArca && qrImgUrl ? (
            <>
              <div className="flex items-center gap-3.5">
                <img
                  src={qrImgUrl}
                  alt="Código QR Oficial ARCA"
                  className="h-28 w-28 rounded-lg border border-neutral-200 bg-white p-1"
                />
                <div className="max-w-[260px] text-[11px] text-neutral-600 leading-snug">
                  <p className="font-bold text-neutral-900 text-xs">Comprobante Autorizado por ARCA</p>
                  <p className="mt-1">
                    Esta Administración Federal no se responsabiliza por los datos ingresados en el detalle de la operación.
                  </p>
                </div>
              </div>
              <div className="text-right text-xs leading-relaxed">
                <p>
                  <strong>CAE N°:</strong>{" "}
                  <span className="font-mono text-sm font-black text-neutral-900">{arca?.cae}</span>
                </p>
                <p>
                  <strong>Fecha Vto. de CAE:</strong>{" "}
                  <strong>{formatArcaDate(arca?.cae_vto)}</strong>
                </p>
              </div>
            </>
          ) : (
            <p className="text-xs text-neutral-600">
              <strong className="text-neutral-900">Comprobante de pedido registrado.</strong>{" "}
              Apenas verifiquemos el pago y el stock, te enviaremos tu factura electrónica oficial con CAE y código QR.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
