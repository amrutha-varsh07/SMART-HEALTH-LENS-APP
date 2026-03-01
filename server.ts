import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import multer from "multer";
import { GoogleGenAI } from "@google/genai";
import { AnalysisSchema } from "./src/types.ts";
import path from "path";

const db = new Database("reports.db");
db.exec(`
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userName TEXT,
    userAge INTEGER,
    userGender TEXT,
    reportDate DATETIME DEFAULT CURRENT_TIMESTAMP,
    analysisJson TEXT,
    rawText TEXT
  )
`);

const upload = multer({ storage: multer.memoryStorage() });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

  // API Routes
  app.post("/api/save-analysis", async (req, res) => {
    try {
      const { name, age, gender, analysis, textContent } = req.body;
      
      // Save to DB
      const stmt = db.prepare(`
        INSERT INTO reports (userName, userAge, userGender, analysisJson, rawText)
        VALUES (?, ?, ?, ?, ?)
      `);
      const info = stmt.run(name, age, gender, JSON.stringify(analysis), textContent);

      res.json({ id: info.lastInsertRowid });
    } catch (error: any) {
      console.error("Save error:", error);
      res.status(500).json({ error: error.message || "Failed to save analysis" });
    }
  });

  app.get("/api/history", (req, res) => {
    try {
      const reports = db.prepare("SELECT * FROM reports ORDER BY reportDate DESC").all();
      res.json(reports);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/history/:id", (req, res) => {
    try {
      db.prepare("DELETE FROM reports WHERE id = ?").run(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
    app.get("*", (req, res) => {
      res.sendFile(path.resolve("dist/index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
