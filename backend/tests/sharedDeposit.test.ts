import { describe, it, expect, vi, beforeEach } from "vitest";
import { Types } from "mongoose";

// In-memory stand-ins for the three collections the wallet code touches, so the
// whole flow (top up once, apply three times, each application ending) runs for real.
const renter = new Types.ObjectId();
let wallet: { withdrawable: number; locked_to_reuse: number; refunded: number; held: number; lockedToReuseSince?: Date };
let apps: { _id: Types.ObjectId; renterId: Types.ObjectId; status: string; depositAmount: number }[];
let disputes: { applicationId: Types.ObjectId; status: string }[];
const ledger: { type: string; amount: number }[] = [];

const chain = <T>(v: () => T) => ({ session: async () => v(), then: (r: (x: T) => unknown) => Promise.resolve(v()).then(r) });
const user = () => ({ _id: renter, name: "Ada", wallet: { ...wallet } });
function applyInc(update: any) {
  for (const [k, v] of Object.entries(update.$inc ?? {})) (wallet as any)[k.replace("wallet.", "")] += v as number;
}
function guardOk(q: any) {
  return Object.entries(q)
    .filter(([k]) => k.startsWith("wallet."))
    .every(([k, v]: [string, any]) => (wallet as any)[k.replace("wallet.", "")] >= v.$gte);
}

vi.mock("../src/models/User.js", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  UserModel: {
    findById: () => chain(user),
    findOneAndUpdate: async (q: any, u: any) => {
      if (!guardOk(q)) return null;
      applyInc(u);
      return user();
    },
  },
}));
vi.mock("../src/models/Application.js", () => ({
  ApplicationModel: {
    find: (q: any) =>
      chain(() =>
        apps.filter((a) => a.renterId.equals(q.renterId) && !a._id.equals(q._id.$ne) && q.status.$in.includes(a.status))
      ),
  },
}));
vi.mock("../src/models/Dispute.js", () => ({
  DisputeModel: {
    find: (q: any) =>
      chain(() =>
        disputes.filter((d) => q.applicationId.$in.some((id: any) => id.equals(d.applicationId)) && q.status.$in.includes(d.status))
      ),
  },
}));
vi.mock("../src/models/WalletTransaction.js", () => ({
  WalletTransactionModel: { create: async ([row]: any[]) => ledger.push({ type: row.type, amount: row.amount }) },
}));

const w = await import("../src/services/walletService.js");
const { hasViewingDeposit } = await import("../src/models/User.js");
const listing = new Types.ObjectId();
const s = {} as any; // session placeholder

async function apply(): Promise<Types.ObjectId> {
  const app = { _id: new Types.ObjectId(), renterId: renter, status: "awaiting_inspection", depositAmount: 30000 };
  apps.push(app);
  await w.commitDeposit(renter, 30000, listing, "Flat", app._id, s);
  return app._id;
}
const end = (id: Types.ObjectId, status: string) => (apps.find((a) => a._id.equals(id))!.status = status);

beforeEach(() => {
  wallet = { withdrawable: 30000, locked_to_reuse: 0, refunded: 0, held: 0 };
  apps = [];
  disputes = [];
  ledger.length = 0;
});

describe("one viewing deposit, many applications", () => {
  it("a single 30,000 top-up covers three applications", async () => {
    await apply();
    await apply();
    await apply();
    expect(wallet).toMatchObject({ withdrawable: 0, held: 30000 });
    expect(ledger.filter((l) => l.type === "viewing_deposit")).toHaveLength(1);
  });

  it("ending one of several applications releases nothing; the last one releases it as reusable", async () => {
    const a = await apply();
    const b = await apply();
    end(a, "passed_no_fault");
    await w.moveToLockedToReuse(renter, 30000, listing, "Flat", a);
    expect(wallet).toMatchObject({ held: 30000, locked_to_reuse: 0 });
    end(b, "passed_no_fault");
    await w.moveToLockedToReuse(renter, 30000, listing, "Flat", b);
    expect(wallet).toMatchObject({ held: 0, locked_to_reuse: 30000, withdrawable: 0 });
  });

  it("reusable credit pays the next application without a new top-up", async () => {
    const a = await apply();
    end(a, "passed_no_fault");
    await w.moveToLockedToReuse(renter, 30000, listing, "Flat", a);
    await apply();
    expect(wallet).toMatchObject({ held: 30000, locked_to_reuse: 0, withdrawable: 0 });
  });

  it("a poster-fault refund on the last application goes back as withdrawable", async () => {
    const a = await apply();
    end(a, "lost_queue_refunded");
    await w.lostQueueRefund(renter, 30000, listing, "Flat", a, s);
    expect(wallet).toMatchObject({ held: 0, refunded: 30000 });
  });

  it("an open claim keeps the deposit held until it's decided", async () => {
    const a = await apply();
    const b = await apply();
    end(a, "passed_valid_fault"); // claim filed, undecided
    end(b, "passed_no_fault");
    await w.moveToLockedToReuse(renter, 30000, listing, "Flat", b);
    expect(wallet.held).toBe(30000);
    disputes.push({ applicationId: a, status: "approved" });
    await w.tier1Refund(renter, 30000, listing, "Flat", a);
    expect(wallet).toMatchObject({ held: 0, refunded: 30000 });
  });

  it("taking a home spends the one deposit, once", async () => {
    const a = await apply();
    await apply();
    await w.consumeDepositOnAcceptance(renter, 30000, listing, "Flat", a, s);
    expect(wallet.held).toBe(0);
  });

  it("older wallets holding one deposit per application are released down to one", async () => {
    // Before this change, two applications held 60,000 between them.
    wallet = { withdrawable: 0, locked_to_reuse: 0, refunded: 0, held: 60000 };
    const a = new Types.ObjectId();
    const b = new Types.ObjectId();
    apps.push({ _id: a, renterId: renter, status: "passed_no_fault", depositAmount: 30000 });
    apps.push({ _id: b, renterId: renter, status: "awaiting_inspection", depositAmount: 30000 });
    await w.moveToLockedToReuse(renter, 30000, listing, "Flat", a);
    expect(wallet).toMatchObject({ held: 30000, locked_to_reuse: 30000 });
  });

  it("a deposit in use still unlocks listings", () => {
    expect(hasViewingDeposit({ withdrawable: 0, locked_to_reuse: 0, refunded: 0, held: 30000 } as any, 30000)).toBe(true);
    expect(hasViewingDeposit({ withdrawable: 0, locked_to_reuse: 0, refunded: 0, held: 0 } as any, 30000)).toBe(false);
  });
});
