-- Pocket's main database. Safe to run again: existing tables are left alone.
-- Accounts (sign-in, username, name, telephone) stay in Supabase.
-- MariaDB has no row level security, so lib/data/mariadb.ts limits every query to one workspace.

CREATE TABLE IF NOT EXISTS workspaces (
  id UUID NOT NULL PRIMARY KEY,
  name VARCHAR(80) NOT NULL CHECK (CHAR_LENGTH(name) >= 1),
  currency CHAR(3) NOT NULL,
  timezone VARCHAR(64) NOT NULL,
  needs_pct TINYINT UNSIGNED NOT NULL,
  wants_pct TINYINT UNSIGNED NOT NULL,
  savings_pct TINYINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL,
  CHECK (needs_pct + wants_pct + savings_pct = 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_nopad_as_ci;

CREATE TABLE IF NOT EXISTS workspace_members (
  user_id UUID NOT NULL,
  workspace_id UUID NOT NULL,
  role ENUM('owner', 'member') NOT NULL,
  created_at DATETIME(6) NOT NULL,
  PRIMARY KEY (user_id, workspace_id),
  FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_nopad_as_ci;

CREATE TABLE IF NOT EXISTS categories (
  id UUID NOT NULL PRIMARY KEY,
  workspace_id UUID NOT NULL,
  name VARCHAR(60) NOT NULL CHECK (CHAR_LENGTH(name) >= 1),
  bucket ENUM('needs', 'wants', 'savings') NOT NULL,
  monthly_limit_cents BIGINT NULL CHECK (monthly_limit_cents > 0),
  created_at DATETIME(6) NOT NULL,
  UNIQUE KEY categories_name (workspace_id, name),
  UNIQUE KEY categories_pair (id, workspace_id),
  FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_nopad_as_ci;

CREATE TABLE IF NOT EXISTS transactions (
  id UUID NOT NULL PRIMARY KEY,
  workspace_id UUID NOT NULL,
  type ENUM('income', 'expense') NOT NULL,
  date DATE NOT NULL,
  description VARCHAR(200) NOT NULL CHECK (CHAR_LENGTH(description) >= 1),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0 AND amount_cents <= 1000000000000),
  bucket ENUM('needs', 'wants', 'savings') NULL,
  category_id UUID NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME(6) NOT NULL,
  CHECK (type = 'expense' OR (bucket IS NULL AND category_id IS NULL)),
  KEY transactions_date (workspace_id, date),
  FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE,
  -- The pair stops a transaction from pointing at another workspace's category.
  FOREIGN KEY (category_id, workspace_id) REFERENCES categories (id, workspace_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_nopad_as_ci;

CREATE TABLE IF NOT EXISTS planned_expenses (
  id UUID NOT NULL PRIMARY KEY,
  workspace_id UUID NOT NULL,
  name VARCHAR(200) NOT NULL CHECK (CHAR_LENGTH(name) >= 1),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0 AND amount_cents <= 1000000000000),
  saved_cents BIGINT NOT NULL CHECK (saved_cents >= 0),
  due_date DATE NOT NULL,
  bucket ENUM('needs', 'wants', 'savings') NOT NULL,
  repeat_months TINYINT UNSIGNED NULL CHECK (repeat_months BETWEEN 1 AND 60),
  created_at DATETIME(6) NOT NULL,
  KEY planned_due (workspace_id, due_date),
  FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_nopad_as_ci;

-- Rows whose newest state still has to reach the Supabase copy. Written with the change itself.
CREATE TABLE IF NOT EXISTS sync_queue (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  workspace_id UUID NOT NULL,
  table_name ENUM('workspaces', 'categories', 'transactions', 'planned_expenses') NOT NULL,
  row_id UUID NOT NULL,
  KEY sync_order (workspace_id, id),
  FOREIGN KEY (workspace_id) REFERENCES workspaces (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_nopad_as_ci;

-- Limits how often the public forms can send email. Holds keyed hashes only, for one day.
CREATE TABLE IF NOT EXISTS email_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email_hash CHAR(64) CHARACTER SET ascii NOT NULL,
  visitor_hash CHAR(64) CHARACTER SET ascii NOT NULL,
  created_at DATETIME(6) NOT NULL,
  KEY by_email (email_hash, created_at),
  KEY by_visitor (visitor_hash, created_at),
  KEY by_age (created_at)
) ENGINE=InnoDB
