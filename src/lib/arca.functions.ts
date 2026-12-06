import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/lib/supabase-auth-middleware";
import { attachArcaToNotes, parseOrderMetadata } from "@/lib/invoicing";
import { emitArcaInvoice, getArcaConfig } from "@/lib/arca.server";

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
    };
  });

const EmitOrderSchema = z.object({
  orderId: z.string().uuid(),
  forceLetter: z.enum(["B", "A"]).optional(),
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

    const parsed = parseOrderMetadata(order.notes);
    if (parsed.arca?.cae) {
      return { alreadyEmitted: true, arca: parsed.arca };
    }

    const requestedLetter = data.forceLetter || parsed.fiscal?.invoice_type || "B";
    const arca = await emitArcaInvoice({
      requestedLetter,
      forceLetter: data.forceLetter,
      totalArs: Number(order.total_ars) || 0,
      docNumber: parsed.fiscal?.doc_number || parsed.dni || "",
      ivaCondition: parsed.fiscal?.iva_condition || (requestedLetter === "A" ? "responsable_inscripto" : "consumidor_final"),
    });

    const nextNotes = attachArcaToNotes(order.notes, arca);
    const { error: updErr } = await context.supabase
      .from("orders")
      .update({ notes: nextNotes, updated_at: new Date().toISOString() })
      .eq("id", order.id);

    if (updErr) {
      console.error("[ARCA] Factura emitida con CAE pero falló update en DB:", updErr.message);
    }

    return { alreadyEmitted: false, arca };
  });
