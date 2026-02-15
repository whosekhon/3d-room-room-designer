require("dotenv").config();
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
  res.status(500).json({ error: err?.message || "Server error" });
});

const port = Number(process.env.PORT || 5000);
app.listen(port, () => console.log(`✅ Auth server running on http://localhost:${port}`));
