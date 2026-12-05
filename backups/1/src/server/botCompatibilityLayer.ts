/**
 * Bulletproof Compatibility Layer for Highrise Bots
 * Wraps highrise-js-sdk with resilient WebSocket keepalive, auto-reconnection backoff,
 * multilogin stabilization, and clean socket lifecycle management.
 */

export const BOT_COMPATIBILITY_LAYER = `// --- BEGIN AUTO-INJECTED BULLETPROOF COMPATIBILITY LAYER ---
// This layer ensures high stability, clean reconnection backoff, safe socket lifecycle, and event bridging.
(function() {
  if (!process.__errorHandlersAttached) {
    process.__errorHandlersAttached = true;
    process.on("uncaughtException", (err) => {
      console.error("⚠️ [Bot Process Uncaught Exception]:", err && err.message ? err.message : err);
    });
    process.on("unhandledRejection", (reason) => {
      console.error("⚠️ [Bot Process Unhandled Rejection]:", reason);
    });
  }

  // Safe Closed WebSocket Mock to completely prevent "Cannot read properties of null (reading readyState)"
  const CLOSED_WS_MOCK = {
    readyState: 3, // WebSocket.CLOSED
    OPEN: 1,
    CLOSED: 3,
    CLOSING: 2,
    CONNECTING: 0,
    send: (data, cb) => { if (typeof cb === "function") cb(new Error("Socket is closed")); },
    ping: () => {},
    close: () => {},
    terminate: () => {},
    on: () => {},
    off: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    removeAllListeners: () => {}
  };

  const Module = require("module");
  const originalRequire = Module.prototype.require;

  Module.prototype.require = function(request) {
    if (request === "highrise-js-sdk" || request === "highrise.sdk") {
      const sdk = originalRequire.apply(this, ["highrise-js-sdk"]);
      const RealHighrise = sdk.Highrise;

      // Neutralize base SDK unmanaged recursive sendKeepalive setTimeout
      if (RealHighrise && RealHighrise.prototype) {
        RealHighrise.prototype.sendKeepalive = function() {
          // Handled exclusively and cleanly by WrappedHighrise single-loop
        };
      }

      const GatewayIntentBits = sdk.GatewayIntentBits || {
        Ready: "ready",
        Messages: "messages",
        DirectMessages: "directMessageCreate",
        Joins: "playerJoin",
        Leaves: "playerLeave",
        Emotes: "emoteCreate",
        Reactions: "reactionCreate",
        Tips: "tipReactionCreate",
        Movements: "trackPlayerMovement",
        VoiceChat: "voiceChatCreate"
      };

      const ALL_EVENTS = [
        "ready",
        "messages",
        "directMessageCreate",
        "playerJoin",
        "playerLeave",
        "emoteCreate",
        "reactionCreate",
        "tipReactionCreate",
        "trackPlayerMovement",
        "voiceChatCreate"
      ];

      // Wrap Highrise
      class WrappedHighrise extends RealHighrise {
        constructor(options = {}) {
          const opts = { ...options, events: ALL_EVENTS };
          super(opts);
          this.ws = CLOSED_WS_MOCK;
          this.outfit = this.outfit || {};
          this.lastMessageTime = Date.now();
          this.unacknowledgedKeepalives = 0;
          this.keepaliveInterval = null;
          this.deadSocketWatchdog = null;
          this.reconnectTimeout = null;
          this.reconnectAttempts = 0;
          this.isReconnecting = false;
          this.isUserShutdown = false;

          // Event bridging: mirror underlying SDK events to aliases without duplicate listeners
          this.on("chatMessageCreate", (user, message) => {
            this.emit("chatCreate", user, message);
          });
          this.on("whisperMessageCreate", (user, message) => {
            this.emit("whisperCreate", user, message);
          });
          this.on("trackPlayerMovement", (user, destination) => {
            this.emit("playerMove", user, destination);
          });

          // Polyfills for Message and Whisper methods
          this.message = {
            send: async (msg, isEssential = false) => {
              if (!msg) return;
              try {
                return await this.sendMessage({ message: typeof msg === "string" ? msg : String(msg) });
              } catch (e) {
                console.error("Error sending message via WrappedHighrise:", e);
              }
            }
          };

          this.whisper = {
            send: async (userId, msg) => {
              if (!msg || !userId) return;
              try {
                return await this.sendMessage({ message: typeof msg === "string" ? msg : String(msg), receiver: userId, whisper: true });
              } catch (e) {
                console.error("Error sending whisper via WrappedHighrise:", e);
              }
            }
          };

          // Polyfills for Room / Player method cross-compatibility
          this.room = this.room || {};
          if (!this.room.emote) {
            this.room.emote = (userId, emoteId) => {
              if (this.player && this.player.emote) return this.player.emote(userId, emoteId);
              return Promise.resolve(false);
            };
          }
          if (!this.room.teleport) {
            this.room.teleport = (userId, x, y, z, facing) => {
              if (this.player && this.player.teleport) return this.player.teleport(userId, x, y, z, facing);
              return Promise.resolve(false);
            };
          }
          if (!this.room.voice) {
            this.room.voice = {
              changeStatus: () => Promise.resolve(false)
            };
          }

          // Outbound Rate-Limiter Queue (prevents Highrise 429 & 1008 disconnects when multiple bots or 100 players exist)
          this.outboundQueue = [];
          this.isProcessingQueue = false;

          if (this.player) {
            const rawEmote = this.player.emote ? this.player.emote.bind(this.player) : null;
            this.player.emote = (targetUserId, emoteId) => {
              if (!targetUserId || !emoteId) return Promise.resolve(false);
              return new Promise((resolve) => {
                this.enqueueOutboundAction(async () => {
                  try {
                    if (rawEmote) {
                      await rawEmote(targetUserId, emoteId);
                    } else if (this.ws && this.ws.readyState === 1) {
                      this.ws.send(JSON.stringify({
                        _type: "EmoteRequest",
                        target_user_id: targetUserId,
                        emote_id: emoteId,
                        rid: null
                      }));
                    }
                  } catch (e) {}
                  resolve(true);
                }, false);
              });
            };

            const rawTeleport = this.player.teleport ? this.player.teleport.bind(this.player) : null;
            this.player.teleport = (userId, x, y, z, facing = "FrontRight") => {
              if (!userId) return Promise.resolve(false);
              return new Promise((resolve) => {
                this.enqueueOutboundAction(async () => {
                  try {
                    if (rawTeleport) {
                      await rawTeleport(userId, x, y, z, facing);
                    } else if (this.ws && this.ws.readyState === 1) {
                      this.ws.send(JSON.stringify({
                        _type: "TeleportRequest",
                        user_id: userId,
                        x: parseFloat(x),
                        y: parseFloat(y),
                        z: parseFloat(z),
                        facing: facing || "FrontRight",
                        rid: null
                      }));
                    }
                  } catch (e) {}
                  resolve(true);
                }, true);
              });
            };
          }

          if (process && typeof process.on === "function" && !this.ipcListenerBound) {
            this.ipcListenerBound = true;
            process.on("message", (ipcMsg) => {
              if (ipcMsg && (ipcMsg.type === "force_reconnect" || ipcMsg.type === "claim_session")) {
                console.log("⚡ [استعادة السيطرة المباشرة] تم استلام أمر إداري لاستعادة السيطرة على جلسة البوت فوراً من لوحة التحكم!");
                if (this.reconnectTimeout) {
                  clearTimeout(this.reconnectTimeout);
                  this.reconnectTimeout = null;
                }
                this.reconnectAttempts = 0;
                this.isUserShutdown = false;
                this.lastErrorWasMultilogin = false;
                this.login(this.token, this.roomId);
              }
            });
          }
        }

        enqueueOutboundAction(actionFn, isHighPriority = false) {
          if (!this.outboundQueue) this.outboundQueue = [];
          if (isHighPriority) {
            this.outboundQueue.unshift(actionFn);
          } else {
            if (this.outboundQueue.length > 80) {
              this.outboundQueue.splice(30, 20);
            }
            this.outboundQueue.push(actionFn);
          }
          this.processOutboundQueue();
        }

        processOutboundQueue() {
          if (this.isProcessingQueue) return;
          this.isProcessingQueue = true;
          const runNext = async () => {
            if (!this.outboundQueue || this.outboundQueue.length === 0) {
              this.isProcessingQueue = false;
              return;
            }
            const nextAction = this.outboundQueue.shift();
            if (typeof nextAction === "function") {
              try {
                await nextAction();
              } catch (e) {}
            }
            // 110ms spacing between outbound packets = max ~9 calls/sec (safely within Highrise's 10-15 limit)
            setTimeout(runNext, 110);
          };
          runNext();
        }

        async sendMessage(options = {}) {
          if (!options || !options.message) return;
          const rawStr = typeof options.message === "string" ? options.message : String(options.message);
          const msgStr = (typeof globalThis.formatBotResponse === "function")
            ? globalThis.formatBotResponse(rawStr)
            : rawStr;

          const chunks = [];
          if (msgStr.length <= 250) {
            chunks.push(msgStr);
          } else {
            let cur = msgStr;
            while (cur.length > 250) {
              let splitIdx = cur.lastIndexOf(" ", 250);
              if (splitIdx < 150) splitIdx = 250;
              chunks.push(cur.substring(0, splitIdx).trim());
              cur = cur.substring(splitIdx).trim();
            }
            if (cur.length > 0) chunks.push(cur);
          }

          let lastRes = null;
          for (const chunk of chunks) {
            if (!chunk) continue;
            try {
              let sent = false;
              if (options.whisper && options.receiver) {
                if (typeof super.sendMessage === "function") {
                  try {
                    lastRes = super.sendMessage({ message: chunk, receiver: options.receiver, whisper: true });
                    sent = true;
                  } catch (e) {}
                }
                if (!sent && this.ws && this.ws.readyState === 1) {
                  try {
                    this.ws.send(JSON.stringify({
                      _type: "ChatRequest",
                      message: chunk,
                      whisper_target_id: options.receiver,
                      rid: null
                    }));
                    sent = true;
                  } catch (e) {}
                }
              } else {
                if (typeof super.sendMessage === "function") {
                  try {
                    lastRes = super.sendMessage({ message: chunk });
                    sent = true;
                  } catch (e) {}
                }
                if (!sent && this.ws && this.ws.readyState === 1) {
                  try {
                    this.ws.send(JSON.stringify({
                      _type: "ChatRequest",
                      message: chunk,
                      rid: null
                    }));
                    sent = true;
                  } catch (e) {}
                }
              }
            } catch (err) {
              console.error("Error in WrappedHighrise.sendMessage chunk:", err);
            }
            if (chunks.length > 1) {
              await new Promise(r => setTimeout(r, 200));
            }
          }
          return lastRes;
        }

        sendKeepalive() {
          if (this.ws && this.ws.readyState === 1) {
            try {
              this.unacknowledgedKeepalives = (this.unacknowledgedKeepalives || 0) + 1;
              this.ws.send(JSON.stringify({ _type: "KeepaliveRequest", rid: null }));
            } catch (e) {}
          }
        }

        startKeepaliveLoop() {
          if (this.keepaliveInterval) {
            clearInterval(this.keepaliveInterval);
            this.keepaliveInterval = null;
          }
          this.unacknowledgedKeepalives = 0;
          this.sendKeepalive();
          this.keepaliveInterval = setInterval(() => {
            this.sendKeepalive();
          }, 15000); // Standard Highrise JSON Keepalive pulse (every 15s)
        }

        startDeadSocketWatchdog() {
          if (this.deadSocketWatchdog) {
            clearInterval(this.deadSocketWatchdog);
            this.deadSocketWatchdog = null;
          }
          this.deadSocketWatchdog = setInterval(() => {
            if (this.isUserShutdown) return;
            const now = Date.now();
            const elapsed = now - (this.lastMessageTime || now);

            // 1. If socket is explicitly in CLOSED (3) or CLOSING (2) state and no reconnect is scheduled, trigger reconnect
            if (!this.ws || (this.ws.readyState !== 1 && this.ws.readyState !== 0)) {
              if (!this.reconnectTimeout) {
                console.warn("⚠️ [مراقبة الاتصال] تم رصد إغلاق القناة دون جدولة، جاري إعادة التفعيل تلقائياً...");
                this.scheduleReconnect("watchdog_closed_socket");
              }
              return;
            }

            // 2. High stability: Only trigger reconnect if there is true half-open zombie silence:
            // - Over 120 seconds (2 full minutes) of complete silence
            // - AND at least 5 consecutive keepalives unacknowledged
            if (this.ws && this.ws.readyState === 1 && elapsed > 120000 && (this.unacknowledgedKeepalives || 0) >= 5) {
              console.warn("⚠️ [مراقبة الاتصال المستمر - Heartbeat] لم يتم استلام أي استجابة من الخادم منذ (" + Math.round(elapsed / 1000) + "ث) و 5 نبضات متتالية دون رد. جاري تجديد الاتصال بهدوء...");
              this.scheduleReconnect("dead_socket_timeout");
            }
          }, 10000);
        }

        calculateExponentialDelay(attempt = 1, reason = "connection_lost") {
          // Rate limit 429: wait 8s to 15s
          if (reason.includes("rate_limit") || reason.includes("429")) {
            const exp = Math.min(attempt, 3);
            return Math.round(Math.min(8000 * Math.pow(1.2, exp - 1), 15000) + Math.floor(Math.random() * 1500));
          }

          // Multilogin: If Highrise reported duplicate token session, back off gracefully (20s - 35s)
          // to break ping-pong bouncing loops, while letting the session stabilize peacefully.
          if (reason.includes("multilogin") || reason.includes("standby")) {
            return 20000 + Math.floor(Math.random() * 15000); // 20-35 seconds
          }

          // Standard backoff: 1.5s base delay up to 6s max with slight jitter
          const base = 1500;
          const exp = Math.min(Math.max(attempt - 1, 0), 3);
          const rawDelay = base * Math.pow(1.2, exp);
          const cappedDelay = Math.min(rawDelay, 6000);
          const jitter = Math.floor(Math.random() * 500);
          return Math.round(cappedDelay + jitter);
        }

        scheduleReconnect(reason = "connection_lost") {
          if (this.isUserShutdown) return;
          if (this.reconnectTimeout) return;

          if (this.keepaliveInterval) {
            clearInterval(this.keepaliveInterval);
            this.keepaliveInterval = null;
          }
          if (this.deadSocketWatchdog) {
            clearInterval(this.deadSocketWatchdog);
            this.deadSocketWatchdog = null;
          }

          const attempts = (this.reconnectAttempts || 0) + 1;
          this.reconnectAttempts = attempts;
          const delay = this.calculateExponentialDelay(attempts, reason);

          const isMultilogin = reason.includes("multilogin");
          this.isStandby = isMultilogin;

          if (this.standbyHeartbeatInterval) {
            clearInterval(this.standbyHeartbeatInterval);
            this.standbyHeartbeatInterval = null;
          }

          if (process.send) {
            try {
              process.send({
                type: "heartbeat",
                connected: false,
                isBotReady: false,
                isStandby: isMultilogin,
                reconnectAttempts: attempts,
                reason,
                timestamp: Date.now()
              });
            } catch (e) {}
          }

          if (isMultilogin) {
            console.log("🛡️ [وضع الاستعداد السلمي - Standby] تم رصد جلسة نشطة أخرى متصلة بنفس التوكن. يدخل البوت في وضع الاستعداد (" + (delay / 1000).toFixed(0) + " ثانية) لمنع الخروج المتكرر ولضمان بقاء البوت متصلاً في الغرفة بأعلى كفاءة.");
            this.standbyHeartbeatInterval = setInterval(() => {
              if (!this.isStandby || this.isUserShutdown) {
                if (this.standbyHeartbeatInterval) clearInterval(this.standbyHeartbeatInterval);
                this.standbyHeartbeatInterval = null;
                return;
              }
              if (process.send) {
                try {
                  process.send({
                    type: "heartbeat",
                    connected: false,
                    isBotReady: false,
                    isStandby: true,
                    reconnectAttempts: this.reconnectAttempts || 0,
                    reason: "multilogin_standby_pulse",
                    timestamp: Date.now()
                  });
                } catch (e) {}
              }
            }, 8000);
          } else {
            console.log("🔄 [مراقبة الاتصال المستمر - Heartbeat] انقطع الاتصال (" + reason + "). جاري إعادة المحاولة (المحاولة " + attempts + ") بعد " + (delay / 1000).toFixed(1) + " ثانية عبر التراجع الذكي...");
          }

          // Safely terminate and cleanup old socket
          if (this.ws && this.ws !== CLOSED_WS_MOCK) {
            const oldWs = this.ws;
            this.ws = CLOSED_WS_MOCK;
            try {
              this.removeEventListeners();
              if (typeof oldWs.removeAllListeners === "function") {
                oldWs.removeAllListeners();
              }
              oldWs.onclose = null;
              oldWs.onerror = null;
              oldWs.onmessage = null;
              oldWs.onopen = null;
              if (typeof oldWs.terminate === "function") {
                oldWs.terminate();
              } else if (oldWs.readyState === 1 || oldWs.readyState === 0) {
                oldWs.close();
              }
            } catch (e) {}
          }

          this.reconnectTimeout = setTimeout(() => {
            this.reconnectTimeout = null;
            this.isStandby = false;
            if (this.standbyHeartbeatInterval) {
              clearInterval(this.standbyHeartbeatInterval);
              this.standbyHeartbeatInterval = null;
            }
            if (!this.isUserShutdown && this.token && this.roomId) {
              try {
                console.log("⚡ [مراقبة الاتصال المستمر] بدء تنفيذ محاولة الاتصال رقم " + attempts + " الآن...");
                this.login(this.token, this.roomId);
              } catch (err) {
                console.error("❌ [Highrise WebSocket Login Exception]:", err);
                this.scheduleReconnect("login_exception");
              }
            }
          }, delay);
        }

        removeEventListeners() {
          if (!this.ws || this.ws === CLOSED_WS_MOCK) return;
          try {
            if (typeof this.ws.removeAllListeners === "function") {
              this.ws.removeAllListeners();
            }
          } catch (e) {}
        }

        addEventListeners() {
          if (!this.ws || this.ws === CLOSED_WS_MOCK) return;

          if (this.handshakeTimeout) {
            clearTimeout(this.handshakeTimeout);
            this.handshakeTimeout = null;
          }

          this.ws.addEventListener("open", () => {
            if (this.handshakeTimeout) {
              clearTimeout(this.handshakeTimeout);
              this.handshakeTimeout = null;
            }
            this.lastMessageTime = Date.now();
            this.unacknowledgedKeepalives = 0;
            console.log("✅ [Highrise WebSocket] Connected successfully to room: " + this.roomId + " (Heartbeat Active 🟢)");
            this.startKeepaliveLoop();
            this.startDeadSocketWatchdog();
          });

          this.ws.addEventListener("message", (event) => {
            this.lastMessageTime = Date.now();
            this.unacknowledgedKeepalives = 0;

            // Intercept Highrise protocol error payloads BEFORE resetting reconnectAttempts
            let isProtocolError = false;
            try {
              if (event && event.data) {
                const parsed = typeof event.data === "string" ? JSON.parse(event.data) : null;
                if (parsed && parsed._type === "Error") {
                  isProtocolError = true;
                  const errMsg = parsed.message || "Unknown protocol error";
                  if (
                    errMsg.includes("Cannot moderate moderators") ||
                    errMsg.includes("designer rights") ||
                    errMsg.includes("Forbidden") ||
                    errMsg.includes("Cannot teleport") ||
                    errMsg.includes("not in the room") ||
                    errMsg.includes("not in room")
                  ) {
                    console.warn("ℹ️ [Highrise Notice] Room action restriction: " + errMsg);
                    return;
                  }

                  console.error("❌ [Highrise API Protocol Error]: " + errMsg);
                  if (errMsg.includes("Multilogin")) {
                    this.lastErrorWasMultilogin = true;
                    this.scheduleReconnect("multilogin_retry");
                    return;
                  } else if (
                    errMsg.includes("API token not found") ||
                    errMsg.includes("Invalid API token") ||
                    errMsg.includes("Invalid token") ||
                    errMsg.includes("Authentication failed") ||
                    errMsg.includes("Room not found") ||
                    errMsg.includes("Cannot find room") ||
                    errMsg.includes("Invalid room id") ||
                    errMsg.includes("not a valid ObjectId")
                  ) {
                    this.isUserShutdown = true;
                    if (this.keepaliveInterval) {
                      clearInterval(this.keepaliveInterval);
                      this.keepaliveInterval = null;
                    }
                    if (this.deadSocketWatchdog) {
                      clearInterval(this.deadSocketWatchdog);
                      this.deadSocketWatchdog = null;
                    }
                    if (this.reconnectTimeout) {
                      clearTimeout(this.reconnectTimeout);
                      this.reconnectTimeout = null;
                    }
                    if (process.send) {
                      try {
                        process.send({
                          type: "status_update",
                          payload: {
                            status: "Error",
                            authError: true,
                            errorDetails: "خطأ مصادقة من Highrise: " + errMsg + " (يرجى التحقق من صلاحية توكن البوت أو معرف الغرفة)"
                          }
                        });
                      } catch (e) {}
                    }
                    return;
                  }
                }
              }
            } catch (e) {}

            if (!isProtocolError) {
              if (this.reconnectAttempts > 0) {
                console.log("✨ [مراقبة الاتصال المستمر] تم تأكيد واستقرار الاتصال بالغرفة بنجاح! تم تصفير عداد المحاولات (Heartbeat OK 🟢).");
                this.reconnectAttempts = 0;
              }
            }

            // Pass to base SDK message handler
            this.handleMessage(event);
          });

          this.ws.addEventListener("close", (event) => {
            if (this.handshakeTimeout) {
              clearTimeout(this.handshakeTimeout);
              this.handshakeTimeout = null;
            }
            const code = event ? event.code : "unknown";
            console.log("⚠️ [Highrise WebSocket] Closed connection (code: " + code + ")...");
            try {
              this.emit("close", event);
            } catch (e) {}
            if (!this.isUserShutdown) {
              const isMultilogin = !!this.lastErrorWasMultilogin;
              const reason = isMultilogin ? "multilogin_standby" : ("socket_closed_code_" + code);
              this.lastErrorWasMultilogin = false;
              this.scheduleReconnect(reason);
            }
          });

          this.ws.addEventListener("error", (event) => {
            const errCode = event && event.error && event.error.code ? event.error.code : "";
            const errMsg = event && event.message ? event.message : (event && event.error ? event.error.message : "");
            console.error("⚠️ [Highrise WebSocket] Error:", errCode || errMsg || "socket_error");
            try {
              this.emit("error", event);
            } catch (e) {}
          });
        }

        handleError(event) {
          // Prevent unhandled error event crashes
          try {
            this.emit("error", event);
          } catch (e) {}
        }

        close(event) {
          const code = event ? event.code : "unknown";
          console.log("⚠️ [Highrise WebSocket close] Code: " + code);
        }

        login(token, roomId) {
          this.token = token || this.token;
          this.roomId = roomId || this.roomId;
          this.isUserShutdown = false;
          this.isStandby = false;

          if (this.standbyHeartbeatInterval) {
            clearInterval(this.standbyHeartbeatInterval);
            this.standbyHeartbeatInterval = null;
          }

          if (this.keepaliveInterval) {
            clearInterval(this.keepaliveInterval);
            this.keepaliveInterval = null;
          }
          if (this.deadSocketWatchdog) {
            clearInterval(this.deadSocketWatchdog);
            this.deadSocketWatchdog = null;
          }
          if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
          }
          if (this.handshakeTimeout) {
            clearTimeout(this.handshakeTimeout);
            this.handshakeTimeout = null;
          }

          if (this.ws && this.ws !== CLOSED_WS_MOCK) {
            const oldWs = this.ws;
            this.ws = CLOSED_WS_MOCK;
            try {
              if (typeof oldWs.removeAllListeners === "function") {
                oldWs.removeAllListeners();
              }
              oldWs.onclose = null;
              oldWs.onerror = null;
              oldWs.onmessage = null;
              oldWs.onopen = null;
              if (typeof oldWs.terminate === "function") {
                oldWs.terminate();
              } else if (oldWs.readyState === 1 || oldWs.readyState === 0) {
                oldWs.close();
              }
            } catch (e) {}
          }

          super.login(this.token, this.roomId);

          this.handshakeTimeout = setTimeout(() => {
            if (this.ws && (this.ws.readyState === 0 || this.ws === CLOSED_WS_MOCK)) {
              console.warn("⚠️ [مراقبة الاتصال] تجمد طلب الاتصال الأولي (Handshake Timeout 15s). جاري إعادة المحاولة الفورية...");
              try {
                if (typeof this.ws.terminate === "function") {
                  this.ws.terminate();
                } else if (typeof this.ws.close === "function") {
                  this.ws.close();
                }
              } catch (e) {}
              this.scheduleReconnect("handshake_timeout");
            }
          }, 15000);
        }
      }

      return {
        ...sdk,
        Highrise: WrappedHighrise,
        GatewayIntentBits
      };
    }
    return originalRequire.apply(this, arguments);
  };
})();
// --- END AUTO-INJECTED BULLETPROOF COMPATIBILITY LAYER ---

`;
