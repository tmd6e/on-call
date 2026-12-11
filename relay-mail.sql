CREATE TABLE mail (id INTEGER PRIMARY KEY AUTOINCREMENT, dest TEXT NOT NULL, expires INTEGER NOT NULL, body TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX mail_dest ON mail(dest,id);
--> statement-breakpoint
CREATE INDEX mail_expiry ON mail(expires);
