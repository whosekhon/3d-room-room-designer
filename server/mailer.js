const nodemailer = require("nodemailer");

async function makeGmailTransport() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = String(process.env.SMTP_SECURE || "false") === "true";
  const user = process.env.SMTP_USER || "";
  const pass = process.env.SMTP_PASS || "";

  if (!host || !user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

async function makeEtherealTransport() {
  const test = await nodemailer.createTestAccount();
  return nodemailer.createTransport({
    host: test.smtp.host,
    port: test.smtp.port,
    secure: test.smtp.secure,
    auth: { user: test.user, pass: test.pass },
  });
}

async function sendVerifyEmail({ to, verifyUrl }) {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || "no-reply@example.com";

  const mail = {
    from,
    to,
    subject: "Verify your email",
    text: `Verify your email:\n\n${verifyUrl}\n\nIf you didn’t sign up, ignore this email.`,
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.5">
        <h2>Verify your email</h2>
        <p><a href="${verifyUrl}">Click here to verify</a></p>
      </div>
    `,
  };

  // Try Gmail first
  const gmail = await makeGmailTransport();
  if (gmail) {
    try {
      const info = await gmail.sendMail(mail);
      console.log("📨 Verification email sent to:", to);
      console.log("✅ Verify link:", verifyUrl);
      return info;
    } catch (err) {
      console.error("⚠️ Gmail SMTP failed, using Ethereal fallback:", err?.message || err);
    }
  }

  // Fallback Ethereal
  const ethereal = await makeEtherealTransport();
  const info2 = await ethereal.sendMail(mail);
  console.log("📨 Ethereal preview URL:", nodemailer.getTestMessageUrl(info2));
  console.log("✅ Verify link:", verifyUrl);
  return info2;
}

module.exports = { sendVerifyEmail };
