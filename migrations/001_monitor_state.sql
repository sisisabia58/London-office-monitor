CREATE TABLE IF NOT EXISTS london_office_monitor_state (
  user_id text PRIMARY KEY,
  revision integer NOT NULL CHECK (revision > 0),
  state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
