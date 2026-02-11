require("dotenv").config();
const nodemailer = require("nodemailer");

async function main() {
    console.log("Testing SMTP Credentials...");
    console.log("- User:", process.env.SMTP_USER);
    console.log("- Host:", process.env.SMTP_HOST);
    console.log("- Port:", process.env.SMTP_PORT);

    const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT),
        secure: process.env.SMTP_SECURE === "true",
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });

    try {
        console.log("Verifying connection...");
        await transporter.verify();
        console.log("✅ SMTP Connection Verified!");

        console.log("Sending test email...");
        const info = await transporter.sendMail({
            from: process.env.MAIL_FROM || process.env.SMTP_USER,
            to: process.env.SMTP_USER, // Send to self
            subject: "Test Email from Room Designer",
            text: "If you receive this, your SMTP configuration is correct.",
        });

        console.log("✅ Email sent:", info.messageId);
        console.log("Check your inbox at:", process.env.SMTP_USER);
    } catch (err) {
        console.error("❌ SMTP Error:", err);
    }
}

main();
