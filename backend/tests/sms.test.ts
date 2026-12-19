import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { env } from "../src/config/env.js";
import { sendOtpSms } from "../src/services/sms.js";

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe("sendOtpSms", () => {
  it("Brevo: right endpoint, api-key header, number without +", async () => {
    Object.assign(env, { smsProvider: "brevo", brevoApiKey: "xkeysib-test", brevoSmsSender: "HouseHunter" });
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ messageId: 1 }), { status: 201 }));
    await sendOtpSms({ phone: "+2348031234567", code: "482913" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.brevo.com/v3/transactionalSMS/send");
    expect(init.headers["api-key"]).toBe("xkeysib-test");
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ sender: "HouseHunter", recipient: "2348031234567", type: "transactional" });
    expect(body.content).toContain("482913");
  });

  it("Brevo refusing the send becomes a 502 with a plain message", async () => {
    Object.assign(env, { smsProvider: "brevo", brevoApiKey: "xkeysib-test" });
    fetchMock.mockResolvedValue(new Response('{"code":"invalid_parameter"}', { status: 400 }));
    await expect(sendOtpSms({ phone: "+2348031234567", code: "1" })).rejects.toMatchObject({ statusCode: 502 });
  });

  it("no key for the chosen provider: prints the code, sends nothing", async () => {
    Object.assign(env, { smsProvider: "brevo", brevoApiKey: "" });
    await sendOtpSms({ phone: "+2348031234567", code: "482913" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("482913"));
  });

  it("Termii still works when chosen", async () => {
    Object.assign(env, { smsProvider: "termii", termiiApiKey: "tk" });
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    await sendOtpSms({ phone: "+2348031234567", code: "1" });
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.ng.termii.com/api/sms/send");
  });
});
