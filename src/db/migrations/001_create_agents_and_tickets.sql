-- The app sets every timestamp from its own clock, so none has a default.

CREATE TABLE agents (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  created_at timestamptz(3) NOT NULL
);

CREATE UNIQUE INDEX agents_email_unique ON agents (lower(email));

CREATE TABLE tickets (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL,
  requester_email text NOT NULL,
  priority text NOT NULL DEFAULT 'medium'
    CONSTRAINT tickets_priority_valid
    CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'open'
    CONSTRAINT tickets_status_valid
    CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  assignee_id integer REFERENCES agents (id),
  resolution text,
  created_at timestamptz(3) NOT NULL,
  updated_at timestamptz(3) NOT NULL,
  closed_at timestamptz(3),
  CONSTRAINT tickets_closed_has_resolution
    CHECK ((status = 'closed') = (resolution IS NOT NULL)),
  CONSTRAINT tickets_closed_has_closed_at
    CHECK ((status = 'closed') = (closed_at IS NOT NULL))
);
