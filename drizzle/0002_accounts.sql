CREATE TABLE accounts(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE sessions(digest TEXT PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL);
--> statement-breakpoint
ALTER TABLE plans ADD COLUMN owner INTEGER REFERENCES accounts(id);
--> statement-breakpoint
CREATE TABLE marks(owner INTEGER NOT NULL REFERENCES accounts(id),id INTEGER NOT NULL CHECK(id BETWEEN 1 AND 27),saved TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(owner,id));
