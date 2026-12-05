import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import { execSync } from "child_process";
import { createServer as createViteServer } from "vite";
import { rawEmotesList } from "./src/emotes.js";
import { buildBotCommandsExport } from "./src/botCommandsCatalog.js";
import {
  DATA_DIR,
  BOTS_DIR,
  getBots,
  saveBots,
  mutateBots,
  mergeBotRecords,
  getDeletedBotIds,
  saveDeletedBotIds,
  isPermanentBotAuthOrConfigError
} from "./src/server/storage.js";
import {
  mergeBotMakerAccessStores
} from "./src/server/botMakerAccess.js";
import {
  mergeBotMakerCreatorsMaps
} from "./src/server/botCreator.js";
import {
  readAuthoritativeBotData,
  writeAuthoritativeBotData,
  healBotDataVaults,
  loadMasterVaultMap,
  saveMasterVaultMap,
  cleanupStaleTmpFiles
} from "./src/server/botDataPersistence.js";
import {
  initAndHydrateSupabaseSync,
  flushPendingSupabaseSyncs
} from "./src/server/supabaseSync.js";
import {
  activeProcesses,
  startBot,
  lastSupervisorAttempt,
  killVerifiedBotOsPid
} from "./src/server/botProcessManager.js";
import { startSupervisorDaemon } from "./src/server/supervisor.js";
import {
  urlCaptureMiddleware,
  handleHealthCheck,
  registerPublicUrl,
  knownPublicUrls,
  startKeepAliveEngine
} from "./src/server/keepAlive.js";
import botRoutes from "./src/server/routes/botRoutes.js";
import botDataRoutes from "./src/server/routes/botDataRoutes.js";
import botMakerRoutes from "./src/server/routes/botMakerRoutes.js";
import botTjribRoutes from "./src/server/routes/botTjribRoutes.js";

// Optimize process limits for high concurrency
process.setMaxListeners(300);

// Global unhandled error handlers
process.on("uncaughtException", (err) => {
  console.error("❌ [Global Uncaught Exception]:", err);
});
process.on("unhandledRejection", (reason) => {
  console.error("❌ [Global Unhandled Rejection]:", reason);
});

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// URL capture & session proxy cookies middleware
app.use(urlCaptureMiddleware);

// Body parsers with high limit for large configurations/exports
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Explicit endpoint for frontend to register its live public origin
app.post("/api/register-url", (req, res) => {
  const { url, href } = req.body || {};
  if (url) registerPublicUrl(url);
  if (href) {
    try {
      const u = new URL(href);
      registerPublicUrl(u.origin);
    } catch (e) {}
  }
  res.json({ success: true, registered: Array.from(knownPublicUrls) });
});

// Health checks
app.get("/api/health", handleHealthCheck);
app.get("/api/ping", handleHealthCheck);
app.get("/healthz", handleHealthCheck);

// Mount modular API routers
app.use("/api", botRoutes);
app.use("/api", botDataRoutes);
app.use("/api", botMakerRoutes);
app.use("/api", botTjribRoutes);

// Save emotes.json dynamically on boot for CommonJS bots
fs.writeFileSync(path.join(DATA_DIR, "emotes.json"), JSON.stringify(rawEmotesList, null, 2));

// Generate downloadable bot_commands.json file in data/ and public/
try {
  const commandsJson = JSON.stringify(buildBotCommandsExport(), null, 2);
  fs.writeFileSync(path.join(DATA_DIR, "bot_commands.json"), commandsJson, "utf8");
  const publicDir = path.join(process.cwd(), "public");
  if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });
  fs.writeFileSync(path.join(publicDir, "bot_commands.json"), commandsJson, "utf8");
} catch (cmdExportErr) {
  console.warn("⚠️ Failed to generate bot_commands.json:", cmdExportErr);
}

