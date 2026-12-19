import type { FastifyInstance } from "fastify";
import { PRIVATE_DIRS, readPrivateUpload, usingObjectStorage } from "../services/fileStorage.js";
import { notFound } from "../utils/errors.js";

/**
 * Serves private uploads (tenancy agreements, dispute evidence) when STORAGE_DRIVER=s3.
 *
 * Access control is NOT done here: plugins/privateUploads.ts runs as an onRequest hook
 * on every /uploads/<private dir>/ path, before any route, and rejects anyone who is not
 * staff or the uploader. By the time a request reaches this handler it is authorized.
 *
 * In local mode these routes are not registered at all and @fastify/static serves the
 * files exactly as before (still behind the same hook).
 */
export default async function fileRoutes(app: FastifyInstance) {
  if (!usingObjectStorage()) return;

  for (const dir of PRIVATE_DIRS) {
    app.get(`/uploads/${dir}/:file`, async (req, reply) => {
      const { file } = req.params as { file: string };
      const found = await readPrivateUpload(dir, file);
      if (!found) throw notFound("File not found");
      reply
        .header("Content-Type", found.contentType)
        .header("Cache-Control", "private, no-store")
        .header("X-Content-Type-Options", "nosniff");
      return reply.send(found.body);
    });
  }
}
