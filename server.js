"use strict";

const http = require("node:http");
const { randomUUID } = require("node:crypto");

const PORT = Number(process.env.PORT) || 10000;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 4;
const requestsByIp = new Map();

function allowedOrigins() {
  return (process.env.ALLOWED_ORIGINS || "https://eonash2722.github.io,http://localhost:8000,http://127.0.0.1:8000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 4096) {
        reject(new Error("Request too large"));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    request.on("error", reject);
  });
}

function checkRateLimit(ip) {
  const now = Date.now();
  const previous = requestsByIp.get(ip) || [];
  const recent = previous.filter((timestamp) => now - timestamp < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) return false;
  recent.push(now);
  requestsByIp.set(ip, recent);
  if (requestsByIp.size > 500) {
    for (const [key, timestamps] of requestsByIp) {
      if (timestamps.every((timestamp) => now - timestamp >= WINDOW_MS)) {
        requestsByIp.delete(key);
      }
    }
  }
  return true;
}

async function sendPreferenceEmail(preferences) {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.RESEND_TO;
  const from = process.env.RESEND_FROM || "A Little Question <onboarding@resend.dev>";
  if (!apiKey || !to) throw new Error("Email service is not configured");

  const safePlace = escapeHtml(preferences.place);
  const safeDate = escapeHtml(preferences.date);
  const safeTime = escapeHtml(preferences.time);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": randomUUID(),
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Someone said yes to a date 💌",
      text: `A date plan is in!\n\nPlace: ${preferences.place}\nDate: ${preferences.date}\nTime: ${preferences.time}\nTime zone: ${preferences.timezone}\n\nSent from your date invitation website.`,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.7;color:#21131d"><h1>Someone said yes to a date 💌</h1><p>Here's the plan they picked:</p><p><strong>Place:</strong> ${safePlace}<br><strong>Date:</strong> ${safeDate}<br><strong>Time:</strong> ${safeTime}<br><strong>Time zone:</strong> ${escapeHtml(preferences.timezone)}</p><p>Sent from your date invitation website.</p></div>`,
    }),
  });

  if (!response.ok) {
    console.warn("Resend request failed with status", response.status);
    throw new Error("Email service could not accept the message");
  }
}

const server = http.createServer(async (request, response) => {
  const origin = request.headers.origin || "";
  const origins = allowedOrigins();
  if (origins.includes(origin)) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");
    response.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type");
    response.setHeader("Access-Control-Max-Age", "86400");
  }

  if (request.method === "OPTIONS" && request.url === "/api/send") {
    if (!origins.includes(origin)) return sendJson(response, 403, { message: "Origin not allowed." });
    response.writeHead(204);
    return response.end();
  }

  if (request.method === "GET" && request.url === "/healthz") {
    return sendJson(response, 200, { status: "ok" });
  }

  if (request.url !== "/api/send") {
    return sendJson(response, 404, { message: "Not found." });
  }
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST, OPTIONS");
    return sendJson(response, 405, { message: "Use POST to send a date plan." });
  }
  if (!origins.includes(origin)) {
    return sendJson(response, 403, { message: "This page cannot submit the form." });
  }
  if (!checkRateLimit(request.socket.remoteAddress || "unknown")) {
    return sendJson(response, 429, { message: "Please wait a little before trying again." });
  }

  let body;
  try {
    body = await readJson(request);
  } catch {
    return sendJson(response, 400, { message: "Please check the form and try again." });
  }

  if (typeof body.website === "string" && body.website.trim()) {
    return sendJson(response, 200, { ok: true });
  }

  const place = typeof body.place === "string" ? body.place.trim() : "";
  const date = typeof body.date === "string" ? body.date : "";
  const time = typeof body.time === "string" ? body.time : "";
  const timezone = typeof body.timezone === "string" ? body.timezone.slice(0, 80) : "local time";
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  if (
    place.length < 2 || place.length > 120 ||
    !parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  ) {
    return sendJson(response, 400, { message: "Please add a place, date, and time." });
  }

  try {
    await sendPreferenceEmail({ place, date, time, timezone });
    return sendJson(response, 200, { ok: true });
  } catch {
    return sendJson(response, 503, { message: "I couldn't send the email just now. Please try again." });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Date invitation mail endpoint listening on port ${PORT}`);
});

