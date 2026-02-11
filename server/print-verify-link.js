require("dotenv").config();
const { getDb } = require("./db");

(async () => {
  const email = process.argv[2] || "learningmachine676@gmail.com";

  console.log(`🔍 Checking verification token for: ${email}`);

  try {
    const db = await getDb();

    const [users] = await db.execute("SELECT id, email, is_verified FROM users WHERE email = ?", [email]);
    const user = users[0];

    if (!user) {
      console.log("❌ No user found with that email.");
      process.exit(0);
    }
    console.log(`✅ User found: ID=${user.id}, Verified=${user.is_verified}`);

    const [tokens] = await db.execute(
      "SELECT token, expires_at FROM email_verify_tokens WHERE user_id = ? ORDER BY id DESC LIMIT 1",
      [user.id]
    );
    const tokenRow = tokens[0];

    if (!tokenRow) {
      console.log("❌ No verification token found for this user.");
      process.exit(0);
    }

    const appUrl = process.env.APP_URL || "http://localhost:3000";
    const link = `${appUrl}/verify?token=${encodeURIComponent(tokenRow.token)}`;

    console.log(`🎫 Token Found: ${tokenRow.token}`);
    console.log(`⏰ Expires: ${tokenRow.expires_at}`);
    console.log("\n👇 MANUALLY VERIFY HERE 👇");
    console.log(link);
    console.log("👆 Copy and paste this into your browser\n");

  } catch (err) {
    console.error("❌ Error:", err);
  } finally {
    process.exit(0);
  }
})();
