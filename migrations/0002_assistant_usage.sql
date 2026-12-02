-- سقف روزانهٔ پیام دستیار هوشمند برای هر IP (بدون ذخیرهٔ خود IP)
CREATE TABLE IF NOT EXISTS assistant_usage (
  ip_hash TEXT NOT NULL,
  day TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ip_hash, day)
);

CREATE INDEX IF NOT EXISTS idx_assistant_usage_day ON assistant_usage (day);
