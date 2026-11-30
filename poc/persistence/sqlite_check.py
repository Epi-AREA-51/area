import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE users (id INTEGER PRIMARY KEY)")
db.execute(
    "CREATE TABLE workflows (id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users ON DELETE CASCADE)"
)
db.execute("INSERT INTO users VALUES (1)")
db.execute("INSERT INTO workflows VALUES (1, 1)")
db.execute("DELETE FROM users WHERE id = 1")
print(
    "workflows left after deleting the user:",
    db.execute("SELECT count(*) FROM workflows").fetchone()[0],
)

db.commit()
db.execute("PRAGMA foreign_keys = ON")
db.execute("INSERT INTO users VALUES (2)")
db.execute("INSERT INTO workflows VALUES (2, 2)")
db.execute("DELETE FROM users WHERE id = 2")
print(
    "same with PRAGMA foreign_keys = ON:",
    db.execute("SELECT count(*) FROM workflows WHERE id = 2").fetchone()[0],
)
