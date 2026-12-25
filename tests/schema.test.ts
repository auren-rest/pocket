import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

// Runs the real migration on an embedded Postgres with a minimal stand-in for Supabase's auth schema.
const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
let db: PGlite;
let wsA: string;
let wsB: string;

async function as<T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (t) => {
    await t.query("select set_config('test.uid', $1, true)", [user ?? ""]);
    await t.exec(`set local role ${user ? "authenticated" : "anon"}`);
    return (await t.query<T>(sql, params)).rows;
  });
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;`);
  for (const f of readdirSync("supabase/migrations").sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, "utf8"));
  await db.query("insert into auth.users values ($1), ($2)", [A, B]);
  const ws = async (u: string) => (await as<{ id: string }>(u, "select id from public.workspaces"))[0].id;
  wsA = await ws(A);
  wsB = await ws(B);
});

const addTx = (user: string, ws: string, extra = "", vals = "") =>
  as<{ id: string }>(user, `insert into public.transactions (workspace_id, type, date, description, amount_cents, bucket${extra})
    values ('${ws}', 'expense', '2026-11-02', 'Network', 2000, 'needs'${vals}) returning id`);

describe("tenant isolation", () => {
  it("gives each new account one workspace with categories", async () => {
    expect(wsA).not.toBe(wsB);
    expect(await as(A, "select * from public.workspaces")).toHaveLength(1);
    expect(await as(A, "select * from public.categories")).toHaveLength(8);
  });
  it("hides and protects other workspaces", async () => {
    const [{ id }] = await addTx(A, wsA);
    expect(await as(B, "select * from public.transactions")).toHaveLength(0);
    expect(await as(B, "update public.transactions set amount_cents = 1 where id = $1 returning id", [id])).toHaveLength(0);
    expect(await as(B, "delete from public.transactions where id = $1 returning id", [id])).toHaveLength(0);
    await expect(addTx(B, wsA)).rejects.toThrow(/row-level security/);
    await expect(as(A, "update public.transactions set workspace_id = $1", [wsB])).rejects.toThrow(/row-level security/);
  });
  it("stops users joining a workspace themselves", async () => {
    await expect(as(B, "insert into public.workspace_members values ($1, $2, 'owner')", [wsA, B])).rejects.toThrow(/permission denied/);
  });
  it("gives signed-out visitors nothing", async () => {
    await expect(as(null, "select * from public.transactions")).rejects.toThrow(/permission denied/);
    await expect(as(null, "select public.pay_planned_expense(gen_random_uuid(), '2026-11-01', 1)")).rejects.toThrow(/permission denied/);
  });
  it("rejects another workspace's category", async () => {
    const [{ id }] = await as<{ id: string }>(B, "select id from public.categories limit 1");
    await expect(addTx(A, wsA, ", category_id", `, '${id}'`)).rejects.toThrow(/foreign key/);
  });
});

describe("profiles", () => {
  const signUp = (id: string, details: object) => db.query("insert into auth.users values ($1, $2)", [id, JSON.stringify(details)]);
  const C = "00000000-0000-0000-0000-00000000000c";
  const D = "00000000-0000-0000-0000-00000000000d";

  it("saves the sign-up details, tidied", async () => {
    await signUp(C, { username: " Nimal_01 ", full_name: " Nimal Perera ", telephone: "" });
    expect(await as(C, "select username, full_name, telephone from public.profiles"))
      .toEqual([{ username: "nimal_01", full_name: "Nimal Perera", telephone: null }]);
  });
  it("answers whether a username is free without showing profiles", async () => {
    const free = async (name: string) => (await as<{ ok: boolean }>(null, "select public.username_available($1) as ok", [name]))[0].ok;
    expect(await free("NIMAL_01")).toBe(false);
    expect(await free("someone_new")).toBe(true);
    expect(await free("no spaces")).toBe(false);
    await expect(as(null, "select * from public.profiles")).rejects.toThrow(/permission denied/);
  });
  it("refuses a taken username or bad telephone and leaves nothing behind", async () => {
    await expect(signUp(D, { username: "nimal_01", full_name: "Other" })).rejects.toThrow(/unique/);
    await expect(signUp(D, { username: "other", full_name: "Other", telephone: "call me" })).rejects.toThrow(/check constraint/);
    await expect(signUp(D, { username: "other" })).rejects.toThrow(/not-null/);
    expect((await db.query("select 1 from auth.users where id = $1", [D])).rows).toHaveLength(0);
  });
  it("lets an older account add details, but only its own", async () => {
    expect(await as(A, "select * from public.profiles")).toHaveLength(0);
    const add = (as_: string, id: string) => as(as_, "insert into public.profiles (user_id, username, full_name) values ($1, 'amal', 'Amal') returning 1", [id]);
    await expect(add(A, B)).rejects.toThrow(/row-level security/);
    expect(await add(A, A)).toHaveLength(1);
    expect(await as(A, "update public.profiles set full_name = 'X' where user_id = $1 returning 1", [C])).toHaveLength(0);
  });
});

describe("rules", () => {
  it("keeps transactions when a category is deleted", async () => {
    const [{ id: cat }] = await as<{ id: string }>(A, "select id from public.categories limit 1");
    const [{ id }] = await addTx(A, wsA, ", category_id", `, '${cat}'`);
    await as(A, "delete from public.categories where id = $1", [cat]);
    expect(await as(A, "select category_id, workspace_id from public.transactions where id = $1", [id]))
      .toEqual([{ category_id: null, workspace_id: wsA }]);
  });
  it("requires targets to add up to 100", async () => {
    await expect(as(A, "update public.workspaces set needs_pct = 60")).rejects.toThrow(/check constraint/);
  });
  it("pays a bill once, for its owner only", async () => {
    const [{ id }] = await as<{ id: string }>(A, `insert into public.planned_expenses
      (workspace_id, name, amount_cents, saved_cents, due_date, repeat_months) values ('${wsA}', 'Tax', 5000, 100, '2027-01-31', 1) returning id`);
    const pay = (u: string) => as<{ ok: boolean }>(u, "select public.pay_planned_expense($1, '2027-01-30', 5000) as ok", [id]);
    expect((await pay(B))[0].ok).toBe(false);
    expect((await pay(A))[0].ok).toBe(true);
    expect(await as(A, "select due_date::text, saved_cents::int from public.planned_expenses")).toEqual([{ due_date: "2027-02-28", saved_cents: 0 }]);
    expect(await as(A, "select 1 from public.transactions where description = 'Tax'")).toHaveLength(1);
  });
});
