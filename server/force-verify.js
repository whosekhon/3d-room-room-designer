const path = require("path");
const sqlite3 = require("sqlite3");
const { open } = require("sqlite");

(async () => {
  const email = process.argv[2];
  if (!email) {
    console.log("Usage: node force-verify.js your@email.com");
    process.exit(1);
  }

  const db = await open({
    filename: path.join(__dirname, "auth.db"),
    driver: sqlite3.Database,
  });

  const user = await db.get("SELECT id, email, is_verified FROM users WHERE email = ?", [email]);
  if (!user) {
    console.log("❌ No such user:", email);
    await db.close();
    process.exit(0);
  }

  await db.run("UPDATE users SET is_verified = 1 WHERE id = ?", [user.id]);
  await db.run("DELETE FROM email_verify_tokens WHERE user_id = ?", [user.id]);

  const updated = await db.get("SELECT id, email, is_verified FROM users WHERE id = ?", [user.id]);

  console.log("✅ Verified user:", updated);

  await db.close();
})();
