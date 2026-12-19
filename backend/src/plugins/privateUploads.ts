import fp from "fastify-plugin";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { ListingModel } from "../models/Listing.js";
import { ApplicationModel } from "../models/Application.js";
import { DisputeModel } from "../models/Dispute.js";
import { InspectionFeedbackModel } from "../models/InspectionFeedback.js";
import { forbidden } from "../utils/errors.js";

/**
 * Access control for the upload subdirectories that hold personal documents.
 *
 * server.ts serves the whole upload root through @fastify/static with no auth, which
 * is right for listing photos and avatars but wrong for two of the subdirectories:
 *
 *   uploads/tenancy-agreements/  - a real tenancy contract, so a name, an address,
 *                                  a landlord and a rent figure
 *   uploads/dispute-evidence/    - photos/video filed to contest a deposit
 *
 * Those were reachable by anyone with the URL. The UUID filename makes a URL hard to
 * guess, but it is not access control: the URL travels in link headers, browser
 * history, and (for tenancy agreements) used to be handed to every visitor in the
 * listing-detail API response.
 *
 * This runs as an onRequest hook rather than as routes, on purpose. A route like
 * GET /uploads/tenancy-agreements/:file would take precedence over the static
 * wildcard on Linux, but on a case-insensitive filesystem (Windows, macOS) a request
 * for /uploads/Tenancy-Agreements/<file> would miss the route, hit the wildcard, and
 * serve the file anyway. The hook matches case-insensitively, so there is no spelling
 * of the path that reaches @fastify/static without passing through here first.
 *
 * Authorized: staff (they review listings and decide disputes) and the person who
 * uploaded the file. Deliberately NOT the counterparty - a poster cannot read the
 * evidence filed against them here. If that turns out to be needed for disputes,
 * widen the dispute-evidence branch specifically rather than relaxing the default.
 */

const PRIVATE_DIRS = /^\/uploads\/(tenancy-agreements|dispute-evidence)\//i;

export default fp(async function privateUploadsPlugin(app: FastifyInstance) {
  app.addHook("onRequest", async (req: FastifyRequest, reply: FastifyReply) => {
    const raw = (req.url ?? "").split("?")[0];

    // A malformed escape sequence (e.g. "%zz") makes decodeURIComponent throw. Fail
    // closed: if the path cannot be read, it does not get served.
    let path: string;
    try {
      path = decodeURIComponent(raw);
    } catch {
      throw forbidden("Invalid file path");
    }

    const match = PRIVATE_DIRS.exec(path);
    if (!match) return;

    // Throws 401 for a missing/invalid/revoked token, and populates currentUser.
    await app.authenticate(req, reply);
    const user = (req as any).currentUser;

    if (user.role === "admin" || user.role === "cs") return;

    // saveUpload() stores exactly this shape as the URL: /uploads/<subdir>/<file>.
    // Comparing against the stored string means an exact match is required, so a
    // differently-cased path that reached this hook still will not resolve to a
    // record and therefore will not be served.
    if (match[1].toLowerCase() === "tenancy-agreements") {
      if (user.draftAssets?.tenancyAgreement?.url === path) return;
      const ownsListing = await ListingModel.exists({
        occupantId: user._id,
        "tenancyAgreement.url": path,
      });
      if (ownsListing) return;
    } else {
      const viaApplication = await ApplicationModel.exists({ renterId: user._id, evidenceUrls: path });
      if (viaApplication) return;
      const viaDispute = await DisputeModel.exists({ renterId: user._id, evidenceUrls: path });
      if (viaDispute) return;
      const viaFeedback = await InspectionFeedbackModel.exists({ userId: user._id, evidenceUrls: path });
      if (viaFeedback) return;
    }

    throw forbidden("You do not have access to this file");
  });
});
