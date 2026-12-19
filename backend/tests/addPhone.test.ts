import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import bcrypt from "bcryptjs";
import { Types } from "mongoose";

process.env.JWT_SECRET ??= "test-secret-test-secret";

// One account, in memory: right password, unverified phone, and an email stuck in
// the phone field (the case that made Google sign-in fail with a 500).
const id = new Types.ObjectId();
const user: any = {
  _id: id,
  email: "owner@gmail.com",
  phone: "superadmin@test.com",
  phoneVerified: false,
  name: "Owner",
  role: "renter",
  tokenVersion: 0,
  wallet: { withdrawable: 0, locked_to_reuse: 0, refunded: 0 },
  passwordHash: bcrypt.hashSync("secret123", 4),
  save: async () => undefined,
};
vi.mock("../src/models/User.js", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  UserModel: {
    findOne: async (q: any) => (q.email === user.email ? user : null),
    findById: async (x: any) => (String(x) === String(id) ? user : null),
    exists: async () => null,
    findByIdAndUpdate: async () => user,
  },
}));
const sms = vi.fn(async (_p: { phone: string; code: string }) => undefined);
vi.mock("../src/services/sms.js", () => ({ sendOtpSms: (p: any) => sms(p) }));

let app: FastifyInstance;
beforeAll(async () => {
  const { HttpError } = await import("../src/utils/errors.js");
  app = Fastify();
  app.setErrorHandler((err: any, _req, reply) => {
    if (err instanceof HttpError) return reply.code(err.statusCode).send({ error: err.message });
    if (err.issues) {
      const custom = err.issues.find((i: any) => i.code === "custom");
      return reply.code(400).send({ error: custom?.message ?? "Validation failed" });
    }
    return reply.code(500).send({ error: String(err) });
  });
  await app.register((await import("../src/plugins/auth.js")).default);
  await app.register((await import("../src/routes/auth.js")).default);
  await app.ready();
});
afterAll(() => app.close());

describe("signing in to an account whose phone isn't a real number", () => {
  let ticket = "";

  it("asks for a phone number instead of failing", async () => {
    const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: user.email, password: "secret123" } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.phoneRequired).toBe(true);
    expect(typeof body.phoneTicket).toBe("string");
    expect(sms).not.toHaveBeenCalled();
    ticket = body.phoneTicket;
  });

  it("the ticket is not a login session", async () => {
    const res = await app.inject({ method: "GET", url: "/api/auth/session", headers: { authorization: `Bearer ${ticket}` } });
    expect(res.statusCode).toBe(401);
  });

  it("rejects a phone that isn't a number, with a helpful message", async () => {
    const res = await app.inject({ method: "POST", url: "/api/auth/add-phone", payload: { phoneTicket: ticket, phone: "me@mail.com" } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/valid phone number/);
  });

  it("saves the number and texts a code to it", async () => {
    const res = await app.inject({ method: "POST", url: "/api/auth/add-phone", payload: { phoneTicket: ticket, phone: "0803 123 4567" } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ otpRequired: true, userId: String(id), phone: "+2348031234567" });
    expect(user.phone).toBe("+2348031234567");
    expect(sms).toHaveBeenCalledWith(expect.objectContaining({ phone: "+2348031234567" }));
  });

  it("refuses a session token in place of a ticket", async () => {
    const session = app.jwt.sign({ sub: String(id), role: "renter", tv: 0 });
    const res = await app.inject({ method: "POST", url: "/api/auth/add-phone", payload: { phoneTicket: session, phone: "08031234567" } });
    expect(res.statusCode).toBe(401);
  });

  it("'Skip for now' signs in without a phone", async () => {
    user.phone = "superadmin@test.com";
    user.phoneVerified = false;
    const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: user.email, password: "secret123" } });
    const res = await app.inject({ method: "POST", url: "/api/auth/skip-phone", payload: { phoneTicket: login.json().phoneTicket } });
    expect(res.json()).toMatchObject({ user: { email: user.email } });
    const session = await app.inject({ method: "GET", url: "/api/auth/session", headers: { authorization: `Bearer ${res.json().token}` } });
    expect(session.statusCode).toBe(200);
  });

  it("a signed-in user can add and verify a phone later", async () => {
    sms.mockClear();
    const token = app.jwt.sign({ sub: String(id), role: "renter", tv: 0 });
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/phone/send-code",
      headers: { authorization: `Bearer ${token}` },
      payload: { phone: "0905 555 1234" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ otpRequired: true, phone: "+2349055551234" });
    expect(sms).toHaveBeenCalledWith(expect.objectContaining({ phone: "+2349055551234" }));
  });

  it("if the text can't be sent, still lets the person skip and sign in", async () => {
    const { HttpError } = await import("../src/utils/errors.js");
    user.phone = "+2348031234567"; // a real number, just not verified
    user.phoneVerified = false;
    sms.mockRejectedValueOnce(new HttpError(502, "We couldn't send your code just now."));
    const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: user.email, password: "secret123" } });
    expect(login.statusCode).toBe(200);
    expect(login.json()).toMatchObject({ otpRequired: true, sendFailed: true });
    const skip = await app.inject({ method: "POST", url: "/api/auth/skip-phone", payload: { phoneTicket: login.json().phoneTicket } });
    expect(skip.json().token).toBeTruthy();
  });

  it("the code screen always gets a ticket for 'Skip for now'", async () => {
    const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email: user.email, password: "secret123" } });
    expect(login.json()).toMatchObject({ otpRequired: true });
    expect(login.json().sendFailed).toBeUndefined();
    expect(typeof login.json().phoneTicket).toBe("string");
  });
});
