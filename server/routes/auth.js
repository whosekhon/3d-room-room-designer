const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { getDb } = require("../db");
const { sendVerifyEmail } = require("../mailer");
const { requireAuth } = require("../auth.middleware");

const router = express.Router();

function nowIso() {
  // MySQL 'DATETIME' format: 'YYYY-MM-DD HH:MM:SS'
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function addHoursIso(hours) {
  const d = new Date();
  d.setHours(d.getHours() + hours);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

function makeToken() {
  return crypto.randomBytes(32).toString("hex");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

function buildVerifyUrl(token) {
  const appUrl = process.env.APP_URL || "http://localhost:3000";
  return `${appUrl}/verify?token=${encodeURIComponent(token)}`;
}

async function createAndSendVerifyToken(userId, email) {
  const db = await getDb();
  await db.execute(`DELETE FROM email_verify_tokens WHERE user_id = ?`, [userId]);

  const token = makeToken();
  const tokenHash = hashToken(token);
  const expiresAt = addHoursIso(24);

  await db.execute(
    `INSERT INTO email_verify_tokens (user_id, token, expires_at, created_at) VALUES (?, ?, ?, ?)`,
    [userId, tokenHash, expiresAt, nowIso()]
  );

  const verifyUrl = buildVerifyUrl(token);
  await sendVerifyEmail({ to: email, verifyUrl });
}

router.post("/signup", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "email and password required" });

  const db = await getDb();

  const [existingUser] = await db.execute(`SELECT id FROM users WHERE email = ?`, [email.toLowerCase()]);
  if (existingUser.length > 0) return res.status(409).json({ error: "Email already in use" });

  const password_hash = await bcrypt.hash(password, 12);

  const [result] = await db.execute(
    `INSERT INTO users (email, password_hash, is_verified, created_at) VALUES (?, ?, 0, ?)`,
    [email.toLowerCase(), password_hash, nowIso()]
  );

  try {
    await createAndSendVerifyToken(result.insertId, email.toLowerCase());
  } catch (err) {
    console.error("⚠️ verify email generation failed:", err?.message || err);
  }
  return res.json({ ok: true, message: "Signup successful. Check your email to verify." });
});

router.post("/register", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "email and password required" });

  const db = await getDb();
  const [existingUser] = await db.execute(`SELECT id FROM users WHERE email = ?`, [email.toLowerCase()]);
  if (existingUser.length > 0) return res.status(409).json({ error: "Email already in use" });

  const password_hash = await bcrypt.hash(password, 12);
  const [result] = await db.execute(
    `INSERT INTO users (email, password_hash, is_verified, created_at) VALUES (?, ?, 0, ?)`,
    [email.toLowerCase(), password_hash, nowIso()]
  );

  await createAndSendVerifyToken(result.insertId, email.toLowerCase());
  return res.json({ ok: true, message: "Signup successful. Check your email to verify." });
});

router.get("/verify", async (req, res) => {
  const token = req.query.token;
  if (!token) return res.status(400).json({ error: "token required" });

  const db = await getDb();

  const tokenHash = hashToken(token);
  const [rows] = await db.execute(`SELECT id, user_id, expires_at FROM email_verify_tokens WHERE token = ?`, [tokenHash]);
  const row = rows[0];

  if (!row) return res.status(400).json({ error: "Invalid or expired token" });

  const expired = new Date(row.expires_at).getTime() < Date.now();
  if (expired) {
    await db.execute(`DELETE FROM email_verify_tokens WHERE id = ?`, [row.id]);
    return res.status(400).json({ error: "Token expired" });
  }

  await db.execute(`UPDATE users SET is_verified = 1 WHERE id = ?`, [row.user_id]);
  await db.execute(`DELETE FROM email_verify_tokens WHERE id = ?`, [row.id]);

  return res.json({ ok: true, message: "Email verified. You can log in now." });
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "email and password required" });

  const db = await getDb();
  const [rows] = await db.execute(`SELECT id, email, password_hash, is_verified FROM users WHERE email = ?`, [
    email.toLowerCase(),
  ]);
  const user = rows[0];

  if (!user) return res.status(401).json({ error: "Invalid credentials" });

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });

  if (!user.is_verified) {
    return res.status(403).json({ error: "Email not verified. Please verify your email.", code: "EMAIL_NOT_VERIFIED" });
  }

  const tokenJwt = jwt.sign({ sub: user.id, email: user.email }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });

  return res.json({ ok: true, token: tokenJwt });
});

router.post("/resend-verification", async (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: "email required" });

  const db = await getDb();
  const [rows] = await db.execute(`SELECT id, email, is_verified FROM users WHERE email = ?`, [email.toLowerCase()]);
  const user = rows[0];

  if (!user) return res.json({ ok: true, message: "If this email exists, a verification email has been sent." });
  if (user.is_verified) return res.json({ ok: true, message: "Email already verified. Please login." });

  await createAndSendVerifyToken(user.id, user.email);
  return res.json({ ok: true, message: "Verification email resent." });
});

router.get("/me", requireAuth, async (req, res) => {
  const db = await getDb();
  const [rows] = await db.execute(`SELECT id, email, is_verified, created_at FROM users WHERE id = ?`, [req.user.sub]);
  const user = rows[0];
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json({ ok: true, user });
});

module.exports = { authRouter: router };
