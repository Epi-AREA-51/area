const session = db.getMongo().startSession();
session.startTransaction();
try {
  session.getDatabase("area").workflows.insertOne({ name: "test" });
  print("transaction worked");
} catch (e) {
  print("transaction refused: " + e.message);
}
