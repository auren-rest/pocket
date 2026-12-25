import "server-only";
import { createHmac } from "node:crypto";
import type { Pool } from "mariadb";
import { DataError } from "./data/repository";

const PER_EMAIL_HOUR = 5;
const PER_VISITOR_HOUR = 30;
const GAP_SECONDS = 45;

/**
 * Stops the public sign-up and reset forms from flooding an inbox or using up the email allowance.
 * Only keyed hashes of the address and visitor are stored, for one day.
 */
export async function limitEmail(pool: Pool, secret: string, email: string, visitor: string): Promise<void> {
  const hash = (kind: string, value: string) => createHmac("sha256", secret).update(`${kind}:${value}`).digest("hex");
  const [to, from] = [hash("email", email), hash("visitor", visitor)];
  await pool.query("DELETE FROM email_log WHERE created_at < UTC_TIMESTAMP(6) - INTERVAL 1 DAY");
  // Recorded before counting, so requests sent at the same moment see each other.
  const { insertId } = await pool.query("INSERT INTO email_log (email_hash, visitor_hash, created_at) VALUES (?, ?, UTC_TIMESTAMP(6))", [to, from]);
  const [n] = await pool.query<{ recent: number; email: number; visitor: number }[]>(`
    SELECT COUNT(IF(email_hash = ? AND created_at > UTC_TIMESTAMP(6) - INTERVAL ? SECOND, 1, NULL)) AS recent,
           COUNT(IF(email_hash = ?, 1, NULL)) AS email, COUNT(IF(visitor_hash = ?, 1, NULL)) AS visitor
    FROM email_log WHERE id <= ? AND created_at > UTC_TIMESTAMP(6) - INTERVAL 1 HOUR AND (email_hash = ? OR visitor_hash = ?)`,
    [to, GAP_SECONDS, to, from, insertId, to, from]);
  if (n.recent <= 1 && n.email <= PER_EMAIL_HOUR && n.visitor <= PER_VISITOR_HOUR) return;
  await pool.query("DELETE FROM email_log WHERE id = ?", [insertId]);
  throw new DataError(n.recent > 1 ? "An email was just sent. Wait a minute before asking again." : "Too many emails were requested. Try again in an hour.", 429);
}
