import type { FastifyInstance } from "fastify";
import { NotificationModel } from "../models/Notification.js";
import { notFound } from "../utils/errors.js";

export default async function notificationRoutes(app: FastifyInstance) {
  // GET /api/notifications — most recent first, capped at 50.
  app.get("/api/notifications", { preHandler: app.authenticate }, async (req) => {
    const user = (req as any).currentUser;
    const notifications = await NotificationModel.find({ userId: user._id })
      .sort({ createdAt: -1 })
      .limit(50);
    const unreadCount = await NotificationModel.countDocuments({ userId: user._id, read: false });
    return {
      unreadCount,
      notifications: notifications.map((n) => ({
        id: n._id.toString(),
        type: n.type,
        title: n.title,
        message: n.message,
        listingId: n.listingId?.toString(),
        applicationId: n.applicationId?.toString(),
        read: n.read,
        createdAt: n.createdAt,
      })),
    };
  });

  // POST /api/notifications/:id/read
  app.post("/api/notifications/:id/read", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    const { id } = req.params as { id: string };
    const n = await NotificationModel.findOneAndUpdate(
      { _id: id, userId: user._id },
      { $set: { read: true } }
    );
    if (!n) throw notFound("Notification not found");
    reply.send({ success: true });
  });

  // POST /api/notifications/read-all
  app.post("/api/notifications/read-all", { preHandler: app.authenticate }, async (req, reply) => {
    const user = (req as any).currentUser;
    await NotificationModel.updateMany({ userId: user._id, read: false }, { $set: { read: true } });
    reply.send({ success: true });
  });
}