// Vite & Static file serving integration
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Bind HTTP port immediately so Cloud Run health & startup probes succeed without delay
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });

  const isPreviewContainer = !!(
    (process.env.K_SERVICE && process.env.K_SERVICE.includes("ais-pre")) ||
    (process.env.APP_URL && process.env.APP_URL.includes("ais-pre")) ||
    process.env.IS_PREVIEW === "true"
  );
  const botRunnerDisabled = isPreviewContainer || process.env.DISABLE_BOT_RUNNER === "true";

  // Run stale tmp cleanup, cloud hydration, orphan cleanup & staggered bot boot asynchronously
  try {
    try {
      cleanupStaleTmpFiles();
    } catch {}

    await initAndHydrateSupabaseSync({
      dataDir: DATA_DIR,
      getBots,
      saveBots,
      getDeletedBotIds,
      saveDeletedBotIds,
      readAuthoritativeBotData,
      writeAuthoritativeBotData,
      healBotDataVaults,
      loadMasterVaultMap,
      saveMasterVaultMap,
      onBotDataUpdatedFromCloud: (botId: string) => {
        const child = activeProcesses.get(botId);
        if (child && child.send) {
          try {
            child.send({ type: "reload_config" });
          } catch {}
        }
      },
      mergeBotRecords,
      mergeBotMakerAccessStores,
      mergeBotMakerCreatorsMaps
    });

    const bots = getBots();
    const activeIds = new Set(bots.map(b => b.id));

    if (!botRunnerDisabled) {
      try {
        const output = execSync("ps aux").toString();
        const lines = output.split("\n");
        for (const line of lines) {
          if (line.includes("bots/") && line.includes(".cjs") && !line.includes("grep")) {
            const parts = line.trim().split(/\s+/);
            const pid = parseInt(parts[1], 10);
            if (killVerifiedBotOsPid(pid)) {
              console.log(`🧹 Boot Cleanup: Force killed lingering orphan bot process PID ${pid}`);
            }
          }
        }
      } catch (scanErr) {
        console.warn("⚠️ Failed to scan or kill previous orphan processes on boot:", scanErr);
      }
    }

    if (fs.existsSync(BOTS_DIR)) {
      const files = fs.readdirSync(BOTS_DIR);
      for (const file of files) {
        if (file.endsWith(".cjs")) {
          const id = file.slice(0, -4);
          if (!activeIds.has(id)) {
            try {
              fs.unlinkSync(path.join(BOTS_DIR, file));
            } catch (e) {}
          }
        }
      }
    }

    if (botRunnerDisabled) {
      console.log("ℹ️ [Preview Mode] This is a preview/read-only container. Bot execution is delegated to the primary dev container to prevent duplicate sessions.");
    } else {
      const hadPidsToClear = bots.some(b => Boolean(b.pid));
      if (hadPidsToClear) {
        for (const bot of bots) {
          if (bot.pid) {
            killVerifiedBotOsPid(bot.pid, bot.id);
          }
        }
        mutateBots(currentBots => {
          let changed = false;
          for (const b of currentBots) {
            if (b.pid !== undefined) {
              b.pid = undefined;
              changed = true;
            }
          }
          return changed;
        }, { skipCloudSync: true });
      }

      let bootStaggerIndex = 0;
      for (const bot of bots) {
        if (bot.status === 'Running' && !bot.stoppedByUser && !isPermanentBotAuthOrConfigError(bot.errorDetails)) {
          const delayMs = bootStaggerIndex * 1800;
          bootStaggerIndex++;
          const botIdToStart = bot.id;
          const botNameToStart = bot.name;
          lastSupervisorAttempt.set(botIdToStart, Date.now() + delayMs);
          setTimeout(() => {
            console.log(`🤖 Auto-starting active bot on server boot (staggered +${delayMs}ms): ${botNameToStart} (${botIdToStart})`);
            try {
              startBot(botIdToStart);
            } catch (e: any) {
              console.error(`❌ Failed to auto-start bot ${botIdToStart}: ${e.message}`);
            }
          }, delayMs);
        }
      }
    }
  } catch (err: any) {
    console.error("❌ Error during bots auto-start check on startup:", err);
  }

  // Start 24/7 background supervisor daemon (disabled on preview container)
  startSupervisorDaemon({ isPreview: isPreviewContainer });

  // Start 24/7 keep-alive engine
  startKeepAliveEngine(PORT);
}

process.on("SIGINT", () => {
  void flushPendingSupabaseSyncs().finally(() => process.exit(0));
});
process.on("SIGTERM", () => {
  void flushPendingSupabaseSyncs().finally(() => process.exit(0));
});

startServer();
