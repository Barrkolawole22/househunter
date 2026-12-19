import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { verifyWebhookSignature } from "../services/paystack.js";
import { settlePaystackReference } from "../services/paymentSettlement.js";

interface RawBodyRequest extends FastifyRequest {
  rawBody?: string;
}

export default async function paymentsRoutes(app: FastifyInstance) {
  app.post("/api/webhooks/paystack", async (req: RawBodyRequest, reply) => {
    const signature = req.headers["x-paystack-signature"] as string | undefined;
    const rawBody = req.rawBody ?? JSON.stringify(req.body);

    // HMAC verification against the RAW body — this exact bug class broke ContomatorAI's
    // webhook before; test this path explicitly.
    if (!verifyWebhookSignature(rawBody, signature)) {
      return reply.code(401).send({ received: false });
    }

    const event = req.body as { event: string; data: { reference: string } };
    if (event.event !== "charge.success") {
      return reply.send({ received: true });
    }

    const result = await settlePaystackReference(event.data.reference);
    if (!result.settled) return reply.code(400).send({ received: false });
    reply.send({ received: true, duplicate: result.alreadyProcessed });
  });

  /**
   * GET /api/payments/verify?reference= — local-dev/no-tunnel fallback. Paystack's
   * webhook can't reach a plain `localhost` backend, so without this, nothing ever
   * gets credited outside of a deployed environment with a public webhook URL. The
   * frontend calls this from the page Paystack's callback_url redirects back to,
   * right after checkout. Safe to call even if the webhook *did* fire first —
   * settlePaystackReference is idempotent either way.
   */
  app.get("/api/payments/verify", { preHandler: app.authenticate }, async (req, reply) => {
    const { reference } = z.object({ reference: z.string().min(1) }).parse(req.query);
    const result = await settlePaystackReference(reference);
    if (!result.settled) {
      return reply.code(400).send({ success: false, reason: result.reason });
    }
    reply.send({ success: true, type: result.type, alreadyProcessed: result.alreadyProcessed });
  });
}
