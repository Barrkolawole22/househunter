import mongoose from "mongoose";
import { env } from "../config/env.js";

export async function connectDb() {
  mongoose.set("strictQuery", true);
  await mongoose.connect(env.mongodbUri);
  console.log("[db] connected");
  await assertTransactionsSupported();
}

/**
 * Every wallet movement (deposits, refunds, acceptance) runs inside a MongoDB
 * transaction (withTransaction in services/walletService.ts). Transactions only work
 * on a replica set or a sharded cluster. On a plain standalone mongod the app boots
 * fine and then fails on the first deposit, which is the worst time to find out.
 *
 * MongoDB Atlas (any tier, including the free one) is a replica set. A self-hosted
 * server needs `replication.replSetName` set and `rs.initiate()` run once.
 *
 * Production refuses to start without one. Development only warns, so a local
 * standalone mongod still works for everything except the money paths.
 */
async function assertTransactionsSupported() {
  const db = mongoose.connection.db;
  if (!db) return;
  const hello = await db.admin().command({ hello: 1 }).catch(() => null);
  const supported = Boolean(hello && (hello.setName || hello.msg === "isdbgrid"));
  if (supported) return;
  const message =
    "[db] MongoDB is not a replica set, so transactions are unavailable and every wallet " +
    "operation will fail. Use MongoDB Atlas, or run mongod with a replica set (see MANUAL-STEPS.md).";
  if (env.nodeEnv === "production" && !env.allowStandaloneMongo) throw new Error(message);
  console.warn(message);
}
