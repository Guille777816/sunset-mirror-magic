import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/lib/supabase-auth-middleware";
import { supabase } from "@/integrations/supabase/client";
import {
  buildOrderNotesWithFiscal,
  calculateOrderTotals,
  cleanDocDigits,
  formatCuit,
  isValidCuit,
  type OrderFiscalMeta,
} from "@/lib/invoicing";
import { getProductSku } from "@/lib/product-sku";

const ItemSchema = z.object({
  id: z.string().uuid(),
  qty: z.number().int().min(1).max(99),
});

const OrderSchema = z.object({
  customer_name: z.string().min(2).max(120),
  customer_phone: z.string().min(5).max(40),
  customer_email: z.string().email().max(160).optional().or(z.literal("")),
  customer_address: z.string().max(300).optional().or(z.literal("")),
  customer_doc: z.string().max(40).optional().or(z.literal("")),
  customer_business_name: z.string().max(160).optional().or(z.literal("")),
  payment_method: z.enum(["transfer", "card"]).optional().default("card"),
  invoice_type: z.enum(["B", "A"]).optional().default("B"),
  notes: z.string().max(800).optional().or(z.literal("")),
  items: z.array(ItemSchema).min(1).max(50),
  back_url_base: z.string().optional(),
});

export const createOrder = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => OrderSchema.parse(i))
  .handler(async ({ data }) => {
    const invoiceType = data.invoice_type ?? "B";
    const paymentMethod = data.payment_method ?? "card";
    const rawDoc = String(data.customer_doc || "").trim();

    if (invoiceType === "A") {
      if (!isValidCuit(rawDoc)) {
        throw new Error("Para Factura A ingresá un CUIT válido de 11 dígitos.");
      }
      if (!data.customer_business_name || data.customer_business_name.trim().length < 2) {
        throw new Error("Para Factura A ingresá la Razón Social.");
      }
    }

    // SEGURIDAD: precios SIEMPRE desde la base de datos, nunca desde el cliente
    const productIds = data.items.map((i) => i.id);
    const { data: dbProducts, error: prodErr } = await supabase
      .from("products")
      .select("id, brand, model, size, price_ars, is_active, free_shipping, image_url")
      .in("id", productIds);
    if (prodErr) throw new Error(prodErr.message);

    const map = new Map((dbProducts ?? []).map((p) => [p.id, p]));

    // Cargar datos bancarios y posibles overrides de SKU usando cliente seguro sin depender de supabaseAdmin
    let settings: any = null;
    try {
      const { data: st } = await supabase
        .from("site_settings")
        .select("bank_name, bank_holder, bank_cbu, bank_alias, bank_extra, whatsapp, category_images")
        .eq("id", "main")
        .maybeSingle();
      settings = st;
    } catch {
      // ignore
    }

    const verifiedItems = data.items.map((it) => {
      const p = map.get(it.id);
      if (!p || !p.is_active) throw new Error("Uno de los productos ya no está disponible.");
      return {
        id: p.id,
        sku: getProductSku(p, settings?.category_images),
        brand: p.brand,
        model: p.model,
        size: p.size,
        price_ars: Number(p.price_ars),
        free_shipping: !!p.free_shipping,
        qty: it.qty,
      };
    });

    const baseTotal = verifiedItems.reduce((s, it) => s + it.price_ars * it.qty, 0);
    // Totales exactos según medio de pago elegido + tipo de factura (Factura A suma +21% IVA)
    const calc = calculateOrderTotals(baseTotal, paymentMethod, invoiceType);
    // Total para link de Mercado Pago (sin 15% OFF de transferencia, pero SÍ sumando +21% IVA si eligió Factura A)
    const mpCalc = calculateOrderTotals(baseTotal, "card", invoiceType);

    const digits = cleanDocDigits(rawDoc);
    const docType: "DNI" | "CUIT" = invoiceType === "A" || digits.length === 11 ? "CUIT" : "DNI";
    const formattedDoc = docType === "CUIT" ? formatCuit(digits) : rawDoc || "Sin informar";

    const fiscalMeta: OrderFiscalMeta = {
      invoice_type: invoiceType,
      payment_method: paymentMethod,
      doc_type: docType,
      doc_number: formattedDoc,
      business_name: data.customer_business_name?.trim() || undefined,
      iva_condition: invoiceType === "A" ? "responsable_inscripto" : "consumidor_final",
      base_total: calc.baseTotal,
      discount_ars: calc.discountAmount,
      subtotal_ars: calc.subtotalAfterDiscount,
      iva_ars: calc.ivaAmount,
      final_total_ars: calc.finalTotal,
    };

    const notesWithFiscal = buildOrderNotesWithFiscal(data.notes, fiscalMeta);

    const orderId = crypto.randomUUID();

    const mpToken =
      process.env.MP_ACCESS_TOKEN && process.env.MP_ACCESS_TOKEN !== "CONFIGURAR_EN_CLOUDFLARE_COMO_SECRET"
        ? process.env.MP_ACCESS_TOKEN
        : "APP_USR-6019246233127130-102812-247332aec0379521ac48b01770a7b6e4-2418423393";
    let initPoint: string | null = null;
    let mpPrefId: string | null = null;

    if (mpToken) {
      try {
        const shortRef = orderId.slice(0, 8).toUpperCase();
        const base = (data.back_url_base || "https://www.leradial.com.ar").replace(/\/+$/, "");
        const mpItems = verifiedItems.map((it) => ({
          id: String(it.sku || it.id || ""),
          title: `${it.sku ? `[${it.sku}] ` : ""}${it.brand ?? ""} ${it.model ?? ""} ${it.size ?? ""}`.trim() || "Neumático Le Radial",
          quantity: Number(it.qty) || 1,
          unit_price: Number(it.price_ars) || 0,
          currency_id: "ARS",
        }));
        if (invoiceType === "A" && mpCalc.ivaAmount > 0) {
          mpItems.push({
            id: "iva-21-factura-a",
            title: "IVA 21% — Factura A",
            quantity: 1,
            unit_price: mpCalc.ivaAmount,
            currency_id: "ARS",
          });
        }
        const mpPayload = {
          items: mpItems,
          payment_methods: {
            installments: 6,
            default_installments: 6,
            excluded_payment_types: [{ id: "digital_currency" }],
            excluded_payment_methods: [{ id: "consumer_credits" }],
          },
          external_reference: orderId,
          statement_descriptor: "LE RADIAL",
          payer: {
            name: data.customer_name?.trim() || "Cliente Le Radial",
            email: (data.customer_email && data.customer_email.includes("@")) ? data.customer_email.trim() : "ventas@leradial.com.ar",
            phone: data.customer_phone ? { number: data.customer_phone.replace(/\D/g, "") || "1123951455" } : undefined,
          },
          back_urls: {
            success: `${base}/?pago=exito&ref=${shortRef}`,
            pending: `${base}/?pago=pendiente&ref=${shortRef}`,
            failure: `${base}/?pago=error&ref=${shortRef}`,
          },
          auto_return: "approved",
          notification_url: `${base}/api/public/mp-webhook`,
          metadata: {
            order_id: orderId,
            invoice_type: invoiceType,
            cuit: invoiceType === "A" ? digits : undefined,
          },
        };

        const mpRes = await fetch("https://api.mercadopago.com/checkout/preferences", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${mpToken}`,
          },
          body: JSON.stringify(mpPayload),
        });

        if (mpRes.ok) {
          const mpData: any = await mpRes.json();
          initPoint = mpData.init_point || null;
          mpPrefId = mpData.id || null;
        } else {
          const errBody = await mpRes.text();
          console.error("Mercado Pago preference creation failed:", errBody);
        }
      } catch (mpErr) {
        console.error("Mercado Pago fetch error:", mpErr);
      }
    }

    const { error } = await supabase
      .from("orders")
      .insert({
        id: orderId,
        customer_name: data.customer_name,
        customer_phone: data.customer_phone,
        customer_email: data.customer_email || null,
        customer_address: data.customer_address || null,
        notes: notesWithFiscal,
        items: verifiedItems,
        total_ars: calc.finalTotal,
        mp_preference_id: mpPrefId,
      });
    if (error) throw new Error(error.message);

    return {
      id: orderId,
      total: calc.finalTotal,
      card_total: mpCalc.finalTotal,
      iva_ars: calc.ivaAmount,
      invoice_type: invoiceType,
      notes: notesWithFiscal,
      init_point: initPoint,
      payment: {
        bank_name: settings?.bank_name || "Banco",
        bank_holder: settings?.bank_holder || "Le Radial",
        bank_cbu: settings?.bank_cbu || "",
        bank_alias: "LERADIAL", // Alias oficial confirmado por Guillermo
        bank_extra: settings?.bank_extra || "",
        whatsapp: settings?.whatsapp || "5491123951455",
      },
    };
  });

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("No autorizado");
}

export const listOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const StatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["pendiente", "pagado", "enviado", "entregado", "cancelado"]),
});

export const updateOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => StatusSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("orders")
      .update({ status: data.status, updated_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { error } = await context.supabase.from("orders").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export type MpOrderPaymentMatch = {
  paymentId: string;
  status: string;
  statusDetail: string;
  method: string;
  installments: number;
  amount: number;
  dateCreated: string;
  payerEmail?: string;
  matchType: "mp_checkout" | "cvu_transfer";
};

function getLeRadialMpToken(): string {
  return process.env.MP_ACCESS_TOKEN &&
    process.env.MP_ACCESS_TOKEN !== "CONFIGURAR_EN_CLOUDFLARE_COMO_SECRET"
    ? process.env.MP_ACCESS_TOKEN
    : "APP_USR-6019246233127130-102812-247332aec0379521ac48b01770a7b6e4-2418423393";
}

/**
 * Consulta los pagos reales en la API de Mercado Pago (Checkout + Transferencias CVU),
 * identifica qué pedidos fueron cobrados vs. cuáles quedaron abandonados sin pago,
 * y actualiza automáticamente a `pagado` en Supabase usando la sesión admin autenticada.
 */
export const syncOrdersWithMercadoPago = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);

    const token = getLeRadialMpToken();
    if (!token) throw new Error("Token de Mercado Pago no configurado.");

    const { data: orders, error: ordErr } = await context.supabase
      .from("orders")
      .select("id, created_at, total_ars, status, mp_payment_id, mp_status, notes")
      .order("created_at", { ascending: false })
      .limit(200);
    if (ordErr) throw new Error(ordErr.message);

    // Traemos los últimos 100 pagos de Mercado Pago (cubre tarjetas, cuenta MP y transferencias CVU)
    const mpRes = await fetch(
      "https://api.mercadopago.com/v1/payments/search?sort=date_created&criteria=desc&limit=100",
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!mpRes.ok) {
      throw new Error(`Mercado Pago no respondió (${mpRes.status}). Intentá nuevamente.`);
    }
    const mpJson = (await mpRes.json()) as { results?: any[] };
    const payments = Array.isArray(mpJson.results) ? mpJson.results : [];

    // 1. Índice exacto por external_reference (Checkout Pro)
    const byExternalRef = new Map<string, any[]>();
    const cvuTransfers: any[] = [];

    for (const p of payments) {
      const ext = p?.external_reference ? String(p.external_reference).trim().toLowerCase() : "";
      if (ext) {
        const arr = byExternalRef.get(ext) ?? [];
        arr.push(p);
        byExternalRef.set(ext, arr);
      } else if (
        p?.status === "approved" &&
        (p?.payment_method_id === "cvu" || p?.payment_type_id === "bank_transfer")
      ) {
        cvuTransfers.push(p);
      }
    }

    const usedCvuIds = new Set<string>();
    const paymentsByOrderId: Record<string, MpOrderPaymentMatch> = {};
    let updatedToPaid = 0;

    for (const order of orders ?? []) {
      const oidLower = String(order.id).toLowerCase();
      let matched: { pay: any; matchType: "mp_checkout" | "cvu_transfer" } | null = null;

      // Prioridad 1: coincidencia exacta de external_reference (Checkout MP)
      const directList = byExternalRef.get(oidLower);
      if (directList && directList.length > 0) {
        const best =
          directList.find((p) => p.status === "approved") ||
          directList.find((p) => p.status === "in_process" || p.status === "pending") ||
          directList[0];
        if (best) matched = { pay: best, matchType: "mp_checkout" };
      }

      // Prioridad 2: si ya tenía mp_payment_id guardado y aparece en los pagos
      if (!matched && order.mp_payment_id) {
        const byId = payments.find((p) => String(p.id) === String(order.mp_payment_id));
        if (byId) {
          matched = {
            pay: byId,
            matchType: byId.payment_method_id === "cvu" ? "cvu_transfer" : "mp_checkout",
          };
          if (matched.matchType === "cvu_transfer") usedCvuIds.add(String(byId.id));
        }
      }

      // Prioridad 3: coincidencia de transferencia CVU por monto exacto y ventana de fecha
      if (!matched && Number(order.total_ars) > 0) {
        const ordTs = new Date(order.created_at).getTime();
        const ordTotal = Math.round(Number(order.total_ars));
        const cvuHit = cvuTransfers.find((p) => {
          const pid = String(p.id);
          if (usedCvuIds.has(pid)) return false;
          const amt = Math.round(Number(p.transaction_amount) || 0);
          if (Math.abs(amt - ordTotal) > 2) return false;
          const payTs = new Date(p.date_created).getTime();
          // Transferencia recibida desde 10 min antes hasta 7 días después de crear el pedido
          return payTs >= ordTs - 10 * 60 * 1000 && payTs <= ordTs + 7 * 24 * 60 * 60 * 1000;
        });
        if (cvuHit) {
          usedCvuIds.add(String(cvuHit.id));
          matched = { pay: cvuHit, matchType: "cvu_transfer" };
        }
      }

      if (matched) {
        const { pay, matchType } = matched;
        paymentsByOrderId[order.id] = {
          paymentId: String(pay.id),
          status: String(pay.status || "unknown"),
          statusDetail: String(pay.status_detail || ""),
          method: String(pay.payment_method_id || ""),
          installments: Number(pay.installments) || 1,
          amount: Number(pay.transaction_amount) || 0,
          dateCreated: String(pay.date_created || ""),
          payerEmail: pay?.payer?.email ? String(pay.payer.email) : undefined,
          matchType,
        };

        const nextMpStatus =
          pay.status === "approved" && matchType === "cvu_transfer"
            ? "approved_cvu"
            : String(pay.status || "");

        const shouldMarkPaid = pay.status === "approved" && order.status === "pendiente";
        const needsMpMetadataUpdate =
          String(order.mp_payment_id || "") !== String(pay.id) ||
          String(order.mp_status || "") !== nextMpStatus;

        if (shouldMarkPaid || needsMpMetadataUpdate) {
          const patch: Record<string, any> = {
            mp_payment_id: String(pay.id),
            mp_status: nextMpStatus,
            updated_at: new Date().toISOString(),
          };
          if (shouldMarkPaid) {
            patch.status = "pagado";
            updatedToPaid++;
          }
          await context.supabase.from("orders").update(patch as any).eq("id", order.id);
        }
      }
    }

    return {
      checkedOrders: (orders ?? []).length,
      updatedToPaid,
      paymentsByOrderId,
    };
  });
