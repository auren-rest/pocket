// Creates Pocket's tables in MariaDB, using the MARIADB_* values from .env.local. Safe to run again.
import { existsSync, readFileSync } from "node:fs";
import { createConnection } from "mariadb";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const { MARIADB_HOST: host, MARIADB_PORT: port, MARIADB_USER: user, MARIADB_PASSWORD: password, MARIADB_DATABASE: database } = process.env;
const missing = Object.entries({ MARIADB_HOST: host, MARIADB_PORT: port, MARIADB_USER: user, MARIADB_PASSWORD: password, MARIADB_DATABASE: database })
  .filter(([, value]) => !value).map(([name]) => name);
if (missing.length) {
  console.error(`Add these to .env.local first: ${missing.join(", ")}`);
  process.exit(1);
}

let db;
try {
  db = await createConnection({ host, port: Number(port), user, password, database, ssl: true, connectTimeout: 8000 });
  const sql = readFileSync(new URL("../mariadb/schema.sql", import.meta.url), "utf8").replace(/^\s*--.*$/gm, "");
  for (const statement of sql.split(";")) if (statement.trim()) await db.query(statement);
  const tables = await db.query("SHOW TABLES");
  console.log(`Connected to ${database} with encryption. Tables ready: ${tables.map((t) => Object.values(t)[0]).join(", ")}`);
} catch (e) {
  const hint = {
    ER_ACCESS_DENIED_ERROR: "The user name or password is wrong, or this user may not connect from here.",
    ER_DBACCESS_DENIED_ERROR: `The user has no rights on the database "${database}".`,
    ER_BAD_DB_ERROR: `The database "${database}" does not exist. Create it first.`,
  }[e.code];
  // The driver checks the server through the password, so a wrong password looks like a certificate problem.
  const identity = /self.signed/i.test(e.message) && "The password is probably wrong. If it is right, the server could not prove its identity.";
  console.error(`Setup failed. ${hint || identity || e.sqlMessage || e.message}`);
  process.exitCode = 1;
} finally {
  await db?.end();
}
