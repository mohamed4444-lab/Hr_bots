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

function isValidCookieHeader(raw: string | undefined | null): boolean {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (trimmed.length < 12) return false;
  // Reject raw Set-Cookie attribute strings that accidentally got stored
  if (/\b(Max-Age|SameSite|Path=|Domain=|Partitioned|HttpOnly)\b/i.test(trimmed)) {
    return false;
  }
  return /=/.test(trimmed);
}

try {
  if (fs.existsSync(KEEPALIVE_COOKIE_FILE)) {
    const rawCookie = fs.readFileSync(KEEPALIVE_COOKIE_FILE, "utf8").trim();
    if (isValidCookieHeader(rawCookie)) {
      savedProxyCookie = rawCookie;
    } else {
      savedProxyCookie = "";
      try {
        fs.unlinkSync(KEEPALIVE_COOKIE_FILE);
      } catch (e) {}
    }
  }
} catch (e) {}

function isDisallowedKeepAliveHost(cleanUrl: string): boolean {
  if (!cleanUrl) return true;
  try {
    const parsed = new URL(cleanUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return true;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "aistudio.google.com" ||
      host === "makersuite.google.com" ||
      host.endsWith(".corp.google.com")
    ) {
      return true;
    }
  } catch (e) {
    return true;
  }
  return false;
}

export function addUrl(rawUrl: string): boolean {
  const clean = rawUrl.trim().replace(/\/+$/, "");
  if (isDisallowedKeepAliveHost(clean)) return false;

  const myService = process.env.K_SERVICE || "";
  const isPre = myService.includes("ais-pre") || (process.env.APP_URL && process.env.APP_URL.includes("ais-pre"));
  if (isPre && clean.includes("ais-dev-")) return false;
  if (!isPre && clean.includes("ais-pre-")) return false;

  // Prefer https:// over http:// for the same host
  if (clean.startsWith("http://")) {
    const httpsEquivalent = clean.replace(/^http:\/\//, "https://");
    if (knownPublicUrls.has(httpsEquivalent)) return false;
  } else if (clean.startsWith("https://")) {
    const httpEquivalent = clean.replace(/^https:\/\//, "http://");
    knownPublicUrls.delete(httpEquivalent);
  }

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
        if (addUrl(u) && !capturedPublicUrl) {
          capturedPublicUrl = u;
        }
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
  if (isDisallowedKeepAliveHost(clean)) return;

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
  if (incomingCookie && typeof incomingCookie === "string" && isValidCookieHeader(incomingCookie) && incomingCookie !== savedProxyCookie) {
    savedProxyCookie = incomingCookie.trim();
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
    const localTargets = [`http://127.0.0.1:${port}/api/health`];
    const nginxPort = process.env.NGINX_PORT;
    if (nginxPort && String(nginxPort) !== String(port)) {
      localTargets.push(`http://127.0.0.1:${nginxPort}/api/health`);
    }
    for (const localUrl of localTargets) {
      try {
        await (globalThis as any).fetch(localUrl, {
          headers: { "User-Agent": "AI-Studio-247-LocalKeepalive" },
          signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined
        });
      } catch (e) {}
    }

    const myService = process.env.K_SERVICE || "";
    const isPre = myService.includes("ais-pre") || (process.env.APP_URL && process.env.APP_URL.includes("ais-pre"));

    const urls = Array.from(knownPublicUrls);
    for (const targetUrl of urls) {
      if (targetUrl) {
        if (!isPre && targetUrl.includes("ais-pre")) continue;
        if (isPre && targetUrl.includes("ais-dev")) continue;
        if (isDisallowedKeepAliveHost(targetUrl)) continue;
        if (targetUrl.startsWith("http://") && knownPublicUrls.has(targetUrl.replace(/^http:\/\//, "https://"))) {
          continue;
        }
        const pingUrl = targetUrl.endsWith("/") ? `${targetUrl}api/health` : `${targetUrl}/api/health`;
        try {
          const headers: Record<string, string> = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive"
          };
          if (savedProxyCookie && isValidCookieHeader(savedProxyCookie)) {
            headers["Cookie"] = savedProxyCookie;
          }
          await (globalThis as any).fetch(pingUrl, {
            method: "GET",
            headers,
            redirect: "manual",
            signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(4500) : undefined
          });
        } catch (err: any) {}
      }
    }
  }, 12000);
}
