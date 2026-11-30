CREATE TABLE users (id int PRIMARY KEY);
CREATE TABLE tokens (user_id int REFERENCES users ON DELETE CASCADE, ciphertext text);
CREATE TABLE workflows (id int PRIMARY KEY, user_id int REFERENCES users ON DELETE CASCADE);
CREATE TABLE nodes (
  workflow_id int REFERENCES workflows ON DELETE CASCADE,
  name text,
  next_node text,
  PRIMARY KEY (workflow_id, name),
  FOREIGN KEY (workflow_id, next_node) REFERENCES nodes
);
CREATE TABLE events (workflow_id int REFERENCES workflows ON DELETE CASCADE, event_id text PRIMARY KEY);

INSERT INTO users VALUES (1);
INSERT INTO tokens VALUES (1, 'encrypted-google-token');
INSERT INTO workflows VALUES (1, 1);

INSERT INTO nodes VALUES
  (1, 'trigger', 'r1'), (1, 'r1', 'r2'), (1, 'r2', 'r3'), (1, 'r3', 'r4'), (1, 'r4', 'r5'), (1, 'r5', NULL);
SELECT count(*) AS nodes_saved FROM nodes;

BEGIN;
INSERT INTO workflows VALUES (2, 1);
INSERT INTO nodes VALUES (2, 'trigger', 'does-not-exist');
COMMIT;
SELECT count(*) AS workflows_after_broken_save FROM workflows;

INSERT INTO events VALUES (1, 'gmail-msg-42') ON CONFLICT DO NOTHING RETURNING 'new run';
INSERT INTO events VALUES (1, 'gmail-msg-42') ON CONFLICT DO NOTHING RETURNING 'new run';

DELETE FROM users WHERE id = 1;
SELECT (SELECT count(*) FROM tokens) AS tokens, (SELECT count(*) FROM workflows) AS workflows,
       (SELECT count(*) FROM nodes) AS nodes, (SELECT count(*) FROM events) AS events;
