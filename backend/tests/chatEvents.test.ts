import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EventEmitter } from "node:events";

// A fresh copy of the module per test, so its module-level state starts clean.
async function load() {
  vi.resetModules();
  return await import("../src/services/chatEvents.js");
}

/** Stands in for a MongoDB change stream: an emitter with close(). */
function fakeStream() {
  const s = new EventEmitter() as EventEmitter & { close: () => Promise<void> };
  s.close = async () => undefined;
  return s;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const ev = { type: "message" as const, applicationId: "A1", byUserId: "u1" };

describe("chat events", () => {
  it("delivers in-process when no change stream is running", async () => {
    const m = await load();
    const got: unknown[] = [];
    m.subscribeChat("A1", (e) => got.push(e));
    m.publishChatEvent(ev);
    expect(got).toEqual([ev]);
  });

  it("with a live change stream, publishes to the database and delivers what the stream sees", async () => {
    const m = await load();
    const stream = fakeStream();
    vi.spyOn(m.ChatEventModel, "createCollection").mockResolvedValue(undefined as any);
    vi.spyOn(m.ChatEventModel, "watch").mockReturnValue(stream as any);
    const create = vi.spyOn(m.ChatEventModel, "create").mockResolvedValue({} as any);

    const started = m.startChatEventStream();
    await vi.advanceTimersByTimeAsync(3_000);
    await started;
    expect(m.chatEventsShared()).toBe(true);

    const got: unknown[] = [];
    m.subscribeChat("A1", (e) => got.push(e));
    m.publishChatEvent(ev);
    expect(create).toHaveBeenCalledWith(ev);
    expect(got).toEqual([]); // not delivered twice: it arrives through the stream

    stream.emit("change", { fullDocument: { ...ev, _id: "x" } }); // e.g. from another process
    expect(got).toEqual([ev]);
    await m.stopChatEventStream();
  });

  it("falls back to in-process delivery on a standalone mongod, without retrying", async () => {
    const m = await load();
    const stream = fakeStream();
    vi.spyOn(m.ChatEventModel, "createCollection").mockResolvedValue(undefined as any);
    const watch = vi.spyOn(m.ChatEventModel, "watch").mockReturnValue(stream as any);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const started = m.startChatEventStream();
    await vi.advanceTimersByTimeAsync(10);
    stream.emit("error", new Error("The $changeStream stage is only supported on replica sets"));
    await started;
    expect(m.chatEventsShared()).toBe(false);

    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(watch).toHaveBeenCalledTimes(1);

    const got: unknown[] = [];
    m.subscribeChat("A1", (e) => got.push(e));
    m.publishChatEvent(ev);
    expect(got).toEqual([ev]);
  });

  it("if a live stream drops, delivers locally and reconnects", async () => {
    const m = await load();
    const first = fakeStream();
    const second = fakeStream();
    vi.spyOn(m.ChatEventModel, "createCollection").mockResolvedValue(undefined as any);
    const watch = vi
      .spyOn(m.ChatEventModel, "watch")
      .mockReturnValueOnce(first as any)
      .mockReturnValueOnce(second as any);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "log").mockImplementation(() => undefined);

    const started = m.startChatEventStream();
    await vi.advanceTimersByTimeAsync(3_000);
    await started;
    first.emit("error", new Error("network blip"));
    expect(m.chatEventsShared()).toBe(false);

    const got: unknown[] = [];
    m.subscribeChat("A1", (e) => got.push(e));
    m.publishChatEvent(ev);
    expect(got).toEqual([ev]);

    await vi.advanceTimersByTimeAsync(5_000 + 3_000);
    expect(watch).toHaveBeenCalledTimes(2);
    expect(m.chatEventsShared()).toBe(true);
    await m.stopChatEventStream();
  });

  it("tells open streams to close on shutdown", async () => {
    const m = await load();
    const closed = vi.fn();
    m.onChatShutdown(closed);
    await m.stopChatEventStream();
    expect(closed).toHaveBeenCalledOnce();
  });
});
