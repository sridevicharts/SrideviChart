CREATE TABLE IF NOT EXISTS results (
  date DATE PRIMARY KEY,
  status TEXT NOT NULL CHECK(status IN ('pending','open','closed','holiday')),
  body JSONB NOT NULL CHECK(body->>'date'=date::text)
);
CREATE INDEX IF NOT EXISTS results_status_date ON results(status,date DESC);
CREATE TABLE IF NOT EXISTS publications(date DATE PRIMARY KEY REFERENCES results(date),body JSONB NOT NULL);
CREATE TABLE IF NOT EXISTS live_state(id SMALLINT PRIMARY KEY CHECK(id=1),body JSONB NOT NULL);
CREATE TABLE IF NOT EXISTS refresh_control(
  id SMALLINT PRIMARY KEY CHECK(id=1),
  lease_token TEXT,
  lease_until_ms BIGINT NOT NULL DEFAULT 0,
  next_check_ms BIGINT NOT NULL DEFAULT 0,
  checked_at TEXT
);
INSERT INTO refresh_control(id) VALUES(1) ON CONFLICT(id) DO NOTHING;

CREATE OR REPLACE FUNCTION publish_sridevi_results(p_token TEXT,p_changes JSONB,p_state JSONB,p_checked_at TEXT,p_next_check_ms BIGINT)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE active_token TEXT; item JSONB; old JSONB;
BEGIN
  SELECT lease_token INTO active_token FROM refresh_control WHERE id=1 FOR UPDATE;
  IF active_token IS NULL OR active_token<>p_token THEN
    RAISE EXCEPTION 'Publication lease lost';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_changes) LOOP
    SELECT body INTO old FROM results WHERE date=(item->>'date')::date;
    -- A second fence at the storage layer protects settled rows even if an
    -- older instance or migration accidentally attempts an unsafe overwrite.
    IF old IS NOT NULL AND (
      (old->>'status'='holiday' AND old IS DISTINCT FROM item) OR
      (old->>'openPana' IS NOT NULL AND old->>'openPana' IS DISTINCT FROM item->>'openPana') OR
      (old->>'status'='closed' AND old->>'jodi' IS DISTINCT FROM item->>'jodi') OR
      (old->>'status'='closed' AND old->>'closePana' IS NOT NULL AND old->>'closePana' IS DISTINCT FROM item->>'closePana')
    ) THEN RAISE EXCEPTION 'Saved result conflict'; END IF;
    INSERT INTO results(date,status,body) VALUES((item->>'date')::date,item->>'status',item)
      ON CONFLICT(date) DO UPDATE SET status=EXCLUDED.status,body=EXCLUDED.body;
    INSERT INTO publications(date,body) VALUES((item->>'date')::date,item)
      ON CONFLICT(date) DO UPDATE SET body=EXCLUDED.body;
  END LOOP;
  IF p_state IS NOT NULL THEN
    INSERT INTO live_state(id,body) VALUES(1,p_state) ON CONFLICT(id) DO UPDATE SET body=EXCLUDED.body;
  END IF;
  UPDATE refresh_control SET lease_token=NULL,lease_until_ms=0,next_check_ms=p_next_check_ms,checked_at=p_checked_at WHERE id=1;
  RETURN TRUE;
END $$;
