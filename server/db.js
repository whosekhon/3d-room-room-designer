const mysql = require("mysql2/promise");

const isDocker = String(process.env.RUNNING_IN_DOCKER || "").toLowerCase() === "true";

const pool = mysql.createPool({
  host: process.env.DB_HOST || (isDocker ? "mysql" : "127.0.0.1"),
  port: Number(process.env.DB_PORT || (isDocker ? 3306 : 3307)),
  user: process.env.DB_USER || "room_user",
  password: process.env.DB_PASSWORD || "room_password",
  database: process.env.DB_NAME || "room_designer",
  timezone: 'Z',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

async function getDb() {
  // Check connection
  try {
    const connection = await pool.getConnection();

    // Ensure tables exist on startup
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        is_verified TINYINT(1) NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL
      )
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS email_verify_tokens (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        token VARCHAR(255) UNIQUE NOT NULL,
        expires_at DATETIME NOT NULL,
        created_at DATETIME NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    connection.release();
    return pool;
  } catch (err) {
    console.error("Database connection failed:", err);
    throw err;
  }
}

module.exports = { getDb };
