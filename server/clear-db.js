const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const { getDb } = require("./db");

(async () => {
    console.log("🗑️ Clearing all users...");
    try {
        const db = await getDb();
        // Deleting usage cascades to email_verify_tokens automatically
        await db.execute("DELETE FROM users");
        console.log("✅ Database cleared successfully.");
        console.log("You can now reuse previously registered emails.");
        process.exit(0);
    } catch (err) {
        console.error("❌ Error clearing database:", err);
        process.exit(1);
    }
})();
