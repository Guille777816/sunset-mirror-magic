import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/lib/supabase-auth-middleware";
import { attachArcaToNotes, parseOrderMetadata } from "@/lib/invoicing";
import { emitArcaInvoice, getArcaConfig } from "@/lib/arca.server";
import { sendInvoiceEmail } from "@/lib/invoice-email.server";

async function assertAdmin(supabase: any, userId: string) {
  const { data } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (!data) throw new Error("No autorizado");
}

export const getArcaStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const cfg = getArcaConfig();
    return {
      configured: cfg.configured,
      env: cfg.env,
      cuit: cfg.cuit,
      ptoVta: cfg.ptoVta,
      allowTypeA: cfg.allowTypeA,
      emailConfigured: Boolean(String(process.env.RESEND_API_KEY || "").trim()),
      autoEmitMp: String(process.env.ARCA_AUTO_EMIT_MP || "false").toLowerCase() === "true",
    };
  });

const EmitOrderSchema = z.object({
  orderId: z.string().uuid(),
  forceLetter: z.enum(["B", "A"]).optional(),
  siteOrigin: z.string().optional(),
});

export const emitArcaInvoiceForOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => EmitOrderSchema.parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);

    const { data: order, error } = await context.supabase
      .from("orders")
      .select("*")
      .eq("id", data.orderId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!order) throw new Error("Pedido no encontrado");

    const base = (data.siteOrigin || "https://leradial.com.ar").replace(/\/+$/, "");
    const invoiceUrl = `${base}/factura/${order.id}`;

    const parsed = parseOrderMetadata(order.notes);
    if (parsed.arca?.cae) {
      return {
        ok: true as const,
        alreadyEmitted: true,
        arca: parsed.arca,
        invoiceUrl,
        emailSent: false,
        emailReason: "La factura ya estaba emitida.",
        error: undefined as string | undefined,
      };
    }

    const requestedLetter = data.forceLetter || parsed.fiscal?.invoice_type || "B";
    try {
      const arca = await emitArcaInvoice({
        requestedLetter,
        forceLetter: data.forceLetter,
        totalArs: Number(order.total_ars) || 0,
        docNumber: parsed.fiscal?.doc_number || parsed.dni || "",
        ivaCondition:
          parsed.fiscal?.iva_condition ||
          (requestedLetter === "A" ? "responsable_inscripto" : "consumidor_final"),
      });

      const nextNotes = attachArcaToNotes(order.notes, arca);
      const { error: updErr } = await context.supabase
        .from("orders")
        .update({ notes: nextNotes, updated_at: new Date().toISOString() })
        .eq("id", order.id);

      if (updErr) {
        console.error("[ARCA] Factura emitida con CAE pero falló update en DB:", updErr.message);
      }

      const emailRes = await sendInvoiceEmail({
        orderId: order.id,
        customerName: parsed.fiscal?.business_name || order.customer_name,
        customerEmail: order.customer_email,
        items: Array.isArray(order.items) ? (order.items as any[]) : [],
        arca,
        siteOrigin: base,
      });

      return {
        ok: true as const,
        alreadyEmitted: false,
        arca,
        invoiceUrl,
        emailSent: emailRes.sent,
        emailReason: emailRes.reason,
        error: undefined as string | undefined,
      };
    } catch (err: any) {
      const msg = err?.message || String(err || "Error desconocido al emitir factura en ARCA.");
      console.error("[ARCA] Error emitiendo factura:", msg);
      return {
        ok: false as const,
        alreadyEmitted: false,
        arca: null,
        invoiceUrl,
        emailSent: false,
        emailReason: undefined as string | undefined,
        error: msg,
      };
    }
  });

export const resendInvoiceEmailForOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ orderId: z.string().uuid(), siteOrigin: z.string().optional() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { data: order, error } = await context.supabase
      .from("orders")
      .select("*")
      .eq("id", data.orderId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!order) throw new Error("Pedido no encontrado");

    const parsed = parseOrderMetadata(order.notes);
    if (!parsed.arca?.cae) {
      throw new Error("Primero emití la factura en ARCA antes de reenviarla por email.");
    }

    const res = await sendInvoiceEmail({
      orderId: order.id,
      customerName: parsed.fiscal?.business_name || order.customer_name,
      customerEmail: order.customer_email,
      items: Array.isArray(order.items) ? (order.items as any[]) : [],
      arca: parsed.arca,
      siteOrigin: data.siteOrigin,
    });
    if (!res.sent) {
      throw new Error(res.reason || "No se pudo enviar el email.");
    }
    return { ok: true, emailId: res.emailId };
  });
