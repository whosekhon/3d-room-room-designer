const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { authRouter } = require("./routes/auth");

const app = express();

app.use(helmet());
app.use(express.json());

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow local dev frontends on any localhost port (3000, 3001, 3002, etc.)
      // and non-browser requests (no origin header).
      if (!origin) return callback(null, true);
      if (/^http:\/\/localhost:\d+$/.test(origin)) return callback(null, true);
      return callback(new Error("Not allowed by CORS"));
    },
  })
);

app.use(
  rateLimit({
    windowMs: 60 * 1000,
    max: 120,
  })
);

// ✅ Root route so you don't see "Cannot GET /"
app.get("/", (req, res) => {
  res.json({
    ok: true,
    routes: ["/health", "/auth/signup", "/auth/login", "/auth/verify?token=..."],
  });
});

app.get("/health", (req, res) => res.json({ ok: true }));

app.use("/auth", authRouter);

// ✅ Error handler so frontend gets JSON error instead of random HTML
app.use((err, req, res, next) => {
  console.error("❌ Server error:", err);
  const isDbErr = err && (err.code === 'ER_ACCESS_DENIED_ERROR' || err.code === 'ECONNREFUSED' || err.code === 'PROTOCOL_CONNECTION_LOST');
  if (isDbErr) {
    return res.status(503).json({ error: "Service unavailable" });
  }
  res.status(500).json({ error: "Service unavailable" });
});

const port = Number(process.env.PORT || 5000);
app.listen(port, () => console.log(`✅ Auth server running on http://localhost:${port}`));
