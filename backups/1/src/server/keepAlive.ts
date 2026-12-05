import fs from "fs";
import path from "path";
import express from "express";
import { DATA_DIR, getBots } from "./storage.js";
import { activeProcesses } from "./botProcessManager.js";

export const PUBLIC_URL_FILE = path.join(DATA_DIR, "public_url.txt");
export const KEEPALIVE_COOKIE_FILE = path.join(DATA_DIR, "keepalive_cookie.txt");

export const knownPublicUrls = new Set<string>();
export let capturedPublicUrl = "";
export let savedProxyCookie = "";

try {
  if (fs.existsSync(KEEPALIVE_COOKIE_FILE)) {
    savedProxyCookie = fs.readFileSync(KEEPALIVE_COOKIE_FILE, "utf8").trim();
  }
} catch (e) {}

export function addUrl(rawUrl: string): boolean {
  const clean = rawUrl.trim().replace(/\/+$/, "");
  if (!clean || clean.includes("localhost") || clean.includes("127.0.0.1") || clean.includes("0.0.0.0")) return false;

  const myService = process.env.K_SERVICE || "";
  const isPre = myService.includes("ais-pre") || (process.env.APP_URL && process.env.APP_URL.includes("ais-pre"));
  if (isPre && clean.includes("ais-dev-")) return false;
  if (!isPre && clean.includes("ais-pre-")) return false;

  if (!knownPublicUrls.has(clean)) {
    knownPublicUrls.add(clean);
    return true;
  }
  return false;
}

if (process.env.APP_URL) {
  addUrl(process.env.APP_URL);
}

if (fs.existsSync(PUBLIC_URL_FILE)) {
  try {
    const saved = fs.readFileSync(PUBLIC_URL_FILE, "utf8").trim();
    if (saved) {
      saved.split("\n").map(u => u.trim()).filter(Boolean).forEach(u => {
        // Only keep current container URL (e.g. dev URL if we are in dev)
        const myService = process.env.K_SERVICE || "";
        const isPre = myService.includes("ais-pre") || (process.env.APP_URL && process.env.APP_URL.includes("ais-pre"));
        if (isPre && u.includes("ais-dev-")) return;
        if (!isPre && u.includes("ais-pre-")) return;
        addUrl(u);
        if (!capturedPublicUrl) capturedPublicUrl = u;
      });
      try {
        fs.writeFileSync(PUBLIC_URL_FILE, Array.from(knownPublicUrls).join("\n"), "utf8");
      } catch (e) {}
    }
  } catch (e) {}
}

export function registerPublicUrl(candidate: string | undefined | null) {
  if (!candidate) return;
  const clean = candidate.trim().replace(/\/+$/, "");
  if (!clean || clean.includes("localhost") || clean.includes("127.0.0.1") || clean.includes("0.0.0.0")) return;
  
  // Do not cross-register preview from dev or vice-versa
  const myService = process.env.K_SERVICE || "";
  const isPre = myService.includes("ais-pre") || (process.env.APP_URL && process.env.APP_URL.includes("ais-pre"));
  if (isPre && clean.includes("ais-dev-")) return;
  if (!isPre && clean.includes("ais-pre-")) return;

  if (addUrl(clean)) {
    capturedPublicUrl = clean;
    try {
      fs.writeFileSync(PUBLIC_URL_FILE, Array.from(knownPublicUrls).join("\n"), "utf8");
    } catch (err) {}
  }
}

export function urlCaptureMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const incomingCookie = req.headers["cookie"];
  if (incomingCookie && typeof incomingCookie === "string" && incomingCookie.length > 10 && incomingCookie !== savedProxyCookie) {
    savedProxyCookie = incomingCookie;
    try {
      fs.writeFileSync(KEEPALIVE_COOKIE_FILE, savedProxyCookie, "utf8");
    } catch (e) {}
  }

  const explicitOrigin = req.headers["x-public-origin"] as string;
  if (explicitOrigin) registerPublicUrl(explicitOrigin);

  const origin = req.headers["origin"] as string;
  if (origin) registerPublicUrl(origin);

  const referer = req.headers["referer"] as string;
  if (referer) {
    try {
      const u = new URL(referer);
      registerPublicUrl(u.origin);
    } catch (e) {}
  }

  const fHost = (req.headers["x-forwarded-host"] || req.get("host")) as string;
  const fProto = (req.headers["x-forwarded-proto"] || req.protocol || "https") as string;
  if (fHost && !fHost.includes("localhost") && !fHost.includes("127.0.0.1") && !fHost.includes("0.0.0.0")) {
    registerPublicUrl(`${fProto}://${fHost}`);
  }

  next();
}

export const handleHealthCheck = (req: express.Request, res: express.Response) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  const bots = getBots();
  const runningCount = bots.filter(b => b.status === 'Running').length;
  res.json({
    status: "alive",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    runningBots: runningCount,
    activePids: Array.from(activeProcesses.keys()).length,
    registeredUrls: Array.from(knownPublicUrls)
  });
};

export function startKeepAliveEngine(port: number | string) {
  console.log("📡 Keep-Alive 24/7 Engine initialized. Monitoring activity to prevent container sleep...");

  setInterval(() => {
    const active = activeProcesses.size;
    if (active > 0) {
      for (const [, child] of activeProcesses.entries()) {
        if (child && child.connected) {
          try {
            child.send({ type: "parent_pulse", time: Date.now() });
          } catch (e) {}
        }
      }
    }
  }, 3000);
  
  setInterval(async () => {
    try {
      await (globalThis as any).fetch(`http://127.0.0.1:${port}/api/health`, {
        headers: { "User-Agent": "AI-Studio-247-LocalKeepalive" }
      });
    } catch (e) {}

    const myService = process.env.K_SERVICE || "";
    const isPre = myService.includes("ais-pre") || (process.env.APP_URL && process.env.APP_URL.includes("ais-pre"));

    const urls = Array.from(knownPublicUrls);
    for (const targetUrl of urls) {
      if (targetUrl) {
        if (!isPre && targetUrl.includes("ais-pre")) continue;
        if (isPre && targetUrl.includes("ais-dev")) continue;
        const pingUrl = targetUrl.endsWith("/") ? `${targetUrl}api/health` : `${targetUrl}/api/health`;
        try {
          const headers: Record<string, string> = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive"
          };
          if (savedProxyCookie) {
            headers["Cookie"] = savedProxyCookie;
          }
          await (globalThis as any).fetch(pingUrl, {
            method: "GET",
            headers,
            redirect: "follow"
          });
        } catch (err: any) {}
      }
    }
  }, 12000);
}
