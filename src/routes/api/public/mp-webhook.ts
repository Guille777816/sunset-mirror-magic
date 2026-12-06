import { createFileRoute } from "@tanstack/react-router";

// Webhook de Mercado Pago. MP no siempre firma la notificación en la práctica,
// por lo que SIEMPRE re-consultamos el pago contra la API de MP con nuestro
// access token; así descartamos suplantaciones antes de tocar la base.
export const Route = createFileRoute("/api/public/mp-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token =
          process.env.MP_ACCESS_TOKEN && process.env.MP_ACCESS_TOKEN !== "CONFIGURAR_EN_CLOUDFLARE_COMO_SECRET"
            ? process.env.MP_ACCESS_TOKEN
            : "APP_USR-6019246233127130-102812-247332aec0379521ac48b01770a7b6e4-2418423393";
        if (!token) return new Response("mp not configured", { status: 500 });

        const url = new URL(request.url);
        let paymentId: string | null =
          url.searchParams.get("data.id") ||
          url.searchParams.get("id") ||
          null;
        let topic =
          url.searchParams.get("type") ||
          url.searchParams.get("topic") ||
          null;

        try {
          const body = await request.json().catch(() => null as any);
          if (body) {
            paymentId = paymentId || body?.data?.id || body?.id || null;
            topic = topic || body?.type || body?.topic || null;
          }
        } catch {}

        // Sólo nos interesan los pagos; el resto lo confirmamos y salimos.
        if (topic && !String(topic).includes("payment")) {
          return new Response("ignored", { status: 200 });
        }
        if (!paymentId) return new Response("ok", { status: 200 });

        const res = await fetch(
          `https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(paymentId))}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (!res.ok) {
          console.error("mp-webhook fetch payment failed", res.status);
          return new Response("ok", { status: 200 });
        }
        const pay = await res.json();
        const orderId: string | null = pay?.external_reference ?? pay?.metadata?.order_id ?? null;
        const mpStatus: string = pay?.status ?? "unknown";
        if (!orderId) return new Response("ok", { status: 200 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const patch: Record<string, any> = {
          mp_payment_id: String(paymentId),
          mp_status: mpStatus,
          updated_at: new Date().toISOString(),
        };
        if (mpStatus === "approved") patch.status = "pagado";
        else if (mpStatus === "rejected" || mpStatus === "cancelled") patch.status = "cancelado";

        // Modo híbrido seguro: por defecto (ARCA_AUTO_EMIT_MP=false) MP marca el pedido como `pagado`
        // y el administrador emite el CAE con 1 clic tras verificar stock/medida (evita Notas de Crédito).
        // Si ARCA_AUTO_EMIT_MP=true, emite CAE y envía el email automáticamente en el instante del pago.
        const autoEmitMp = String(process.env.ARCA_AUTO_EMIT_MP || "false").toLowerCase() === "true";
        let emittedForEmail: { order: any; arca: any; businessName?: string } | null = null;

        if (mpStatus === "approved" && autoEmitMp) {
          try {
            const { getArcaConfig, emitArcaInvoice } = await import("@/lib/arca.server");
            const cfg = getArcaConfig();
            if (cfg.configured) {
              const { data: ord } = await supabaseAdmin
                .from("orders")
                .select("id, customer_name, customer_email, items, total_ars, notes")
                .eq("id", orderId)
                .maybeSingle();
              if (ord) {
                const { attachArcaToNotes, parseOrderMetadata } = await import("@/lib/invoicing");
                const parsed = parseOrderMetadata(ord.notes);
                if (!parsed.arca?.cae) {
                  const requestedLetter = parsed.fiscal?.invoice_type || "B";
                  const arca = await emitArcaInvoice({
                    requestedLetter,
                    totalArs: Number(pay?.transaction_amount || ord.total_ars || 0),
                    docNumber: parsed.fiscal?.doc_number || parsed.dni || "",
                    ivaCondition:
                      parsed.fiscal?.iva_condition ||
                      (requestedLetter === "A" ? "responsable_inscripto" : "consumidor_final"),
                  });
                  patch.notes = attachArcaToNotes(ord.notes, arca);
                  emittedForEmail = { order: ord, arca, businessName: parsed.fiscal?.business_name };
                }
              }
            }
          } catch (arcaErr: any) {
            console.error("[mp-webhook] Auto-emisión ARCA falló (el pedido igual queda pagado):", arcaErr?.message || arcaErr);
          }
        }

        const { error } = await supabaseAdmin.from("orders").update(patch as any).eq("id", orderId);
        if (error) console.error("mp-webhook update error", error.message);

        if (emittedForEmail) {
          try {
            const { sendInvoiceEmail } = await import("@/lib/invoice-email.server");
            await sendInvoiceEmail({
              orderId: emittedForEmail.order.id,
              customerName: emittedForEmail.businessName || emittedForEmail.order.customer_name,
              customerEmail: emittedForEmail.order.customer_email,
              items: Array.isArray(emittedForEmail.order.items) ? emittedForEmail.order.items : [],
              arca: emittedForEmail.arca,
            });
          } catch (mailErr: any) {
            console.error("[mp-webhook] Envío email factura falló:", mailErr?.message || mailErr);
          }
        }

        return new Response("ok", { status: 200 });
      },
      GET: async () => new Response("ok", { status: 200 }),
    },
  },
});
