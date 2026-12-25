import { readFileSync } from "node:fs";
import type { Pool } from "mariadb";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { startRecovery, startSignup, type AccountTools } from "@/lib/accounts";
import { openPool } from "@/lib/data/mariadb";
import { recoveryEmail, sendEmail, signupEmail } from "@/lib/email";
import { limitEmail } from "@/lib/email-limit";

const profile = { username: "tester", fullName: "Test <b>", telephone: null };
const setup = (error: { code: string; message: string } | null = null, taken = false) => {
  const generateLink = vi.fn<(input: Record<string, unknown>) => Promise<unknown>>(async () => ({ data: error ? null : { properties: { email_otp: "048213" } }, error }));
  const send = vi.fn<AccountTools["send"]>(async () => {});
  const allow = vi.fn<AccountTools["allow"]>(async () => {});
  return { generateLink, send, allow, tools: { admin: { auth: { admin: { generateLink } } }, usernameTaken: async () => taken, send, allow } as unknown as AccountTools };
};
const fault = (code: string) => ({ code, message: code });

describe("account emails", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("emails the sign-up code and never uses a guessable password", async () => {
    const a = setup(), b = setup();
    await startSignup(a.tools, "a@example.com", profile);
    await startSignup(b.tools, "a@example.com", profile);
    expect(a.send).toHaveBeenCalledWith("a@example.com", expect.objectContaining({ subject: "048213 is your Pocket code" }));
    const [x, y] = [a, b].map((s) => s.generateLink.mock.calls[0][0]);
    expect(x).toMatchObject({ type: "signup", options: { data: { username: "tester", full_name: "Test <b>", telephone: "" } } });
    expect(String(x.password).length).toBeGreaterThan(40);
    expect(x.password).not.toBe(y.password);
  });
  it("tells only the owner that an account exists", async () => {
    const { tools, send } = setup(fault("email_exists"));
    await expect(startSignup(tools, "a@example.com", profile)).resolves.toBeUndefined();
    expect(send.mock.calls[0][1].subject).toBe("You already have a Pocket account");
  });
  it("explains a taken username and hides other faults", async () => {
    await expect(startSignup(setup(fault("unexpected_failure"), true).tools, "a@example.com", profile)).rejects.toMatchObject({ status: 409 });
    await expect(startSignup(setup(fault("unexpected_failure")).tools, "a@example.com", profile)).rejects.not.toHaveProperty("status");
  });
  it("answers a reset the same way with or without an account", async () => {
    const known = setup(), unknown = setup(fault("user_not_found"));
    await expect(startRecovery(known.tools, "a@example.com")).resolves.toBeUndefined();
    await expect(startRecovery(unknown.tools, "a@example.com")).resolves.toBeUndefined();
    expect([known.send.mock.calls.length, unknown.send.mock.calls.length]).toEqual([1, 0]);
    await expect(startRecovery(setup(fault("not_admin")).tools, "a@example.com")).rejects.toThrow("not_admin");
  });
  it("does nothing once a limit is reached", async () => {
    const s = setup();
    s.allow.mockRejectedValue(new Error("limit"));
    await expect(startSignup(s.tools, "a@example.com", profile)).rejects.toThrow("limit");
    await expect(startRecovery(s.tools, "a@example.com")).rejects.toThrow("limit");
    expect(s.generateLink).not.toHaveBeenCalled();
  });
  it("sends through Resend and reports a refusal", async () => {
    vi.stubEnv("RESEND_API_KEY", "test"); vi.stubEnv("EMAIL_FROM", "Pocket <hello@example.com>");
    const fetched = vi.fn<typeof fetch>(async () => Response.json({ id: "1" }));
    vi.stubGlobal("fetch", fetched);
    await sendEmail("a@example.com", recoveryEmail("123456"));
    expect(fetched.mock.calls[0][0]).toBe("https://api.resend.com/emails");
    const body = JSON.parse(String(fetched.mock.calls[0][1]!.body));
    expect(body).toMatchObject({ from: "Pocket <hello@example.com>", to: "a@example.com" });
    expect([body.html, body.text].every((t) => t.includes("123456"))).toBe(true);
    fetched.mockResolvedValue(new Response("domain not verified", { status: 403 }));
    await expect(sendEmail("a@example.com", signupEmail("1"))).rejects.toThrow("403");
  });
});

const port = Number(process.env.MARIADB_TEST_PORT);
describe.skipIf(!port)("email limits", () => {
  let pool: Pool;
  const ask = (email: string, visitor = email) => limitEmail(pool, "test", email, visitor);
  const age = (seconds: number) => pool.query("UPDATE email_log SET created_at = created_at - INTERVAL ? SECOND", [seconds]);
  beforeAll(async () => {
    pool = openPool({ host: "127.0.0.1", port, user: "root", password: "test-only", database: "pocket_test" });
    const table = readFileSync("mariadb/schema.sql", "utf8").split(";").find((s) => s.includes("EXISTS email_log"))!;
    await pool.query(table.replace(/^\s*--.*$/gm, ""));
  });
  afterAll(() => pool.end());

  it("spaces out emails to one address, even at the same moment", async () => {
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => ask("one@example.com")));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expect(ask("one@example.com")).rejects.toMatchObject({ status: 429 });
    await ask("two@example.com");
    await age(50);
    await ask("one@example.com");
  });
  it("caps an address and a visitor per hour", async () => {
    for (let i = 0; i < 5; i++) { await ask("cap@example.com"); await age(50); }
    await expect(ask("cap@example.com")).rejects.toThrow("Try again in an hour");
    await age(3600);
    await ask("cap@example.com");
    for (let i = 0; i < 30; i++) await ask(`v${i}@example.com`, "one visitor");
    await expect(ask("v31@example.com", "one visitor")).rejects.toMatchObject({ status: 429 });
  });
  it("stores no readable addresses and forgets after a day", async () => {
    expect(JSON.stringify(await pool.query("SELECT * FROM email_log"))).not.toContain("example.com");
    await age(90_000);
    await ask("new@example.com");
    expect(await pool.query("SELECT id FROM email_log")).toHaveLength(1);
  });
});
