const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const { Pool } = require("pg");
const Redis = require("redis");
const { createObjectCsvWriter } = require("csv-writer");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const PORT = process.env.PORT || 8080;

const app = express();
app.use(express.static(__dirname));
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

/* ---------------- DATABASE ---------------- */

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

/* ---------------- REDIS ---------------- */

const redis = Redis.createClient({
  url: process.env.REDIS_URL
});

redis.connect();

/* ---------------- EXPORT JOB MEMORY ---------------- */

const jobs = new Map();

/* ---------------- HEALTH ---------------- */

app.get("/health", (req, res) => {
  res.status(200).send("OK");
});

/* ---------------- CREATE EXPORT ---------------- */

app.post("/api/exports", async (req, res) => {

  const exportId = crypto.randomUUID();

  jobs.set(exportId, {
    exportId,
    status: "queued",
    createdAt: new Date(),
    processed: 0
  });

  startExport(exportId);

  res.status(202).json({ exportId });
});

/* ---------------- LIST EXPORTS ---------------- */

app.get("/api/exports", (req, res) => {

  const exports = Array.from(jobs.values()).slice(-20);

  res.json({ exports });

});

/* ---------------- DOWNLOAD CSV ---------------- */

app.get("/api/exports/:exportId/download", (req, res) => {

  const exportId = req.params.exportId;

  const filePath = path.join(__dirname, `export-${exportId}.csv`);

  if (!fs.existsSync(filePath)) {
    return res.status(404).send("File not ready");
  }

  res.download(filePath);

});

/* ---------------- EXPORT WORKER ---------------- */

async function startExport(exportId) {

  try {

    const client = await pool.connect();

    const totalResult = await client.query("SELECT COUNT(*) FROM users");
    const total = parseInt(totalResult.rows[0].count);

    const csvWriter = createObjectCsvWriter({
      path: path.join(__dirname, `export-${exportId}.csv`),
      header: [
        { id: "id", title: "ID" },
        { id: "name", title: "NAME" },
        { id: "email", title: "EMAIL" },
        { id: "created_at", title: "CREATED_AT" }
      ]
    });

    let offset = 0;
    const chunk = 10000;

    jobs.get(exportId).status = "processing";

    while (offset < total) {

      const result = await client.query(
        "SELECT * FROM users ORDER BY id LIMIT $1 OFFSET $2",
        [chunk, offset]
      );

      await csvWriter.writeRecords(result.rows);

      offset += chunk;

      const processed = Math.min(offset, total);
      const percentage = Math.floor((processed / total) * 100);

      const progressMessage = {
        exportId,
        status: "processing",
        progress: {
          total,
          processed,
          percentage
        },
        timestamp: new Date().toISOString()
      };

      broadcast(exportId, progressMessage);

      await new Promise(r => setTimeout(r, 2000));
    }

    jobs.get(exportId).status = "completed";

    const completedMessage = {
      exportId,
      status: "completed",
      downloadUrl: `/api/exports/${exportId}/download`,
      timestamp: new Date().toISOString()
    };

    broadcast(exportId, completedMessage);

    client.release();

  } catch (error) {

    const errorMessage = {
      exportId,
      status: "failed",
      error: error.message,
      timestamp: new Date().toISOString()
    };

    broadcast(exportId, errorMessage);

  }

}

/* ---------------- WEBSOCKET ---------------- */

const clients = new Map();

wss.on("connection", (ws, req) => {

  const parts = req.url.split("/");
  const exportId = parts[parts.length - 1];

  if (!clients.has(exportId)) {
    clients.set(exportId, []);
  }

  clients.get(exportId).push(ws);

  ws.on("message", (message) => {

    try {

      const data = JSON.parse(message);

      if (data.action === "cancel") {

        jobs.get(exportId).status = "cancelled";

        broadcast(exportId, {
          exportId,
          status: "cancelled",
          timestamp: new Date().toISOString()
        });

      }

    } catch {}

  });

  ws.on("close", () => {

    const arr = clients.get(exportId) || [];
    clients.set(exportId, arr.filter(c => c !== ws));

  });

});

/* ---------------- BROADCAST ---------------- */

function broadcast(exportId, message) {

  const conns = clients.get(exportId) || [];

  conns.forEach(ws => {

    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }

  });

}

/* ---------------- START SERVER ---------------- */

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});