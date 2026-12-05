export interface ParsedBotMakerCredentials {
  token: string;
  roomInput: string;
  matchedBy: "labeled_flexible" | "direct_unlabeled" | "fused_token_url";
}

export interface BotMakerParseOptions {
  allowDirectUnlabeledFormat?: boolean;
  allowLabeledFlexibleFormat?: boolean;
  allowFusedTokenUrlFormat?: boolean;
}

export interface BotMakerConfigData {
  welcomeMessageEnabled: boolean;
  welcomeMessage: string;
  successMessage: string;
  failMessage: string;
  alreadyCreatedMessage: string;
  duplicateTokenMessage: string;
  roomAlreadyHasBotMessage: string;
  processingMessage: string;
  processingMessageEnabled: boolean;
  commandsDmEnabled: boolean;
  allowDirectUnlabeledFormat: boolean;
  allowLabeledFlexibleFormat: boolean;
  allowFusedTokenUrlFormat: boolean;
  enforceOneBotPerUser: boolean;
  autoStartCreatedBot: boolean;
  updatedAt?: string;
}

export function cleanParsedCredentialValue(val: string): string {
  if (!val) return "";
  return String(val)
    .replace(/<#([0-9a-fA-F]{6})>/g, "")
    .replace(/[\u200B-\u200F\uFEFF]/g, "")
    .trim()
    .replace(/^[/|;,•\-–]+|[/|;,•]+$/g, "")
    .replace(/\s+[-–]+$/g, "")
    .trim()
    .replace(/^[(\[{"'`«<]+|[)\]}"'`»>]+$/g, "")
    .trim();
}

export function isTemplatePlaceholderValue(val: string): boolean {
  if (!val) return true;
  const v = String(val).toLowerCase().trim();
  return (
    v.includes("توڪن البوت") ||
    v.includes("توكن البوت") ||
    v.includes("توكن بوت") ||
    v.includes("يوضع هنا") ||
    v.includes("رابط الغُرفة") ||
    v.includes("رابط الغرفة") ||
    v.includes("الغُرفة أو id") ||
    v.includes("الغرفة أو id") ||
    v.includes("يوضع رابط") ||
    v === "token" ||
    v === "id" ||
    v === "url" ||
    v === "id/url" ||
    v === "..." ||
    v === "...."
  );
}

function isConversationalFillerValue(val: string, hasExplicitSep: boolean): boolean {
  if (!val) return true;
  if (hasExplicitSep) return false;
  const s = String(val).trim();
  if (/[a-zA-Z0-9]/.test(s)) return false;
  return true;
}

function extractFirstCredentialLine(sliceText: string): string {
  if (!sliceText) return "";
  const rawLines = String(sliceText).split("\n");
  for (const rawLine of rawLines) {
    const cleanedLine = cleanParsedCredentialValue(rawLine);
    if (!cleanedLine) continue;
    const parts = cleanedLine.split(/\s+/);
    if (
      parts.length > 1 &&
      /^[a-zA-Z0-9_.:/?=&%-]{6,}$/.test(parts[0]) &&
      /[\u0600-\u06FF()]/.test(parts.slice(1).join(" "))
    ) {
      return cleanParsedCredentialValue(parts[0]);
    }
    return cleanedLine;
  }
  return "";
}

export function isHighriseRoomUrlCandidate(urlStr: string): boolean {
  if (!urlStr) return false;
  const u = String(urlStr).trim().toLowerCase();
  if (!u) return false;
  if (u.includes("create.highrise.game")) return false;
  if (/(?:^|\/\/)(?:www\.)?high\.rs\//i.test(u)) return true;
  if (/(?:^|\/\/)(?:www\.)?highrise\.game\/(?:room|world|r\/)/i.test(u)) return true;
  if (/ownedRoomId=[a-f0-9]{24}/i.test(u) || /[?&]id=[a-f0-9]{24}/i.test(u) || /\/[a-f0-9]{24}(?:$|[/?#])/i.test(u)) return true;
  return false;
}

export function isExactRoomId24(val: string): boolean {
  if (!val) return false;
  return /^[a-fA-F0-9]{24}$/.test(String(val).trim());
}

function isPlausibleUnlabeledTokenPiece(val: string, roomCandidate: string): boolean {
  if (!val) return false;
  const s = cleanParsedCredentialValue(val);
  if (!s || isTemplatePlaceholderValue(s)) return false;
  if (roomCandidate && (s === roomCandidate || roomCandidate.includes(s))) return false;
  if (isHighriseRoomUrlCandidate(s) || /^https?:\/\//i.test(s) || isExactRoomId24(s)) return false;
  if (/\s/.test(s)) return false;
  return /^[a-zA-Z0-9_.\-+/=]{6,180}$/.test(s);
}

function extractDirectUnlabeledPair(
  cleaned: string,
  urlSpans: Array<{ start: number; end: number; value: string }>
): ParsedBotMakerCredentials | null {
  const roomUrlSpan = urlSpans.find(s => isHighriseRoomUrlCandidate(s.value));
  const standaloneRoomUrl = roomUrlSpan ? roomUrlSpan.value : "";

  const hex24Matches = cleaned.match(/(?<![a-fA-F0-9])[a-fA-F0-9]{24}(?![a-fA-F0-9])/g) || [];
  const standaloneRoomId = hex24Matches.find(h => !standaloneRoomUrl || standaloneRoomUrl.includes(h)) || "";
  const directRoomCandidate = standaloneRoomUrl || standaloneRoomId || "";

  const strongTokens = cleaned.match(/(?<![a-zA-Z0-9_/-])[a-zA-Z0-9_+=-]{32,160}(?![a-zA-Z0-9_/-]|:\/\/)/g) || [];
  const strongToken =
    strongTokens.find(
      t =>
        t !== directRoomCandidate &&
        !urlSpans.some(u => u.value.includes(t)) &&
        !isHighriseRoomUrlCandidate(t)
    ) || "";

  if (strongToken && directRoomCandidate) {
    return {
      token: strongToken,
      roomInput: directRoomCandidate,
      matchedBy: "direct_unlabeled"
    };
  }

  if (directRoomCandidate) {
    const rawParts = cleaned
      .split(/\n|[|;,]+|\s+&\s+|\s+\/\s+/)
      .map(p => cleanParsedCredentialValue(p))
      .filter(Boolean);

    const pieces: string[] = [];
    for (const p of rawParts) {
      if (isHighriseRoomUrlCandidate(p) || isExactRoomId24(p)) {
        pieces.push(p);
      } else {
        const subParts = p
          .split(/\s+/)
          .map(x => cleanParsedCredentialValue(x))
          .filter(Boolean);
        pieces.push(...subParts);
      }
    }

    const roomPart = pieces.find(p => isHighriseRoomUrlCandidate(p) || isExactRoomId24(p)) || directRoomCandidate;
    const tokenPart = pieces.find(p => isPlausibleUnlabeledTokenPiece(p, roomPart));
    if (roomPart && tokenPart) {
      return {
        token: tokenPart,
        roomInput: roomPart,
        matchedBy: "direct_unlabeled"
      };
    }
  }

  return null;
}

function splitFusedTokenAndUrl(text: string): { normalized: string; didSplit: boolean } {
  if (!text) return { normalized: text, didSplit: false };
  let out = String(text);

  // 1) <token><url> بدون مسافة (مثل: 6db02e...cc5https://high.rs/world?id=...)
  out = out.replace(
    /([a-zA-Z0-9_+=.\-]{16,180})(https?:\/\/)/gi,
    "$1\n$2"
  );
  // حالة <token>high.rs/... أو <token>highrise.game/... بدون https://
  out = out.replace(
    /([a-zA-Z0-9_+=.\-]{16,180}?)((?:www\.)?(?:high\.rs|highrise\.game)\/)/gi,
    "$1\n$2"
  );

  // 2) <url><token> بالعكس بدون مسافة (مثل: https://high.rs/world?...&invite_id=6b0c...82ea6db02e...cc5)
  out = out.replace(
    /((?:https?:\/\/|(?:www\.)?(?:high\.rs|highrise\.game)\/)[^\s"'<>()[\]]*?(?:(?:invite_id|ownedRoomId|roomId|room_id|world_id|id)=|\/)[a-fA-F0-9]{24})([a-zA-Z0-9_+=.\-]{20,180})(?=[\s\n"'<>()[\]]|$)/gi,
    "$1\n$2"
  );

  return { normalized: out, didSplit: out !== text };
}

export function parseBotMakerCredentialsClient(
  rawText: string,
  options: BotMakerParseOptions = {}
): ParsedBotMakerCredentials | null {
  if (!rawText || typeof rawText !== "string") return null;

  const allowLabeled = options.allowLabeledFlexibleFormat !== false;
  const allowDirect = options.allowDirectUnlabeledFormat !== false;
  const allowFused = options.allowFusedTokenUrlFormat !== false;

  const baseCleaned = rawText
    .replace(/<#([0-9a-fA-F]{6})>/g, " ")
    .replace(/[\u200B-\u200F\uFEFF]/g, "")
    .replace(/：/g, ":")
    .replace(/＝/g, "=")
    .replace(/\r\n|\r/g, "\n");

  const splitResult = allowFused
    ? splitFusedTokenAndUrl(baseCleaned)
    : { normalized: baseCleaned, didSplit: false };
  const cleaned = splitResult.normalized;
  const wasFusedSplit = splitResult.didSplit;

  const urlSpans: Array<{ start: number; end: number; value: string }> = [];
  const urlScanRe = /(?:https?:\/\/[^\s"'<>()[\]]+|(?:www\.)?(?:high\.rs|highrise\.game)\/[^\s"'<>()[\]]+)/gi;
  let uMatch: RegExpExecArray | null;
  while ((uMatch = urlScanRe.exec(cleaned)) !== null) {
    urlSpans.push({
      start: uMatch.index,
      end: uMatch.index + uMatch[0].length,
      value: cleanParsedCredentialValue(uMatch[0])
    });
  }
  const isInsideUrlSpan = (idx: number) => urlSpans.some(span => idx >= span.start && idx < span.end);

  let tokenVal = "";
  let roomVal = "";
  let validTokenLabel = false;
  let validRoomLabel = false;

  if (allowLabeled) {
    const tokenKeyPattern = "(?:bot[\\s_-]*token|api[\\s_-]*token|tokens?|tok|التوكن|توكن(?:\\s*البوت|\\s*بوت)?|توكين(?:\\s*البوت|\\s*بوت)?|الرمز)";
    const roomKeyPattern = "(?:id\\s*\\/\\s*url|url\\s*\\/\\s*id|id\\s*\\/\\s*link|link\\s*\\/\\s*id|room[\\s_-]*id|room[\\s_-]*url|room[\\s_-]*link|room|urls?|links?|ids?|ايدي(?:\\s*الغرفة|\\s*غرفة)?|الايدي|معرف(?:\\s*الغرفة|\\s*غرفة)?|المعرف|رابط(?:\\s*الغرفة|\\s*غرفة)?|الرابط|غرفة)";

    const combinedRe = new RegExp(
      `(?:(${tokenKeyPattern})|(${roomKeyPattern}))(?:\\s*([:=]|[-–]+>?|=>?|\\|)\\s*|(?=[\\s\\n/|;,]|$))`,
      "gi"
    );

    const anchors: Array<{ kind: "token" | "room"; matchStart: number; contentStart: number; hasExplicitSep: boolean }> = [];
    let m: RegExpExecArray | null;
    while ((m = combinedRe.exec(cleaned)) !== null) {
      const matchStart = m.index;
      const matchEnd = matchStart + m[0].length;
      if (isInsideUrlSpan(matchStart)) continue;

      const charBefore = matchStart === 0 ? "\n" : cleaned[matchStart - 1];
      if (/[a-zA-Z0-9_.?&=\\/\u0600-\u06FF]/.test(charBefore)) {
        const prevIsSlashAfterSpace = charBefore === "/" && (matchStart < 2 || /\s/.test(cleaned[matchStart - 2]));
        if (!prevIsSlashAfterSpace) continue;
      }

      const hasExplicitSep = Boolean(m[3]);
      const charAfter = cleaned[matchEnd];
      if (!hasExplicitSep && charAfter !== undefined && !/[\s\n/|;,]/.test(charAfter)) {
        continue;
      }

      anchors.push({
        kind: m[1] ? "token" : "room",
        matchStart,
        contentStart: matchEnd,
        hasExplicitSep
      });
    }

    for (let i = 0; i < anchors.length; i++) {
      const cur = anchors[i];
      const nextStart = i + 1 < anchors.length ? anchors[i + 1].matchStart : cleaned.length;
      const slice = cleaned.slice(cur.contentStart, nextStart);
      const extracted = extractFirstCredentialLine(slice);

      if (!extracted || isTemplatePlaceholderValue(extracted)) continue;
      if (isConversationalFillerValue(extracted, cur.hasExplicitSep)) continue;

      if (cur.kind === "token") {
        validTokenLabel = true;
        tokenVal = extracted;
      } else {
        validRoomLabel = true;
        roomVal = extracted;
      }
    }
  }

  if (validTokenLabel && validRoomLabel && (tokenVal || roomVal)) {
    return {
      token: isTemplatePlaceholderValue(tokenVal) ? "" : tokenVal,
      roomInput: isTemplatePlaceholderValue(roomVal) ? "" : roomVal,
      matchedBy: "labeled_flexible"
    };
  }

  if (allowDirect || (allowFused && wasFusedSplit)) {
    const directPair = extractDirectUnlabeledPair(cleaned, urlSpans);
    if (directPair) {
      return wasFusedSplit
        ? { ...directPair, matchedBy: "fused_token_url" }
        : directPair;
    }

    const roomUrlSpan = urlSpans.find(s => isHighriseRoomUrlCandidate(s.value));
    const standaloneRoomUrl = roomUrlSpan ? roomUrlSpan.value : "";
    const standaloneRoomHex = (cleaned.match(/(?<![a-fA-F0-9])[a-fA-F0-9]{24}(?![a-fA-F0-9])/g) || [])[0] || "";
    const standaloneRoomCandidate = standaloneRoomUrl || standaloneRoomHex;
    const tokenCandidates = cleaned.match(/(?<![a-zA-Z0-9_/-])[a-zA-Z0-9_+=-]{32,160}(?![a-zA-Z0-9_/-]|:\/\/)/g) || [];
    const standaloneTokenCandidate =
      tokenCandidates.find(c => c !== standaloneRoomCandidate && !urlSpans.some(u => u.value.includes(c))) || "";

    if (!tokenVal && standaloneTokenCandidate && validRoomLabel && roomVal) {
      return {
        token: standaloneTokenCandidate,
        roomInput: roomVal,
        matchedBy: wasFusedSplit ? "fused_token_url" : "direct_unlabeled"
      };
    }
    if (!roomVal && standaloneRoomCandidate && validTokenLabel && tokenVal) {
      return {
        token: tokenVal,
        roomInput: standaloneRoomCandidate,
        matchedBy: wasFusedSplit ? "fused_token_url" : "direct_unlabeled"
      };
    }
  }

  return null;
}

export interface HighriseColorSegment {
  text: string;
  color: string;
}

export function parseHighriseColorSegments(text: string): HighriseColorSegment[] {
  const input = String(text || "");
  const parts = input.split(/(<#[0-9a-fA-F]{6}>)/g);
  const result: HighriseColorSegment[] = [];
  let activeColor = "#FFFFFF";
  for (const part of parts) {
    if (!part) continue;
    const hexMatch = part.match(/^<#([0-9a-fA-F]{6})>$/);
    if (hexMatch) {
      activeColor = `#${hexMatch[1]}`;
    } else {
      result.push({ text: part, color: activeColor });
    }
  }
  return result;
}
