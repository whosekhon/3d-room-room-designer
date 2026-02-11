require("dotenv").config();
const { getDb } = require("./db");

(async () => {
  console.log("🔍 Inspecting MySQL Database...");

  try {
    const db = await getDb();

    // List Users
    console.log("\n--- Users Table ---");
    const [users] = await db.execute("SELECT id, email, is_verified, created_at FROM users ORDER BY id DESC");
    if (users.length === 0) {
      console.log("(No users found)");
    } else {
      console.log(JSON.stringify(users, null, 2));
    }

    // List Tokens
    console.log("\n--- Email Verification Tokens ---");
    const [tokens] = await db.execute("SELECT id, user_id, token, expires_at FROM email_verify_tokens ORDER BY id DESC");
    if (tokens.length === 0) {
      console.log("(No tokens found)");
    } else {
      console.log(JSON.stringify(tokens, null, 2));
    }

    process.exit(0);

  } catch (err) {
    console.error("❌ Database Error:", err);
    process.exit(1);
  }
})();
