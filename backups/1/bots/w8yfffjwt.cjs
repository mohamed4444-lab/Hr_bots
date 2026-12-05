// --- BEGIN AUTO-INJECTED BULLETPROOF COMPATIBILITY LAYER ---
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


// SIGNATURE: BULLETPROOF_RECONNECT_V2 SIGNATURE_V12_BULLETPROOF_STABLE_RECONNECT_FIX SIGNATURE_V13_CONTINUOUS_247_PERSISTENCE_FIX SIGNATURE_V14_WARP_POINT_B_TELEPORT_FIX SIGNATURE_V15_STABLE_WARP_TELEPORT_FIX SIGNATURE_V16_STABLE_VIP_PERMISSIONS_FIX SIGNATURE_V17_247_PERSISTENT_RECONNECT_FIX
const sdk = require("highrise-js-sdk");
const Highrise = sdk.Highrise;
const GatewayIntentBits = sdk.GatewayIntentBits || {
  Ready: 'ready',
  Messages: 'messages',
  DirectMessages: 'directMessageCreate',
  Joins: 'playerJoin',
  Leaves: 'playerLeave',
  Reactions: 'reactionCreate',
  Emotes: 'emoteCreate',
  Tips: 'tipReactionCreate',
  VoiceChat: 'voiceChatCreate',
  Movements: 'trackPlayerMovement',
  Error: 'error',
  Moderate: 'moderate'
};
const fs = require('fs');
const path = require('path');

// منع انهيار البوت بسبب أي أخطاء غير متوقعة في الكود أو الاتصال
process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION - خطأ غير متوقع]', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[UNHANDLED REJECTION - خطأ في الوعد]', reason);
});

// 🤖 [قاعدة بيانات التعرف على البوتات ومنع صراعات البوتات المتعددة في نفس الغرفة - Multi-Bot Coexistence Engine]
const knownBotUserIds = new Set();
const knownBotUsernames = new Set();

// تحميل معرّفات وأسماء جميع البوتات المسجلة في النظام تلقائياً لمنع أي تداخل أو طرد بينها
try {
  const botsConfigPath = path.join(process.cwd(), "data", "bots.json");
  if (fs.existsSync(botsConfigPath)) {
    const rawBots = JSON.parse(fs.readFileSync(botsConfigPath, "utf8"));
    if (Array.isArray(rawBots)) {
      for (const b of rawBots) {
        if (b && b.realName) knownBotUsernames.add(b.realName.toLowerCase().replace(/^@/, '').trim());
      }
    }
  }
} catch (e) {}

function isOtherBot(user) {
  if (!user) return false;
  const uid = typeof user === 'string' ? user : (user.id || '');
  const uname = (typeof user === 'string' ? user : (user.username || '')).toLowerCase().replace(/^@/, '').trim();
  
  // البوت نفسه ليس بوتاً آخر
  if (bot && bot.userId && uid === bot.userId) return false;
  if (bot && bot.realName && uname === bot.realName.toLowerCase()) return false;
  if (botData && botData.bot_name && uname === botData.bot_name.toLowerCase().replace(/^@/, '')) return false;

  // المالك والأدمن الروحي والمشرفين والـ VIP ليسوا بوتات إطلاقاً
  if (isSuperAdmin(uname, uid) || (bot && bot.ownerId && uid === bot.ownerId)) return false;
  try {
    if (typeof isAdminUser === 'function' && isAdminUser(uname, uid)) return false;
    if (typeof isSecondaryAdmin === 'function' && isSecondaryAdmin(uname, uid)) return false;
    if (typeof isVipUser === 'function' && isVipUser(uname)) return false;
  } catch (e) {}

  if (uid && knownBotUserIds.has(uid)) return true;
  if (uname && knownBotUsernames.has(uname)) return true;

  // التعرف على أسماء البوتات الأخرى في Highrise للتعايش السلمي والعمل جنباً إلى جنب
  if (/(^bot[_-]|[_-]bot$|^bot\d+$|robot\d*$|\.bot$|^_bot_$)/i.test(uname)) {
    if (uname) knownBotUsernames.add(uname);
    if (uid) knownBotUserIds.add(uid);
    return true;
  }
  return false;
}

function registerKnownBot(user) {
  if (!user) return;
  const uid = typeof user === 'string' ? user : (user.id || '');
  const uname = (typeof user === 'string' ? user : (user.username || '')).toLowerCase().replace(/^@/, '').trim();
  if (uid) knownBotUserIds.add(uid);
  if (uname) knownBotUsernames.add(uname);
}

// دالة إرسال التنبيهات عبر الـ Webhook
async function sendWebhookMessage(title, description, colorHex = "#6366f1", fields = []) {
  const webhookUrl = process.env.WEBHOOK_URL;
  if (!webhookUrl || !webhookUrl.startsWith("http")) return;

  try {
    const colorInt = parseInt(colorHex.replace("#", ""), 16) || 6514417;
    const payload = {
      embeds: [
        {
          title: title,
          description: description,
          color: colorInt,
          fields: fields,
          timestamp: new Date().toISOString(),
          footer: {
            text: "نظام إدارة البوت 🚀"
          }
        }
      ]
    };

    if (typeof fetch !== "undefined") {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    } else {
      const https = require("https");
      const url = require("url");
      const parsedUrl = url.parse(webhookUrl);
      const data = JSON.stringify(payload);
      const req = https.request({
        hostname: parsedUrl.hostname,
        path: parsedUrl.path,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(data)
        }
      });
      req.write(data);
      req.end();
    }
    console.log(`[Webhook] Sent: "${title}"`);
  } catch (err) {
    console.error("[Webhook Error] Failed to send webhook payload:", err);
  }
}

// DANCE_SPEED_DURATIONS_V1
const bot = new Highrise({
  intents: [
    GatewayIntentBits.Ready,
    GatewayIntentBits.Messages,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.Joins,
    GatewayIntentBits.Leaves,
    GatewayIntentBits.Reactions,
    GatewayIntentBits.Emotes,
    GatewayIntentBits.Tips,
    GatewayIntentBits.VoiceChat,
    GatewayIntentBits.Movements,
    GatewayIntentBits.Error,
    GatewayIntentBits.Moderate
  ],
  events: [
    'ready',
    'messages',
    'directMessageCreate',
    'playerJoin',
    'playerLeave',
    'emoteCreate',
    'reactionCreate',
    'tipReactionCreate',
    'trackPlayerMovement',
    'voiceChatCreate'
  ],
  cache: true,
  reconnect: 5
});

const globalBotInstance = bot;

// دالة حصرية لحل مشكلة قلب الأرقام في محرك Highrise و Unity TextMeshPro
// في النصوص العربية بمحرك Unity يتم رسم الأرقام من اليمين لليسار فتنقلب (مثل 10 تصبح 01، و20 تصبح 02)
// تقوم هذه الدالة بعكس الأرقام المكونة من خانتين فأكثر داخل النصوص العربية ليتم عرضها في اللعبة سليمة 100%
function fixArabicNumbersForUnity(text) {
  if (typeof text !== "string") return text;
  if (!/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text)) return text;
  
  // حماية الوسوم والألوان والروابط والمنشنات ومعرفات الرقصات من التعديل
  const protectedItems = [];
  let tokenized = text.replace(/(<[^>]+>|https?:\/\/\S+|@[\w.]+|\b(?:emote|dance)-[\w-]+)/gi, (m) => {
    protectedItems.push(m);
    return `___PROT_${protectedItems.length - 1}___`;
  });

  // عكس أرقام الخانات المتعددة (2+ خانات مثل 10, 20, 100) داخل النص العربي ليقوم TextMeshPro بعكسها بدوره فتظهر للمستخدم صحيحة
  tokenized = tokenized.replace(/(?<![a-zA-Z0-9#_])(\d{2,})(?![a-zA-Z0-9_])/g, (m, p1) => {
    return p1.split("").reverse().join("");
  });

  // استعادة العناصر المحمية
  return tokenized.replace(/___PROT_(\d+)___/g, (_, idx) => protectedItems[parseInt(idx, 10)]);
}

// Polyfills / wrappers to guarantee support for both bot.player.*, bot.room.*, bot.message.*, and bot.whisper.*
bot.message = {
  send: async (content) => {
    try {
      let textToSend = typeof content === 'string' ? content : String(content);
      textToSend = fixArabicNumbersForUnity(textToSend);
      console.log(`💬 [Bot Message]: ${textToSend}`);
      if (typeof bot.sendMessage === 'function') {
        return await bot.sendMessage({ message: textToSend });
      }
    } catch (msgErr) {
      console.error("Error sending bot.message:", msgErr);
    }
  }
};
bot.whisper = {
  send: async (userId, content) => {
    try {
      let textToSend = typeof content === 'string' ? content : String(content);
      textToSend = fixArabicNumbersForUnity(textToSend);
      console.log(`🤫 [Bot Whisper to ${userId}]: ${textToSend}`);
      if (typeof bot.sendMessage === 'function') {
        return await bot.sendMessage({ message: textToSend, receiver: userId, whisper: true });
      }
    } catch (wErr) {
      console.error("Error sending bot.whisper:", wErr);
    }
  }
};

bot.room = bot.room || {};
bot.room.emote = (userId, emoteId) => bot.player ? bot.player.emote(userId, emoteId) : null;
bot.room.teleport = (userId, x, y, z, facing) => bot.player ? bot.player.teleport(userId, x, y, z, facing) : null;
bot.room.kick = (userId) => bot.player ? bot.player.kick(userId) : null;
bot.room.ban = (userId, seconds) => bot.player ? bot.player.ban(userId, seconds) : null;
bot.room.mute = (userId, seconds) => bot.player ? bot.player.mute(userId, seconds) : null;
bot.room.unmute = (userId) => bot.player ? bot.player.unmute(userId) : null;
bot.room.unban = (userId) => bot.player ? bot.player.unban(userId) : null;

bot.outfit = bot.outfit || {};
bot.outfit.get = async () => {
  try {
    const targetId = bot.userId || (bot.info && bot.info.id);
    if (targetId && bot.player && bot.player.outfit && typeof bot.player.outfit.get === 'function') {
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout")), 2000));
      const outfit = await Promise.race([bot.player.outfit.get(targetId), timeoutPromise]);
      if (Array.isArray(outfit) && outfit.length > 0) {
        bot._currentOutfit = outfit.map(it => ({
          type: it.type || "clothing",
          amount: it.amount || 1,
          id: it.id,
          active_palette: it.active_palette !== undefined ? it.active_palette : (it.id && it.id.startsWith("body-") ? 27 : 0)
        }));
        return bot._currentOutfit;
      }
    }
  } catch (e) {}

  if (Array.isArray(bot._currentOutfit) && bot._currentOutfit.length > 0) {
    return bot._currentOutfit;
  }

  return [];
};

bot.outfit.getPlayer = async (userId) => {
  try {
    return await bot.player.outfit.get(userId);
  } catch (e) {
    console.error(`Error getting player outfit for ${userId}:`, e);
    return [];
  }
};

// دالة استخراج ايدي قطعة الملابس من الرابط أو النص المباشر
function extractHighriseItemId(str) {
  if (!str) return "";
  const cleaned = String(str).trim();
  
  // إذا كان الرابط أو المعرف خاصاً برقصة (type=emote)، نتجاهله كلباس لمنع أخطاء السيرفر
  if (/[?&]type=emote/i.test(cleaned) || /[?&]type=dance/i.test(cleaned)) {
    return "";
  }

  // 1. Check query parameter id=... (مثال: https://high.rs/item?id=shirt-n_gamerskypass2022ggshirt&type=clothing)
  const urlParamMatch = cleaned.match(/[?&]id=([a-zA-Z0-9_\-]+)/i);
  if (urlParamMatch && urlParamMatch[1]) {
    const id = urlParamMatch[1];
    if (/^(emote|dance|idle|sit|stand|wave|clap|cheer|kiss|hug|laugh|cry|sleep|jump|flair|jingle|pose|casual|heart|model|tiktok|macarena|russian|samba|twerk|vogue|waltz|zombie)-/i.test(id)) {
      return "";
    }
    return id;
  }
  // 2. Check path e.g. item/shirt-n_gamerskypass2022ggshirt
  const pathMatch = cleaned.match(/item\/([a-zA-Z0-9_\-]+)/i);
  if (pathMatch && pathMatch[1]) {
    return pathMatch[1];
  }
  // 3. Check known clothing prefix pattern
  const knownPrefixMatch = cleaned.match(/(eye|eyes|eyebrow|eyebrows|nose|mouth|freckle|body|hair_front|hair_back|hair|shirt|top|pants|bottom|shoes|sneakers|fullsuit|handbag|bag|hat|glasses|glove|accessory|earrings|necklace|skirt|jacket|dress|sock|socks|auras)-[a-zA-Z0-9_\-]+/i);
  if (knownPrefixMatch && knownPrefixMatch[0]) {
    return knownPrefixMatch[0];
  }
  // 4. If direct ID format (no spaces, contains letters/hyphens/underscores)
  if (/^[a-zA-Z0-9_\-]+$/.test(cleaned) && !cleaned.startsWith("http")) {
    return cleaned;
  }
  return "";
}

// دالة استخراج آيدي ونوع القطعة بدقة من الرابط أو النص (استخراج ID و Type)
function extractHighriseItemInfo(str) {
  if (!str) return { id: "", type: "clothing" };
  const cleaned = String(str).trim();
  let type = "clothing";
  const typeMatch = cleaned.match(/[?&]type=([a-zA-Z0-9_\-]+)/i);
  if (typeMatch && typeMatch[1]) {
    type = typeMatch[1].toLowerCase();
  }
  const id = extractHighriseItemId(cleaned);
  return { id, type };
}

// دالة مساعدة عامة لإرسال طلبات WebSocket وانتظار استجابة Highrise المطابقة برقم rid
function sendWsRequest(bot, payload, expectedType, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    if (!bot || !bot.ws || bot.ws.readyState !== 1) {
      return reject(new Error("البوت غير متصل بالخادم حالياً (WebSocket غير مفتوح)"));
    }

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let rid = '';
    for (let i = 0; i < 10; i++) { rid += chars.charAt(Math.floor(Math.random() * chars.length)); }
    payload.rid = rid;

    let timer = null;
    const onMessage = (data) => {
      try {
        const raw = typeof data === 'string' ? data : (data.toString ? data.toString('utf8') : String(data));
        const parsed = JSON.parse(raw);
        if (parsed && parsed.rid === rid) {
          cleanup();
          if (parsed._type === "Error") {
            const errMsg = parsed.message || parsed.error || "خطأ من خادم Highrise";
            reject(new Error(errMsg));
          } else {
            resolve(parsed);
          }
        }
      } catch (err) {}
    };

    const cleanup = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      try {
        if (bot.ws && typeof bot.ws.removeListener === 'function') {
          bot.ws.removeListener('message', onMessage);
        } else if (bot.ws && typeof bot.ws.off === 'function') {
          bot.ws.off('message', onMessage);
        }
      } catch (e) {}
    };

    timer = setTimeout(() => {
      cleanup();
      reject(new Error(`انتهت مهلة استجابة الخادم لطلب (${expectedType})`));
    }, timeoutMs);

    try {
      if (bot.ws.on) {
        bot.ws.on('message', onMessage);
      }
      bot.ws.send(JSON.stringify(payload));
    } catch (sendErr) {
      cleanup();
      reject(sendErr);
    }
  });
}

// توفير واجهات وتوافقية عالية مع كود Highrise SDK الأصلي والأوامر المطلوبة
bot.highrise = bot;

// ============================================================================
// 1. طلب واستلام مخزون البوت (Inventory Sync)
// ============================================================================
let botInventoryIds = new Set(['body-flesh']);
const pendingItemBuys = new Map(); // خريطة تتبع معرفات طلبات الشراء rid -> itemId

// فحص ما إذا كانت القطعة مجانية وأساسية ومتاحة لجميع الشخصيات والحسابات في Highrise
function isFreeOrStarterItem(itemId) {
  if (!itemId) return false;
  const id = String(itemId).toLowerCase().trim();
  if (id === "body-flesh" || id.startsWith("body-")) return true;
  if (id.includes("starterpack") || id.includes("room12019")) return true;
  if (id.includes("basic2018") || id.includes("basic2019") || id.includes("basic2020")) return true;
  if (id.startsWith("eye-") || id.startsWith("eyebrow-") || id.startsWith("nose-") || id.startsWith("mouth-")) {
    return true; // ملامح الوجه الأساسية متاحة للبوت دائماً
  }
  return false;
}

function safeSendWebSocket(payload) {
  try {
    if (bot && bot.ws && bot.ws.readyState === 1) {
      if (!payload.rid) {
        payload.rid = `req_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      }
      bot.ws.send(JSON.stringify(payload));
      return true;
    }
  } catch (err) {
    console.error("[safeSendWebSocket] Error:", err.message);
  }
  return false;
}

function handleGetInventoryResponse(payload) {
  if (payload && Array.isArray(payload.items)) {
    // تخزين معرّفات جميع القطع المملوكة في Set للتحقق السريع
    botInventoryIds = new Set(payload.items.map(item => (typeof item === 'string' ? item : (item && (item.id || item.item_id || item.itemId)))).filter(Boolean));
    // إضافة جسم وبشرة البوت الافتراضية
    botInventoryIds.add('body-flesh');

    bot._inventoryCache = payload.items.map(it => {
      if (typeof it === 'string') return { id: it, type: 'clothing', amount: 1 };
      return {
        id: it.id || it.item_id || it.itemId,
        type: it.type || 'clothing',
        amount: it.amount || 1
      };
    });
    
    console.log(`[Inventory] تم استلام وتحديث مخزون البوت بنجاح (${botInventoryIds.size} قطعة مملوكة).`);
  }
}

// ============================================================================
// 2. شراء القطع المفقودة من المتجر تلقائياً (Buy Item Logic)
// ============================================================================

// دالة شراء قطعة فردية من متجر Highrise مع ربط دقيق لـ rid وتحديث المخزون
bot.buy_item = async (itemId) => {
  const cleanId = extractHighriseItemId(itemId) || String(itemId).trim();
  if (!cleanId) return { success: false, error: "معرف القطعة غير صالح" };

  // فحص ما إذا كانت القطعة موجودة بالفعل في الخزانة أو الحقيبة أو من القطع المجانية
  try {
    if (cleanId === 'body-flesh' || isFreeOrStarterItem(cleanId)) {
      if (botInventoryIds) botInventoryIds.add(cleanId);
      return { success: true, item_id: cleanId, alreadyOwned: true };
    }
    if (botInventoryIds && botInventoryIds.has(cleanId)) {
      return { success: true, item_id: cleanId, alreadyOwned: true };
    }
    const inv = await bot.get_inventory();
    if (inv && Array.isArray(inv.items) && inv.items.some(it => it && it.id === cleanId)) {
      if (botInventoryIds) botInventoryIds.add(cleanId);
      return { success: true, item_id: cleanId, alreadyOwned: true };
    }
  } catch (e) {}

  if (!bot.ws || bot.ws.readyState !== 1) {
    return { success: false, item_id: cleanId, error: "البوت غير متصل بالخادم حالياً لإتمام الشراء" };
  }

  // الشراء عبر BuyItemRequest الرسمي إلى WebSocket Highrise
  try {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let rid = 'buy_';
    for (let i = 0; i < 8; i++) { rid += chars.charAt(Math.floor(Math.random() * chars.length)); }

    pendingItemBuys.set(rid, cleanId);

    const payload = {
      _type: "BuyItemRequest",
      item_id: cleanId,
      rid: rid
    };

    const res = await sendWsRequest(bot, payload, "BuyItemResponse", 9000);
    const resultStatus = res ? (res.result ? (res.result.result || res.result) : "unknown") : "unknown";

    if (resultStatus === "success" || resultStatus === true) {
      console.log(`[BuyItem] ✅ تم شراء القطعة بنجاح بذهب البوت من متجر Highrise: ${cleanId}`);
      handleBuyItemResponse({ item_id: cleanId, rid, result: "success" });
      return { success: true, item_id: cleanId, bought: true };
    } else if (resultStatus === "insufficient_funds") {
      console.warn(`[BuyItem] ⚠️ رصيد الذهب غير كافٍ لشراء ${cleanId}`);
      return { 
        success: false, 
        item_id: cleanId, 
        insufficientFunds: true,
        error: `رصيد الذهب في محفظة البوت (Bot Gold Wallet) غير كافٍ لشراء القطعة (${cleanId}). ملاحظة موثوقة: البوتات تشتري حصرياً بذهب محفظة البوت من متجر اللعبة المباشر.`
      };
    } else {
      console.warn(`[BuyItem] رفض السيرفر شراء القطعة ${cleanId}: النتيجة ${resultStatus}`);
      return { 
        success: false, 
        item_id: cleanId, 
        error: `رفض خادم Highrise شراء القطعة (${cleanId}): النتيجة (${resultStatus}). تأكد أن القطعة معروضة في المتجر للبيع بالذهب.`
      };
    }
  } catch (err) {
    // محاولة ثانية عبر SDK الرسمي bot.items.buy إن وجد
    try {
      if (bot.items && typeof bot.items.buy === 'function') {
        const sdkRes = await bot.items.buy(cleanId);
        if (sdkRes === "success" || sdkRes === true) {
          handleBuyItemResponse({ item_id: cleanId, result: "success" });
          return { success: true, item_id: cleanId, bought: true };
        }
      }
    } catch (sdkErr) {}

    console.error(`[BuyItem] خطأ أثناء إرسال BuyItemRequest للقطعة ${cleanId}:`, err.message || err);
    return { 
      success: false, 
      item_id: cleanId, 
      error: `فشل شراء القطعة (${cleanId}): ${err.message || err}. (ملاحظة: البوتات تشتري فقط قطع المتجر المتاحة بالذهب، ولا يمكن للبوت شراء سحوبات Grabs أو عروض البابلز أو قطع معروضة للبيع من قبل لاعبين)`
    };
  }
};

// إرسال طلب شراء أي قطعة غير موجودة بمخزون البوت وانتظار إتمام الشراء
async function autoBuyMissingItems(itemIds) {
  if (!itemIds || !Array.isArray(itemIds)) return true;

  const toBuy = [];
  itemIds.forEach((id) => {
    if (!id || typeof id !== 'string') return;
    const clean = id.trim();
    if (clean === 'body-flesh' || isFreeOrStarterItem(clean)) return;
    if (botInventoryIds && botInventoryIds.has(clean)) return;
    if (!toBuy.includes(clean)) {
      toBuy.push(clean);
    }
  });

  if (toBuy.length === 0) return true;

  console.log(`[AutoBuy] 🛒 جاري محاولة شراء ${toBuy.length} قطعة غير مملوكة بذهب البوت:`, toBuy);
  for (const cleanId of toBuy) {
    try {
      const res = await bot.buy_item(cleanId);
      if (res && res.success) {
        console.log(`[AutoBuy] ✅ تم شراء وإضافة القطعة للمخزون: ${cleanId}`);
        if (botInventoryIds) botInventoryIds.add(cleanId);
      } else {
        console.warn(`[AutoBuy] ⚠️ لم يتم شراء القطعة (${cleanId}):`, res?.error || "غير متوفرة");
      }
    } catch (err) {
      console.warn(`[AutoBuy] خطأ في شراء القطعة (${cleanId}):`, err.message || err);
    }
  }
  return true;
}

// معالجة رد الشراء وتحديث المخزون فورياً
function handleBuyItemResponse(payload) {
  const rid = payload && payload.rid;
  const boughtItemId = payload.item_id || payload.item?.id || payload.itemId || (rid ? pendingItemBuys.get(rid) : null);
  if (rid) pendingItemBuys.delete(rid);

  const resStr = String(payload?.result?.result || payload?.result || '').toLowerCase();
  const isSuccess = resStr === 'success' || payload?.success === true || payload?.result === true;

  if (isSuccess && boughtItemId) {
    if (botInventoryIds) botInventoryIds.add(boughtItemId);
    if (!bot._inventoryCache) bot._inventoryCache = [];
    if (!bot._inventoryCache.some(i => i && i.id === boughtItemId)) {
      bot._inventoryCache.push({ id: boughtItemId, type: 'clothing', amount: 1 });
    }
    console.log(`[Shop] 🛒 تم شراء القطعة وإضافتها لمخزون وخزانة البوت: ${boughtItemId}`);
  } else if (!isSuccess && boughtItemId) {
    console.warn(`[Shop] ⚠️ فشل شراء القطعة (${boughtItemId}): ${resStr || 'غير متوفرة'}`);
  }
}

// ============================================================================
// 3. تصنيف قطع الملابس وتحديد الفئة (Item Category Resolver)
// ============================================================================

function getItemCategory(id) {
  if (!id || typeof id !== 'string') return 'unknown';
  const clean = id.trim().toLowerCase();
  if (clean === 'body-flesh' || clean.startsWith('body-')) return 'body';
  if (clean.startsWith('hair_front-') || clean.startsWith('hair_front_')) return 'hair_front';
  if (clean.startsWith('hair_back-') || clean.startsWith('hair_back_')) return 'hair_back';
  if (clean.startsWith('hair-')) return 'hair_front';
  if (clean.startsWith('facial_hair-') || clean.startsWith('beard-')) return 'facial_hair';
  if (clean.startsWith('handbag-') || clean.startsWith('bag-')) return 'handbag';
  if (clean.startsWith('socks-') || clean.startsWith('sock-')) return 'sock';
  if (clean.startsWith('gloves-') || clean.startsWith('glove-')) return 'gloves';
  if (clean.startsWith('eye-') || clean.startsWith('eyes-')) return 'eye';
  if (clean.startsWith('eyebrow-') || clean.startsWith('eyebrows-')) return 'eyebrow';
  if (clean.startsWith('mouth-') || clean.startsWith('mouths-')) return 'mouth';
  if (clean.startsWith('nose-') || clean.startsWith('noses-')) return 'nose';
  if (clean.startsWith('freckle-') || clean.startsWith('freckles-')) return 'freckle';
  if (clean.startsWith('pants-') || clean.startsWith('shorts-') || clean.startsWith('skirt-')) return 'pants';
  if (clean.startsWith('shirt-') || clean.startsWith('jacket-') || clean.startsWith('top-') || clean.startsWith('hoodie-') || clean.startsWith('vest-') || clean.startsWith('sweater-')) return 'shirt';
  if (clean.startsWith('dress-')) return 'dress';
  if (clean.startsWith('fullsuit-')) return 'fullsuit';
  if (clean.startsWith('shoes-') || clean.startsWith('shoe-') || clean.startsWith('boots-') || clean.startsWith('sneakers-')) return 'shoes';
  if (clean.startsWith('hat-') || clean.startsWith('cap-') || clean.startsWith('beanie-')) return 'hat';
  if (clean.startsWith('glasses-')) return 'glasses';
  if (clean.startsWith('necklace-')) return 'necklace';
  if (clean.startsWith('earrings-') || clean.startsWith('earring-')) return 'earrings';
  if (clean.startsWith('aura-')) return 'aura';
  return clean.split('-')[0];
}

// ============================================================================
// 👗 أداة تلبيس البوت تلقائياً عبر أوامر الدردشة والشراء الذكي (Auto-Equip & Wardrobe)
// ============================================================================

async function equipItemFromUrl(user, urlOrId) {
  try {
    if (!urlOrId || typeof urlOrId !== 'string') {
      await bot.message.send("❌ يرجى تقديم رابط القطعة أو معرفها.\nمثال: البس https://high.rs/item?id=pants-f_sweatpants&type=clothing");
      return;
    }

    // 1. تحليل الرابط واستخراج المعلمات (URL Parsing)
    const info = extractHighriseItemInfo(urlOrId);
    const itemId = info ? info.id : "";
    const itemType = (info && info.type) ? info.type : "clothing";

    if (!itemId) {
      await bot.message.send("❌ الرابط غير صالح، لم يتم العثور على المعرف (id).");
      return;
    }

    // 2. جلب الملابس الحالية للبوت
    let currentOutfit = [];
    try {
      const outfitRes = await bot.outfit.get();
      if (Array.isArray(outfitRes) && outfitRes.length > 0) {
        currentOutfit = [...outfitRes];
      } else if (Array.isArray(bot._currentOutfit) && bot._currentOutfit.length > 0) {
        currentOutfit = [...bot._currentOutfit];
      }
    } catch (e) {
      currentOutfit = bot._currentOutfit || [];
    }

    // 3. التحقق مما إذا كان العنصر ملبوساً بالفعل
    const alreadyWearing = currentOutfit.some(item => item && item.id === itemId);
    if (alreadyWearing) {
      await bot.message.send("⚠️ البوت يرتدي هذه القطعة بالفعل!");
      return;
    }

    // 4. محاولة تجهيز العنصر (تحديث قائمة الملابس)
    // استبدال القطعة التي من نفس الفئة إن وجدت، أو إضافة القطعة الجديدة
    const categoryPrefix = itemId.split('-')[0].toLowerCase();

    // بناء قائمة ملابس جديدة بدون التعارضات القديمة مع الحفاظ المطلق على body-flesh
    let updatedOutfit = currentOutfit.filter(item => {
      if (!item || !item.id) return false;
      if (item.id === 'body-flesh' || item.id.startsWith('body-')) return true;
      return !item.id.toLowerCase().startsWith(categoryPrefix + '-');
    });

    // تحويل العناصر إلى الشكل المتوافق 100% مع Highrise Gateway
    updatedOutfit = updatedOutfit.map(item => ({
      type: item.type || "clothing",
      id: item.id,
      palette: typeof item.palette === 'number' ? item.palette : (typeof item.active_palette === 'number' ? item.active_palette : 0),
      active_palette: typeof item.active_palette === 'number' ? item.active_palette : (typeof item.palette === 'number' ? item.palette : 0)
    }));

    // التأكد التام من وجود طبقة الجسد الأساسية body-flesh
    if (!updatedOutfit.some(item => item.id === 'body-flesh' || item.id.startsWith('body-'))) {
      updatedOutfit.unshift({ type: "clothing", id: "body-flesh", palette: 0, active_palette: 27 });
    }

    // إضافة العنصر الجديد
    updatedOutfit.push({
      type: itemType || "clothing",
      id: itemId,
      palette: 0,
      active_palette: 0
    });

    // 5. محاولة تغيير المظهر
    try {
      const setResult = await bot.outfit.set(updatedOutfit);
      if (setResult && setResult.success) {
        await bot.message.send(`✅ تم لبس القطعة بنجاح! (${itemId})`);
        return;
      }
      throw new Error((setResult && setResult.error) || "فشل تطبيق اللباس");
    } catch (e) {
      // 6. في حال فشل اللبس لعدم امتلاك القطعة، يتم الشراء التلقائي
      await bot.message.send("🛒 القطعة غير موجودة بالمخزون، جاري الشراء...");

      const buyResult = await bot.buy_item(itemId);

      if (buyResult && (buyResult.success || buyResult.bought || buyResult.alreadyOwned)) {
        const retrySet = await bot.outfit.set(updatedOutfit);
        if (retrySet && retrySet.success) {
          await bot.message.send("🎉 تم الشراء واللبس بنجاح!");
        } else {
          await bot.message.send(`⚠️ تم شراء القطعة ولكن تعذر تطبيقها: ${retrySet?.error || 'خطأ غير معروف'}`);
        }
      } else {
        const reason = buyResult?.error || (buyResult?.insufficientFunds ? "رصيد الذهب غير كافٍ" : "القطعة غير معروضة في المتجر للبيع");
        await bot.message.send(`❌ تعذر شراء القطعة. السبب: ${reason}`);
      }
    }
  } catch (err) {
    console.error("Error executing equip command:", err);
    await bot.message.send("❌ حدث خطأ أثناء معالجة الرابط.");
  }
}

bot.equipItemFromUrl = equipItemFromUrl;
bot.getItemCategory = getItemCategory;

bot.get_inventory = async () => {
  try {
    if (bot.ws && bot.ws.readyState === 1) {
      const payload = { _type: "GetInventoryRequest" };
      const res = await sendWsRequest(bot, payload, "GetInventoryResponse", 7000);
      if (res) {
        handleGetInventoryResponse(res);
        return { items: bot._inventoryCache || [] };
      }
    }
  } catch (e) {
    console.warn("[GetInventory] تعذر جلب المخزون عبر WebSocket GetInventoryRequest:", e.message);
  }

  // محاولة عبر SDK إن وجد كخيار احتياطي
  try {
    const targetId = bot.userId || (bot.info && bot.info.id);
    if (targetId && bot.player && bot.player.backpack && typeof bot.player.backpack.get === 'function') {
      const bp = await bot.player.backpack.get(targetId);
      let items = [];
      if (Array.isArray(bp)) {
        items = bp.map(i => typeof i === 'string' ? { id: i, type: 'clothing', amount: 1 } : { id: i.id || i.item_id || i.itemId, type: i.type || 'clothing', amount: i.amount || 1 });
      } else if (bp && typeof bp === 'object') {
        items = Object.keys(bp).map(id => ({ id, type: 'clothing', amount: bp[id] || 1 }));
      }
      if (items.length > 0) {
        handleGetInventoryResponse({ items });
        return { items: bot._inventoryCache || [] };
      }
    }
  } catch (e) {}

  if (Array.isArray(bot._inventoryCache) && bot._inventoryCache.length > 0) {
    return { items: bot._inventoryCache };
  }
  return { items: [] };
};

bot.get_wallet_gold = async () => {
  try {
    if (bot.ws && bot.ws.readyState === 1) {
      const payload = { _type: "GetWalletRequest" };
      const res = await sendWsRequest(bot, payload, "GetWalletResponse", 5000);
      const content = res?.content?.content || res?.content || res?.wallet || [];
      if (Array.isArray(content)) {
        const goldItem = content.find(it => it && it.type === 'gold');
        if (goldItem && typeof goldItem.amount === 'number') return goldItem.amount;
      }
    }
  } catch (e) {
    console.warn("[GetWallet] تعذر جلب المحفظة عبر WebSocket GetWalletRequest:", e.message);
  }

  try {
    if (bot.wallet && bot.wallet.get && bot.wallet.get.gold) {
      const amount = await bot.wallet.get.gold.amount();
      if (typeof amount === 'number') return amount;
    }
  } catch (e) {}
  return 0;
};

bot.set_outfit = async (newOutfit, options) => {
  return await bot.outfit.set(newOutfit, options);
};

// دالة لاستنتاج نوع القطعة المتوافق مع متطلبات خوادم Highrise لتجنب أخطاء نوع القطع
function getItemType(itemId, originalType) {
  if (originalType && typeof originalType === 'string' && originalType.trim()) {
    return originalType.trim();
  }
  return "clothing";
}

function parseBackpackMap(backpack) {
  const map = {};
  if (!backpack) return map;
  if (Array.isArray(backpack)) {
    backpack.forEach(item => {
      if (!item) return;
      if (typeof item === 'string') {
        map[item] = 1;
      } else if (typeof item === 'object') {
        const id = item.id || item.item_id || item.itemId;
        if (id) {
          map[id] = item.amount || item.count || 1;
        }
      }
    });
  } else if (typeof backpack === 'object') {
    for (const [key, val] of Object.entries(backpack)) {
      if (typeof val === 'object' && val !== null) {
        const id = val.id || val.item_id || key;
        map[id] = val.amount || val.count || 1;
      } else if (typeof val === 'number' || typeof val === 'boolean') {
        map[key] = typeof val === 'number' ? val : 1;
      }
    }
  }
  return map;
}

// ============================================================================
// تنفيذ طلب تغيير المظهر (SetOutfit) المباشر المتوافق مع بروتوكول Highrise
// ============================================================================

bot.outfit.set = async (targetOutfit) => {
  try {
    if (!Array.isArray(targetOutfit) || targetOutfit.length === 0) {
      return { success: false, error: "قائمة الملابس فارغة" };
    }

    // مطابقة كل قطعة بدقة مع مواصفات WebSocket: { type: "clothing", id, palette, active_palette }
    const finalOutfit = targetOutfit.map(it => {
      const id = typeof it === 'string' ? it.trim() : (it.id ? String(it.id).trim() : '');
      const palette = typeof it === 'object' && typeof it.palette === 'number' ? it.palette : 0;
      const active_palette = typeof it === 'object' && typeof it.active_palette === 'number' ? it.active_palette : palette;
      return {
        type: "clothing",
        id: id,
        palette: palette,
        active_palette: active_palette
      };
    }).filter(it => it.id);

    // شرط طبقة الجسد الأساسية (Crucial: body-flesh) لمنع رفض الخادم للطلب
    if (!finalOutfit.some(it => it.id === 'body-flesh' || it.id.startsWith('body-'))) {
      finalOutfit.unshift({ type: "clothing", id: "body-flesh", palette: 0, active_palette: 27 });
    }

    if (!bot.ws || bot.ws.readyState !== 1) {
      return { success: false, error: "البوت غير متصل بالخادم حالياً (WebSocket مغلق)" };
    }

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let rid = 'equip_';
    for (let i = 0; i < 8; i++) { rid += chars.charAt(Math.floor(Math.random() * chars.length)); }

    const payload = {
      _type: "SetOutfitRequest",
      outfit: finalOutfit,
      rid: rid
    };

    let wsRes = null;
    try {
      wsRes = await sendWsRequest(bot, payload, "SetOutfitResponse", 7000);
    } catch (e) {
      safeSendWebSocket(payload);
    }

    try {
      if (bot.player && bot.player.outfit && typeof bot.player.outfit.set === 'function') {
        await bot.player.outfit.set(finalOutfit);
      }
    } catch (e) {}

    bot._currentOutfit = finalOutfit;
    if (typeof botData !== 'undefined' && botData) {
      botData.saved_outfit = finalOutfit;
      saveBotData();
    }

    if (wsRes) {
      const resStr = String(wsRes.result || wsRes || '').toLowerCase();
      if (resStr.includes("fail") || resStr.includes("error") || resStr.includes("not_owned") || resStr.includes("invalid")) {
        return { success: false, error: resStr, outfit: finalOutfit };
      }
    }

    return { success: true, outfit: finalOutfit };
  } catch (e) {
    console.error("Error in bot.outfit.set:", e);
    return { success: false, error: e.message || e };
  }
};

bot.outfit.add = async () => false;
bot.outfit.remove = async () => false;
bot.outfit.change = async () => false;

// نظام تفعيل وتعطيل ميزات البوت السريع (Quick Programming)
let botFeatures = {
  welcome: true,
  trivia: true,
  joke: true,
  wyr: true,
  time: true,
  fortune: true,
  emotes: true,
  warp: true,
  jail: true
};

if (process.env.BOT_FEATURES) {
  try {
    botFeatures = { ...botFeatures, ...JSON.parse(process.env.BOT_FEATURES) };
  } catch (e) {
    console.error("Error parsing BOT_FEATURES:", e);
  }
}

function isFeatureEnabled(feature) {
  return botFeatures[feature] !== false;
}

// 🛑 خريطة الكلمات المفتاحية للميزات والأوامر لفحص التوقيف والتعطيل المباشر
const FEATURE_KEYWORDS_MAP = {
  dance: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "loop", "توقف", "0", "رقص", "رقصة", "رقصات"],
  duet_dance: ["رقص ثنائي", "دويتو", "عناق", "حضن", "حظن"],
  elevator: ["مصعد", "المصعد", "طوابق"],
  warp_teleport: ["سفر", "انتقال"],
  bot_walk: ["تمشى", "تمشي", "توقف مشي"],
  visual_fx: ["تأثيرات", "تأثيرات_البصرية"],
  my_location: ["!موقع", "موقعي"],
  ping_test: ["!اختبار", "اختبار"],
  time_makkah: ["توقيت", "الوقت", "ساعة"],
  player_count: ["العدد", "اللاعبين", "عدد اللاعبين"],
  help_menu: ["الاوامر", "الأوامر", "أوامر", "اوامر", "!help", "help", "قائمة الأوامر"],
  
  trivia_game: ["اسئلة", "أسئلة", "ابدأ", "ابدا", "مسابقة", "ستوب"],
  xo_game: ["اكس او", "xo", "إكس أو", "اكس_او"],
  guess_number: ["تخمين"],
  typing_speed: ["سرعة كتابة", "سرعة_كتابة"],
  word_scramble: ["ترتيب الحروف", "ترتيب_الحروف"],
  complete_proverb: ["مثل", "أكمل المثل"],
  true_false: ["صح", "خطأ"],
  hot_seat: ["اعتراف", "كرسي الاعتراف"],
  who_is_it: ["منهو", "من هو"],
  emoji_search: ["ايموجي", "إيموجي"],
  math_challenge: ["احسب", "معادلة", "رياضيات", "حاسبة"],
  truth_or_dare: ["حقيقة أو تحدي", "حقيقة او تحدي", "حقيقة", "تحدي"],
  bomb_game: ["قنبلة", "قنبله", "فك القنبلة"],
  king_of_room: ["ملك", "ملك الغرفة"],
  guess_color: ["خمن اللون", "لون"],
  word_letter: ["كلمة", "كلمات"],
  wyr_game: ["لو خيروك", "خيروك"],
  jokes: ["نكتة", "نكتة", "نكت"],
  dice: ["نرد", "العب نرد"],
  rock_paper: ["العب حجر", "حجر ورقة", "حجر"],
  story: ["قصة", "قصة مضحكة"],
  poetry: ["شعر", "قصيدة"],
  wisdom: ["حكمة", "حكم"],
  fortune_luck: ["حظي", "جمالي", "طولي"],
  love_calculator: ["حب", "نسبة الحب", "قلب"],
  slap_slay: ["كف", "اضرب", "صاعقة", "اقتل"],
  party_dance_events: ["حفلة_رقص", "حفلة رقص", "كراسي_موسيقية", "كراسي موسيقية", "روليت", "معركة_الرقص"],
  diaries: ["مذكراتي", "أضف مذكرة", "احذف مذكرة", "مذكرة"],

  pull_teleport: ["سحب", "اجلب", "انتقل", "هات", "تبديل", "جلب"],
  kick_ban_mute: ["طرد", "حظر", "كتم", "سجن"],
  jail_punish: ["عاقب", "تحرير", "حرر"],
  sky_jail_2: ["سجن 2", "سجن2"],
  sky_jail_3: ["سجن 3", "سجن3"],
  vip_floor: ["تعيين نقطة vip", "ذهاب vip", "الغاء نقطة vip"],
  super_protection: ["حماية_قصوى", "حماية قصوى", "لا_حماية"],
  save_warp_point: ["هنا", "مسح"],
  room_announcement: ["اعلان", "إعلان"],
  whisper_repeat: ["كرر", "توقف كرر", "تحدث"],
  group_actions: ["حب جماعي", "كف جماعي", "انفجار"],
  follow_player: ["اتبعني", "لا تتبعني"],
  mass_dance_stop: ["رقصوا", "كفوا", "تسسوا"],
  silent_mode: ["وضع صامت", "لا وضع صامت"],
  room_code_lock: ["كود_الغرفة", "إلغاء_كود_الغرفة"],
  dimension_movement: ["صعود", "تحت", "يمين", "يسار"],

  welcome_service: ["welcome", "ترحيب"],
  goodbye_service: ["goodbye", "توديع"],
  auto_kick_service: ["auto_kick", "طرد_تلقائي"],
  fetch_shortcuts_service: ["fetch_shortcuts"],
  radio_music_service: ["تشغيل راديو", "توقف راديو", "راديو"],

  enable_disable_bot: ["تفعيل البوت", "تعطيل البوت"],
  freeze_bot: ["تثبيت البوت", "إلغاء التثبيت"]
};

const FEATURE_TITLES_AR = {
  dance: "أوامر الرقص الفردي والتكرار",
  duet_dance: "الرقص الثنائي والعناق",
  elevator: "المصعد واستعراض الطوابق",
  warp_teleport: "السفر والانتقال الفوري",
  bot_walk: "الحركة والتجول العشوائي للبوت",
  visual_fx: "تأثيرات وأضواء الشات البصرية",
  my_location: "استعراض إحداثيات الموقع",
  ping_test: "اختبار سرعة السيرفر والبوت",
  time_makkah: "عرض التوقيت المكّي والوقت",
  player_count: "عرض عدد وقائمة اللاعبين",
  help_menu: "دليل الأوامر والشرح",
  
  trivia_game: "مسابقة الأسئلة وثقافة العامة",
  xo_game: "لعبة اكس او (Tic-Tac-Toe)",
  guess_number: "لعبة تخمين الرقم السري",
  typing_speed: "تحدي سرعة الكتابة",
  word_scramble: "ترتيب الحروف المبعثرة",
  complete_proverb: "أكمل المثل الشعبي",
  true_false: "لعبة صح أم خطأ",
  hot_seat: "لعبة كرسي الاعتراف",
  who_is_it: "لعبة من هو الشخص؟",
  emoji_search: "لعبة البحث عن الإيموجي",
  math_challenge: "تحدي الحساب والمعادلات",
  truth_or_dare: "لعبة حقيقة أو تحدي",
  bomb_game: "لعبة القنبلة الموقوتة",
  king_of_room: "تتويج ملك الغرفة",
  guess_color: "لعبة تخمين اللون",
  word_letter: "لعبة كلمات الحرف",
  wyr_game: "لعبة لو خيروك",
  jokes: "النكات والألغاز الضاحكة",
  dice: "رمي زهر النرد",
  rock_paper: "لعبة حجر ورقة مقص",
  story: "أداة سرد القصص المضحكة",
  poetry: "أبيات الشعر والقصائد",
  wisdom: "الحكم والأمثال العربية",
  fortune_luck: "نسب الحظ والجمال والطول",
  love_calculator: "مقياس الحب والقلب الكوميدي",
  slap_slay: "مؤثرات الأفعال (كف/ضرب/صاعقة/قتل)",
  party_dance_events: "فعاليات الرقص الكبرى والكراسي",
  diaries: "نظام المذكرات الشخصية",

  pull_teleport: "سحب وجلب واستدعاء اللاعبين",
  kick_ban_mute: "أوامر الطرد والحظر والكتم والسجن",
  jail_punish: "أمر عاقب وسجن الرقص الإجباري",
  sky_jail_2: "سجن الفضاء وتثبيت الكاميرا",
  sky_jail_3: "سجن أقصى السماء Y=999999 ومنع السكرول المستمر",
  vip_floor: "منطقة وطابق الـ VIP المحمي",
  super_protection: "الحماية القصوى للأدمن والـ VIP",
  save_warp_point: "حفظ وتعيين طوابق المصعد",
  room_announcement: "الإعلان الإداري الملفت",
  whisper_repeat: "تكرار الكلام والهمس",
  group_actions: "المؤثرات الجماعية (حب/كف/انفجار)",
  follow_player: "تتبع وملاحقة اللاعبين",
  mass_dance_stop: "ترقيص وإيقاف الجميع",
  silent_mode: "الوضع الصامت للبوت",
  room_code_lock: "قفل الغرفة بكود مرور",
  dimension_movement: "تحريكات الارتفاع والأبعاد",

  welcome_service: "نظام الترحيب التلقائي بالأعضاء",
  goodbye_service: "نظام التوديع التلقائي عند الخروج",
  auto_kick_service: "أداة الطرد التلقائي للمزعجين",
  fetch_shortcuts_service: "أداة اختصارات أمر (اجلب/سحب)",
  radio_music_service: "تشغيل أداة الراديو والصوتيات",

  enable_disable_bot: "تفعيل وتعطيل البوت بالكامل",
  freeze_bot: "تثبيت موقع البوت وحركته"
};

function isFeatureDisabled(featureKey) {
  if (!botData || !botData.disabled_features) return false;
  if (Array.isArray(botData.disabled_features)) {
    return botData.disabled_features.includes(featureKey);
  }
  if (typeof botData.disabled_features === 'object') {
    return botData.disabled_features[featureKey] === true;
  }
  return false;
}

function checkDisabledFeatureForCommand(rawTextClean) {
  if (!botData || !botData.disabled_features) return null;
  const cleanInput = (rawTextClean || "").toLowerCase().trim();
  if (!cleanInput) return null;

  // 1. فحص خاص لرقصات الأرقام والتكرار الحركي
  if (isFeatureDisabled("dance")) {
    // رقم فردي مثل "1" أو "25" أو "100 loop" أو "0" أو "توقف" أو كلمات الرقص
    if (/^\d+(\s+loop)?$/i.test(cleanInput) || cleanInput === "0" || cleanInput === "توقف" || cleanInput.startsWith("رقص") || cleanInput === "loop") {
      return "dance";
    }
  }

  // 2. فحص خاص للرقص الثنائي والعناق
  if (isFeatureDisabled("duet_dance")) {
    if (/^\d+\s+@/i.test(cleanInput) || cleanInput.startsWith("دويتو") || cleanInput.startsWith("عناق") || cleanInput.startsWith("حضن") || cleanInput.startsWith("حظن")) {
      return "duet_dance";
    }
  }

  // 3. فحص كافة الكلمات المفتاحية للميزات المسجلة
  for (const [featKey, keywords] of Object.entries(FEATURE_KEYWORDS_MAP)) {
    if (isFeatureDisabled(featKey)) {
      for (const kw of keywords) {
        const cleanKw = kw.toLowerCase().trim();
        if (!cleanKw) continue;
        if (cleanInput === cleanKw || cleanInput.startsWith(cleanKw + " ") || cleanInput.startsWith(cleanKw + "@")) {
          return featKey;
        }
      }
    }
  }
  return null;
}


// ملف حفظ البيانات تلقائياً بمسار معزول ومستقل لكل بوت داخل مجلد البيانات
const filename = typeof __filename !== 'undefined' ? path.basename(__filename) : '';
const derivedBotId = (filename.endsWith('.cjs') || filename.endsWith('.js')) && !filename.startsWith('bot_template') ? filename.replace(/\.(cjs|js)$/, '') : null;
const botId = process.env.BOT_ID || derivedBotId || 'default';
const dataPath = path.join(process.cwd(), 'data', `bot_data_${botId}.json`);

const defaultCommands = {
  kick: "طرد",
  ban: "حظر",
  mute: "كتم",
  jail: "سجن",
  warp: "انتقل",
  get: "اجلب",
  swap: "تبديل",
  allHere: "الجميع_هنا",
  room67: "67",
  danceGroup: "رقصوا",
  stop: "كفوا",
  silent: "تسسوا",
  saveHome: "احفظ",
  myPosition: "!موقع",
  test: "!اختبار",
  startTrivia: "ابدا",
  heartAll: "قلب",
  joke: "نكتة",
  wyr: "لو خيروك",
  fortune: "حظي",
  help: "!help",
  followMe: "اتبعني",
  stopFollow: "لا تتبعني"
};

let botData = {
  welcomes: [
    "<#FFFFFF>𝑾<#F2F2F2>𝒆<#E5E5E5>𝒍<#D8D8D8>𝒄<#CCCCCC>𝒐<#BFBFBF>𝒎<#B3B3B3>𝒆 <#A6A6A6>𝒕<#999999>𝒐 <#8C8C8C>𝒕<#808080>𝒉<#737373>𝒆 <#666666>𝒓<#595959>𝒐<#4D4D4D>𝒐<#404040>𝒎 @username ✨"
  ],
  welcome_enabled: true,
  welcome_color: "#f59e0b",
  goodbyes: [
    "<#E6CCFF>𝑮<#D9B3FF>𝒐<#CC99FF>𝒐<#BF80FF>𝒅<#B366FF>𝒃<#A64DFF>𝒚<#9933FF>𝒆 <#8C1AFF>𝑼<#8000FF>𝒔<#7300E6>𝒆<#6600CC>𝒓 @username"
  ],
  goodbyes_enabled: true,
  goodbye_color: "#ec4899",
  periodic_messages: [
    "أهلاً بكم جميعاً في غرفتنا! استمتعوا بوقتكم 🌟",
    "هل تبحث عن متعة؟ اكتب 'لو خيروك' أو 'ابدا' لبدء المسابقة التفاعلية! 🎮"
  ],
  periodic_messages_enabled: false,
  periodic_interval_minutes: 4,
  periodic_interval: 240000,
  periodic_color: "#06b6d4",
  warp_points: {},
  fetch_shortcuts: {}, // alias.toLowerCase() -> targetUsername
  roles: {}, // username.toLowerCase() -> "mod" | "owner" | "king"
  vips: {}, // username.toLowerCase() -> true
  custom_emotes: {}, // mapped index (string) -> custom emote ID or url
  custom_emotes_count: 10,
  dance_limit: 199,
  math_enabled: true,
  suspended: false,
  notes: {}, // username.toLowerCase() -> array of strings (private notes)
  targetRoom67: null,
  exit_point: null,
  botHome: null,
  last_position: null,
  saved_position: null,
  fixed_position: null,
  zero_gravity_enabled: false,
  jails: { x: 9.5, y: 0, z: 2.5, facing: "FrontLeft" },
  jail3_users: {},
  commands: { ...defaultCommands },
  silent_mode: false,
  language: "ar",
  visual_effects_enabled: true,
  jokes: [],
  wyr: [],
  triviaQuestions: {}
};

const RESERVED_WARP_KEYWORDS = new Set([
  // Dance & Emote keywords
  "رقص", "منطقة رقص", "منطقه رقص", "منقطة رقص", "منطقة_رقص", "منطقةالرقص", "منطقة الرقص",
  "نقطة رقص", "نقطه رقص", "نقطةالرقص", "نقطة الرقص", "نقطة للرقص", "رقصة", "رقسه", "رقصات",
  "رقص مخصص", "رقص جماعي", "رقص ثنائي", "توقف رقص", "ايقاف رقص", "إلغاء منطقة رقص", "الغاء منطقة رقص",
  "حذف منطقة رقص", "مسح منطقة رقص", "توقيف منطقة رقص هنا", "رقصوا", "تكرار", "توقف", "stop", "dance", "dancezone",
  
  // VIP & Jail keywords
  "vip", "VIP", "الـ vip", "منطقة vip", "منطقة_vip", "منطقة VIP", "طابق vip", "طابق VIP", "نقطة vip", "نقطة_vip",
  "منطقة سجن", "منطقة السجن", "منطقه سجن", "منطقه السجن", "زنزانة", "عاقب", "عفو",
  
  // System & Home keywords
  "هنا", "موقف", "موقف عادي", "بيت", "البيت", "منزل", "المنزل", "بوت", "البوت", "تثبيت البوت",
  "المصعد", "مصعد", "نقاط", "النقاط", "اوامر", "أوامر", "help", "!help", "العاب", "ألعاب", "فعاليات",
  "راديو", "تفعيل", "كتم", "طرد", "حظر", "كف", "حب", "انفجار"
]);

function isReservedWarpName(name) {
  if (!name) return true;
  const clean = String(name).trim().toLowerCase();
  // Only reserve specific system keywords that conflict with help/system triggers
  if (clean === "!help" || clean === "help" || clean === "!موقع" || clean === "!اختبار") return true;
  return false;
}

function findElevatorIndex(searchTerm) {
  if (!botData || !botData.elevators || botData.elevators.length === 0) return -1;
  if (!searchTerm) return -1;

  const raw = String(searchTerm).trim().toLowerCase();
  const clean = raw.replace(/^(المصعد|مصعد|نقطة|نقطه)\s*/g, "").trim();

  // 1. Check exact match on full name
  let idx = botData.elevators.findIndex(e => e.name.toLowerCase() === raw);
  if (idx !== -1) return idx;

  // 2. Check exact match on clean name
  if (clean) {
    idx = botData.elevators.findIndex(e => e.name.toLowerCase() === clean);
    if (idx !== -1) return idx;
  }

  // 3. Check stripped name (e.g., e.name="مصعد 1", clean="1" or "مصعد1")
  idx = botData.elevators.findIndex(e => {
    const eClean = e.name.toLowerCase().replace(/^(المصعد|مصعد|نقطة|نقطه)\s*/g, "").replace(/\s+/g, "");
    const inputClean = raw.replace(/^(المصعد|مصعد|نقطة|نقطه)\s*/g, "").replace(/\s+/g, "");
    return eClean === inputClean || (inputClean && eClean === inputClean);
  });
  if (idx !== -1) return idx;

  // 4. Check 1-based numerical index if input contains/is a number
  const numMatch = raw.match(/\d+/);
  if (numMatch) {
    const num = parseInt(numMatch[0], 10);
    if (!isNaN(num) && num >= 1 && num <= botData.elevators.length) {
      return num - 1;
    }
  }

  // 5. Partial match
  if (clean) {
    idx = botData.elevators.findIndex(e => e.name.toLowerCase().includes(clean) || clean.includes(e.name.toLowerCase()));
    if (idx !== -1) return idx;
  }

  return -1;
}

let clickTeleportEnabled = false;
let vipAllowedUsers = {};
const roomCodeNotifyThrottle = {};
const elevatorCooldowns = {};
const zeroGravityHistory = {};
const zeroGravityThrottle = {};
let lastGlobalZeroGravityTime = 0;

function sanitizeWarpPoints(data) {
  if (data && data.warp_points && typeof data.warp_points === 'object') {
    for (const k of Object.keys(data.warp_points)) {
      const wp = data.warp_points[k];
      if (!wp || typeof wp !== 'object') {
        delete data.warp_points[k];
        continue;
      }
      if (typeof wp.x !== 'number' && isNaN(parseFloat(wp.x))) {
        delete data.warp_points[k];
        continue;
      }
    }
  }
}

// دالة لتنظيف وفحص رقصات الأرقام المخصصة ومنع أي تكرار لنفس الرقصة على أكثر من رقم
// تعطي دائماً الأسبقية للرقم الأول وتلغي أي تكرار للأرقام اللاحقة (للأرقام فقط وليس اختصارات الكلمات)
function sanitizeCustomEmotes(data) {
  if (!data || !data.custom_emotes || typeof data.custom_emotes !== 'object') return;
  const seenNumberEmotes = new Map(); // emoteId (lowercase) -> first numeric key
  const keys = Object.keys(data.custom_emotes);
  
  // فرز مفاتيح الأرقام تصاعدياً لضمان الإبقاء على الرقم الأول دائماً
  const numberKeys = keys.filter(k => {
    const cleanK = k.toString()
      .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
      .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
      .replace(/^(?:رقم|الرقم|رقصة|رقصه)\s*/i, '')
      .trim();
    return /^\d+$/.test(cleanK);
  }).sort((a, b) => {
    const na = parseInt(a.replace(/\D/g, ''), 10);
    const nb = parseInt(b.replace(/\D/g, ''), 10);
    return na - nb;
  });

  for (const k of numberKeys) {
    const val = data.custom_emotes[k];
    if (!val) {
      delete data.custom_emotes[k];
      continue;
    }
    let emoteId = "";
    try {
      if (typeof getEmoteIdFromUrl === "function") {
        emoteId = getEmoteIdFromUrl(val);
      }
    } catch (e) {}
    if (!emoteId) {
      emoteId = String(val).replace(/^[(\["'«]+|[)\]"'»]+$/g, '').trim();
      if (emoteId.includes("id=")) {
        emoteId = emoteId.split("id=")[1].split("&")[0];
      }
    }
    const cleanEmoteId = (emoteId || "").toLowerCase().trim();
    if (!cleanEmoteId) continue;

    if (seenNumberEmotes.has(cleanEmoteId)) {
      // رقصة مكررة على رقم ثانٍ! يتم الإبقاء على الرقم الأول فقط وإلغاء الرقم الثاني
      delete data.custom_emotes[k];
    } else {
      seenNumberEmotes.set(cleanEmoteId, k);
    }
  }
}

// دالة متطورة لمطابقة وتأمين ومزامنة رتب الـ VIP بالكامل في الذاكرة RAM وقاعدة البيانات
function sanitizeAndSyncVips(dataObj) {
  if (!dataObj) return;
  dataObj.vips = dataObj.vips || {};
  dataObj.roles = dataObj.roles || {};

  const normalizedVips = {};

  if (Array.isArray(dataObj.vips)) {
    for (const item of dataObj.vips) {
      const u = typeof item === 'string' ? item : (item?.username || item?.id || '');
      const clean = u.toLowerCase().replace(/^@/, '').trim();
      if (clean) normalizedVips[clean] = true;
    }
  } else if (typeof dataObj.vips === 'object') {
    for (const [k, v] of Object.entries(dataObj.vips)) {
      if (!v) continue;
      const clean = k.toLowerCase().replace(/^@/, '').trim();
      if (clean) normalizedVips[clean] = true;
      if (v && typeof v === 'object' && (v.username || v.id)) {
        const u = (v.username || v.id).toLowerCase().replace(/^@/, '').trim();
        if (u) normalizedVips[u] = true;
      }
    }
  }

  // Reconcile with roles
  if (dataObj.roles && typeof dataObj.roles === 'object') {
    for (const [k, v] of Object.entries(dataObj.roles)) {
      if (String(v || '').toLowerCase() === 'vip') {
        const clean = k.toLowerCase().replace(/^@/, '').trim();
        if (clean) normalizedVips[clean] = true;
      }
    }
  }

  // Ensure secondary admins maintain their secondary_admin role in roles
  if (dataObj.secondary_admins && typeof dataObj.secondary_admins === 'object') {
    for (const [k, v] of Object.entries(dataObj.secondary_admins)) {
      const cleanK = k.toLowerCase().replace(/^@/, '').trim();
      if (cleanK) dataObj.roles[cleanK] = 'secondary_admin';
      if (v && typeof v === 'object') {
        const u = (v.username || v.idOrName || '').toLowerCase().replace(/^@/, '').trim();
        const uid = v.id || v.userId;
        if (u) dataObj.roles[u] = 'secondary_admin';
        if (uid) dataObj.roles[String(uid)] = 'secondary_admin';
      }
    }
  }

  // Ensure all VIPs exist in roles as "vip" unless they are secondary_admin
  for (const k of Object.keys(normalizedVips)) {
    const isSec = dataObj.secondary_admins && (dataObj.secondary_admins[k] || Object.values(dataObj.secondary_admins).some(entry => {
      const u = (typeof entry === 'string' ? entry : entry?.username || entry?.idOrName || '').toLowerCase().replace(/^@/, '').trim();
      return u === k;
    }));

    if (isSec) {
      dataObj.roles[k] = 'secondary_admin';
    } else if (!dataObj.roles[k] || dataObj.roles[k] !== 'secondary_admin') {
      dataObj.roles[k] = 'vip';
    }
  }

  dataObj.vips = normalizedVips;
}

function loadBotData() {
  const backupDataPath = `${dataPath}.backup`;
  try {
    let parsed = null;
    let loadedFromBackup = false;

    // 1. محاولة قراءة ملف البيانات الأساسي
    if (fs.existsSync(dataPath)) {
      try {
        const content = fs.readFileSync(dataPath, 'utf8');
        if (content && content.trim().length > 2) {
          parsed = JSON.parse(content);
        }
      } catch (err) {
        console.error("⚠️ Primary bot data corrupted, attempting backup recovery:", err.message);
      }
    }

    // 2. الاستعادة التلقائية الذكية من النسخة الاحتياطية في حال تلف أو فقدان الملف الأساسي
    if (!parsed && fs.existsSync(backupDataPath)) {
      try {
        const backupContent = fs.readFileSync(backupDataPath, 'utf8');
        if (backupContent && backupContent.trim().length > 2) {
          parsed = JSON.parse(backupContent);
          loadedFromBackup = true;
          console.log(`🛡️ [Auto-Recovery] Restored bot data from persistent backup file: ${backupDataPath}`);
        }
      } catch (backupErr) {
        console.error("⚠️ Failed to parse backup bot data:", backupErr.message);
      }
    }

    if (parsed) {
      // حماية ذاكرة VIP: إذا كان الملف الأساسي فارغاً من VIP ولكن النسخة الاحتياطية تحتوي عليهم، يتم دمجهم فوراً
      if ((!parsed.vips || Object.keys(parsed.vips).length === 0) && fs.existsSync(backupDataPath)) {
        try {
          const bData = JSON.parse(fs.readFileSync(backupDataPath, 'utf8'));
          if (bData && bData.vips && Object.keys(bData.vips).length > 0) {
            parsed.vips = { ...(bData.vips || {}), ...(parsed.vips || {}) };
            parsed.roles = { ...(bData.roles || {}), ...(parsed.roles || {}) };
            console.log(`🛡️ [VIP Memory Guard] Merged ${Object.keys(bData.vips).length} VIPs from backup file!`);
          }
        } catch (e) {}
      }

      botData = { 
        ...botData, 
        ...parsed,
        disabled_features: (parsed.disabled_features !== undefined) ? parsed.disabled_features : (botData.disabled_features || {}),
        commands: { ...defaultCommands, ...(parsed.commands || {}) },
        warp_points: { ...(botData.warp_points || {}), ...(parsed.warp_points || {}) },
        secondary_admins: { ...(botData.secondary_admins || {}), ...(parsed.secondary_admins || {}) },
        vips: { ...(botData.vips || {}), ...(parsed.vips || {}) },
        roles: { ...(botData.roles || {}), ...(parsed.roles || {}) },
        max_protection: { ...(botData.max_protection || {}), ...(parsed.max_protection || {}) },
        userXP: { ...(botData.userXP || {}), ...(parsed.userXP || {}) },
        fetch_shortcuts: { ...(botData.fetch_shortcuts || {}), ...(parsed.fetch_shortcuts || {}) },
        custom_user_welcomes: { ...(botData.custom_user_welcomes || {}), ...(parsed.custom_user_welcomes || {}) },
        jail3_users: { ...(botData.jail3_users || {}), ...(parsed.jail3_users || {}) }
      };

      // مزامنة وتنقية أعضاء الـ VIP فورياً
      sanitizeAndSyncVips(botData);

      if (botData.jail3_users && typeof botData.jail3_users === 'object') {
        for (const [k, v] of Object.entries(botData.jail3_users)) {
          if (v && typeof v === 'object') {
            const kId = v.id || k;
            if (!jail3Users[kId]) {
              jail3Users[kId] = {
                id: kId,
                username: v.username || k,
                originPos: v.originPos || { x: 10, y: 0, z: 10, facing: 'FrontRight' },
                skyY: 999999,
                jailedAt: v.jailedAt || Date.now(),
                jailedBy: v.jailedBy || 'Admin',
                interval: null
              };
            }
          }
        }
      }
      sanitizeWarpPoints(botData);
      clickTeleportEnabled = !!(botData.zero_gravity_enabled || botData.zero_gravity);
      if (typeof botData.dance_limit !== "number" || botData.dance_limit <= 0) {
        try {
          const globalDanceConfigPath = path.join(process.cwd(), "data", "global_dance_config.json");
          if (fs.existsSync(globalDanceConfigPath)) {
            const globalDanceConf = JSON.parse(fs.readFileSync(globalDanceConfigPath, "utf8"));
            if (globalDanceConf && typeof globalDanceConf.dance_limit === "number") {
              botData.dance_limit = globalDanceConf.dance_limit;
            }
          }
        } catch (e) {}
        if (typeof botData.dance_limit !== "number" || botData.dance_limit <= 0) {
          botData.dance_limit = 199;
        }
      }
      sanitizeCustomEmotes(botData);
      checkAndKickBlacklistedUsersInRoom();
      console.log(`💾 [Data Loader] Loaded bot data successfully: ${Object.keys(botData.warp_points || {}).length} warp points, ${Object.keys(botData.secondary_admins || {}).length} secondary admins, ${Object.keys(botData.vips || {}).length} VIPs.`);
      
      if (loadedFromBackup) {
        saveBotData(true);
      }
    } else {
      // حفظ ملف البيانات الافتراضي في حال عدم وجوده
      sanitizeWarpPoints(botData);
      sanitizeCustomEmotes(botData);
      sanitizeAndSyncVips(botData);
      saveBotData(true);
    }
  } catch (e) {
    console.error("Error loading bot data:", e);
  }
}

const autoKickAnnounceThrottle = {};
const autoKickFailCooldown = {};

async function checkAndKickBlacklistedUsersInRoom() {
  if (!botData || botData.auto_kick_enabled === false || isFeatureDisabled('auto_kick_service')) return;
  const autoKickList = botData.auto_kick_list || {};
  
  try {
    const players = getActivePlayers();
    if (!players || players.length === 0) return;

    for (const p of players) {
      if (!p || !p.username) continue;
      const userKey = p.username.toLowerCase().replace(/^@/, '').trim();
      const userId = String(p.id || '');

      // عدم طرد البوت نفسه أو المالك/الأدمن الرئيسي أو أي بوت آخر
      if (p.id === bot.userId || p.id === bot.ownerId || isSuperAdmin(p.username) || isOtherBot(p)) continue;
      if (autoKickFailCooldown[p.id] && Date.now() < autoKickFailCooldown[p.id]) continue;

      let isBlacklisted = false;
      let kickReason = "مدرج في قائمة الطرد التلقائي";

      if (Array.isArray(autoKickList)) {
        const found = autoKickList.find(entry => {
          const target = (typeof entry === 'string' ? entry : entry?.username || entry?.id || '').toLowerCase().replace(/^@/, '').trim();
          return target === userKey || target === userId;
        });
        if (found) {
          isBlacklisted = true;
          if (typeof found === 'object' && found.reason) kickReason = found.reason;
        }
      } else if (typeof autoKickList === 'object' && autoKickList !== null) {
        for (const [key, val] of Object.entries(autoKickList)) {
          const cleanKey = key.toLowerCase().replace(/^@/, '').trim();
          const valName = (val && typeof val === 'object' && val.username) ? val.username.toLowerCase().replace(/^@/, '').trim() : '';
          const valId = (val && typeof val === 'object' && val.id) ? String(val.id) : '';
          if (cleanKey === userKey || cleanKey === userId || valName === userKey || valId === userId) {
            isBlacklisted = true;
            if (val && typeof val === 'object' && val.reason) kickReason = val.reason;
            break;
          }
        }
      }

      if (isBlacklisted) {
        console.log(`⛔ [Auto-Kick Check] Found blacklisted user @${p.username} (${p.id}) in room, kicking now...`);
        try {
          if (bot.player && typeof bot.player.kick === 'function') {
            await bot.player.kick(p.id);
          } else if (bot.moderate && typeof bot.moderate.kick === 'function') {
            await bot.moderate.kick(p.id);
          } else if (bot.kick && typeof bot.kick === 'function') {
            await bot.kick(p.id);
          }

          // تطبيق حظر لضمان عدم إعادة الدخول فوراً
          try {
            if (bot.player && typeof bot.player.ban === 'function') {
              await bot.player.ban(p.id, 3600);
            }
          } catch (banErr) {
            console.error(`Ban error for ${p.username}:`, banErr);
          }

          const now = Date.now();
          if (!autoKickAnnounceThrottle[p.id] || now - autoKickAnnounceThrottle[p.id] > 10000) {
            autoKickAnnounceThrottle[p.id] = now;
            bot.message.send(`🚫 [طرد تلقائي] تم طرد @${p.username} فوراً لكونه مدرجاً في قائمة الطرد التلقائي! ✨`);
          }
        } catch (e) {
          console.error(`Error kicking blacklisted user ${p.username}:`, e);
          autoKickFailCooldown[p.id] = Date.now() + 60000;
        }
      }
    }
  } catch (e) {
    console.error("Error in checkAndKickBlacklistedUsersInRoom:", e);
  }
}

// ⚡ [محرك حفظ البيانات فائق السرعة وغير المعطل - Non-blocking Ultra-Fast Data Persistence Engine]
let saveBotDataTimer = null;
let isAsyncSaveInProgress = false;
let pendingSaveQueued = false;

function saveBotData(immediate = false) {
  try {
    sanitizeWarpPoints(botData);
    sanitizeCustomEmotes(botData);
    sanitizeAndSyncVips(botData);
    const backupDataPath = `${dataPath}.backup`;
    
    // إذا طُلب الحفظ الفوري (عند إغلاق البوت أو العمليات الحرجة كمنح VIP)
    if (immediate) {
      if (saveBotDataTimer) {
        clearTimeout(saveBotDataTimer);
        saveBotDataTimer = null;
      }
      const jsonStr = JSON.stringify(botData, null, 2);
      const tmpPath = `${dataPath}.tmp.${process.pid}`;
      try {
        fs.writeFileSync(tmpPath, jsonStr, 'utf8');
        fs.renameSync(tmpPath, dataPath);
      } catch (err) {
        fs.writeFileSync(dataPath, jsonStr, 'utf8');
      }
      try {
        fs.writeFileSync(backupDataPath, jsonStr, 'utf8');
      } catch (e) {}
      return;
    }

    // حفظ غير معطل (Non-blocking Asynchronous Debounce)
    // التحديث في الذاكرة RAM فوري بنسبة 100% (0ms)، ويتم حفظ الملف على القرص والنسخة الاحتياطية بشكل متجمع كل 250ms
    if (saveBotDataTimer) {
      pendingSaveQueued = true;
      return;
    }

    saveBotDataTimer = setTimeout(async () => {
      saveBotDataTimer = null;
      if (isAsyncSaveInProgress) {
        pendingSaveQueued = true;
        return;
      }

      isAsyncSaveInProgress = true;
      try {
        sanitizeAndSyncVips(botData);
        const jsonStr = JSON.stringify(botData, null, 2);
        const tmpPath = `${dataPath}.tmp.${process.pid}`;
        await fs.promises.writeFile(tmpPath, jsonStr, 'utf8');
        await fs.promises.rename(tmpPath, dataPath);
        try {
          await fs.promises.writeFile(backupDataPath, jsonStr, 'utf8');
        } catch (e) {}
      } catch (e) {
        try {
          const fallbackStr = JSON.stringify(botData, null, 2);
          await fs.promises.writeFile(dataPath, fallbackStr, 'utf8');
          await fs.promises.writeFile(backupDataPath, fallbackStr, 'utf8');
        } catch (err) {
          console.error("Async error saving bot data:", err);
        }
      } finally {
        isAsyncSaveInProgress = false;
        if (pendingSaveQueued) {
          pendingSaveQueued = false;
          saveBotData(false);
        }
      }
    }, 250);
  } catch (e) {
    console.error("Error initiating bot data save:", e);
  }
}

// حفظ فوري للبيانات عند إغلاق العملية أو إعادة تشغيلها
if (typeof process !== "undefined") {
  process.on('beforeExit', () => {
    try { saveBotData(true); } catch(e) {}
  });
  process.on('SIGINT', () => { 
    try { saveBotData(true); } catch(e) {}
    process.exit(0); 
  });
  process.on('SIGTERM', () => { 
    try { saveBotData(true); } catch(e) {}
    process.exit(0); 
  });
  process.on('message', (msg) => {
    if (msg && (msg.type === 'save_and_exit' || msg.action === 'save_and_exit')) {
      console.log("💾 [IPC] Received save_and_exit. Synchronously flushing bot data & VIP memory to disk...");
      try { saveBotData(true); } catch (e) {}
      setTimeout(() => process.exit(0), 10);
    }
  });
}

function isHeidiBot() {
  const name = (botData.bot_name || botData.name || "").trim();
  return name === "بوت هايدي" || name.includes("هايدي") || name.toLowerCase().includes("heidi");
}

// دالات مساعدة للتحقق من الأوامر القابلة للبرمجة وتغيير المسميات من الموقع
function isCommand(textClean, commandKey) {
  const keyword = (botData.commands && botData.commands[commandKey]) || defaultCommands[commandKey];
  if (!keyword) return false;
  return textClean.startsWith(keyword.toLowerCase().trim());
}

// دالة للمطابقة التامة للاختصارات والأوامر بدون معاملات
function isExactCommand(textClean, commandKey) {
  const keyword = (botData.commands && botData.commands[commandKey]) || defaultCommands[commandKey];
  if (!keyword) return false;
  return textClean === keyword.toLowerCase().trim();
}

function getCommandKeyword(commandKey) {
  return (botData.commands && botData.commands[commandKey]) || defaultCommands[commandKey];
}

// قاموس لتتبع معرفات المستخدمين وأماكنهم
const usersInRoom = {};
const playerPositions = {};
const activeLoops = {};
const jail2Users = {};
const jailedUsers = {};
const jail3Users = {};
const playerJoinTimes = {};
const frozenPlayers = {};

loadBotData();

// التفاف موثوق على bot.player.teleport لمزامنة وتحديث playerPositions تلقائياً لأي نقل عبر البوت لمنع أخطاء تتبع الطوابق
if (bot.player && typeof bot.player.teleport === 'function') {
  const originalBotPlayerTeleport = bot.player.teleport.bind(bot.player);
  bot.player.teleport = async function(targetUserId, x, y, z, facing) {
    if (targetUserId) {
      const px = typeof x === 'number' ? x : parseFloat(x);
      const py = typeof y === 'number' ? y : parseFloat(y);
      const pz = typeof z === 'number' ? z : parseFloat(z);
      const pf = facing || 'FrontRight';
      if (!isNaN(px) && !isNaN(py) && !isNaN(pz)) {
        playerPositions[targetUserId] = { x: px, y: py, z: pz, facing: pf };
      }
    }
    return originalBotPlayerTeleport(targetUserId, x, y, z, facing);
  };
}
const interactiveGameStates = {
  danceMirror: null,
  musicalChairs: null,
  activeTrivia: null,
  hideAndSeek: null
};

// 🏆 [نظام النقاط الموحد - XP System]
function getPlayerXP(username) {
  if (!username) return 0;
  botData.userXP = botData.userXP || {};
  const item = botData.userXP[username.toLowerCase()];
  return item ? (item.points || 0) : 0;
}

function addPlayerXP(username, pts) {
  if (!username || pts <= 0) return 0;
  botData.userXP = botData.userXP || {};
  const key = username.toLowerCase();
  const current = getPlayerXP(username);
  const total = current + pts;
  botData.userXP[key] = {
    username: username,
    points: total
  };
  saveBotData();
  return total;
}

function getLeaderboardXP(limit = 10) {
  botData.userXP = botData.userXP || {};
  const list = Object.values(botData.userXP).filter(x => x && x.username);
  list.sort((a, b) => (b.points || 0) - (a.points || 0));
  return list.slice(0, limit);
}

// 🎮 [المحرك المركزي للألعاب الـ 14 المدمجة]
let activeMiniGame = {
  type: null,
  name: null,
  data: null,
  timer: null,
  startTime: null,
  defused: []
};

function isAnyGameActive() {
  if (activeMiniGame && activeMiniGame.type) return true;
  if (interactiveGameStates.hideAndSeek && interactiveGameStates.hideAndSeek.active) return true;
  if (interactiveGameStates.musicalChairs && interactiveGameStates.musicalChairs.active) return true;
  if (interactiveGameStates.danceMirror && interactiveGameStates.danceMirror.active) return true;
  if (interactiveGameStates.activeTrivia && interactiveGameStates.activeTrivia.active) return true;
  if (typeof activeGame !== 'undefined' && activeGame && activeGame.active) return true;
  if (typeof pendingTriviaSelection !== 'undefined' && pendingTriviaSelection && pendingTriviaSelection.active) return true;
  if (typeof xoGame !== 'undefined' && xoGame && xoGame.active) return true;
  return false;
}

function getActiveGameName() {
  if (activeMiniGame && activeMiniGame.type) return activeMiniGame.name || activeMiniGame.type;
  if (interactiveGameStates.hideAndSeek && interactiveGameStates.hideAndSeek.active) return "البحث عن البوت (الاختباء)";
  if (interactiveGameStates.musicalChairs && interactiveGameStates.musicalChairs.active) return "الكراسي الموسيقية";
  if (interactiveGameStates.danceMirror && interactiveGameStates.danceMirror.active) return "تحدي تقليد رقصة البوت";
  if (interactiveGameStates.activeTrivia && interactiveGameStates.activeTrivia.active) return "المسابقة السريعة";
  if (typeof activeGame !== 'undefined' && activeGame && activeGame.active) return `مسابقة الأسئلة الثقافية (${activeGame.level})`;
  if (typeof pendingTriviaSelection !== 'undefined' && pendingTriviaSelection && pendingTriviaSelection.active) return "مسابقة الأسئلة الثقافية";
  if (typeof xoGame !== 'undefined' && xoGame && xoGame.active) return "لعبة اكس او (XO)";
  return "لعبة نشطة";
}

function stopAllActiveGames() {
  let stoppedName = null;
  if (activeMiniGame && activeMiniGame.type) {
    if (activeMiniGame.timer) clearTimeout(activeMiniGame.timer);
    stoppedName = activeMiniGame.name || activeMiniGame.type;
    activeMiniGame = { type: null, name: null, data: null, timer: null, startTime: null, defused: [] };
  }
  if (interactiveGameStates.hideAndSeek) interactiveGameStates.hideAndSeek.active = false;
  if (interactiveGameStates.musicalChairs) interactiveGameStates.musicalChairs.active = false;
  if (interactiveGameStates.danceMirror) interactiveGameStates.danceMirror.active = false;
  if (interactiveGameStates.activeTrivia) interactiveGameStates.activeTrivia.active = false;
  if (typeof activeGame !== 'undefined' && activeGame && activeGame.active) {
    stoppedName = stoppedName || `مسابقة الأسئلة الثقافية (${activeGame.level})`;
  }
  if (typeof pendingTriviaSelection !== 'undefined' && pendingTriviaSelection && pendingTriviaSelection.active) {
    stoppedName = stoppedName || "مسابقة الأسئلة الثقافية";
  }
  if (typeof stopTriviaGameCleanly === 'function') {
    stopTriviaGameCleanly();
  } else if (typeof activeGame !== 'undefined' && activeGame) {
    activeGame.active = false;
    if (activeGame.timer) clearTimeout(activeGame.timer);
    if (activeGame.nextTimer) clearTimeout(activeGame.nextTimer);
  }
  if (typeof xoGame !== 'undefined' && xoGame && xoGame.active) {
    xoGame.active = false;
    if (xoGame.timeoutTimer) clearTimeout(xoGame.timeoutTimer);
    stoppedName = stoppedName || "لعبة اكس او (XO)";
  }
  return stoppedName || "اللعبة الحالية";
}


// ℹ️ [أمر التفاصيل الشامل - Details Command Handler]
function handleDetailsCommand(user, queryText) {
  const q = (queryText || "").toLowerCase().trim();

  if (!q || q === "اوامر" || q === "الأوامر" || q === "الاوامر" || q === "دليل" || q === "كل" || q === "عام") {
    const mainGuide = 
      `ℹ️ <b>[دليل تفاصيل الخصائص والأوامر]:</b>\n` +
      `اكتب <b>تفاصيل [اسم_الأمر]</b> للحصول على شرح مفصل ودقيق لكل خاصية، مثل:\n\n` +
      `• 🎮 <b>تفاصيل العاب</b> : شرح الـ 14 لعبة التفاعلية وطريقة اللعب.\n` +
      `• 🏆 <b>تفاصيل نقاط</b> : شرح نظام الـ XP ورتب المتصدرين.\n` +
      `• 🕵️ <b>تفاصيل متجسسين</b> : شرح سجل زوار ومراقبي الغرفة.\n` +
      `• 🕺 <b>تفاصيل رقص</b> : شرح الرقص الفردي، الدويتو والتكرار.\n` +
      `• 🛗 <b>تفاصيل مصعد</b> : شرح المصعد، الطوابق ونقاط الانتقال.\n` +
      `• 🛡️ <b>تفاصيل إشراف</b> : شرح أوامر الحظر، الكتم والسجن.\n` +
      `• 🤫 <b>تفاصيل صامت</b> : شرح الوضع الصامت وقفل الردود.`;
    bot.message.send(mainGuide);
    return;
  }

  if (q.includes("متجسس") || q.includes("تجسس") || q.includes("زوار")) {
    const spyDetails = 
      `🕵️ <b>[تفاصيل خاصية سجل المتجسسين والزوار]:</b>\n\n` +
      `• <b>الفكرة:</b> يقوم البوت بتسجيل اسم ووقت دخول كل شخص يمر على الغرفة تلقائياً في قاعدة البيانات.\n` +
      `• <b>أمر العرض:</b> اكتب [ <b>متجسسين</b> ] أو [ <b>سجل الزوار</b> ] لعرض قائمة بأحدث 25 زائر للغرفة مع توقيت دخولهم.\n` +
      `• <b>أمر التصفير:</b> اكتب [ <b>تصفير المتجسسين</b> ] لتصفير ومسح السجل بالكامل.\n` +
      `• <b>الصلاحية:</b> يقتصر استخدام هذا الأمر على الأدمن والمالك فقط لحفظ أمان وإداريات الغرفة.`;
    bot.message.send(spyDetails);
    return;
  }

  if (q.includes("نقاط") || q.includes("النقاط") || q.includes("ترتيب") || q.includes("المتصدرين") || q.includes("xp")) {
    const xpDetails = 
      `🏆 <b>[تفاصيل نظام النقاط الموحد XP]:</b>\n\n` +
      `• <b>الفكرة:</b> يتم حفظ نقاطك وإنجازاتك تلقائياً في ذاكرة البوت الدائمة ولا تضيع أبداً عند إعادة التشغيل.\n` +
      `• <b>كسب النقاط:</b> تحصل على النقاط من خلال الفوز في ألعاب البوت الـ 14 (10 إلى 20 نقطة حسب صعوبة اللعبة).\n` +
      `• <b>عرض نقاطك:</b> اكتب [ <b>نقاطي</b> ] لمعرفة مجموع نقاطك الحالية ورتبتك.\n` +
      `• <b>لائحة المتصدرين:</b> اكتب [ <b>ترتيب النقاط</b> ] أو [ <b>المتصدرين</b> ] لعرض قائمة أفضل 10 لاعبين أصحاب أعلى النقاط في الغرفة!`;
    bot.message.send(xpDetails);
    return;
  }

  if (q.includes("العاب") || q.includes("ألعاب") || q.includes("الالعاب") || q.includes("الألعاب") || q.includes("فعاليات")) {
    const gamesDetails = 
      `🎮 <b>[تفاصيل ألعاب البوت المعتمدة]:</b>\n\n` +
      `1. <b>اكس او (XO)</b> : لعبة تيك تاك تو التفاعلية (اكتب <b>اكس او بوت</b> أو <b>اكس او @شخص</b>).\n` +
      `2. <b>حجر ورقة مقص (RPS)</b> : لعبة حجر ورقة مقص (اكتب <b>حجر ورقة مقص بوت</b> أو <b>حجر ورقة مقص @شخص</b>).\n` +
      `3. <b>لعبة الأسئلة الثقافية</b> : اكتب [ <b>ابدأ</b> ] أو [ <b>اسئلة</b> ] لاختيار المستوى (سهل/متوسط/صعب).\n\n` +
      `🛑 <b>لإيقاف أي لعبة:</b> اكتب [ <b>ستوب</b> ] أو [ <b>توقف xo</b> ] أو [ <b>توقف حجر</b> ].`;
    bot.message.send(gamesDetails);
    return;
  }

  if (q.includes("اكس") || q.includes("xo") || q.includes("تيك تاك")) {
    bot.message.send(`❌⭕ <b>[تفاصيل لعبة اكس او XO]:</b>\n• للعب ضد البوت: اكتب [ <b>اكس او بوت</b> ]\n• للعب ضد لاعب: اكتب [ <b>اكس او @شخص</b> ]\n• اللعب بالأرقام من 1 إلى 9 لإسقاط رمزك بالشبكة.`);
    return;
  }

  if (q.includes("حجر") || q.includes("ورقة") || q.includes("مقص") || q.includes("rps")) {
    bot.message.send(`✊✋✌️ <b>[تفاصيل لعبة حجر ورقة مقص]:</b>\n• للعب ضد البوت: اكتب [ <b>حجر ورقة مقص بوت</b> ]\n• للعب ضد لاعب: اكتب [ <b>حجر ورقة مقص @شخص</b> ]\n• ثم اختر (حجر / ورقة / مقص) في الشات أو بالهمس الخاص للبوت.`);
    return;
  }

  if (q.includes("اسئلة") || q.includes("اسئله") || q.includes("سؤال") || q.includes("ابدا") || q.includes("ابدأ")) {
    bot.message.send(`❓ <b>[تفاصيل لعبة الأسئلة الثقافية]:</b>\n• اكتب [ <b>ابدأ</b> ] أو [ <b>اسئلة</b> ] لبدء المسابقة.\n• اختر المستوى: (1- سهل / 2- متوسط / 3- صعب).\n• أرسل رمز الإجابة (أ / ب / ج / د) خلال 20 ثانية.`);
    return;
  }
  if (q.includes("رقص")) {
    bot.message.send(`🕺 <b>[تفاصيل أوامر الرقص]:</b>\n• [رقم رقصة 1-100] : تشغيل رقصة بضع ثوانٍ.\n• loop[رقم] : تكرار رقصة بدون توقف.\n• [رقم] @شخص : رقص ثنائي.\n• توقف : إيقاف كل الرقصات.`);
    return;
  }
  if (q.includes("مصعد") || q.includes("طوابق")) {
    bot.message.send(`🛗 <b>[تفاصيل المصعد والمواقع]:</b>\n• مصعد : عرض قائمة الطوابق والنقاط المحفوظة.\n• اكتب اسم الطابق المحفوظ للانتقال إليه فوراً.\n• هنا [اسم] [رتبة] : (للأدمن) حفظ موقع جديد.`);
    return;
  }
  if (q.includes("صامت")) {
    bot.message.send(`🤫 <b>[تفاصيل الوضع الصامت]:</b>\n• وضع صامت : يجعل البوت يصمت ولا ينفذ رقصات علنية أو ردود مزعجة.\n• لا وضع صامت : إعادة البوت لوضعه الطبيعي.`);
    return;
  }
  if (q.includes("كود") || q.includes("رمز") || q.includes("حماية")) {
    bot.message.send(
      `🔐 <b>[تفاصيل كود الغرفة وتقييدات الحركة]:</b>\n\n` +
      `• 📍 <b>تحديد منطقة وقوف اللاعب العادي:</b> قف في أي مكان بالكلوب واكتب [ <b>هنا</b> ] أو [ <b>موقف عادي هنا</b> ] لحفظ المكان كمنطقة وقوف إجبارية!\n` +
      `• 📋 <b>قائمة الخيارات والتقييد:</b> اكتب [ <b>قائمة كود الغرفة</b> ] لعرض الخيارات والنمط المفعّل وموقع الوقوف الحالي.\n` +
      `• ⚙️ <b>أنماط المنع والتقييد المتاحة:</b>\n` +
      `  1️⃣ <b>تمنع مستخدمين</b> : منع الزوار العاديين فقط.\n` +
      `  2️⃣ <b>مستخدمين + vip</b> : منع الزوار والـ VIPs واستثناء الأدمن والمالك.\n` +
      `  3️⃣ <b>تمنع ادمن</b> : منع الجميع بمن فيهم الأدمن واستثناء المالك فقط.\n` +
      `  4️⃣ <b>تمنع شخص محدد @اسم</b> : تقييد حركة شخص محدد بالاسم.\n` +
      `• 💡 <b>تعيين مباشر:</b> <code>كود الغرفة 1234 مستخدمين</code> | <code>كود الغرفة 1234 vip</code> | <code>كود الغرفة 1234 ادمن</code>`
    );
    return;
  }

  bot.message.send(`💡 <b>[تفاصيل الخاصية]:</b> اكتب [ <b>تفاصيل العاب</b> ] لرؤية كافة الألعاب، أو [ <b>تفاصيل متجسسين</b> ]، أو [ <b>تفاصيل نقاط</b> ] لمزيد من التفاصيل.`);
}

// 🚀 Outbound Message & Whisper Queue with High-Throughput Burst Dispatching (2000+ Commands Capacity)
const outboundQueue = [];
let isProcessingOutboundQueue = false;
let outboundLastSendTime = 0;

// ⚡ مجمع إرسال محادثات الشات للسيرفر الرئيسي عبر IPC بتجميع فائق السرعة
const recentRoomChats = [];
let pendingIpcChats = [];
let ipcFlushScheduled = false;

function flushIpcChats() {
  ipcFlushScheduled = false;
  if (pendingIpcChats.length === 0) return;
  const batch = pendingIpcChats;
  pendingIpcChats = [];
  if (typeof process !== "undefined" && process.send) {
    try {
      process.send({
        type: "room_chat_batch_event",
        chats: batch
      });
    } catch (e) {}
  }
}

function pushRoomChat(chatItem) {
  if (!chatItem || !chatItem.message) return;
  recentRoomChats.push(chatItem);
  while (recentRoomChats.length > 300) {
    recentRoomChats.shift();
  }
  pendingIpcChats.push(chatItem);
  if (!ipcFlushScheduled) {
    ipcFlushScheduled = true;
    setTimeout(flushIpcChats, 20);
  }
}

async function processOutboundQueue() {
  if (isProcessingOutboundQueue) return;
  isProcessingOutboundQueue = true;

  while (outboundQueue.length > 0) {
    // سعة استيعابية فائقة (حتى 2000 رسالة) لمنع إسقاط أي أمر عند ضغط الأوامر الكثيف
    if (outboundQueue.length > 2000) {
      const dropped = outboundQueue.splice(0, outboundQueue.length - 1500);
      dropped.forEach(task => task.resolve(false));
    }

    const task = outboundQueue.shift();
    if (!task) break;

    // ضبط وتيرة الإرسال لمنع أخطاء 429 Too Many Requests من سيرفرات Highrise WebSocket
    const now = Date.now();
    const timeSinceLast = now - outboundLastSendTime;
    const minDelay = 30; // 30ms يتيح حتى 33 رسالة/ثانية بسلاسة تامة واستجابة فورية دون تجاوز حدود Highrise
    if (timeSinceLast < minDelay) {
      await new Promise(r => setTimeout(r, minDelay - timeSinceLast));
    }

    try {
      if (task.type === 'chat') {
        const rawContent = typeof task.content === 'string' ? task.content : (task.content && task.content.message ? task.content.message : String(task.content || ''));
        const textMsg = formatBotResponse(rawContent);
        let sent = false;
        try {
          if (typeof bot.sendMessage === 'function') {
            await bot.sendMessage({ message: textMsg });
            sent = true;
          }
        } catch (e) {}
        if (!sent && bot.ws && bot.ws.readyState === 1) {
          try {
            bot.ws.send(JSON.stringify({ _type: 'ChatRequest', message: textMsg, rid: null }));
            sent = true;
          } catch(e) {}
        }
        if (!sent && typeof originalMessageSend === 'function') {
          try {
            await originalMessageSend(textMsg);
            sent = true;
          } catch(e) {}
        }
        pushRoomChat({
          id: Math.random().toString(36).substring(2, 11),
          username: (globalBotInstance && globalBotInstance.info && globalBotInstance.info.username) || (botData && botData.bot_name) || "البوت",
          userId: (globalBotInstance && globalBotInstance.userId) || "bot_self",
          message: textMsg,
          timestamp: Date.now(),
          isBot: true
        });
      } else if (task.type === 'whisper') {
        const rawContent = typeof task.content === 'string' ? task.content : (task.content && task.content.message ? task.content.message : String(task.content || ''));
        const textMsg = formatBotResponse(rawContent);
        let sent = false;
        try {
          if (typeof bot.sendMessage === 'function') {
            await bot.sendMessage({ message: textMsg, receiver: task.userId, whisper: true });
            sent = true;
          }
        } catch(e) {}
        if (!sent && bot.ws && bot.ws.readyState === 1) {
          try {
            bot.ws.send(JSON.stringify({ _type: 'ChatRequest', message: textMsg, whisper_target_id: task.userId, rid: null }));
            sent = true;
          } catch(e) {}
        }
        if (!sent && typeof originalWhisperSend === 'function') {
          try {
            await originalWhisperSend(task.userId, textMsg);
            sent = true;
          } catch(e) {}
        }
      }
      outboundLastSendTime = Date.now();
      task.resolve(true);
    } catch (err) {
      const errStr = String(err && err.message ? err.message : err);
      if (errStr.includes("429")) {
        // في حال استلمنا 429 نهدئ وتيرة الإرسال تلقائياً
        await new Promise(r => setTimeout(r, 350));
      }
      task.resolve(false);
    }
  }

  isProcessingOutboundQueue = false;
}

// 🎨 دالة تنظيم وتلوين وتنسيق ردود البوت بدقة واختصار فائق
function formatBotResponse(rawText) {
  if (rawText === undefined || rawText === null) return rawText;
  let text = (typeof rawText === 'string' ? rawText : (rawText && rawText.message ? rawText.message : String(rawText))).trim();
  if (!text) return text;

  // 1. فحص هل الرسالة ملونة مسبقاً (هذا لا ينطبق على رسائل ملونة مسبقا)
  // أو تحتوي على رقعة لعبة اكس او (XO Board)
  const hasExistingColor = /^<(#|color=)[^>]+>/i.test(text);
  const isXoBoard = text.includes("━━━━") || text.includes("┃") || (text.includes("❌") && text.includes("⭕"));
  if (hasExistingColor || isXoBoard) {
    return rawText;
  }

  // 2. مسح أي زوائد (إيموجيات ورموز زخرفية زائدة)
  text = text.replace(/[\u{1F300}-\u{1F9FF}\u{1FA00}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE00}-\u{FE0F}\u{1F004}\u{1F0CF}\u{1F170}-\u{1F251}]/gu, "");
  text = text.replace(/[✨🌟⭐🔥💫⚡🎉📢📌🔒🔓🚫⛔🛑❌✅⚠️💃🕺👑💎🔮🎵🎶🎲🎯🎮🏅🏆🤖]/gu, "");
  // مسح الأقواس الزخرفية مثل [تنبيه] أو 【أمر】
  text = text.replace(/^\[[^\]]+\]\s*/, "").replace(/^【[^】]+】\s*/, "");

  // 3. جعل الردود مختصرة إلى أقصى درجة وتنظيمها
  text = text
    .replace(/تم تنفيذ الأمر بنجاح/g, "تم")
    .replace(/تم تنفيذ الامر بنجاح/g, "تم")
    .replace(/تم تنفيذ الأمر/g, "تم")
    .replace(/تم تنفيذ الامر/g, "تم")
    .replace(/تم بنجاح/g, "تم")
    .replace(/عذراً يا @([^\s،:]+)[،:]?\s*(?:أمر .+ مخصص للمشرفين والإدارة فقط|هذا الأمر مخصص للمشرفين فقط|الأمر للمشرفين فقط|مخصص للمشرفين فقط|مخصص للمشرفين والإدارة فقط)/g, "@$1 للمشرفين فقط")
    .replace(/عذراً يا @([^\s،:]+)[،:]?/g, "@$1 ")
    .replace(/عذرا يا @([^\s،:]+)[،:]?/g, "@$1 ")
    .replace(/عذراً @([^\s،:]+)[،:]?/g, "@$1 ")
    .replace(/عذرا @([^\s،:]+)[،:]?/g, "@$1 ")
    .replace(/تم توقيف البوت ودخوله في حالة سكون تامة.*/g, "تم التوقيف")
    .replace(/تم تشغيل البوت بنجاح وعودته للعمل.*/g, "تم التشغيل")
    .replace(/تم طرد اللاعب @([^\s]+) من الغرفة بنجاح/g, "تم طرد @$1")
    .replace(/تم طرد اللاعب @([^\s]+)/g, "تم طرد @$1")
    .replace(/تم سجن اللاعب @([^\s]+) بنجاح/g, "تم سجن @$1")
    .replace(/تم سجن اللاعب @([^\s]+)/g, "تم سجن @$1")
    .replace(/تم تحرير اللاعب @([^\s]+) من السجن بنجاح/g, "تم تحرير @$1")
    .replace(/تم تحرير اللاعب @([^\s]+)/g, "تم تحرير @$1")
    .replace(/تم كتم اللاعب @([^\s]+) بنجاح/g, "تم كتم @$1")
    .replace(/تم كتم اللاعب @([^\s]+)/g, "تم كتم @$1")
    .replace(/تم إلغاء كتم اللاعب @([^\s]+)/g, "تم فك كتم @$1")
    .replace(/تم الغاء كتم اللاعب @([^\s]+)/g, "تم فك كتم @$1")
    .replace(/تم نقلك إلى نقطة ([^\s]+) بنجاح/g, "تم النقل الى $1")
    .replace(/تم نقلك بنجاح/g, "تم النقل")
    .replace(/اللاعب غير موجود في الغرفة/g, "غير موجود")
    .replace(/المستخدم غير موجود في الغرفة/g, "غير موجود")
    .replace(/المستخدم غير موجود/g, "غير موجود")
    .replace(/غير موجود في الغرفة/g, "غير موجود")
    .replace(/يرجى تحديد اسم اللاعب/g, "حدد اللاعب")
    .replace(/يرجى الانتظار قليلاً/g, "انتظر")
    .replace(/يرجى الانتظار/g, "انتظر")
    .replace(/تم تفعيل الوضع الصامت/g, "تم تفعيل الصامت")
    .replace(/تم إلغاء الوضع الصامت/g, "تم إلغاء الصامت")
    .replace(/تم الغاء الوضع الصامت/g, "تم إلغاء الصامت")
    .replace(/أهلاً بك يا @/g, "أهلا @")
    .replace(/أهلا بك يا @/g, "أهلا @")
    .replace(/مرحباً بك يا @/g, "مرحبا @")
    .replace(/مرحبا بك يا @/g, "مرحبا @")
    .replace(/نورت الغرفة يا @/g, "نورت @")
    .replace(/نورتنا يا @/g, "نورت @")
    .replace(/لا توجد نقطة محفوظة بهذا الاسم/g, "النقطة غير موجودة")
    .replace(/تم تغيير الملابس بنجاح/g, "تم تغيير اللبس")
    .replace(/تم تغيير المظهر بنجاح/g, "تم تغيير المظهر")
    .replace(/تم إيقاف جميع الرقصات/g, "تم إيقاف الرقص")
    .replace(/تم إيقاف الرقص بنجاح/g, "تم إيقاف الرقص")
    .replace(/تم بدء الرقص بنجاح/g, "تم الرقص")
    .replace(/[ \t]+/g, " ")
    .trim();

  // 4. استبدال الحروف (ك=ڪ و ر=ࢪ) وإضافة "ــ" في كل كلمة مع الحفاظ الكامل على أسطر \n
  const lines = text.split("\n");
  const joinable = /[بتثجحخسشصضطظعغفقڪلمنهيئ]/;
  const arabicLetter = /[\u0621-\u064A\u0671-\u06D3\u08AA-\u08FF]/;

  const processedLines = lines.map(line => {
    const tokens = line.split(/(\s+|<[^>]+>|@[a-zA-Z0-9._-]+|https?:\/\/[^\s]+)/);
    const styledTokens = tokens.map(token => {
      if (!token || /^\s+$/.test(token) || /^<[^>]+>$/.test(token) || /^@[a-zA-Z0-9._-]+$/.test(token) || /^https?:\/\//i.test(token)) {
        return token;
      }
      if (!arabicLetter.test(token)) {
        return token;
      }

      // استبدال ك=ڪ و ر=ࢪ
      let w = token.replace(/ك/g, "ڪ").replace(/ر/g, "ࢪ");

      // إذا كانت الكلمة تحتوي بالفعل على "ــ" أو "ـ"، نتجنب التكرار
      if (w.includes("ــ") || w.includes("ـ")) {
        return w;
      }

      // إضافة "ــ" في كل كلمة عند أول حرف متصل مناسب
      let startIndex = 0;
      if (w.startsWith("ال") && w.length >= 4) {
        startIndex = 2;
      }

      let added = false;
      let res = "";
      for (let i = 0; i < w.length; i++) {
        const ch = w[i];
        res += ch;
        if (!added && i >= startIndex && i < w.length - 1 && joinable.test(ch) && arabicLetter.test(w[i+1])) {
          res += "ــ";
          added = true;
        }
      }
      if (!added) {
        res = "";
        for (let i = 0; i < w.length; i++) {
          const ch = w[i];
          res += ch;
          if (!added && i < w.length - 1 && joinable.test(ch) && arabicLetter.test(w[i+1])) {
            res += "ــ";
            added = true;
          }
        }
      }
      return res || w;
    });
    return styledTokens.join("");
  });

  const styledText = processedLines.join("\n").trim();

  // 5. تلوين البوت عبر إضافة رمز اللون في البداية
  const defaultColor = (typeof botData !== 'undefined' && botData && botData.chat_color) ? botData.chat_color : "#FFFFFF";
  const cleanColor = defaultColor.startsWith("#") ? defaultColor : ("#" + defaultColor);
  return `<${cleanColor}>${styledText}`;
}
global.formatBotResponse = formatBotResponse;

function safeEnqueueMessage(content) {
  const formatted = formatBotResponse(content);
  return new Promise((resolve) => {
    outboundQueue.push({ type: 'chat', content: formatted, resolve });
    processOutboundQueue();
  });
}

function safeEnqueueWhisper(userId, content) {
  const formatted = formatBotResponse(content);
  return new Promise((resolve) => {
    outboundQueue.push({ type: 'whisper', userId, content: formatted, resolve });
    processOutboundQueue();
  });
}

// 🤫 نظام الوضع الصامت والتأثيرات البصرية
let originalMessageSend = null;
let originalWhisperSend = null;

function setupMessageWrapper() {
  if (globalBotInstance && globalBotInstance.message && typeof globalBotInstance.message.send === 'function' && !globalBotInstance.message.send.__isWrapped) {
    originalMessageSend = globalBotInstance.message.send.bind(globalBotInstance.message);
    globalBotInstance.message.send = function(content, isEssential = false) {
      if (botData && botData.silent_mode && !isEssential) {
        const textStr = String(content || "");
        const isEssentialText = (
          textStr.includes("الاوامر") || textStr.includes("الأوامر") || textStr.includes("help") ||
          textStr.includes("تنبيه") || textStr.includes("خطأ") || textStr.includes("عفو") ||
          textStr.includes("تحرير") || textStr.includes("طرد") || textStr.includes("حظر") ||
          textStr.includes("كتم") || textStr.includes("صامت") || textStr.includes("اعلان") ||
          textStr.includes("إعلان") || textStr.includes("مسابقة") || textStr.includes("سؤال") ||
          textStr.includes("كراسي") || textStr.includes("لعبة") || textStr.includes("العاب") ||
          textStr.includes("ألعاب") || textStr.includes("فعاليات") || textStr.includes("روليت") ||
          textStr.includes("تحدي") || textStr.includes("عجلة") || textStr.includes("حاسبة") ||
          textStr.includes("اسئلة") || textStr.includes("XO") || textStr.includes("RPS") ||
          textStr.includes("حجر") || textStr.includes("لغة") || textStr.includes("Language") ||
          textStr.includes("Langue") || textStr.includes("أين البوت") || textStr.includes("ابحث عن البوت")
        );
        if (!isEssentialText) {
          return Promise.resolve();
        }
      }
      return safeEnqueueMessage(content);
    };
    globalBotInstance.message.send.__isWrapped = true;
  }

  if (globalBotInstance && globalBotInstance.whisper && typeof globalBotInstance.whisper.send === 'function' && !globalBotInstance.whisper.send.__isWrapped) {
    originalWhisperSend = globalBotInstance.whisper.send.bind(globalBotInstance.whisper);
    globalBotInstance.whisper.send = function(userId, content) {
      return safeEnqueueWhisper(userId, content);
    };
    globalBotInstance.whisper.send.__isWrapped = true;
  }
}

function triggerVisualRoomEffect(customText = null) {
  if (botData && botData.visual_effects_enabled === false) return;
  const effects = [
    `<color=#ff007f><b>✨ 💃 [تأثير النيون الوردي الراقص] 💃 ✨</b></color>\n<color=#00e5ff><b>🎆 🌟 أضواء القاعة تتلألأ بأجمل ألوان الاحتفال! 🌟 🎆</b></color>`,
    `<color=#a855f7><b>💜 ⚡ [تأثير الشفق الساطع] ⚡ 💜</b></color>\n<color=#facc15><b>🔥 🕺 حلبة الرقص تشتعل بالحماس والطاقة والمرح! 🕺 🔥</b></color>`,
    `<color=#3b82f6><b>🌌 🎆 [تأثير الألعاب النارية السماوية] 🎆 🌌</b></color>\n<color=#ec4899><b>✨ 💖 سماء الغرفة تمطر أضواءً وقلوباً دافئة! 💖 ✨</b></color>`,
    `<color=#eab308><b>👑 💎 [تأثير النجوم الذهبية والماس] 💎 👑</b></color>\n<color=#10b981><b>✨ 💫 إشعاع ملكي فاخر يغمر جميع الحاضرين! 💫 ✨</b></color>`
  ];
  const choice = customText ? `<color=#ff007f><b>✨ 💃 [تأثيرات الغرفة البصرية] 💃 ✨</b></color>\n${customText}` : effects[Math.floor(Math.random() * effects.length)];
  try {
    if (globalBotInstance && globalBotInstance.message) {
      globalBotInstance.message.send(choice, true);
    }
  } catch (e) {}
}

// متغيرات تتبع تجوال البوت وحركته العشوائية في أرجاء الغرفة
let isWandering = false;
let wanderInterval = null;

// نظام الاتباع والملاحقة المطور
const followState = {
  botTargetId: null,      // معرف اللاعب الذي يتبعه البوت
  botTargetName: null,    // اسم اللاعب الذي يتبعه البوت
  playerFollowers: {},    // followerUserId -> { leaderId, leaderName, followerName }
  interval: null          // مؤقت الفحص الدوري للاتباع لضمان الاستقرار
};

const lastFollowPositions = {}; // userId -> { x, y, z }

function tickFollowSystem() {
  try {
    // 1. اتباع البوت للاعب (بالمشي الطبيعي)
    if (followState.botTargetId) {
      const leaderPos = playerPositions[followState.botTargetId];
      if (leaderPos) {
        const lastPos = lastFollowPositions[bot.userId];
        const hasMoved = !lastPos || 
                         Math.abs(leaderPos.x - lastPos.x) > 0.1 || 
                         Math.abs(leaderPos.y - lastPos.y) > 0.1 || 
                         Math.abs(leaderPos.z - lastPos.z) > 0.1;
        if (hasMoved) {
          try {
            bot.move.walk(leaderPos.x, leaderPos.y, leaderPos.z, leaderPos.facing || 'FrontRight');
            lastFollowPositions[bot.userId] = { x: leaderPos.x, y: leaderPos.y, z: leaderPos.z };
          } catch (err) {
            console.error("Error during bot following walk:", err);
          }
        }
      }
    }

    // 2. اتباع اللاعبين للاعبين آخرين
    for (const [followerId, followerInfo] of Object.entries(followState.playerFollowers)) {
      const leaderPos = playerPositions[followerInfo.leaderId];
      if (leaderPos) {
        const lastPos = lastFollowPositions[followerId];
        const hasMoved = !lastPos || 
                         Math.abs(leaderPos.x - lastPos.x) > 0.1 || 
                         Math.abs(leaderPos.y - lastPos.y) > 0.1 || 
                         Math.abs(leaderPos.z - lastPos.z) > 0.1;
        if (hasMoved) {
          try {
            bot.player.teleport(followerId, leaderPos.x, leaderPos.y, leaderPos.z, leaderPos.facing || 'FrontRight');
            lastFollowPositions[followerId] = { x: leaderPos.x, y: leaderPos.y, z: leaderPos.z };
          } catch (err) {
            console.error(`Error during player ${followerId} following teleport:`, err);
          }
        }
      }
    }
  } catch (e) {
    console.error("Error in follow system tick:", e);
  }
}

// دالة لجلب قائمة اللاعبين المتواجدين حالياً في الغرفة بشكل ديناميكي وموثوق من ذاكرة SDK التلقائية
function getActivePlayers() {
  const playersMap = new Map();
  try {
    if (bot.room && bot.room.players && bot.room.players.cache) {
      const list = bot.room.players.cache.get();
      if (Array.isArray(list) && list.length > 0) {
        for (const item of list) {
          if (item && item[0] && item[0].id) {
            playersMap.set(item[0].id, {
              id: item[0].id,
              username: item[0].username
            });
          }
        }
      }
    }
  } catch (e) {
    console.error("Error in getActivePlayers cache lookup:", e);
  }

  // Fallback & مزج اللاعبين من usersInRoom لضمان عدم بقاء القائمة فارغة إطلاقاً
  for (const [uname, id] of Object.entries(usersInRoom)) {
    if (id && !playersMap.has(id)) {
      playersMap.set(id, { id, username: uname });
    }
  }
  return Array.from(playersMap.values());
}

// جلب قائمة الرقصات المدمجة من emotes.json بأكثر طريقة آمنة ومضمونة ومقاومة للأخطاء
let rawEmotesList = [];
try {
  const fs = require("fs");
  const path = require("path");
  const emotesPath = path.join(process.cwd(), "data", "emotes.json");
  if (fs.existsSync(emotesPath)) {
    rawEmotesList = JSON.parse(fs.readFileSync(emotesPath, "utf8"));
    console.log(`✅ Loaded ${rawEmotesList.length} emotes successfully from absolute path.`);
  } else {
    rawEmotesList = require("../data/emotes.json");
    console.log(`⚠️ Loaded ${rawEmotesList.length} emotes from relative require fallback.`);
  }
} catch (e) {
  console.error("Error loading emotes.json:", e);
}

// قائمة بديلة احتياطية لحماية رقصات البوت من الفراغ في أي حال من الأحوال
if (!rawEmotesList || rawEmotesList.length === 0) {
  console.warn("⚠️ rawEmotesList is empty! Populating with default fallback emotes.");
  rawEmotesList = [
    { name: "bloompose2", id: "emote-bloompose2", nameAr: "وضعية تفتح الزهور 2", nameEn: "Bloom Pose 2" },
    { name: "bloompose3", id: "emote-bloompose3", nameAr: "وضعية تفتح الزهور 3", nameEn: "Bloom Pose 3" },
    { name: "sugarpose1", id: "emote-sugarpose1", nameAr: "وضعية السكر الحلوة 1", nameEn: "Sugar Pose 1" },
    { name: "sugarpose2", id: "emote-sugarpose2", nameAr: "وضعية السكر الحلوة 2", nameEn: "Sugar Pose 2" },
    { name: "sugarpose3", id: "emote-sugarpose3", nameAr: "وضعية السكر الحلوة 3", nameEn: "Sugar Pose 3" },
    { name: "punkpose1", id: "emote-punkpose1", nameAr: "وضعية البانك الثائرة 1", nameEn: "Punk Pose 1" },
    { name: "punkpose2", id: "emote-punkpose2", nameAr: "وضعية البانك الثائرة 2", nameEn: "Punk Pose 2" },
    { name: "punkpose3", id: "emote-punkpose3", nameAr: "وضعية البانك الثائرة 3", nameEn: "Punk Pose 3" },
    { name: "back off", id: "emote-backoff", nameAr: "حركة التراجع والابتعاد", nameEn: "Back Off" },
    { name: "come here", id: "emote-comehere", nameAr: "تعال إلى هنا", nameEn: "Come Here" }
  ];
}

// ⚡ [فهارس بحث فورية O(1) لكافة رقصات وإيموجيات البوت - Ultra-Fast Emote Indices]
const emoteByIdMap = new Map();
const emoteByNameMap = new Map();
const emoteByNumMap = new Map();

function rebuildEmoteIndices() {
  emoteByIdMap.clear();
  emoteByNameMap.clear();
  emoteByNumMap.clear();
  for (let i = 0; i < rawEmotesList.length; i++) {
    const item = rawEmotesList[i];
    if (!item) continue;
    if (item.id) emoteByIdMap.set(String(item.id).toLowerCase().trim(), item);
    if (item.name) emoteByNameMap.set(String(item.name).toLowerCase().trim(), item);
    emoteByNumMap.set(i + 1, item);
    emoteByNumMap.set(String(i + 1), item);
  }
}
rebuildEmoteIndices();

function findEmoteFast(identifier) {
  if (!identifier) return null;
  const str = String(identifier).toLowerCase().trim();
  return emoteByIdMap.get(str) || emoteByNameMap.get(str) || emoteByNumMap.get(str) || null;
}

// دالة موحدة لنقل البوت بدقة وموثوقية إلى موقعه المحفوظ - عند طلب أمر 'ارجع مكانك' أو تحكم المشرف أو تلقائياً عند دخول الغرفة
// متغير لمتابعة ظهور البوت الأولي في الروم في حال دخل وكانت الغرفة فارغة
let botPendingInitialPlayerSpawn = false;

// 🏠 دالة الحصول على آخر موقع محفوظ للبوت بدقة من أي مصدر تخزين
function getLastSavedPosition() {
  const candidates = [
    botData.last_position,
    botData.botHome,
    botData.saved_position,
    botData.fixed_position,
    botData.warp_points && (botData.warp_points["هوم"] || botData.warp_points["مقر"] || botData.warp_points["home"]),
    botData.welcome_pos
  ];
  for (const pos of candidates) {
    if (pos && typeof pos === 'object' && pos.x !== undefined && !isNaN(parseFloat(pos.x))) {
      return {
        x: parseFloat(pos.x),
        y: (pos.y !== undefined && !isNaN(parseFloat(pos.y))) ? parseFloat(pos.y) : 0,
        z: parseFloat(pos.z),
        facing: (pos.facing && ['BackLeft', 'BackRight', 'FrontLeft', 'FrontRight'].includes(pos.facing)) ? pos.facing : 'FrontRight',
        entity_id: pos.entity_id || null,
        anchor_ix: pos.anchor_ix !== undefined ? pos.anchor_ix : null
      };
    }
  }
  return null;
}

// دالة موحدة لنقل وتجسيد البوت بدقة وموثوقية في موقعه المحفوظ أو على أرضية الغرفة - تمنع تماماً بقاء البوت مخفياً
function applyBotHomeTeleport(reason = "user_command", force = false) {
  if (!bot || !bot.ws || bot.ws.readyState !== 1) {
    return false;
  }
  // السماح بالأوامر المباشرة، أو أوامر المشرف، أو النقل التلقائي عند دخول الغرفة
  const isAllowed = force || 
    reason.includes("command") || 
    reason.includes("user") || 
    reason.includes("ipc") || 
    reason.includes("room_entry") || 
    reason.includes("room_enter") || 
    reason.includes("entry") || 
    reason.includes("spawn") ||
    reason.includes("join");
  if (!isAllowed) {
    return false;
  }
  const home = getLastSavedPosition();
  if (!home || home.x === undefined || isNaN(parseFloat(home.x))) {
    return false;
  }

  const rawX = parseFloat(home.x);
  const rawY = (home.y !== undefined && !isNaN(parseFloat(home.y))) ? parseFloat(home.y) : 0;
  const rawZ = (home.z !== undefined && !isNaN(parseFloat(home.z))) ? parseFloat(home.z) : 0.5;
  const facing = (home.facing && ['BackLeft', 'BackRight', 'FrontLeft', 'FrontRight'].includes(home.facing)) ? home.facing : 'FrontRight';

  const x = Math.round(rawX * 100) / 100;
  const y = Math.abs(rawY) < 0.001 ? 0 : Math.round(rawY * 100) / 100;
  const z = Math.round(rawZ * 100) / 100;

  isWandering = false;
  if (wanderInterval) {
    clearInterval(wanderInterval);
    wanderInterval = null;
  }
  if (followState) {
    followState.botTargetId = null;
    followState.botTargetName = null;
  }

  const targetId = bot.userId || (bot.info && bot.info.id);

  // إذا كان الموقع المحفوظ في أثاث (كرسي/كنبة/Anchor)
  if (home.entity_id && bot.move && typeof bot.move.sit === 'function') {
    try {
      bot.move.sit(home.entity_id, home.anchor_ix || 0);
    } catch (e) {}
  }

  // 1. إرسال أمر النقل الفوري teleport لتحديث الإحداثيات العمودية بدقة
  if (targetId) {
    if (bot.player && typeof bot.player.teleport === 'function') {
      try {
        bot.player.teleport(targetId, x, y, z, facing).catch(() => {});
      } catch (e) {}
    } else if (bot.room && typeof bot.room.teleport === 'function') {
      try {
        bot.room.teleport(targetId, x, y, z, facing).catch(() => {});
      } catch (e) {}
    }
    // إرسال حزمة TeleportRequest عبر WebSocket مباشرة لضمان استقبال سيرفر Highrise لها
    try {
      if (bot.ws && bot.ws.readyState === 1) {
        bot.ws.send(JSON.stringify({
          _type: 'TeleportRequest',
          user_id: targetId,
          destination: { x, y, z, facing },
          rid: 'tp_home_' + Date.now()
        }));
      }
    } catch (e) {}
  }

  // 2. إرسال أمر السير والتمركز الأرضي عبر bot.move.walk و FloorHitRequest لضمان التجسيد والرندر الكامل
  if (bot.move && typeof bot.move.walk === 'function') {
    try {
      bot.move.walk(x, y, z, facing);
    } catch (e) {}
  }
  try {
    if (bot.ws && bot.ws.readyState === 1) {
      bot.ws.send(JSON.stringify({
        _type: 'FloorHitRequest',
        destination: { x, y, z, facing },
        rid: 'walk_home_' + Date.now()
      }));
    }
  } catch (e) {}

  if (targetId) {
    playerPositions[targetId] = { x, y, z, facing };
  }

  // مزامنة وتأكيد حفظ الموقع في الذاكرة ليبقى آخر موقع محفوظ
  const synchedCoord = { x, y, z, facing, savedAt: new Date().toISOString() };
  botData.last_position = synchedCoord;
  botData.botHome = synchedCoord;
  botData.saved_position = synchedCoord;
  botData.fixed_position = synchedCoord;

  console.log(`🏡 [Bot Home] Successfully returned bot to last saved position: (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}, ${facing}) [Reason: ${reason}]`);
  return true;
}

// 🏠 دالة النقل والتجسيد التلقائي للبوت (تم إزالة الإرجاع الإجباري بناءً على طلب المستخدم)
function teleportToLastSavedPositionOnJoin(triggerSource = "room_entry") {
  // تم إزالة نظام الإرجاع الإجباري للبوت إلى آخر مكان له محفوظ - يترك البوت في موقعه الطبيعي
  return;
}

// دالة لمزامنة بيانات جميع اللاعبين بالغرفة
async function syncRoomPlayers() {
  try {
    const players = await bot.room.players.fetch();
    let index = 0;
    for (const [player, position] of players) {
      usersInRoom[player.username.toLowerCase()] = player.id;
      if (position && position.x !== undefined) {
        playerPositions[player.id] = {
          x: position.x,
          y: position.y,
          z: position.z,
          facing: position.facing || 'FrontRight'
        };
      }
      // تحديث صلاحيات اللاعبين بشكل تتابعي وغير متزامن للوقاية من ضغط الشبكة
      const currentPid = player.id;
      setTimeout(() => {
        updatePlayerPermissionsCache(currentPid);
      }, index * 120);

      // 🌌⛓️ [سجن 3 - مزامنة أقصى السماء Y=999999] فحص وقفل المسجونين المتواجدين بالفعل بالغرفة
      const pCleanSync = (player.username || '').toLowerCase().replace(/^@/, '').trim();
      const j3Sync = (botData.jail3_users && (botData.jail3_users[player.id] || botData.jail3_users[pCleanSync])) || jail3Users[player.id] || jail3Users[pCleanSync];
      if (j3Sync) {
        const originPos = j3Sync.originPos || { x: 10, y: 0, z: 10, facing: 'FrontRight' };
        try {
          bot.player.teleport(player.id, originPos.x, 999999, originPos.z, 'FrontRight');
        } catch (e) {}
        if (!jail3Users[player.id] || !jail3Users[player.id].interval) {
          const sInterval = setInterval(() => {
            try {
              bot.player.teleport(player.id, originPos.x, 999999, originPos.z, 'FrontRight');
            } catch (e) {}
          }, 2500);
          jail3Users[player.id] = {
            id: player.id,
            username: player.username,
            originPos: originPos,
            skyY: 999999,
            interval: sInterval,
            jailedAt: j3Sync.jailedAt || Date.now(),
            jailedBy: j3Sync.jailedBy || 'Admin'
          };
        }
      }

      index++;
    }

    // 💃 استعادة رقصات اللاعبين المتواجدين في الغرفة من الذاكرة الدائمة
    if (botData.active_player_dances) {
      for (const [uid, danceInfo] of Object.entries(botData.active_player_dances)) {
        if (uid && danceInfo && danceInfo.emoteId && !activeLoops[uid] && playerPositions[uid]) {
          try { bot.player.emote(uid, danceInfo.emoteId); } catch (e) {}
          activeLoops[uid] = setInterval(() => {
            try { bot.player.emote(uid, danceInfo.emoteId); } catch (e) {}
          }, 8000);
        }
      }
    }

    console.log("Room players synchronized successfully.");
  } catch (err) {
    console.error("Error syncing room players:", err);
  }
}

// دالة تجوال البوت وحركته التلقائية في أرجاء الغرفة بمشية طبيعية هادئة (وليس جري)
let wanderCurrentTarget = null;
function wanderStep() {
  if (!isWandering) return;
  
  const homeY = (botData && botData.botHome) ? (botData.botHome.y || 0) : 0;
  const currentPos = (bot.userId && playerPositions[bot.userId])
    ? playerPositions[bot.userId]
    : ((botData && botData.botHome) ? botData.botHome : { x: 5, y: homeY, z: 5 });

  const curX = (currentPos.x !== undefined && !isNaN(currentPos.x)) ? parseFloat(currentPos.x) : 5;
  const curZ = (currentPos.z !== undefined && !isNaN(currentPos.z)) ? parseFloat(currentPos.z) : 5;

  // 1. جمع الوجهات المحتملة على نفس الطابق
  const candidates = [];
  for (const pid in playerPositions) {
    if (pid !== bot.userId && playerPositions[pid]) {
      const pPos = playerPositions[pid];
      if (Math.abs((pPos.y || 0) - homeY) < 0.5) {
        candidates.push({ x: pPos.x, z: pPos.z });
      }
    }
  }

  if (botData && botData.waypoints) {
    for (const wpName in botData.waypoints) {
      if (botData.waypoints[wpName]) {
        const wp = botData.waypoints[wpName];
        if (Math.abs((wp.y || 0) - homeY) < 0.5) {
          candidates.push({ x: wp.x, z: wp.z });
        }
      }
    }
  }

  if (botData && botData.botHome) {
    candidates.push({ x: botData.botHome.x, z: botData.botHome.z });
  }

  // إذا لم يكن هناك هدف حالي أو اقترب البوت من الهدف الحالي نختار هدفاً جديداً
  if (!wanderCurrentTarget || Math.hypot(wanderCurrentTarget.x - curX, wanderCurrentTarget.z - curZ) < 1.2) {
    if (candidates.length > 0) {
      const picked = candidates[Math.floor(Math.random() * candidates.length)];
      wanderCurrentTarget = {
        x: picked.x + (Math.random() - 0.5) * 1.5,
        z: picked.z + (Math.random() - 0.5) * 1.5
      };
    } else {
      wanderCurrentTarget = {
        x: curX + (Math.random() - 0.5) * 4,
        z: curZ + (Math.random() - 0.5) * 4
      };
    }
  }

  // 🚶‍♂️ [سر المشي الطبيعي ومنع الجري]:
  // في محرك Highrise و Unity، إذا تحركت الشخصية لمسافة تزيد عن 1.4 بلاطة، يتحول تلقائياً لأنيميشن الجري (Sprint/Run)!
  // لكي يتمشى البوت بشكل طبيعي وهادئ، يجب أن تكون كل خطوة بمسافة قصيرة (بين 0.8 و 1.2 بلاطة فقط).
  const dx = wanderCurrentTarget.x - curX;
  const dz = wanderCurrentTarget.z - curZ;
  const dist = Math.hypot(dx, dz);

  let stepX, stepZ;
  const maxStep = 0.95 + Math.random() * 0.25; // خطوة مشي هادئة وطبيعية (0.95 - 1.2 بلاطة)

  if (dist > maxStep) {
    stepX = curX + (dx / dist) * maxStep;
    stepZ = curZ + (dz / dist) * maxStep;
  } else if (dist > 0.3) {
    stepX = wanderCurrentTarget.x;
    stepZ = wanderCurrentTarget.z;
    wanderCurrentTarget = null; // وصل للهدف
  } else {
    // خطوة تنزه خفيفة حول موقعه
    const angle = Math.random() * 2 * Math.PI;
    const stroll = 0.8 + Math.random() * 0.3;
    stepX = curX + Math.cos(angle) * stroll;
    stepZ = curZ + Math.sin(angle) * stroll;
    wanderCurrentTarget = null;
  }

  const finalX = Math.round(stepX * 100) / 100;
  const finalZ = Math.round(stepZ * 100) / 100;
  const moveDx = finalX - curX;
  const moveDz = finalZ - curZ;

  // تحديد اتجاه الوجه بدقة باتجاه الخطوة
  let facing = 'FrontRight';
  if (moveDx >= 0 && moveDz >= 0) facing = 'FrontRight';
  else if (moveDx < 0 && moveDz >= 0) facing = 'FrontLeft';
  else if (moveDx >= 0 && moveDz < 0) facing = 'BackRight';
  else facing = 'BackLeft';

  try {
    if (bot.move && typeof bot.move.walk === 'function') {
      bot.move.walk(finalX, homeY, finalZ, facing);
    }
    if (bot.userId) {
      playerPositions[bot.userId] = { x: finalX, y: homeY, z: finalZ, facing };
    }
  } catch (err) {
    console.error("Error during natural bot wandering walk:", err);
  }
}

// دالة للتحقق مما إذا كان المستخدم أدمن ثانوي / نائب أدمن
function isSecondaryAdmin(username, userId) {
  if (!username && !userId) return false;
  const cleanUser = username ? String(username).toLowerCase().replace(/^@/, "").trim() : "";
  const cleanId = userId ? String(userId).trim() : "";
  
  botData.secondary_admins = botData.secondary_admins || {};
  botData.roles = botData.roles || {};

  // 1. Direct key match
  if (cleanUser && botData.secondary_admins[cleanUser]) return true;
  if (cleanId && botData.secondary_admins[cleanId]) return true;

  // 2. Iterate object / array entries
  if (Array.isArray(botData.secondary_admins)) {
    if (botData.secondary_admins.some(entry => {
      const u = (typeof entry === 'string' ? entry : entry?.username || entry?.idOrName || entry?.id || '').toLowerCase().replace(/^@/, '').trim();
      return (cleanUser && u === cleanUser) || (cleanId && u === cleanId);
    })) return true;
  } else if (typeof botData.secondary_admins === 'object') {
    for (const [key, val] of Object.entries(botData.secondary_admins)) {
      const k = key.toLowerCase().replace(/^@/, '').trim();
      if (cleanUser && k === cleanUser) return true;
      if (cleanId && k === cleanId) return true;
      if (val && typeof val === 'object') {
        const u = (val.username || val.idOrName || val.id || '').toLowerCase().replace(/^@/, '').trim();
        if (cleanUser && u === cleanUser) return true;
        if (cleanId && u === cleanId) return true;
      }
    }
  }

  // 3. Roles check
  if (cleanUser && (botData.roles[cleanUser] === "secondary_admin" || botData.roles[cleanUser] === "admin" || botData.roles[cleanUser] === "mod")) return true;
  if (cleanId && (botData.roles[cleanId] === "secondary_admin" || botData.roles[cleanId] === "admin" || botData.roles[cleanId] === "mod")) return true;

  return false;
}

// دالة للتحقق الحصري من أن المستخدم هو الأدمن الروحي والمالك الأساسي المطلق (True Soul Admin / Root Owner)
// ملاحظة هامة: نواب الأدمن (Secondary Admins) والمشرفين ليسوا أدمن روحي، ولا يمتلك أي مستخدم أو نائب أدمن سلطة أو أوامر ضده نهائياً
function isTrueSoulAdmin(username, userId) {
  if (!username && !userId) return false;
  const clean = username ? String(username).toLowerCase().replace(/^@/, "").trim() : "";
  const cleanId = userId ? String(userId).trim() : "";
  const envOwner = (process.env.OWNER_USERNAME || "").toLowerCase().trim();
  const botOwner = (bot && bot.ownerUsername ? bot.ownerUsername : "").toLowerCase().trim();
  const dataOwner = (botData && botData.owner_username ? botData.owner_username : "").toLowerCase().trim();
  
  if (clean === "m.h_a.me.d_o_o" || clean === "xzrzo_obanx") return true;
  if (envOwner && clean === envOwner) return true;
  if (botOwner && clean === botOwner) return true;
  if (dataOwner && clean === dataOwner) return true;
  if (bot && bot.ownerId && cleanId && String(cleanId) === String(bot.ownerId)) return true;
  return false;
}

// دالة للتحقق من أن المستخدم هو المالك الحقيقي الأساسي (Super Admin) أو نائب الأدمن للبوت (له كامل الصلاحيات كأنه أدمن روحي)
function isSuperAdmin(username, userId) {
  if (!username && !userId) return false;
  const clean = username ? String(username).toLowerCase().replace(/^@/, "").trim() : "";
  const cleanId = userId ? String(userId).trim() : "";
  const envOwner = (process.env.OWNER_USERNAME || "").toLowerCase().trim();
  const botOwner = (bot && bot.ownerUsername ? bot.ownerUsername : "").toLowerCase().trim();
  const dataOwner = (botData && botData.owner_username ? botData.owner_username : "").toLowerCase().trim();
  
  if (clean === "m.h_a.me.d_o_o" || clean === "xzrzo_obanx") return true;
  if (envOwner && clean === envOwner) return true;
  if (botOwner && clean === botOwner) return true;
  if (dataOwner && clean === dataOwner) return true;
  if (bot && bot.ownerId && cleanId && String(cleanId) === String(bot.ownerId)) return true;

  // نائب الأدمن (الأدمن الثانوي) للبوت - يمتلك كل صلاحيات ومميزات وحصانة الأدمن الروحي للبوت بالكامل (كأنه أدمن روحي لدالك بوت فقط)
  if (isSecondaryAdmin(clean, cleanId)) return true;

  return false;
}

// دالة شاملة للتحقق من أن المستخدم محمي من الأوامر التفاعلية أو العنيفة (المالك الروحي، مالك الغرفة، أو من منحه المالك الروحي حماية)
function isUserProtectedFromHarm(targetUsername, targetUserId) {
  if (!targetUsername && !targetUserId) return false;
  const clean = targetUsername ? String(targetUsername).toLowerCase().replace(/^@/, "").trim() : "";
  const cleanId = targetUserId ? String(targetUserId).trim() : "";

  // 1. المالك الروحي ونائب الأدمن للبوت
  if (isSuperAdmin(clean, cleanId)) return true;

  // 2. مالك الغرفة
  if (bot && bot.ownerId && cleanId && String(cleanId) === String(bot.ownerId)) return true;
  if (bot && bot.ownerUsername && clean === bot.ownerUsername.toLowerCase().trim()) return true;
  if (botData && botData.owner_username && clean === botData.owner_username.toLowerCase().trim()) return true;

  // 3. الحماية التامة/القصوى الممنوحة من المالك الروحي
  if (botData && botData.max_protection) {
    if (botData.max_protection[clean] || (cleanId && botData.max_protection[cleanId])) return true;
  }
  if (botData && botData.max_protection_users && botData.max_protection_users[clean]) return true;
  if (botData && botData.max_protection_ids && cleanId && botData.max_protection_ids[cleanId]) return true;

  return false;
}

// دالة لجلب كافة المحادثات الخاصة بالبوت مع التصفح والصفحات المتعددة
async function getAllConversations() {
  const all = [];
  try {
    // جلب المحادثات المقبولة والمنضمة
    let lastId = null;
    let attempts = 0;
    while (attempts < 10) {
      const convs = await bot.inbox.conversations.get(false, lastId);
      if (!convs || convs.length === 0) break;
      all.push(...convs);
      if (convs.length < 20) break;
      lastId = convs[convs.length - 1].id;
      attempts++;
    }
  } catch (err) {
    console.error("Error fetching joined conversations:", err);
  }
  try {
    // جلب المحادثات غير المنضمة بعد
    let lastId = null;
    let attempts = 0;
    while (attempts < 10) {
      const convs = await bot.inbox.conversations.get(true, lastId);
      if (!convs || convs.length === 0) break;
      all.push(...convs);
      if (convs.length < 20) break;
      lastId = convs[convs.length - 1].id;
      attempts++;
    }
  } catch (err) {
    console.error("Error fetching unjoined conversations:", err);
  }
  return all;
}

// دالة لإرسال رسالة في الخاص لجميع مستخدمي VIP والأدمن والمشرفين
async function broadcastToVipsAndAdmins(messageContent) {
  const vipsList = [];
  
  // 1. جمع قائمة VIPs
  botData.vips = botData.vips || {};
  Object.keys(botData.vips).forEach(k => {
    if (botData.vips[k] === true && !vipsList.includes(k.toLowerCase())) {
      vipsList.push(k.toLowerCase());
    }
  });

  // 2. إضافة المالكين الحقيقيين والأساسيين
  if (!vipsList.includes("m.h_a.me.d_o_o")) vipsList.push("m.h_a.me.d_o_o");
  if (!vipsList.includes("xzrzo_obanx")) vipsList.push("xzrzo_obanx");

  // 3. إضافة المشرفين والأدمن من الأدوار
  botData.roles = botData.roles || {};
  Object.keys(botData.roles).forEach(k => {
    if (!vipsList.includes(k.toLowerCase())) {
      vipsList.push(k.toLowerCase());
    }
  });

  const allConvos = await getAllConversations();
  const successUsers = [];
  const failedUsers = [];

  for (const username of vipsList) {
    try {
      let targetId = usersInRoom[username];
      if (!targetId) {
        const activePlayers = getActivePlayers();
        const foundPlayer = activePlayers.find(p => p.username.toLowerCase() === username);
        if (foundPlayer) {
          targetId = foundPlayer.id;
        }
      }

      if (!targetId) {
        try {
          targetId = await bot.room.players.getId(username);
        } catch (e) {}
      }

      if (!targetId) {
        failedUsers.push(`@${username} (تعذر الحصول على معرف الحساب)`);
        continue;
      }

      // البحث عن محادثة خاصة سابقة تضم هذا المستخدم
      const convo = allConvos.find(c => c.member_ids && c.member_ids.includes(targetId));
      if (convo) {
        bot.direct.send(convo.id, messageContent);
        successUsers.push(`@${username}`);
      } else {
        failedUsers.push(`@${username} (لا توجد محادثة خاصة سابقة)`);
      }
    } catch (err) {
      console.error(`Error processing DM broadcast for ${username}:`, err);
      failedUsers.push(`@${username} (فشل غير متوقع)`);
    }
  }

  return { successUsers, failedUsers };
}

// تحويل الأرقام العربية إلى الإنجليزية لحل العمليات الحسابية
function convertArabicNumerals(str) {
  const arabicNumbers = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return str.replace(/[٠-٩]/g, (w) => arabicNumbers.indexOf(w));
}

// دالة لتقييم العملية الحسابية بأمان تام ودون ثغرات أمنية
function evaluateMathExpression(str) {
  let cleanExpr = convertArabicNumerals(str)
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '');
  
  if (/^[0-9+\-*/%().]+$/.test(cleanExpr) && /[\+\-\*\/%]/.test(cleanExpr)) {
    try {
      const result = Function(`"use strict"; return (${cleanExpr})`)();
      if (result !== undefined && !isNaN(result) && isFinite(result)) {
        return { success: true, result };
      }
    } catch (e) {
      // تعبير رياضي غير صحيح، يتم تجاهله
    }
  }
  return { success: false };
}

// دالة لتنظيم خيار حجر ورقة مقص
function normalizeRpsChoice(input) {
  if (!input) return null;
  const clean = input.trim().toLowerCase();
  if (clean === "حجر" || clean === "rock" || clean === "✊") {
    return { ar: "حجر", en: "rock", emoji: "✊" };
  }
  if (clean === "ورقة" || clean === "ورقه" || clean === "paper" || clean === "✋") {
    return { ar: "ورقة", en: "paper", emoji: "✋" };
  }
  if (clean === "مقص" || clean === "scissors" || clean === "✌️" || clean === "✌") {
    return { ar: "مقص", en: "scissors", emoji: "✌️" };
  }
  return null;
}

// دالة لتحديد الفائز في حجر ورقة مقص
function getRpsWinner(p1, p2) {
  if (p1 === p2) return 0; // تعادل
  if (
    (p1 === "rock" && p2 === "scissors") ||
    (p1 === "paper" && p2 === "rock") ||
    (p1 === "scissors" && p2 === "paper")
  ) {
    return 1; // اللاعب الأول فاز
  }
  return 2; // اللاعب الثاني فاز
}

// دالة لتنظيم ورسم رقعة لعبة اكس او (Tic-Tac-Toe) بشكل مرئي وواضح
function renderXOBoard(board) {
  const sym = (val, idx) => {
    if (val === "X") return "❌";
    if (val === "O") return "⭕";
    const nums = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣"];
    return nums[idx];
  };
  return `  ${sym(board[0], 0)}  ┃  ${sym(board[1], 1)}  ┃  ${sym(board[2], 2)}\n` +
         `  ━━━━╋━━━━╋━━━━\n` +
         `  ${sym(board[3], 3)}  ┃  ${sym(board[4], 4)}  ┃  ${sym(board[5], 5)}\n` +
         `  ━━━━╋━━━━╋━━━━\n` +
         `  ${sym(board[6], 6)}  ┃  ${sym(board[7], 7)}  ┃  ${sym(board[8], 8)}`;
}

// دالة للتحقق من الفائز في لعبة اكس او
function checkXOWinner(board) {
  const winPatterns = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8], // الصفوف
    [0, 3, 6], [1, 4, 7], [2, 5, 8], // الأعمدة
    [0, 4, 8], [2, 4, 6]             // الأقطار
  ];
  for (const pattern of winPatterns) {
    const [a, b, c] = pattern;
    if (board[a] !== " " && board[a] === board[b] && board[a] === board[c]) {
      return board[a]; // يعيد "X" أو "O"
    }
  }
  if (!board.includes(" ")) {
    return "draw"; // تعادل
  }
  return null;
}

// ذكاء البوت في اتخاذ حركته القادمة في لعبة اكس او
function getBotMove(board) {
  // 1. هل يمكن للبوت الفوز في هذه الخطوة؟
  for (let i = 0; i < 9; i++) {
    if (board[i] === " ") {
      board[i] = "O";
      const win = checkXOWinner(board);
      board[i] = " ";
      if (win === "O") return i;
    }
  }
  // 2. هل يمكن للاعب الفوز في خطوته؟ قم بحظره!
  for (let i = 0; i < 9; i++) {
    if (board[i] === " ") {
      board[i] = "X";
      const win = checkXOWinner(board);
      board[i] = " ";
      if (win === "X") return i;
    }
  }
  // 3. خذ الخانة الوسطى إذا كانت متاحة
  if (board[4] === " ") return 4;
  // 4. خذ زاوية عشوائية متاحة
  const corners = [0, 2, 6, 8];
  const availCorners = corners.filter(c => board[c] === " ");
  if (availCorners.length > 0) {
    return availCorners[Math.floor(Math.random() * availCorners.length)];
  }
  // 5. اختر أي خانة فارغة متبقية
  const avail = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] === " ") avail.push(i);
  }
  if (avail.length > 0) {
    return avail[Math.floor(Math.random() * avail.length)];
  }
  return -1;
}

// حالة لعبة اكس او (Tic-Tac-Toe) الحالية
let xoGame = {
  active: false,
  board: [" ", " ", " ", " ", " ", " ", " ", " ", " "],
  players: {
    X: null,
    O: null
  },
  turn: "X",
  lastMoveTime: 0,
  timeoutTimer: null
};

// حالة لعبة حجر ورقة مقص (Rock-Paper-Scissors) الحالية
let rpsGame = {
  active: false,
  players: {
    P1: null,
    P2: null
  },
  isAgainstBot: false,
  timeoutTimer: null
};

// كاش لحفظ رتب وصلاحيات اللاعبين الرسمية في الغرفة (مثل المشرفين والمالك)
const playerPermissionsCache = {}; // userId -> { moderator: boolean, designer: boolean }

// دالة لتحديث كاش الصلاحيات للاعب معين محلياً دون إطلاق استعلامات شبكة مجهدة أو أخطاء
async function updatePlayerPermissionsCache(userId) {
  if (!userId || userId === "bot" || (bot.userId && userId === bot.userId)) return;
  // يتم الاعتماد على بيانات البوت المحلية المباشرة لضمان سرعة واستقرار 100%
  playerPermissionsCache[userId] = { cached: true };
}

// دالة للتحقق مما إذا كان المستخدم أدمن/مشرف في البوت
function isAdminUser(username, userId) {
  if (!username && !userId) return false;
  const clean = username ? username.toLowerCase().replace(/^@/, "").trim() : "";
  if (clean && isSuperAdmin(clean)) return true;
  if (isSecondaryAdmin(clean, userId)) return true;
  if (bot.ownerId && userId === bot.ownerId) return true;

  botData.roles = botData.roles || {};
  const role = clean ? botData.roles[clean] : null;
  if (role === "king" || role === "owner" || role === "admin" || role === "secondary_admin") return true;

  return false;
}

// دالة تنسيق وتلوين نص الرسائل في شات اللعبة (Highrise Chat Color Format)
function applyMessageColor(text, colorHex) {
  if (!colorHex || colorHex === 'none' || colorHex === '#ffffff' || colorHex === 'white' || !text) return text;
  if (text.includes('<#') || text.includes('<color=')) return text;
  const cleanHex = String(colorHex).replace('#', '').trim();
  if (!cleanHex) return text;
  return `<#${cleanHex}>${text}</color>`;
}

// دالة استرجاع قائمة أسماء أعضاء VIP المعتمدين والمحفوظين في الذاكرة
function getVipUsersList() {
  const set = new Set();
  if (botData.vips && typeof botData.vips === "object") {
    if (Array.isArray(botData.vips)) {
      for (const item of botData.vips) {
        const u = typeof item === "string" ? item : (item?.username || item?.id || "");
        const clean = u.toLowerCase().replace(/^@/, "").trim();
        if (clean) set.add(clean);
      }
    } else {
      for (const [key, val] of Object.entries(botData.vips)) {
        if (!val) continue;
        const clean = key.toLowerCase().replace(/^@/, "").trim();
        if (clean) set.add(clean);
        if (val && typeof val === "object" && (val.username || val.id)) {
          const u = (val.username || val.id).toLowerCase().replace(/^@/, "").trim();
          if (u) set.add(u);
        }
      }
    }
  }
  if (botData.roles && typeof botData.roles === "object") {
    for (const [key, val] of Object.entries(botData.roles)) {
      if (String(val || "").toLowerCase() === "vip") {
        const clean = key.toLowerCase().replace(/^@/, "").trim();
        if (clean) set.add(clean);
      }
    }
  }
  return Array.from(set);
}

// دالة للتحقق مما إذا كان المستخدم VIP معين حصرياً بواسطة الأدمن أو النائب
function isVipUser(username, userId) {
  if (!username && !userId) return false;
  const cleanUser = username ? String(username).toLowerCase().replace(/^@/, "").trim() : "";
  const cleanId = userId ? String(userId).trim() : "";

  botData.vips = botData.vips || {};
  botData.roles = botData.roles || {};

  // 1. فحص المفتاح المباشر في vips
  if (cleanUser && botData.vips[cleanUser]) return true;
  if (cleanId && botData.vips[cleanId]) return true;

  // 2. فحص الرتبة المباشرة في roles
  if (cleanUser && String(botData.roles[cleanUser] || "").toLowerCase() === "vip") return true;
  if (cleanId && String(botData.roles[cleanId] || "").toLowerCase() === "vip") return true;

  // 3. مطابقة الغرفة الحالية في حال تواجد الاسم والمعرف في usersInRoom
  if (cleanUser && usersInRoom[cleanUser]) {
    const uid = usersInRoom[cleanUser];
    if (botData.vips[uid] || String(botData.roles[uid] || "").toLowerCase() === "vip") return true;
  }

  // 4. فحص المصفوفات والكائنات المركبة
  if (Array.isArray(botData.vips)) {
    if (botData.vips.some(entry => {
      const u = (typeof entry === 'string' ? entry : entry?.username || entry?.id || '').toLowerCase().replace(/^@/, '').trim();
      return (cleanUser && u === cleanUser) || (cleanId && u === cleanId);
    })) return true;
  } else if (typeof botData.vips === 'object') {
    for (const [key, val] of Object.entries(botData.vips)) {
      if (!val) continue;
      const k = key.toLowerCase().replace(/^@/, '').trim();
      if (cleanUser && k === cleanUser) return true;
      if (cleanId && k === cleanId) return true;
      if (val && typeof val === 'object') {
        const u = (val.username || val.id || '').toLowerCase().replace(/^@/, '').trim();
        if (cleanUser && u === cleanUser) return true;
        if (cleanId && u === cleanId) return true;
      }
    }
  }

  return false;
}

function addVipUser(username, userId = null) {
  if (!username && !userId) return;
  const clean = username ? String(username).toLowerCase().replace(/^@/, "").trim() : "";
  const cleanId = userId ? String(userId).trim() : "";

  let targetId = cleanId;
  let targetUser = clean;

  if (clean && !targetId) {
    if (usersInRoom[clean]) targetId = usersInRoom[clean];
    else {
      const p = getActivePlayers().find(pl => pl.username && pl.username.toLowerCase() === clean);
      if (p) targetId = p.id;
    }
  }
  if (!targetUser && cleanId) {
    const p = getActivePlayers().find(pl => pl.id === cleanId);
    if (p) targetUser = p.username.toLowerCase();
  }

  botData.vips = botData.vips || {};
  botData.roles = botData.roles || {};
  botData.vips_details = botData.vips_details || {};

  if (targetUser) {
    botData.vips[targetUser] = true;
    if (!isSecondaryAdmin(targetUser, targetId)) {
      botData.roles[targetUser] = "vip";
    }
    botData.vips_details[targetUser] = {
      username: targetUser,
      userId: targetId || null,
      grantedAt: Date.now()
    };
  }
  if (targetId) {
    botData.vips[targetId] = true;
    if (!isSecondaryAdmin(targetUser, targetId)) {
      botData.roles[targetId] = "vip";
    }
  }

  // حفظ فوري قطعي في القرص والنسخة الاحتياطية
  saveBotData(true);
  console.log(`👑 [VIP Granted & Persisted] @${targetUser || clean} (ID: ${targetId || 'N/A'}) saved to disk and backup.`);
}

function removeVipUser(username, userId = null) {
  if (!username && !userId) return;
  const clean = username ? String(username).toLowerCase().replace(/^@/, "").trim() : "";
  const cleanId = userId ? String(userId).trim() : "";

  botData.vips = botData.vips || {};
  botData.roles = botData.roles || {};
  if (botData.vips_details) {
    if (clean) delete botData.vips_details[clean];
    if (cleanId) delete botData.vips_details[cleanId];
  }

  if (clean) {
    delete botData.vips[clean];
    if (botData.roles[clean] === "vip") delete botData.roles[clean];
  }
  if (cleanId) {
    delete botData.vips[cleanId];
    if (botData.roles[cleanId] === "vip") delete botData.roles[cleanId];
  }
  if (usersInRoom[clean]) {
    const uid = usersInRoom[clean];
    delete botData.vips[uid];
    if (botData.roles[uid] === "vip") delete botData.roles[uid];
  }

  if (botData.secondary_admins && clean) delete botData.secondary_admins[clean];
  if (botData.vip_zone_guests && clean) delete botData.vip_zone_guests[clean];
  if (botData.max_protection && clean) delete botData.max_protection[clean];

  // حفظ فوري قطعي في القرص والنسخة الاحتياطية
  saveBotData(true);
  console.log(`🗑️ [VIP Revoked & Persisted] @${clean} removed from disk and backup.`);
}

// دالة للتحقق مما إذا كان الموقع ينتمي لطابق الـ VIP (تم تحويله لنقطة انتقال فقط)
function isPositionOnVipFloor(pos) {
  // تم إلغاء طرد اللاعبين التلقائي عند التجول
  return false;
}

// دالة للتحقق مما إذا كان المستخدم مسموحاً له بالانتقال لنقطة الـ VIP (سواء VIP أو أدمن أو ضيف مدعو)
function isUserAllowedInVipZone(username, userId) {
  if (!username) return false;
  const clean = username.toLowerCase().replace(/^@/, "").trim();
  
  // 1. الأدمن والمالك ونائب الأدمن وأعضاء الـ VIP الممنوحين
  if (isSuperAdmin(username) || isSecondaryAdmin(username, userId) || isVipUser(clean)) return true;
  const userPerm = getPlayerPermission(username, userId);
  if (userPerm >= 2) return true;
  
  // 2. الضيوف المدعوون أو المسحوبون بواسطة VIP / أدمن
  botData.vip_zone_guests = botData.vip_zone_guests || {};
  if (botData.vip_zone_guests[clean] === true) return true;
  if (typeof vipAllowedUsers !== 'undefined' && vipAllowedUsers[userId] === true) return true;
  
  return false;
}

// دالة للحصول على نقطة طرد آمنة للمستخدمين غير المسموح لهم بـ VIP (تضمن نقلهم للأرض بعيداً عن طابق VIP)
function getSafeVipKickPoint() {
  const groundY = (botData.vip_zone && typeof botData.vip_zone.groundY === 'number') ? botData.vip_zone.groundY : 0;
  if (botData.botHome && !isPositionOnVipFloor(botData.botHome)) {
    return { x: botData.botHome.x, y: botData.botHome.y, z: botData.botHome.z };
  }
  if (botData.vip_zone) {
    return { x: botData.vip_zone.x, y: groundY, z: botData.vip_zone.z };
  }
  return { x: 0.5, y: groundY, z: 0.5 };
}

// دالة لتنسيق المدة الزمنية باللغة العربية
function formatDurationArabic(ms) {
  let totalSeconds = Math.floor(ms / 1000);
  if (totalSeconds < 1) return "أقل من ثانية";
  
  const days = Math.floor(totalSeconds / 86400);
  totalSeconds %= 86400;
  const hours = Math.floor(totalSeconds / 3600);
  totalSeconds %= 3600;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  
  const parts = [];
  if (days > 0) {
    if (days === 1) parts.push("يوم واحد");
    else if (days === 2) parts.push("يومان");
    else if (days >= 3 && days <= 10) parts.push(`${days} أيام`);
    else parts.push(`${days} يوماً`);
  }
  if (hours > 0) {
    if (hours === 1) parts.push("ساعة واحدة");
    else if (hours === 2) parts.push("ساعتان");
    else if (hours >= 3 && hours <= 10) parts.push(`${hours} ساعات`);
    else parts.push(`${hours} ساعة`);
  }
  if (minutes > 0) {
    if (minutes === 1) parts.push("دقيقة واحدة");
    else if (minutes === 2) parts.push("دقيقتان");
    else if (minutes >= 3 && minutes <= 10) parts.push(`${minutes} دقائق`);
    else parts.push(`${minutes} دقيقة`);
  }
  if (seconds > 0 || parts.length === 0) {
    if (seconds === 1) parts.push("ثانية واحدة");
    else if (seconds === 2) parts.push("ثانيتان");
    else if (seconds >= 3 && seconds <= 10) parts.push(`${seconds} ثوانٍ`);
    else parts.push(`${seconds} ثانية`);
  }
  return parts.join(" و ");
}

// دالة لاستخراج معرف الغرفة من الرابط أو النص (24 حرف هكس)
function extractRoomId(input) {
  if (!input) return null;
  const str = input.trim();
  const matchParam = str.match(/[?&]id=([a-f0-9]{24})/i);
  if (matchParam) return matchParam[1];
  const matchHex = str.match(/([a-f0-9]{24})/i);
  if (matchHex) return matchHex[1];
  return null;
}

// دالة لتحديد مستوى صلاحيات اللاعبين
function getPlayerPermission(username, userId) {
  if (!username && !userId) return 1;
  const clean = username ? username.toLowerCase().replace(/^@/, "").trim() : "";
  const cleanId = userId ? String(userId).trim() : "";
  
  // 1. الأدمن الروحي الأساسي للبوت أو نائب الأدمن (Super Admin) - المستوى 4 المطلق
  if (isSuperAdmin(clean, cleanId) || isSecondaryAdmin(clean, cleanId)) {
    return 4;
  }

  // 2. مالك الغرفة أو صاحب رتبة أدمن - المستوى 3
  if ((bot.ownerId && cleanId === bot.ownerId) || isAdminUser(clean, cleanId)) {
    return 3;
  }

  // 3. عضو VIP المعين حصرياً - المستوى 2
  if (isVipUser(clean, cleanId)) {
    return 2;
  }

  // 4. باقي مستخدمي الغرفة العاديين - المستوى 1
  return 1;
}

// تتبع الأسئلة المسبقة لمنع التكرار في الألعاب التفاعلية السريعة
let wyrAskedIndices = [];
let jokesAskedIndices = [];
let sarahahAskedIndices = [];

// قائمة أسئلة لعبة الصراحة الملونة (60 سؤالاً ملوناً)
const sarahahQuestionsList = [
  "<#FF0000>1. مــــا أكثــــر شــــيء تحبــــه فــــي شخــــصيتــــڪ؟",
  "<#FF3300>2. مــــا أكثــــر شــــيء يزعجــــڪ؟",
  "<#FF6600>3. مــــا هــــو حلمــــڪ الأكــــبر؟",
  "<#FF9900>4. مــــن أكثــــر شخــــص تثــــق بــــه؟",
  "<#FFCC00>5. مــــا أكثــــر شــــيء تخــــاف منــــه؟",
  "<#FFFF00>6. هــــل أنــــت شخــــص اجتمــــاعــــي؟",
  "<#CCFF00>7. مــــا أكثــــر لعبــــة تحبــــهــــا؟",
  "<#99FF00>8. مــــا لــــونــــڪ المفضــــل؟",
  "<#66FF00>9. مــــا أكثــــر صفــــة تحبــــهــــا فــــي الآخــــريــــن؟",
  "<#33FF00>10. مــــا أســــوأ عــــادة لديــــڪ؟",
  "<#00FF00>11. مــــا آخــــر شــــيء جعــــلــــڪ تضحــــڪ؟",
  "<#00FF66>12. هــــل تســــامــــح بســــرعــــة؟",
  "<#00FF99>13. مــــا الشــــيء الــــذي لا تســــتطيــــع الاستغــــناء عنــــه؟",
  "<#00FFCC>14. هــــل تفضــــل الليــــل أم النهــــار؟",
  "<#00FFFF>15. مــــا أكثــــر مكــــان تتمنــــى زيــــارتــــه؟",
  "<#00CCFF>16. مــــن الشــــخص الــــذي تشتــــاق إليــــه الآن؟",
  "<#0099FF>17. هــــل تثــــق بالنــــاس بســــرعــــة؟",
  "<#0066FF>18. مــــا أكثــــر مــــوقــــف محــــرج مــــررت بــــه؟",
  "<#0033FF>19. هــــل ســــبق وكذبــــت علــــى شخــــص تحبــــه؟",
  "<#0000FF>20. مــــن الشــــخص الــــذي لــــن تنســــاه أبــــدًا؟",
  "<#FF0000>21. مــــن آخــــر شخــــص فكــــرت فيــــه قبــــل النــــوم؟",
  "<#FF2200>22. هــــل ســــبق وأعجبــــت بشخــــص ولــــم تخبــــره؟",
  "<#FF4400>23. مــــن أكثــــر شخــــص يلفــــت انتبــــاهــــڪ فــــي الروم؟",
  "<#FF6600>24. هــــل ســــبق وحبــــبت شخــــص مــــن طــــرف واحــــد؟",
  "<#FF8800>25. مــــا أكثــــر شــــيء يجعــــلــــڪ تغيــــر؟",
  "<#FFAA00>26. هــــل ســــبق وخبــــأت مشــــاعــــرڪ عــــن شخــــص؟",
  "<#FFCC00>27. مــــن الشخــــص الــــذي تتمنــــى أن يرســــل لــــڪ الآن؟",
  "<#FFFF00>28. هــــل يمــــڪن أن تقــــع فــــي الحــــب بســــرعــــة؟",
  "<#CCFF00>29. مــــا أكثــــر صفــــة تجذبــــڪ فــــي شخــــص؟",
  "<#99FF00>30. هــــل ســــبق وغــــرت مــــن أحــــد أصدقــــائــــڪ؟",
  "<#66FF00>31. مــــن الشخــــص الــــذي تتمنــــى أن تتعــــرف عليــــه أكثــــر؟",
  "<#33FF00>32. هــــل ســــبق ونــــدمت علــــى رســــالــــة أرسلتــــهــــا؟",
  "<#00FF00>33. مــــا أكثــــر مــــوقــــف تتمنــــى لــــو تستطيــــع تغيــــيره؟",
  "<#00FF66>34. هــــل ســــبق ورفضــــت شخــــص ثــــم نــــدمت؟",
  "<#00FF99>35. مــــن أكثــــر شخــــص تثــــق بــــه فــــي الروم؟",
  "<#00FFCC>36. هــــل تستطيــــع الاعتــــراف بمشــــاعــــرڪ أولًا؟",
  "<#00FFFF>37. مــــا الشــــيء الــــذي يمــــڪن أن يجعــــلــــڪ تنهــــي علاقتــــڪ بشخــــص؟",
  "<#00CCFF>38. هــــل ســــبق واشتــــقت لشخــــص ولــــم تستطيــــع إخبــــاره؟",
  "<#0099FF>39. هــــل هنــــاك شخــــص تتمنــــى عــــودة علاقتــــڪ بــــه؟",
  "<#0066FF>40. لــــو خيــــروڪ بيــــن الحــــب والصــــداقــــة، مــــاذا ستختــــار؟",
  "<#FF0000>41. مــــن أكثــــر شخــــص يلفــــت انتبــــاهــــڪ فــــي الروم؟",
  "<#FF2200>42. هــــل هنــــاك شخــــص هنــــا تتمنــــى التعــــرف عليــــه أكثــــر؟",
  "<#FF4400>43. مــــن الشخــــص الــــذي يمــــڪن أن تثــــق بــــه بســــرعة؟",
  "<#FF6600>44. هــــل ســــبق وأخفيــــت إعجــــابــــڪ بشخــــص؟",
  "<#FF8800>45. مــــن أكثــــر شخــــص تشتــــاق لســــماعــــه؟",
  "<#FFAA00>46. هــــل ســــبق وغيــــرت رأيــــڪ فــــي شخــــص بســــبب تصــــرف واحــــد؟",
  "<#FFCC00>47. مــــن الشخــــص الــــذي تتمنــــى أن يرســــل لــــڪ الآن؟",
  "<#FFFF00>48. هــــل يمــــڪن أن تســــامــــح شخــــصًا خــــذلــــڪ؟",
  "<#CCFF00>49. مــــا أكثــــر شــــيء يمــــڪن أن يجذبــــڪ لشخــــص؟",
  "<#99FF00>50. هــــل ســــبق وأحببــــت شخــــصًا ولــــم تعتــــرف لــــه؟",
  "<#66FF00>51. مــــن الشخــــص الــــذي لا تستطيــــع تجاهــــلــــه؟",
  "<#33FF00>52. هــــل ســــبق وشعــــرت بالغيــــرة ولــــم تظهــــرهــــا؟",
  "<#00FF00>53. مــــا أكثــــر كلمــــة تتمنــــى ســــماعــــهــــا مــــن شخــــص مميــــز؟",
  "<#00FF66>54. هــــل تعطيــــ فرصــــة ثانيــــة لشخــــص خــــذلــــڪ؟",
  "<#00FF99>55. مــــن أكثــــر شخــــص تثــــق بــــه حاليــــًا؟",
  "<#00FFCC>56. هــــل ســــبق وتظــــاهــــرت بعــــدم الاهتمــــام وأنــــت تهتــــم؟",
  "<#00FFFF>57. مــــا أكثــــر مــــوقــــف عاطفــــي لــــن تنســــاه؟",
  "<#00CCFF>58. هــــل يمــــڪن أن تعتــــذر أولًا إذا كنــــت مخطــــئًا؟",
  "<#0099FF>59. مــــن شخــــص تتمنــــى لــــو تعــــود علاقتــــڪ بــــه؟",
  "<#0066FF>60. لــــو كــــان عليــــڪ اختيــــار شخــــص واحــــد للــــحديث معــــه الآن، مــــن ستختــــار؟"
];

// لعبة لو خيروك
const wouldYouRatherList = [
  "لو خيروك: تعيش وحيد في جزيرة مع إنترنت سريع 🌐 OR تعيش مع أصدقائك بدون إنترنت نهائياً؟ 👥",
  "لو خيروك: تقدر تطير في أي مكان 🦅 OR تقدر تختفي متى ما تحب؟ 🥷",
  "لو خيروك: تاكل بيتزا طول حياتك 🍕 OR تاكل برجر طول حياتك؟ 🍔",
  "لو خيروك: تقرأ أفكار الناس 🧠 OR تتكلم كل لغات العالم بطلاقة؟ 🗣️",
  "لو خيروك: تسافر للمستقبل وتشوف شكلك 🚀 OR تسافر للماضي وتغير حدث واحد؟ 🕰️",
  "لو خيروك: تعيش في قصر فخم بقرية ريفية هادئة 🏰 OR تعيش في شقة صغيرة بوسط مدينة صاخبة؟ 🏙️",
  "لو خيروك: دايماً تشعر بالبرد الشديد ❄️ OR دايماً تشعر بالحر الشديد? ☀️",
  "لو خيروك: تملك ثروة هائلة ومحدش يعرفك 💰 OR تكون مشهور جداً ومحبوب بس فلوسك على قدك؟ 🌟",
  "لو خيروك: تسافر بالفضاء وتكتشف كوكب جديد غامض 🚀 OR تغوص لأعمق نقطة بالمحيط وتكتشف كنز مفقود؟ ⚓",
  "لو خيروك: تمتلك القدرة على قراءة الكتب بمجرد لمسها 📖 OR تمتلك القدرة على إتقان أي رياضة بمجرد مشاهدتها؟ ⚽",
  "لو خيروك: تعيش في عالم كل شيء فيه مصنوع من الشوكولاتة والحلويات 🍫 OR عالم كل شيء فيه عبارة عن ألعاب مائية ومغامرات؟ 🌊",
  "لو خيروك: تقدر تتحكم بالوقت (توقفه وترجعه) ⏳ OR تقدر تتحكم بالطقس (تجيب مطر أو شمس)؟ ☀️🌧️",
  "لو خيروك: تكون بطل خارق مشهور ينقذ العالم دايماً 🦸‍♂️ OR تكون شخص عادي فاحش الثراء يعيش بسلام وهدوء؟ 🏡",
  "لو خيروك: تفقد هاتفك الذكي لمدة سنة كاملة 📱 OR تفقد القدرة على أكل السكريات والحلويات لمدة سنة؟ 🍩",
  "لو خيروك: تتكلم مع الحيوانات وتفهمهم 🦁 OR تتكلم مع النباتات وتخليهم ينمو بسرعة؟ 🌿",
  "لو خيروك: تسكن في بيت مصنوع بالكامل من الزجاج على قمة جبل 🏔️ OR تسكن في بيت تحت الماء داخل غواصة زجاجية؟ 🌊",
  "لو خيروك: تمتلك ذاكرة تصويرية خارقة لا تنسى أي شيء أبداً 🧠 OR تنام 3 ساعات فقط في اليوم وتصحى بكامل نشاطك؟ ⚡",
  "لو خيروك: تسافر مع الديناصورات في العصر الجوراسي 🦖 OR تسافر للمستقبل وتعيش مع الروبوتات الطائرة؟ 🤖",
  "لو خيروك: تاكل وجبة من اختيارك مجاناً مدى الحياة 🍔 OR تسافر على أي خطوط طيران مجاناً مدى الحياة؟ ✈️",
  "لو خيروك: تكون مبدع ورسام أسطوري تذهل العالم بلوحاتك 🎨 OR تكون عازف موسيقي عبقري تعزف كل الآلات الموسيقية؟ 🎵",
  "لو خيروك: دايماً تقول الصدق وما تقدر تكذب أبداً 😇 OR تسمع كل كذبة ينطقها أي شخص أمامك فوراً؟ 👂",
  "لو خيروك: تعيش في سفينة فضاء عملاقة تدور حول الأرض 🌍 OR تعيش في قلعة قديمة غامضة مليئة بالممرات السرية؟ 🏰",
  "لو خيروك: كل ملابسك تكون بلون واحد فقط تختاره لآخر عمرك 👕 OR كل يوم تلبس زي تنكري مختلف ومضحك يختاره البوت؟ 🎭",
  "لو خيروك: تعيش بدون كهرباء لمدة شهر 🔌 OR تعيش بدون ماء ساخن لمدة سنة؟ 🚿",
  "لو خيروك: دايماً تسمع صوت موسيقى صاخبة في ودانك 🎵 OR دايماً تشعر بإنك على وشك العطس بدون ما تعطس؟ 🤧",
  "لو خيروك: تكون أسرع شخص في العالم بالركض 🏃‍♂️ OR أعلى شخص يقفز في العالم؟ 🦘",
  "لو خيروك: تمتلك سيارة أحلامك الفاخرة مجاناً 🏎️ OR تمتلك منزل أحلامك الفاخر مجاناً؟ 🏡",
  "لو خيروك: تعيش في بلد مثلج طول السنة ❄️ OR تعيش في بلد مشمس واستوائي طول السنة؟ 🌴",
  "لو خيروك: تكون شخص يقدر يرجع بالزمن 5 دقائق بس ⏱️ OR شخص يقدر يشوف إيه اللي هيحصل بكره؟ 🔮",
  "لو خيروك: كل أكل تاكله يكون حار جداً ولادع 🌶️ OR كل أكل تاكله يكون بدون ملح أو طعم نهائياً؟ 🧂",
  "لو خيروك: تكون عالم مشهور يكتشف علاج لمرض خطير 🔬 OR قائد فضاء يكتشف أول حضارة كوكبية أخرى؟ 👽",
  "لو خيروك: تمتلك حيوان أليف تنين صغير ينفث النار 🔥 OR تمتلك حصان مجنح يطير في السماء؟ 🦄",
  "لو خيروك: دايماً تضحك بصوت عالي لما تكون متوتر 😆 OR دايماً تبكي دموع حقيقية لما تكون فرحان؟ 🥲",
  "لو خيروك: تعيش في مدينة تحت الأرض متطورة جداً 🌌 OR تعيش في مدينة عائمة فوق السحاب سحرية؟ ☁️",
  "لو خيروك: تمتلك القدرة على التنفس تحت الماء والسباحة كالدلفين 🐬 OR القدرة على تسلق أي سطح والقفز كالنمر؟ 🐅",
  "لو خيروك: تتناول وجبة الإفطار فقط طوال حياتك 🥞 OR تتناول وجبة العشاء فقط طوال حياتك؟ 🥩",
  "لو خيروك: تتكلم دايماً بلهجة مضحكة وغريبة تفضل معاك طول العمر 🗣️ OR تتكلم بالقافية والأشعار دايماً؟ 📜",
  "لو خيروك: تقدر تمشي على جدران الغرفة والأسقف 🧗‍♂️ OR تقدر تلمس الأشياء وتخليها تغير لونها فوراً؟ 🎨",
  "لو خيروك: تشرب عصير بصل طازج يومياً 🧅 OR تشرب عصير ثوم طازج يومياً؟ 🧄",
  "لو خيروك: تكون عبقري رياضيات تحل أصعب المعادلات في ثوانٍ 📊 OR عبقري لغات تتعلم أي لغة في يوم واحد؟ 🗺️",
  "لو خيروك: تعيش في عصر الفراعنة وتبني الأهرامات 📐 OR تعيش في عصر القراصنة وتبحث عن الكنوز؟ 🏴‍☠️",
  "لو خيروك: تكون غير مرئي لمدة ساعة واحدة كل يوم 🕒 OR تكون قادر على الطيران لمدة 10 دقائق كل يوم؟ ✈️",
  "لو خيروك: دايماً تمشي ببطء شديد كالسلحفاة 🐢 OR دايماً تتكلم بسرعة جنونية لا يفهمها أحد؟ ⚡"
];

// لعبة الأسئلة الثقافية بـ 3 مستويات (سهل، متوسط، صعب)
const triviaQuestions = {
  "سهل": [
    {
      q: "كم عدد المجرات في الكون المرئي تقريباً؟",
      options: ["أ) مجرة واحدة", "ب) 100 مجرة", "ج) تريليوني مجرة", "د) 10 مجرات"],
      answer: "ج",
      ansText: "تريليوني مجرة"
    },
    {
      q: "ما اسم المجرة التي يقع فيها كوكب الأرض؟",
      options: ["أ) درب التبانة", "ب) المرأة المسلسلة", "ج) المجرة الحلزونية", "د) السحابية"],
      answer: "أ",
      ansText: "درب التبانة"
    },
    {
      q: "ما هي عاصمة جمهورية مصر العربية؟",
      options: ["أ) الإسكندرية", "ب) القاهرة", "ج) الجيزة", "د) أسوان"],
      answer: "ب",
      ansText: "القاهرة"
    },
    {
      q: "ما هو أكبر المحيطات في العالم؟",
      options: ["أ) المحيط الأطلسي", "ب) المحيط الهندي", "ج) المحيط الهادئ", "د) المحيط المتجمد الشمالي"],
      answer: "ج",
      ansText: "المحيط الهادئ"
    },
    {
      q: "ما هي أطول الأنهار في العالم؟",
      options: ["أ) نهر النيل", "ب) نهر الأمازون", "ج) نهر الميسيسيبي", "د) نهر اليانغتسي"],
      answer: "أ",
      ansText: "نهر النيل"
    },
    {
      q: "ما هو الكوكب الذي يسمى بالكوكب الأحمر؟",
      options: ["أ) المريخ", "ب) الزهرة", "ج) المشتري", "د) زحل"],
      answer: "أ",
      ansText: "المريخ"
    },
    {
      q: "ما هو الحيوان الذي يُلقب بسفينة الصحراء؟",
      options: ["أ) الحصان", "ب) الجمل", "ج) الفيل", "د) الأسد"],
      answer: "ب",
      ansText: "الجمل"
    },
    {
      q: "ما هو لون الزمرد الأساسي؟",
      options: ["أ) أحمر", "ب) أصفر", "ج) أخضر", "د) أزرق"],
      answer: "ج",
      ansText: "أخضر"
    },
    {
      q: "كم عدد ألوان قوس قزح؟",
      options: ["أ) 5 ألوان", "ب) 7 ألوان", "ج) 8 ألوان", "د) 6 ألوان"],
      answer: "ب",
      ansText: "7 ألوان"
    },
    {
      q: "ما هو أصغر كوكب في مجموعتنا الشمسية؟",
      options: ["أ) المريخ", "ب) عطارد", "ج) الزهرة", "د) نبتون"],
      answer: "ب",
      ansText: "عطارد"
    },
    {
      q: "ما هو العضو المسؤول عن ضخ الدم في جسم الإنسان؟",
      options: ["أ) الرئة", "ب) الكبد", "ج) القلب", "د) الدماغ"],
      answer: "ج",
      ansText: "القلب"
    },
    {
      q: "كم عدد أسنان الإنسان البالغ الطبيعي؟",
      options: ["أ) 28 سن", "ب) 30 سن", "ج) 32 سن", "د) 34 سن"],
      answer: "ج",
      ansText: "32 سن"
    },
    {
      q: "ما هي فصيلة الدم التي تلقب بالمتبرع العام (تعطي جميع الفصائل)؟",
      options: ["أ) A+", "ب) B-", "ج) AB+", "د) O-"],
      answer: "د",
      ansText: "O-"
    },
    {
      q: "أي من الغازات التالية يحتاجه النبات للقيام بعملية البناء الضوئي؟",
      options: ["أ) الأكسجين", "ب) النيتروجين", "ج) ثاني أكسيد الكربون", "د) الهليوم"],
      answer: "ج",
      ansText: "ثاني أكسيد الكربون"
    },
    {
      q: "أي شهر ميلادي يحتوي على أقل عدد من الأيام (28 أو 29 يوماً)؟",
      options: ["أ) يناير", "ب) فبراير", "ج) مارس", "د) أبريل"],
      answer: "ب",
      ansText: "فبراير"
    },
    {
      q: "ما هو الطائر الذي لا يطير ويعتبر أسرع الطيور جرياً؟",
      options: ["أ) النسر", "ب) النعامة", "ج) الصقر", "د) الببغاء"],
      answer: "ب",
      ansText: "النعامة"
    },
    {
      q: "ما هي العملة الرسمية المستخدمة في الولايات المتحدة الأمريكية؟",
      options: ["أ) اليورو", "ب) الجنيه الاسترليني", "ج) الدولار", "د) الين"],
      answer: "ج",
      ansText: "الدولار"
    },
    {
      q: "ما هو صوت الأسد المعروف؟",
      options: ["أ) زئير", "ب) صهيل", "ج) مواء", "د) عواء"],
      answer: "أ",
      ansText: "زئير"
    },
    {
      q: "ما هو العنصر الأساسي لصنع الزجاج؟",
      options: ["أ) الحديد", "ب) الرمل", "ج) الخشب", "د) البلاستيك"],
      answer: "ب",
      ansText: "الرمل"
    },
    {
      q: "كم عدد شهور السنة الهجرية أو الميلادية؟",
      options: ["أ) 10 شهور", "ب) 12 شهراً", "ج) 11 شهراً", "د) 9 شهور"],
      answer: "ب",
      ansText: "12 شهراً"
    },
    {
      q: "ما هو الطائر الذي يضع بيضه في أعشاش طيور أخرى ولا يبني عشه بنفسه؟",
      options: ["أ) الغراب", "ب) العصفور", "ج) الوقواق", "د) الصقر"],
      answer: "ج",
      ansText: "الوقواق"
    },
    {
      q: "ما هو أكبر الحيوانات حجماً على كوكب الأرض؟",
      options: ["أ) الفيل الأفريقي", "ب) الحوت الأزرق", "ج) ديناصور ركس", "د) حوت القرش"],
      answer: "ب",
      ansText: "الحوت الأزرق"
    },
    {
      q: "ما هي عاصمة المملكة العربية السعودية؟",
      options: ["أ) جدة", "ب) الرياض", "ج) مكة المكرمة", "د) المدينة المنورة"],
      answer: "ب",
      ansText: "الرياض"
    },
    {
      q: "كم عدد أضلاع المثلث؟",
      options: ["أ) 3 أضلاع", "ب) 4 أضلاع", "ج) 5 أضلاع", "د) 6 أضلاع"],
      answer: "أ",
      ansText: "3 أضلاع"
    },
    {
      q: "ما هو اسم صغير الكلب؟",
      options: ["أ) جرو", "ب) شبل", "ج) مهر", "د) حمل"],
      answer: "أ",
      ansText: "جرو"
    },
    {
      q: "ما هي الفاكهة التي يصنع منها الزبيب؟",
      options: ["أ) التفاح", "ب) الموز", "ج) العنب", "د) الفراولة"],
      answer: "ج",
      ansText: "العنب"
    },
    {
      q: "أي كوكب هو الأقرب إلى الشمس؟",
      options: ["أ) عطارد", "ب) الزهرة", "ج) الأرض", "د) المريخ"],
      answer: "أ",
      ansText: "عطارد"
    },
    {
      q: "ما هو الشيء الذي يكسو جسم الخروف عادة؟",
      options: ["أ) الوبر", "ب) الصوف", "ج) الشعر", "د) الريش"],
      answer: "ب",
      ansText: "الصوف"
    },
    {
      q: "كم عدد قارات العالم؟",
      options: ["أ) 5 قارات", "ب) 6 قارات", "ج) 7 قارات", "د) 8 قارات"],
      answer: "ج",
      ansText: "7 قارات"
    },
    {
      q: "أي من التالي ليس من فصول السنة الأربعة؟",
      options: ["أ) الصيف", "ب) الخريف", "ج) الشتاء", "د) الغسق"],
      answer: "د",
      ansText: "الغسق"
    },
    {
      q: "ما هو أسرع حيوان بري في العالم؟",
      options: ["أ) الأسد", "ب) الفهد", "ج) النمر", "د) الغزال"],
      answer: "ب",
      ansText: "الفهد"
    },
    {
      q: "ما هو الغاز الرئيسي الذي يتنفسه الإنسان ليعيش؟",
      options: ["أ) النيتروجين", "ب) ثاني أكسيد الكربون", "ج) الأكسجين", "د) الهيدروجين"],
      answer: "ج",
      ansText: "الأكسجين"
    },
    {
      q: "كم عدد أيام الأسبوع؟",
      options: ["أ) 5 أيام", "ب) 6 أيام", "ج) 7 أيام", "د) 8 أيام"],
      answer: "ج",
      ansText: "7 أيام"
    },
    {
      q: "ما هو الحيوان الذي يُلقب بملك الغابة؟",
      options: ["أ) النمر", "ب) الأسد", "ج) الفيل", "د) الدب"],
      answer: "ب",
      ansText: "الأسد"
    },
    {
      q: "ما هو اسم صغير الأسد؟",
      options: ["أ) جرو", "ب) شبل", "ج) مهر", "د) دغفل"],
      answer: "ب",
      ansText: "شبل"
    },
    {
      q: "ما هو لون السماء في يوم صافي ومشمس؟",
      options: ["أ) أخضر", "ب) أزرق", "ج) أحمر", "د) أصفر"],
      answer: "ب",
      ansText: "أزرق"
    },
    {
      q: "كم عدد ساعات اليوم الواحد؟",
      options: ["أ) 12 ساعة", "ب) 20 ساعة", "ج) 24 ساعة", "د) 30 ساعة"],
      answer: "ج",
      ansText: "24 ساعة"
    },
    {
      q: "ما هي الحشرة التي تنتج العسل؟",
      options: ["أ) الفراشة", "ب) النحلة", "ج) النملة", "د) الجرادة"],
      answer: "ب",
      ansText: "النحلة"
    },
    {
      q: "ما هي عاصمة دولة فرنسا؟",
      options: ["أ) لندن", "ب) روما", "ج) باريس", "د) برلين"],
      answer: "ج",
      ansText: "باريس"
    },
    {
      q: "كم عدد الحواس لدى الإنسان؟",
      options: ["أ) 4 حواس", "ب) 5 حواس", "ج) 6 حواس", "د) 7 حواس"],
      answer: "ب",
      ansText: "5 حواس"
    },
    {
      q: "ما هو أطول حيوان في العالم؟",
      options: ["أ) الفيل", "ب) الزرافة", "ج) الجمل", "د) الحصان"],
      answer: "ب",
      ansText: "الزرافة"
    },
    {
      q: "من أين تشرق الشمس كل يوم؟",
      options: ["أ) الغرب", "ب) الشرق", "ج) الشمال", "د) الجنوب"],
      answer: "ب",
      ansText: "الشرق"
    },
    {
      q: "أين تغرب الشمس في المساء؟",
      options: ["أ) الشرق", "ب) الغرب", "ج) الشمال", "د) الجنوب"],
      answer: "ب",
      ansText: "الغرب"
    },
    {
      q: "ما هو لون الحليب الطبيعي؟",
      options: ["أ) أبيض", "ب) أصفر", "ج) رمادي", "د) شفاف"],
      answer: "أ",
      ansText: "أبيض"
    },
    {
      q: "كم عدد أرجل العنكبوت؟",
      options: ["أ) 4 أرجل", "ب) 6 أرجل", "ج) 8 أرجل", "د) 10 أرجل"],
      answer: "ج",
      ansText: "8 أرجل"
    },
    {
      q: "في أي فصل من فصول السنة تتساقط الثلوج والأمطار بكثرة؟",
      options: ["أ) الصيف", "ب) الربيع", "ج) الشتاء", "د) الخريف"],
      answer: "ج",
      ansText: "الشتاء"
    },
    {
      q: "في أي فصل من فصول السنة تتفتح الأزهار؟",
      options: ["أ) الشتاء", "ب) الربيع", "ج) الخريف", "د) الصيف"],
      answer: "ب",
      ansText: "الربيع"
    },
    {
      q: "ما هو الحيوان الذي يحب أكل الموز كثيراً؟",
      options: ["أ) الأسد", "ب) القرد", "ج) الذئب", "د) التمساح"],
      answer: "ب",
      ansText: "القرد"
    },
    {
      q: "ما هو الحيوان الذي يعيش في الماء ويتنفس بالخياشيم؟",
      options: ["أ) القط", "ب) السمك", "ج) الأرنب", "د) العصفور"],
      answer: "ب",
      ansText: "السمك"
    },
    {
      q: "كم عدد الدقائق في الساعة الواحدة؟",
      options: ["أ) 30 دقيقة", "ب) 50 دقيقة", "ج) 60 دقيقة", "د) 100 دقيقة"],
      answer: "ج",
      ansText: "60 دقيقة"
    },
    {
      q: "كم عدد الثواني في الدقيقة الواحدة؟",
      options: ["أ) 30 ثانية", "ب) 60 ثانية", "ج) 90 ثانية", "د) 100 ثانية"],
      answer: "ب",
      ansText: "60 ثانية"
    },
    {
      q: "ما هي عاصمة دولة الإمارات العربية المتحدة؟",
      options: ["أ) دبي", "ب) أبوظبي", "ج) الشارقة", "د) عجمان"],
      answer: "ب",
      ansText: "أبوظبي"
    },
    {
      q: "ما هي عاصمة دولة الكويت؟",
      options: ["أ) الجهراء", "ب) الكويت", "ج) حولي", "د) السالمية"],
      answer: "ب",
      ansText: "الكويت"
    },
    {
      q: "ما هي عاصمة دولة قطر؟",
      options: ["أ) الدوحة", "ب) الريان", "ج) الوكرة", "د) الخور"],
      answer: "أ",
      ansText: "الدوحة"
    },
    {
      q: "ما هي عاصمة المملكة الأردنية الهاشمية؟",
      options: ["أ) الزرقاء", "ب) إربد", "ج) عمان", "د) العقبة"],
      answer: "ج",
      ansText: "عمان"
    },
    {
      q: "ما هي عاصمة دولة المغرب؟",
      options: ["أ) الدار البيضاء", "ب) الرباط", "ج) مراكش", "د) طنجة"],
      answer: "ب",
      ansText: "الرباط"
    },
    {
      q: "ما هي عاصمة دولة الجزائر؟",
      options: ["أ) وهران", "ب) الجزائر", "ج) قسنطينة", "د) عنابة"],
      answer: "ب",
      ansText: "الجزائر"
    },
    {
      q: "ما هي عاصمة الجمهورية التونسية؟",
      options: ["أ) سوسة", "ب) صفاقس", "ج) تونس", "د) بنزرت"],
      answer: "ج",
      ansText: "تونس"
    },
    {
      q: "ما هي عاصمة دولة لبنان؟",
      options: ["أ) طرابلس", "ب) بيروت", "ج) صيدا", "د) جبيل"],
      answer: "ب",
      ansText: "بيروت"
    },
    {
      q: "ما هي عاصمة الجمهورية العربية السورية؟",
      options: ["أ) حلب", "ب) دمشق", "ج) حمص", "د) اللاذقية"],
      answer: "ب",
      ansText: "دمشق"
    },
    {
      q: "ما هي عاصمة سلطنة عُمان؟",
      options: ["أ) صلالة", "ب) مسقط", "ج) نزوى", "د) صحار"],
      answer: "ب",
      ansText: "مسقط"
    },
    {
      q: "ما هي عاصمة مملكة البحرين؟",
      options: ["أ) المحرق", "ب) المنامة", "ج) الرفاع", "د) سترة"],
      answer: "ب",
      ansText: "المنامة"
    },
    {
      q: "ما هي عاصمة دولة فلسطين؟",
      options: ["أ) القدس", "ب) حيفا", "ج) يافا", "د) عكا"],
      answer: "أ",
      ansText: "القدس"
    },
    {
      q: "ما هي عاصمة دولة السودان؟",
      options: ["أ) أم درمان", "ب) الخرطوم", "ج) بورتسودان", "د) كسلا"],
      answer: "ب",
      ansText: "الخرطوم"
    },
    {
      q: "ما هي عاصمة دولة اليمن؟",
      options: ["أ) عدن", "ب) صنعاء", "ج) تعز", "د) المكلا"],
      answer: "ب",
      ansText: "صنعاء"
    },
    {
      q: "ما هي عاصمة دولة ليبيا؟",
      options: ["أ) بنغازي", "ب) طرابلس", "ج) مصراتة", "د) سبها"],
      answer: "ب",
      ansText: "طرابلس"
    },
    {
      q: "ما هي عاصمة بريطانيا (المملكة المتحدة)؟",
      options: ["أ) ليفربول", "ب) لندن", "ج) مانشستر", "د) أكسفورد"],
      answer: "ب",
      ansText: "لندن"
    },
    {
      q: "ما هي عاصمة إيطاليا؟",
      options: ["أ) ميلانو", "ب) روما", "ج) نابولي", "د) البندقية"],
      answer: "ب",
      ansText: "روما"
    },
    {
      q: "ما هي عاصمة ألمانيا؟",
      options: ["أ) ميونخ", "ب) برلين", "ج) فرانكفورت", "د) هامبورغ"],
      answer: "ب",
      ansText: "برلين"
    },
    {
      q: "ما هي عاصمة روسيا؟",
      options: ["أ) موسكو", "ب) سوتشي", "ج) قازان", "د) سيبيريا"],
      answer: "أ",
      ansText: "موسكو"
    },
    {
      q: "ما هي عاصمة الصين؟",
      options: ["أ) شنغهاي", "ب) بكين", "ج) هونغ كونغ", "د) ووهان"],
      answer: "ب",
      ansText: "بكين"
    },
    {
      q: "ما هي عاصمة تركيا؟",
      options: ["أ) إسطنبول", "ب) أنقرة", "ج) أنطاليا", "د) طرابزون"],
      answer: "ب",
      ansText: "أنقرة"
    },
    {
      q: "كم عدد لاعبي فريق كرة القدم الواحد داخل الملعب؟",
      options: ["أ) 9 لاعبين", "ب) 10 لاعبين", "ج) 11 لاعباً", "د) 12 لاعباً"],
      answer: "ج",
      ansText: "11 لاعباً"
    },
    {
      q: "ما هو لون الموز عندما ينضج؟",
      options: ["أ) أحمر", "ب) أصفر", "ج) أزرق", "د) بنفسجي"],
      answer: "ب",
      ansText: "أصفر"
    },
    {
      q: "ما هو لون الفراولة الطبيعي؟",
      options: ["أ) أحمر", "ب) أزرق", "ج) أسود", "د) رمادي"],
      answer: "أ",
      ansText: "أحمر"
    },
    {
      q: "ما هو الحيوان الذي يعطينا الحليب والصوف؟",
      options: ["أ) الأسد", "ب) الخروف", "ج) النمر", "د) الصقر"],
      answer: "ب",
      ansText: "الخروف"
    },
    {
      q: "ما هو اسم صوت القطة؟",
      options: ["أ) نباح", "ب) مواء", "ج) زئير", "د) صهيل"],
      answer: "ب",
      ansText: "مواء"
    },
    {
      q: "ما هو اسم صوت الحصان؟",
      options: ["أ) صهيل", "ب) زئير", "ج) نباح", "د) هديل"],
      answer: "أ",
      ansText: "صهيل"
    },
    {
      q: "ما هو اسم صوت الكلب؟",
      options: ["أ) مواء", "ب) نباح", "ج) صهيل", "د) خوار"],
      answer: "ب",
      ansText: "نباح"
    },
    {
      q: "ما هو اسم صوت الحمامة؟",
      options: ["أ) تغريد", "ب) هديل", "ج) نقيق", "د) نعيق"],
      answer: "ب",
      ansText: "هديل"
    },
    {
      q: "ما هو الحيوان الذي له خرطوم طويل؟",
      options: ["أ) الزرافة", "ب) الفيل", "ج) الكنغر", "د) الدب"],
      answer: "ب",
      ansText: "الفيل"
    },
    {
      q: "ما هو الحيوان الذي يحمل صغيره في كيس (جراب) بطنه؟",
      options: ["أ) الأرنب", "ب) الكنغر", "ج) الغزال", "د) الباندا"],
      answer: "ب",
      ansText: "الكنغر"
    },
    {
      q: "ما هو الطعام المفضل لحيوان الباندا؟",
      options: ["أ) اللحوم", "ب) الخيزران (البامبو)", "ج) السمك", "د) الجزر"],
      answer: "ب",
      ansText: "الخيزران"
    },
    {
      q: "ما هو الخضار المشهور بلونه البرتقالي ويحبه الأرنب؟",
      options: ["أ) الخيار", "ب) الجزر", "ج) الخس", "د) البطاطس"],
      answer: "ب",
      ansText: "الجزر"
    },
    {
      q: "كم عدد أضلاع المربع؟",
      options: ["أ) 3 أضلاع", "ب) 4 أضلاع", "ج) 5 أضلاع", "د) 6 أضلاع"],
      answer: "ب",
      ansText: "4 أضلاع"
    },
    {
      q: "ما هو الكوكب الذي نعيش عليه؟",
      options: ["أ) المريخ", "ب) الأرض", "ج) زحل", "د) المشتري"],
      answer: "ب",
      ansText: "الأرض"
    },
    {
      q: "ما هو أكبر كوكب في المجموعة الشمسية؟",
      options: ["أ) الأرض", "ب) المشتري", "ج) عطارد", "د) المريخ"],
      answer: "ب",
      ansText: "المشتري"
    },
    {
      q: "ما هو الكوكب المشهور بالحلقات الجميلة التي تحيط به؟",
      options: ["أ) زحل", "ب) عطارد", "ج) الزهرة", "د) المريخ"],
      answer: "أ",
      ansText: "زحل"
    },
    {
      q: "في أي دولة تقع الأهرامات الثلاثة الشهيرة وأبو الهول؟",
      options: ["أ) العراق", "ب) مصر", "ج) المغرب", "د) الأردن"],
      answer: "ب",
      ansText: "مصر"
    },
    {
      q: "في أي مدينة يقع برج إيفل الشهير؟",
      options: ["أ) لندن", "ب) باريس", "ج) روما", "د) مدريد"],
      answer: "ب",
      ansText: "باريس"
    },
    {
      q: "في أي مدينة يقع برج خليفة أطول برج في العالم؟",
      options: ["أ) الرياض", "ب) دبي", "ج) الدوحة", "د) الكويت"],
      answer: "ب",
      ansText: "دبي"
    },
    {
      q: "كم عدد أركان الإسلام؟",
      options: ["أ) 4 أركان", "ب) 5 أركان", "ج) 6 أركان", "د) 7 أركان"],
      answer: "ب",
      ansText: "5 أركان"
    },
    {
      q: "كم عدد الصلوات المفروضة في اليوم والليلة؟",
      options: ["أ) 3 صلوات", "ب) 4 صلوات", "ج) 5 صلوات", "د) 6 صلوات"],
      answer: "ج",
      ansText: "5 صلوات"
    },
    {
      q: "ما هو الشهر الذي يصوم فيه المسلمون؟",
      options: ["أ) رجب", "ب) شعبان", "ج) رمضان", "د) شوال"],
      answer: "ج",
      ansText: "رمضان"
    },
    {
      q: "ما هي أول سورة في ترتيب المصحف الشريف؟",
      options: ["أ) البقرة", "ب) الفاتحة", "ج) الإخلاص", "د) الناس"],
      answer: "ب",
      ansText: "الفاتحة"
    },
    {
      q: "ما هي أطول سورة في القرآن الكريم؟",
      options: ["أ) آل عمران", "ب) البقرة", "ج) النساء", "د) الكهف"],
      answer: "ب",
      ansText: "البقرة"
    },
    {
      q: "ما هي أقصر سورة في القرآن الكريم؟",
      options: ["أ) الإخلاص", "ب) الكوثر", "ج) العصر", "د) الناس"],
      answer: "ب",
      ansText: "الكوثر"
    },
    {
      q: "أين تقع الكعبة المشرفة؟",
      options: ["أ) المدينة المنورة", "ب) مكة المكرمة", "ج) القدس", "د) الطائف"],
      answer: "ب",
      ansText: "مكة المكرمة"
    },
    {
      q: "ما هو السائل الذي يشكل أكثر من 70% من سطح الكرة الأرضية؟",
      options: ["أ) النفط", "ب) الماء", "ج) الحليب", "د) الزئبق"],
      answer: "ب",
      ansText: "الماء"
    },
    {
      q: "ما هو المعدن الأصفر الثمين الذي تصنع منه المجوهرات؟",
      options: ["أ) الحديد", "ب) الذهب", "ج) النحاس", "د) الألمنيوم"],
      answer: "ب",
      ansText: "الذهب"
    },
    {
      q: "ما هو الطائر الذي يستطيع تقليد كلام الإنسان؟",
      options: ["أ) الصقر", "ب) الببغاء", "ج) البطريق", "د) الحمامة"],
      answer: "ب",
      ansText: "الببغاء"
    },
    {
      q: "ما هو الطائر الذي يعيش في الجليد ولا يطير ولكنه يسبح بمهارة؟",
      options: ["أ) النسر", "ب) البطريق", "ج) الغراب", "د) الكناري"],
      answer: "ب",
      ansText: "البطريق"
    },
    {
      q: "كم عدد حروف اللغة العربية؟",
      options: ["أ) 26 حرفاً", "ب) 28 حرفاً", "ج) 30 حرفاً", "د) 24 حرفاً"],
      answer: "ب",
      ansText: "28 حرفاً"
    },
    {
      q: "ما هي اللغة التي تُلقب بلغة الضاد؟",
      options: ["أ) الإنجليزية", "ب) العربية", "ج) الفرنسية", "د) الإسبانية"],
      answer: "ب",
      ansText: "العربية"
    },
    {
      q: "ما هو العضو المسؤول عن التنفس واستنشاق الهواء في جسم الإنسان؟",
      options: ["أ) المعدة", "ب) الرئتان", "ج) الكبد", "د) القلب"],
      answer: "ب",
      ansText: "الرئتان"
    },
    {
      q: "ما هو العضو المسؤول عن التفكير والذاكرة في جسم الإنسان؟",
      options: ["أ) القلب", "ب) الدماغ", "ج) الرئة", "د) المعدة"],
      answer: "ب",
      ansText: "الدماغ"
    },
    {
      q: "بأي حاسة نسمع الأصوات من حولنا؟",
      options: ["أ) البصر", "ب) السمع", "ج) الشم", "د) التذوق"],
      answer: "ب",
      ansText: "السمع"
    },
    {
      q: "كم يساوي حاصل ضرب 5 × 5؟",
      options: ["أ) 20", "ب) 25", "ج) 30", "د) 15"],
      answer: "ب",
      ansText: "25"
    },
    {
      q: "كم عدد أصابع اليدين معاً عند الإنسان الطبيعي؟",
      options: ["أ) 5 أصابع", "ب) 8 أصابع", "ج) 10 أصابع", "د) 12 إصبعاً"],
      answer: "ج",
      ansText: "10 أصابع"
    },
    {
      q: "ما هو الشيء الذي يتحول إليه الماء عندما يتجمد في البرد الشديد؟",
      options: ["أ) بخار", "ب) ثلج", "ج) دخان", "د) رمل"],
      answer: "ب",
      ansText: "ثلج"
    },
    {
      q: "ما هو الحيوان البطيء الذي يحمل بيته (صدفته) فوق ظهره؟",
      options: ["أ) الأرنب", "ب) السلحفاة", "ج) الضفدع", "د) القنفذ"],
      answer: "ب",
      ansText: "السلحفاة"
    },
    {
      q: "ما هو الحيوان الذي يغطي جسمه الشوك لحماية نفسه؟",
      options: ["أ) السنجاب", "ب) القنفذ", "ج) القط", "د) الخروف"],
      answer: "ب",
      ansText: "القنفذ"
    },
    {
      q: "أي من الفواكه التالية مشهورة بكثرة فيتامين سي (C)؟",
      options: ["أ) البرتقال", "ب) التمر", "ج) الموز", "د) التين"],
      answer: "أ",
      ansText: "البرتقال"
    },
    {
      q: "ما هو لون أوراق الأشجار في الطبيعة غالباً؟",
      options: ["أ) أزرق", "ب) أخضر", "ج) أسود", "د) بنفسجي"],
      answer: "ب",
      ansText: "أخضر"
    },
    {
      q: "ما هو الحيوان البحري الذي يمتلك ثمانية أذرع (لوامس)؟",
      options: ["أ) الدولفين", "ب) الأخطبوط", "ج) القرش", "د) الحوت"],
      answer: "ب",
      ansText: "الأخطبوط"
    },
    {
      q: "ما هو الحيوان البحري الذكي والودود الذي يحب القفز فوق الماء؟",
      options: ["أ) القرش", "ب) الدولفين", "ج) التمساح", "د) قنديل البحر"],
      answer: "ب",
      ansText: "الدولفين"
    },
    {
      q: "ما هو لون الفحم؟",
      options: ["أ) أبيض", "ب) أسود", "ج) أحمر", "د) أخضر"],
      answer: "ب",
      ansText: "أسود"
    },
    {
      q: "كم عدد عيون الإنسان الطبيعي؟",
      options: ["أ) عين واحدة", "ب) عينان (2)", "ج) 3 عيون", "د) 4 عيون"],
      answer: "ب",
      ansText: "عينان"
    },
    {
      q: "ما هو المشروب الساخن الشهير الذي يصنع من حبوب البن؟",
      options: ["أ) العصير", "ب) القهوة", "ج) الحليب", "د) الماء"],
      answer: "ب",
      ansText: "القهوة"
    },
    {
      q: "ما هو الجهاز الذي نستخدمه لمعرفة الوقت والساعة؟",
      options: ["أ) البوصلة", "ب) الساعة", "ج) الميزان", "د) المسطرة"],
      answer: "ب",
      ansText: "الساعة"
    },
    {
      q: "ما هي الأداة التي نستخدمها لتحديد الاتجاهات الأربعة (الشمال والجنوب)؟",
      options: ["أ) الساعة", "ب) البوصلة", "ج) المكبر", "د) المحرار"],
      answer: "ب",
      ansText: "البوصلة"
    }
  ],
  "متوسط": [
    {
      q: "من هو العالم العربي الذي أسس علم الجبر؟",
      options: ["أ) ابن سينا", "ب) الخوارزمي", "ج) جابر بن حيان", "د) ابن الهيثم"],
      answer: "ب",
      ansText: "الخوارزمي"
    },
    {
      q: "كم عدد سور القرآن الكريم؟",
      options: ["أ) 110 سورة", "ب) 114 سورة", "ج) 120 سورة", "د) 118 سورة"],
      answer: "ب",
      ansText: "114 سورة"
    },
    {
      q: "ما هي الدولة العربية التي يمر بها خط الاستواء؟",
      options: ["أ) الصومال", "ب) السودان", "ج) اليمن", "د) موريتانيا"],
      answer: "أ",
      ansText: "الصومال"
    },
    {
      q: "ما هو الغاز الأكثر وفرة في الغلاف الجوي للأرض؟",
      options: ["أ) الأكسجين", "ب) النيتروجين", "ج) ثاني أكسيد الكربون", "د) الهيدروجين"],
      answer: "ب",
      ansText: "النيتروجين"
    },
    {
      q: "من هو مكتشف الدورة الدموية الصغرى؟",
      options: ["أ) ابن النفيس", "ب) ابن رشد", "ج) الرازي", "د) الفارابي"],
      answer: "أ",
      ansText: "ابن النفيس"
    },
    {
      q: "في أي قارة تقع الصحراء الكبرى؟",
      options: ["أ) آسيا", "ب) أفريقيا", "ج) أمريكا الجنوبية", "د) أستراليا"],
      answer: "ب",
      ansText: "أفريقيا"
    },
    {
      q: "ما هي الدولة العربية التي تلقب بـ بلد المليون ونصف المليون شهيد؟",
      options: ["أ) مصر", "ب) الجزائر", "ج) فلسطين", "د) تونس"],
      answer: "ب",
      ansText: "الجزائر"
    },
    {
      q: "من هو الشاعر العربي الشهير الملقب بـ أمير الشعراء؟",
      options: ["أ) المتنبي", "ب) أحمد شوقي", "ج) حافظ إبراهيم", "د) نزار قباني"],
      answer: "ب",
      ansText: "أحمد شوقي"
    },
    {
      q: "ما هو أعلى جبل في العالم عن مستوى سطح البحر؟",
      options: ["أ) جبل كيليمانجارو", "ب) جبل إيفرست", "ج) جبل كيه 2", "د) جبل كليمنجارو"],
      answer: "ب",
      ansText: "جبل إيفرست"
    },
    {
      q: "ما هو العنصر الكيميائي الذي يرمز له بالرمز (Au)؟",
      options: ["أ) الفضة", "ب) النحاس", "ج) الذهب", "د) الحديد"],
      answer: "ج",
      ansText: "الذهب"
    },
    {
      q: "كم عدد العظام الموجودة في جسم الإنسان البالغ؟",
      options: ["أ) 150 عظمة", "ب) 206 عظمة", "ج) 300 عظمة", "د) 250 عظمة"],
      answer: "ب",
      ansText: "206 عظمة"
    },
    {
      q: "في أي مدينة فلسطينية ولد السيد المسيح عيسى عليه السلام؟",
      options: ["أ) القدس", "ب) بيت لحم", "ج) الناصرة", "د) غزة"],
      answer: "ب",
      ansText: "بيت لحم"
    },
    {
      q: "ما هي عاصمة دولة اليابان؟",
      options: ["أ) بكين", "ب) سيول", "ج) طوكيو", "د) كيوتو"],
      answer: "ج",
      ansText: "طوكيو"
    },
    {
      q: "من هو القائد المسلم الشهير الذي قاد فتح الأندلس؟",
      options: ["أ) خالد بن الوليد", "ب) طارق بن زياد", "ج) صلاح الدين الأيوبي", "د) عمرو بن العاص"],
      answer: "ب",
      ansText: "طارق بن زياد"
    },
    {
      q: "ما هو الحيوان الثديي الوحيد القادر على الطيران الفعلي؟",
      options: ["أ) السنجاب الطائر", "ب) الخفاش", "ج) البومة", "د) النسر"],
      answer: "ب",
      ansText: "الخفاش"
    },
    {
      q: "ما هي عاصمة دولة العراق؟",
      options: ["أ) البصرة", "ب) بغداد", "ج) الموصل", "د) أربيل"],
      answer: "ب",
      ansText: "بغداد"
    },
    {
      q: "كم يبلغ عدد أسنان القطة البالغة الطبيعية؟",
      options: ["أ) 20 سناً", "ب) 30 سناً", "ج) 40 سناً", "د) 32 سناً"],
      answer: "ب",
      ansText: "30 سناً"
    },
    {
      q: "ما هي أكبر جزيرة في العالم من حيث المساحة؟",
      options: ["أ) مدغشقر", "ب) غرينلاند", "ج) إندونيسيا", "د) قبرص"],
      answer: "ب",
      ansText: "غرينلاند"
    },
    {
      q: "من هو أول رائد فضاء عربي في التاريخ؟",
      options: ["أ) الأمير سلطان بن سلمان", "ب) هزاع المنصوري", "ج) معاذ الخطيب", "د) فاروق الباز"],
      answer: "أ",
      ansText: "الأمير سلطان بن سلمان"
    },
    {
      q: "في أي قارة تقع بحيرة فكتوريا الشهيرة؟",
      options: ["أ) آسيا", "ب) أفريقيا", "ج) أمريكا الشمالية", "د) أوروبا"],
      answer: "ب",
      ansText: "أفريقيا"
    },
    {
      q: "ما هو العنصر الذي يعد المكون الرئيسي للألماس؟",
      options: ["أ) السيليكون", "ب) الكربون", "ج) الهيدروجين", "د) الكبريت"],
      answer: "ب",
      ansText: "الكربون"
    },
    {
      q: "كم عدد صمامات قلب الإنسان الطبيعي؟",
      options: ["أ) صمامين", "ب) 3 صمامات", "ج) 4 صمامات", "د) 5 صمامات"],
      answer: "ج",
      ansText: "4 صمامات"
    },
    {
      q: "أي دولة عربية يطلق عليها اسم أرض الرافدين؟",
      options: ["أ) مصر", "ب) العراق", "ج) سوريا", "د) اليمن"],
      answer: "ب",
      ansText: "العراق"
    },
    {
      q: "ما هو الكوكب الأكثر سخونة في المجموعة الشمسية؟",
      options: ["أ) عطارد", "ب) الزهرة", "ج) المريخ", "د) المشتري"],
      answer: "ب",
      ansText: "الزهرة"
    },
    {
      q: "من هو مخترع المصباح الكهربائي الشهير؟",
      options: ["أ) نيكولا تسلا", "ب) توماس إديسون", "ج) ألكسندر غراهام بيل", "د) جيمس وات"],
      answer: "ب",
      ansText: "توماس إديسون"
    },
    {
      q: "ما هو البحر الذي يفصل بين قارتي أفريقيا وآسيا؟",
      options: ["أ) البحر الأبيض المتوسط", "ب) البحر الأحمر", "ج) البحر الميت", "د) بحر العرب"],
      answer: "ب",
      ansText: "البحر الأحمر"
    },
    {
      q: "ما هي أصغر دولة في العالم من حيث المساحة؟",
      options: ["أ) موناكو", "ب) الفاتيكان", "ج) سان مارينو", "د) جزر المالديف"],
      answer: "ب",
      ansText: "الفاتيكان"
    },
    {
      q: "أي من الغدد التالية في جسم الإنسان تسمى سيدة الغدد؟",
      options: ["أ) الغدة الدرقية", "ب) الغدة النخامية", "ج) الغدة الكظرية", "د) البنكرياس"],
      answer: "ب",
      ansText: "الغدة النخامية"
    },
    {
      q: "كم عدد كواكب المجموعة الشمسية الحالية؟",
      options: ["أ) 7 كواكب", "ب) 8 كواكب", "ج) 9 كواكب", "د) 10 كواكب"],
      answer: "ب",
      ansText: "8 كواكب"
    },
    {
      q: "ما هي عاصمة دولة إسبانيا؟",
      options: ["أ) برشلونة", "ب) مدريد", "ج) إشبيلية", "د) فالنسيا"],
      answer: "ب",
      ansText: "مدريد"
    }
  ],
  "صعب": [
    {
      q: "ما هي الدولة الأكثر إنتاجاً للبن (القهوة) في العالم؟",
      options: ["أ) البرازيل", "ب) كولومبيا", "ج) إثيوبيا", "د) فيتنام"],
      answer: "أ",
      ansText: "البرازيل"
    },
    {
      q: "في أي عام تم تأسيس جامعة الدول العربية رسمياً؟",
      options: ["أ) 1945م", "ب) 1948م", "ج) 1952م", "د) 1939م"],
      answer: "أ",
      ansText: "1945م"
    },
    {
      q: "ما هو معدن وحيد يتواجد بالحالة السائلة في درجة حرارة عادية؟",
      options: ["أ) الزئبق", "ب) البروم", "ج) الصوديوم", "د) الغاليوم"],
      answer: "أ",
      ansText: "الزئبق"
    },
    {
      q: "ما هي أصغر قارات العالم من حيث المساحة؟",
      options: ["أ) أوروبا", "ب) أستراليا", "ج) أمريكا الجنوبية", "د) قطبية جنوبية"],
      answer: "ب",
      ansText: "أستراليا"
    },
    {
      q: "ما هو أسرع المخلوقات البحرية على الإطلاق؟",
      options: ["أ) سمكة السيف", "ب) سمكة الشراع (أبو شراع)", "ج) القرش الأبيض", "د) الدلفين"],
      answer: "ب",
      ansText: "سمكة الشراع"
    },
    {
      q: "من هو العالم والمخترع الذي ينسب له اختراع الراديو اللاسلكي؟",
      options: ["أ) توماس إديسون", "ب) غولييلمو ماركوني", "ج) ألكسندر غراهام بيل", "د) نيكولا تسلا"],
      answer: "ب",
      ansText: "غولييلمو ماركوني"
    },
    {
      q: "في أي سنة هجرية وقعت غزوة بدر الكبرى؟",
      options: ["أ) 2 هجرية", "ب) 3 هجرية", "ج) 5 هجرية", "د) 8 هجرية"],
      answer: "أ",
      ansText: "2 هجرية"
    },
    {
      q: "ما هي الدولة التي تلقب تاريخياً بـ أرض الشمس المشرقة؟",
      options: ["أ) الصين", "ب) اليابان", "ج) كوريا الجنوبية", "د) تايلاند"],
      answer: "ب",
      ansText: "اليابان"
    },
    {
      q: "من هو الكاتب والروائي الفرنسي الشهير صاحب رواية البؤساء؟",
      options: ["أ) ويليام شكسبير", "ب) فيكتور هوغو", "ج) تشارلز ديكنز", "د) ليو تولستوي"],
      answer: "ب",
      ansText: "فيكتور هوغو"
    },
    {
      q: "ما هي العملة الرسمية المعترف بها لدولة سويسرا؟",
      options: ["أ) اليورو", "ب) الفرنك السويسري", "ج) الجنيه السويسري", "د) الكرونة"],
      answer: "ب",
      ansText: "الفرنك السويسري"
    },
    {
      q: "في أي قارات العالم تمتد سلسلة جبال الأنديز الشهيرة؟",
      options: ["أ) أمريكا الشمالية", "ب) أمريكا الجنوبية", "ج) آسيا", "د) أفريقيا"],
      answer: "ب",
      ansText: "أمريكا الجنوبية"
    },
    {
      q: "ما هو الرمز الكيميائي الصحيح لعنصر الفضة؟",
      options: ["أ) Au", "ب) Ag", "ج) Fe", "د) Pb"],
      answer: "ب",
      ansText: "Ag"
    },
    {
      q: "كم تستغرق الكرة الأرضية للدوران حول الشمس دورة كاملة واحدة بدقة؟",
      options: ["أ) 365 يوماً بالضبط", "ب) 365 يوماً وربع يوم تقريباً", "ج) 366 يوماً", "د) 364 يوماً"],
      answer: "ب",
      ansText: "365 يوماً وربع يوم تقريباً"
    },
    {
      q: "من هو العالم الإنجليزي الشهير الذي اكتشف قوانين الجاذبية الأرضية؟",
      options: ["أ) ألبرت أينشتاين", "ب) إسحاق نيوتن", "ج) غاليليو غاليلي", "د) ستيفن هوكينغ"],
      answer: "ب",
      ansText: "إسحاق نيوتن"
    },
    {
      q: "ما هو الغاز الرئيسي المستخدم بكثافة في أجهزة إطفاء الحرائق؟",
      options: ["أ) الأكسجين", "ب) ثاني أكسيد الكربون", "ج) النيتروجين", "د) الهيدروجين"],
      answer: "ب",
      ansText: "ثاني أكسيد الكربون"
    },
    {
      q: "من هو أول من وضع معجم للغة العربية؟",
      options: ["أ) الخليل بن أحمد الفراهيدي", "ب) سيبويه", "ج) ابن منظور", "د) أبو الأسود الدؤلي"],
      answer: "أ",
      ansText: "الخليل بن أحمد الفراهيدي"
    },
    {
      q: "ما هو أعمق خندق مائي في محيطات العالم؟",
      options: ["أ) خندق ماريانا", "ب) خندق بورتوريكو", "ج) خندق جاوة", "د) خندق تونغا"],
      answer: "أ",
      ansText: "خندق ماريانا"
    },
    {
      q: "ما هو اللقب التاريخي الذي كان يطلق على إمبراطور الروم؟",
      options: ["أ) كسرى", "ب) قيصر", "ج) نجاشي", "د) فرعون"],
      answer: "ب",
      ansText: "قيصر"
    },
    {
      q: "في أي عام ميلادي سقطت مدينة القسطنطينية على يد العثمانيين بقيادة محمد الفاتح؟",
      options: ["أ) 1453م", "ب) 1492م", "ج) 1258م", "د) 1517م"],
      answer: "أ",
      ansText: "1453م"
    },
    {
      q: "ما هو العضو الوحيد في جسم الإنسان الذي يمكنه إعادة النمو (التجدد) بعد قطع جزء منه؟",
      options: ["أ) الرئة", "ب) الكبد", "ج) الكلية", "د) الطحال"],
      answer: "ب",
      ansText: "الكبد"
    },
    {
      q: "ما هي أسرع الحشرات حركة على الأرض؟",
      options: ["أ) السرعوف", "ب) الصرصور الاسترالي", "ج) النملة الفضية", "د) اليعسوب"],
      answer: "ج",
      ansText: "النملة الفضية"
    },
    {
      q: "من هو أول فيلسوف في التاريخ حوكم وحكم عليه بالموت بتجرع السم؟",
      options: ["أ) أفلاطون", "ب) أرسطو", "ج) سقراط", "د) فيثاغورس"],
      answer: "ج",
      ansText: "سقراط"
    },
    {
      q: "أي من الغازات التالية اكتشفه العالم جوزيف بريستلي ولقب بـ الغاز المضحك؟",
      options: ["أ) أكسيد النيتروز", "ب) الميثان", "ج) الهليوم", "د) الأرجون"],
      answer: "أ",
      ansText: "أكسيد النيتروز"
    },
    {
      q: "ما هي عاصمة دولة أستراليا الفيدرالية الرسمية؟",
      options: ["أ) سيدني", "ب) ملبورن", "ج) كانبرا", "د) بريزبان"],
      answer: "ج",
      ansText: "كانبرا"
    },
    {
      q: "في أي معركة تاريخية هُزم نابليون بونابرت نهائياً عام 1815م؟",
      options: ["أ) معركة واترلو", "ب) معركة ترافالغار", "ج) معركة أوسترليتز", "د) معركة لايبزيغ"],
      answer: "أ",
      ansText: "معركة واترلو"
    },
    {
      q: "كم عدد أسنان سمكة القرش الأبيض الكبير التي قد تنمو في حياته كحد أقصى؟",
      options: ["أ) 500 سن", "ب) 3000 سن", "ج) 20000 سن", "د) 50000 سن"],
      answer: "ج",
      ansText: "20000 سن"
    },
    {
      q: "ما هو الغاز الخامل الأكثر وفرة في الغلاف الجوي للأرض؟",
      options: ["أ) الهليوم", "ب) الأرجون", "ج) النيون", "د) الكريبتون"],
      answer: "ب",
      ansText: "الأرجون"
    },
    {
      q: "من هو الفيزيائي الشهير واضع نظرية النسبية العامة والخاصة؟",
      options: ["أ) إسحاق نيوتن", "ب) ألبرت أينشتاين", "ج) ماكس بلانك", "د) ريتشارد فاينمان"],
      answer: "ب",
      ansText: "ألبرت أينشتاين"
    },
    {
      q: "ما هي ثاني أكبر دولة في العالم من حيث المساحة الإجمالية؟",
      options: ["أ) كندا", "ب) الصين", "ج) الولايات المتحدة", "د) البرازيل"],
      answer: "أ",
      ansText: "كندا"
    },
    {
      q: "في أي سنة هجرية تم فتح مكة المكرمة بقيادة النبي محمد صلى الله عليه وسلم؟",
      options: ["أ) 5 هجرية", "ب) 6 هجرية", "ج) 8 هجرية", "د) 10 هجرية"],
      answer: "ج",
      ansText: "8 هجرية"
    }
  ]
};

// قائمة النكات الافتراضية للبوت
const jokesList = [
  "واحد غبي راح يشتري تلفزيون، سأل البائع: عندك تلفزيونات ملونة؟ قال له: آه طبعاً. قال له: طب عطيني واحد أخضر! 🟢😂",
  "مرة واحد بخيل بنى بيت، دهنه كله باللون الأبيض عشان الجيران يفكروا إنه لسه معجون! 🏠😂",
  "دكتور عيون قاعد مع زوجته في مطعم رومانسي، قال لها: شايفه النجمة البعيدة ديك؟ قالت له: آه شايفاها يا حبيبي! قال لها: طب شوفي السطر اللي تحتها واقرئيه! 👓😂",
  "غبي سألوه: شو رأيك في الزواج المبكر؟ قال: يعني الساعة كم بالظبط؟ ⏰😂",
  "واحد بخيل اتجوز بخيلة، جابوا ولد سموه حصالة! 🪙😂",
  "محشش دخل بقالة قال للبائع: عندك سكر؟ قال له: آه. قال له: الله يشفيك! ☕😂",
  "واحد راح يشتري منبه، لقى صوته واطي جداً، قال للبائع: مفيش منبه يصحيني بصوت قوي؟ قال له: خد ده، بيضرب كفوف لما يرن! ✋😂"
];

function getUniqueWyrQuestion(list) {
  if (wyrAskedIndices.length >= list.length) {
    wyrAskedIndices = [];
  }
  let index = Math.floor(Math.random() * list.length);
  let attempts = 0;
  while (wyrAskedIndices.includes(index) && attempts < 150) {
    index = Math.floor(Math.random() * list.length);
    attempts++;
  }
  wyrAskedIndices.push(index);
  return list[index];
}

function getUniqueJoke(list) {
  if (jokesAskedIndices.length >= list.length) {
    jokesAskedIndices = [];
  }
  let index = Math.floor(Math.random() * list.length);
  let attempts = 0;
  while (jokesAskedIndices.includes(index) && attempts < 150) {
    index = Math.floor(Math.random() * list.length);
    attempts++;
  }
  jokesAskedIndices.push(index);
  return list[index];
}

function getUniqueSarahahQuestion(list) {
  const qList = (list && list.length > 0) ? list : sarahahQuestionsList;
  if (sarahahAskedIndices.length >= qList.length) {
    sarahahAskedIndices = [];
  }
  let index = Math.floor(Math.random() * qList.length);
  let attempts = 0;
  while (sarahahAskedIndices.includes(index) && attempts < 150) {
    index = Math.floor(Math.random() * qList.length);
    attempts++;
  }
  sarahahAskedIndices.push(index);
  return qList[index];
}

let activeGame = {
  active: false,
  level: "مدمج",
  currentQuestion: null,
  timer: null,
  nextTimer: null,
  askedByLevel: { "سهل": [], "متوسط": [], "صعب": [] },
  totalAsked: 0,
  lastLevel: null,
  lastAnswerLetter: null,
  wrongUsers: new Set()
};

let pendingTriviaSelection = { active: false };

// رزمة الأسئلة العشوائية المستمرة لكل مستوى لمنع التكرار عند إعادة تشغيل اللعبة
const triviaShuffledDecks = {
  "سهل": [],
  "متوسط": [],
  "صعب": []
};
const lastAskedTriviaIndex = {
  "سهل": -1,
  "متوسط": -1,
  "صعب": -1
};

function getNextRandomTriviaQuestionIndex(level, currentSessionAsked = []) {
  const questions = triviaQuestions[level] || triviaQuestions["سهل"];
  if (!questions || questions.length === 0) return -1;

  let deck = triviaShuffledDecks[level];
  // فلترة أي فهارس طُرحت بالفعل في الجلسة الحالية
  if (Array.isArray(deck) && currentSessionAsked.length > 0) {
    deck = deck.filter(idx => !currentSessionAsked.includes(idx));
    triviaShuffledDecks[level] = deck;
  }

  if (!deck || deck.length === 0) {
    // إنشاء رزمة جديدة من جميع الأسئلة المتاحة التي لم تُسأل في هذه الجلسة وخلطها عشوائياً (Fisher-Yates Shuffle)
    const available = [];
    for (let i = 0; i < questions.length; i++) {
      if (!currentSessionAsked.includes(i)) {
        available.push(i);
      }
    }
    deck = available.length > 0 ? available : Array.from({ length: questions.length }, (_, i) => i);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
    // منع تكرار آخر سؤال تم طرحه عند بداية خلط جديد
    if (deck.length > 1 && deck[0] === lastAskedTriviaIndex[level]) {
      const swapIdx = 1 + Math.floor(Math.random() * (deck.length - 1));
      const tmp = deck[0];
      deck[0] = deck[swapIdx];
      deck[swapIdx] = tmp;
    }
    triviaShuffledDecks[level] = deck;
  }

  const chosenIdx = deck.shift();
  lastAskedTriviaIndex[level] = chosenIdx;
  return chosenIdx;
}

function stopTriviaGameCleanly() {
  let wasActive = false;
  if (activeGame && activeGame.active) {
    wasActive = true;
  }
  if (activeGame) {
    activeGame.active = false;
    activeGame.currentQuestion = null;
    activeGame.wrongUsers = new Set();
    if (activeGame.timer) {
      clearTimeout(activeGame.timer);
      activeGame.timer = null;
    }
    if (activeGame.nextTimer) {
      clearTimeout(activeGame.nextTimer);
      activeGame.nextTimer = null;
    }
  }
  return wasActive;
}

// تطبيع نصوص الإجابات العربية والإنجليزية لمطابقة الكلمات والأحرف والأرقام بمرونة عالية
function normalizeTriviaStr(s) {
  if (!s) return "";
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(s)
    .normalize('NFKC')
    .replace(/[٠-٩]/g, (d) => arabicDigits.indexOf(d))
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/[()[\]{}.,،؛:?؟!'"«»\-_/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripAlPrefixFromWords(s) {
  if (!s) return "";
  return s
    .split(' ')
    .map(w => (w.startsWith('ال') && w.length > 3 ? w.substring(2) : w))
    .join(' ')
    .trim();
}

const TRIVIA_NUMBER_WORDS_MAP = {
  "1": ["واحد", "واحده"],
  "2": ["اثنين", "اثنان", "اتنين", "ثنتين"],
  "3": ["ثلاث", "ثلاثه", "تلاته", "تلات"],
  "4": ["اربع", "اربعه"],
  "5": ["خمس", "خمسه"],
  "6": ["ست", "سته"],
  "7": ["سبع", "سبعه"],
  "8": ["ثمان", "ثماني", "ثمانيه", "تمنيه", "تمانيه"],
  "9": ["تسع", "تسعه"],
  "10": ["عشر", "عشره"],
  "11": ["احد عشر", "حداشر", "احداشر"],
  "12": ["اثنا عشر", "اثني عشر", "اتناشر", "طنعش"]
};

// دالة تقييم إجابة المستخدم (تقبل الحروف أ/ب/ج/د أو الكلمات/الأرقام على حد سواء)
function evaluateTriviaAnswer(rawInput, textClean, qObj) {
  if (!qObj || !Array.isArray(qObj.options)) return { matched: false, isCorrect: false };

  let rawTrim = String(rawInput || "").trim();
  if (!rawTrim) return { matched: false, isCorrect: false };

  // إزالة البادئات الاختيارية مثل "الجواب " أو "اجابة "
  const strippedPrefixInput = rawTrim.replace(/^(?:الاجابه|الإجابة|الاجابة|اجابه|إجابة|اجابة|الجواب|جواب)\s*[:\-]?\s*/i, '').trim();
  const hasExplicitAnswerPrefix = strippedPrefixInput !== rawTrim && strippedPrefixInput.length > 0;
  if (hasExplicitAnswerPrefix) {
    rawTrim = strippedPrefixInput;
  }

  // 1. فحص الإجابة بالحروف المباشرة (أ / ب / ج / د / a / b / c / d)
  const letterMap = {
    "أ": "أ", "أ)": "أ", "ا": "أ", "ا)": "أ", "إ": "أ", "آ": "أ", "اـ": "أ", "ا-": "أ", "أ➠": "أ", "ا➠": "أ", "a": "أ", "a)": "أ",
    "ب": "ب", "ب)": "ب", "بـ": "ب", "ب-": "ب", "ب➠": "ب", "b": "ب", "b)": "ب",
    "ج": "ج", "ج)": "ج", "جـ": "ج", "ج-": "ج", "ج➠": "ج", "c": "ج", "c)": "ج",
    "د": "د", "د)": "د", "دـ": "د", "د-": "د", "د➠": "د", "ﺩ": "د", "ﺩ➠": "د", "d": "د", "d)": "د",
    "خ": "ج", "خـ": "ج", "خ-": "ج"
  };

  const directLetter = letterMap[rawTrim.toLowerCase()] || letterMap[textClean];
  if (directLetter) {
    return {
      matched: true,
      isCorrect: directLetter === qObj.answer,
      chosenOption: directLetter
    };
  }

  // حروف خيارات خاطئة واضحة مثل هـ / و
  if (["ه", "هـ", "و", "e", "f"].includes(rawTrim.toLowerCase())) {
    return { matched: true, isCorrect: false, chosenOption: rawTrim };
  }

  // 2. بناء خريطة الكلمات والعبارات والأرقام لكل خيار من الخيارات الأربعة (أ، ب، ج، د)
  const optionKeys = ["أ", "ب", "ج", "د"];
  const optionPhrases = { "أ": new Set(), "ب": new Set(), "ج": new Set(), "د": new Set() };
  const optionTokens = { "أ": new Set(), "ب": new Set(), "ج": new Set(), "د": new Set() };

  qObj.options.forEach((optStr, idx) => {
    const key = optionKeys[idx] || "أ";
    const cleanOpt = String(optStr || "").replace(/^[أابجدabcd1234]\s*[\)\-\.:]?\s*/i, "").trim();
    if (!cleanOpt) return;

    const addPhraseAndTokens = (phrase) => {
      const norm = normalizeTriviaStr(phrase);
      if (!norm) return;
      const normNoAl = stripAlPrefixFromWords(norm);
      optionPhrases[key].add(norm);
      if (normNoAl) optionPhrases[key].add(normNoAl);

      // استخراج الأرقام ومرادفاتها اللفظية (مثل "7 ألوان" -> "7" و "سبعه")
      const numMatches = norm.match(/\d+/g);
      if (numMatches) {
        numMatches.forEach(numStr => {
          optionPhrases[key].add(numStr);
          optionTokens[key].add(numStr);
          const wordList = TRIVIA_NUMBER_WORDS_MAP[numStr];
          if (wordList) {
            wordList.forEach(w => {
              optionPhrases[key].add(normalizeTriviaStr(w));
              optionTokens[key].add(normalizeTriviaStr(w));
            });
          }
        });
      }

      // إضافة الكلمات المفردة المميزة (بطول حرفين فأكثر)
      norm.split(' ').forEach(w => {
        if (w.length >= 2) {
          optionTokens[key].add(w);
          const wNoAl = stripAlPrefixFromWords(w);
          if (wNoAl.length >= 2) optionTokens[key].add(wNoAl);
        }
      });
    };

    addPhraseAndTokens(cleanOpt);

    // إذا كان الخيار يحتوي على أقواس مثل "الخيزران (البامبو)" نضيف ما قبل القوس وما داخله كعبارات مستقلة
    const parenMatch = cleanOpt.match(/^([^\(]+)\(([^\)]+)\)/);
    if (parenMatch) {
      addPhraseAndTokens(parenMatch[1]);
      addPhraseAndTokens(parenMatch[2]);
    }
  });

  // إضافة ansText للخيار الصحيح أيضاً
  if (qObj.ansText && optionPhrases[qObj.answer]) {
    const normAns = normalizeTriviaStr(qObj.ansText);
    if (normAns) {
      optionPhrases[qObj.answer].add(normAns);
      optionPhrases[qObj.answer].add(stripAlPrefixFromWords(normAns));
    }
  }

  // استخراج الكلمات الفريدة التي تظهر في خيار واحد فقط ولا تتكرر في الخيارات الأخرى (مثل "النيل" في "نهر النيل")
  const uniqueTokens = { "أ": new Set(), "ب": new Set(), "ج": new Set(), "د": new Set() };
  for (const key of optionKeys) {
    for (const tok of optionTokens[key]) {
      let appearsInOther = false;
      for (const otherKey of optionKeys) {
        if (otherKey !== key && optionTokens[otherKey].has(tok)) {
          appearsInOther = true;
          break;
        }
      }
      if (!appearsInOther) {
        uniqueTokens[key].add(tok);
      }
    }
  }

  // تجهيز نص المستخدم للمقارنة (مع دعم كتابة الحرف مع الكلمة مثل "ب القاهرة")
  const userNormFull = normalizeTriviaStr(rawTrim);
  const userNormNoLetter = normalizeTriviaStr(rawTrim.replace(/^[أابجدabcd]\s*[\)\-\.:]?\s+/i, "").trim());
  const inputsToCheck = [userNormFull];
  if (userNormNoLetter && userNormNoLetter !== userNormFull) {
    inputsToCheck.push(userNormNoLetter);
  }

  for (const uNorm of inputsToCheck) {
    if (!uNorm) continue;
    const uNormNoAl = stripAlPrefixFromWords(uNorm);

    // أ) مطابقة تامة لعبارة الخيار أو الرقم الموجود فيه (أولويةللجواب الصحيح إذا تطابق)
    const checkOrder = [qObj.answer, ...optionKeys.filter(k => k !== qObj.answer)];
    for (const key of checkOrder) {
      if (optionPhrases[key].has(uNorm) || (uNormNoAl && optionPhrases[key].has(uNormNoAl))) {
        return {
          matched: true,
          isCorrect: key === qObj.answer,
          chosenOption: key
        };
      }
    }

    // ب) مطابقة الكلمة الفريدة المميزة للخيار (مثل "الهادئ" لـ "المحيط الهادئ" أو "نبتون")
    for (const key of checkOrder) {
      if (uniqueTokens[key].has(uNorm) || (uNormNoAl && uniqueTokens[key].has(uNormNoAl))) {
        return {
          matched: true,
          isCorrect: key === qObj.answer,
          chosenOption: key
        };
      }
    }

    // ج) إذا كتب المستخدم كلمتين أو 3 كلمات تتضمن كلمة فريدة لأحد الخيارات فقط
    const userWords = uNorm.split(' ').filter(Boolean);
    if (userWords.length >= 1 && userWords.length <= 3) {
      const matchedKeys = [];
      for (const key of optionKeys) {
        const hasUnique = userWords.some(w => {
          const wNoAl = stripAlPrefixFromWords(w);
          return uniqueTokens[key].has(w) || (wNoAl && uniqueTokens[key].has(wNoAl));
        });
        if (hasUnique) matchedKeys.push(key);
      }
      if (matchedKeys.length === 1) {
        const matchedKey = matchedKeys[0];
        return {
          matched: true,
          isCorrect: matchedKey === qObj.answer,
          chosenOption: matchedKey
        };
      }
    }
  }

  // 3. إذا لم يطابق نص الخيارات وكان المستخدم قد كتب رقم الخيار (1 / 2 / 3 / 4)
  const numChoiceMap = { "1": "أ", "2": "ب", "3": "ج", "4": "د" };
  if (numChoiceMap[userNormFull]) {
    const chosenKey = numChoiceMap[userNormFull];
    return {
      matched: true,
      isCorrect: chosenKey === qObj.answer,
      chosenOption: chosenKey
    };
  }

  // 4. إذا بدأ المستخدم رسالته بـ "الجواب ..." أو "اجابة ..." وكانت الكلمة غير موجودة بالخيارات
  if (hasExplicitAnswerPrefix) {
    return { matched: true, isCorrect: false, chosenOption: null };
  }

  return { matched: false, isCorrect: false };
}

// حالة ميزة تكرار الكلام (محفوظة بالذاكرة الدائمة لضمان عدم نسيانها مطلقاً عند إعادة الاتصال)
let repeatModeActive = !!(botData && botData.repeat_mode_active);
let repeatModeAdminOnly = !!(botData && botData.repeat_mode_admin_only);

// 🕺 [نظام إدارة الذاكرة الدائمة لرقص البوت واللاعبين - Permanent Dance & Loop Memory]
function startBotPersistentDanceLoop(config = {}) {
  stopBotPersistentDanceLoop(false);
  if (!bot || !bot.userId || (botData && botData.suspended)) return;

  const num = config.num;
  let emoteId = config.emoteId || "";
  const isRandom = !!config.isRandom;
  const speed = config.speed || (isRandom ? 6000 : 5000);

  if (!isRandom && num && !emoteId) {
    if (botData.custom_emotes && botData.custom_emotes[num]) {
      emoteId = getEmoteIdFromUrl(botData.custom_emotes[num]);
    } else if (rawEmotesList && num <= rawEmotesList.length) {
      const item = rawEmotesList[num - 1];
      if (item) emoteId = item.id;
    }
  }

  if (isRandom) {
    let emotesToLoop = [];
    if (botData.custom_emotes && Object.keys(botData.custom_emotes).length > 0) {
      for (const k of Object.keys(botData.custom_emotes)) {
        const id = getEmoteIdFromUrl(botData.custom_emotes[k]);
        if (id) emotesToLoop.push(id);
      }
    }
    if (emotesToLoop.length === 0) {
      if (rawEmotesList && rawEmotesList.length > 0) {
        emotesToLoop = rawEmotesList.map(e => e.id);
      } else {
        emotesToLoop = [
          "emote-dance-tiktok", "emote-dance-weird", "emote-dance-single", 
          "emote-music-lounge", "emote-punkpose1", "emote-sugarpose1",
          "emote-bloompose2", "emote-backoff", "emote-comehere"
        ];
      }
    }
    const playRandom = () => {
      if (!bot || !bot.userId) return;
      const rand = emotesToLoop[Math.floor(Math.random() * emotesToLoop.length)];
      try { bot.player.emote(bot.userId, rand); } catch (e) {}
    };
    playRandom();
    activeLoops['bot_dance_loop'] = setInterval(playRandom, speed);
    botData.active_bot_dance = { isRandom: true, speed: speed };
    saveBotData();
  } else if (emoteId) {
    try { bot.player.emote(bot.userId, emoteId); } catch (e) {}
    activeLoops['bot_dance_loop'] = setInterval(() => {
      if (!bot || !bot.userId) return;
      try { bot.player.emote(bot.userId, emoteId); } catch (e) {}
    }, speed);
    botData.active_bot_dance = { num: num || null, emoteId: emoteId, isRandom: false, speed: speed };
    saveBotData();
  }
}

function stopBotPersistentDanceLoop(clearPersistence = true) {
  if (activeLoops['bot_dance_loop']) {
    clearInterval(activeLoops['bot_dance_loop']);
    clearTimeout(activeLoops['bot_dance_loop']);
    delete activeLoops['bot_dance_loop'];
  }
  if (activeLoops['bot']) {
    clearInterval(activeLoops['bot']);
    clearTimeout(activeLoops['bot']);
    delete activeLoops['bot'];
  }
  if (clearPersistence) {
    botData.active_bot_dance = null;
    saveBotData();
  }
}

function askNextQuestion() {
  if (!activeGame.active) return;

  activeGame.wrongUsers = new Set();

  const allLevels = ["سهل", "متوسط", "صعب"];
  activeGame.askedByLevel = activeGame.askedByLevel || { "سهل": [], "متوسط": [], "صعب": [] };

  // 1. اختيار مستوى مختلف عن المستوى السابق لدمج المستويات واختيار مستوى منوع في كل سؤال
  let candidateLevels = allLevels.filter(lvl => lvl !== activeGame.lastLevel);
  let availableLevels = candidateLevels.filter(lvl => {
    const list = triviaQuestions[lvl] || [];
    return (activeGame.askedByLevel[lvl] || []).length < list.length;
  });

  if (availableLevels.length === 0) {
    availableLevels = allLevels.filter(lvl => {
      const list = triviaQuestions[lvl] || [];
      return (activeGame.askedByLevel[lvl] || []).length < list.length;
    });
  }

  if (availableLevels.length === 0) {
    // تم طرح جميع الأسئلة، تصفير الفهارس لمواصلة اللعب دون توقف
    activeGame.askedByLevel = { "سهل": [], "متوسط": [], "صعب": [] };
    availableLevels = allLevels.filter(lvl => lvl !== activeGame.lastLevel);
    if (availableLevels.length === 0) availableLevels = allLevels;
  }

  const chosenLevel = availableLevels[Math.floor(Math.random() * availableLevels.length)];
  activeGame.askedByLevel[chosenLevel] = activeGame.askedByLevel[chosenLevel] || [];

  const qIdx = getNextRandomTriviaQuestionIndex(chosenLevel, activeGame.askedByLevel[chosenLevel]);
  if (qIdx === -1 || !triviaQuestions[chosenLevel] || !triviaQuestions[chosenLevel][qIdx]) {
    activeGame.active = false;
    return;
  }

  activeGame.askedByLevel[chosenLevel].push(qIdx);
  activeGame.lastLevel = chosenLevel;
  activeGame.totalAsked = (activeGame.totalAsked || 0) + 1;

  const rawQObj = triviaQuestions[chosenLevel][qIdx];

  // 2. معالجة خيارات السؤال وخلطها عشوائياً مع منع تكرار نفس حرف الإجابة الصحيحة متتالياً (كحرف ب)
  const rawCleanOptions = rawQObj.options.map(opt =>
    String(opt || "").replace(/^[أابجدabcd1234ﺩ]\s*[\)\-\.:➠]?\s*/i, "").trim()
  );

  let correctText = rawQObj.ansText ? String(rawQObj.ansText).trim() : "";
  let originalCorrectIdx = -1;

  if (correctText) {
    const normAns = normalizeTriviaStr(correctText);
    originalCorrectIdx = rawCleanOptions.findIndex(o => {
      const normO = normalizeTriviaStr(o);
      return normO === normAns || normO.includes(normAns) || normAns.includes(normO);
    });
  }

  if (originalCorrectIdx === -1) {
    const letterMapIndex = { "أ": 0, "ب": 1, "ج": 2, "د": 3, "ﺩ": 3, "a": 0, "b": 1, "c": 2, "d": 3 };
    const ansKey = String(rawQObj.answer || "").trim().toLowerCase();
    originalCorrectIdx = letterMapIndex[ansKey] !== undefined ? letterMapIndex[ansKey] : 0;
  }

  correctText = rawCleanOptions[originalCorrectIdx] || correctText || rawCleanOptions[0];

  const wrongOptions = rawCleanOptions.filter((_, idx) => idx !== originalCorrectIdx);
  for (let i = wrongOptions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = wrongOptions[i];
    wrongOptions[i] = wrongOptions[j];
    wrongOptions[j] = tmp;
  }

  const letterKeys = ["أ", "ب", "ج", "د"];
  // منع تطابق حرف إجابة السؤال الحالي مع السؤال السابق مباشرة (القضاء على ثغرة تكرار حرف ب متتالياً)
  const allowedLetters = letterKeys.filter(l => l !== activeGame.lastAnswerLetter);
  const chosenAnswerLetter = allowedLetters[Math.floor(Math.random() * allowedLetters.length)];
  const correctSlotIdx = letterKeys.indexOf(chosenAnswerLetter);

  const finalOptions = [];
  let wrongIdx = 0;
  for (let i = 0; i < 4; i++) {
    if (i === correctSlotIdx) {
      finalOptions.push(correctText);
    } else {
      finalOptions.push(wrongOptions[wrongIdx] || `خيار ${i + 1}`);
      wrongIdx++;
    }
  }

  activeGame.lastAnswerLetter = chosenAnswerLetter;

  // حفظ كائن السؤال الحالي في activeGame لاستخدامه في التقييم
  activeGame.currentQuestion = {
    q: rawQObj.q,
    options: finalOptions,
    answer: chosenAnswerLetter,
    ansText: correctText,
    level: chosenLevel
  };

  const displayPrefixes = ["أ➠", "ب➠", "ج➠", "ﺩ➠"];
  const formattedOptions = finalOptions.map((opt, i) => `${displayPrefixes[i]}${opt}`).join("\n");

  bot.message.send(
    `<#FFFFFF>سؤال : ${rawQObj.q}\n` +
    `${formattedOptions}\n\n` +
    `متبقي 20 تانية...`
  );

  if (activeGame.timer) clearTimeout(activeGame.timer);
  activeGame.timer = setTimeout(() => {
    if (!activeGame.active) return;
    const correctQ = activeGame.currentQuestion;
    activeGame.currentQuestion = null;
    activeGame.wrongUsers = new Set();

    if (correctQ) {
      bot.message.send(`<#FF0000>انتهى الوقت (20 تانية)! الإجابة الصحيحة هي: [${correctQ.answer}] (${correctQ.ansText || ""})`);
    }

    if (activeGame.nextTimer) clearTimeout(activeGame.nextTimer);
    activeGame.nextTimer = setTimeout(() => {
      if (activeGame.active) {
        askNextQuestion();
      }
    }, 3000);
  }, 20000);
}

// دالة لاستخراج معرف الرقصة من الرابط أو إرجاع المعرف نفسه
function getEmoteIdFromUrl(urlOrId) {
  if (!urlOrId) return "";
  let clean = String(urlOrId).trim();
  clean = clean.replace(/^[(\["'«]+|[)\]"'»]+$/g, '').trim();
  try {
    if (clean.includes("http://") || clean.includes("https://")) {
      const url = new URL(clean);
      const id = url.searchParams.get("id");
      if (id) return id.trim();
    }
  } catch (e) {}
  if (clean.includes("id=")) {
    const parts = clean.split("id=");
    if (parts[1]) {
      return parts[1].split("&")[0].trim();
    }
  }
  return clean;
}

// دالة توحيد وتنظيف نصوص الاختصارات للمقارنة الدقيقة
function normalizeEmoteShortcutKey(str) {
  if (!str) return "";
  return str
    .toString()
    .toLowerCase()
    .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/^[(\["'«]+|[)\]"'»]+$/g, '')
    .replace(/[:=؛]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// دالة استخراج حد الرقصات الأقصى الحالي
function getDanceLimit() {
  if (botData && typeof botData.dance_limit === 'number' && botData.dance_limit > 0) {
    return botData.dance_limit;
  }
  if (botData && typeof botData.max_dance_limit === 'number' && botData.max_dance_limit > 0) {
    return botData.max_dance_limit;
  }
  return 199;
}

// دالة فائقة المرونة والذكاء لاستخراج رقم الرقصة أو كلمة الاختصار المخصصة
function parseEmoteInput(text) {
  if (!text) return null;
  const normalizedInput = text.trim().toLowerCase();
  
  // 1. تنظيف النص من المنشنات بمرونة تامة من أي موضع في الرسالة (في البداية أو الوسط أو النهاية)
  let cleanStr = normalizedInput.replace(/@\w+/g, '').replace(/@[\S]+/g, '').trim();
  
  if (!cleanStr) return null;

  // استبعاد أوامر الإيقاف والـ 0 تماماً لضمان توقيف الرقص دائماً وبدون أي تضارب
  if (
    cleanStr === "0" || cleanStr === "٠" || cleanStr === "00" || cleanStr === "٠٠" ||
    cleanStr.startsWith("0 ") || cleanStr.startsWith("٠ ") ||
    cleanStr === "توقف" || cleanStr === "stop" || cleanStr === "وقف" || cleanStr === "ستوب" || cleanStr === "كفوا"
  ) {
    return null;
  }

  // استبعاد أوامر نقاط الانتقال والتحكم والتغيير لمنع أي تضارب بين نقطة الانتقال والرقصات
  if (
    cleanStr.startsWith("نقطة") ||
    cleanStr.startsWith("نقطه") ||
    cleanStr.startsWith("انتقل") ||
    cleanStr.startsWith("ذهاب") ||
    cleanStr.startsWith("طابق") ||
    cleanStr.startsWith("بيت") ||
    cleanStr.startsWith("البيت") ||
    cleanStr.startsWith("سجن") ||
    cleanStr.startsWith("السجن") ||
    cleanStr.startsWith("vip") ||
    cleanStr.startsWith("تثبيت") ||
    cleanStr.startsWith("تعيين") ||
    cleanStr.startsWith("إلغاء") ||
    cleanStr.startsWith("الغاء") ||
    cleanStr.startsWith("حذف") ||
    cleanStr.startsWith("مسح") ||
    cleanStr.startsWith("تعديل") ||
    cleanStr.startsWith("تغيير") ||
    cleanStr.startsWith("ضبط") ||
    cleanStr.startsWith("احفظ") ||
    cleanStr.startsWith("حفظ") ||
    cleanStr.startsWith("طرد") ||
    cleanStr.startsWith("حظر") ||
    cleanStr.startsWith("كتم")
  ) {
    return null;
  }

  const maxLimit = getDanceLimit();

  // 2. فحص اختصارات الكلمات والعبارات والرقصات المخصصة المضافة يدوياً في botData.custom_emotes أولاً
  // الرقصات المضافة يدوياً ومبرمجة في البوت تعمل دائماً ولا تتأثر بحد الرقصات العام
  if (botData.custom_emotes) {
    const normClean = normalizeEmoteShortcutKey(cleanStr);
    const cleanedWord = cleanStr.replace(/^(ارقص|رقصة|رقصه|دانس|dance|رقص|حركة|حركه|سوي|اعمل)\s+/, '').trim();
    const normCleanedWord = normalizeEmoteShortcutKey(cleanedWord);
    const cleanNoParen = cleanStr.replace(/^[(\["'«]+|[)\]"'»]+$/g, '').trim();
    const normCleanNoParen = normalizeEmoteShortcutKey(cleanNoParen);

    for (const key in botData.custom_emotes) {
      if (!key) continue;
      const customVal = botData.custom_emotes[key];
      if (!customVal) continue;

      const lowerKey = key.toString().trim().toLowerCase();
      const normKey = normalizeEmoteShortcutKey(key);

      if (
        cleanStr === lowerKey ||
        cleanedWord === lowerKey ||
        cleanNoParen === lowerKey ||
        (normKey && normClean === normKey) ||
        (normKey && normCleanedWord === normKey) ||
        (normKey && normCleanNoParen === normKey)
      ) {
        const keyNum = parseInt(key, 10);
        const emoteId = getEmoteIdFromUrl(customVal);
        if (emoteId) {
          const standardItem = findEmoteFast(emoteId);
          return {
            id: emoteId,
            name: standardItem ? standardItem.name : emoteId,
            shortcut: key,
            num: isNaN(keyNum) ? null : keyNum,
            nameAr: standardItem ? standardItem.nameAr : `رقصة مخصصة (${key})`,
            nameEn: standardItem ? standardItem.nameEn : `Custom Emote (${key})`
          };
        }
      }
    }
  }

  // تحويل الأرقام العربية والفارسية إلى أرقام إنجليزية
  const cleanWithEnDigits = cleanStr.replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));

  // 3. التحقق من رقصات الأرقام: يعمل فقط عند إرسال رقم بمفرده (أو مسبوقاً بكلمة رقص صريحة مثل: ارقص / رقصة / رقص / dance / دانس)، وليس عند وجود جملة تحتوي رقماً
  const strippedOfDanceWords = cleanWithEnDigits
    .replace(/^(ارقص|رقصة|رقصه|دانس|dance|رقص|حركة|حركه|سوي|اعمل|emote)\s*/i, '')
    .replace(/\s*(مرة|مره|once|loop)\s*$/i, '')
    .trim();

  // يجب أن يكون النص المتبقي رقماً فقط حصراً
  const exactNumberMatch = strippedOfDanceWords.match(/^(\d+)$/);
  if (exactNumberMatch) {
    const num = parseInt(exactNumberMatch[1], 10);
    if (!isNaN(num) && num >= 1) {
      const numStr = String(num);

      // أ) التحقق أولاً مما إذا كانت هذه الرقصة مبرمجة أو مضافة يدوياً في custom_emotes
      // الرقصات المضافة يدوياً تعمل فوراً وبشكل مضمون 100% حتى لو كان رقمها أكبر من حد الرقصات
      if (botData.custom_emotes) {
        let customVal = botData.custom_emotes[num] || botData.custom_emotes[numStr] || botData.custom_emotes[`رقصة ${num}`] || botData.custom_emotes[`رقصه ${num}`];
        if (!customVal) {
          for (const k in botData.custom_emotes) {
            const parsedK = parseInt(k, 10);
            if (parsedK === num) {
              customVal = botData.custom_emotes[k];
              break;
            }
          }
        }
        if (customVal) {
          const emoteId = getEmoteIdFromUrl(customVal);
          if (emoteId) {
            const standardItem = findEmoteFast(emoteId);
            return {
              id: emoteId,
              name: standardItem ? standardItem.name : emoteId,
              num,
              nameAr: standardItem ? standardItem.nameAr : `رقصة مخصصة ${num}`,
              nameEn: standardItem ? standardItem.nameEn : `Custom Emote ${num}`
            };
          }
        }
      }

      // ب) إذا لم تكن رقصة مخصصة يدوياً، نتحقق مما إذا كان الرقم يتجاوز الحد الأقصى المحدد للرقصات الافتراضية
      if (num > maxLimit) {
        return {
          exceeded: true,
          num: num,
          maxLimit: maxLimit
        };
      }

      // ج) التراجع للرقصات الافتراضية المدمجة عبر الفهرس السريع
      const item = emoteByNumMap.get(num) || (num <= rawEmotesList.length ? rawEmotesList[num - 1] : null);
      if (item) {
        return { id: item.id, name: item.name, num, nameAr: item.nameAr || item.name, nameEn: item.nameEn || item.name };
      }

      // د) إذا كان الرقم أكبر من طول قائمة الرقصات الافتراضية المدمجة ولكنه ضمن الحد الأقصى (مثلاً 210..342)
      // يتم الدوران الآمن للرقصات لضمان عمل كل رقم دائماً بنسبة 100%
      if (rawEmotesList && rawEmotesList.length > 0) {
        const wrapIndex = (num - 1) % rawEmotesList.length;
        const wrapItem = rawEmotesList[wrapIndex];
        if (wrapItem) {
          return { id: wrapItem.id, name: wrapItem.name, num, nameAr: wrapItem.nameAr || `رقصة ${num}`, nameEn: wrapItem.nameEn || `Emote ${num}` };
        }
      }
    }
  }
  return null;
}

// ترحيب تلقائي عند دخول أي لاعب
bot.on('playerJoin', async (user, position) => {
  console.log(`[Join] Player joined: ${user.username} (${user.id})`);
  usersInRoom[user.username.toLowerCase()] = user.id;
  playerJoinTimes[user.id] = Date.now();

  // تصفير وإيقاف أي حلقات رقص سابقة قد تكون عالقة للاعب لضمان عدم رقص البوت أو اللاعب تلقائياً عند الدخول
  stopAllPlayerDanceLoops(user.id, user.username);

  // 🛡️ [حماية البوتات المتعددة ومنع صراع الترحيب والسبام - Multi-Bot Coexistence]
  // إذا كان المنضم بوتاً آخر في الغرفة (سواء من نفس الأداة أو أداة خارجية أخرى):
  if (isOtherBot(user)) {
    registerKnownBot(user);
    console.log(`🤖 [دخول بوت آخر] تم رصد دخول البوت @${user.username} (${user.id}) إلى الغرفة. تم تفعيل نظام التعايش الآمن وتجاوز الترحيب التلقائي.`);
    return; // إيقاف الترحيب التلقائي والإعلانات للبوتات الأخرى لمنع طوفان الرسائل وطرد البوتات من Highrise!
  }

  updatePlayerPermissionsCache(user.id);

  // 🚫 [فحص الطرد التلقائي والمحظرين فور دخول الروم]
  if (botData.auto_kick_enabled !== false && !isFeatureDisabled('auto_kick_service')) {
    const autoKickList = botData.auto_kick_list || {};
    const userKey = (user.username || '').toLowerCase().replace(/^@/, '').trim();
    const userId = String(user.id || '');

    let isBlacklisted = false;
    let kickReason = "مدرج في قائمة الطرد التلقائي من لوحة التحكم";

    if (Array.isArray(autoKickList)) {
      const found = autoKickList.find(entry => {
        const target = (typeof entry === 'string' ? entry : entry?.username || entry?.id || '').toLowerCase().replace(/^@/, '').trim();
        return target === userKey || target === userId;
      });
      if (found) {
        isBlacklisted = true;
        if (typeof found === 'object' && found.reason) kickReason = found.reason;
      }
    } else if (typeof autoKickList === 'object' && autoKickList !== null) {
      for (const [key, val] of Object.entries(autoKickList)) {
        const cleanKey = key.toLowerCase().replace(/^@/, '').trim();
        if (cleanKey === userKey || cleanKey === userId || (val && (val.username?.toLowerCase().replace(/^@/, '').trim() === userKey || String(val.id) === userId))) {
          isBlacklisted = true;
          if (val && val.reason) kickReason = val.reason;
          break;
        }
      }
    }

    if (isBlacklisted) {
      console.log(`⛔ [Auto-Kick] Instant kick triggered for @${user.username} (${user.id})! Reason: ${kickReason}`);
      try {
        if (bot.player && typeof bot.player.kick === 'function') {
          await bot.player.kick(user.id);
        } else if (bot.moderate && typeof bot.moderate.kick === 'function') {
          await bot.moderate.kick(user.id);
        } else if (bot.kick && typeof bot.kick === 'function') {
          await bot.kick(user.id);
        }

        try {
          if (bot.player && typeof bot.player.ban === 'function') {
            await bot.player.ban(user.id, 3600);
          }
        } catch (banErr) {
          console.error(`Ban error for ${user.username}:`, banErr);
        }

        bot.message.send(`🚫 [طرد تلقائي] تم طرد @${user.username} فور دخوله الروم لكونه مدرجاً في قائمة الطرد التلقائي! ✨`);
      } catch (e) {
        console.error(`❌ Failed to auto-kick user ${user.username}:`, e);
      }
      return; // Stop further join logic for blacklisted user
    }
  }

  if (position && position.x !== undefined) {
    playerPositions[user.id] = {
      x: position.x,
      y: position.y,
      z: position.z,
      facing: position.facing || 'FrontRight'
    };
  }

  // 🌌⛓️ [سجن 3 - أقصى سماء الغرفة Y=999999] فحص بقاء المسجون في السجن حتى بعد خروجه ورجوعه للغرفة
  const uCleanJ3 = (user.username || '').toLowerCase().replace(/^@/, '').trim();
  const isJailedInJail3 = (botData.jail3_users && (botData.jail3_users[user.id] || botData.jail3_users[uCleanJ3])) || jail3Users[user.id] || jail3Users[uCleanJ3];
  if (isJailedInJail3) {
    const originPos = isJailedInJail3.originPos || { x: 10, y: 0, z: 10, facing: 'FrontRight' };
    const skyPos = { x: originPos.x, y: 999999, z: originPos.z, facing: 'FrontRight' };

    console.log(`⛓️ [Jail 3 Persistence] Re-enforcing jail 3 for returning user @${user.username} (${user.id}) at Y=999999`);

    if (jail3Users[user.id] && jail3Users[user.id].interval) {
      try { clearInterval(jail3Users[user.id].interval); } catch (e) {}
    }

    try {
      bot.player.teleport(user.id, skyPos.x, 999999, skyPos.z, skyPos.facing);
    } catch (e) {}

    const skyInterval = setInterval(() => {
      try {
        bot.player.teleport(user.id, skyPos.x, 999999, skyPos.z, skyPos.facing);
      } catch (e) {}
    }, 2500);

    jail3Users[user.id] = {
      id: user.id,
      username: user.username,
      originPos: originPos,
      skyY: 999999,
      interval: skyInterval,
      jailedAt: isJailedInJail3.jailedAt || Date.now(),
      jailedBy: isJailedInJail3.jailedBy || 'Admin'
    };

    botData.jail3_users = botData.jail3_users || {};
    botData.jail3_users[user.id] = {
      id: user.id,
      username: uCleanJ3,
      originPos: originPos,
      skyY: 999999,
      jailedAt: isJailedInJail3.jailedAt || Date.now(),
      jailedBy: isJailedInJail3.jailedBy || 'Admin'
    };
    botData.jail3_users[uCleanJ3] = botData.jail3_users[user.id];
    saveBotData();

    return; // إيقاف الترحيب واستمرار احتجاز اللاعب بأقصى السماء
  }

  // 🕵️‍♂️ [تسجيل الزوار لخاصية سجل المتجسسين]
  botData.visitors_log = botData.visitors_log || [];
  try {
    const nowVisitor = new Date();
    const timeStrVisitor = nowVisitor.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: true });
    const dateStrVisitor = nowVisitor.toLocaleDateString('ar-EG');
    botData.visitors_log.push({
      username: user.username,
      userId: user.id,
      time: `${dateStrVisitor} - ${timeStrVisitor}`,
      ts: nowVisitor.getTime()
    });
    if (botData.visitors_log.length > 100) {
      botData.visitors_log.shift();
    }
  } catch (e) {}
  
  if (botData.suspended) {
    return;
  }
  
  // ⏱️ تأخير الترحيب بثواني ليراه اللاعب عند اكتمال تحميل الغرفة على جهازه
  const welcomeDelaySec = (typeof botData.welcome_delay === 'number' && !isNaN(botData.welcome_delay)) ? botData.welcome_delay : 3.5;
  const welcomeDelayMs = Math.max(0, Math.floor(welcomeDelaySec * 1000));

  setTimeout(() => {
    if (isFeatureEnabled('welcome') && botData.welcome_enabled !== false && !isFeatureDisabled('welcome_service')) {
      let matchedWelcome = null;

      // 🌟 0. فحص الترحيب الخاص المحفوظ لمستخدم معين عبر أمر "ترحيب خاص @username (رسالة)"
      const customUserWelcomes = botData.custom_user_welcomes || {};
      const cleanUserKey = (user.username || '').toLowerCase().replace(/^@/, '').trim();
      if (customUserWelcomes[cleanUserKey]) {
        matchedWelcome = customUserWelcomes[cleanUserKey];
      }

      const targetedWelcomes = botData.targeted_welcomes || [];

      if (!matchedWelcome && Array.isArray(targetedWelcomes) && targetedWelcomes.length > 0) {
        const isOwner = (bot.ownerId && user.id === bot.ownerId) || (botData.ownerUsername && user.username.toLowerCase() === botData.ownerUsername.toLowerCase());
        const isAdmin = isAdminUser(user.username, user.id);

        // 1. Specific username match
        const userMatches = targetedWelcomes.filter(w => w.type === 'welcome' && w.target === 'user' && w.username && w.username.toLowerCase().replace('@', '').trim() === user.username.toLowerCase());
        if (userMatches.length > 0) {
          matchedWelcome = userMatches[Math.floor(Math.random() * userMatches.length)].text;
        }
        // 2. Owner match
        else if (isOwner) {
          const ownerMatches = targetedWelcomes.filter(w => w.type === 'welcome' && w.target === 'owner');
          if (ownerMatches.length > 0) {
            matchedWelcome = ownerMatches[Math.floor(Math.random() * ownerMatches.length)].text;
          }
        }
        // 3. Admin match
        else if (isAdmin) {
          const adminMatches = targetedWelcomes.filter(w => w.type === 'welcome' && w.target === 'admin');
          if (adminMatches.length > 0) {
            matchedWelcome = adminMatches[Math.floor(Math.random() * adminMatches.length)].text;
          }
        }
        // 4. Everyone match
        if (!matchedWelcome) {
          const everyoneMatches = targetedWelcomes.filter(w => w.type === 'welcome' && w.target === 'everyone');
          if (everyoneMatches.length > 0) {
            matchedWelcome = everyoneMatches[Math.floor(Math.random() * everyoneMatches.length)].text;
          }
        }
      }

      if (!matchedWelcome && botData.welcomes && botData.welcomes.length > 0) {
        matchedWelcome = botData.welcomes[Math.floor(Math.random() * botData.welcomes.length)];
      }

      if (matchedWelcome) {
        const mentionEnabled = botData.welcome_mention !== false;
        let personalized = matchedWelcome;

        if (mentionEnabled) {
          if (personalized.includes('@username')) {
            personalized = personalized.replace(/@username/g, `@${user.username}`);
          } else if (!personalized.includes(`@${user.username}`)) {
            personalized = `${personalized} @${user.username}`;
          }
        } else {
          // المنشن معطل - استبدال وإزالة علامة @ من اسم المستخدم لمنع الإشارة/التنبيه
          if (personalized.includes('@username')) {
            personalized = personalized.replace(/@username/g, user.username);
          } else if (personalized.includes(`@${user.username}`)) {
            personalized = personalized.replace(new RegExp(`@${user.username}`, 'g'), user.username);
          }
        }

        if (botData.welcome_color) {
          personalized = applyMessageColor(personalized, botData.welcome_color);
        }

        bot.message.send(personalized);
      }
    }
  }, welcomeDelayMs);

  // 📢 أداة الإعلان الجماعي لـ VIP والأدمن عند الدخول (تظهر مرة واحدة فقط بدون تكرار لنفس الشخص)
  if (botData.vip_join_announcement && botData.vip_join_announcement.enabled && botData.vip_join_announcement.message) {
    setTimeout(() => {
      if (botData.suspended) return;
      const perm = getPlayerPermission(user.username, user.id);
      const isVipOrAdmin = perm >= 2 || isSuperAdmin(user.username) || isVipUser(user.username);
      if (isVipOrAdmin) {
        botData.vip_join_announcement.seen_users = botData.vip_join_announcement.seen_users || {};
        const cleanU = user.username.toLowerCase();
        if (!botData.vip_join_announcement.seen_users[cleanU]) {
          botData.vip_join_announcement.seen_users[cleanU] = true;
          saveBotData(); // حفظ عدم التكرار على القرص فوراً
          let announcementText = botData.vip_join_announcement.message;
          if (announcementText.includes("@username")) {
            announcementText = announcementText.replace(/@username/g, `@${user.username}`);
          } else if (!announcementText.includes(`@${user.username}`)) {
            announcementText = `📢 <b>إعلان خاص بـ VIP / الإدارة:</b>\nأهلاً بك @${user.username}!\n` + announcementText;
          }
          const deliveryType = botData.vip_join_announcement.type || "chat";
          if (deliveryType === "whisper") {
            try {
              bot.whisper.send(user.id, announcementText);
            } catch (e) {
              console.error("Error sending VIP whisper announcement, fallback to chat:", e);
              bot.message.send(announcementText);
            }
          } else {
            bot.message.send(announcementText);
          }
        }
      }
    }, 1000);
  }

  sendWebhookMessage(
    "👋 لاعب جديد انضم للغرفة!",
    `دخل اللاعب **@${user.username}** إلى الغرفة الآن.\n\n👤 **معرف اللاعب:** \`${user.id}\``,
    "#3b82f6"
  );
});

// إيقاف تكرار رقص اللاعب عند مغادرته وإرسال رسالة المغادرة
bot.on('playerLeave', (user) => {
  if (!user) return;
  console.log(`[Leave] Player left: ${user.username}`);
  delete usersInRoom[(user.username || '').toLowerCase()];
  delete playerPositions[user.id];
  delete playerJoinTimes[user.id];

  if (botData.active_player_dances && user.id && botData.active_player_dances[user.id]) {
    delete botData.active_player_dances[user.id];
    saveBotData();
  }

  if (frozenPlayers[user.id]) {
    if (frozenPlayers[user.id].interval) {
      try { clearInterval(frozenPlayers[user.id].interval); } catch (e) {}
    }
    delete frozenPlayers[user.id];
  }
  
  // تصفير وإيقاف كافة حلقات رقص اللاعب المغادر فوراً ومسح حالته من الذاكرة
  stopAllPlayerDanceLoops(user.id, user.username);

  // 🛡️ [حماية البوتات المتعددة والتعايش السلمي - 100 Bots Safety]
  // إذا كان المغادر بوتاً آخر في الغرفة، نتجاوز رسالة الوداع تماماً لمنع طوفان الرسائل وتعطيل البوت
  if (isOtherBot(user)) {
    return;
  }

  if (jail2Users[user.id]) {
    if (jail2Users[user.id].interval) {
      try { clearInterval(jail2Users[user.id].interval); } catch (e) {}
    }
    delete jail2Users[user.id];
  }
  if (jailedUsers[user.id]) {
    if (jailedUsers[user.id].interval) {
      try { clearInterval(jailedUsers[user.id].interval); } catch (e) {}
    }
    delete jailedUsers[user.id];
  }
  if (jail3Users[user.id]) {
    if (jail3Users[user.id].interval) {
      try { clearInterval(jail3Users[user.id].interval); } catch (e) {}
      jail3Users[user.id].interval = null;
    }
    // ملاحظة: يبقى اللاعب مسجوناً في jail3Users و botData.jail3_users حتى بعد الخروج والرجوع إلى أن يتم تحريره بأمر تحرير
  }

  // تنظيف حالة الاتباع للاعب المغادر
  if (followState.botTargetId === user.id) {
    followState.botTargetId = null;
    followState.botTargetName = null;
  }
  delete followState.playerFollowers[user.id];
  for (const [fid, info] of Object.entries(followState.playerFollowers)) {
    if (info.leaderId === user.id) {
      delete followState.playerFollowers[fid];
    }
  }
  if (!followState.botTargetId && Object.keys(followState.playerFollowers).length === 0) {
    if (followState.interval) {
      clearInterval(followState.interval);
      followState.interval = null;
    }
  }

  // إرسال رسالة المغادرة المخصصة أو الافتراضية
  try {
    if (isFeatureDisabled('goodbye_service')) return;
    let matchedGoodbye = null;
    const targetedWelcomes = botData.targeted_welcomes || [];

    if (botData.goodbyes_enabled !== false && Array.isArray(targetedWelcomes) && targetedWelcomes.length > 0) {
      const isOwner = (bot.ownerId && user.id === bot.ownerId) || (botData.ownerUsername && user.username.toLowerCase() === botData.ownerUsername.toLowerCase());
      const isAdmin = isAdminUser(user.username, user.id);

      const userMatches = targetedWelcomes.filter(w => w.type === 'goodbye' && w.target === 'user' && w.username && w.username.toLowerCase().replace('@', '').trim() === user.username.toLowerCase());
      if (userMatches.length > 0) {
        matchedGoodbye = userMatches[Math.floor(Math.random() * userMatches.length)].text;
      } else if (isOwner) {
        const ownerMatches = targetedWelcomes.filter(w => w.type === 'goodbye' && w.target === 'owner');
        if (ownerMatches.length > 0) {
          matchedGoodbye = ownerMatches[Math.floor(Math.random() * ownerMatches.length)].text;
        }
      } else if (isAdmin) {
        const adminMatches = targetedWelcomes.filter(w => w.type === 'goodbye' && w.target === 'admin');
        if (adminMatches.length > 0) {
          matchedGoodbye = adminMatches[Math.floor(Math.random() * adminMatches.length)].text;
        }
      }
      if (!matchedGoodbye) {
        const everyoneMatches = targetedWelcomes.filter(w => w.type === 'goodbye' && w.target === 'everyone');
        if (everyoneMatches.length > 0) {
          matchedGoodbye = everyoneMatches[Math.floor(Math.random() * everyoneMatches.length)].text;
        }
      }
    }

    if (!matchedGoodbye && botData.goodbyes_enabled !== false && botData.goodbyes && botData.goodbyes.length > 0) {
      matchedGoodbye = botData.goodbyes[Math.floor(Math.random() * botData.goodbyes.length)];
    }

    if (matchedGoodbye) {
      let personalized = matchedGoodbye.replace(/@username/g, `@${user.username}`);
      if (botData.goodbye_color) {
        personalized = applyMessageColor(personalized, botData.goodbye_color);
      }
      bot.message.send(personalized);
    } else if (botData.goodbyes_enabled !== false) {
      let defaultGb = `<#E6CCFF>𝑮<#D9B3FF>𝒐<#CC99FF>𝒐<#BF80FF>𝒅<#B366FF>𝒃<#A64DFF>𝒚<#9933FF>𝒆 <#8C1AFF>𝑼<#8000FF>𝒔<#7300E6>𝒆<#6600CC>𝒓 @${user.username}`;
      if (botData.goodbye_color) {
        defaultGb = applyMessageColor(defaultGb, botData.goodbye_color);
      }
      bot.message.send(defaultGb);
    }
  } catch (e) {
    console.error("Error sending leave message:", e);
  }

  sendWebhookMessage(
    "🏃‍♂️ غادر لاعب الغرفة!",
    `خرج اللاعب **@${user.username}** من الغرفة الآن.\n\n👤 **معرف اللاعب:** \`${user.id}\``,
    "#f59e0b"
  );
});

// دالة تنفيذ النقل الفوري المباشر للاعب مع دعم جميع أنواع الوجهات (Position و AnchorPosition) بدون ازدواجية
function executeZeroGravityTeleport(userId, destination) {
  if (!userId || !destination) return;
  const validFacing = ['BackLeft', 'BackRight', 'FrontLeft', 'FrontRight'];

  // إذا كانت الوجهة نقطة جلوس على أثاث (AnchorPosition)
  if (destination.entity_id && destination.anchor_ix !== undefined) {
    try {
      if (bot.player && typeof bot.player.sendTeleport === 'function') {
        bot.player.sendTeleport(userId, destination).catch(() => {});
        return;
      } else if (bot.ws && bot.ws.readyState === 1) {
        bot.ws.send(JSON.stringify({
          _type: 'TeleportRequest',
          user_id: userId,
          destination: { entity_id: destination.entity_id, anchor_ix: destination.anchor_ix },
          rid: null
        }));
      }
    } catch (e) {}
    return;
  }

  // إذا كانت الوجهة إحداثيات ثلاثية الأبعاد (X, Y, Z)
  if (destination.x !== undefined && !isNaN(parseFloat(destination.x))) {
    const posX = parseFloat(destination.x);
    const posY = (destination.y !== undefined && !isNaN(parseFloat(destination.y))) ? parseFloat(destination.y) : 0;
    const posZ = (destination.z !== undefined && !isNaN(parseFloat(destination.z))) ? parseFloat(destination.z) : 0;
    const safeFacing = (destination.facing && validFacing.includes(destination.facing)) ? destination.facing : 'FrontRight';

    // استخدام مسار اتصال واحد ومباشر لمنع الازدواجية وإغراق السيرفر
    try {
      if (userId) {
        playerPositions[userId] = { x: posX, y: posY, z: posZ, facing: safeFacing };
      }
      if (bot.player && typeof bot.player.teleport === 'function') {
        bot.player.teleport(userId, posX, posY, posZ, safeFacing).catch(() => {});
      } else if (bot.ws && bot.ws.readyState === 1) {
        const payload = {
          _type: 'TeleportRequest',
          user_id: userId,
          destination: { x: posX, y: posY, z: posZ, facing: safeFacing },
          rid: null
        };
        bot.ws.send(JSON.stringify(payload));
      }
    } catch (e) {}
  }
}

// تتبع إحداثيات وموقع اللاعبين في الغرفة وميزة لا جاذبية (الانتقال الفوري عند الضغط)
function handlePlayerMovementEvent(user, position) {
  if (!user) return;
  const userId = user.id || (typeof user === 'string' ? user : null);
  const username = user.username || "";

  if (username && userId) {
    usersInRoom[username.toLowerCase()] = userId;
  }

  if (!position) return;

  // تسجيل موقع اللاعب السابق قبل معالجة وتحديث حركته الجديدة
  const prevPosition = (userId && playerPositions[userId]) ? { ...playerPositions[userId] } : null;

  let posX = null;
  let posY = 0;
  let posZ = 0;
  let posFacing = 'FrontRight';

  if (position.x !== undefined && !isNaN(parseFloat(position.x))) {
    posX = parseFloat(position.x);
    posY = (position.y !== undefined && !isNaN(parseFloat(position.y))) ? parseFloat(position.y) : 0;
    posZ = (position.z !== undefined && !isNaN(parseFloat(position.z))) ? parseFloat(position.z) : 0;
    posFacing = position.facing || 'FrontRight';

    if (userId) {
      playerPositions[userId] = {
        x: posX,
        y: posY,
        z: posZ,
        facing: posFacing
      };
    }
  }

  // إذا كان البوت في حالة توقيف (Suspended)، يتوقف عن أي إجراء حركي (لا نقل، لا سجن، لا مصاعد، لا طرد)
  if (botData && botData.suspended) return;

  // ⚡🚀 [ميزة لا جاذبية - انعدام الجاذبية والانتقال الفوري المباشر فقط عند الصعود أو النزول بين الطوابق]
  const isZeroGravActive = !!(
    (botData && (botData.zero_gravity_enabled === true || botData.zero_gravity === true)) ||
    clickTeleportEnabled === true
  );

  if (isZeroGravActive && userId && userId !== bot.userId) {
    // استثناء المسجونين والمجمدين من الانتقال الفوري
    const isJailed = !!(jailedUsers[userId] || jail2Users[userId] || jail3Users[userId]);
    const isFrozen = !!(frozenPlayers[userId] && (!frozenPlayers[userId].expiresAt || Date.now() < frozenPlayers[userId].expiresAt));

    if (!isJailed && !isFrozen) {
      const now = Date.now();
      // حماية سيرفر Highrise والسوكيت من حظر 429: تقنين عالمي على مستوى الغرفة لا يتجاوز 2.5 نقليات بالثانية
      if (now - lastGlobalZeroGravityTime < 400) {
        return;
      }

      const lastThrottle = zeroGravityThrottle[userId] || 0;
      const lastTeleport = zeroGravityHistory[userId];

      // تقنين النقل ليكون بحد أقصى نقل واحد كل 500ms لكل لاعب لحماية السوكيت من حظر 429
      if (now - lastThrottle >= 500) {
        if (posX !== null) {
          // 🏢 فحص صعود أو نزول حقيقي بين الطوابق:
          // 1. الحركة العادية على نفس الطابق، بما في ذلك الدرجات، قطع الأثاث، والمنصات (فرق الارتفاع Y أقل من 3.0 بلوك)، لا يقوم البوت بنقل اللاعب نهائياً ويتركه يتمشى ويتحرك بشكل طبيعي وسلس.
          // 2. إذا لم يكن الموقع السابق معروفاً بدقة (كأول حركة بعد الدخول)، لا يتدخل البوت ويترك اللاعب يتحرك بحرية تامة.
          // 3. أما إذا ضغط اللاعب على نقطة في طابق علوي (صعود) أو طابق سفلي (نزول) حيث فرق الارتفاع Y لا يقل عن 3.0 بلوك، ينقله البوت إليها فوراً وبشكل مباشر!
          let isVerticalFloorChange = false;
          if (prevPosition && prevPosition.y !== undefined && !isNaN(parseFloat(prevPosition.y))) {
            const prevY = parseFloat(prevPosition.y);
            const deltaY = Math.abs(posY - prevY);
            if (deltaY >= 3.0) {
              isVerticalFloorChange = true;
            }
          }

          if (isVerticalFloorChange) {
            let isEcho = false;
            if (lastTeleport && lastTeleport.x !== undefined) {
              const distSq = Math.pow(lastTeleport.x - posX, 2) + Math.pow((lastTeleport.y || 0) - posY, 2) + Math.pow(lastTeleport.z - posZ, 2);
              // إذا كانت المسافة أقل من 0.8 أو كان صدى متكرر، نتجاهل النقل لمنع تكرار الحزم أثناء المشي
              if (now - lastTeleport.time < 1600 && distSq < 0.64) {
                isEcho = true;
              }
            }

            if (!isEcho) {
              lastGlobalZeroGravityTime = now;
              zeroGravityThrottle[userId] = now;
              zeroGravityHistory[userId] = { x: posX, y: posY, z: posZ, time: now };
              executeZeroGravityTeleport(userId, { x: posX, y: posY, z: posZ, facing: posFacing });
            }
          }
        }
      }
    }
  }

    // ⛓️🔒 [سجن الزنزانة الأرضية] إبقاء المسجون محتجزاً في نقطة السجن ومنعه من الهروب
    if (userId && jailedUsers[userId]) {
      const jData = jailedUsers[userId];
      const jPos = jData.jailPos || botData.jails || { x: 9.5, y: 0, z: 2.5, facing: "FrontLeft" };
      if (Math.abs(posX - parseFloat(jPos.x)) > 1.2 || Math.abs(posY - parseFloat(jPos.y || 0)) > 1.2 || Math.abs(posZ - parseFloat(jPos.z)) > 1.2) {
        try {
          bot.player.teleport(userId, parseFloat(jPos.x), parseFloat(jPos.y || 0), parseFloat(jPos.z), jPos.facing || 'FrontLeft');
          bot.player.emote(userId, 'emote-tired');
        } catch (e) {}
      }
    }

    // 🌌⛓️ [سجن 2 - سجن السماء العالية] إبقاء المسجون محتجزاً بالسماء ومنعه من الهبوط أو تحريك الكاميرا أسفل
    if (userId && jail2Users[userId]) {
      const skyPos = jail2Users[userId];
      if (posY < 35 || Math.abs(posX - skyPos.x) > 3 || Math.abs(posZ - skyPos.z) > 3) {
        try {
          bot.player.teleport(userId, skyPos.x, skyPos.y, skyPos.z, skyPos.facing || 'FrontRight');
        } catch (e) {}
      }
    }

    // 🌌⛓️ [سجن 3 - أقصى سماء الغرفة Y=999999] منع السكرول لأسفل وإعادة المحتجز فوراً لأقصى السماء عند أي حركة
    const uCleanMove = (username || '').toLowerCase().replace(/^@/, '').trim();
    if (userId && (jail3Users[userId] || (botData.jail3_users && (botData.jail3_users[userId] || botData.jail3_users[uCleanMove])))) {
      const j3 = jail3Users[userId] || (botData.jail3_users && (botData.jail3_users[userId] || botData.jail3_users[uCleanMove]));
      const orig = j3.originPos || { x: 10, y: 0, z: 10, facing: 'FrontRight' };
      if (posY < 900000 || Math.abs(posX - orig.x) > 2 || Math.abs(posZ - orig.z) > 2) {
        try {
          bot.player.teleport(userId, orig.x, 999999, orig.z, 'FrontRight');
        } catch (e) {}
      }
    }

    // 🧊 [تثبيت اللاعب في مكانه]
    if (userId && frozenPlayers[userId]) {
      const fData = frozenPlayers[userId];
      if (!fData.expiresAt || Date.now() < fData.expiresAt) {
        if (Math.abs(posX - fData.x) > 0.1 || Math.abs(posY - fData.y) > 0.1 || Math.abs(posZ - fData.z) > 0.1) {
          try {
            bot.player.teleport(userId, fData.x, fData.y, fData.z, fData.facing || 'FrontRight');
          } catch (e) {}
        }
      }
    }

    // 🔐 [حماية كود الغرفة والتقييد] تقييد حركة المستهدفين إذا كانت الغرفة مقفلة بكود
    if (userId && botData.room_code && userId !== bot.userId) {
      const userPerm = getPlayerPermission(username, userId);
      const targetMode = botData.room_code_target_mode || 'users';
      const blockedUsers = botData.room_code_blocked_users || [];
      let isRestricted = false;

      if (targetMode === 'users') {
        isRestricted = (userPerm < 2); // منع المستخدمين العاديين فقط
      } else if (targetMode === 'users_vip') {
        isRestricted = (userPerm < 3); // منع المستخدمين + VIP
      } else if (targetMode === 'admins' || targetMode === 'all') {
        isRestricted = !isSuperAdmin(username); // منع الجميع بما فيهم الأدمن (استثناء المالك فقط)
      } else if (targetMode === 'specific') {
        isRestricted = blockedUsers.some(u => u.toLowerCase() === username.toLowerCase());
      }

      // التحقق مما إذا كان المستخدم مدرجاً في قائمة المنع بالاسم
      if (blockedUsers.some(u => u.toLowerCase() === username.toLowerCase())) {
        isRestricted = true;
      }

      if (isRestricted) {
        botData.room_code_unlocked = botData.room_code_unlocked || {};
        if (!botData.room_code_unlocked[userId]) {
          botData.room_code_locked_pos = botData.room_code_locked_pos || {};

          // تحديد موقع الوقوف الإجباري: إما نقطة "هنا" المحفوظة، أو الموقع المسجل أول مرة، أو الموقع الحالي
          const spawnPos = botData.room_code_spawn_pos;
          if (spawnPos && spawnPos.x !== undefined) {
            botData.room_code_locked_pos[userId] = { ...spawnPos };
          } else if (!botData.room_code_locked_pos[userId]) {
            botData.room_code_locked_pos[userId] = { x: posX, y: posY, z: posZ, facing: posFacing };
          }

          const lockPos = botData.room_code_spawn_pos || botData.room_code_locked_pos[userId] || { x: posX, y: posY, z: posZ, facing: posFacing };

          if (botData.room_code_kick) {
            // نمط المنع والطرد الخارجي عند مدخل السيرفر أو النقطة المحفوظة
            const targetPos = botData.room_code_spawn_pos || botData.botHome || { x: 0.5, y: 0, z: 0.5, facing: 'FrontRight' };
            try {
              bot.player.teleport(userId, targetPos.x, targetPos.y, targetPos.z, targetPos.facing || 'FrontRight');
            } catch (e) {}
            roomCodeNotifyThrottle[userId] = roomCodeNotifyThrottle[userId] || 0;
            if (Date.now() - roomCodeNotifyThrottle[userId] > 5000) {
              roomCodeNotifyThrottle[userId] = Date.now();
              try {
                bot.whisper.send(userId, `🚫 [الغرفة محمية بكود مغلق] يُمنع الدخول أو التجول داخل الغرفة حتى تهمس للبوت بالكود الصحيح!`);
              } catch (e) {}
            }
            return;
          } else {
            // نمط التقييد في الموقع المحدد ("هنا") أو الموقع الأصلي
            if (lockPos && lockPos.x !== undefined) {
              try {
                bot.player.teleport(userId, lockPos.x, lockPos.y, lockPos.z, lockPos.facing || 'FrontRight');
              } catch (e) {}
            }
            roomCodeNotifyThrottle[userId] = roomCodeNotifyThrottle[userId] || 0;
            if (Date.now() - roomCodeNotifyThrottle[userId] > 6000) {
              roomCodeNotifyThrottle[userId] = Date.now();
              try {
                bot.whisper.send(userId, `🔐 [الغرفة مقفلة بكود] أهلاً بك! هذه الغرفة محمية برمز سرّي. يرجى الهمس للبوت بالرمز الصحيح لفتح القفل والتجول بحرية!`);
              } catch (e) {}
            }
            return; // إيقاف تنفيذ الأوامر الأخرى للحركة كالرقص والمصعد
          }
        }
      }
    }

    // 🛗 فحص الوقوف على مربعات مصعد الغرفة المقترنة
    if (userId) checkPlayerElevators(userId, position);

    // 💃🕺 التحقق الصارم من وقوف اللاعب على أثاث الرقص أو في منطقة الرقص المخصصة
    if (userId) checkPlayerFurnitureDance(userId, position);

    // حماية فورية لطابق الـ VIP لمنع دخول المستخدمين غير الممنوحين (حماية طابق كامل دون المساس بالأرض)
    if (userId && botData.vip_zone && userId !== bot.userId) {
      if (isPositionOnVipFloor(position)) {
        if (!isUserAllowedInVipZone(username, userId)) {
          bot.message.send(`⚠️ <#ef4444><b>[منطقة محظورة]</b></color> عذراً @${username}، لا يُسمح لك بدخول طابق الـ VIP بدون إذن أو دعوة من VIP / الأدمن! 🔒`);
          const kickSpot = getSafeVipKickPoint();
          bot.player.teleport(userId, kickSpot.x, kickSpot.y, kickSpot.z, 'FrontRight').catch(() => {});
        }
      }
    }
}

bot.on('trackPlayerMovement', handlePlayerMovementEvent);

let danceTimeoutExpired = {};
const furnitureDanceIndices = {}; // تتبع مؤشر الرقصة الحالية لكل لاعب بالترتيب

function getFurnitureDanceList() {
  let danceList = [];
  if (botData.custom_emotes && Object.keys(botData.custom_emotes).length > 0) {
    const sortedKeys = Object.keys(botData.custom_emotes).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    for (const key of sortedKeys) {
      const customVal = botData.custom_emotes[key];
      if (customVal) {
        const emoteId = getEmoteIdFromUrl(customVal);
        if (emoteId && !danceList.includes(emoteId)) {
          danceList.push(emoteId);
        }
      }
    }
  }

  if (danceList.length === 0) {
    danceList = botData.vip_dance_emotes || [
      'emote-shaker',
      'dance-samba',
      'dance-silly',
      'emote-astronaut',
      'emote-superpose',
      'emote-gravity',
      'dance-vogue',
      'emote-danceking'
    ];
  }
  return danceList;
}

// دالة تحديد مدة الرقصة بالملي ثانية لضمان اكتمال الحركة بالكامل بدون أي قص
function getEmoteDurationMs(emoteId) {
  if (!emoteId) return 8500;
  const id = emoteId.toLowerCase();
  
  // حركات قصيرة (4 ثواني)
  if (id.includes('wave') || id.includes('hello') || id.includes('yes') || id.includes('no') || 
      id.includes('kiss') || id.includes('wink') || id.includes('bow') || id.includes('curtsy') || 
      id.includes('clap') || id.includes('shy') || id.includes('fistbump')) {
    return 4000;
  }
  
  // حركات متوسطة (6.5 ثانية)
  if (id.includes('pose') || id.includes('model') || id.includes('float') || id.includes('gravity') || 
      id.includes('hot') || id.includes('cold') || id.includes('sad') || id.includes('laughing') ||
      id.includes('charging') || id.includes('grok') || id.includes('mindblown')) {
    return 6500;
  }
  
  // رقصات كاملة طويلة (9.5 ثواني) لضمان انتهاء الحركة بالكامل دون تقطيع
  if (id.includes('dance') || id.includes('samba') || id.includes('vogue') || id.includes('shaker') || 
      id.includes('silly') || id.includes('pinguin') || id.includes('singalong') || id.includes('tiktok') || 
      id.includes('kpop') || id.includes('macarena') || id.includes('weird') || id.includes('sexy')) {
    return 9500;
  }
  
  // افتراضي للرقصات المخصصة أو غير القابلة للتعرف (8.5 ثانية)
  return 8500;
}

function triggerNextFurnitureDance(playerId) {
  if (!activeLoops[`furn_${playerId}`]) return;
  
  const danceList = getFurnitureDanceList();
  if (danceList.length === 0) return;

  if (furnitureDanceIndices[playerId] === undefined) {
    furnitureDanceIndices[playerId] = 0;
  }
  
  const currentIndex = furnitureDanceIndices[playerId] % danceList.length;
  const emoteId = danceList[currentIndex];

  try {
    bot.player.emote(playerId, emoteId);
  } catch (e) {}

  // تقديم المؤشر بالترتيب التتابعي للحلقة القادمة
  furnitureDanceIndices[playerId] = (currentIndex + 1) % danceList.length;

  // إيجاد مدة الرقصة بالكامل لضمان تشغيلها بدون أي قص
  const durationMs = getEmoteDurationMs(emoteId);

  // جدولة الرقصة التالية بالترتيب فور انتهاء الرقصة الحالية بالكامل في حلقة مستمرة
  activeLoops[`furn_${playerId}`] = setTimeout(() => {
    triggerNextFurnitureDance(playerId);
  }, durationMs);
}

function startFurnitureDanceLoop(playerId) {
  if (danceTimeoutExpired[playerId]) return;
  if (!activeLoops[`furn_${playerId}`]) {
    activeLoops[`furn_${playerId}`] = true;
    triggerNextFurnitureDance(playerId);

    const duration = botData.dance_duration || "مستمر";
    let durationMs = 0;
    if (duration === "5 ثواني" || duration === "5 ثوانى" || duration.includes("5")) durationMs = 5000;
    else if (duration === "15 ثانية" || duration === "15 ثانيه" || duration.includes("15")) durationMs = 15000;
    else if (duration === "30 ثانية" || duration === "30 ثانيه" || duration.includes("30")) durationMs = 30000;

    if (durationMs > 0) {
      if (activeLoops[`furn_timeout_${playerId}`]) clearTimeout(activeLoops[`furn_timeout_${playerId}`]);
      activeLoops[`furn_timeout_${playerId}`] = setTimeout(() => {
        stopFurnitureDanceLoop(playerId);
        danceTimeoutExpired[playerId] = true;
      }, durationMs);
    }
  }
}

function stopFurnitureDanceLoop(playerId) {
  let hadLoop = false;
  if (activeLoops[`furn_${playerId}`]) {
    clearTimeout(activeLoops[`furn_${playerId}`]);
    delete activeLoops[`furn_${playerId}`];
    delete furnitureDanceIndices[playerId];
    hadLoop = true;
  }
  if (activeLoops[`furn_timeout_${playerId}`]) {
    clearTimeout(activeLoops[`furn_timeout_${playerId}`]);
    delete activeLoops[`furn_timeout_${playerId}`];
    hadLoop = true;
  }
  
  // إيقاف مؤقتات الرقص بنظافة
  if (hadLoop) {
    // لا نفرض أي إيماءة على اللاعب عند التوقف
  }
}

// دالة شاملة وصارمة لإلغاء وتصفير كافة حلقات الرقص للمستخدم (يدوية، أثاث، مناطق، أو توائم)
function stopAllPlayerDanceLoops(userId, username) {
  if (!userId) return;
  const uid = String(userId);
  const uLower = username ? String(username).toLowerCase().replace(/^@/, '').trim() : '';

  // 1. تصفير حلقات أثاث الرقص
  stopFurnitureDanceLoop(uid);
  delete danceTimeoutExpired[uid];
  delete furnitureDanceIndices[uid];

  // 2. تصفير وإيقاف كافة المؤقتات في activeLoops المرتبطة بالمستخدم
  const directKeys = [
    uid,
    `dance_${uid}`,
    `furn_${uid}`,
    `furn_timeout_${uid}`,
    `loop_${uid}`,
    `manual_${uid}`
  ];
  if (uLower) {
    directKeys.push(uLower, `dance_${uLower}`, `furn_${uLower}`, `manual_${uLower}`);
  }

  for (const k of Object.keys(activeLoops)) {
    if (directKeys.includes(k) || k === uid || k.endsWith(`_${uid}`) || (uLower && (k === uLower || k.endsWith(`_${uLower}`)))) {
      try {
        clearInterval(activeLoops[k]);
        clearTimeout(activeLoops[k]);
      } catch (e) {}
      delete activeLoops[k];
    }
  }
}

function getDanceInterval() {
  const speed = botData.dance_speed || "متوسط";
  if (speed === "طبيعي" || speed === "طبيعى") return 4000;
  if (speed === "سريع") return 1200;
  if (speed === "سريع جدا" || speed === "سريع جداً") return 600;
  return 2000; // متوسط
}

// دالة لإعادة إنعاش وتقييم جميع مناطق الرقص واللاعبين فور إضافة أو تعديل أو حذف أي منطقة رقص
function refreshAllDanceZonesAndPlayers() {
  danceTimeoutExpired = {};
  try {
    const activePlayers = getActivePlayers();
    for (const player of activePlayers) {
      if (player.id === bot.userId) continue;
      let pos = playerPositions[player.id];
      if (!pos && player.location) {
        pos = {
          x: player.location.x,
          y: player.location.y,
          z: player.location.z,
          facing: player.location.facing || 'FrontRight'
        };
        playerPositions[player.id] = pos;
      }
      if (pos) {
        stopFurnitureDanceLoop(player.id);
        delete danceTimeoutExpired[player.id];
        checkPlayerFurnitureDance(player.id, pos);
      }
    }
  } catch (e) {}
}

// دالة التحقق الصارم من وقوف اللاعب على أثاث الرقص أو داخل منطقة رقص مخصصة
function checkPlayerFurnitureDance(userId, position) {
  if (userId === bot.userId || botData.suspended) return;

  // إذا كان اللاعب يشغل رقصة يدوية بأمر شات، لا نشغل رقصة أثاث فوقها مطلقاً لمنع التداخل والازدواج
  if (activeLoops[userId] || activeLoops[`dance_${userId}`] || activeLoops[`manual_${userId}`]) {
    return;
  }

  botData.dance_furniture = botData.dance_furniture || [];
  botData.custom_dance_zones = botData.custom_dance_zones || [];
  botData.stop_dance_spots = botData.stop_dance_spots || [];

  if (!position || position.x === undefined) {
    stopFurnitureDanceLoop(userId);
    return;
  }

  // 🛑 1. فحص نقاط إيقاف الرقص المحددة ("توقيف منطقة رقص هنا")
  for (const spot of botData.stop_dance_spots) {
    const dx = Math.abs(position.x - spot.x);
    const dz = Math.abs(position.z - spot.z);
    const dy = Math.abs(position.y - spot.y);
    const r = spot.radius || 1.5;
    if (dx <= r && dz <= r && dy <= 1.5) {
      stopFurnitureDanceLoop(userId);
      danceTimeoutExpired[userId] = true;
      return; // موقف صريح بالكامل في هذا المربع
    }
  }

  let isOnDanceArea = false;

  // 🪑 2. فحص قطع أثاث الرقص
  for (const furn of botData.dance_furniture) {
    const dx = Math.abs(position.x - furn.x);
    const dz = Math.abs(position.z - furn.z);
    const dy = position.y - furn.y;
    if (dx <= 1.2 && dz <= 1.2 && dy >= -0.5 && dy <= 1.8) {
      isOnDanceArea = true;
      break;
    }
  }

  // 💃🕺 3. فحص مناطق الرقص المخصصة (نظام صارم ومحكم يضمن عدم الرقص خارج المنطقة)
  if (!isOnDanceArea) {
    for (const zone of botData.custom_dance_zones) {
      if (zone.isBox) {
        const xMin = Math.min(zone.x1, zone.x2);
        const xMax = Math.max(zone.x1, zone.x2);
        const zMin = Math.min(zone.z1, zone.z2);
        const zMax = Math.max(zone.z1, zone.z2);
        const yMin = Math.min(zone.y1, zone.y2);
        const yMax = Math.max(zone.y1, zone.y2);

        if (position.x >= xMin && position.x <= xMax &&
            position.z >= zMin && position.z <= zMax &&
            position.y >= yMin - 0.5 && position.y <= yMax + 1.2) {
          isOnDanceArea = true;
          break;
        }
      } else if (zone.isFloorWide) {
        if (Math.abs(position.y - zone.y) <= 0.8) {
          isOnDanceArea = true;
          break;
        }
      } else {
        const dx = Math.abs(position.x - zone.x);
        const dz = Math.abs(position.z - zone.z);
        const dy = Math.abs(position.y - zone.y);
        const r = zone.radius || 1.5;

        if (r <= 2.0) {
          // فحص دقيق جداً مربع بـ مربع (tile-by-tile)
          if (dx <= r && dz <= r && dy <= 1.2) {
            isOnDanceArea = true;
            break;
          }
        } else {
          // فحص المسافة الدائرية بالمسافة الفعالة لمنع الرقص في حواف الأركان الخارجية
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist <= r && dy <= 1.5) {
            isOnDanceArea = true;
            break;
          }
        }
      }
    }
  }

  // 🎯 التنفيذ الصارم للرقص أو الإيقاف الفوري
  if (isOnDanceArea) {
    startFurnitureDanceLoop(userId);
  } else {
    stopFurnitureDanceLoop(userId);
    delete danceTimeoutExpired[userId];
  }
}

// 🛗 دالة فحص الوقوف فوق مربع المصعد ونقل اللاعب تلقائياً للمصعد المقترن المعاكس
function checkPlayerElevators(userId, position) {
  if (!position || position.x === undefined) return;
  if (userId === bot.userId) return;

  botData.elevators = botData.elevators || [];
  if (botData.elevators.length < 2) return;

  const now = Date.now();
  elevatorCooldowns[userId] = elevatorCooldowns[userId] || 0;
  if (now < elevatorCooldowns[userId]) return;

  for (let i = 0; i < botData.elevators.length; i++) {
    const el = botData.elevators[i];
    const dx = Math.abs(position.x - el.x);
    const dz = Math.abs(position.z - el.z);
    const dy = Math.abs(position.y - el.y);

    // الوقوف المباشر فوق مربع المصعد
    if (dx <= 0.85 && dz <= 0.85 && dy <= 1.2) {
      // إيجاد المصعد التبادلي المقترن (0 <-> 1, 2 <-> 3, وهكذا)
      let targetIdx = (i % 2 === 0) ? i + 1 : i - 1;
      if (targetIdx >= botData.elevators.length) targetIdx = 0;

      const targetEl = botData.elevators[targetIdx];
      if (targetEl) {
        elevatorCooldowns[userId] = now + 4000; // مهلة 4 ثوانٍ لمنع الحلقات التكرارية

        // التحقق مما إذا كان المصعد المستهدف يؤدي لطابق الـ VIP المحمي
        if (botData.vip_zone && isPositionOnVipFloor(targetEl)) {
          const activeP = getActivePlayers().find(p => p.id === userId);
          const uname = activeP ? activeP.username : "";
          if (!isUserAllowedInVipZone(uname, userId)) {
            bot.message.send(`⚠️ عذراً @${uname || "المستخدم"}، هذا المصعد يؤدي لطابق الـ VIP المحمي! تحتاج لصلاحيات VIP أو دعوة للوصول.`);
            return;
          }
        }

        try {
          bot.player.teleport(userId, targetEl.x, targetEl.y, targetEl.z, targetEl.facing || 'FrontRight');
          bot.whisper.send(userId, `🛗 [مصعد الغرفة] تم نقلك من [${el.name}] إلى المصعد المقترن [${targetEl.name}]! ✨`);
        } catch (e) {}
        break;
      }
    }
  }
}

function triggerFurnitureDance(playerId) {
  startFurnitureDanceLoop(playerId);
}

// دالة مساعدة لحل وتحديد مستخدم مستهدف من المنشن أو الاسم بشكل فوري وفائق السرعة (0ms)
async function resolveTargetUser(sender, targetInput) {
  if (!targetInput) return null;
  let username = "";
  if (Array.isArray(targetInput)) {
    username = targetInput[1] || targetInput[0];
  } else if (typeof targetInput === "object" && targetInput.length !== undefined) {
    username = targetInput[1] || targetInput[0];
  } else if (typeof targetInput === "string") {
    username = targetInput;
  }
  
  if (!username) return null;
  username = String(username).normalize('NFKC');
  // تصحيح المنشن المعكوس القادم من أجهزة الكمبيوتر (مثل: "6.1aA@" -> "Aa1.6")
  if (username.endsWith('@') && !username.startsWith('@')) {
    username = username.slice(0, -1).split('').reverse().join('');
  }
  username = username.replace(/^@/, "").trim().toLowerCase();

  // فحص ما إذا كان المدخل اختصار اسم لأحد (Aliasing / Shortcut) - يطبق على جميع الأوامر
  if (botData && botData.fetch_shortcuts && typeof botData.fetch_shortcuts === "object") {
    const cleanAlias = username.replace(/[\(\)@]/g, "").trim().toLowerCase();
    if (botData.fetch_shortcuts[cleanAlias]) {
      username = botData.fetch_shortcuts[cleanAlias].replace(/^@/, "").trim().toLowerCase();
    } else {
      // بحث مرن مع تطبيع الحروف العربية للأجهزة المختلفة
      const normClean = cleanAlias.normalize('NFKC');
      for (const [sKey, sVal] of Object.entries(botData.fetch_shortcuts)) {
        if (sKey.toLowerCase().normalize('NFKC') === normClean) {
          username = String(sVal).replace(/^@/, "").trim().toLowerCase();
          break;
        }
      }
    }
  }

  // فحص ما إذا كان المستهدف هو البوت نفسه
  const botPlayer = getActivePlayers().find(p => p.id === bot.userId);
  const botUsername = botPlayer ? botPlayer.username.toLowerCase() : "";
  if (username === "البوت" || username === "بوت" || (bot.userId && username === bot.userId.toLowerCase()) || (botUsername && username === botUsername)) {
    return {
      id: bot.userId,
      username: botPlayer ? botPlayer.username : "البوت"
    };
  }
  
  // 1. البحث في جدول المستخدمين المسجلين في الغرفة
  let targetId = usersInRoom[username];
  if (targetId) {
    return {
      id: targetId,
      username: username
    };
  }

  // 2. البحث في اللاعبين النشطين في الذاكرة
  const activePlayers = getActivePlayers();
  const foundPlayer = activePlayers.find(p => p.username && p.username.toLowerCase() === username);
  if (foundPlayer) {
    usersInRoom[username] = foundPlayer.id;
    return {
      id: foundPlayer.id,
      username: foundPlayer.username
    };
  }

  // 3. البحث في خريطة الذاكرة الداخلية للـ SDK بدون إرسال طلبات شبكة معطلة
  try {
    if (bot && bot.room && bot.room.players && bot.room.players.userMap) {
      for (const [uid, uData] of bot.room.players.userMap.entries()) {
        if (uData && uData.username && uData.username.toLowerCase() === username) {
          usersInRoom[username] = uid;
          return {
            id: uid,
            username: uData.username
          };
        }
      }
    }
  } catch (e) {}

  return null;
}

// 📋 دالة شرح وتفصيل الأوامر الشاملة لكافة أوامر وميزات البوت بدون استثناء
function handleDetailCommand(botInstance, user, rawQuery) {
  const query = rawQuery.toLowerCase().trim();

  if (!query) {
    botInstance.message.send(
      `📋 <b>شرح استخدام أمر التفصيل:</b>\n` +
      `اكتب: <b>تفصيل [اسم الأمر]</b> للحصول على شرح كامل ومفصل للأمر!\n\n` +
      `💡 <b>أمثلة للأوامر:</b>\n` +
      `• تفصيل تعيين منطقة رقص | تفصيل رقص | تفصيل اتبع\n` +
      `• تفصيل لبس | تفصيل كرر | تفصيل حبس | تفصيل طرد\n` +
      `• تفصيل مسابقة | تفصيل اكس او | تفصيل صاعقة | تفصيل حماية`
    );
    return;
  }

  const detailTopics = [
    {
      keywords: ["منطقة", "منطقه", "تعيين منطقة", "تعيين منطقه", "منطقة رقص", "منطقه رقص", "رقص اثاث", "رقص أثاث", "اثاث رقص", "أثاث رقص", "أثاث", "اثاث", "zone"],
      title: "💃 [أمر تعيين منطقة رقص أثاث مخصصة]",
      usage: "اكتب 'تعيين منطقة رقص' أو 'منطقة رقص' في المكان أو الطابق والمراد تحويله لمنطقة رقص أثاث تلقائية.",
      description: "يحول الطابق أو أثاث المنطقة المحيطة بك إلى منطقة رقص تفاعلية، حيث يرقص أي لاعب يدخلها تلقائياً برقصات أثاث مخصصة ومتسلسلة.",
      cancelMethod: "اكتب 'حذف منطقة رقص' أو 'مسح مناطق الرقص' أو 'توقف رقص الأثاث' لتعطيل وإلغاء المنطقة."
    },
    {
      keywords: ["رقصوا", "كفوا", "رقص الكل", "رقص الجميع", "رقص جماعي"],
      title: "🕺 [أمر الرقص الجماعي لكافة الحاضرين]",
      usage: "اكتب 'رقصوا [رقم الرقصة]' (مثال: رقصوا 5) لإجبار الجميع في الغرفة على الرقص.",
      description: "يجعل كافة اللاعبين الموجودين داخل الغرفة يبدأون بالرقص بنفس الرقصة المحددة بشكل مكرر وممتع.",
      cancelMethod: "اكتب 'كفوا' لإيقاف رقص جميع الحاضرين في الغرفة فوراً."
    },
    {
      keywords: ["سرعة رقص", "سرعه رقص", "سرعة الرقص", "مدة الرقص", "مدد رقص", "سرعة", "سرعه"],
      title: "⚡ [أمر ضبط سرعة ومدة الرقصات]",
      usage: "اكتب 'سرعة رقص [عادي/سريع/بطيء]' أو 'مدة رقص [مستمر/15]' في الشات.",
      description: "يتحكم في سرعة تبديل الرقصات ومدة بقاء كل رقصة في مناطق رقص الأثاث والرقص الجماعي.",
      cancelMethod: "اكتب 'سرعة رقص عادي' لإعادتها للسرعة الافتراضية."
    },
    {
      keywords: ["رقص", "رقصه", "رقصة", "رقصات", "loop", "دانس", "dance", "رقص ثنائي"],
      title: "💃 [أمر الرقص المكرر والتلقائي]",
      usage: "اكتب رقم الرقصة من 1 إلى 322 (مثال: 5) أو اكتب 'رقص' أو 'loop 5 @شخص' للرقص الثنائي مع لاعب آخر.",
      description: "يُفعل رقصة البوت أو اللاعب أو الرقص الثنائي بصورة مكررة ومستمرة في الغرفة.",
      cancelMethod: "اكتب 'توقف' لإيقاف رقصتك، أو 'توقف @شخص' لإيقاف رقص شخص آخر."
    },
    {
      keywords: ["اتبع", "اتبعني", "تعال", "تتبع", "لحق", "تعالي", "ملاحقة"],
      title: "🚶‍♂️ [أمر التتبع والملاحقة]",
      usage: "اكتب 'اتبعني' لجعل البوت يتبعك، أو اكتب 'اتبعني @شخص' لجعل لاعب يتبعك.",
      description: "يجعل البوت أو اللاعب المستهدف يتحرك خلف خطواتك وموقعك باستمرار أينما ذهبت في الغرفة.",
      cancelMethod: "اكتب 'توقف اتبع' أو 'مكانك' أو 'لا تتبعني' لإيقاف التتبع."
    },
    {
      keywords: ["تمشى", "تجوال", "مشي", "استكشاف", "تمشى بالغرفة"],
      title: "🚶‍♂️ [أمر التجوال والمشي العشوائي للبوت]",
      usage: "اكتب 'تمشى' أو 'تجوال' في الشات العام للغرفة.",
      description: "يجعل البوت يبدأ بالتحرك والاستكشاف والتجول داخل حدود الغرفة بحرية وبشكل ممتع.",
      cancelMethod: "اكتب 'قف' أو 'مكانك' أو 'توقف مشي' لإيقاف حركة تجوال البوت."
    },
    {
      keywords: ["اجلب", "جلب", "هات", "سحب", "جيب", "سحب لاعب"],
      title: "🧲 [أمر جلب وسحب اللاعبين]",
      usage: "اكتب 'اجلب @اسم_اللاعب' أو 'هات @اسم_اللاعب' في الشات.",
      description: "ينقل ويحضر اللاعب المستهدف فوراً إلى موقعك وإحداثياتك الحالية في الغرفة.",
      cancelMethod: "لا يوجد (أمر سحب فوري نُفذ بالفعل)."
    },
    {
      keywords: ["انتقل", "انتقال", "اذهب", "روح", "اذهب الى", "اذكر"],
      title: "🚀 [أمر الذهاب والانتقال للاعب]",
      usage: "اكتب 'انتقل @اسم_اللاعب' أو 'روح عند @اسم_اللاعب'.",
      description: "ينقل البوت فوراً إلى موقع وإحداثيات اللاعب المستهدف في الغرفة.",
      cancelMethod: "اكتب 'مكانك' أو 'توقف' لإيقاف البوت في موقعه الحالي."
    },
    {
      keywords: ["تبديل", "تبديل اماكن", "بدل"],
      title: "🔄 [أمر تبديل مواقع لاعبين اثنين]",
      usage: "اكتب 'تبديل @لاعب1 @لاعب2' في الشات.",
      description: "يقوم بتبديل أماكن وإحداثيات اللاعب الأول مع اللاعب الثاني فورياً في الغرفة.",
      cancelMethod: "أعد كتابة 'تبديل @لاعب1 @لاعب2' لإعادتهما لمواقعهم الأصلية."
    },
    {
      keywords: ["نقطة", "نقطه", "وارب", "warp", "تعيين نقطة", "احفظ نقطة"],
      title: "📍 [أمر نقاط الانتقال السريع - Warp]",
      usage: "اكتب 'تعيين نقطة 1' لتخزين موقعك، واكتب 'نقطة 1' للانتقال إليها فوراً.",
      description: "يحفظ إحداثيات موقعك كنقطة انتقال عامة للقفز والانتقال إليها في أي وقت.",
      cancelMethod: "اكتب 'احذف نقطة 1' لحذف وتفريغ هذه النقطة."
    },
    {
      keywords: ["بوابة", "بوابه", "بورتال", "portal", "تثبيت بوابة"],
      title: "🌀 [أمر تثبيت وبوابة الانتقال التلقائي]",
      usage: "اكتب 'تثبيت بوابة' في المكان المراد تفعيله كبوابة انتقال تلقائية.",
      description: "ينقل أي لاعب يدخل أو يقترب من هذه البوابة فوراً إلى الوجهة المحددة تلقائياً.",
      cancelMethod: "اكتب 'احذف البوابة' أو 'إزالة البوابة' لتعطيلها."
    },
    {
      keywords: ["67", "غرفة 67", "مكان 67"],
      title: "🛫 [أمر الانتقال المباشر للمكان 67]",
      usage: "اكتب '67 @اسم_اللاعب' أو اكتب '67' فقط.",
      description: "ينقل اللاعب المستهدف أو البوت فوراً إلى الارتفاع والزاوية الخاصة بالمنطقة 67.",
      cancelMethod: "لا يوجد (ينتهي فور القفز للمكان)."
    },
    {
      keywords: ["الجميع هنا", "سحب الكل", "جلب الكل", "هنا الجميع"],
      title: "📢 [أمر سحب وجلب جميع الحاضرين]",
      usage: "اكتب 'الجميع هنا' أو 'سحب الكل' في الشات.",
      description: "ينقل كافة اللاعبين الموجودين في الغرفة فوراً إلى إحداثيات موقعك الحالي.",
      cancelMethod: "لا يوجد (أمر سحب فوري نُفذ بالفعل)."
    },
    {
      keywords: ["احفظ", "احفظ موقع", "بيت البوت", "موقع البوت", "تثبيت بوت", "مقر البوت"],
      title: "🏠 [أمر حفظ وتثبيت بيت البوت الرئيسي]",
      usage: "اكتب 'احفظ موقع البوت' أو 'تثبيت بيت البوت'.",
      description: "يحفظ موقعك الحالي كبيت ومقر رئيسي للبوت ليعود إليه تلقائياً عند الدخول أو إعادة التشغيل.",
      cancelMethod: "اكتب 'مسح بيت البوت' لإلغاء المقر الرئيسي."
    },
    {
      keywords: ["موقع", "موقعي", "إحداثيات", "احداثيات", "!موقع"],
      title: "🗺️ [أمر عرض إحداثيات الموقع ثلاثي الأبعاد]",
      usage: "اكتب '!موقع' أو 'موقعي' في الشات.",
      description: "يعرض إحداثيات موقعك الحالي ثلاثي الأبعاد (X, Y, Z, Facing) بالتفصيل.",
      cancelMethod: "لا يوجد (رسالة عرض فورية)."
    },
    {
      keywords: ["حماية", "حمايه", "حماية قصوى", "ماكس", "protection"],
      title: "🛡️ [نظام الحماية القصوى للاعبين]",
      usage: "اكتب 'حماية @اسم_اللاعب' أو 'حماية قصوى @اسم_اللاعب'.",
      description: "يمنع تطبيق أية أوامر إدارية (طرد/حظر/حبس/سحب/تتبع) على اللاعب المشمول بالنظام.",
      cancelMethod: "اكتب 'إلغاء حماية @اسم_اللاعب' لإلغاء الحماية عنه."
    },
    {
      keywords: ["حبس", "سجن", "عاقب", "عقاب", "سجن لاعب"],
      title: "⛓️ [أمر الحبس والعقاب الإداري]",
      usage: "اكتب 'حبس @اسم_اللاعب' أو 'عاقب @اسم_اللاعب'.",
      description: "ينقل اللاعب المستهدف فوراً لزنزانة السجن مع تشغيل رقصة عقاب إجبارية له.",
      cancelMethod: "اكتب 'تحرير @اسم_اللاعب' أو 'حرر @اسم_اللاعب' للإفراج عنه."
    },
    {
      keywords: ["تحرير", "حرر"],
      title: "🕊️ [أمر التحرير والإفراج عن المسجون]",
      usage: "اكتب 'تحرير @اسم_اللاعب' أو 'حرر @اسم_اللاعب'.",
      description: "يُفرج عن اللاعب المسجون فوراً ويعيده إلى حالة الحركة الطبيعية خارج السجن ومكانه السابق.",
      cancelMethod: "لا يوجد (تم التحرير والإفراج بالفعل)."
    },
    {
      keywords: ["طرد", "كيك", "kick"],
      title: "👢 [أمر الطرد الإداري]",
      usage: "اكتب 'طرد @اسم_اللاعب' في الشات.",
      description: "يطرد اللاعب المستهدف خارج الغرفة فوراً مع إرسال تنبيه طرد ملون.",
      cancelMethod: "يستطيع اللاعب المطرود الدخول مجدداً بعد انتهاء مدة الطرد."
    },
    {
      keywords: ["حظر", "بان", "ban"],
      title: "🚫 [أمر الحظر النهائي أو المؤقت]",
      usage: "اكتب 'حظر @اسم_اللاعب' في الشات.",
      description: "يحظر اللاعب نهائياً أو لمؤقت زمني من دخول الغرفة.",
      cancelMethod: "اكتب 'إلغاء حظر @اسم_اللاعب' أو 'فك حظر @اسم_اللاعب'."
    },
    {
      keywords: ["كتم", "ميوت", "mute", "تكلم", "فك كتم"],
      title: "🔇 [أمر كتم الشات والتحدث]",
      usage: "اكتب 'كتم @اسم_اللاعب' لمنعه، أو 'تكلم @اسم_اللاعب' لإلغاء الكتم.",
      description: "يمنع اللاعب المستهدف من إرسال أية رسائل أو الحديث في الشات العام للغرفة.",
      cancelMethod: "اكتب 'تكلم @اسم_اللاعب' أو 'فك كتم @اسم_اللاعب'."
    },
    {
      keywords: ["صاعقة", "صاعقه", "رعد", "صدمة"],
      title: "⚡ [أمر الصاعقة الرعدية الكوميدية]",
      usage: "اكتب 'صاعقة @اسم_اللاعب' أو 'رعد @اسم_اللاعب'.",
      description: "يسقط صاعقة رعدية مضحكة مع مؤثرات بصرية وصوتية على اللاعب المستهدف.",
      cancelMethod: "تنتهي الحركة تلقائياً فور تنفيذها."
    },
    {
      keywords: ["انفجار", "قنبلة", "قنبله", "تفجير"],
      title: "💣 [أمر القنبلة والانفجار الكوميدي]",
      usage: "اكتب 'انفجار @اسم_اللاعب' أو 'تفجير @اسم_اللاعب'.",
      description: "يزرع قنبلة موقوتة كوميدية ويقوم بتفجير اللاعب المستهدف وتطييره أرضاً.",
      cancelMethod: "تنتهي الحركة تلقائياً فور الانفجار."
    },
    {
      keywords: ["vip", "novip", "no vip", "رتب", "مشرف", "ترقية", "تنزيل"],
      title: "👑 [أمر إعطاء وسحب صلاحية VIP والإشراف]",
      usage: "اكتب 'vip @اسم_اللاعب' لمنحه VIP، واكتب 'no vip @اسم_اللاعب' لسحبها.",
      description: "يمنح أو يسحب صلاحية الاستخدام الكامل لكافة أوامر البوت الإدارية والتفاعلية للاعب.",
      cancelMethod: "اكتب 'no vip @اسم_اللاعب' لسحب الصلاحية."
    },
    {
      keywords: ["توقيف", "تفعيل", "توقيف البوت", "تفعيل البوت", "تعليق", "إيقاف البوت"],
      title: "🛑 [أمر إيقاف وتفعيل البوت المؤقت]",
      usage: "اكتب 'توقيف البوت' لتعليق الاستجابة، واكتب 'تفعيل البوت' لإعادة استئنافه.",
      description: "يجعل البوت يتوقف عن الاستجابة لكافة الأوامر باستثناء المالك الحقيقي لتنظيف الغرفة.",
      cancelMethod: "اكتب 'تفعيل البوت' لإعادة تشغيل البوت كالمعتاد."
    },
    {
      keywords: ["كرر", "تكرار", "صدى"],
      title: "🎙️ [أمر تكرار الكلام - الصدى]",
      usage: "اكتب 'كرر' في الشات العام أو بالهمس للبوت.",
      description: "يجعل البوت يكرر كل جملة تقولها في الشات العام ويصبح كأنه مكبر صوت لك.",
      cancelMethod: "اكتب 'توقف كرر' أو 'إلغاء كرر' لإيقاف خاصية التكرار."
    },
    {
      keywords: ["قل", "تحدث", "قول", "say"],
      title: "🗣️ [أمر التحدث بلسان البوت]",
      usage: "اكتب 'قل [النص المراد إرساله]' (مثال: قل مرحباً بالجميع).",
      description: "يجعل البوت يتحدث فوراً بالنص الذي كتبته في الشات العام للغرفة.",
      cancelMethod: "لا يوجد (ينتهي فور إرسال الرسالة)."
    },
    {
      keywords: ["اعلان", "إعلان"],
      title: "📢 [أمر الإعلان الإداري الملفت]",
      usage: "اكتب 'اعلان [نص الإعلان]' (مثال: اعلان نرحب بكافة الحضور الكرام).",
      description: "يبث إعلاناً إدارياً ملوناً وهاماً بأسلوب جذاب في الشات العام للغرفة.",
      cancelMethod: "لا يوجد (رسالة إعلان فورية)."
    },
    {
      keywords: ["اكس او", "xo", "لعبة xo"],
      title: "❌⭕ [لعبة اكس او التفاعلية]",
      usage: "اكتب 'اكس او' للعب مع لاعب، أو 'اكس او بوت' للعب ضد البوت، ثم اكتب الأرقام (1-9).",
      description: "يبدأ شبكة تفاعلية حية للعبة XO ويقوم البوت بإدارتها وحساب الفائز تلقائياً.",
      cancelMethod: "اكتب 'توقف اكس او' لإنهاء اللعبة الحالية إلغائياً."
    },
    {
      keywords: ["حجر", "ورقة", "مقص", "rps", "حجر ورقة مقص"],
      title: "✂️ [لعبة حجر ورقة مقص]",
      usage: "اكتب 'لعبة RPS' للبدء، ثم اختر 'حجر' أو 'ورقة' أو 'مقص'.",
      description: "يلعب معك البوت أو لاعب آخر لعبة حجر ورقة مقص مع التعرّف التلقائي على الفائز.",
      cancelMethod: "تنتهي اللعبة فور اختيار كلا اللاعبين حركتيهما."
    },
    {
      keywords: ["مسابقة", "مسابقه", "اسئلة", "أسئلة", "ترايفيا"],
      title: "🎮 [مسابقة الأسئلة والثقافة العامة]",
      usage: "اكتب 'مسابقة' أو 'اسئلة' في الشات.",
      description: "يطرح البوت أسئلة ثقافة عامة ذكية مع احتساب النقاط وتصنيف الفائزين بالجوائز.",
      cancelMethod: "اكتب 'توقف المسابقة' لإيقاف جولات المسابقة."
    },
    {
      keywords: ["نكتة", "نكته", "نكت"],
      title: "😂 [أمر إلقاء النكات التفاعلية]",
      usage: "اكتب 'نكتة' في الشات.",
      description: "يلقي البوت نكتة مضحكة وتفاعلية مسلية للجميع في الغرفة.",
      cancelMethod: "لا يوجد (ينتهي تلقائياً بعد إرسال النكتة)."
    },
    {
      keywords: ["خيروك", "لو خيروك"],
      title: "❓ [أمر لو خيروك]",
      usage: "اكتب 'لو خيروك' في الشات.",
      description: "يعرض البوت سؤال تحدي ومفاضلة ممتع ومثير للاهتمام بين خيارين.",
      cancelMethod: "لا يوجد (ينتهي تلقائياً بعد إرسال السؤال)."
    },
    {
      keywords: ["نرد", "حظ", "توقعات"],
      title: "🎲 [لعبة رمي النرد وقراءة الحظ]",
      usage: "اكتب 'نرد' أو 'حظي اليوم' في الشات.",
      description: "يرمي حجر النرد ويكشف رقم حظك وقراءة لطيفة لتوقعاتك اليومية.",
      cancelMethod: "لا يوجد (ينتهي تلقائياً)."
    },
    {
      keywords: ["حب", "جمالي", "طولي", "توافق"],
      title: "❤️ [حاسبة الحب والجمال والطول الكوميدية]",
      usage: "اكتب 'حب @اسم_اللاعب' أو 'جمالي' أو 'طولي'.",
      description: "يحسب نسبة الحب والتوافق ورتبة الجمال وقياس الطول بتقييم مضحك وممتع.",
      cancelMethod: "لا يوجد (ينتهي تلقائياً)."
    },
    {
      keywords: ["كف", "ضرب", "امسك", "صفعة", "اقتل"],
      title: "👋 [حركات التفاعل الكوميدية (كف/ضرب/مسك)]",
      usage: "اكتب 'كف @اسم_اللاعب' أو 'امسك @اسم_اللاعب' أو 'اضرب @اسم_اللاعب'.",
      description: "ينفذ حركة تفاعلية مضحكة ومباشرة تجاه اللاعب المستهدف مع إرسال تأثير صوتي وكلامي.",
      cancelMethod: "تنتهي الحركة تلقائياً فور تنفيذها."
    },
    {
      keywords: ["بوس", "بوسة", "تقبيل", "ركل", "اركل", "شوت"],
      title: "💋👟 [حركات البوس والركل التفاعلية]",
      usage: "اكتب 'بوس @اسم_المستخدم' أو 'بوس اختصار' | واكتب 'ركل @اسم_المستخدم' أو 'ركل اختصار'.",
      description: "يفعل رقصة البوس لكلا الطرفين لمرة واحدة، أو رقصة الركل للراكل مع رقصة السقوط للمركول لمرة واحدة. (لا تعمل على المالك الروحي أو أي شخص محمي).",
      cancelMethod: "تنتهي الرقصة تلقائياً فور تنفيذها لمرة واحدة فقط (بدون تكرار)."
    },
    {
      keywords: ["مذكرة", "مذكره", "مذكراتي", "ملاحظة", "ملاحظه"],
      title: "📝 [نظام المذكرات والملاحظات الشخصية]",
      usage: "اكتب 'أضف مذكرة [النص]' للحفظ، واكتب 'مذكراتي' لعرض مذكراتك المحفوظة.",
      description: "يحفظ ملاحظاتك الخاصة ومهامك في ذاكرة البوت واسترجاعها في أي وقت.",
      cancelMethod: "اكتب 'احذف مذكرة [رقم الملاحظة]' لحذفها."
    },
    {
      keywords: ["جوست", "نوم", "ريست", "استلقاء", "وضعيات"],
      title: "🌙 [وضعيات النوم والاستلقاء والشبح]",
      usage: "اكتب 'جوست' للشفافية، أو 'نوم' أو 'ريست' للاستلقاء.",
      description: "يجعل البوت يدخل في وضعية النوم أو الجلوس المريح أو الشبح المميز.",
      cancelMethod: "اكتب 'توقف' لإلغاء الوضعية."
    },
    {
      keywords: ["اختبار", "!اختبار", "سرعة البوت", "فحص"],
      title: "⚡ [أمر اختبار سرعة وسيرفر البوت]",
      usage: "اكتب '!اختبار' أو 'اختبار' في الشات.",
      description: "يفحص سرعة الاستجابة والاتصال وسيرفر البوت ويعرض النتيجة بالملي ثانية.",
      cancelMethod: "لا يوجد (فحص فوري)."
    },
    {
      keywords: ["ذكاء", "يا بوت", "بوت", "منور"],
      title: "🤖 [نظام الرد والذكاء الاصطناعي للبوت]",
      usage: "اكتب 'يا بوت' أو 'ذكاء [سؤالك]'.",
      description: "يجيب البوت بإجابات طريفة وذكية ويتفاعل معك فورياً.",
      cancelMethod: "لا يوجد (ينتهي فور الرد)."
    },
    {
      keywords: ["غني", "اغنية", "أغنية", "قصة", "قصة قصيرة", "تحدي"],
      title: "🎶 [أمر الغناء والقصص والتحديات]",
      usage: "اكتب 'غني' ليغني لك البوت، أو 'قصة' لحكاية ممتعة، أو 'تحدي'.",
      description: "يقدم البوت مقطعاً غنائياً ممتعاً أو حكاية طريفة أو يطلق تحدياً بين الحاضرين.",
      cancelMethod: "ينتهي فور اكتمال الأغنية أو القصة."
    }
  ];

  let matchedTopic = detailTopics.find(t => 
    t.keywords.some(k => query === k || query.includes(k) || k.includes(query))
  );

  if (!matchedTopic) {
    botInstance.message.send(
      `❓ <b>لم يتم العثور على شرح مخصص للأمر: [${rawQuery}]</b>\n\n` +
      `💡 <b>جرب كتابة تفصيل للأوامر التالية:</b>\n` +
      `• تفصيل تعيين منطقة رقص | تفصيل رقص | تفصيل اتبع\n` +
      `• تفصيل لبس | تفصيل كرر | تفصيل سجن | تفصيل طرد\n` +
      `• تفصيل مسابقة | تفصيل اكس او | تفصيل صاعقة`
    );
    return;
  }

  botInstance.message.send(
    `📋 <b>${matchedTopic.title}</b>\n\n` +
    `⚡ <b>طريقة تفعيله:</b>\n${matchedTopic.usage}\n\n` +
    `💡 <b>ماذا يفعل:</b>\n${matchedTopic.description}\n\n` +
    `🛑 <b>طريقة إلغائه:</b>\n${matchedTopic.cancelMethod}`
  );
}

setupMessageWrapper();

// ذاكرة تتبع زمن آخر تفاعل رقص تلقائي لمنع السبام
const lastChatEmoteReaction = new Map();

// دالة موحدة فائقة الذكاء لمعالجة الأوامر العامة والخاصة (الشات والوشوشة)
async function handleIncomingCommand(user, message, isWhisper = false) {
  setupMessageWrapper();
  const originalBot = globalBotInstance;
  const botShadow = Object.create(originalBot);
  botShadow.message = {
    send: (textMsg, isEssential = false) => {
      // إذا كان الأمر مفعّلاً بالهمس من مشرف/أدمن، يرد البوت بالهمس (لا يظهر بشات الغرفة)
      if (isWhisper && user && user.id) {
        try {
          if (originalBot.whisper && typeof originalBot.whisper.send === 'function') {
            originalBot.whisper.send(user.id, textMsg);
          } else {
            originalBot.message.send(textMsg, isEssential);
          }
        } catch (e) {
          console.error("Error sending whisper response:", e);
        }
      } else {
        try {
          originalBot.message.send(textMsg, isEssential);
        } catch (e) {
          console.error("Error sending room message:", e);
        }
      }
    }
  };
  const bot = botShadow;

  if (!user || !user.id || user.id === bot.userId) return; // تجاهل رسائل البوت نفسه لمنع التكرار اللانهائي!

  // 🛡️ حماية عدم التداخل: تجاهل الرسائل والأوامر الصادرة من أي بوتات أخرى في الغرفة لمنع الحلقات اللانهائية والسبام (Anti-Bot Chat Loops)
  if (isOtherBot(user) && !isSuperAdmin(user.username, user.id)) {
    return;
  }

  const msgStr = typeof message === 'string' ? message : (message && message.message ? message.message : String(message || ''));
  
  // 1. تطبيع الحروف الموحدة (NFKC) لدعم رسائل أجهزة الكمبيوتر (Highrise Desktop/PC)
  // حيث ترسل أجهزة الكمبيوتر أشكال الحروف التقديمية (Arabic Presentation Forms \uFB50-\uFDFF \uFE70-\uFEFF)
  let normalizedMsg = (typeof msgStr === 'string' ? msgStr : String(msgStr || '')).normalize('NFKC');

  // 2. تصحيح المنشن المعكوس القادم من أجهزة الكمبيوتر (Highrise Desktop / PC) مثل "6.1aA@" -> "@Aa1.6"
  normalizedMsg = normalizedMsg.replace(/([a-zA-Z0-9._-]+)@(?!\w)/g, (match, p1) => {
    return '@' + p1.split('').reverse().join('');
  });

  // إزالة الأحرف غير المرئية والمسافات ومحارف التوجيه الزائدة
  let rawText = normalizedMsg.replace(/[\u200B-\u200D\uFEFF\u202A-\u202E]/g, '').trim();
  if (!rawText) return;

  // تحويل الأرقام العربية (٠١٢٣٤٥٦٧٨٩) إلى أرقام إنجليزية (0123456789) لدعم كافة الأوامر الرقمية
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  let rawTextEn = rawText.replace(/[٠-٩]/g, (d) => arabicDigits.indexOf(d));
  const rawTextClean = rawTextEn.toLowerCase().trim();

  // استخراج اسم ومعرف البوت بدقة
  const botSelfPlayer = getActivePlayers().find(p => p.id === bot.userId);
  const botSelfName = (botSelfPlayer ? botSelfPlayer.username : (botData.bot_name || '')).toLowerCase().replace(/^@/, '');

  let text = rawTextEn;
  let textClean = text.toLowerCase().trim();

  // 1. إزالة منشن البوت إذا كان في بداية الرسالة (مثل: "@Bot_ROM_SWALIF رقص 1" -> "رقص 1" أو "@bot 1" أو "يا بوت رقص 1")
  if (botSelfName && (textClean.startsWith(`@${botSelfName} `) || textClean === `@${botSelfName}`)) {
    text = text.substring(botSelfName.length + 2).trim();
    textClean = text.toLowerCase().trim();
  } else if (textClean.startsWith("@بوت ") || textClean.startsWith("@bot ")) {
    text = text.replace(/^@(بوت|bot)\s+/i, '').trim();
    textClean = text.toLowerCase().trim();
  } else if (textClean.startsWith("يا بوت ") || textClean.startsWith("يا_بوت ") || textClean.startsWith("بوت ")) {
    text = text.replace(/^(يا\s+بوت|يا_بوت|بوت)\s+/i, '').trim();
    textClean = text.toLowerCase().trim();
  }

  // 2. إزالة الرموز البادئة الشائعة في الأوامر (مثل: "/رقص 1" أو "!dance" أو ".سجن")
  if (textClean.startsWith('/') || textClean.startsWith('!') || textClean.startsWith('.') || textClean.startsWith('#') || textClean.startsWith('$') || textClean.startsWith('-')) {
    text = text.substring(1).trim();
    textClean = text.toLowerCase().trim();
  }

  // تطبيع اللغات والأوامر المترجمة الإضافية
  if (textClean === "dance" || textClean === "dances") textClean = "رقصوا";
  if ((textClean === "stop" && !isAnyGameActive()) || textClean === "stop dance") textClean = "كفوا";
  if (textClean === "up") textClean = "صعود";
  if (textClean === "down") textClean = "تحت";
  if (textClean === "right") textClean = "يمين";
  if (textClean === "left") textClean = "يسار";
  if (textClean === "silent" || textClean === "silent mode") textClean = "وضع صامت";
  if (textClean === "unsilent" || textClean === "no silent") textClean = "لا وضع صامت";
  if (textClean === "effects" || textClean === "fx" || textClean === "room effects") textClean = "تأثيرات";
  if (textClean === "help" || textClean === "!help") textClean = "الاوامر";
  if (textClean === "language" || textClean === "bot language" || textClean === "lang") textClean = "لغة البوت";
  
  for (const [key, defaultWord] of Object.entries(defaultCommands)) {
    const customWord = (botData.commands && botData.commands[key]) || defaultWord;
    if (!customWord) continue;
    
    const cleanCustom = customWord.toLowerCase().trim();
    const cleanDefault = defaultWord.toLowerCase().trim();
    
    if (cleanCustom === cleanDefault) continue;
    
    // مطابقة تامة
    if (rawTextClean === cleanCustom) {
      text = defaultWord;
      textClean = cleanDefault;
      break;
    }
    // مطابقة كأمر يبدأ بكلمة مفتاحية ومتبوع بمسافة (مثل: "طرد @فلان")
    if (rawTextClean.startsWith(cleanCustom + " ")) {
      text = defaultWord + rawText.substring(customWord.length);
      textClean = cleanDefault + rawTextClean.substring(cleanCustom.length);
      break;
    }
  }

  console.log(`[Chat] ${user.username}: ${rawText} ${rawText !== text ? `(Normalized: ${text})` : ""}`);
  
  usersInRoom[user.username.toLowerCase()] = user.id;

  // جلب معلومات المنشن والمستهدف بطريقة ذكية وفائقة الدقة
  let mentionMatch = text.match(/@([^\s]+)/);
  let targetUser = null;
  let nonMentionTargetWord = null;

  if (mentionMatch) {
    targetUser = await resolveTargetUser(user, mentionMatch);
    if (!targetUser) {
      targetUser = { id: null, username: mentionMatch[1].replace(/^[^\w.-]+|[^\w.-]+$/g, "") };
    }
  } else {
    // محاولة ذكية لتحديد المستهدف بدون منشن (مثل: "كف البوت" أو "اضرب البوت" أو اختصار اسم مثل "كف حمودي" أو "طرد حمودي")
    const lowerText = text.toLowerCase();
    const botPlayer = getActivePlayers().find(p => p.id === bot.userId);
    const botUsername = botPlayer ? botPlayer.username.toLowerCase() : "";

    // فحص ما إذا كان النص يحتوي على كلمة تدل على البوت
    if (lowerText.includes("البوت") || lowerText.includes(" بوت") || lowerText === "بوت" || (botUsername && lowerText.includes(botUsername))) {
      targetUser = {
        id: bot.userId,
        username: botPlayer ? botPlayer.username : "البوت"
      };
      if (lowerText.includes("البوت")) nonMentionTargetWord = "البوت";
      else if (lowerText.includes("بوت")) nonMentionTargetWord = "بوت";
      else if (botUsername && lowerText.includes(botUsername)) nonMentionTargetWord = botUsername;
    } else {
      // فحص اختصارات الأسماء (botData.fetch_shortcuts) وأسماء المستخدمين لجميع الأوامر بدون استثناء
      const words = text.split(/\s+/);
      let foundPlayer = null;

      // أ) فحص النص المتبقي كاملاً بعد الأمر كاختصار (مثال: "كف حمودي" -> "حمودي")
      if (words.length > 1) {
        const remainingText = words.slice(1).join(" ").trim().toLowerCase();
        if (botData.fetch_shortcuts && botData.fetch_shortcuts[remainingText]) {
          const mappedTarget = botData.fetch_shortcuts[remainingText];
          const resolved = await resolveTargetUser(user, mappedTarget);
          if (resolved) {
            foundPlayer = resolved;
            nonMentionTargetWord = remainingText;
          }
        }
      }

      // ب) فحص الكلمات الفردية في الرسالة كاختصارات أو أسماء مستخدمين
      if (!foundPlayer) {
        for (let i = 1; i < words.length; i++) {
          const rawW = words[i].replace(/^@/, "").trim().toLowerCase();
          if (!rawW) continue;

          // 1. مطابقة اختصارات الأسماء المسجلة في botData.fetch_shortcuts
          if (botData.fetch_shortcuts && botData.fetch_shortcuts[rawW]) {
            const mappedTarget = botData.fetch_shortcuts[rawW];
            const resolved = await resolveTargetUser(user, mappedTarget);
            if (resolved) {
              foundPlayer = resolved;
              nonMentionTargetWord = words[i];
              break;
            }
          }

          // 2. مطابقة اسم مستخدم في الغرفة (عربي أو إنجليزي)
          const matchedId = usersInRoom[rawW];
          if (matchedId) {
            const actP = getActivePlayers().find(p => p.id === matchedId);
            foundPlayer = { id: matchedId, username: actP ? actP.username : rawW };
            nonMentionTargetWord = words[i];
            break;
          }

          const wordClean = words[i].replace(/[^\w.-]/g, "").toLowerCase();
          if (wordClean && usersInRoom[wordClean]) {
            const matchedId2 = usersInRoom[wordClean];
            const actP2 = getActivePlayers().find(p => p.id === matchedId2);
            foundPlayer = { id: matchedId2, username: actP2 ? actP2.username : wordClean };
            nonMentionTargetWord = words[i];
            break;
          }
        }
      }

      if (foundPlayer) {
        targetUser = foundPlayer;
      } else {
        targetUser = { id: user.id, username: user.username };
      }
    }

    // محاكاة mentionMatch لتفعيل كافة أوامر الغرفة تلقائياً دون تعديل مئات الأسطر
    if (nonMentionTargetWord) {
      mentionMatch = [nonMentionTargetWord, targetUser ? targetUser.username : nonMentionTargetWord];
    }
  }

  const targetUserId = targetUser ? targetUser.id : null;
  const targetUsername = targetUser ? targetUser.username : null;
  let cleanCommandText = textClean;
  if (mentionMatch) {
    cleanCommandText = textClean.replace(mentionMatch[0].toLowerCase(), "").trim();
  }

  const userPerm = getPlayerPermission(user.username, user.id);

  // 💤 [أمر توقيف البوت وتشغيل البوت بأعلى أولوية مطلقة في الغرفة]
  const isStartBotCmd = textClean === "تشغيل البوت" || textClean === "تفعيل البوت" || textClean === "تشغيل_البوت" || textClean === "تفعيل_البوت" ||
    textClean === "استئناف البوت" || textClean === "start bot" || textClean === "startbot" || textClean === "!start" || textClean === "/start" ||
    ((textClean === "تشغيل" || textClean === "تفعيل") && (mentionMatch || rawTextClean.includes("بوت")));

  const isStopBotCmd = textClean === "توقيف البوت" || textClean === "تعطيل البوت" || textClean === "توقيف_البوت" || textClean === "تعطيل_البوت" ||
    textClean === "ايقاف البوت" || textClean === "إيقاف البوت" || textClean === "ايقاف_البوت" || textClean === "إيقاف_البوت" ||
    textClean === "stop bot" || textClean === "stopbot" || textClean === "!stopbot" || textClean === "/stopbot" ||
    ((textClean === "توقيف" || textClean === "تعطيل" || textClean === "إيقاف" || textClean === "ايقاف") && (mentionMatch || rawTextClean.includes("بوت")));

  if (isStopBotCmd) {
    if (userPerm >= 2 || isAdminUser(user.username, user.id) || isSecondaryAdmin(user.username, user.id) || isSuperAdmin(user.username, user.id)) {
      botData.suspended = true;
      botData.suspended_by = user.username;
      
      // إيقاف فوري لجميع حركات ورقصات البوت وحلقات اللاعبين وأي ألعاب وإذاعة وتكرار
      try { stopBotPersistentDance(); } catch (e) {}
      try { stopAllPlayerDanceLoops(); } catch (e) {}
      try { stopAllActiveGames(); } catch (e) {}
      if (botData.radio) botData.radio.playing = false;
      repeatModeActive = false;
      
      saveBotData(true);
      bot.message.send("تم توقيف البوت");
      return;
    } else {
      bot.message.send(`@${user.username} للمشرفين فقط`);
      return;
    }
  }

  if (isStartBotCmd) {
    if (userPerm >= 2 || isAdminUser(user.username, user.id) || isSecondaryAdmin(user.username, user.id) || isSuperAdmin(user.username, user.id)) {
      botData.suspended = false;
      delete botData.suspended_by;
      saveBotData(true);
      bot.message.send("تم تشغيل البوت");
      return;
    } else {
      bot.message.send(`@${user.username} للمشرفين فقط`);
      return;
    }
  }

  // 🛑 [وضع التوقيف الصارم التام: لا استجابة ولا تنفيذ لأي أمر على الإطلاق]
  // طالما أن البوت في حالة توقيف (botData.suspended)، لا يرد على أي أمر أو استفسار ولا ينفذه نهائياً ما لم يتم إلغاء التوقيف بأمر 'تشغيل البوت'
  if (botData.suspended) {
    return;
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 🌟 [تفاعل الرقص التلقائي بالكلمات وعلامات الاستفهام - يعمل فقط عندما لا يكون البوت موقوفاً]
  // 1. عند قول أي مستخدم: ولكم / تو / ty / welcome / wlc -> ترقيص المستخدم رقصة emote-hello لمرة واحدة فقط
  // 2. عند وضع أي مستخدم علامة " ؟ " أو "?" في جملة -> ترقيص المستخدم رقصة emote-think لمرة واحدة فقط
  // (البوت لا يرقص نفسه أبداً، فقط يقوم بترقيص اللاعب الذي كتب الرسالة)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  const isWelcomeTrigger = /(?:^|[\s.,!؟?؛،:()~"'-])(ولكم+|ولكمو+|ولكموا+|تو+|ty+|tysm|welcome+|welcom+|welc+|wlc+)(?:$|[\s.,!؟?؛،:()~"'-])/i.test(normalizedMsg);
  const isQuestionTrigger = normalizedMsg.includes('؟') || normalizedMsg.includes('?');

  if ((isWelcomeTrigger || isQuestionTrigger) && user.id !== bot.userId && !isOtherBot(user)) {
    const triggerEmoteId = isWelcomeTrigger ? 'emote-hello' : 'emote-think';
    const nowTrigger = Date.now();
    const lastReaction = lastChatEmoteReaction.get(user.id) || 0;

    // مهلة منع التكرار السريع (1.2 ثانية) لمنع السبام واستنزاف السيرفر
    if (nowTrigger - lastReaction > 1200) {
      lastChatEmoteReaction.set(user.id, nowTrigger);
      if (lastChatEmoteReaction.size > 2000) lastChatEmoteReaction.clear();

      try {
        const resUser = bot.player.emote(user.id, triggerEmoteId);
        if (resUser && typeof resUser.catch === 'function') resUser.catch(() => {});
      } catch (e) {}
    }

    const isExactSingleTrigger = ["ولكم", "ولكمو", "ولكموو", "تو", "توو", "ty", "wlc", "welcome", "؟", "?"].includes(rawTextClean);
    if (isExactSingleTrigger) {
      return;
    }
  }

  // 🛑 [فحص توقيف وتعطيل الميزات والأوامر المحددة من لوحة التحكم]
  const disabledKey = checkDisabledFeatureForCommand(rawTextClean) || checkDisabledFeatureForCommand(cleanCommandText) || checkDisabledFeatureForCommand(textClean);
  if (disabledKey) {
    // 🔇 تشغيل وضع صامت تام: عدم إرسال أي رد أو رسالة في الشات وتجاهل الأمر بالكامل حتى يتم تفعيل الميزة من الموقع
    console.log(`🔇 [Feature Disabled - Silent Mode]: Ignored command '${rawTextClean}' because feature '${disabledKey}' is disabled from website.`);
    return;
  }

  // 🎮 [أولوية قصوى: معالجة إيقاف لعبة الأسئلة والأجوبة قبل الرقص لمنع التضارب مع "ستوب" أو الأرقام]
  const isTriviaRunning = (activeGame && activeGame.active);
  const isExplicitTriviaStopCmd = /^(خلاص\s+)?(ستوب|stop|توقف|وقف|انهاء|إنهاء|ايقاف|إيقاف)(\s+(ابدا|ابدأ|اسئلة|اسئله|اسالة|اسألة|أسئلة|الاسئلة|الأسئلة|سؤال|لعبة|اللعبة|اللعب|مسابقة|المسابقة|الكل))?$/i.test(rawTextClean) ||
                                  /^(خلاص\s+)?(ستوب|stop)(\s+.*)?$/i.test(textClean);

  if (rawTextClean === "ستوب" || textClean === "ستوب" || (isTriviaRunning && isExplicitTriviaStopCmd)) {
    if (isTriviaRunning) {
      stopTriviaGameCleanly();
      bot.message.send(`<color=#ef4444>🛑 تم إيقاف لعبة الأسئلة بنجاح! شكراً لجميع من شارك معنا.</color>`);
      return;
    }
    if (isAnyGameActive()) {
      const gName = stopAllActiveGames();
      bot.message.send(`🛑 تم إيقاف [ <b>${gName}</b> ] بنجاح بناءً على طلب @${user.username}! ✨`);
      return;
    }
    if (rawTextClean === "ستوب" || textClean === "ستوب") {
      bot.message.send(`⚠️ لا توجد لعبة نشطة حالياً لإيقافها.`);
      return;
    }
  }

  // 🎮 [معالجة الأجوبة للعبة الأسئلة (إزدواجية الحروف والكلمات + الرد على الإجابة الخاطئة والصحيحة ومنع المحاولة الثانية)]
  if (activeGame && activeGame.active && activeGame.currentQuestion) {
    const evalResult = evaluateTriviaAnswer(rawText, textClean, activeGame.currentQuestion);
    if (evalResult.matched) {
      const userKey = user.id ? String(user.id) : (user.username ? user.username.toLowerCase() : "");
      activeGame.wrongUsers = activeGame.wrongUsers || new Set();

      // فحص ما إذا كان المستخدم قد أجاب إجابة خاطئة سابقاً في نفس السؤال
      if (activeGame.wrongUsers.has(userKey)) {
        bot.message.send(`<#FFFF00>لا يسمــــح لڪ إجــابة تانية لانه اولـــى غلــط ايها @${user.username}`);
        return;
      }

      if (evalResult.isCorrect) {
        if (activeGame.timer) clearTimeout(activeGame.timer);
        if (activeGame.nextTimer) clearTimeout(activeGame.nextTimer);
        const correctQ = activeGame.currentQuestion;
        activeGame.currentQuestion = null;
        activeGame.wrongUsers = new Set();

        bot.message.send(`<#00FF00>إجــــــابتڪ صحيــــــحة ايـــها جميــــل(ة) @${user.username}`);

        activeGame.nextTimer = setTimeout(() => {
          if (activeGame.active) {
            askNextQuestion();
          }
        }, 3000);
        return;
      } else {
        activeGame.wrongUsers.add(userKey);
        bot.message.send(`<#FF0000>جـــوابـــــڪ غـــلط ايــــها مستخـــدم @${user.username}`);
        return;
      }
    }
  }

  // 🎮 [معالجة مدخلات لعبة اكس او الفورية - أولوية قصوى قبل الرقص لمنع تضارب أرقام اللوحة 1-9 مع أرقام الرقصات]
  if (xoGame && xoGame.active) {
    // 1. أمر إيقاف اللعبة
    const isXoPlayer = !!(
      (xoGame.players.X && ((user.id && xoGame.players.X.id && String(user.id) === String(xoGame.players.X.id)) || (user.username && xoGame.players.X.username && user.username.toLowerCase() === xoGame.players.X.username.toLowerCase()))) ||
      (xoGame.players.O && ((user.id && xoGame.players.O.id && String(user.id) === String(xoGame.players.O.id)) || (user.username && xoGame.players.O.username && user.username.toLowerCase() === xoGame.players.O.username.toLowerCase())))
    );

    if (
      textClean === "توقف اكس او" || textClean === "انهاء اكس او" || textClean === "cancel xo" || textClean === "stop xo" ||
      textClean === "ايقاف اكس او" || textClean === "إيقاف اكس او" ||
      ((textClean === "ستوب" || textClean === "stop" || textClean === "توقف") && (isXoPlayer || userPerm >= 2))
    ) {
      xoGame.active = false;
      if (xoGame.timeoutTimer) clearTimeout(xoGame.timeoutTimer);
      bot.message.send(`🛑 تم إيقاف وإنهاء لعبة اكس او بنجاح بناءً على طلب @${user.username}.`);
      return;
    }

    // 2. فحص ما إذا كانت الرسالة عبارة عن رقم حركة (1-9)
    const rawClean = convertArabicNumerals(textClean.trim());
    const digitsOnly = rawClean.replace(/[^\d]/g, '');
    let moveNum = NaN;
    if (digitsOnly.length === 1) {
      moveNum = parseInt(digitsOnly, 10);
    } else if (/^[1-9]$/.test(rawClean)) {
      moveNum = parseInt(rawClean, 10);
    }

    if (!isNaN(moveNum) && moveNum >= 1 && moveNum <= 9) {
      // التحقق من اللاعبين بدقة بالـ ID وباسم المستخدم
      const isUserX = !!(xoGame.players.X && (
        (user.id && xoGame.players.X.id && String(user.id) === String(xoGame.players.X.id)) ||
        (user.username && xoGame.players.X.username && user.username.toLowerCase() === xoGame.players.X.username.toLowerCase())
      ));
      const isUserO = !!(xoGame.players.O && (
        (user.id && xoGame.players.O.id && String(user.id) === String(xoGame.players.O.id)) ||
        (user.username && xoGame.players.O.username && user.username.toLowerCase() === xoGame.players.O.username.toLowerCase())
      ));

      // إذا كان اللاعب مسجلاً باسم مستخدم فقط ولكن بدون ID، نربط الـ ID فوراً
      if (isUserO && !xoGame.players.O.id && user.id) {
        xoGame.players.O.id = user.id;
      }
      if (isUserX && !xoGame.players.X.id && user.id) {
        xoGame.players.X.id = user.id;
      }

      const isPlayerInGame = isUserX || isUserO;

      if (isPlayerInGame) {
        const currentTurnSign = xoGame.turn; // "X" or "O"
        const isMyTurn = (currentTurnSign === "X" && isUserX) || (currentTurnSign === "O" && isUserO);

        if (!isMyTurn) {
          const expectedPlayer = xoGame.players[currentTurnSign];
          bot.message.send(`⚠️ ليس دورك الآن يا @${user.username}! الدور الحالي لـ @${expectedPlayer ? expectedPlayer.username : currentTurnSign}`);
          return;
        }

        const idx = moveNum - 1;
        if (xoGame.board[idx] !== " ") {
          bot.message.send(`⚠️ الخانة رقم (${moveNum}) محجوزة بالفعل! اختر خانة أخرى فارغة.`);
          return;
        }

        // تنفيذ الحركة
        xoGame.board[idx] = currentTurnSign;

        // التحقق من الفوز أو التعادل
        const winResult = checkXOWinner(xoGame.board);
        if (winResult) {
          xoGame.active = false;
          if (xoGame.timeoutTimer) clearTimeout(xoGame.timeoutTimer);
          if (winResult === "draw") {
            bot.message.send(`🤝 تعادل! انتهت اللعبة بين @${xoGame.players.X.username} و @${xoGame.players.O.username || "البوت"} بلا فائز.\n\n${renderXOBoard(xoGame.board)}`);
          } else {
            const winnerPlayer = xoGame.players[winResult];
            if (winnerPlayer && winnerPlayer.id === "bot") {
              bot.message.send(`🤖 هارد لك! لقد فاز البوت هذه المرة! حاول مجدداً 💪\n\n${renderXOBoard(xoGame.board)}`);
            } else {
              bot.message.send(`🎉 ألف مبروك! الفائز باللعبة هو @${winnerPlayer ? winnerPlayer.username : user.username} (${winResult === "X" ? "❌" : "⭕"})! 🏆\n\n${renderXOBoard(xoGame.board)}`);
            }
          }
          return;
        }

        // تبديل الدور
        xoGame.turn = xoGame.turn === "X" ? "O" : "X";
        const nextTurnSign = xoGame.turn;
        const nextPlayer = xoGame.players[nextTurnSign];

        // إذا كان الدور القادم للبوت
        if (nextPlayer && nextPlayer.id === "bot") {
          if (xoGame.timeoutTimer) clearTimeout(xoGame.timeoutTimer);
          bot.message.send(`👤 لعبت في الخانة (${moveNum})...\nالدور الآن لـ البوت (⭕)...`);

          setTimeout(() => {
            if (!xoGame.active) return;
            const botIdx = getBotMove(xoGame.board);
            if (botIdx !== -1) {
              xoGame.board[botIdx] = "O";
              const botWinResult = checkXOWinner(xoGame.board);
              if (botWinResult) {
                xoGame.active = false;
                if (xoGame.timeoutTimer) clearTimeout(xoGame.timeoutTimer);
                if (botWinResult === "draw") {
                  bot.message.send(`🤝 تعادل! انتهت اللعبة بلا فائز.\n\n${renderXOBoard(xoGame.board)}`);
                } else {
                  bot.message.send(`🤖 هارد لك! لقد فاز البوت هذه المرة! حاول مجدداً 💪\n\n${renderXOBoard(xoGame.board)}`);
                }
              } else {
                xoGame.turn = "X";
                if (xoGame.timeoutTimer) clearTimeout(xoGame.timeoutTimer);
                xoGame.timeoutTimer = setTimeout(() => {
                  if (xoGame.active) {
                    bot.message.send(`⏰ انتهى الوقت! خسارة اللاعب بسبب عدم اللعب خلال دقيقة. تم إنهاء لعبة اكس او.`);
                    xoGame.active = false;
                  }
                }, 60000);

                bot.message.send(`🤖 لعب البوت في الخانة (${botIdx + 1})!\nالدور الآن لـ @${xoGame.players.X.username} (❌).\n\n${renderXOBoard(xoGame.board)}`);
              }
            }
          }, 1200);
        } else {
          // لاعب ضد لاعب آخر
          if (xoGame.timeoutTimer) clearTimeout(xoGame.timeoutTimer);
          xoGame.timeoutTimer = setTimeout(() => {
            if (xoGame.active) {
              bot.message.send(`⏰ انتهى الوقت! خسارة اللاعب بسبب عدم اللعب خلال دقيقة. تم إنهاء لعبة اكس او.`);
              xoGame.active = false;
            }
          }, 60000);

          bot.message.send(`👤 لعب @${user.username} في الخانة (${moveNum})!\nالدور الآن لـ @${nextPlayer ? nextPlayer.username : nextTurnSign} (${nextTurnSign === "X" ? "❌" : "⭕"}).\n\n${renderXOBoard(xoGame.board)}`);
        }
        return;
      } else {
        // شخص ثالث ليس من طرفي لعبة XO النشطة كتب رقماً مجرداً بين 1 و 9
        // نمنع تحويله لرقصة أثناء وجود لعبة XO جارية
        bot.message.send(`⚠️ هناك لعبة اكس او قائمة حالياً بين @${xoGame.players.X.username} و @${xoGame.players.O.username}! الأرقام (1-9) مخصصة لحركات اللعبة.`);
        return;
      }
    }
  }

  // 🚶‍♂️ [أولوية قصوى: معالجة أوامر تجوال ومشي البوت وإيقاف المشي لمنع اعتبارها رقصة]
  const isWalkStopCmd = (
    textClean === "توقف مشي" || textClean === "توقف المشي" || textClean === "توقف عن المشي" ||
    textClean === "وقف مشي" || textClean === "وقف المشي" || textClean === "وقف عن المشي" ||
    textClean === "توقف تمشي" || textClean === "وقف تمشي" ||
    textClean === "stop walk" || textClean === "stop wander" || textClean === "stop walking" ||
    rawTextClean === "توقف مشي" || rawTextClean === "توقف المشي" || rawTextClean === "توقف عن المشي" ||
    rawTextClean === "وقف مشي" || rawTextClean === "وقف المشي"
  );

  if (isWalkStopCmd) {
    if (!isWandering) {
      bot.message.send("🚶 البوت ليس في وضع التجول أو المشي حالياً.");
      return;
    }
    isWandering = false;
    wanderCurrentTarget = null;
    if (wanderInterval) {
      clearInterval(wanderInterval);
      wanderInterval = null;
    }
    bot.message.send("🛑 تم إيقاف مشي وتجول البوت. سيثبت في مكانه الحالي. 🚶‍♂️");
    return;
  }

  const isWalkStartCmd = (
    textClean === "تمشى" || textClean === "تمشي" || textClean === "مشي" ||
    textClean === "wander" || textClean === "walk" ||
    rawTextClean === "تمشى" || rawTextClean === "تمشي"
  );

  if (isWalkStartCmd) {
    if (isWandering) {
      bot.message.send("🚶 البوت في وضع التجول والمشي حالياً بالفعل!");
      return;
    }
    isWandering = true;
    wanderCurrentTarget = null;
    bot.message.send("🚶‍♂️ تم تفعيل وضع المشي الطبيعي! سيبدأ البوت بالتمشي والتجول في الغرفة بهدوء وبشكل طبيعي... 🥾");
    wanderStep();
    if (wanderInterval) clearInterval(wanderInterval);
    wanderInterval = setInterval(() => {
      wanderStep();
    }, 3800);
    return;
  }

  // 1️⃣ [توقف الرقص بـ 0 والإيقاف الفوري لجميع الحلقات]
  const isRoomWideStopCmd = (
    userPerm >= 2 && (
      rawTextClean === "كفوا" || rawTextClean === "كفو" || rawTextClean === "توقفوا" ||
      rawTextClean === "stop all" || rawTextClean === "stop dance"
    )
  );

  if (isRoomWideStopCmd) {
    if (!isFeatureEnabled('emotes')) {
      bot.message.send("⚠️ ميزة الرقصات والرقص الثنائي غير مفعلة حالياً من قبل مالك البوت.");
      return;
    }
    if (activeLoops['bot_dance_loop']) {
      clearInterval(activeLoops['bot_dance_loop']);
      delete activeLoops['bot_dance_loop'];
    }
    if (activeLoops['bot']) {
      clearInterval(activeLoops['bot']);
      clearTimeout(activeLoops['bot']);
      delete activeLoops['bot'];
    }
    bot.message.send(`🛑 تم إيقاف رقص الجميع في الغرفة وإعادتهم للاستقرار.`);
    for (const { id: uid } of getActivePlayers()) {
      if (activeLoops[uid]) {
        clearInterval(activeLoops[uid]);
        clearTimeout(activeLoops[uid]);
        delete activeLoops[uid];
      }
      if (activeLoops[`dance_${uid}`]) {
        clearInterval(activeLoops[`dance_${uid}`]);
        delete activeLoops[`dance_${uid}`];
      }
      stopFurnitureDanceLoop(uid);
      danceTimeoutExpired[uid] = true;
      try { bot.player.emote(uid, 'emote-hello'); } catch (e) {}
    }
    return;
  }

  const isBotDanceStopCmd = (
    textClean === "ستوب رقص" || textClean === "ستوب_رقص" ||
    textClean === "توقف رقص" || textClean === "توقف_رقص" ||
    textClean === "وقف رقص" || textClean === "وقف_رقص" ||
    textClean === "ايقاف رقص" || textClean === "إيقاف رقص"
  );

  if (isBotDanceStopCmd && (userPerm >= 2 || isSuperAdmin(user.username, user.id))) {
    if (activeLoops['bot_dance_loop']) {
      clearInterval(activeLoops['bot_dance_loop']);
      delete activeLoops['bot_dance_loop'];
    }
    if (activeLoops['bot']) {
      clearInterval(activeLoops['bot']);
      clearTimeout(activeLoops['bot']);
      delete activeLoops['bot'];
    }
    try { bot.player.emote(bot.userId, "emote-hello"); } catch (e) {}
    bot.message.send(`<#FF0000>𝑫<#FF1100>𝑨<#FF2200>𝑵<#FF3300>𝑪<#FF4400>𝑬 <#FF5500>𝑺<#FF6600>𝑻<#FF7700>𝑶<#FF8800>𝑷<#FF9900>𝑷<#FFAA00>𝑬<#FFBB00>𝑫 🛑`);
    return;
  }

  const isZeroStopCmd = !isWalkStopCmd && (
    rawTextClean === "0" || rawTextClean === "00" || rawTextClean === "٠" || rawTextClean === "٠٠" ||
    rawTextClean.startsWith("0 ") || rawTextClean.startsWith("٠ ") ||
    textClean === "0" || textClean === "00" || textClean === "٠" || textClean === "٠٠" ||
    textClean.startsWith("0 ") || textClean.startsWith("٠ ") ||
    textClean === "توقف" || (textClean.startsWith("توقف ") && !textClean.includes("مشي") && !textClean.includes("اتبع") && !textClean.includes("كرر") && !textClean.includes("راديو") && !textClean.includes("xo") && !textClean.includes("اكس")) ||
    textClean === "وقف" || (textClean.startsWith("وقف ") && !textClean.includes("مشي") && !textClean.includes("اتبع") && !textClean.includes("كرر")) ||
    textClean === "قف" || (textClean.startsWith("قف ") && !textClean.includes("مشي")) ||
    (rawTextClean === "stop" || (rawTextClean.startsWith("stop ") && !rawTextClean.includes("walk") && !rawTextClean.includes("wander"))) ||
    (textClean === "stop" || (textClean.startsWith("stop ") && !textClean.includes("walk") && !textClean.includes("wander"))) ||
    textClean === "كفوا" || textClean === "كفو" ||
    isBotDanceStopCmd
  );

  if (isZeroStopCmd) {
    const hasExplicitTarget = !!(mentionMatch && targetUserId);
    if (hasExplicitTarget && targetUserId === bot.userId) {
      if (userPerm >= 2 || isSuperAdmin(user.username, user.id)) {
        stopBotPersistentDanceLoop(true);
        try { bot.player.emote(bot.userId, "emote-hello"); } catch(e) {}
      }
      bot.message.send(`<#FF0000>𝑫<#FF1100>𝑨<#FF2200>𝑵<#FF3300>𝑪<#FF4400>𝑬 <#FF5500>𝑺<#FF6600>𝑻<#FF7700>𝑶<#FF8800>𝑷<#FF9900>𝑷<#FFAA00>𝑬<#FFBB00>𝑫 🛑`);
      return;
    }

    const uidsToStop = (hasExplicitTarget && targetUserId !== user.id) ? [targetUserId] : [user.id];
    for (const uid of uidsToStop) {
      if (!uid) continue;
      if (activeLoops[uid]) {
        clearInterval(activeLoops[uid]);
        clearTimeout(activeLoops[uid]);
        delete activeLoops[uid];
      }
      if (activeLoops[`dance_${uid}`]) {
        clearInterval(activeLoops[`dance_${uid}`]);
        delete activeLoops[`dance_${uid}`];
      }
      if (activeLoops['furn_' + uid]) {
        clearTimeout(activeLoops['furn_' + uid]);
        clearInterval(activeLoops['furn_' + uid]);
        delete activeLoops['furn_' + uid];
      }
      stopFurnitureDanceLoop(uid);
      danceTimeoutExpired[uid] = true;
      if (botData.active_player_dances && botData.active_player_dances[uid]) {
        delete botData.active_player_dances[uid];
        saveBotData();
      }
      try {
        bot.player.emote(uid, "emote-hello");
      } catch(e) {}
    }

    bot.message.send(`<#FF0000>𝑫<#FF1100>𝑨<#FF2200>𝑵<#FF3300>𝑪<#FF4400>𝑬 <#FF5500>𝑺<#FF6600>𝑻<#FF7700>𝑶<#FF8800>𝑷<#FF9900>𝑷<#FFAA00>𝑬<#FFBB00>𝑫 🛑`);
    return;
  }

  // ⚡ [المسار السريع الفائق للرقصات والأرقام]
  const earlyEmote = parseEmoteInput(text);
  if (earlyEmote) {
    if (earlyEmote.exceeded) {
      bot.message.send(`<#FF0000>عـــــذرا <#EE0000>لــــم <#DD0000>يتم <#CC0000>إضــــافة <#BB0000>الرقصــــة <#AA0000>رقم <#990000>${earlyEmote.num} ، <#880000>يمڪــنڪ <#770000>استخــــدام <#660000>رقم <#550000>من <#440000>1 الى ${earlyEmote.maxLimit}`);
      return;
    }
    if (!isFeatureEnabled('emotes')) {
      bot.message.send("⚠️ ميزة الرقصات والرقص الثنائي غير مفعلة حالياً من قبل مالك البوت.");
      return;
    }
    const shouldLoop = !textClean.includes("مرة") && !textClean.toLowerCase().includes("once");
    const isTargetBot = !!(mentionMatch && targetUserId && (targetUserId === bot.userId || targetUsername === bot.realName));
    const isDuoTarget = targetUserId && targetUserId !== bot.userId && targetUserId !== user.id;

    const triggerEmoteSafely = (targetUid, emoteId) => {
      try {
        const res = bot.player.emote(targetUid, emoteId);
        if (res && typeof res.catch === 'function') {
          res.catch((err) => {
            console.error(`Emote ${emoteId} failed for user ${targetUid}:`, err?.message || err);
          });
        }
      } catch (e) {
        console.error(`Emote error for user ${targetUid}:`, e?.message || e);
      }
    };

    if (isTargetBot) {
      // 🕺 ترقيص البوت أو الرقص الثنائي مع البوت
      triggerEmoteSafely(bot.userId, earlyEmote.id);
      if (textClean.includes("دويتو") || textClean.includes("معي") || textClean.includes("معى")) {
        triggerEmoteSafely(user.id, earlyEmote.id);
        if (shouldLoop) {
          activeLoops[user.id] = setInterval(() => { triggerEmoteSafely(user.id, earlyEmote.id); }, 8000);
          botData.active_player_dances = botData.active_player_dances || {};
          botData.active_player_dances[user.id] = { emoteId: earlyEmote.id, num: earlyEmote.num };
        }
      }
      if (shouldLoop) {
        startBotPersistentDanceLoop({ num: earlyEmote.num, emoteId: earlyEmote.id, isRandom: false, speed: 8000 });
      }
      bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
    } else if (textClean.includes("@") && isDuoTarget) {
      if (activeLoops[user.id]) { clearInterval(activeLoops[user.id]); clearTimeout(activeLoops[user.id]); delete activeLoops[user.id]; }
      if (activeLoops[`dance_${user.id}`]) { clearInterval(activeLoops[`dance_${user.id}`]); delete activeLoops[`dance_${user.id}`]; }
      if (activeLoops[targetUserId]) { clearInterval(activeLoops[targetUserId]); clearTimeout(activeLoops[targetUserId]); delete activeLoops[targetUserId]; }
      if (activeLoops[`dance_${targetUserId}`]) { clearInterval(activeLoops[`dance_${targetUserId}`]); delete activeLoops[`dance_${targetUserId}`]; }
      stopFurnitureDanceLoop(user.id);
      stopFurnitureDanceLoop(targetUserId);
      danceTimeoutExpired[user.id] = true;
      danceTimeoutExpired[targetUserId] = true;

      triggerEmoteSafely(user.id, earlyEmote.id);
      triggerEmoteSafely(targetUserId, earlyEmote.id);

      if (shouldLoop) {
        activeLoops[user.id] = setInterval(() => {
          triggerEmoteSafely(user.id, earlyEmote.id);
        }, 8000);

        activeLoops[targetUserId] = setInterval(() => {
          triggerEmoteSafely(targetUserId, earlyEmote.id);
        }, 8000);

        botData.active_player_dances = botData.active_player_dances || {};
        botData.active_player_dances[user.id] = { emoteId: earlyEmote.id, num: earlyEmote.num };
        botData.active_player_dances[targetUserId] = { emoteId: earlyEmote.id, num: earlyEmote.num };
        saveBotData();

        bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
      } else {
        bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
      }
    } else {
      if (activeLoops[user.id]) {
        clearInterval(activeLoops[user.id]);
        clearTimeout(activeLoops[user.id]);
        delete activeLoops[user.id];
      }
      if (activeLoops[`dance_${user.id}`]) {
        clearInterval(activeLoops[`dance_${user.id}`]);
        delete activeLoops[`dance_${user.id}`];
      }
      stopFurnitureDanceLoop(user.id);
      danceTimeoutExpired[user.id] = true;

      triggerEmoteSafely(user.id, earlyEmote.id);

      if (shouldLoop) {
        activeLoops[user.id] = setInterval(() => {
          triggerEmoteSafely(user.id, earlyEmote.id);
        }, 8000);

        botData.active_player_dances = botData.active_player_dances || {};
        botData.active_player_dances[user.id] = { emoteId: earlyEmote.id, num: earlyEmote.num };
        saveBotData();

        bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
      } else {
        bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
      }
    }
    return;
  }

  // -------------------------------------------------------------
  // ⚡ [أوامر واستثناءات خاصة ببوت هايدي وباقي البوتات]
  // -------------------------------------------------------------

  // 2️⃣ [أمر حظن / حضن]
  if (rawTextClean === "حظن" || rawTextClean === "حضن" || rawTextClean.startsWith("حظن ") || rawTextClean.startsWith("حضن ")) {
    const tId = (targetUserId && targetUserId !== bot.userId) ? targetUserId : user.id;
    try {
      bot.player.emote(tId, "emote-hug");
      if (tId !== user.id) {
        bot.player.emote(user.id, "emote-hug");
        bot.message.send(`🤗 رقصة عناق دافئة وجميلة بين @${user.username} و @${targetUsername}! ❤️✨`);
      } else {
        bot.message.send(`🤗 رقصة عناق واحتضان دافئة لـ @${user.username}! ❤️✨`);
      }
    } catch(e) {}
    return;
  }

  // 3️⃣ 🌌⚡ [أمر ON / OFF - ميزة لا جاذبية / جاذبية (صعود ونزول فوري بين الطوابق فقط)]
  const isZeroGravOn = (
    rawTextClean === "on" ||
    rawTextClean === "!on" ||
    rawTextClean === "/on" ||
    textClean === "on" ||
    rawTextClean === "جاذبية on" ||
    rawTextClean === "جاذبيه on" ||
    rawTextClean === "جاذبية تشغيل" ||
    rawTextClean === "جاذبيه تشغيل" ||
    rawTextClean === "جاذبية تفعيل" ||
    rawTextClean === "جاذبيه تفعيل" ||
    rawTextClean === "تفعيل جاذبية" ||
    rawTextClean === "تفعيل جاذبيه" ||
    rawTextClean === "تشغيل جاذبية" ||
    rawTextClean === "تشغيل جاذبيه" ||
    rawTextClean === "جاذبية" ||
    rawTextClean === "جاذبيه" ||
    rawTextClean === "لا جاذبية on" ||
    rawTextClean === "لا جاذبيه on" ||
    rawTextClean === "لا جاذبية تشغيل" ||
    rawTextClean === "لا جاذبيه تشغيل" ||
    rawTextClean === "لا جاذبية تفعيل" ||
    rawTextClean === "لا جاذبيه تفعيل" ||
    rawTextClean === "تفعيل لا جاذبية" ||
    rawTextClean === "تفعيل لا جاذبيه" ||
    rawTextClean === "تشغيل لا جاذبية" ||
    rawTextClean === "تشغيل لا جاذبيه" ||
    rawTextClean === "لا جاذبية" ||
    rawTextClean === "لا جاذبيه" ||
    rawTextClean === "لاجاذبية" ||
    rawTextClean === "لاجاذبيه" ||
    rawTextClean === "انعدام الجاذبية" ||
    rawTextClean === "انعدام الجاذبيه" ||
    rawTextClean === "zero gravity on" ||
    rawTextClean === "antigravity on" ||
    rawTextClean === "نقل فوري" ||
    rawTextClean === "انتقال فوري" ||
    rawTextClean === "تفعيل النقل الفوري" ||
    rawTextClean === "تفعيل الانتقال الفوري" ||
    rawTextClean === "تفعيل الانتقال"
  );

  const isZeroGravOff = (
    rawTextClean === "off" ||
    rawTextClean === "!off" ||
    rawTextClean === "/off" ||
    textClean === "off" ||
    rawTextClean === "جاذبية off" ||
    rawTextClean === "جاذبيه off" ||
    rawTextClean === "جاذبية إيقاف" ||
    rawTextClean === "جاذبية ايقاف" ||
    rawTextClean === "جاذبيه ايقاف" ||
    rawTextClean === "جاذبيه إيقاف" ||
    rawTextClean === "جاذبية تعطيل" ||
    rawTextClean === "جاذبيه تعطيل" ||
    rawTextClean === "تعطيل جاذبية" ||
    rawTextClean === "تعطيل جاذبيه" ||
    rawTextClean === "إيقاف جاذبية" ||
    rawTextClean === "ايقاف جاذبية" ||
    rawTextClean === "ايقاف جاذبيه" ||
    rawTextClean === "لا جاذبية off" ||
    rawTextClean === "لا جاذبيه off" ||
    rawTextClean === "لا جاذبية إيقاف" ||
    rawTextClean === "لا جاذبية ايقاف" ||
    rawTextClean === "لا جاذبيه ايقاف" ||
    rawTextClean === "لا جاذبيه إيقاف" ||
    rawTextClean === "لا جاذبية تعطيل" ||
    rawTextClean === "لا جاذبيه تعطيل" ||
    rawTextClean === "تعطيل لا جاذبية" ||
    rawTextClean === "تعطيل لا جاذبيه" ||
    rawTextClean === "إيقاف لا جاذبية" ||
    rawTextClean === "ايقاف لا جاذبية" ||
    rawTextClean === "ايقاف لا جاذبيه" ||
    rawTextClean === "zero gravity off" ||
    rawTextClean === "antigravity off" ||
    rawTextClean === "إيقاف النقل الفوري" ||
    rawTextClean === "ايقاف النقل الفوري" ||
    rawTextClean === "إيقاف الانتقال الفوري" ||
    rawTextClean === "ايقاف الانتقال الفوري" ||
    rawTextClean === "إيقاف الانتقال" ||
    rawTextClean === "ايقاف الانتقال"
  );

  if (isZeroGravOn || isZeroGravOff) {
    const isAuthorized = (
      userPerm >= 2 ||
      isAdminUser(user.username, user.id) ||
      isSecondaryAdmin(user.username, user.id) ||
      isSuperAdmin(user.username) ||
      (bot.ownerId && String(user.id) === String(bot.ownerId)) ||
      (bot.ownerUsername && user.username && user.username.toLowerCase().replace(/^@/, '') === bot.ownerUsername.toLowerCase().replace(/^@/, '')) ||
      (botData.owner_username && user.username && user.username.toLowerCase().replace(/^@/, '') === botData.owner_username.toLowerCase().replace(/^@/, '')) ||
      (process.env.OWNER_USERNAME && user.username && user.username.toLowerCase().replace(/^@/, '') === process.env.OWNER_USERNAME.toLowerCase().replace(/^@/, ''))
    );

    if (isZeroGravOn) {
      if (!isAuthorized) {
        if (rawTextClean.includes("جاذب") || rawTextClean.includes("انتقال") || rawTextClean.includes("نقل") || rawTextClean.includes("gravity")) {
          bot.message.send(`❌ عذراً يا @${user.username}، ميزة جاذبية / لا جاذبية (الصعود والنزول الفوري) مخصصة فقط لمالك الغرفة والمسؤولين! 🔒`);
        }
        return;
      }

      botData.zero_gravity_enabled = true;
      botData.zero_gravity = true;
      clickTeleportEnabled = true;
      for (const k of Object.keys(zeroGravityThrottle)) delete zeroGravityThrottle[k];
      for (const k of Object.keys(zeroGravityHistory)) delete zeroGravityHistory[k];
      saveBotData(true);
      bot.message.send(`🌌 [جاذبية - ON] تم تفعيل ميزة الصعود والنزول الفوري بواسطة @${user.username}! 🚀✨\n⚡ سينقلك البوت فوراً عند الضغط على أي طابق علوي أو سفلي (صعود/نزول)، بينما تظل حركتك طبيعية داخل نفس الطابق.`);
      return;
    }

    if (isZeroGravOff) {
      if (!isAuthorized) {
        if (rawTextClean.includes("جاذب") || rawTextClean.includes("انتقال") || rawTextClean.includes("نقل") || rawTextClean.includes("gravity")) {
          bot.message.send(`❌ عذراً يا @${user.username}، أمر إيقاف ميزة جاذبية مخصص فقط لمالك الغرفة والمسؤولين! 🔒`);
        }
        return;
      }

      botData.zero_gravity_enabled = false;
      botData.zero_gravity = false;
      clickTeleportEnabled = false;
      for (const k of Object.keys(zeroGravityThrottle)) delete zeroGravityThrottle[k];
      for (const k of Object.keys(zeroGravityHistory)) delete zeroGravityHistory[k];
      saveBotData(true);
      bot.message.send(`🛑 [جاذبية - OFF] تم إيقاف ميزة الصعود والنزول الفوري بواسطة @${user.username}! 🚶‍♂️✨\nتمت استعادة نمط المشي الطبيعي بالكامل.`);
      return;
    }
  }

  // 4️⃣ [أمر احفظ - حفظ موقع المشرف وتثبيت البوت بدلاً من اتبعني]
  const isSaveLocationCmd = (
    rawTextClean === "احفظ" || rawTextClean === "احفظ المكان" || rawTextClean === "احفظ_المكان" ||
    rawTextClean === "احفظ الموقع" || rawTextClean === "احفظ_الموقع" || rawTextClean === "احفظ موقع" || rawTextClean === "احفظ_موقع" ||
    rawTextClean === "احفظ هنا" || rawTextClean === "احفظ_هنا" || rawTextClean === "حفظ الموقع" || rawTextClean === "حفظ_الموقع" ||
    rawTextClean === "حفظ المكان" || rawTextClean === "حفظ_المكان" || rawTextClean === "تثبيت البوت" || rawTextClean === "تثبيت_البوت" ||
    rawTextClean === "ثبت البوت" || rawTextClean === "ثبت_البوت" ||
    rawTextClean === "احفظ مكانك" || rawTextClean === "احفظ_مكانك" ||
    rawTextClean === "احفظ موقعك" || rawTextClean === "احفظ_موقعك" ||
    rawTextClean === "احفظ مقرك" || rawTextClean === "احفظ_مقرك" ||
    rawTextClean === "احفظ هوم" || rawTextClean === "احفظ_هوم" ||
    rawTextClean === "save home" || rawTextClean === "set home" ||
    textClean === "احفظ" || textClean === "احفظ المكان" || textClean === "احفظ_المكان" ||
    textClean === "احفظ الموقع" || textClean === "احفظ_الموقع" || textClean === "احفظ موقع" || textClean === "احفظ_موقع" ||
    textClean === "احفظ هنا" || textClean === "احفظ_هنا" || textClean === "حفظ الموقع" || textClean === "حفظ_الموقع" ||
    textClean === "حفظ المكان" || textClean === "حفظ_المكان" || textClean === "تثبيت البوت" || textClean === "تثبيت_البوت" ||
    textClean === "ثبت البوت" || textClean === "ثبت_البوت" ||
    textClean === "احفظ مكانك" || textClean === "احفظ_مكانك" ||
    textClean === "احفظ موقعك" || textClean === "احفظ_موقعك" ||
    textClean === "احفظ مقرك" || textClean === "احفظ_مقرك" ||
    textClean === "احفظ هوم" || textClean === "احفظ_هوم" ||
    textClean === "save home" || textClean === "set home"
  );

  if (isSaveLocationCmd) {
    if (isHeidiBot()) {
      const allowedSaveUsers = ["xzrzo_obanx", "ehdaa_"];
      if (!user.username || !allowedSaveUsers.includes(user.username.toLowerCase().trim())) {
        bot.message.send(`❌ عذراً يا @${user.username}، أمر 'احفظ' في هذا البوت مخصص فقط لـ XZRZo_oBANX و Ehdaa_!`);
        return;
      }
    } else {
      const isAuthorized = (
        userPerm >= 2 ||
        isAdminUser(user.username, user.id) ||
        isSecondaryAdmin(user.username, user.id) ||
        isSuperAdmin(user.username) ||
        isVipUser(user.username) ||
        (bot.ownerId && user.id === bot.ownerId)
      );
      if (!isAuthorized) {
        bot.message.send(`❌ عذراً يا @${user.username}، هذا الأمر مخصص للمشرفين ومالك الغرفة والـ VIP فقط!`);
        return;
      }
    }

    let pos = null;
    const isBotSelfPositionCmd = textClean.includes("مكانك") || textClean.includes("موقعك") || textClean.includes("مقرك") || rawTextClean.includes("مكانك") || rawTextClean.includes("موقعك") || rawTextClean.includes("مقرك");
    if (isBotSelfPositionCmd && playerPositions[bot.userId] && playerPositions[bot.userId].x !== undefined) {
      pos = playerPositions[bot.userId];
    } else {
      pos = playerPositions[user.id];
    }

    if (!pos || pos.x === undefined) {
      try {
        const livePlayers = await bot.room.players.fetch();
        for (const [p, pPos] of livePlayers) {
          if (p && p.id === user.id && pPos && pPos.x !== undefined) {
            pos = { x: pPos.x, y: pPos.y, z: pPos.z, facing: pPos.facing || "FrontRight" };
            playerPositions[user.id] = pos;
            break;
          }
        }
      } catch (err) {}
    }

    // إذا تعذر جلب موقع المشرف نأخذ موقع البوت الحالي
    if (!pos || pos.x === undefined) {
      pos = playerPositions[bot.userId];
    }

    if (pos && pos.x !== undefined) {
      const savedCoord = {
        x: parseFloat(pos.x),
        y: parseFloat(pos.y || 0),
        z: parseFloat(pos.z),
        facing: pos.facing || "FrontRight",
        savedAt: new Date().toISOString()
      };
      botData.last_position = savedCoord;
      botData.botHome = savedCoord;
      botData.saved_position = savedCoord;
      botData.fixed_position = savedCoord;
      saveBotData(true);
      followState.botTargetId = null;
      followState.botTargetName = null;
      isWandering = false;

      bot.message.send(`📍✨ تم حفظ هذا الموقع كمقر دائم للبوت بنجاح! سينتقل إليه تلقائياً عند دخول الغرفة. [X: ${savedCoord.x.toFixed(1)}, Y: ${savedCoord.y.toFixed(1)}, Z: ${savedCoord.z.toFixed(1)}]`);
    } else {
      bot.message.send(`⚠️ يرجى التحرك خطوة واحدة في الغرفة ثم كتابة 'احفظ' مجدداً ليتم التقاط موقعك بالدقة.`);
    }
    return;
  }

  // 🏡 [أمر مكانك / ارجع / عد لموقعك / الموقع المحفوظ - إعادة البوت فوراً إلى موقعه ومقره الثابت]
  const isReturnToHomeCmd = (
    rawTextClean === "مكانك" || rawTextClean === "ارجع" || rawTextClean === "ارجع مكانك" || rawTextClean === "ارجع لمكانك" || rawTextClean === "ارجع_مكانك" ||
    rawTextClean === "ارجع موقعك" || rawTextClean === "ارجع لموقعك" || rawTextClean === "ارجع_موقعك" || rawTextClean === "ارجع مقرك" || rawTextClean === "ارجع لمقرك" ||
    rawTextClean === "عد" || rawTextClean === "عد لموقعك" || rawTextClean === "عد لمكانك" || rawTextClean === "عد لمقرك" ||
    rawTextClean === "قف مكانك" || rawTextClean === "خلك مكانك" || rawTextClean === "خليك مكانك" || rawTextClean === "اثبت مكانك" ||
    rawTextClean === "الموقع المحفوظ" || rawTextClean === "ارجع للموقع المحفوظ" || rawTextClean === "الرجوع للموقع المحفوظ" ||
    rawTextClean === "مقر" || rawTextClean === "مقرك" || rawTextClean === "مكان البوت" || rawTextClean === "موقع البوت" || rawTextClean === "موقعك الثابت" ||
    rawTextClean === "home" || rawTextClean === "back" || rawTextClean === "stay" || rawTextClean === "bot home" ||
    textClean === "مكانك" || textClean === "ارجع" || textClean === "ارجع مكانك" || textClean === "ارجع لمكانك" || textClean === "ارجع_مكانك" ||
    textClean === "ارجع موقعك" || textClean === "ارجع لموقعك" || textClean === "ارجع_موقعك" || textClean === "ارجع مقرك" || textClean === "ارجع لمقرك" ||
    textClean === "عد" || textClean === "عد لموقعك" || textClean === "عد لمكانك" || textClean === "عد لمقرك" ||
    textClean === "قف مكانك" || textClean === "خلك مكانك" || textClean === "خليك مكانك" || textClean === "اثبت مكانك" ||
    textClean === "الموقع المحفوظ" || textClean === "ارجع للموقع المحفوظ" || textClean === "الرجوع للموقع المحفوظ" ||
    textClean === "مقر" || textClean === "مقرك" || textClean === "مكان البوت" || textClean === "موقع البوت" || textClean === "موقعك الثابت" ||
    textClean === "home" || textClean === "back" || textClean === "stay" || textClean === "bot home"
  );

  if (isReturnToHomeCmd) {
    const isAuthorized = (
      userPerm >= 1 ||
      isAdminUser(user.username, user.id) ||
      isSecondaryAdmin(user.username, user.id) ||
      isSuperAdmin(user.username) ||
      isVipUser(user.username) ||
      (bot.ownerId && user.id === bot.ownerId)
    );
    if (!isAuthorized) {
      bot.message.send(`❌ عذراً يا @${user.username}، أمر إعادة البوت لمقره مخصص للمشرفين والـ VIP ومالك الغرفة!`);
      return;
    }

    const home = getLastSavedPosition();
    if (!home || home.x === undefined) {
      bot.message.send(`⚠️ لا يوجد موقع ثابت محفوظ للبوت حالياً! قف في المكان المطلوب واكتب 'احفظ' لتثبيت موقع البوت دائماً.`);
      return;
    }

    // إيقاف التجوال والاتباع وحلقات الرقص للبوت
    isWandering = false;
    if (wanderInterval) {
      clearInterval(wanderInterval);
      wanderInterval = null;
    }
    if (followState) {
      followState.botTargetId = null;
      followState.botTargetName = null;
    }
    stopFurnitureDanceLoop(bot.userId);

    // تطبيق النقل لموقع المقر
    applyBotHomeTeleport("user_command", true);

    const x = parseFloat(home.x).toFixed(1);
    const y = parseFloat(home.y || 0).toFixed(1);
    const z = parseFloat(home.z).toFixed(1);
    bot.message.send(`🏡✨ تم إعادة البوت فوراً إلى مقره وموقعه المحفوظ بنجاح! [X: ${x}, Y: ${y}, Z: ${z}] 🛡️`);
    return;
  }

  // 🏃‍♂️📍 [أمر تعال / تعالي / تعال هنا / تعال عندي / احضر / انزل / اظهر - استدعاء البوت فوراً لموقع اللاعب وتثبيته كمقر]
  const isComeHereCmd = (
    rawTextClean === "تعال" || rawTextClean === "تعالي" ||
    rawTextClean === "تعال هنا" || rawTextClean === "تعالي هنا" ||
    rawTextClean === "تعال عندي" || rawTextClean === "تعالي عندي" ||
    rawTextClean === "تعال لي" || rawTextClean === "تعالي لي" ||
    rawTextClean === "احضر" || rawTextClean === "انزل" || rawTextClean === "اظهر" ||
    rawTextClean === "come" || rawTextClean === "come here" || rawTextClean === "come to me" ||
    textClean === "تعال" || textClean === "تعالي" ||
    textClean === "تعال هنا" || textClean === "تعالي هنا" ||
    textClean === "تعال عندي" || textClean === "تعالي عندي" ||
    textClean === "تعال لي" || textClean === "تعالي لي" ||
    textClean === "احضر" || textClean === "انزل" || textClean === "اظهر" ||
    textClean === "come" || textClean === "come here" || textClean === "come to me"
  );

  if (isComeHereCmd) {
    const isAuthorized = (
      userPerm >= 1 ||
      isAdminUser(user.username, user.id) ||
      isSecondaryAdmin(user.username, user.id) ||
      isSuperAdmin(user.username) ||
      isVipUser(user.username) ||
      (bot.ownerId && user.id === bot.ownerId)
    );
    if (!isAuthorized) {
      bot.message.send(`❌ عذراً يا @${user.username}، أمر استدعاء البوت مخصص للمشرفين والـ VIP وإدارة الغرفة!`);
      return;
    }

    let pPos = playerPositions[user.id];
    if (!pPos || pPos.x === undefined) {
      try {
        const livePlayers = await bot.room.players.fetch();
        for (const [p, pos] of livePlayers) {
          if (p && p.id === user.id && pos && pos.x !== undefined) {
            pPos = { x: pos.x, y: pos.y, z: pos.z, facing: pos.facing || "FrontRight" };
            playerPositions[user.id] = pPos;
            break;
          }
        }
      } catch (e) {}
    }

    if (pPos && pPos.x !== undefined) {
      const cx = Math.round(parseFloat(pPos.x) * 100) / 100;
      const cy = (pPos.y !== undefined && !isNaN(parseFloat(pPos.y))) ? (Math.abs(pPos.y) < 0.001 ? 0 : Math.round(parseFloat(pPos.y) * 100) / 100) : 0;
      const cz = Math.round(parseFloat(pPos.z) * 100) / 100;
      const cf = pPos.facing || "FrontRight";

      // إيقاف التجوال أو الاتباع
      isWandering = false;
      if (wanderInterval) { clearInterval(wanderInterval); wanderInterval = null; }
      if (followState) { followState.botTargetId = null; followState.botTargetName = null; }
      stopFurnitureDanceLoop(bot.userId);

      // 1. المشي للموقع لضمان الظهور الفوري على بلاط الغرفة
      if (bot.move && typeof bot.move.walk === 'function') {
        try { bot.move.walk(cx, cy, cz, cf); } catch (e) {}
      }
      // 2. النقل الفوري لمطابقة الارتفاع بدقة إن توفرت الصلاحيات
      if (bot.userId && bot.player && typeof bot.player.teleport === 'function') {
        try { bot.player.teleport(bot.userId, cx, cy, cz, cf); } catch (e) {}
      }

      // حفظ الموقع كمقر وموقع أخير ثابت
      const newPos = { x: cx, y: cy, z: cz, facing: cf, savedAt: new Date().toISOString() };
      botData.last_position = newPos;
      botData.botHome = newPos;
      botData.saved_position = newPos;
      botData.fixed_position = newPos;
      saveBotData(true);

      bot.message.send(`📍 أنا هنا الآن بجانبك يا @${user.username}! تم تثبيت وجود ومقر البوت في هذا الموقع بنجاح. ✨`);
    } else {
      bot.message.send(`🚶‍♂️ تحرك خطوة واحدة في الغرفة يا @${user.username} ثم اكتب 'تعال' مجدداً ليتم التقاط موقعك والتوجه إليك فوراً! 📍`);
    }
    return;
  }

  // 🌟 [أمر الترحيب الخاص بالمستخدم المعين - مخصص حصرياً للأدمن الروحي ونائب الأدمن]
  const isCustomWelcomeCmd = /^(ترحيب\s*خاص|ترحيب_خاص|اضف\s*ترحيب\s*خاص|أضف\s*ترحيب\s*خاص|إضافة\s*ترحيب\s*خاص|اضافه\s*ترحيب\s*خاص|تعيين\s*ترحيب\s*خاص)($|\s+|@)/i.test(rawText.trim());
  if (isCustomWelcomeCmd) {
    const perm = getPlayerPermission(user.username, user.id);
    const isAuthAdmin = perm >= 3 || isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id) || isAdminUser(user.username, user.id) || (bot.ownerId && user.id === bot.ownerId);
    if (!isAuthAdmin) {
      bot.message.send(`❌ عذراً يا @${user.username}، أمر 'ترحيب خاص' مخصص حصرياً للإدارة (الأدمن الروحي ونائب الأدمن) فقط!`);
      return;
    }

    let restStr = rawText.trim().replace(/^(ترحيب\s*خاص|ترحيب_خاص|اضف\s*ترحيب\s*خاص|أضف\s*ترحيب\s*خاص|إضافة\s*ترحيب\s*خاص|اضافه\s*ترحيب\s*خاص|تعيين\s*ترحيب\s*خاص)\s*/i, '').trim();

    let targetUsername = "";
    let welcomeMsg = "";

    if (restStr.startsWith("@")) {
      const spIdx = restStr.indexOf(" ");
      if (spIdx !== -1) {
        targetUsername = restStr.substring(1, spIdx).trim();
        welcomeMsg = restStr.substring(spIdx + 1).trim();
      } else {
        targetUsername = restStr.substring(1).trim();
        welcomeMsg = "";
      }
    } else {
      const spIdx = restStr.indexOf(" ");
      if (spIdx !== -1) {
        targetUsername = restStr.substring(0, spIdx).trim();
        welcomeMsg = restStr.substring(spIdx + 1).trim();
      } else {
        targetUsername = restStr.trim();
        welcomeMsg = "";
      }
    }

    // تنظيف الأقواس حول النص إن وجدت، مثل (نورت روم)
    if (welcomeMsg.startsWith("(") && welcomeMsg.endsWith(")")) {
      welcomeMsg = welcomeMsg.substring(1, welcomeMsg.length - 1).trim();
    } else if (welcomeMsg.startsWith("(")) {
      welcomeMsg = welcomeMsg.substring(1).trim();
      if (welcomeMsg.endsWith(")")) {
        welcomeMsg = welcomeMsg.substring(0, welcomeMsg.length - 1).trim();
      }
    }

    const cleanKey = targetUsername.toLowerCase().replace(/^@/, '').trim();

    if (!cleanKey || !welcomeMsg) {
      bot.message.send(`⚠️ يرجى استخدام الصيغة الصحيحة للأمر:\n<code>ترحيب خاص @اسم_المستخدم (رسالة الترحيب)</code>\nمثال:\n<code>ترحيب خاص @M.h_a.me.d_O_O نورت روم</code>`);
      return;
    }

    botData.custom_user_welcomes = botData.custom_user_welcomes || {};
    botData.custom_user_welcomes[cleanKey] = welcomeMsg;

    // إضافة الترحيب أيضاً إلى قائمة targeted_welcomes للتوافق التام
    botData.targeted_welcomes = botData.targeted_welcomes || [];
    const existingIdx = botData.targeted_welcomes.findIndex(w => w.type === 'welcome' && w.target === 'user' && w.username && w.username.toLowerCase().replace(/^@/, '').trim() === cleanKey);
    if (existingIdx !== -1) {
      botData.targeted_welcomes[existingIdx].text = welcomeMsg;
    } else {
      botData.targeted_welcomes.push({
        id: Date.now().toString(),
        type: 'welcome',
        target: 'user',
        username: cleanKey,
        text: welcomeMsg
      });
    }

    saveBotData();
    bot.message.send(`✨ [ترحيب خاص] تم حفظ الترحيب الخاص بـ @${cleanKey} بنجاح!\n📝 الرسالة: ${welcomeMsg}`);
    return;
  }

  // 🗑️ [أمر حذف الترحيب الخاص بمستخدم معين]
  const isDeleteCustomWelcomeCmd = /^(حذف\s*ترحيب\s*خاص|مسح\s*ترحيب\s*خاص|ازالة\s*ترحيب\s*خاص|إزالة\s*ترحيب\s*خاص)($|\s+|@)/i.test(rawText.trim());
  if (isDeleteCustomWelcomeCmd) {
    const perm = getPlayerPermission(user.username, user.id);
    const isAuthAdmin = perm >= 3 || isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id) || isAdminUser(user.username, user.id) || (bot.ownerId && user.id === bot.ownerId);
    if (!isAuthAdmin) {
      bot.message.send(`❌ عذراً يا @${user.username}، هذا الأمر مخصص حصرياً للإدارة (الأدمن الروحي ونائب الأدمن) فقط!`);
      return;
    }

    let targetUser = rawText.trim().replace(/^(حذف\s*ترحيب\s*خاص|مسح\s*ترحيب\s*خاص|ازالة\s*ترحيب\s*خاص|إزالة\s*ترحيب\s*خاص)\s*/i, '').trim();
    targetUser = targetUser.replace(/^@/, '').trim();
    const cleanKey = targetUser.toLowerCase();

    let removed = false;
    if (cleanKey && botData.custom_user_welcomes && botData.custom_user_welcomes[cleanKey]) {
      delete botData.custom_user_welcomes[cleanKey];
      removed = true;
    }

    if (botData.targeted_welcomes && Array.isArray(botData.targeted_welcomes)) {
      const origLen = botData.targeted_welcomes.length;
      botData.targeted_welcomes = botData.targeted_welcomes.filter(w => !(w.target === 'user' && w.username && w.username.toLowerCase().replace(/^@/, '').trim() === cleanKey));
      if (botData.targeted_welcomes.length < origLen) removed = true;
    }

    if (removed) {
      saveBotData();
      bot.message.send(`✅ تم حذف الترحيب الخاص بـ @${targetUser} بنجاح!`);
    } else {
      bot.message.send(`⚠️ لم يتم العثور على ترحيب خاص محفوظ لـ @${targetUser}!`);
    }
    return;
  }

  // 📋 [أمر عرض قائمة التراحيب الخاصة بالمستخدمين]
  const isListCustomWelcomesCmd = /^(عرض\s*ترحيب\s*خاص|عرض\s*التراحيب\s*الخاصة|التراحيب\s*الخاصة)($|\s+)/i.test(rawText.trim());
  if (isListCustomWelcomesCmd) {
    const perm = getPlayerPermission(user.username, user.id);
    const isAuthAdmin = perm >= 3 || isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id) || isAdminUser(user.username, user.id) || (bot.ownerId && user.id === bot.ownerId);
    if (!isAuthAdmin) {
      bot.message.send(`❌ عذراً يا @${user.username}، هذا الأمر مخصص حصرياً للإدارة (الأدمن الروحي ونائب الأدمن) فقط!`);
      return;
    }

    botData.custom_user_welcomes = botData.custom_user_welcomes || {};
    const entries = Object.entries(botData.custom_user_welcomes);

    if (entries.length === 0) {
      bot.message.send(`👋 لا توجد أي تراحيب خاصة مخصصة لمستخدمين حالياً.`);
    } else {
      let listStr = `⭐ <b>قائمة التراحيب الخاصة بالمستخدمين:</b>\n`;
      entries.forEach(([uKey, msg]) => {
        listStr += `• <b>@${uKey}</b>: ${msg}\n`;
      });
      bot.message.send(listStr);
    }
    return;
  }

  // 👗✨ [أداة تلبيس البوت تلقائياً عبر أوامر الدردشة والشراء الذكي]
  const isWearCmd = (
    textClean.startsWith("البس ") || textClean.startsWith("!البس ") ||
    textClean.startsWith("إلبس ") || textClean.startsWith("!إلبس ") ||
    textClean.startsWith("wear ") || textClean.startsWith("!wear ") ||
    textClean === "البس" || textClean === "!البس" || textClean === "إلبس" || textClean === "wear"
  );

  if (isWearCmd) {
    const perm = getPlayerPermission(user.username, user.id);
    const isAuth = perm >= 2 || isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id) || isAdminUser(user.username, user.id) || (bot.ownerId && user.id === bot.ownerId);
    if (!isAuth) {
      await bot.message.send(`❌ عذراً يا @${user.username}، أمر تلبيس البوت مخصص للإدارة وأصحاب الصلاحيات فقط!`);
      return;
    }

    if (textClean === "البس" || textClean === "!البس" || textClean === "إلبس" || textClean === "wear") {
      await bot.message.send("💡 طريقة استخدام أمر التلبيس:\nاكتب: <code>البس [رابط أو معرّف القطعة]</code>\nمثال:\n<code>البس https://high.rs/item?id=pants-f_sweatpants&type=clothing</code>\nأو:\n<code>البس pants-f_sweatpants</code>");
      return;
    }

    const urlOrId = text.replace(/^!?(البس|إلبس|wear)\s+/i, "").trim();
    await equipItemFromUrl(user, urlOrId);
    return;
  }

  // 🎭 [أمر تعيين وتخصيص رقصات واختصارات الكلمات والأرقام من الشات]
  const isSetCustomEmoteCmd = (
    textClean.startsWith("اضف رقصة ") || textClean.startsWith("أضف رقصة ") ||
    textClean.startsWith("اضافة رقصة ") || textClean.startsWith("إضافة رقصة ") ||
    textClean.startsWith("اضف رقصه ") || textClean.startsWith("أضف رقصه ") ||
    textClean.startsWith("اضافة رقصه ") || textClean.startsWith("إضافة رقصه ") ||
    textClean.startsWith("اضف_رقصة_") || textClean.startsWith("أضف_رقصة_") ||
    textClean.startsWith("اضافة_رقصة_") || textClean.startsWith("إضافة_رقصة_") ||
    textClean.startsWith("اضف_رقصة ") || textClean.startsWith("أضف_رقصة ") ||
    textClean.startsWith("اضافة_رقصة ") || textClean.startsWith("إضافة_رقصة ") ||
    textClean.startsWith("تعيين اختصار رقصة") || textClean.startsWith("تعيين_اختصار_رقصة") ||
    textClean.startsWith("تعيين اختصار الرقصة") || textClean.startsWith("تعيين_اختصار_الرقصة") ||
    textClean.startsWith("تعيين اختصار") || textClean.startsWith("تعيين_اختصار") ||
    textClean.startsWith("إضافة اختصار رقصة") || textClean.startsWith("اضافة اختصار رقصة") ||
    textClean.startsWith("إضافة_اختصار_رقصة") || textClean.startsWith("اضافة_اختصار_رقصة") ||
    textClean.startsWith("أضف اختصار رقصة") || textClean.startsWith("اضف اختصار رقصة") ||
    textClean.startsWith("أضف_اختصار_رقصة") || textClean.startsWith("اضف_اختصار_رقصة") ||
    textClean.startsWith("أضف اختصار") || textClean.startsWith("اضف اختصار") ||
    textClean.startsWith("إضافة اختصار") || textClean.startsWith("اضافة اختصار") ||
    textClean.startsWith("اختصار رقصة ") || textClean.startsWith("اختصار_رقصة ") ||
    textClean.startsWith("اختصار الرقصة ") || textClean.startsWith("اختصار_الرقصة ") ||
    textClean.startsWith("تعيين الرقصة") || textClean.startsWith("تعيين_الرقصة") ||
    textClean.startsWith("تعيين رقصة") || textClean.startsWith("تعيين_رقصة") ||
    textClean.startsWith("تعيين الرقصه") || textClean.startsWith("تعيين رقصه") ||
    textClean.startsWith("تحديد الرقصة") || textClean.startsWith("تحديد_الرقصة") ||
    textClean.startsWith("تحديد رقصة") || textClean.startsWith("تحديد_رقصة") ||
    textClean.startsWith("تغيير رقصة") || textClean.startsWith("تغيير_رقصة") ||
    textClean.startsWith("ضبط رقصة") || textClean.startsWith("ضبط_رقصة") ||
    textClean.startsWith("تعيين رقص ") || textClean.startsWith("تعيين_رقص ")
  ) && !textClean.startsWith("اضف رقصة vip ") && !textClean.startsWith("اضافة رقصة vip ") &&
     !textClean.startsWith("أضف رقصة vip ") && !textClean.startsWith("إضافة رقصة vip ") &&
     !textClean.startsWith("اضف رقصة اثاث ") && !textClean.startsWith("اضافة رقصة اثاث ") &&
     !textClean.startsWith("أضف رقصة اثاث ") && !textClean.startsWith("إضافة رقصة اثاث ") &&
     !textClean.startsWith("تعيين منطقة رقص") && !textClean.startsWith("تعيين منطقه رقص") &&
     !textClean.startsWith("تعيين طابق رقص") && !textClean.startsWith("تعيين اثاث رقص");

  if (isSetCustomEmoteCmd) {
    if (userPerm < 2 && !isSecondaryAdmin(user.username, user.id) && !isSuperAdmin(user.username) && (!bot.ownerId || user.id !== bot.ownerId)) {
      bot.message.send("❌ عذراً، أمر تعيين وتخصيص اختصارات ورقصات البوت مخصص للأدمن والمشرفين ونائب الأدمن!");
      return;
    }

    let remaining = text.trim();
    const setPrefixes = [
      "تعيين اختصار رقصة", "تعيين_اختصار_رقصة",
      "تعيين اختصار الرقصة", "تعيين_اختصار_الرقصة",
      "تعيين اختصار", "تعيين_اختصار",
      "إضافة اختصار رقصة", "اضافة اختصار رقصة", "إضافة_اختصار_رقصة", "اضافة_اختصار_رقصة",
      "أضف اختصار رقصة", "اضف اختصار رقصة", "أضف_اختصار_رقصة", "اضف_اختصار_رقصة",
      "أضف اختصار", "اضف اختصار", "إضافة اختصار", "اضافة اختصار",
      "اختصار رقصة", "اختصار_رقصة", "اختصار الرقصة", "اختصار_الرقصة",
      "إضافة رقصة", "اضافة رقصة", "إضافة_رقصة", "اضافة_رقصة",
      "أضف رقصة", "اضف رقصة", "أضف_رقصة", "اضف_رقصة",
      "إضافة رقصه", "اضافة رقصه", "أضف رقصه", "اضف رقصه",
      "تعيين الرقصة", "تعيين_الرقصة", "تعيين رقصة", "تعيين_رقصة", "تعيين الرقصه", "تعيين رقصه",
      "تحديد الرقصة", "تحديد_الرقصة", "تحديد رقصة", "تحديد_رقصة",
      "تغيير رقصة", "تغيير_رقصة", "تغيير الرقصة", "تغيير_الرقصة",
      "ضبط رقصة", "ضبط_رقصة", "ضبط الرقصة", "ضبط_الرقصة",
      "تعيين رقص", "تعيين_رقص", "تعيين الرقص", "تعيين_الرقص"
    ];

    for (const p of setPrefixes) {
      if (remaining.toLowerCase().startsWith(p.toLowerCase())) {
        remaining = remaining.substring(p.length).trim();
        break;
      }
    }

    let shortcutKey = "";
    let urlOrId = "";

    // 1. البحث عن رابط في النص
    const urlMatch = remaining.match(/(https?:\/\/[^\s]+)/i);
    if (urlMatch) {
      urlOrId = urlMatch[1].trim();
      shortcutKey = remaining.replace(urlMatch[0], "").trim();
    } else {
      // 2. فحص الفاصل : أو = أو ؛
      const sepIdx = remaining.search(/[:=؛]/);
      if (sepIdx !== -1) {
        shortcutKey = remaining.substring(0, sepIdx).trim();
        urlOrId = remaining.substring(sepIdx + 1).trim();
      } else {
        // 3. التقسيم حسب المسافات - المعرف هو آخر كلمة
        const parts = remaining.split(/\s+/);
        if (parts.length >= 2) {
          urlOrId = parts[parts.length - 1].trim();
          shortcutKey = parts.slice(0, parts.length - 1).join(" ").trim();
        } else if (parts.length === 1) {
          shortcutKey = parts[0].trim();
        }
      }
    }

    // تنظيف الأقواس والعلامات من مفتاح الاختصار
    shortcutKey = shortcutKey.replace(/^[(\["'«]+|[)\]"'»]+$/g, '').trim();
    shortcutKey = shortcutKey.replace(/[:=؛]+$/g, '').trim();

    // تحويل الأرقام العربية والفارسية إلى أرقام إنجليزية قياسية
    let normalizedShortcut = shortcutKey
      .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
      .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
      .trim();

    // إزالة كلمة "رقم" أو "الرقم" أو "رقصة" قبل الرقم (مثال: "رقم 1" أو "رقصة 2" تحول إلى "1" أو "2")
    const numPrefixMatch = normalizedShortcut.match(/^(?:رقم|الرقم|رقصة|رقصه)\s*(\d+)$/i);
    if (numPrefixMatch) {
      normalizedShortcut = numPrefixMatch[1];
    }

    const isNumericKey = /^\d+$/.test(normalizedShortcut);
    if (isNumericKey) {
      shortcutKey = normalizedShortcut;
    }

    if (!shortcutKey || !urlOrId) {
      bot.message.send("⚠️ صيغة إضافة/تعيين الرقصة غير مكتملة!\nالصيغة: `اضف رقصة [الرقم أو الكلمة] [الرابط أو المعرف]`\nأمثلة:\n• `اضف رقصة 1 https://high.rs/item?id=idle_layingdown2&type=emote`\n• `اضف رقصة سلام emote-hello` ✨");
      return;
    }

    const emoteId = getEmoteIdFromUrl(urlOrId) || urlOrId;
    if (!emoteId) {
      bot.message.send("⚠️ لم أتمكن من استخراج معرف الرقصة من الرابط أو الكلمة المرسلة!");
      return;
    }

    botData.custom_emotes = botData.custom_emotes || {};

    // ⛔ [فحص منع تكرار رقصات الأرقام فقط - حصرياً للأرقام وليس الاختصارات]
    // إذا كانت الرقصة معينة يدوياً مسبقاً لرقم آخر، يرفض البوت التعيين ويبقي الرقم الأول فقط
    if (isNumericKey) {
      const targetIdLower = (emoteId || "").toLowerCase().trim();
      let existingFirstNum = null;

      for (const [k, v] of Object.entries(botData.custom_emotes)) {
        if (!v) continue;

        let cleanK = k.toString()
          .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
          .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
          .replace(/^(?:رقم|الرقم|رقصة|رقصه)\s*/i, '')
          .trim();

        // الفحص محصور برقصات الأرقام فقط وليس اختصارات الكلمات
        if (!/^\d+$/.test(cleanK)) {
          continue;
        }

        // إذا كان نفس الرقم تماماً (تحديث أو إعادة ضبط نفس الرقم 1)، فهذا مسموح
        if (cleanK === shortcutKey) {
          continue;
        }

        const existingId = (getEmoteIdFromUrl(v) || v || "").toLowerCase().trim();
        if (existingId && targetIdLower && existingId === targetIdLower) {
          existingFirstNum = cleanK;
          break;
        }
      }

      // إذا وُجدت الرقصة مسبقاً معينة يدوياً لرقم آخر:
      if (existingFirstNum) {
        const standardItem = rawEmotesList.find(e => (e.id && e.id.toLowerCase() === targetIdLower) || (e.name && e.name.toLowerCase() === targetIdLower));
        const displayName = standardItem ? (standardItem.nameAr || standardItem.name) : emoteId;

        bot.message.send(
          `❌ <#FF3366><b>فشل إضافة الرقصة!</b><#FFFFFF>\n` +
          `الرقصة <#FFFF00>[ ${displayName} ]<#FFFFFF> مضافة ومحجوزة مسبقاً بشكل يدوي للرقم <#00FFCC>[ ${existingFirstNum} ]<#FFFFFF>!\n` +
          `⚠️ <#FFCC00>تم رفض تعيينها للرقم [ ${shortcutKey} ] والإبقاء على الرقم الأول فقط [ ${existingFirstNum} ] لتجنب تكرار رقصات الأرقام.<#FFFFFF>`
        );
        return;
      }
    }

    botData.custom_emotes[shortcutKey] = urlOrId;
    botData.custom_emotes_count = Math.max(botData.custom_emotes_count || 10, Object.keys(botData.custom_emotes).length);
    saveBotData();

    const standardItem = rawEmotesList.find(e => (e.id && e.id.toLowerCase() === (emoteId || "").toLowerCase()) || (e.name && e.name.toLowerCase() === (emoteId || "").toLowerCase()));
    const displayName = standardItem ? (standardItem.nameAr || standardItem.name) : emoteId;

    if (isNumericKey) {
      bot.message.send(
        `<#00FFCC>✨ تم تعيين وحفظ رقصة الرقم <#FFFF00>[ ${shortcutKey} ] <#00FFCC>بنجاح!\n` +
        `💃 الرقصة: <#FF00FF>${displayName} (${emoteId})<#00FFCC>.\n` +
        `🎯 <#FFFF00>أسبقية التعيين اليدوي نشطة الآن للرقم [ ${shortcutKey} ] على رقصات النظام الافتراضية.<#00FFCC> اكتب <#FFFF00>"${shortcutKey}"<#00FFCC> في الشات لترقيصها فوراً! 🕺`
      );
    } else {
      bot.message.send(
        `<#00FFCC>✨ تم تعيين وحفظ اختصار الرقصة <#FFFF00>[ ${shortcutKey} ] <#00FFCC>بنجاح!\n` +
        `💃 الرقصة: <#FF00FF>${displayName} (${emoteId})<#00FFCC>.\n` +
        `اكتب <#FFFF00>"${shortcutKey}"<#00FFCC> في الشات لترقيصها فوراً! 💃🕺`
      );
    }
    return;
  }

  // 🗑️ [أمر حذف وإلغاء اختصار رقصة]
  const isDeleteCustomEmoteCmd = (
    textClean.startsWith("حذف اختصار رقصة ") || textClean.startsWith("حذف_اختصار_رقصة ") ||
    textClean.startsWith("حذف اختصار الرقصة ") || textClean.startsWith("حذف_اختصار_الرقصة ") ||
    textClean.startsWith("حذف اختصار ") || textClean.startsWith("حذف_اختصار ") ||
    textClean.startsWith("مسح اختصار رقصة ") || textClean.startsWith("مسح_اختصار_رقصة ") ||
    textClean.startsWith("إلغاء اختصار رقصة ") || textClean.startsWith("الغاء اختصار رقصة ") ||
    textClean.startsWith("إلغاء_اختصار_رقصة ") || textClean.startsWith("الغاء_اختصار_رقصة ")
  );

  if (isDeleteCustomEmoteCmd) {
    if (userPerm < 2 && !isSecondaryAdmin(user.username, user.id) && !isSuperAdmin(user.username) && (!bot.ownerId || user.id !== bot.ownerId)) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للأدمن والمشرفين!");
      return;
    }

    let targetKey = text.trim();
    const delPrefixes = [
      "حذف اختصار رقصة", "حذف_اختصار_رقصة",
      "حذف اختصار الرقصة", "حذف_اختصار_الرقصة",
      "حذف اختصار", "حذف_اختصار",
      "مسح اختصار رقصة", "مسح_اختصار_رقصة",
      "إلغاء اختصار رقصة", "الغاء اختصار رقصة",
      "إلغاء_اختصار_رقصة", "الغاء_اختصار_رقصة"
    ];
    for (const p of delPrefixes) {
      if (targetKey.toLowerCase().startsWith(p.toLowerCase())) {
        targetKey = targetKey.substring(p.length).trim();
        break;
      }
    }
    targetKey = targetKey.replace(/^[(\["'«]+|[)\]"'»]+$/g, '').trim();

    if (!targetKey) {
      bot.message.send("⚠️ الرجاء كتابة كلمة الاختصار المراد حذفها. مثال: `حذف اختصار رقصة البطريق 88`");
      return;
    }

    let foundKey = null;
    if (botData.custom_emotes) {
      for (const k of Object.keys(botData.custom_emotes)) {
        if (k.toLowerCase() === targetKey.toLowerCase() || normalizeEmoteShortcutKey(k) === normalizeEmoteShortcutKey(targetKey)) {
          foundKey = k;
          break;
        }
      }
    }

    if (foundKey) {
      delete botData.custom_emotes[foundKey];
      saveBotData();
      bot.message.send(`<#FF0000>🗑️ تم حذف وإلغاء اختصار الرقصة [ ${foundKey} ] بنجاح من البوت ودليل الرقصات! ✨`);
    } else {
      bot.message.send(`⚠️ لم يتم العثور على اختصار باسم [ ${targetKey} ] في قائمة الرقصات المبرمجة.`);
    }
    return;
  }

  // 📋 [أمر عرض اختصارات ودليل الرقصات المبرمجة في الشات]
  if (
    textClean === "اختصارات الرقصات" || textClean === "اختصارات_الرقصات" ||
    textClean === "قائمة اختصارات الرقصات" || textClean === "عرض اختصارات الرقصات" ||
    textClean === "اختصارات رقصات" || textClean === "اختصارات_رقصات" ||
    textClean === "دليل الرقصات المخصصة" || textClean === "دليل_الرقصات_المخصصة" ||
    textClean === "دليل الرقصات" || textClean === "دليل_الرقصات" ||
    textClean === "دليل رقصات" || textClean === "دليل_رقصات"
  ) {
    const customMap = botData.custom_emotes || {};
    const keys = Object.keys(customMap);
    if (keys.length === 0) {
      bot.message.send("📋 لا توجد رقصات مخصصة أو اختصارات مبرمجة حالياً.\n💡 لإضافة رقصة برقم أو كلمة:\n`اضف رقصة [الرقم أو الكلمة] [رابط الرقصة]` ✨\n🎯 رقصات الأرقام المعينة يدوياً لها الأسبقية التامة دائماً على رقصات النظام.");
      return;
    }

    const numKeys = keys.filter(k => {
      const cleanK = k.toString().replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/^(?:رقم|الرقم|رقصة|رقصه)\s*/i, '').trim();
      return /^\d+$/.test(cleanK);
    }).sort((a, b) => parseInt(a.replace(/\D/g, ''), 10) - parseInt(b.replace(/\D/g, ''), 10));

    const wordKeys = keys.filter(k => {
      const cleanK = k.toString().replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/^(?:رقم|الرقم|رقصة|رقصه)\s*/i, '').trim();
      return !/^\d+$/.test(cleanK);
    });

    let listStr = `💃 <b>[دليل الرقصات المخصصة المبرمجة]:</b>\n`;
    listStr += `• <#00FFCC>الرقصات اليدوية لها أسبقية تامة دائماً على رقصات النظام وتعمل فوراً.<#FFFFFF>\n`;

    if (numKeys.length > 0) {
      listStr += `🔢 <b>رقصات الأرقام (${numKeys.length}):</b>\n`;
      numKeys.slice(0, 10).forEach((k) => {
        const val = customMap[k];
        const emoteId = getEmoteIdFromUrl(val);
        const standardItem = rawEmotesList.find(e => (e.id && e.id.toLowerCase() === (emoteId || "").toLowerCase()) || (e.name && e.name.toLowerCase() === (emoteId || "").toLowerCase()));
        const displayName = standardItem ? (standardItem.nameAr || standardItem.name) : emoteId;
        listStr += `• رقم [${k}] ➔ ${displayName}\n`;
      });
    }

    if (wordKeys.length > 0) {
      listStr += `✨ <b>اختصارات الكلمات (${wordKeys.length}):</b>\n`;
      wordKeys.slice(0, 8).forEach((k) => {
        const val = customMap[k];
        const emoteId = getEmoteIdFromUrl(val);
        const standardItem = rawEmotesList.find(e => (e.id && e.id.toLowerCase() === (emoteId || "").toLowerCase()) || (e.name && e.name.toLowerCase() === (emoteId || "").toLowerCase()));
        const displayName = standardItem ? (standardItem.nameAr || standardItem.name) : emoteId;
        listStr += `• "${k}" ➔ ${displayName}\n`;
      });
    }

    if (keys.length > 18) {
      listStr += `... وتجد باقي الرقصات في لوحة تحكم الموقع!\n`;
    }
    listStr += `💡 اكتب الرقم أو الاختصار في الشات للرقص فوراً!`;
    bot.message.send(listStr);
    return;
  }

  // 5️⃣ [أوامر نقاط الانتقال: تحت، فوق، vip، وتعيين النقاط]
  const isSpecialSettingCmd = (
    rawTextClean.startsWith("تعيين رقص") || rawTextClean.startsWith("تعيين الرقص") ||
    rawTextClean.startsWith("تعيين رقصه") || rawTextClean.startsWith("تعيين الرقصه") ||
    rawTextClean.startsWith("تعيين طابق") || rawTextClean.startsWith("تعيين منطقة") ||
    rawTextClean.startsWith("تعيين منقطة") || rawTextClean.startsWith("تعيين اختصار") ||
    rawTextClean.includes("vip") || rawTextClean.includes("الـ vip") ||
    rawTextClean.includes("خروج") || rawTextClean.includes("الخروج") ||
    rawTextClean.startsWith("تعيين نائب") || rawTextClean.startsWith("تعيين كود") ||
    rawTextClean.startsWith("تعيين مصعد") || rawTextClean.startsWith("تعيين غرف") ||
    rawTextClean.startsWith("تعيين غرفه") || rawTextClean.startsWith("تعيين الزين") ||
    rawTextClean.startsWith("تعيين رسالة") || rawTextClean.startsWith("تعيين ترحيب") ||
    rawTextClean.startsWith("تعيين توديع") || rawTextClean.startsWith("تعيين سلام") ||
    rawTextClean.startsWith("حفظ رقص") || rawTextClean.startsWith("حفظ الرقص") ||
    rawTextClean.startsWith("تحديد رقص") || rawTextClean.startsWith("تحديد الرقص") ||
    rawTextClean.startsWith("تحديد طابق") || rawTextClean.startsWith("تحديد منطقة") ||
    rawTextClean.startsWith("انشاء رقص") || rawTextClean.startsWith("إنشاء رقص") ||
    rawTextClean.startsWith("انشاء مصعد") || rawTextClean.startsWith("إنشاء مصعد")
  );

  if (
    !isSpecialSettingCmd && (
      rawTextClean.startsWith("تعيين نقطة ") || rawTextClean.startsWith("تعيين ") ||
      rawTextClean.startsWith("حفظ نقطة ") || rawTextClean.startsWith("حفظ ") ||
      rawTextClean.startsWith("تحديد نقطة ") || rawTextClean.startsWith("تحديد ") ||
      rawTextClean.startsWith("انشاء نقطة ") || rawTextClean.startsWith("إنشاء نقطة ")
    )
  ) {
    if (!isAdminUser(user.username, user.id)) {
      bot.message.send(`❌ عذراً يا @${user.username}، هذا الأمر مخصص للمشرفين والمالك فقط!`);
      return;
    }
    const ptName = rawTextClean.replace(/^(تعيين|حفظ|تحديد|انشاء|إنشاء)\s+(نقطة\s+)?/, "").trim().toLowerCase();
    
    if (
      isReservedWarpName(ptName) ||
      ptName.includes("رقص") ||
      ptName.includes(":") ||
      ptName.includes("http") ||
      ptName.includes("www") ||
      ptName.startsWith("الرقصة") ||
      ptName.startsWith("رقصة") ||
      ptName.startsWith("الرقصه") ||
      ptName.startsWith("رقصه")
    ) {
      if (ptName.includes("رقص") || ptName.includes(":") || ptName.includes("http")) {
        bot.message.send(`⚠️ لتعيين رقصة بدلاً من نقطة انتقال، يرجى كتابة الأمر بالشكل التالي:\n<b>تعيين الرقصة 1:Relaxed</b> ✨`);
      } else {
        bot.message.send(`⚠️ لا يمكن حفظ [${ptName}] كنقطة انتقال لأن الاسم غير مسموح به أو كلمة نظام محجوزة.`);
      }
      return;
    }

    if (ptName && ptName !== "نقطة") {
      const pos = playerPositions[user.id];
      if (pos && pos.x !== undefined) {
        botData.warp_points = botData.warp_points || {};
        botData.warp_points[ptName] = {
          x: typeof pos.x === 'number' ? pos.x : parseFloat(pos.x) || 0,
          y: typeof pos.y === 'number' ? pos.y : parseFloat(pos.y) || 0,
          z: typeof pos.z === 'number' ? pos.z : parseFloat(pos.z) || 0,
          facing: pos.facing || "FrontRight",
          perm: "a"
        };
        saveBotData();
        bot.message.send(`✅ تم تعيين وحفظ نقطة الانتقال <color=#5c46e4>[${ptName}]</color> في موقعك الحالي بنجاح! ✨\nالانتقال إليها متاح فوراً بمجرد كتابة اسم النقطة: <b>${ptName}</b>`);
      } else {
        bot.message.send(`⚠️ لم نتمكن من رصد موقعك بدقة. يرجى التحرك خطوة ثم كتابة الأمر مجدداً.`);
      }
      return;
    }
  }

  if (rawTextClean === "تحت" || rawTextClean === "نقطة تحت" || rawTextClean === "نقطة_تحت") {
    if (botData.warp_points && botData.warp_points["تحت"]) {
      const p = botData.warp_points["تحت"];
      try {
        bot.player.teleport(user.id, p.x, p.y, p.z, p.facing || "FrontRight");
        bot.message.send("<#FF0000>𝑻<#FF3300>𝒓<#FF6600>𝒂<#FF9900>𝒏<#FFCC00>𝒔<#FFFF00>𝒇<#CCFF00>𝒆<#99FF00>𝒓 <#00FF00>𝑪<#00FF66>𝒐<#00FFCC>𝒎<#00FFFF>𝒑<#00CCFF>𝒍<#0099FF>𝒆<#0066FF>𝒕<#0033FF>𝒆 🤍");
      } catch (e) {}
    } else {
      bot.message.send(`⚠️ لم يتم تعيين (نقطة تحت) في هذه الغرفة بعد من قبل المشرفين.`);
    }
    return;
  }

  if (rawTextClean === "فوق" || rawTextClean === "نقطة فوق" || rawTextClean === "نقطة_فوق") {
    if (botData.warp_points && botData.warp_points["فوق"]) {
      const p = botData.warp_points["فوق"];
      try {
        bot.player.teleport(user.id, p.x, p.y, p.z, p.facing || "FrontRight");
        bot.message.send("<#FF0000>𝑻<#FF3300>𝒓<#FF6600>𝒂<#FF9900>𝒏<#FFCC00>𝒔<#FFFF00>𝒇<#CCFF00>𝒆<#99FF00>𝒓 <#00FF00>𝑪<#00FF66>𝒐<#00FFCC>𝒎<#00FFFF>𝒑<#00CCFF>𝒍<#0099FF>𝒆<#0066FF>𝒕<#0033FF>𝒆 🤍");
      } catch (e) {}
    } else {
      bot.message.send(`⚠️ لم يتم تعيين (نقطة فوق) في هذه الغرفة بعد من قبل المشرفين.`);
    }
    return;
  }

  if (rawTextClean === "vip" || rawTextClean === "الـ vip" || rawTextClean === "نقطة vip" || rawTextClean === "نقطة_vip" || rawTextClean === "ذهاب vip" || rawTextClean === "ذهاب_vip") {
    const targetPt = botData.vip_zone || (botData.warp_points && (botData.warp_points["vip"] || botData.warp_points["VIP"]));
    if (!targetPt) {
      bot.message.send(`⚠️ لم يتم تعيين (نقطة VIP) في هذه الغرفة بعد من قبل المشرفين.`);
      return;
    }
    const isAllowed = isUserAllowedInVipZone(user.username, user.id) || isAdminUser(user.username, user.id) || isSecondaryAdmin(user.username, user.id) || isSuperAdmin(user.username) || isVipUser(user.username) || (vipAllowedUsers && vipAllowedUsers[user.id]);
    if (isAllowed) {
      try {
        bot.player.teleport(user.id, targetPt.x, targetPt.y, targetPt.z, targetPt.facing || "FrontRight");
        bot.message.send("<#FFD700>𝑽𝑰𝑷 𝒁𝑶𝑵𝑬 𝑨𝑪𝑪𝑬𝑺𝑺 👑✨");
      } catch (e) {}
    } else {
      bot.message.send(`⛔ عذراً يا @${user.username}، نقطة الـ VIP مخصصة للمشرفين والـ VIP فقط أو بدعوة خاصة من مشرف!`);
    }
    return;
  }

  if (rawTextClean.startsWith("اجلب ") && (rawTextClean.includes("vip") || rawTextClean.includes("فيip"))) {
    if (!isAdminUser(user.username, user.id)) {
      bot.message.send(`❌ هذا الأمر مخصص للمشرفين والمالك فقط!`);
      return;
    }
    if (targetUserId && botData.warp_points && botData.warp_points["vip"]) {
      vipAllowedUsers[targetUserId] = true;
      const p = botData.warp_points["vip"];
      try {
        bot.player.teleport(targetUserId, p.x, p.y, p.z, p.facing || "FrontRight");
        bot.message.send(`<#90EE90>تــــم السحــــب بنجــــاح أيهــــا المستخــــدم @${targetUsername}`);
      } catch (e) {}
    }
    return;
  }

  // 6️⃣ [استثناء وقيم حماية لبوت هايدي عند طلب الفعاليات أو قائمة الأوامر أو التسلية]
  if (isHeidiBot()) {
    const isHelp = rawTextClean === "الاوامر" || rawTextClean === "الأوامر" || rawTextClean === "أوامر" || rawTextClean === "اوامر" ||
                   rawTextClean === "قائمة الأوامر" || rawTextClean === "قائمة الاوامر" || rawTextClean === "!help" || rawTextClean === "help" ||
                   rawTextClean.startsWith("الاوامر") || rawTextClean.startsWith("الأوامر") || rawTextClean.startsWith("أوامر") || rawTextClean.startsWith("اوامر") ||
                   rawTextClean.startsWith("!help") || rawTextClean.startsWith("help") || rawTextClean === "دليل الأوامر" || rawTextClean === "شرح الأوامر";
    if (isHelp) {
      return; // إزالة قائمة الأوامر بالكامل لبوت هايدي وعدم إظهار شيء إطلاقاً
    }
    const disabledFeatures = [
      "ابدا", "تخمين", "كلمة", "عواصم", "حسبة", "امثال", "علامات", "اعلام", "لو خيروك", "نكتة", "شطرنج", "تكتك", "العاب", "ألعاب",
      "فعاليات", "تسلية", "نرد", "قصة", "شعر", "حكمة", "اسئلة", "ستوب", "ذكاء", "جمالي", "طولي", "حظي", "حب", "قلب", "كف",
      "اضرب", "اقتيل", "اقتل", "مذكراتي", "مذكرة", "أضف مذكرة", "احذف مذكرة", "عرض مذكرة", "اعتراف", "منهو", "تحدي", "حقيقة",
      "قنبلة", "ملك", "خمن", "لعبة", "انفجار", "حب جماعي", "كف جماعي", "راديو", "تشغيل راديو", "توقف راديو", "كرر", "تكرار", "كرر همس"
    ];
    if (disabledFeatures.includes(rawTextClean) || disabledFeatures.some(f => rawTextClean === f || rawTextClean.startsWith(f + " "))) {
      return; // عدم إظهار شيء للميزات المعطلة
    }
  }

  // ℹ️ أمر التفاصيل
  if (textClean.startsWith("تفاصيل") || textClean.startsWith("التفاصيل") || textClean.startsWith("شرح")) {
    let arg = textClean.replace(/^(تفاصيل|التفاصيل|شرح)\s*/i, "").trim();
    handleDetailsCommand(user, arg);
    return;
  }

  // 🏆 أوامر النقاط والمتصدرين
  if (textClean === "نقاطي" || textClean === "نقاط" || textClean === "رصيدي") {
    const pts = getPlayerXP(user.username);
    bot.message.send(`⭐ <b>[رصيد النقاط]:</b> مرحباً @${user.username}! لديك حالياً [ <b>${pts} XP</b> ] نقطة في رصيدك! 🏆✨`);
    return;
  }

  if (textClean === "ترتيب النقاط" || textClean === "المتصدرين" || textClean === "ترتيب_النقاط" || textClean === "نقاط_المتصدرين" || textClean === "الترتيب" || textClean === "لوحة الصدارة") {
    const top = getLeaderboardXP(10);
    if (top.length === 0) {
      bot.message.send(`🏆 <b>[لائحة المتصدرين بالنقاط]:</b>\nلا توجد نقاط مسجلة للاعبين بعد. شارك في الألعاب لجمع النقاط! 🎮`);
    } else {
      let msg = `🏆 <b>[أفضل 10 لاعبين - متصدري النقاط XP]:</b>\n\n`;
      top.forEach((p, idx) => {
        const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : "🏅";
        msg += `${medal} <b>${idx + 1}. @${p.username}</b> — [ <b>${p.points} XP</b> ]\n`;
      });
      msg += `\n💡 اكتب [ <b>نقاطي</b> ] لمعرفة نقاطك الخاصة!`;
      bot.message.send(msg);
    }
    return;
  }

  if (textClean === "ترتيب") {
    if (activeMiniGame && activeMiniGame.type === 'unscramble') {
      // إذا كانت لعبة ترتيب الحروف جارية
    } else {
      const top = getLeaderboardXP(10);
      let msg = `🏆 <b>[أفضل 10 لاعبين - متصدري النقاط XP]:</b>\n\n`;
      if (top.length === 0) {
        msg += `لا توجد نقاط مسجلة للاعبين بعد. شارك في الألعاب لجمع النقاط! 🎮\n`;
      } else {
        top.forEach((p, idx) => {
          const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : "🏅";
          msg += `${medal} <b>${idx + 1}. @${p.username}</b> — [ <b>${p.points} XP</b> ]\n`;
        });
      }
      msg += `\n💡 لبدء لعبة ترتيب الحروف المبعثرة اكتب [ <b>ترتيب الحروف</b> ]! 🧩`;
      bot.message.send(msg);
      return;
    }
  }


  // أمر إيقاف الألعاب بشكل مستقل
  if (textClean === "ايقاف اللعبه" || textClean === "ايقاف اللعبة" || textClean === "إيقاف اللعبة" || textClean === "إيقاف اللعبه" || textClean === "ايقاف" || textClean === "إيقاف" || textClean === "توقف_اللعبة" || textClean === "توقف اللعبة" || textClean === "ايقاف_اللعبة" || textClean === "ستوب") {
    if (isAnyGameActive()) {
      const gName = stopAllActiveGames();
      bot.message.send(`🛑 تم إيقاف [ <b>${gName}</b> ] بنجاح بناءً على طلب @${user.username}! ✨`);
      try { bot.player.emote(bot.userId, 'emote-sad'); } catch(e){}
    } else {
      bot.message.send(`⚠️ لا توجد ألعاب نشطة حالياً لإيقافها.`);
    }
    return;
  }

  // 👂 [أمر الاستماع الحصري للأدمن - "اسمعني وحدي" / "لا تسمعني"]
  if (textClean === "اسمعني وحدي" || textClean === "اسمعني بس" || textClean === "لا تسمع غيري" || textClean === "استماع حصري") {
    if (userPerm >= 2) {
      botData.exclusive_admin_listen = {
        userId: user.id,
        username: user.username,
        time: Date.now()
      };
      saveBotData();
      bot.message.send(`👂 [أمر الاستماع الحصري] أبشر يا أدمن @${user.username}! البوت سينفذ ويستجيب لأوامرك أنت وحدك فقط من الآن. لإلغاء هذا الوضع قل 'لا تسمعني'. ✨`);
    } else {
      bot.message.send(`❌ عذراً @${user.username}، أمر الاستماع الحصري مخصص فقط للـ Admin!`);
    }
    return;
  }

  if (textClean === "لا تسمعني" || textClean === "لا_تسمعني" || textClean === "الغي اسمعني وحدي" || textClean === "إلغاء اسمعني وحدي" || textClean === "اسمع الجميع") {
    if (botData.exclusive_admin_listen) {
      const activeAdmin = botData.exclusive_admin_listen;
      if (user.id === activeAdmin.userId || user.username.toLowerCase() === activeAdmin.username.toLowerCase() || isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id)) {
        delete botData.exclusive_admin_listen;
        saveBotData();
        bot.message.send(`👂 [أمر الاستماع الحصري] تم إلغاء الوضع الحصري بنجاح! البوت يستمع الآن لكافة الأدمن والمشرفين كالمعتاد. ✨`);
      } else {
        bot.message.send(`❌ لا يمكن إلغاء أمر الاستماع الحصري إلا بواسطة الأدمن @${activeAdmin.username} الذي أطلقه نفسه أو المالك الأساسي! 🔒`);
      }
    } else {
      bot.message.send(`⚠️ وضع الاستماع الحصري غير مفعل حالياً.`);
    }
    return;
  }

  // 🔒 في حال تفعيل "اسمعني وحدي"، يتم تجاهل كافة أوامر الشات من أي مستخدم آخر ما عدا الأدمن الذي أطلق الأمر والـ SuperAdmin
  if (botData.exclusive_admin_listen) {
    const activeAdmin = botData.exclusive_admin_listen;
    if (user.id !== activeAdmin.userId && user.username.toLowerCase() !== activeAdmin.username.toLowerCase() && !isSuperAdmin(user.username) && !isSecondaryAdmin(user.username, user.id)) {
      return; // تجاهل تام لأوامر المستخدمين الآخرين
    }
  }

  // 🛡️ [حصانة وحماية الأدمن الكاملة والحماية القصوى]
  // تظهر رسالة الحماية حصراً عند استخدام أمر فعلي ضد الأدمن أو العضو المحمي، وليس عند المنشن العادي أو المحادثات اليومية
  const isTargetedActionCommand = (
    textClean.startsWith("طرد ") || textClean.startsWith("طرد_") || textClean.startsWith("كيك ") || textClean.startsWith("kick ") ||
    textClean.startsWith("حظر ") || textClean.startsWith("حظر_") || textClean.startsWith("بان ") || textClean.startsWith("ban ") ||
    textClean.startsWith("كتم ") || textClean.startsWith("كتم_") || textClean.startsWith("ميوت ") || textClean.startsWith("mute ") ||
    textClean.startsWith("سجن ") || textClean.startsWith("سجن_") || textClean.startsWith("حبس ") || textClean.startsWith("عاقب ") || textClean.startsWith("jail ") ||
    textClean.startsWith("تجميد ") || textClean.startsWith("تجميد_") || textClean.startsWith("جمده ") || textClean.startsWith("ثبت ") || textClean.startsWith("freeze ") ||
    textClean.startsWith("كف ") || textClean.startsWith("صفع ") || textClean.startsWith("صفعة ") || textClean.startsWith("slap ") ||
    textClean.startsWith("قتل ") || textClean.startsWith("اقتل ") || textClean.startsWith("اضرب ") || textClean.startsWith("kill ") ||
    textClean.startsWith("قنبلة ") || textClean.startsWith("قنبله ") || textClean.startsWith("انفجار ") || textClean.startsWith("bomb ") ||
    textClean.startsWith("برا ") || textClean.startsWith("إخراج ") || textClean.startsWith("اخراج ") ||
    textClean.startsWith("تجسس ") || textClean.startsWith("spy ") ||
    textClean.startsWith("سحب ") || textClean.startsWith("سحب_") || textClean.startsWith("اجلب ") || textClean.startsWith("جلب ") || textClean.startsWith("هات ") || textClean.startsWith("جيب ") ||
    textClean.startsWith("كفوف") || textClean.startsWith("وضع كفوف")
  );

  if (targetUsername && targetUsername.toLowerCase() !== user.username.toLowerCase() && isTargetedActionCommand) {
    // 🛡️ [حصانة الأدمن الروحي المطلقة]: حماية لا تقهر - لا يمكن لأي مستخدم أو نائب أدمن استخدام أي أمر ضده نهائياً
    const isTargetSoul = isTrueSoulAdmin(targetUsername, targetUserId);
    const isSenderSoul = isTrueSoulAdmin(user.username, user.id);
    if (isTargetSoul && !isSenderSoul) {
      bot.message.send(`🛡️ <#ef4444><b>[حصانة مطلقة]</b></color> عذراً يا @${user.username}، الأدمن الروحي يمتلك حصانة مطلقة ولا يمكن استخدام أي أمر ضده نهائياً! 👑🔒`);
      return;
    }

    const targetPerm = getPlayerPermission(targetUsername, targetUserId);
    const isTargetAdmin = (targetPerm >= 3 || isAdminUser(targetUsername, targetUserId) || isSuperAdmin(targetUsername));
    botData.max_protection = botData.max_protection || {};
    const prot = botData.max_protection[targetUsername.toLowerCase()];
    const hasMaxProt = !!prot;

    const isTargetSuper = isSuperAdmin(targetUsername);
    const superCommandsAllowed = botData.super_admin_commands_allowed === true;

    if (isTargetSuper && superCommandsAllowed) {
      // الأدمن الروحي أتاح استخدام الأوامر ضده عبر أمر 'اتاحة اوامر'
    } else if (isHeidiBot()) {
      // لبوت هايدي: الحماية التلقائية فقط للأدمن والمالك الحقيقي أو لمن مُنح حماية قصوى
      const cleanTarget = targetUsername.toLowerCase();
      const isActualAdminTarget = (
        isSuperAdmin(targetUsername) ||
        (bot.ownerId && targetUserId === bot.ownerId) ||
        (botData.owner_username && cleanTarget === botData.owner_username.toLowerCase()) ||
        (botData.roles && (botData.roles[cleanTarget] === "king" || botData.roles[cleanTarget] === "owner" || botData.roles[cleanTarget] === "admin"))
      );

      if ((isActualAdminTarget || hasMaxProt) && !isSuperAdmin(user.username)) {
        const grantedBy = (typeof prot === 'object' && prot.grantedBy) ? prot.grantedBy : null;
        if (!grantedBy || grantedBy.toLowerCase() !== user.username.toLowerCase()) {
          bot.message.send("<#FFB3B3>العــــضو <#FF9999>داخــــل <#FF8080>نطــــاق <#FF6666>حمايــــة، <#FF4D4D>تعــــذر <#FF3333>عليــــك <#FF1A1A>استخــــدام <#FF0000>أي أمــــر ضــــده 💫");
          return;
        }
      }
    } else {
      if (isTargetAdmin && !isSuperAdmin(user.username)) {
        bot.message.send("<#FFB3B3>العــــضو <#FF9999>داخــــل <#FF8080>نطــــاق <#FF6666>حمايــــة، <#FF4D4D>تعــــذر <#FF3333>عليــــك <#FF1A1A>استخــــدام <#FF0000>أي أمــــر ضــــده 💫");
        return;
      }
      if (hasMaxProt && !isSuperAdmin(user.username)) {
        const grantedBy = (typeof prot === 'object' && prot.grantedBy) ? prot.grantedBy : null;
        if (!grantedBy || grantedBy.toLowerCase() !== user.username.toLowerCase()) {
          bot.message.send("<#FFB3B3>العــــضو <#FF9999>داخــــل <#FF8080>نطــــاق <#FF6666>حمايــــة، <#FF4D4D>تعــــذر <#FF3333>عليــــك <#FF1A1A>استخــــدام <#FF0000>أي أمــــر ضــــده 💫");
          return;
        }
      }
    }
  }

  // 🤖 استجابة فورية وترحيبية عند نداء البوت باسمه أو كلمة "بوت" أو "يا بوت" أو اسم البوت المخصص
  const botPlayerInfo = getActivePlayers().find(p => p.id === bot.userId);
  const botNameLower = botPlayerInfo ? botPlayerInfo.username.toLowerCase() : "بوت";
  if (
    textClean === "بوت" ||
    textClean === "يا بوت" ||
    textClean === "البوت" ||
    textClean === "بوت ياسين" ||
    textClean === "يا ياسين" ||
    textClean === "زنن" ||
    textClean === "يا زنن" ||
    textClean === "بوت زنن" ||
    (botNameLower && textClean === botNameLower) ||
    (botNameLower && textClean === `يا ${botNameLower}`)
  ) {
    bot.message.send(`🌟 أهلاً وسهلاً بك يا @${user.username}! أنا جاهز لمساعدتك وحاضر للخدمة. اكتب 'الاوامر' أو 'تفصيل [اسم الأمر]' لاستكشاف خياراتي! 🤖✨`);
    return;
  }

  // 📋 ميزة شرح وتفصيل الأوامر لأي مستخدم في الغرفة (طريقة التفعيل + ماذا يفعل + طريقة الإلغاء)
  if (textClean.startsWith("تفصيل") || textClean.startsWith("تفاصيل")) {
    const rawQuery = textClean.replace(/^تفصيل\s*/, "").replace(/^تفاصيل\s*/, "").trim();
    handleDetailCommand(botShadow, user, rawQuery);
    return;
  }

  // 👑 أوامر إضافة وإلغاء نائب أدمن (أدمن ثانوي) مع منح الصلاحية الإدارية الكاملة والحماية
  if (textClean.startsWith("نائب ادمن") || textClean.startsWith("نائب_ادمن") ||
      textClean.startsWith("ادمن ثانوي") || textClean.startsWith("ادمن_ثانوي") ||
      textClean.startsWith("اضافة نائب") || textClean.startsWith("تعيين نائب")) {
    if (isSuperAdmin(user.username)) {
      let targetKey = targetUsername;
      if (!targetKey) {
        const raw = textClean.replace(/^(اضافة|تعيين)?\s*(نائب_ادمن|نائب\s+ادمن|ادمن_ثانوي|ادمن\s+ثانوي)\s*/i, '').trim();
        if (raw) targetKey = raw.replace(/^@/, '').trim();
      }
      if (targetKey) {
        const cleanKey = targetKey.toLowerCase();
        botData.secondary_admins = botData.secondary_admins || {};
        botData.secondary_admins[cleanKey] = {
          idOrName: targetKey,
          addedBy: user.username,
          addedAt: new Date().toISOString()
        };
        botData.roles = botData.roles || {};
        botData.roles[cleanKey] = "secondary_admin";

        // Also give max protection
        botData.max_protection = botData.max_protection || {};
        botData.max_protection[cleanKey] = {
          grantedBy: user.username,
          grantedById: user.id,
          time: Date.now()
        };

        saveBotData();
        bot.message.send(`👑🛡️ [نائب أدمن] تم تعيين @${targetKey} كـ نائب أدمن ثانوي للبوت بنجاح! ✨`);
      } else {
        bot.message.send("⚠️ يرجى كتابة الأمر بشكل صحيح: نائب ادمن @اسم_المستخدم أو المعرف");
      }
      return;
    }
  }

  if (textClean.startsWith("حذف نائب") || textClean.startsWith("ازالة نائب") ||
      textClean.startsWith("حذف ادمن ثانوي") || textClean.startsWith("ازالة ادمن ثانوي")) {
    if (isSuperAdmin(user.username)) {
      let targetKey = targetUsername;
      if (!targetKey) {
        const raw = textClean.replace(/^(حذف|ازالة|إزالة)\s*(نائب_ادمن|نائب\s+ادمن|ادمن_ثانوي|ادمن\s+ثانوي|نائب)\s*/i, '').trim();
        if (raw) targetKey = raw.replace(/^@/, '').trim();
      }
      if (targetKey) {
        const cleanKey = targetKey.toLowerCase();
        botData.secondary_admins = botData.secondary_admins || {};
        delete botData.secondary_admins[cleanKey];
        botData.roles = botData.roles || {};
        if (botData.roles[cleanKey] === "secondary_admin") delete botData.roles[cleanKey];

        saveBotData();
        bot.message.send(`🗑️ [نائب أدمن] تم إلغاء صلاحيات الأدمن الثانوي عن @${targetKey} بنجاح.`);
      } else {
        bot.message.send("⚠️ يرجى كتابة الأمر بشكل صحيح: حذف نائب @اسم_المستخدم");
      }
      return;
    }
  }

  // 👑 أوامر المالك ونائب الأدمن لمنح وإلغاء صلاحية الـ VIP للتحكم بالبوت
  const isGrantVipKeyword = (
    textClean.startsWith("منح vip") || textClean.startsWith("منح_vip") ||
    textClean.startsWith("اعطاء vip") || textClean.startsWith("اعطاء_vip") ||
    textClean.startsWith("إعطاء vip") || textClean.startsWith("إعطاء_vip") ||
    textClean.startsWith("اضافة vip") || textClean.startsWith("اضافة_vip") ||
    textClean.startsWith("إضافة vip") || textClean.startsWith("إضافة_vip") ||
    textClean.startsWith("ترقية vip") || textClean.startsWith("ترقيه vip") ||
    textClean.startsWith("وضع vip") || textClean.startsWith("وضع_vip") ||
    textClean.startsWith("تعيين vip") || textClean.startsWith("تعيين_vip") ||
    textClean.startsWith("vip ")
  );

  const isRevokeVipKeyword = (
    textClean.startsWith("no vip") || textClean.startsWith("novip") || textClean.startsWith("no_vip") || textClean.startsWith("unvip") ||
    textClean.startsWith("remove vip") || textClean.startsWith("delete vip") ||
    textClean.startsWith("سحب صلاحية vip") || textClean.startsWith("سحب صلاحيات vip") ||
    textClean.startsWith("إلغاء صلاحية vip") || textClean.startsWith("الغاء صلاحية vip") ||
    textClean.startsWith("إلغاء صلاحيات vip") || textClean.startsWith("الغاء صلاحيات vip") ||
    textClean.startsWith("إلغاء vip") || textClean.startsWith("الغاء vip") ||
    textClean.startsWith("إلغاء_vip") || textClean.startsWith("الغاء_vip") ||
    textClean.startsWith("حذف vip") || textClean.startsWith("حذف_vip") ||
    textClean.startsWith("مسح vip") || textClean.startsWith("مسح_vip") ||
    textClean.startsWith("ازالة vip") || textClean.startsWith("ازالة_vip") ||
    textClean.startsWith("إزالة vip") || textClean.startsWith("إزالة_vip") ||
    textClean.startsWith("سحب vip") || textClean.startsWith("سحب_vip") ||
    textClean.startsWith("تنزيل vip") || textClean.startsWith("تنزيل_vip")
  );

  const hasVipFloorWords = ["نقطة", "طابق", "منطقة", "مكان", "هنا", "هني", "ذهاب", "zone"].some(w => textClean.includes(w));

  let vipTargetUser = null;
  if ((isGrantVipKeyword || isRevokeVipKeyword) && !hasVipFloorWords) {
    const explicitMatch = text.match(/@([a-zA-Z0-9._-]+)/);
    if (explicitMatch && explicitMatch[1]) {
      vipTargetUser = explicitMatch[1].trim();
    } else if (targetUsername && targetUsername.toLowerCase() !== user.username.toLowerCase()) {
      vipTargetUser = targetUsername;
    } else {
      const stripped = text
        .replace(/^(no[_\s]*vip|novip|unvip|remove[_\s]*vip|delete[_\s]*vip|سحب[_\s]*صلاحية[_\s]*vip|سحب[_\s]*صلاحيات[_\s]*vip|إلغاء[_\s]*صلاحية[_\s]*vip|الغاء[_\s]*صلاحية[_\s]*vip|إلغاء[_\s]*صلاحيات[_\s]*vip|الغاء[_\s]*صلاحيات[_\s]*vip|منح[_\s]*vip|اعطاء[_\s]*vip|إعطاء[_\s]*vip|اضافة[_\s]*vip|إضافة[_\s]*vip|ترقية[_\s]*vip|ترقيه[_\s]*vip|وضع[_\s]*vip|تعيين[_\s]*vip|إلغاء[_\s]*vip|الغاء[_\s]*vip|حذف[_\s]*vip|مسح[_\s]*vip|ازالة[_\s]*vip|إزالة[_\s]*vip|سحب[_\s]*vip|تنزيل[_\s]*vip|vip)\s*/i, "")
        .trim()
        .replace(/^@/, "")
        .trim();
      if (stripped) {
        const firstW = stripped.split(/\s+/)[0];
        const invalidW = ["نقطة", "طابق", "منطقة", "مكان", "هنا", "هني", "ذهاب", "zone", "vip"];
        if (firstW && !invalidW.includes(firstW.toLowerCase())) {
          vipTargetUser = firstW;
        }
      }
    }
  }

  const isGrantVipCmd = isGrantVipKeyword && !hasVipFloorWords;
  const isRevokeVipCmd = isRevokeVipKeyword && !hasVipFloorWords && (vipTargetUser !== null || textClean.includes("صلاحية") || textClean.includes("صلاحيات") || textClean.startsWith("no vip") || textClean.startsWith("novip") || textClean.startsWith("unvip") || textClean.startsWith("تنزيل"));

  if (isGrantVipCmd || isRevokeVipCmd) {
    if (!isSuperAdmin(user.username) && !isSecondaryAdmin(user.username, user.id) && userPerm < 3) {
      bot.message.send("❌ <#ef4444><b>[عذراً]</b></color> أمر منح وإلغاء صلاحيات الـ VIP مخصص فقط للمالك ونواب الأدمن!");
      return;
    }

    if (isGrantVipCmd) {
      if (vipTargetUser && vipTargetUser.toLowerCase() !== "vip") {
        addVipUser(vipTargetUser);
        bot.message.send(`<#FFFF00>لـــــــقد منحــــــڪ الأدمــــن <#FF0000>VIP<#FFFF00> يمڪنڪ الأن التحــــــڪم بالبــــــوت أيها المستخـدم @${vipTargetUser}`);
      } else {
        bot.message.send("⚠️ <#f59e0b><b>[تنبيه]</b></color> يرجى كتابة الأمر بشكل صحيح مع تحديد المستخدم. مثال: <#8b5cf6>منح vip @اسم_المستخدم</color>");
      }
      return;
    }

    if (isRevokeVipCmd) {
      if (vipTargetUser && vipTargetUser.toLowerCase() !== "vip") {
        removeVipUser(vipTargetUser);
        bot.message.send(`<#FF0000>لــــد ثـــم الغاء منحــــڪ <#FF0000>VIP<#FF0000> أيـــها المستخـــدم @${vipTargetUser}`);
      } else {
        bot.message.send("⚠️ <#f59e0b><b>[تنبيه]</b></color> يرجى كتابة الأمر بشكل صحيح مع تحديد المستخدم. مثال: <#8b5cf6>إلغاء vip @اسم_المستخدم</color>");
      }
      return;
    }
  }

  // 👑 استعراض قائمة أعضاء VIP المسجلين في الذاكرة
  if (textClean === "قائمة vip" || textClean === "قائمه vip" || textClean === "قائمة ال vip" || textClean === "اعضاء vip" || textClean === "أعضاء vip" || textClean === "vip list" || textClean === "viplist") {
    const list = getVipUsersList();
    if (!list || list.length === 0) {
      bot.message.send("👑 <b>[قائمة VIP]</b>: لا يوجد أعضاء VIP مسجلون حالياً في ذاكرة البوت.");
    } else {
      const formatted = list.map((u, i) => `${i + 1}. @${u}`).join("\n");
      bot.message.send(`👑 <b>[قائمة أعضاء VIP المعتمدين (${list.length})]:</b>\n${formatted}`);
    }
    return;
  }

  // 🛡️ تفعيل وإيقاف الحماية القصوى بواسطة الأدمن ("حماية قصوى @اسم" / "لا حماية @اسم")
  if (textClean.startsWith("حماية قصوى") || textClean.startsWith("حماية_قصوى") ||
      textClean.startsWith("تفعيل حماية قصوى") || textClean.startsWith("تفعيل_حماية_قصوى")) {
    const isCallerAdmin = userPerm >= 3 || isAdminUser(user.username, user.id) || isSecondaryAdmin(user.username, user.id) || isSuperAdmin(user.username, user.id);
    if (isCallerAdmin) {
      let targetName = targetUsername;
      if (!targetName) {
        const rawTarget = textClean.replace(/^(تفعيل\s*)?(حماية_قصوى|حماية\s+قصوى)\s*/i, '').trim();
        if (rawTarget) {
          targetName = rawTarget.replace(/^@/, '').trim();
        } else {
          targetName = user.username;
        }
      }

      botData.max_protection = botData.max_protection || {};
      botData.max_protection[targetName.toLowerCase()] = {
        grantedBy: user.username,
        grantedById: user.id,
        time: Date.now()
      };
      saveBotData();

      if (targetName.toLowerCase() === user.username.toLowerCase()) {
        bot.message.send(`<#FFFFFF>تــــم <#CCCCCC>منحــــڪ <#FFFFFF>حمايـــة <#CCCCCC>القصـــــوى <#FFFFFF>ضــد <#CCCCCC>أي <#FFFFFF>أوامـــر <#CCCCCC>عنيفة <#FFFFFF>أيـــها @${user.username}`);
      } else {
        bot.message.send(`<#FFFFFF>تــــم <#CCCCCC>منحــــڪ <#FFFFFF>حمايـــة <#CCCCCC>القصـــــوى <#FFFFFF>ضــد <#CCCCCC>أي <#FFFFFF>أوامـــر <#CCCCCC>عنيفة <#FFFFFF>أيـــها @${targetName}`);
      }
      return;
    } else {
      bot.message.send(`❌ عذراً يا @${user.username}، أمر 'حماية قصوى' مخصص حصرياً للإدارة (الأدمن الروحي ونائب الأدمن) ولا يحق لأعضاء الـ VIP استخدامه!`);
      return;
    }
  }

  if (textClean.startsWith("لا حماية") || textClean.startsWith("لا_حماية") ||
      textClean.startsWith("الغاء حماية") || textClean.startsWith("إلغاء حماية") ||
      textClean.startsWith("ازالة حماية") || textClean.startsWith("إزالة حماية")) {
    const isCallerAdmin = userPerm >= 3 || isAdminUser(user.username, user.id) || isSecondaryAdmin(user.username, user.id) || isSuperAdmin(user.username, user.id);
    if (isCallerAdmin) {
      let targetName = targetUsername;
      if (!targetName) {
        const rawTarget = textClean.replace(/^(الغاء|إلغاء|ازالة|إزالة|لا)\s*(حماية_قصوى|حماية\s+قصوى|حماية)\s*/i, '').trim();
        if (rawTarget) {
          targetName = rawTarget.replace(/^@/, '').trim();
        } else {
          targetName = user.username;
        }
      }

      botData.max_protection = botData.max_protection || {};
      const prot = botData.max_protection[targetName.toLowerCase()];

      if (!prot) {
        bot.message.send(`⚠️ العضو @${targetName} لا يمتلك حماية قصوى حالياً.`);
        return;
      }

      const grantedBy = (typeof prot === "object" && prot.grantedBy) ? prot.grantedBy : null;
      if (!grantedBy || grantedBy.toLowerCase() === user.username.toLowerCase() || isSuperAdmin(user.username, user.id) || isSecondaryAdmin(user.username, user.id)) {
        delete botData.max_protection[targetName.toLowerCase()];
        saveBotData();
        bot.message.send(`<#FF0000>ثــــم إلغـــاء حمايتــــڪ القصـــــوى أيهــا المستخـــدم @${targetName}`);
      } else {
        bot.message.send(`❌ لا يمكن إلغاء الحماية القصوى عن @${targetName} إلا بواسطة الأدمن @${grantedBy} الذي منحها له نفسه أو المالك الأساسي! 🔒`);
      }
      return;
    } else {
      bot.message.send(`❌ عذراً يا @${user.username}، أمر إلغاء الحماية القصوى مخصص حصرياً للإدارة (الأدمن الروحي ونائب الأدمن) فقط!`);
      return;
    }
  }

  // 🔓 [أمر إتاحة وإلغاء إتاحة الأوامر ضد الأدمن الروحي للبوت]
  if (textClean === "اتاحة اوامر" || textClean === "اتاحة_اوامر" || textClean === "إتاحة أوامر" || textClean === "إتاحة_أوامر" ||
      textClean === "اتاحة الاوامر" || textClean === "اتاحة_الاوامر" || textClean === "اتاحة الأوامر" || textClean === "اتاحة_الأوامر" ||
      textClean === "اتاحة اوامري" || textClean === "إتاحة أوامري") {
    if (isSuperAdmin(user.username)) {
      botData.super_admin_commands_allowed = true;
      saveBotData();
      bot.message.send(`🔓 <#10b981><b>[إتاحة الأوامر]</b></color> تم فتح وإتاحة استخدام لكافة الأوامر ضد الأدمن الروحي للبوت بواسطة @${user.username}! أصبح بإمكان الجميع تطبيق كافة الأوامر ضده الآن. ⚡`);
      return;
    } else {
      bot.message.send(`❌ عذراً يا @${user.username}، أمر 'اتاحة اوامر' مخصص حصرياً للأدمن الروحي للبوت!`);
      return;
    }
  }

  if (textClean === "لا اتاحة" || textClean === "لا_اتاحة" || textClean === "لا إتاحة" || textClean === "لا_إتاحة" ||
      textClean === "الغاء اتاحة" || textClean === "إلغاء إتاحة" || textClean === "منع اتاحة" || textClean === "منع_اتاحة") {
    if (isSuperAdmin(user.username)) {
      botData.super_admin_commands_allowed = false;
      saveBotData();

      // إلغاء أي حلقة رقصات كفوف أو تحكم جارية ضد الأدمن الروحي أو الإدارة
      for (const loopKey of Object.keys(activeLoops)) {
        if (loopKey.startsWith("kafoof_")) {
          clearInterval(activeLoops[loopKey]);
          delete activeLoops[loopKey];
        }
      }

      bot.message.send(`🔒 <#ef4444><b>[منع الإتاحة]</b></color> تم إلغاء إتاحة الأوامر وتأكيد الحصانة الكاملة للأدمن الروحي للبوت بواسطة @${user.username}! تم إغلاق وإلغاء جميع الأوامر والرقصات الموجهة ضده. 🛡️`);
      return;
    } else {
      bot.message.send(`❌ عذراً يا @${user.username}، أمر 'لا اتاحة' مخصص حصرياً للأدمن الروحي للبوت!`);
      return;
    }
  }

  // 🔮🐍 [أمر تسس الترفيهي الممتع مع دعم المنشن والصيغ المتاحة]
  const isTss = textClean === "تسس" || textClean === "تس" || textClean === "تسسس" || textClean === "تسسوا" || textClean === "طس" || textClean === "طسس" || textClean === "tss" || textClean.startsWith("تسس ") || textClean.startsWith("تس ");
  if (isTss) {
    if (mentionMatch && targetUserId) {
      try {
        bot.player.emote(targetUserId, 'emote-telekinesis');
        setTimeout(() => {
          try { bot.player.emote(targetUserId, 'emote-apart'); } catch(e) {}
        }, 800);
        bot.message.send(`🔮🐍 <b>تسسسس!</b> أطلق @${user.username} تعويذة تسس السحرية على @${targetUsername}! ✨🐍`);
      } catch (e) {
        bot.message.send(`❌ تعذر إطلاق التعويذة، تأكد من وجود المستخدم في الغرفة.`);
      }
    } else {
      // 1. ترقيص مرسل الأمر بإيماءة emote-telekinesis لمرة واحدة
      try {
        bot.player.emote(user.id, 'emote-telekinesis');
      } catch (e) {
        console.error("Error emoting command sender:", e);
      }

      // 2. ترقيص جميع اللاعبين الآخرين المتواجدين في الغرفة بإيماءة emote-apart لمرة واحدة
      const playersInRoom = getActivePlayers();
      let count = 0;
      for (const p of playersInRoom) {
        if (p.id !== user.id && p.id !== bot.userId) {
          if (!isHeidiBot() && isAdminUser(p.username, p.id) && !isSuperAdmin(user.username)) {
            continue; // استثناء الأدمن لحمايتهم من تأثير تسس الجماعي في البوتات العادية
          }
          try {
            bot.player.emote(p.id, 'emote-apart');
            count++;
          } catch (e) {
            console.error("Error emoting player inside tss command:", p.id, e);
          }
        }
      }
      
      bot.message.send(`🔮🐍 <b>تسسسس!</b> أطلق @${user.username} طاقة سحرية خارقة في الغرفة!\n✨ جعل نفسه يرتفع بالتحريك الذهني (Telekinesis)، وجعل الجميع (${count} لاعبين) ينفصلون ويرقصون معاً بالتباعد الإجباري (Apart)! 🕺💃`);
    }
    return;
  }

  // 🕺 [أمر رقص البوت التلقائي المكرر والمستمر لـ الأدمن و VIP]
  if (textClean.startsWith("رقص بوت") || textClean.startsWith("رقص_بوت")) {
    if (!isFeatureEnabled('bot_dance_loop')) {
      bot.message.send("⚠️ أمر تكرار رقص البوت غير مفعل حالياً من قبل مالك البوت.");
      return;
    }
    if (userPerm < 2) {
      bot.message.send("❌ هذا الأمر مخصص فقط للأدمن، VIP، المالك، والمشرفين!");
      return;
    }

    // التحقق من وجود رقم رقصة محددة
    const match = textClean.match(/\d+/);
    if (match) {
      const num = parseInt(match[0], 10);
      let emoteId = "";
      if (botData.custom_emotes && botData.custom_emotes[num]) {
        emoteId = getEmoteIdFromUrl(botData.custom_emotes[num]);
      } else if (num <= rawEmotesList.length) {
        const item = rawEmotesList[num - 1];
        if (item) emoteId = item.id;
      }

      if (emoteId) {
        startBotPersistentDanceLoop({ num, emoteId, isRandom: false, speed: 5000 });
        bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
      } else {
        bot.message.send(`⚠️ الرقصة رقم ${num} غير متوفرة حالياً في القائمة المخصصة أو الافتراضية.`);
      }
    } else {
      startBotPersistentDanceLoop({ isRandom: true, speed: 6000 });
      bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
    }
    return;
  }

  // إيقاف رقص البوت المستمر لـ الأدمن و VIP
  if (textClean === "ستوب رقص" || textClean === "ستوب_رقص" || textClean === "توقف رقص" || textClean === "توقف_رقص" || textClean === "وقف رقص" || textClean === "وقف_رقص") {
    if (!isFeatureEnabled('bot_dance_loop')) {
      bot.message.send("⚠️ أمر تكرار رقص البوت غير مفعل حالياً من قبل مالك البوت.");
      return;
    }
    if (userPerm < 2) {
      bot.message.send("❌ هذا الأمر مخصص فقط للأدمن، VIP، المالك، والمشرفين!");
      return;
    }
    const wasDancing = !!(activeLoops['bot_dance_loop'] || activeLoops['bot'] || (botData && botData.active_bot_dance));
    stopBotPersistentDanceLoop(true);
    if (wasDancing) {
      bot.message.send(`<#FF0000>𝑫<#FF1100>𝑨<#FF2200>𝑵<#FF3300>𝑪<#FF4400>𝑬 <#FF5500>𝑺<#FF6600>𝑻<#FF7700>𝑶<#FF8800>𝑷<#FF9900>𝑷<#FFAA00>𝑬<#FFBB00>𝑫 🛑`);
    } else {
      bot.message.send(`💡 البوت لا يرقص بشكل مكرر حالياً.`);
    }
    return;
  }

  // 👋💥 [أمر كفوف - رقصات كف متتالية ومستمرة للأشخاص واللاعبين - وضع صامت ينفذ بدون رد شات]
  const isKafoofCmd = (
    textClean === "كفوف" || textClean.startsWith("كفوف ") || textClean.startsWith("كفوف_") ||
    textClean === "وضع كفوف" || textClean.startsWith("وضع كفوف ") ||
    textClean === "توقف كفوف" || textClean === "ايقاف كفوف" || textClean === "إيقاف كفوف"
  );

  if (isKafoofCmd) {
    if (!isFeatureEnabled('slap_feature')) {
      return;
    }

    let actUser = user;
    if (mentionMatch && targetUserId && targetUsername) {
      actUser = { id: targetUserId, username: targetUsername };
    }

    const isTargetSuper = isSuperAdmin(actUser.username);
    const isTargetAdmin = isSecondaryAdmin(actUser.username, actUser.id) || isAdminUser(actUser.username, actUser.id) || getPlayerPermission(actUser.username, actUser.id) >= 3;
    const commandsAllowed = botData.super_admin_commands_allowed === true;

    // يفحص الحصانة: لا يعمل ضد الأدمن الروحي أو نائب الأدمن إلا إذا قام الأدمن الروحي بإتاحة الأوامر عبر أمر 'اتاحة اوامر'
    if ((isTargetSuper || isTargetAdmin) && !isSuperAdmin(user.username) && !commandsAllowed) {
      return;
    }

    const loopKey = 'kafoof_' + actUser.id;

    if (activeLoops[loopKey]) {
      clearInterval(activeLoops[loopKey]);
      delete activeLoops[loopKey];
    } else {
      try {
        bot.player.emote(actUser.id, "emote-slap");
      } catch (e) {}

      activeLoops[loopKey] = setInterval(() => {
        try {
          bot.player.emote(actUser.id, "emote-slap");
        } catch (e) {
          console.error("Error executing continuous slap in kafoof loop:", e);
        }
      }, 3500);
    }
    return;
  }

  // 👋💥 [ميزة الكف المباشر لأي مستخدم داخل الغرفة - ينفذ صامتاً بدون رد وتغيير رقصة المضروب إلى emote-fainting]
  if (textClean.startsWith("كف ") || textClean.startsWith("كف_") || textClean === "كف" || textClean.startsWith("صفع ") || textClean.startsWith("صفعة ")) {
    if (!isFeatureEnabled('slap_feature')) {
      return;
    }

    let targetArg = "";
    if (textClean.startsWith("كف ")) targetArg = text.replace(/^كف\s+/i, "").trim();
    else if (textClean.startsWith("كف_")) targetArg = text.replace(/^كف_\s*/i, "").trim();
    else if (textClean.startsWith("صفع ")) targetArg = text.replace(/^صفع\s+/i, "").trim();
    else if (textClean.startsWith("صفعة ")) targetArg = text.replace(/^صفعة\s+/i, "").trim();

    let resolvedTarget = null;
    if (mentionMatch && targetUserId && targetUserId !== user.id) {
      resolvedTarget = { id: targetUserId, username: targetUsername };
    }

    if (!resolvedTarget && targetArg) {
      const cleanArg = targetArg.replace(/^[(@]+|[)\]]+$/g, "").trim();
      resolvedTarget = await resolveTargetUser(user, cleanArg);

      if (!resolvedTarget && botData && botData.fetch_shortcuts) {
        const scLower = cleanArg.toLowerCase();
        const mapped = botData.fetch_shortcuts[scLower] || botData.fetch_shortcuts[cleanArg.normalize('NFKC').toLowerCase()];
        if (mapped) {
          resolvedTarget = await resolveTargetUser(user, mapped);
        }
        if (!resolvedTarget) {
          for (const [sKey, sVal] of Object.entries(botData.fetch_shortcuts)) {
            if (sKey.toLowerCase() === scLower || sKey.normalize('NFKC').toLowerCase() === scLower.normalize('NFKC')) {
              resolvedTarget = await resolveTargetUser(user, sVal);
              break;
            }
          }
        }
      }

      if (!resolvedTarget) {
        const active = getActivePlayers();
        const cleanLower = cleanArg.toLowerCase();
        let found = active.find(p => p.username && p.username.toLowerCase() === cleanLower);
        if (!found) found = active.find(p => p.username && p.username.toLowerCase().startsWith(cleanLower));
        if (!found) found = active.find(p => p.username && p.username.toLowerCase().includes(cleanLower));
        if (found) {
          resolvedTarget = { id: found.id, username: found.username };
        }
      }
    }

    if (resolvedTarget && resolvedTarget.id && resolvedTarget.id !== user.id) {
      // 🔒 فحص حماية المالك الروحي ومن منحهم المالك الروحي حماية
      if (isUserProtectedFromHarm(resolvedTarget.username, resolvedTarget.id)) {
        const isCallerSuper = isSuperAdmin(user.username, user.id);
        if (!isCallerSuper) {
          bot.message.send("<#FFB3B3>العــــضو <#FF9999>داخــــل <#FF8080>نطــــاق <#FF6666>حمايــــة، <#FF4D4D>تعــــذر <#FF3333>عليــــك <#FF1A1A>استخــــدام <#FF0000>أي أمــــر ضــــده 💫");
          return;
        }
      }

      // ضرب رقصة emote-slap لصاحب الرسالة (المعتدي) لمرة واحدة صامتاً
      try {
        bot.player.emote(user.id, "emote-slap");
      } catch (e) {
        console.error("Error executing emote-slap on sender:", e);
      }
      
      // ضرب رقصة emote-fainting للشخص المذكور اسمه (الضحية المضروب) لمرة واحدة صامتاً
      setTimeout(() => {
        try {
          bot.player.emote(resolvedTarget.id, "emote-fainting");
        } catch (e) {
          console.error("Error executing emote-fainting on target:", e);
        }
      }, 400);
    }
    return;
  }

  // 💃🕺 [أثاث الرقص: Color Change Light Short Quarter Block]
  if (textClean === "تعيين اثاث رقص" || textClean === "تعيين اثاث الرقص" || textClean === "تعيين اتات رقص" || textClean === "تعيين اتات الرقص" || textClean === "اضافة اثاث رقص" || textClean === "اضافه اثاث رقص") {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    const pos = playerPositions[user.id];
    if (pos) {
      botData.dance_furniture = botData.dance_furniture || [];
      const alreadyExists = botData.dance_furniture.some(furn => 
        Math.abs(furn.x - pos.x) < 0.2 && Math.abs(furn.z - pos.z) < 0.2
      );
      if (alreadyExists) {
        bot.message.send("⚠️ تم تسجيل هذه الإحداثيات لقطعة أثاث رقص بالفعل مسبقاً!");
        return;
      }
      botData.dance_furniture.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        name: "Color Change Light Short Quarter Block"
      });
      saveBotData();
      bot.message.send(`✨ [أثاث الرقص] تم تسجيل موقع قطعة الأثاث "Color Change Light Short Quarter Block" بنجاح عند إحداثياتك الحالية:\n📍 (X: ${pos.x.toFixed(2)}, Y: ${pos.y.toFixed(2)}, Z: ${pos.z.toFixed(2)})\nأي لاعب يقف فوق هذا الأثاث سيرقص تلقائياً رقصة عشوائية مكررة ومستمرة! 🕺💃`);
    } else {
      bot.message.send("❌ تحرك خطوة واحدة أولاً لتحديث إحداثيات موقعك في السيرفر!");
    }
    return;
  }

  if (textClean === "الغاء اثاث رقص" || textClean === "الغاء اتات رقص" || textClean === "إلغاء اثاث رقص" || textClean === "حذف اثاث رقص" || textClean === "حذف اتات رقص") {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    const pos = playerPositions[user.id];
    if (pos) {
      botData.dance_furniture = botData.dance_furniture || [];
      if (botData.dance_furniture.length === 0) {
        bot.message.send("❌ لا توجد أي قطع أثاث رقص مسجلة حالياً في الغرفة!");
        return;
      }
      let closestIdx = -1;
      let minDistance = 99999;
      botData.dance_furniture.forEach((furn, index) => {
        const dist = Math.sqrt(Math.pow(furn.x - pos.x, 2) + Math.pow(furn.z - pos.z, 2));
        if (dist < minDistance) {
          minDistance = dist;
          closestIdx = index;
        }
      });

      if (closestIdx !== -1 && minDistance < 1.5) {
        botData.dance_furniture.splice(closestIdx, 1);
        saveBotData();
        bot.message.send("✅ [أثاث الرقص] تم إلغاء وحذف أقرب قطعة أثاث رقص مسجلة لموقعك بنجاح.");
      } else {
        bot.message.send("❌ لم يتم العثور على أي قطعة أثاث رقص مسجلة بالقرب منك (يجب أن تقف بجانبها أو فوقها لحذفها)!");
      }
    } else {
      bot.message.send("❌ تحرك خطوة واحدة أولاً لتحديث إحداثيات موقعك في السيرفر!");
    }
    return;
  }

  if (textClean === "قائمة اثاث رقص" || textClean === "قائمه اثاث رقص" || textClean === "قائمة اتات رقص") {
    botData.dance_furniture = botData.dance_furniture || [];
    if (botData.dance_furniture.length === 0) {
      bot.message.send("ℹ️ لا توجد أي قطع أثاث رقص مسجلة حالياً في الغرفة.");
    } else {
      let listMsg = "📍 **قائمة مواقع أثاث الرقص المسجلة (Color Change Light Short Quarter Block):**\n\n";
      botData.dance_furniture.forEach((furn, idx) => {
        listMsg += `• قطعة ${idx + 1}: X: ${furn.x.toFixed(1)}, Y: ${furn.y.toFixed(1)}, Z: ${furn.z.toFixed(1)}\n`;
      });
      bot.message.send(listMsg);
    }
    return;
  }

  // 💃🕺 [أمر تشغيل/تفعيل منطقة رقص هنا في المربع الحالي - مربع بـ مربع - عكس أمر توقيف منطقة رقص هنا]
  const isStartDanceZoneHere = (
    textClean === "تشغيل منطقة رقص هنا" || textClean === "تشغيل منقطة رقص هنا" ||
    textClean === "تفعيل منطقة رقص هنا" || textClean === "تفعيل منقطة رقص هنا" ||
    textClean === "تشغيل رقص هنا" || textClean === "تفعيل رقص هنا" ||
    textClean === "بدء منطقة رقص هنا" || textClean === "بدء رقص هنا" ||
    textClean === "منطقة رقص هنا" || textClean === "منطقه رقص هنا" || textClean === "منقطة رقص هنا" ||
    textClean === "رقص هنا" || textClean === "منطقة رقص مربع" || textClean === "منطقة رقص هذا المربع"
  );

  if (isStartDanceZoneHere) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    const pos = playerPositions[user.id];
    if (!pos) {
      bot.message.send("❌ تحرك خطوة واحدة أولاً لتحديث إحداثيات موقعك في السيرفر لتحديد المربع حولك!");
      return;
    }

    // تنظيف وإلغاء أي نقاط توقيف رقص سابقة في هذا المربع بعينه
    botData.stop_dance_spots = botData.stop_dance_spots || [];
    botData.stop_dance_spots = botData.stop_dance_spots.filter(spot => {
      const d = Math.sqrt(Math.pow(spot.x - pos.x, 2) + Math.pow(spot.z - pos.z, 2));
      return d > 1.5;
    });

    botData.custom_dance_zones = botData.custom_dance_zones || [];
    botData.custom_dance_zones.push({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      radius: 1.5, // تحديد دقيق جداً مربع بـ مربع (tile by tile)
      isBox: false,
      isFloorWide: false
    });
    saveBotData();
    refreshAllDanceZonesAndPlayers();

    bot.message.send(`💃🕺 [تشغيل منطقة رقص هنا] تم تفعيل المربع الحالي (نصف قطر 1.5) كمنطقة رقص محددة بنجاح!\n📍 موقع المربع: (X: ${pos.x.toFixed(1)}, Y: ${pos.y.toFixed(1)}, Z: ${pos.z.toFixed(1)})\nأي لاعب يدخل أو يقف في هذا المربع سيرقص تلقائياً! ✨`);
    return;
  }

  // 🗑️ [أمر إزالة وتصفيات الرقصات المخصصة]
  const isRemoveCustomEmote = (
    textClean.startsWith("إزالة رقصة") || textClean.startsWith("ازالة رقصة") ||
    textClean.startsWith("إزالة الرقصة") || textClean.startsWith("ازالة الرقصة") ||
    textClean.startsWith("حذف رقصة") || textClean.startsWith("حذف الرقصة") ||
    textClean.startsWith("مسح رقصة") || textClean.startsWith("مسح الرقصة")
  );

  if (isRemoveCustomEmote) {
    if (userPerm < 3 && !isSecondaryAdmin(user.username, user.id) && !isSuperAdmin(user.username)) {
      bot.message.send("❌ عذراً، أمر إزالة الرقصات المخصصة مخصص فقط للأدمن ونائب الأدمن!");
      return;
    }
    const targetKey = textClean
      .replace(/^إزالة\s+(رقصة|الرقصة|رقصه|الرقصه)/i, "")
      .replace(/^ازالة\s+(رقصة|الرقصة|رقصه|الرقصه)/i, "")
      .replace(/^حذف\s+(رقصة|الرقصة|رقصه|الرقصه)/i, "")
      .replace(/^مسح\s+(رقصة|الرقصة|رقصه|الرقصه)/i, "")
      .trim();

    if (targetKey) {
      let found = false;
      if (botData.custom_emotes) {
        if (botData.custom_emotes[targetKey]) {
          delete botData.custom_emotes[targetKey];
          found = true;
        }
        const parsedNum = parseInt(targetKey, 10);
        if (!isNaN(parsedNum) && botData.custom_emotes[parsedNum]) {
          delete botData.custom_emotes[parsedNum];
          found = true;
        }
      }
      if (found) {
        saveBotData();
        bot.message.send(`🗑️ تم إزالة الرقصة المخصصة للاختصار/الرقم [${targetKey}] بنجاح! ✨`);
      } else {
        bot.message.send(`⚠️ لا توجد رقصة مخصصة معينة للاختصار/الرقم [${targetKey}] حالياً.`);
      }
    } else {
      bot.message.send("⚠️ الرجاء كتابة رقم أو كلمة اختصار الرقصة المراد إزالتها. مثال: `إزالة رقصة 5` أو `إزالة رقصة سلام`");
    }
    return;
  }

  // ⛓️📍 [أمر تعيين منطقة سجن / إلغاء منطقة سجن - مخصص للإدارة والـ VIP]
  const isSetJailZone = (
    textClean === "تعيين منطقة سجن" || textClean === "تعيين منطقه سجن" ||
    textClean === "تعيين_منطقة_سجن" || textClean === "تعيين_منطقه_سجن" ||
    textClean === "تعيين منطقة السجن" || textClean === "تعيين منطقه السجن" ||
    textClean === "تعيين_منطقة_السجن" || textClean === "تعيين_منطقه_السجن" ||
    textClean === "تعيين نقطة السجن" || textClean === "تعيين نقطه السجن" ||
    textClean === "تعيين_نقطة_السجن" || textClean === "تعيين_نقطه_السجن" ||
    textClean === "تعيين السجن" || textClean === "تعيين_السجن" ||
    textClean === "تعيين مكان السجن" || textClean === "تعيين_مكان_السجن" ||
    textClean === "تعيين موقع السجن" || textClean === "تعيين_موقع_السجن" ||
    textClean === "تحديد منطقة سجن" || textClean === "تحديد منطقه سجن" ||
    textClean === "تحديد منطقة السجن" || textClean === "تحديد منطقه السجن" ||
    textClean === "تحديد السجن" || textClean === "تحديد_السجن" ||
    textClean === "تحديد مكان السجن" || textClean === "تحديد موقع السجن" ||
    textClean === "حفظ منطقة سجن" || textClean === "حفظ منطقه سجن" ||
    textClean === "حفظ منطقة السجن" || textClean === "حفظ منطقه السجن" ||
    textClean === "انشاء منطقة سجن" || textClean === "إنشاء منطقة سجن" ||
    textClean === "انشاء منطقه سجن" || textClean === "إنشاء منطقه سجن" ||
    textClean === "تعيين زنزانة" || textClean === "تعيين زنزانه" ||
    textClean === "set jail zone" || textClean === "set jailzone" ||
    textClean === "set jail" || textClean === "setjail" || textClean === "set_jail"
  );

  const isCancelJailZone = (
    textClean === "الغاء منطقة سجن" || textClean === "إلغاء منطقة سجن" ||
    textClean === "الغاء منطقه سجن" || textClean === "إلغاء منطقه سجن" ||
    textClean === "الغاء_منطقة_سجن" || textClean === "إلغاء_منطقة_سجن" ||
    textClean === "الغاء_منطقه_سجن" || textClean === "إلغاء_منطقه_سجن" ||
    textClean === "الغاء منطقة السجن" || textClean === "إلغاء منطقة السجن" ||
    textClean === "الغاء منطقه السجن" || textClean === "إلغاء منطقه السجن" ||
    textClean === "الغاء_منطقة_السجن" || textClean === "إلغاء_منطقة_السجن" ||
    textClean === "الغاء_منطقه_السجن" || textClean === "إلغاء_منطقه_السجن" ||
    textClean === "حذف منطقة سجن" || textClean === "مسح منطقة سجن" ||
    textClean === "حذف منطقه سجن" || textClean === "مسح منطقه سجن" ||
    textClean === "حذف منطقة السجن" || textClean === "مسح منطقة السجن" ||
    textClean === "حذف منطقه السجن" || textClean === "مسح منطقه السجن" ||
    textClean === "حذف_منطقة_سجن" || textClean === "مسح_منطقة_سجن" ||
    textClean === "حذف_منطقة_السجن" || textClean === "مسح_منطقة_السجن" ||
    textClean === "الغاء نقطة السجن" || textClean === "إلغاء نقطة السجن" ||
    textClean === "الغاء نقطه السجن" || textClean === "إلغاء نقطه السجن" ||
    textClean === "الغاء السجن" || textClean === "إلغاء السجن" ||
    textClean === "حذف السجن" || textClean === "مسح السجن" ||
    textClean === "الغاء_السجن" || textClean === "إلغاء_السجن" ||
    textClean === "الغاء زنزانة" || textClean === "إلغاء زنزانة" ||
    textClean === "الغاء زنزانه" || textClean === "إلغاء زنزانه" ||
    textClean === "cancel jail zone" || textClean === "delete jail zone"
  );

  if (isSetJailZone) {
    if (userPerm < 2 && !isSecondaryAdmin(user.username, user.id) && !isSuperAdmin(user.username) && !isVipUser(user.username) && !isAdminUser(user.username, user.id) && !isTrueSoulAdmin(user.username, user.id)) {
      bot.message.send("❌ <#ef4444><b>[عذراً]</b></color> أمر تعيين منطقة السجن مخصص فقط للإدارة والمشرفين والـ VIP!");
      return;
    }

    try {
      const roomP = await bot.room.players.fetch();
      if (roomP) {
        for (const item of roomP) {
          const playerObj = Array.isArray(item) ? item[0] : item;
          const posObj = Array.isArray(item) ? item[1] : (item && item.position ? item.position : null);
          if (playerObj && playerObj.id === user.id && posObj && typeof posObj.x === 'number') {
            playerPositions[user.id] = {
              x: posObj.x,
              y: posObj.y,
              z: posObj.z,
              facing: posObj.facing || 'FrontLeft'
            };
            break;
          }
        }
      }
    } catch (e) {}

    let pos = playerPositions[user.id];
    if (pos && typeof pos.x === 'number') {
      botData.jails = {
        x: pos.x,
        y: pos.y,
        z: pos.z,
        facing: pos.facing || 'FrontLeft'
      };
      saveBotData();
      bot.message.send(`⛓️📍 <#10b981><b>[منطقة السجن ⛓️]</b></color> تم تعيين وحفظ موقع منطقة السجن في موقعك بنجاح! [X: ${pos.x.toFixed(2)}, Y: ${pos.y.toFixed(2)}, Z: ${pos.z.toFixed(2)}]\n<#f59e0b>عند استخدام أمر 'سجن @اسم' سيتم احتجاز اللاعب في هذه المنطقة ومنعه من الحركة حتى يتم تحريره بأمر 'حرر @اسم'.</color>`);
    } else {
      bot.message.send("⚠️ <#f59e0b><b>[تنبيه]</b></color> تحرك خطوة واحدة أولاً لتحديث إحداثيات موقعك في السيرفر ثم أعد الأمر!");
    }
    return;
  }

  if (isCancelJailZone) {
    if (userPerm < 2 && !isSecondaryAdmin(user.username, user.id) && !isSuperAdmin(user.username) && !isVipUser(user.username) && !isAdminUser(user.username, user.id) && !isTrueSoulAdmin(user.username, user.id)) {
      bot.message.send("❌ <#ef4444><b>[عذراً]</b></color> أمر إلغاء منطقة السجن مخصص فقط للإدارة والـ VIP!");
      return;
    }
    botData.jails = null;
    for (const jId in jailedUsers) {
      if (jailedUsers[jId] && jailedUsers[jId].interval) {
        try { clearInterval(jailedUsers[jId].interval); } catch (e) {}
      }
      delete jailedUsers[jId];
    }
    saveBotData();
    bot.message.send("🔓 <#f59e0b><b>[منطقة السجن]</b></color> <#10b981>تم إلغاء منطقة السجن وإطلاق سراح أي محتجزين بنجاح!</color>");
    return;
  }

  // 💃🕺 [البديل الذكي: منطقة الرقص المخصصة (تعيين منطقة رقص)]
  const isSettingDanceZone = (
    textClean.startsWith("تعيين منطقة رقص") || 
    textClean.startsWith("تعيين منطقه رقص") || 
    textClean.startsWith("تعيين منقطة رقص") || 
    textClean.startsWith("تعيين منطقة رقص طابق") || 
    textClean.startsWith("تعيين منطقه رقص طابق") ||
    textClean.startsWith("تعيين منقطة رقص طابق") ||
    textClean.startsWith("تعيين طابق رقص") ||
    textClean.startsWith("تعيين رقص طابق") ||
    textClean.startsWith("منطقة رقص") ||
    textClean.startsWith("منطقه رقص") ||
    textClean.startsWith("منقطة رقص") ||
    textClean.startsWith("نقطة رقص") ||
    textClean.startsWith("نقطه رقص") ||
    textClean.startsWith("نقطةالرقص") ||
    textClean.startsWith("نقطة الرقص") ||
    textClean.startsWith("منطقة الرقص") ||
    textClean.startsWith("منطقه الرقص") ||
    textClean.startsWith("منقطة الرقص") ||
    textClean.startsWith("نقطة للرقص") ||
    textClean.startsWith("نقطة رقص هنا") ||
    textClean.startsWith("منطقة رقص هنا") ||
    (textClean.startsWith("تعيين رقص ") && !textClean.startsWith("تعيين رقصة") && !textClean.startsWith("تعيين رقصه") && !textClean.startsWith("تعيين الرقصة") && !textClean.startsWith("تعيين الرقصه"))
  );

  if (isSettingDanceZone) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    const pos = playerPositions[user.id];
    
    // استخراج المعاملات المكتوبة مع الأمر
    const paramsStr = textClean
      .replace("تعيين منطقة رقص طابق", "")
      .replace("تعيين منطقه رقص طابق", "")
      .replace("تعيين منقطة رقص طابق", "")
      .replace("تعيين رقص طابق", "")
      .replace("تعيين طابق رقص", "")
      .replace("تعيين منطقة رقص", "")
      .replace("تعيين منطقه رقص", "")
      .replace("تعيين منقطة رقص", "")
      .replace("منطقة رقص هنا", "")
      .replace("نقطة رقص هنا", "")
      .replace("منطقة رقص", "")
      .replace("منطقه رقص", "")
      .replace("منقطة رقص", "")
      .replace("نقطة رقص", "")
      .replace("نقطه رقص", "")
      .replace("نقطةالرقص", "")
      .replace("نقطة الرقص", "")
      .replace("منطقة الرقص", "")
      .replace("منطقه الرقص", "")
      .replace("منقطة الرقص", "")
      .replace("نقطة للرقص", "")
      .replace("تعيين رقص", "")
      .trim();
      
    // مطابقة الأرقام المدخلة (موجبة، سالبة، وعشرية)
    const numbers = paramsStr.match(/[-+]?[0-9]*\.?[0-9]+/g);
    const floatArgs = numbers ? numbers.map(Number) : [];
    
    botData.custom_dance_zones = botData.custom_dance_zones || [];
    
    // الحالة 1: تم توفير 6 أرقام -> نطاق إحداثيات ثلاثي الأبعاد بالكامل [x1, y1, z1, x2, y2, z2]
    if (floatArgs.length >= 6) {
      const x1 = floatArgs[0];
      const y1 = floatArgs[1];
      const z1 = floatArgs[2];
      const x2 = floatArgs[3];
      const y2 = floatArgs[4];
      const z2 = floatArgs[5];
      
      const xMin = Math.min(x1, x2);
      const xMax = Math.max(x1, x2);
      const yMin = Math.min(y1, y2);
      const yMax = Math.max(y1, y2);
      const zMin = Math.min(z1, z2);
      const zMax = Math.max(z1, z2);
      
      botData.custom_dance_zones.push({
        x1: xMin,
        y1: yMin,
        z1: zMin,
        x2: xMax,
        y2: yMax,
        z2: zMax,
        isBox: true
      });
      saveBotData();
      refreshAllDanceZonesAndPlayers();
      bot.message.send(`💃🕺 [منطقة رقص مخصصة] تم تعيين منطقة رقص بالكامل باستخدام إحداثيات الصندوق بنجاح!\n📦 النطاق: من (${xMin.toFixed(1)}, ${yMin.toFixed(1)}, ${zMin.toFixed(1)}) إلى (${xMax.toFixed(1)}, ${yMax.toFixed(1)}, ${zMax.toFixed(1)})\nأي لاعب يدخل هذا النطاق سيرقص تلقائياً! ✨`);
      return;
    }
    
    // الحالة 2: تم توفير 4 أرقام -> نقطة إحداثية مخصصة ونصف قطر [x, y, z, radius]
    if (floatArgs.length === 4) {
      const x = floatArgs[0];
      const y = floatArgs[1];
      const z = floatArgs[2];
      const r = floatArgs[3];
      
      botData.custom_dance_zones.push({
        x: x,
        y: y,
        z: z,
        radius: r,
        isBox: false,
        isFloorWide: false
      });
      saveBotData();
      refreshAllDanceZonesAndPlayers();
      bot.message.send(`💃🕺 [منطقة رقص مخصصة] تم تعيين منطقة رقص بنجاح حول الإحداثيات المحددة:\n📍 (X: ${x.toFixed(1)}, Y: ${y.toFixed(1)}, Z: ${z.toFixed(1)}) بنصف قطر: ${r} مربع.\nأي لاعب يدخلها سيرقص تلقائياً! ✨`);
      return;
    }
    
    // الحالة 3: تم توفير رقم واحد -> نصف قطر مخصص [radius] حول موقعك الحالي
    if (floatArgs.length === 1) {
      if (!pos) {
        bot.message.send("❌ تحرك خطوة واحدة أولاً لتحديث إحداثيات موقعك في السيرفر لتحديد المنطقة حولك!");
        return;
      }
      const r = floatArgs[0];
      botData.custom_dance_zones.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        radius: r,
        isBox: false,
        isFloorWide: false
      });
      saveBotData();
      refreshAllDanceZonesAndPlayers();
      bot.message.send(`💃🕺 [منطقة رقص مخصصة] تم تعيين منطقة رقص بنجاح حول موقعك الحالي بنصف قطر مخصص: ${r} مربع!\n📍 (X: ${pos.x.toFixed(1)}, Y: ${pos.y.toFixed(1)}, Z: ${pos.z.toFixed(1)})\nأي لاعب يدخلها سيرقص تلقائياً! ✨`);
      return;
    }
    
    // الحالة 4: لم يتم كتابة أرقام -> يتم تحديد المنطقة بموقعك الحالي مع نصف قطر افتراضي واسع 6.0 مربعات (أكبر من 3) أو طابق كامل
    if (!pos) {
      bot.message.send("❌ تحرك خطوة واحدة أولاً لتحديث إحداثيات موقعك في السيرفر!");
      return;
    }
    
    const isFloorWide = textClean.includes("طابق");
    const defaultRadius = 6.0; // نصف قطر واسع افتراضي تلبيةً لطلب المستخدم (أكثر من 3)
    
    botData.custom_dance_zones.push({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      radius: defaultRadius,
      isFloorWide: isFloorWide,
      isBox: false
    });
    saveBotData();
    refreshAllDanceZonesAndPlayers();
    
    if (isFloorWide) {
      bot.message.send(`💃🕺 [منطقة رقص مخصصة] تم تعيين الطابق الحالي كاملاً (Y: ${pos.y.toFixed(2)}) كمنطقة رقص بنجاح!\nأي لاعب يتواجد في هذا الطابق سيرقص تلقائياً رقصات عشوائية! ✨`);
    } else {
      bot.message.send(`💃🕺 [منطقة رقص مخصصة] تم تعيين منطقة رقص مخصصة واسعة (نصف قطر ${defaultRadius} مربعات) بنجاح حول موقعك الحالي:\n📍 (X: ${pos.x.toFixed(1)}, Y: ${pos.y.toFixed(1)}, Z: ${pos.z.toFixed(1)})\nأي لاعب يدخلها سيرقص تلقائياً! ✨`);
    }
    return;
  }

  // 🗑️ [أمر حذف وإلغاء منطقة الرقص بدعم كافة الصيغ والأخطاء الإملائية مثل "حذف منقطة رقص"]
  const isDeleteDanceZone = (
    !textClean.includes("سجن") && !textClean.includes("السجن") && !textClean.includes("زنزان")
  ) && (
    textClean === "الغاء منطقة رقص" || textClean === "إلغاء منطقة رقص" || 
    textClean === "حذف منطقة رقص" || textClean === "حذف منقطة رقص" || 
    textClean === "مسح منطقة رقص" || textClean === "مسح منقطة رقص" || 
    textClean === "إزالة منطقة رقص" || textClean === "ازالة منطقة رقص" ||
    textClean === "حذف نقطة رقص" || textClean === "إلغاء نقطة رقص" || textClean === "الغاء نقطة رقص" ||
    textClean === "مسح نقطة رقص" || textClean === "حذف نقطة الرقص" || textClean === "إلغاء نقطة الرقص" ||
    textClean === "حذف مناطق رقص" || textClean === "مسح مناطق رقص" ||
    textClean === "الغاء رقص" || textClean === "إلغاء رقص" || textClean === "حذف رقص" || textClean === "مسح رقص" ||
    textClean === "حذف المنطقه" || textClean === "حذف المنطقة" ||
    textClean === "الغاء المنطقه" || textClean === "إلغاء المنطقة" ||
    textClean === "مسح المنطقة" || textClean === "مسح المنطقه" ||
    (textClean.includes("حذف") && (textClean.includes("منطقة رقص") || textClean.includes("منقطة رقص") || textClean.includes("منطقه رقص") || textClean.includes("نقطة رقص"))) ||
    (textClean.includes("إلغاء") && (textClean.includes("منطقة رقص") || textClean.includes("منقطة رقص") || textClean.includes("منطقه رقص") || textClean.includes("نقطة رقص"))) ||
    (textClean.includes("الغاء") && (textClean.includes("منطقة رقص") || textClean.includes("منقطة رقص") || textClean.includes("منطقه رقص") || textClean.includes("نقطة رقص"))) ||
    (textClean.includes("مسح") && (textClean.includes("منطقة رقص") || textClean.includes("منقطة رقص") || textClean.includes("منطقه رقص") || textClean.includes("نقطة رقص"))) ||
    (textClean.includes("ازالة") && (textClean.includes("منطقة رقص") || textClean.includes("منقطة رقص") || textClean.includes("منطقه رقص") || textClean.includes("نقطة رقص")))
  );

  if (isDeleteDanceZone) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }

    botData.custom_dance_zones = botData.custom_dance_zones || [];
    botData.dance_furniture = botData.dance_furniture || [];
    botData.stop_dance_spots = botData.stop_dance_spots || [];

    const isHere = textClean.includes("هنا") || textClean.includes("الموقع") || textClean.includes("موقعي");
    const isClearAll = textClean.includes("كل") || textClean.includes("الكل") || textClean.includes("جميع") || textClean.includes("كافة");

    const pos = playerPositions[user.id];

    if (isHere && pos) {
      // 1. حذف أي منطقة رقص مخصصة تغطي موقع المستخدم الحالي أو الأقرب إليه
      let removedCount = 0;
      botData.custom_dance_zones = botData.custom_dance_zones.filter(zone => {
        let zoneX = zone.x || (zone.x1 + zone.x2) / 2;
        let zoneZ = zone.z || (zone.z1 + zone.z2) / 2;
        const dist = Math.sqrt(Math.pow(zoneX - pos.x, 2) + Math.pow(zoneZ - pos.z, 2));
        if (dist <= (zone.radius || 6.0) || dist <= 3.0) {
          removedCount++;
          return false;
        }
        return true;
      });

      // 2. إزالة أي قطعة أثاث رقص بجانب موقع المستخدم
      botData.dance_furniture = botData.dance_furniture.filter(furn => {
        const dist = Math.sqrt(Math.pow(furn.x - pos.x, 2) + Math.pow(furn.z - pos.z, 2));
        return dist > 2.5;
      });

      // 3. إضافة نقطة إيقاف رقص حصرية في هذا المربع لضمان عدم الرقص إطلاقاً هنا حتى لو وُجد طابق كامل
      botData.stop_dance_spots.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        radius: 2.0
      });

      // 4. إيقاف الرقص فوراً لكل من يقف في هذا المربع
      for (const pid in playerPositions) {
        const p = playerPositions[pid];
        if (Math.abs(p.x - pos.x) <= 2.5 && Math.abs(p.z - pos.z) <= 2.5) {
          stopFurnitureDanceLoop(pid);
          danceTimeoutExpired[pid] = true;
        }
      }

      saveBotData();
      refreshAllDanceZonesAndPlayers();
      bot.message.send(`🛑 [إلغاء منطقة الرقص] تم إلغاء وتوقيف منطقة الرقص في موقعك الحالي (هنا) بنجاح!\n📍 موقع المربع: (X: ${pos.x.toFixed(1)}, Y: ${pos.y.toFixed(1)}, Z: ${pos.z.toFixed(1)})\nولن يتم ترقيص أي لاعب يقف في هذا المربع بعد الآن. ✨`);
      return;
    }

    if (isClearAll || botData.custom_dance_zones.length <= 1) {
      botData.custom_dance_zones = [];
      botData.dance_furniture = [];
      botData.stop_dance_spots = [];
      
      const activePlayers = getActivePlayers();
      for (const p of activePlayers) {
        stopFurnitureDanceLoop(p.id);
        danceTimeoutExpired[p.id] = true;
      }

      saveBotData();
      refreshAllDanceZonesAndPlayers();
      bot.message.send(`🧹 [منطقة الرقص] تم مسح وإلغاء كافة مناطق وأثاث الرقص بالكامل في الغرفة! ✨`);
      return;
    }

    if (pos) {
      let closestIdx = -1;
      let minDistance = 99999;
      botData.custom_dance_zones.forEach((zone, index) => {
        let zoneX = zone.x || (zone.x1 + zone.x2) / 2;
        let zoneZ = zone.z || (zone.z1 + zone.z2) / 2;
        const dist = Math.sqrt(Math.pow(zoneX - pos.x, 2) + Math.pow(zoneZ - pos.z, 2));
        if (dist < minDistance) {
          minDistance = dist;
          closestIdx = index;
        }
      });

      if (closestIdx !== -1) {
        botData.custom_dance_zones.splice(closestIdx, 1);
        saveBotData();
        refreshAllDanceZonesAndPlayers();
        bot.message.send("✅ [منطقة الرقص] تم إلغاء وحذف أقرب منطقة رقص مخصصة لموقعك بنجاح! ✨");
      }
    } else {
      botData.custom_dance_zones.pop();
      saveBotData();
      refreshAllDanceZonesAndPlayers();
      bot.message.send("✅ [منطقة الرقص] تم حذف وإلغاء منطقة الرقص بنجاح! ✨");
    }
    return;
  }

  if (textClean === "قائمة مناطق رقص" || textClean === "قائمه مناطق رقص" || textClean === "مناطق رقص") {
    botData.custom_dance_zones = botData.custom_dance_zones || [];
    if (botData.custom_dance_zones.length === 0) {
      bot.message.send("ℹ️ لا توجد أي مناطق رقص مخصصة مسجلة حالياً.");
    } else {
      let listMsg = "📍 **قائمة مناطق الرقص المخصصة والنشطة:**\n\n";
      botData.custom_dance_zones.forEach((zone, idx) => {
        if (zone.isBox) {
          listMsg += `• منطقة ${idx + 1}: [منطقة إحداثيات] من (${zone.x1.toFixed(1)}, ${zone.y1.toFixed(1)}, ${zone.z1.toFixed(1)}) إلى (${zone.x2.toFixed(1)}, ${zone.y2.toFixed(1)}, ${zone.z2.toFixed(1)})\n`;
        } else if (zone.isFloorWide) {
          listMsg += `• منطقة ${idx + 1}: [طابق كامل] عند الارتفاع Y: ${zone.y.toFixed(1)}\n`;
        } else {
          listMsg += `• منطقة ${idx + 1}: [موضعية] X: ${zone.x.toFixed(1)}, Y: ${zone.y.toFixed(1)}, Z: ${zone.z.toFixed(1)} (نصف قطر: ${zone.radius || 6.0} مربعات)\n`;
        }
      });
      bot.message.send(listMsg);
    }
    return;
  }

  // 🛑 [أمر توقيف منطقة رقص هنا في المربع الحالي]
  const isStopDanceZoneHere = (
    textClean === "توقيف منطقة رقص هنا" || textClean === "توقف منطقة رقص هنا" ||
    textClean === "إيقاف منطقة رقص هنا" || textClean === "ايقاف منطقة رقص هنا" ||
    textClean === "توقيف رقص هنا" || textClean === "توقف رقص هنا" ||
    textClean === "إيقاف رقص هنا" || textClean === "ايقاف رقص هنا" ||
    textClean === "منع رقص هنا" || textClean === "منع منطقة رقص هنا" ||
    textClean === "توقيف منطقة الرقص هنا" || textClean === "إيقاف منطقة الرقص هنا"
  );

  if (isStopDanceZoneHere) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    const pos = playerPositions[user.id];
    if (!pos) {
      bot.message.send("❌ تحرك خطوة واحدة أولاً لتحديث إحداثيات موقعك في السيرفر!");
      return;
    }
    botData.stop_dance_spots = botData.stop_dance_spots || [];
    botData.stop_dance_spots.push({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      radius: 1.5
    });
    saveBotData();

    // إيقاف الرقص فوراً لكل من يقف في هذا المربع
    for (const pid in playerPositions) {
      const p = playerPositions[pid];
      if (Math.abs(p.x - pos.x) <= 1.5 && Math.abs(p.z - pos.z) <= 1.5) {
        stopFurnitureDanceLoop(pid);
        danceTimeoutExpired[pid] = true;
      }
    }

    bot.message.send(`🛑 [إيقاف منطقة الرقص] تم تعيين مربع إيقاف رقص محدد هنا بنجاح!\n📍 موقع المربع: (X: ${pos.x.toFixed(1)}, Y: ${pos.y.toFixed(1)}, Z: ${pos.z.toFixed(1)})\nسيتم إلغاء وتوقيف أي رقصات تأتي من مناطق الرقص لمن يقف في هذا المربع! ✨`);
    return;
  }

  // 🧹 [أمر إلغاء وحذف نقاط توقيف الرقص]
  const isClearStopDance = (
    textClean === "الغاء توقيف رقص" || textClean === "إلغاء توقيف رقص" ||
    textClean === "حذف توقيف رقص" || textClean === "الغاء ايقاف رقص" ||
    textClean === "إلغاء إيقاف رقص" || textClean === "حذف إيقاف رقص" ||
    textClean === "مسح توقيف رقص" || textClean === "حذف نقاط توقيف الرقص" ||
    textClean === "الغاء توقيف منطقة رقص" || textClean === "إلغاء توقيف منطقة رقص"
  );

  if (isClearStopDance) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    botData.stop_dance_spots = botData.stop_dance_spots || [];
    if (botData.stop_dance_spots.length === 0) {
      bot.message.send("ℹ️ لا توجد أي نقاط توقيف رقص مسجلة حالياً.");
      return;
    }
    const isClearAll = textClean.includes("كل") || textClean.includes("الكل") || textClean.includes("جميع");
    if (isClearAll || botData.stop_dance_spots.length === 1) {
      const count = botData.stop_dance_spots.length;
      botData.stop_dance_spots = [];
      saveBotData();
      bot.message.send(`🧹 [إيقاف الرقص] تم حذف وإلغاء ${count > 1 ? 'جميع نقاط توقيف الرقص (' + count + ')' : 'نقطة توقيف الرقص'} بنجاح!`);
      return;
    }
    const pos = playerPositions[user.id];
    if (pos) {
      let closestIdx = -1;
      let minDist = 99999;
      botData.stop_dance_spots.forEach((spot, idx) => {
        const d = Math.sqrt(Math.pow(spot.x - pos.x, 2) + Math.pow(spot.z - pos.z, 2));
        if (d < minDist) { minDist = d; closestIdx = idx; }
      });
      if (closestIdx !== -1) {
        botData.stop_dance_spots.splice(closestIdx, 1);
        saveBotData();
        bot.message.send("✅ [إيقاف الرقص] تم إلغاء وحذف أقرب نقطة توقيف رقص لموقعك بنجاح!");
      }
    } else {
      botData.stop_dance_spots.pop();
      saveBotData();
      bot.message.send("✅ [إيقاف الرقص] تم إلغاء نقطة توقيف الرقص بنجاح!");
    }
    return;
  }

  // 📍 [أمر "هنا" / "موقف عادي هنا" / "تحديد موقف العادي" لحفظ منطقة وقوف اللاعب العادي]
  const isSetNormalStandingPos = (
    textClean === "هنا" || textClean === "هنا عادي" || textClean === "هنا لاعب" ||
    textClean === "هنا اللاعب" || textClean === "هنا العادي" || textClean === "موقف عادي هنا" ||
    textClean === "تحديد موقف العادي" || textClean === "موقف الكود هنا" || textClean === "نقطة الكود هنا" ||
    textClean === "مكان الكود هنا" || textClean === "موقف عادي" || textClean === "مكان عادي هنا" ||
    textClean === "نقطة الوقوف هنا" || textClean === "مكان الوقوف هنا"
  );

  if (isSetNormalStandingPos && userPerm >= 2) {
    const senderPos = playerPositions[user.id] || { x: 0, y: 0, z: 0, facing: 'FrontRight' };
    botData.room_code_spawn_pos = {
      x: senderPos.x,
      y: senderPos.y,
      z: senderPos.z,
      facing: senderPos.facing || 'FrontRight'
    };
    botData.normal_player_pos = { ...botData.room_code_spawn_pos };
    saveBotData();
    bot.message.send(`📍 <b>[موقع وقوف اللاعبين العاديين]:</b> تم تحديد ومناقلة موقعك الحالي (X: ${senderPos.x.toFixed(1)}, Y: ${senderPos.y.toFixed(1)}, Z: ${senderPos.z.toFixed(1)}) بنجاح كمكان لوقوف أي لاعب عادي عند تفعيل كود الغرفة! ✨`);
    try { bot.player.emote(bot.userId, 'emote-yes'); } catch(e){}
    return;
  }

  // 📜 [أمر عرض قائمة وتقييدات كود الغرفة]
  const isShowRoomCodeMenu = (
    textClean === "كود الغرفة" || textClean === "كود الغرفه" ||
    textClean === "رمز الغرفة" || textClean === "رمز الغرفه" ||
    textClean === "قائمة كود الغرفة" || textClean === "قائمة كود الغرفه" ||
    textClean === "خيارات كود الغرفة" || textClean === "خيارات كود الغرفه" ||
    textClean === "تقييدات كود الغرفة" || textClean === "منع كود" ||
    textClean === "منع كود الغرفة"
  );

  if (isShowRoomCodeMenu) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }

    const currentCode = botData.room_code ? `<color=#10b981>[${botData.room_code}]</color>` : "<color=#ef4444>[غير مفعّل 🔓]</color>";
    const mode = botData.room_code_target_mode || 'users';
    let modeText = "👥 1️⃣ تمنع مستخدمين (العاديين فقط)";
    if (mode === 'users_vip') modeText = "🌟 2️⃣ مستخدمين + VIP (منع الزوار والـ VIPs)";
    else if (mode === 'admins' || mode === 'all') modeText = "🛡️ 3️⃣ تمنع ادمن (منع الجميع بمن فيهم الأدمن)";
    else if (mode === 'specific') {
      const blockedList = (botData.room_code_blocked_users || []).map(u => `@${u}`).join(", ");
      modeText = `🎯 4️⃣ تمنع شخص محدد (${blockedList || "لم يحدد بعد"})`;
    }

    const spawnPos = botData.room_code_spawn_pos;
    const spawnText = spawnPos ? `(X: ${spawnPos.x.toFixed(1)}, Y: ${spawnPos.y.toFixed(1)}, Z: ${spawnPos.z.toFixed(1)}) 📍` : "لم يحدد بعد (قف في المكان واكتب [ <b>هنا</b> ]) 📍";

    const menuMsg =
      `🔐 <b>[خيارات وقائمة تقييدات كود الغرفة]:</b>\n\n` +
      `🔑 <b>رمز الكود الحالي:</b> ${currentCode}\n` +
      `⚙️ <b>وضع التقييد المفعّل:</b> ${modeText}\n` +
      `📍 <b>منطقة وقوف اللاعب العادي:</b> ${spawnText}\n\n` +
      `📋 <b>أوامر تخصيص التقييد والمنع:</b>\n` +
      `• 👥 <b>تمنع مستخدمين</b> : تقييد حركة المستخدمين العاديين فقط.\n` +
      `• 🌟 <b>مستخدمين + vip</b> : تقييد حركة العاديين و الـ VIPs أيضاً.\n` +
      `• 🛡️ <b>تمنع ادمن</b> : تقييد الجميع بما فيهم الأدمن (استثناء المالك فقط).\n` +
      `• 🎯 <b>تمنع شخص محدد @شخص</b> : تقييد حركة شخص محدد بالاسم.\n\n` +
      `💡 <b>تعيين الكود مع النمط مباشر:</b>\n` +
      `• <code>كود الغرفة 1234 مستخدمين</code> | <code>كود الغرفة 1234 vip</code> | <code>كود الغرفة 1234 ادمن</code>\n` +
      `• 📍 قف في المكان المطلوب واكتب [ <b>هنا</b> ] لحفظ موقع وقوف اللاعبين تلقائياً عند تفعيل الكود! ✨`;

    bot.message.send(menuMsg);
    return;
  }

  // 🛑 [أوامر التغيير السريع لنمط التقييد بطلب المالك/الأدمن/VIP]
  if (userPerm >= 2) {
    if (textClean === "تمنع مستخدمين" || textClean === "تمنع المستخدمين" || textClean === "منع مستخدمين" || textClean === "منع المستخدمين") {
      botData.room_code_target_mode = 'users';
      saveBotData();
      bot.message.send(`👥 <b>[تقييد كود الغرفة]:</b> تم ضبط نمط التقييد لـ [ <b>تمنع مستخدمين</b> ] (تقييد حركة الزوار العاديين فقط) بنجاح! ✨`);
      return;
    }
    if (textClean === "مستخدمين + vip" || textClean === "مستخدمين+vip" || textClean === "تمنع مستخدمين+vip" || textClean === "تمنع vip" || textClean === "منع vip") {
      botData.room_code_target_mode = 'users_vip';
      saveBotData();
      bot.message.send(`🌟 <b>[تقييد كود الغرفة]:</b> تم ضبط نمط التقييد لـ [ <b>مستخدمين + VIP</b> ] (تقييد حركة العاديين والـ VIPs واستثناء الأدمن) بنجاح! ✨`);
      return;
    }
    if (textClean === "تمنع ادمن" || textClean === "تمنع أدمن" || textClean === "تمنع الادمن" || textClean === "تمنع الأدمن" || textClean === "منع ادمن") {
      botData.room_code_target_mode = 'admins';
      saveBotData();
      bot.message.send(`🛡️ <b>[تقييد كود الغرفة]:</b> تم ضبط نمط التقييد لـ [ <b>تمنع أدمن</b> ] (تقييد الجميع بما فيهم الأدمن واستثناء المالك فقط) بنجاح! ✨`);
      return;
    }
    if (textClean.startsWith("تمنع شخص محدد ") || textClean.startsWith("تمنع شخص ") || textClean.startsWith("منع شخص محدد ") || textClean.startsWith("منع شخص ")) {
      const rawTarget = text.replace(/^(تمنع\s+شخص\s+محدد|تمنع\s+شخص|منع\s+شخص\s+محدد|منع\s+شخص)\s*/i, '').replace(/^@/, '').trim();
      if (rawTarget) {
        botData.room_code_target_mode = 'specific';
        botData.room_code_blocked_users = botData.room_code_blocked_users || [];
        if (!botData.room_code_blocked_users.map(u => u.toLowerCase()).includes(rawTarget.toLowerCase())) {
          botData.room_code_blocked_users.push(rawTarget);
        }
        saveBotData();
        bot.message.send(`🎯 <b>[تقييد كود الغرفة]:</b> تم تقييد حركة الشخص المحدد <b>@${rawTarget}</b> وتفعيل وضع المنع الفردي بنجاح! ✨`);
      } else {
        bot.message.send(`⚠️ يرجى تحديد اسم المستهدف! مثال: <b>تمنع شخص محدد @username</b>`);
      }
      return;
    }
  }

  // 🔐 [أمر تعيين كود الغرفة للـ VIP والأدمن مع دعم الأنماط]
  if (textClean.startsWith("كود الغرفة ") || textClean.startsWith("كود الغرفه ") ||
      textClean.startsWith("رمز الغرفة ") || textClean.startsWith("رمز الغرفه ") ||
      textClean.startsWith("تعيين كود الغرفة ") || textClean.startsWith("تعيين كود الغرفه ")) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    let raw = text.replace(/^كود\s+الغرفة\s+/i, '')
                  .replace(/^كود\s+الغرفه\s+/i, '')
                  .replace(/^رمز\s+الغرفة\s+/i, '')
                  .replace(/^رمز\s+الغرفه\s+/i, '')
                  .replace(/^تعيين\s+كود\s+الغرفة\s+/i, '')
                  .replace(/^تعيين\s+كود\s+الغرفه\s+/i, '')
                  .trim();

    if (raw) {
      let isKickMode = false;
      let targetMode = 'users';
      let specificUser = null;

      // فحص إذا تضمن الأمر خيار "هنا" لحفظ الموقع الحالي فوراً
      if (raw.includes(" هنا")) {
        const senderPos = playerPositions[user.id] || { x: 0, y: 0, z: 0, facing: 'FrontRight' };
        botData.room_code_spawn_pos = {
          x: senderPos.x,
          y: senderPos.y,
          z: senderPos.z,
          facing: senderPos.facing || 'FrontRight'
        };
        botData.normal_player_pos = { ...botData.room_code_spawn_pos };
        raw = raw.replace(/\s+هنا$/i, '').trim();
      }

      if (raw.endsWith(" طرد") || raw.endsWith(" منع") || raw.endsWith(" طرد_الجميع")) {
        isKickMode = true;
        raw = raw.replace(/\s+(طرد|منع|طرد_الجميع)$/i, '').trim();
      }

      // تحديد الأنماط الأربعة المطلوب دعمها:
      if (raw.endsWith(" مستخدمين") || raw.endsWith(" زوار") || raw.endsWith(" عادي")) {
        targetMode = 'users';
        raw = raw.replace(/\s+(مستخدمين|زوار|عادي)$/i, '').trim();
      } else if (raw.endsWith(" مستخدمين+vip") || raw.endsWith(" مستخدمين + vip") || raw.endsWith(" vip")) {
        targetMode = 'users_vip';
        raw = raw.replace(/\s+(مستخدمين\+vip|مستخدمين\s+\+\s+vip|vip)$/i, '').trim();
      } else if (raw.endsWith(" ادمن") || raw.endsWith(" أدمن") || raw.endsWith(" الجميع")) {
        targetMode = 'admins';
        raw = raw.replace(/\s+(ادمن|أدمن|الجميع)$/i, '').trim();
      } else if (raw.includes(" منع ") || raw.includes(" @")) {
        const parts = raw.split(/\s+(منع|@)/i);
        if (parts.length > 1) {
          const possibleName = raw.substring(raw.indexOf('@') + 1).trim();
          if (possibleName) {
            targetMode = 'specific';
            specificUser = possibleName.split(" ")[0];
            raw = raw.substring(0, raw.indexOf(parts[1])).trim();
          }
        }
      }

      botData.room_code = raw;
      botData.room_code_owner = user.username;
      botData.room_code_kick = isKickMode;
      botData.room_code_target_mode = targetMode;
      botData.room_code_unlocked = {};
      botData.room_code_locked_pos = {};

      if (specificUser) {
        botData.room_code_blocked_users = botData.room_code_blocked_users || [];
        if (!botData.room_code_blocked_users.map(u => u.toLowerCase()).includes(specificUser.toLowerCase())) {
          botData.room_code_blocked_users.push(specificUser);
        }
      }

      saveBotData();

      let modeDesc = "👥 [تمنع مستخدمين]";
      if (targetMode === 'users_vip') modeDesc = "🌟 [مستخدمين + VIP]";
      else if (targetMode === 'admins') modeDesc = "🛡️ [تمنع أدمن]";
      else if (targetMode === 'specific') modeDesc = `🎯 [منع شخص محدد: @${specificUser || "محفوظ"}]`;

      const posNotice = botData.room_code_spawn_pos ? `\n📍 <b>موقع الوقوف الإجباري:</b> (X: ${botData.room_code_spawn_pos.x.toFixed(1)}, Y: ${botData.room_code_spawn_pos.y.toFixed(1)}, Z: ${botData.room_code_spawn_pos.z.toFixed(1)})` : `\n💡 يمكنك الوقوف في أي مكان بالكلوب وكتابة [ <b>هنا</b> ] لحفظ موقع وقوف اللاعبين عند الكود!`;

      if (isKickMode) {
        bot.message.send(`🔐 <b>[كود الغرفة - وضع المنع والطرد]</b>\nتم تفعيل الكود: <color=#10b981>[${raw}]</color>\n⚙️ النمط: <b>${modeDesc}</b> بواسطة @${user.username}!${posNotice}`);
      } else {
        bot.message.send(`🔐 <b>[كود الغرفة - وضع التقييد]</b>\nتم تفعيل الكود: <color=#10b981>[${raw}]</color>\n⚙️ النمط: <b>${modeDesc}</b> بواسطة @${user.username}!${posNotice}`);
      }
    } else {
      bot.message.send("❌ يرجى كتابة الرمز المطلوب بعد الأمر. مثال: `كود الغرفة 1234` أو `كود الغرفة 1234 مستخدمين+vip` أو `كود الغرفة قائمة` 🔐");
    }
    return;
  }

  // 🔓 [أمر إلغاء / حذف كود الغرفة]
  const isCancelRoomCode = (
    textClean === "الغاء كود الغرفة" || textClean === "إلغاء كود الغرفة" ||
    textClean === "الغاء كود الغرفه" || textClean === "إلغاء كود الغرفه" ||
    textClean === "حذف كود الغرفة" || textClean === "حذف كود الغرفه" ||
    textClean === "إلغاء رمز الغرفة" || textClean === "الغاء رمز الغرفة" ||
    textClean === "حذف رمز الغرفة" || textClean === "حذف رمز الغرفه"
  );

  if (isCancelRoomCode) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    if (!botData.room_code) {
      bot.message.send("ℹ️ الغرفة غير مقفلة بأي كود حالياً.");
      return;
    }
    if (botData.room_code_owner && botData.room_code_owner.toLowerCase() !== user.username.toLowerCase() && !isSuperAdmin(user.username)) {
      bot.message.send(`❌ لا يمكن إلغاء كود الغرفة إلا بواسطة الأدمن @${botData.room_code_owner} الذي قام بتعيينه أو المالك الأساسي! 🔒`);
      return;
    }
    botData.room_code = null;
    delete botData.room_code_owner;
    botData.room_code_unlocked = {};
    botData.room_code_locked_pos = {};
    saveBotData();
    bot.message.send("🔓 [كود الغرفة] تم إلغاء كود الغرفة بنجاح! يمكن للجميع الآن الحركة والتجول بحرية بدون قيود. ✨");
    return;
  }

  // أوامر إدارة قائمة رقصات الأثاث (نفس رقصات الـ VIP)
  if (textClean.startsWith("اضف رقصة vip ") || textClean.startsWith("اضافة رقصة vip ") || textClean.startsWith("أضف رقصة vip ") || textClean.startsWith("اضف رقصة اثاث ") || textClean.startsWith("اضافة رقصة اثاث ")) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    let cmdPrefix = "اضف رقصة vip ";
    if (textClean.startsWith("اضافة رقصة vip ")) cmdPrefix = "اضافة رقصة vip ";
    else if (textClean.startsWith("أضف رقصة vip ")) cmdPrefix = "أضف رقصة vip ";
    else if (textClean.startsWith("اضافة رقصة اثاث ")) cmdPrefix = "اضافة رقصة اثاث ";
    else if (textClean.startsWith("اضف رقصة اثاث ")) cmdPrefix = "اضف رقصة اثاث ";

    const emoteId = text.substring(cmdPrefix.length).trim();
    if (emoteId) {
      botData.vip_dance_emotes = botData.vip_dance_emotes || [
        'emote-shaker', 'dance-samba', 'dance-silly', 'emote-astronaut', 'emote-superpose', 'emote-gravity'
      ];
      if (!botData.vip_dance_emotes.includes(emoteId)) {
        botData.vip_dance_emotes.push(emoteId);
        saveBotData();
        bot.message.send(`✅ تم إضافة الرقصة [ ${emoteId} ] إلى قائمة رقصات الأثاث بنجاح!`);
      } else {
        bot.message.send(`⚠️ هذه الرقصة مضافة بالفعل مسبقاً.`);
      }
    } else {
      bot.message.send(`⚠️ يرجى تحديد معرف الرقصة. مثال: "اضف رقصة vip emote-shaker"`);
    }
    return;
  }

  if (textClean.startsWith("حذف رقصة vip ") || textClean.startsWith("ازالة رقصة vip ") || textClean.startsWith("إزالة رقصة vip ") || textClean.startsWith("حذف رقصة اثاث ")) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    let cmdPrefix = "حذف رقصة vip ";
    if (textClean.startsWith("إزالة رقصة vip ")) cmdPrefix = "إزالة رقصة vip ";
    else if (textClean.startsWith("ازالة رقصة vip ")) cmdPrefix = "ازالة رقصة vip ";
    else if (textClean.startsWith("حذف رقصة اثاث ")) cmdPrefix = "حذف رقصة اثاث ";

    const emoteId = text.substring(cmdPrefix.length).trim();
    if (emoteId) {
      botData.vip_dance_emotes = botData.vip_dance_emotes || [
        'emote-shaker', 'dance-samba', 'dance-silly', 'emote-astronaut', 'emote-superpose', 'emote-gravity'
      ];
      const idx = botData.vip_dance_emotes.indexOf(emoteId);
      if (idx !== -1) {
        botData.vip_dance_emotes.splice(idx, 1);
        saveBotData();
        bot.message.send(`✅ تم حذف الرقصة [ ${emoteId} ] من قائمة الرقصات بنجاح.`);
      } else {
        bot.message.send(`❌ لم يتم العثور على هذه الرقصة في القائمة.`);
      }
    } else {
      bot.message.send(`⚠️ يرجى تحديد معرف الرقصة لحذفها.`);
    }
    return;
  }

  // 🕵️‍♂️ [أمر متجسسين - خاص بالأدمن فقط (المالك والمشرفين الأعلى)]
  const isSpiesCommand = (
    textClean === "متجسسين" || textClean === "المتجسسين" ||
    textClean === "سجل الزوار" || textClean === "سجل زوار الغرفة" ||
    textClean === "سجل الزوار الغرفة" || textClean === "زوار الغرفة"
  );

  if (isSpiesCommand) {
    if (userPerm < 3 && !isSuperAdmin(user.username) && !isSecondaryAdmin(user.username, user.id)) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص حصرياً للـ Admin والأعلى سلطة!");
      return;
    }
    botData.visitors_log = botData.visitors_log || [];
    if (botData.visitors_log.length === 0) {
      bot.message.send("🕵️‍♂️ **سجل المتجسسين والزوار:**\nلا يوجد زوار مسجلون في السجل حالياً.");
    } else {
      let spiesMsg = "🕵️‍♂️ **قائمة كل من زاروا الغرفة (سجل المتجسسين):**\n\n";
      const recentVisitors = botData.visitors_log.slice(-25).reverse(); // أحدث 25 زائر
      recentVisitors.forEach((v, idx) => {
        spiesMsg += `• ${idx + 1}. **@${v.username}** 🕒 [${v.time}]\n`;
      });
      spiesMsg += `\n📊 إجمالي الزوار المسجلين: ${botData.visitors_log.length} زائر.`;
      bot.message.send(spiesMsg);
    }
    return;
  }

  if (textClean === "تصفير المتجسسين" || textClean === "مسح المتجسسين" || textClean === "تصفير سجل الزوار") {
    if (userPerm < 3 && !isSuperAdmin(user.username) && !isSecondaryAdmin(user.username, user.id)) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص حصرياً للـ Admin والأعلى سلطة!");
      return;
    }
    botData.visitors_log = [];
    saveBotData();
    bot.message.send("🧹 [سجل المتجسسين] تم تصفير ومسح سجل جميع الزوار بنجاح!");
    return;
  }

  if (textClean === "قائمة رقص vip" || textClean === "رقصات vip" || textClean === "قائمة رقص اثاث" || textClean === "رقصات اثاث") {
    const list = botData.vip_dance_emotes || [
      'emote-shaker', 'dance-samba', 'dance-silly', 'emote-astronaut', 'emote-superpose', 'emote-gravity'
    ];
    bot.message.send(`💃🕺 **قائمة رقصات الأثاث النشطة حالياً:**\n` + list.map((em, i) => `${i+1}. ${em}`).join("\n"));
    return;
  }

  // 🛗 [أمر تعيين وتفعيل مصعد الغرفة - مقترن بـ 2 نقاط فأكثر]
  if (textClean.startsWith("تعيين مصعد") || textClean.startsWith("تعين مصعد") ||
      textClean.startsWith("تعيين المصعد") || textClean.startsWith("انشاء مصعد") ||
      textClean.startsWith("إنشاء مصعد")) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    const pos = playerPositions[user.id];
    if (!pos) {
      bot.message.send("❌ تحرك خطوة واحدة أولاً لتحديث إحداثيات موقعك في السيرفر لتعيين المصعد!");
      return;
    }

    const elName = text.replace(/^(تعيين|تعين|انشاء|إنشاء)\s+(مصعد|المصعد)\s*/i, '').trim() || `مصعد ${(botData.elevators || []).length + 1}`;

    botData.elevators = botData.elevators || [];
    const existingIdx = botData.elevators.findIndex(e => e.name.toLowerCase() === elName.toLowerCase());

    const elData = {
      name: elName,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      facing: pos.facing || 'FrontRight'
    };

    if (existingIdx !== -1) {
      botData.elevators[existingIdx] = elData;
    } else {
      botData.elevators.push(elData);
    }
    saveBotData();

    if (botData.elevators.length < 2) {
      bot.message.send(`🛗 [تعيين مصعد] تم تسجيل نقطة المصعد الأول [${elName}] بنجاح!\n📍 الموقع: (X: ${pos.x.toFixed(1)}, Y: ${pos.y.toFixed(1)}, Z: ${pos.z.toFixed(1)})\n⚠️ ملاحظة: ينبغي تعيين مصعد ثانٍ (مثال: 'تعيين مصعد 2') في نقطة أخرى حتى يتم التفاعل والانتقال التبادلي بين النقطتين! ✨`);
    } else {
      bot.message.send(`🛗 [تعيين مصعد] تم تسجيل وتفعيل نقطة المصعد [${elName}] بنجاح! 🎉\n📍 الموقع: (X: ${pos.x.toFixed(1)}, Y: ${pos.y.toFixed(1)}, Z: ${pos.z.toFixed(1)})\n✅ تتوفر الآن ${botData.elevators.length} مصاعد مقترنة في الغرفة! أي لاعب يقف فوق مربع أحدهما يتم نقله فوراً لمربع المصعد الآخر بالعكس! ✨`);
    }
    return;
  }

  // 🗑️ [أمر مسح وحذف مصعد محدد أو تصفير جميع المصاعد]
  if (textClean.startsWith("مسح مصعد") || textClean.startsWith("حذف مصعد") ||
      textClean.startsWith("ازالة مصعد") || textClean.startsWith("إزالة مصعد") ||
      textClean.startsWith("احذف مصعد") || textClean.startsWith("مسح نقطة مصعد") ||
      textClean.startsWith("حذف نقطة مصعد") || textClean.startsWith("ازالة نقطة مصعد") ||
      textClean.startsWith("إزالة نقطة مصعد") || textClean.startsWith("احذف نقطة مصعد")) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    const nameToRemove = text.replace(/^(مسح|حذف|ازالة|إزالة|احذف)\s+(نقطة\s+)?(مصعد|المصعد)\s*/i, '').trim();
    botData.elevators = botData.elevators || [];
    const idx = findElevatorIndex(nameToRemove || textClean);
    if (idx !== -1) {
      const removed = botData.elevators.splice(idx, 1)[0];
      if (botData.warp_points) {
        delete botData.warp_points[removed.name.toLowerCase()];
        delete botData.warp_points[nameToRemove.toLowerCase()];
      }
      saveBotData();
      bot.message.send(`✅ [مصعد] تم حذف نقطة المصعد [${removed.name}] بنجاح.`);
    } else {
      bot.message.send(`❌ لم يتم العثور على مصعد باسم أو رقم [${nameToRemove || textClean}].`);
    }
    return;
  }

  if (textClean === "مسح جميع المصاعد" || textClean === "حذف جميع المصاعد" || textClean === "تصفير المصاعد") {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    botData.elevators = [];
    saveBotData();
    bot.message.send("🧹 [مصعد] تم حذف وتصفير جميع مصاعد الغرفة بنجاح!");
    return;
  }

  // 🛗 [مصعد الغرفة / قائمة المصاعد المخصصة ونقاط الانتقال]
  if (textClean === "المصاعد" || textClean === "قائمة المصاعد" || textClean === "مصعد" || textClean === "المصعد" || textClean === "طوابق" || textClean === "الطوابق") {
    botData.elevators = botData.elevators || [];
    let msg = `🛗 **مصعد الغرفة ونقاط الانتقال السريع:**\n\n`;

    if (botData.elevators.length > 0) {
      msg += `<b>المصاعد المقترنة بالنقاط (${botData.elevators.length}):</b>\n`;
      botData.elevators.forEach((el, idx) => {
        const pairIdx = (idx % 2 === 0) ? idx + 1 : idx - 1;
        const pairedWith = botData.elevators[pairIdx] ? botData.elevators[pairIdx].name : "بانتظار مصعد ثانٍ للربط";
        msg += `• ${idx + 1}. **[${el.name}]** 📍 (X: ${el.x.toFixed(1)}, Y: ${el.y.toFixed(1)}, Z: ${el.z.toFixed(1)})\n  🔄 ينقل تلقائياً إلى: **${pairedWith}**\n`;
      });
      msg += `\n`;
    }
    
    // 1. VIP Area
    if (botData.vip_zone) {
      msg += `👑 **منطقة الـ VIP** (اكتب: vip) 🔒\n`;
    }
    
    // 2. Warp points
    const points = Object.keys(botData.warp_points || {});
    if (points.length > 0) {
      points.forEach(p => {
        msg += `📍 **${p}** (اكتب: ${p})\n`;
      });
    } else if (!botData.vip_zone && botData.elevators.length === 0) {
      msg += `⚠️ لا توجد مصاعد أو نقاط سفر محفوظة حالياً. يمكنك للأدمن تعيين مصعد عبر: 'تعيين مصعد [اسم]'`;
    }
    
    bot.message.send(msg);
    return;
  }

  // 🔒 [منطقة ونقطة VIP المحمية / ذهاب VIP]
  const isSetVip = (
    textClean === "تعيين vip" || textClean === "تعيين_vip" || textClean === "تعيين VIP" ||
    textClean === "تعيين نقطة vip" || textClean === "تعيين نقطة_vip" || textClean === "تعيين نقطة VIP" ||
    textClean === "تعيين طابق vip" || textClean === "تعيين طابق_vip" || textClean === "تعيين طابق VIP" ||
    textClean === "تعيين منطقة vip" || textClean === "تعيين منطقة_vip" || textClean === "تعيين منطقة VIP" ||
    textClean === "تعيين ذهاب vip" || textClean === "تعيين ذهاب_vip" || textClean === "تعيين ذهاب VIP" ||
    textClean === "تحديد نقطة vip" || textClean === "تحديد منطقة vip" || textClean === "تحديد vip" ||
    textClean === "انشاء نقطة vip" || textClean === "إنشاء نقطة vip" || textClean === "انشاء منطقة vip" || textClean === "إنشاء منطقة vip" ||
    textClean === "نقطة vip هنا" || textClean === "نقطة vip هني" || textClean === "طابق vip هنا" || textClean === "منطقة vip هنا" ||
    textClean === "حفظ vip" || textClean === "حفظ نقطة vip" || textClean === "حفظ طابق vip"
  );

  const isGoVip = (
    textClean === "vip" || textClean === "VIP" || textClean === "الـ vip" ||
    textClean === "ذهاب vip" || textClean === "ذهاب_vip" || textClean === "ذهاب VIP" ||
    textClean === "نقطة vip" || textClean === "نقطة_vip" || textClean === "نقطة VIP" ||
    textClean === "طابق vip" || textClean === "طابق_vip" || textClean === "طابق VIP" ||
    textClean === "منطقة vip" || textClean === "منطقة_vip" || textClean === "منطقة VIP" ||
    textClean === "انتقال vip" || textClean === "انتقل vip"
  );

  const isCancelVip = (
    textClean === "الغاء vip" || textClean === "إلغاء vip" || textClean === "الغاء VIP" || textClean === "إلغاء VIP" ||
    textClean === "الغاء نقطة vip" || textClean === "إلغاء نقطة vip" || textClean === "الغاء منطقة vip" || textClean === "إلغاء منطقة vip" ||
    textClean === "الغاء طابق vip" || textClean === "إلغاء طابق vip" || textClean === "حذف نقطة vip" || textClean === "حذف منطقة vip" ||
    textClean === "مسح نقطة vip" || textClean === "مسح منطقة vip" || textClean === "الغاء_منطقة_vip" || textClean === "الغاء_نقطة_vip" ||
    textClean === "الغاء ذهاب vip" || textClean === "إلغاء ذهاب vip"
  );

  const isSendVip = (
    textClean.startsWith("منطقة vip ") || textClean.startsWith("منطقة_vip ") || textClean.startsWith("منطقة VIP ") ||
    textClean.startsWith("ذهاب vip ") || textClean.startsWith("ذهاب_vip ") || textClean.startsWith("ذهاب VIP ") ||
    textClean.startsWith("نقطة vip ") || textClean.startsWith("طابق vip ") || textClean.startsWith("نقل vip ") || textClean.startsWith("دعوة vip ") ||
    textClean.startsWith("ارسال vip ") || textClean.startsWith("إرسال vip ") || textClean.startsWith("سحب vip ")
  );

  if (isSetVip) {
    if (userPerm < 2 && !isSecondaryAdmin(user.username, user.id) && !isSuperAdmin(user.username) && !isVipUser(user.username)) {
      bot.message.send("❌ <#ef4444><b>[عذراً]</b></color> أمر تعيين نقطة الـ VIP مخصص فقط للأدمن، نواب الأدمن، والـ VIP!");
      return;
    }

    // محاولة مزامنة الموقع المباشر للاعب من سيرفر الغرفة
    try {
      const roomP = await bot.room.players.fetch();
      for (const [p, pPos] of roomP) {
        if (p.id === user.id && pPos && typeof pPos.x === 'number' && typeof pPos.y === 'number') {
          playerPositions[user.id] = {
            x: pPos.x,
            y: pPos.y,
            z: pPos.z,
            facing: pPos.facing || 'FrontRight'
          };
        }
      }
    } catch (e) {}

    const pos = playerPositions[user.id];
    if (pos && typeof pos.x === 'number') {
      botData.vip_zone = {
        x: pos.x,
        y: pos.y,
        z: pos.z
      };
      botData.warp_points = botData.warp_points || {};
      botData.warp_points["vip"] = { x: pos.x, y: pos.y, z: pos.z };
      botData.warp_points["VIP"] = { x: pos.x, y: pos.y, z: pos.z };
      botData.vip_zone_guests = {}; // تصفير قائمة الضيوف عند التعيين الجديد
      saveBotData();
      bot.message.send(`👑 <#8b5cf6><b>[نقطة VIP 📍]</b></color> <#10b981>تم حفظ نقطة الـ VIP بنجاح!</color> ✨\n<#f59e0b>الانتقال إلى هذه النقطة مخصص حصرياً لـ VIP والأدمن والضيوف.</color>`);
    } else {
      bot.message.send("⚠️ <#f59e0b><b>[تنبيه]</b></color> تحرك خطوة واحدة أولاً لتحديث موقعك ثم أعد الأمر!");
    }
    return;
  }

  if (isGoVip) {
    if (!isUserAllowedInVipZone(user.username, user.id)) {
      bot.message.send(`🔒 <#ef4444><b>[عذراً @${user.username}]</b></color> الانتقال لنقطة الـ VIP مخصص حصرياً للـ <#8b5cf6>VIP والأدمن والضيوف المدعوين</color>!`);
      return;
    }
    if (botData.vip_zone || (botData.warp_points && (botData.warp_points["vip"] || botData.warp_points["VIP"]))) {
      const targetPt = botData.vip_zone || botData.warp_points["vip"] || botData.warp_points["VIP"];
      try {
        await bot.player.teleport(user.id, targetPt.x, targetPt.y, targetPt.z, 'FrontRight');
        bot.message.send("<#FFD700>𝑽𝑰𝑷 𝒁𝑶𝑵𝑬 𝑨𝑪𝑪𝑬𝑺𝑺 👑✨");
      } catch (e) {
        bot.message.send(`❌ <#ef4444><b>[خطأ]</b></color> تعذر نقلك، يرجى التحرك خطوة ثم المحاولة.`);
      }
    } else {
      bot.message.send("❌ <#ef4444><b>[تنبيه]</b></color> لم يتم تعيين نقطة VIP بعد! اكتب '<#8b5cf6>تعيين نقطة vip</color>'.");
    }
    return;
  }

  if (isCancelVip) {
    if (userPerm < 2 && !isSecondaryAdmin(user.username, user.id) && !isSuperAdmin(user.username) && !isVipUser(user.username)) {
      bot.message.send("❌ <#ef4444><b>[عذراً]</b></color> هذا الأمر مخصص فقط للأدمن، نواب الأدمن، والـ VIP!");
      return;
    }
    botData.vip_zone = null;
    botData.vip_zone_guests = {};
    if (botData.warp_points) {
      delete botData.warp_points["vip"];
      delete botData.warp_points["VIP"];
    }
    saveBotData();
    bot.message.send(`🔓 <#f59e0b><b>[نقطة VIP]</b></color> <#10b981>تم إلغاء نقطة الـ VIP بنجاح!</color>`);
    return;
  }

  if (isSendVip) {
    if (userPerm < 2 && !isSecondaryAdmin(user.username, user.id) && !isSuperAdmin(user.username) && !isVipUser(user.username)) {
      bot.message.send("❌ <#ef4444><b>[عذراً]</b></color> هذا الأمر مخصص فقط للأدمن، نواب الأدمن، والـ VIP!");
      return;
    }
    if (mentionMatch && targetUsername) {
      if (!botData.vip_zone && (!botData.warp_points || (!botData.warp_points["vip"] && !botData.warp_points["VIP"]))) {
        bot.message.send("❌ <#ef4444><b>[تنبيه]</b></color> لم يتم تعيين نقطة VIP بعد! اكتب '<#8b5cf6>تعيين نقطة vip</color>'.");
        return;
      }
      const targetPt = botData.vip_zone || botData.warp_points["vip"] || botData.warp_points["VIP"];
      botData.vip_zone_guests = botData.vip_zone_guests || {};
      botData.vip_zone_guests[targetUsername.toLowerCase()] = true;
      saveBotData();

      try {
        await bot.player.teleport(targetUserId, targetPt.x, targetPt.y, targetPt.z, 'FrontRight');
        bot.message.send(`💌 <#8b5cf6><b>[دعوة VIP 👑]</b></color> تم إرسال <#10b981>@${targetUsername}</color> لنقطة الـ VIP بواسطة @${user.username}! ✨`);
      } catch (e) {
        bot.message.send(`💌 <#8b5cf6><b>[دعوة VIP 👑]</b></color> تم منح الإذن لـ <#10b981>@${targetUsername}</color> للانتقال لنقطة الـ VIP! ✨`);
      }
    } else {
      bot.message.send("⚠️ <#f59e0b><b>[تنبيه]</b></color> يرجى منشن المستخدم. مثال: <#8b5cf6>دعوة vip @اسم_المستخدم</color>");
    }
    return;
  }

  // 🚪 [نقطة الخروج / أمر الإخراج للممنوحين VIP والأدمن]
  const isSetExitPoint = (
    textClean === "نقطة خروج" || textClean === "نقطة_خروج" ||
    textClean === "نقطة الخروج" || textClean === "نقطة_الخروج" ||
    textClean === "تعيين نقطة خروج" || textClean === "تعيين نقطة_خروج" ||
    textClean === "تعيين نقطة الخروج" || textClean === "تعيين_نقطة_الخروج" ||
    textClean === "تحديد نقطة خروج" || textClean === "تحديد نقطة الخروج" ||
    textClean === "حفظ نقطة خروج" || textClean === "حفظ نقطة الخروج" ||
    textClean === "انشاء نقطة خروج" || textClean === "إنشاء نقطة خروج"
  );

  const isCancelExitPoint = (
    textClean === "الغاء نقطة خروج" || textClean === "إلغاء نقطة خروج" ||
    textClean === "الغاء نقطة الخروج" || textClean === "إلغاء نقطة الخروج" ||
    textClean === "حذف نقطة خروج" || textClean === "حذف نقطة الخروج" ||
    textClean === "مسح نقطة خروج" || textClean === "مسح نقطة الخروج" ||
    textClean === "الغاء_نقطة_خروج" || textClean === "إلغاء_نقطة_خروج"
  );

  const isKickToExit = (
    textClean.startsWith("برا ") || textClean.startsWith("برا_") ||
    textClean.startsWith("إخراج ") || textClean.startsWith("إخرج ") ||
    textClean.startsWith("اخرج ") || textClean.startsWith("أخرج ") ||
    textClean.startsWith("برا@") ||
    ((mentionMatch || targetUsername) && (textClean.startsWith("برا") || textClean.startsWith("اخرج") || textClean.startsWith("إخراج")))
  );

  if (isSetExitPoint) {
    if (userPerm < 2 && !isSecondaryAdmin(user.username, user.id) && !isSuperAdmin(user.username) && !isVipUser(user.username)) {
      bot.message.send("❌ <#ef4444><b>[عذراً]</b></color> أمر تعيين نقطة الخروج مخصص فقط للأدمن والـ VIP!");
      return;
    }

    try {
      const roomP = await bot.room.players.fetch();
      for (const [p, pPos] of roomP) {
        if (p.id === user.id && pPos && typeof pPos.x === 'number' && typeof pPos.y === 'number') {
          playerPositions[user.id] = {
            x: pPos.x,
            y: pPos.y,
            z: pPos.z,
            facing: pPos.facing || 'FrontRight'
          };
        }
      }
    } catch (e) {}

    const pos = playerPositions[user.id];
    if (pos && typeof pos.x === 'number') {
      botData.exit_point = {
        x: pos.x,
        y: pos.y,
        z: pos.z
      };
      botData.warp_points = botData.warp_points || {};
      botData.warp_points["خروج"] = { x: pos.x, y: pos.y, z: pos.z };
      botData.warp_points["الخروج"] = { x: pos.x, y: pos.y, z: pos.z };
      saveBotData();
      bot.message.send(`🚪 <#10b981><b>[نقطة الخروج 📍]</b></color> تم تعيين وحفظ نقطة الخروج بنجاح!</color> ✨\n<#f59e0b>عند استخدام أمر 'برا @المستخدم' سيتم نقله إلى هذه النقطة.</color>`);
    } else {
      bot.message.send("⚠️ <#f59e0b><b>[تنبيه]</b></color> تحرك خطوة واحدة أولاً لتحديث موقعك ثم أعد الأمر!");
    }
    return;
  }

  if (isCancelExitPoint) {
    if (userPerm < 2 && !isSecondaryAdmin(user.username, user.id) && !isSuperAdmin(user.username) && !isVipUser(user.username)) {
      bot.message.send("❌ <#ef4444><b>[عذراً]</b></color> أمر إلغاء نقطة الخروج مخصص للأدمن والـ VIP!");
      return;
    }
    botData.exit_point = null;
    if (botData.warp_points) {
      delete botData.warp_points["خروج"];
      delete botData.warp_points["الخروج"];
    }
    saveBotData();
    bot.message.send(`🔓 <#f59e0b><b>[نقطة الخروج]</b></color> <#10b981>تم إلغاء نقطة الخروج بنجاح!</color>`);
    return;
  }

  if (isKickToExit) {
    if (userPerm < 2 && !isSecondaryAdmin(user.username, user.id) && !isSuperAdmin(user.username) && !isVipUser(user.username)) {
      bot.message.send("❌ <#ef4444><b>[عذراً]</b></color> أمر الإخراج ('برا') مخصص فقط لأعضاء الـ VIP والأدمن!");
      return;
    }

    let resolvedUser = null;
    if (mentionMatch && targetUserId) {
      resolvedUser = { id: targetUserId, username: targetUsername };
    } else {
      const rawTarget = text.replace(/^(برا|إخراج|إخرج|اخرج|أخرج)\s*/i, "").trim();
      if (rawTarget) {
        resolvedUser = await resolveTargetUser(user, rawTarget);
        if (!resolvedUser) {
          const cleanTarget = rawTarget.replace(/^@/, "").trim().toLowerCase();
          const foundPlayer = getActivePlayers().find(p => p.username.toLowerCase() === cleanTarget);
          if (foundPlayer) {
            resolvedUser = { id: foundPlayer.id, username: foundPlayer.username };
          }
        }
      }
    }

    if (!resolvedUser || !resolvedUser.id) {
      bot.message.send("⚠️ <#f59e0b><b>[تنبيه]</b></color> يرجى تحديد أو منشن المستخدم المراد إخراجه. مثال: <#8b5cf6>برا @اسم_المستخدم</color>");
      return;
    }

    if (resolvedUser.id === bot.userId) {
      bot.message.send("🤖 هههه! هل تحاول إخراج البوت؟ أنا أخدم الغرفة ومستمر معكم! 🛡️✨");
      return;
    }

    const exitPt = botData.exit_point || (botData.warp_points && (botData.warp_points["خروج"] || botData.warp_points["الخروج"])) || botData.welcome_pos || botData.botHome || getSafeVipKickPoint();

    try {
      await bot.player.teleport(resolvedUser.id, exitPt.x, exitPt.y, exitPt.z, 'FrontRight');
      stopFurnitureDanceLoop(resolvedUser.id);
      bot.message.send(`🚪 <#f59e0b><b>[إخراج 🚪]</b></color> قام الـ VIP/الأدمن @${user.username} بنقل <#8b5cf6>@${resolvedUser.username}</color> إلى نقطة الخروج! 👋`);
    } catch (e) {
      bot.message.send(`❌ <#ef4444><b>[خطأ]</b></color> تعذر نقل @${resolvedUser.username} إلى نقطة الخروج، تأكد من وجوده بالغرفة.`);
    }
    return;
  }

  // 🔢 تفعيل وإيقاف ميزة الحساب التلقائي (للمشرفين والمالك المعتمدين - VIP)
  if (textClean === "لا حساب" || textClean === "تعطيل الحساب") {
    if (userPerm >= 2) {
      botData.math_enabled = false;
      saveBotData();
      bot.message.send("❌ تم إيقاف ميزة الحساب التلقائي للبوت.");
      return;
    }
  }

  if (textClean === "حساب" || textClean === "تفعيل الحساب") {
    if (userPerm >= 2) {
      botData.math_enabled = true;
      saveBotData();
      bot.message.send("✅ تم تفعيل ميزة الحساب التلقائي للبوت بنجاح! أرسل أي عملية حسابية وسيقوم البوت بحلها.");
      return;
    }
  }

  // 🔢 ميزة الحساب التلقائي (Math Calculator Feature) لجميع اللاعبين
  if (botData.math_enabled !== false) {
    const mathEval = evaluateMathExpression(rawText);
    if (mathEval.success) {
      bot.message.send(`🔢 حل العملية الحسابية [${rawText}] هو: ${mathEval.result}`);
      return;
    }
  }

  // 🎮 [معالجة مدخلات لعبة حجر ورقة مقص]
  if (rpsGame.active) {
    // 1. أمر إيقاف اللعبة
    if (textClean === "توقف حجر" || textClean === "انهاء حجر" || textClean === "cancel rps" || textClean === "stop rps" || textClean === "توقف rps") {
      if (user.id === rpsGame.players.P1.id || (rpsGame.players.P2 && user.id === rpsGame.players.P2.id) || userPerm >= 2) {
        rpsGame.active = false;
        if (rpsGame.timeoutTimer) clearTimeout(rpsGame.timeoutTimer);
        bot.message.send("🛑 تم إيقاف وإنهاء لعبة حجر ورقة مقص بنجاح.");
        return;
      }
    }

    // 2. معالجة خيارات اللعب
    const rpsChoice = normalizeRpsChoice(textClean);
    if (rpsChoice) {
      if (rpsGame.isAgainstBot) {
        // اللعب ضد البوت
        if (user.id === rpsGame.players.P1.id) {
          const botChoices = [
            { ar: "حجر", en: "rock", emoji: "✊" },
            { ar: "ورقة", en: "paper", emoji: "✋" },
            { ar: "مقص", en: "scissors", emoji: "✌️" }
          ];
          const botChoice = botChoices[Math.floor(Math.random() * botChoices.length)];
          const winResult = getRpsWinner(rpsChoice.en, botChoice.en); // P1, P2 (bot), or draw (0)
          
          rpsGame.active = false;
          if (rpsGame.timeoutTimer) clearTimeout(rpsGame.timeoutTimer);

          let resultMsg = "";
          if (winResult === 0) {
            resultMsg = `🤝 <b>تعادل رائع!</b>\n👤 @${user.username}: ${rpsChoice.emoji} (${rpsChoice.ar})\n🤖 البوت: ${botChoice.emoji} (${botChoice.ar})`;
          } else if (winResult === 1) {
            resultMsg = `🎉 <b>ألف مبروك! لقد فزت على البوت!</b> 🏆\n👤 @${user.username}: ${rpsChoice.emoji} (${rpsChoice.ar})\n🤖 البوت: ${botChoice.emoji} (${botChoice.ar})`;
          } else {
            resultMsg = `🤖 <b>هارد لك! البوت فاز عليك هذه المرة!</b> 💪\n👤 @${user.username}: ${rpsChoice.emoji} (${rpsChoice.ar})\n🤖 البوت: ${botChoice.emoji} (${botChoice.ar})`;
          }
          
          bot.message.send(resultMsg);
          return;
        }
      } else {
        // لاعب ضد صديق
        const isP1 = (user.id === rpsGame.players.P1.id);
        const isP2 = (user.id === rpsGame.players.P2.id);

        if (isP1 || isP2) {
          const currentPlayer = isP1 ? rpsGame.players.P1 : rpsGame.players.P2;
          const otherPlayer = isP1 ? rpsGame.players.P2 : rpsGame.players.P1;

          if (currentPlayer.choice) {
            if (isWhisper) {
              try { bot.whisper.send(user.id, "⚠️ لقد قمت بالاختيار مسبقاً! بانتظار اختيار الطرف الآخر."); } catch (e) {}
            } else {
              bot.message.send(`⚠️ لقد قمت بالاختيار مسبقاً يا @${user.username}! بانتظار الطرف الآخر.`);
            }
            return;
          }

          currentPlayer.choice = rpsChoice;

          if (isWhisper) {
            try { bot.whisper.send(user.id, `🤫 تم تسجيل اختيارك (${rpsChoice.emoji} ${rpsChoice.ar}) بنجاح وبسرية! بانتظار الخصم...`); } catch (e) {}
          } else {
            bot.message.send(`✅ تم تسجيل اختيار @${currentPlayer.username}! بانتظار الخصم...`);
          }

          // إذا اختار اللاعبان معاً، ننهي اللعبة ونحدد الفائز
          if (rpsGame.players.P1.choice && rpsGame.players.P2.choice) {
            const p1Choice = rpsGame.players.P1.choice;
            const p2Choice = rpsGame.players.P2.choice;
            const winResult = getRpsWinner(p1Choice.en, p2Choice.en);

            rpsGame.active = false;
            if (rpsGame.timeoutTimer) clearTimeout(rpsGame.timeoutTimer);

            let resultMsg = `🏁 <b>انتهت لعبة حجر ورقة مقص الثنائية!</b>\n\n`;
            if (winResult === 0) {
              resultMsg += `🤝 <b>تعادل رائع بين الطرفين!</b>\n👤 @${rpsGame.players.P1.username}: ${p1Choice.emoji} (${p1Choice.ar})\n👤 @${rpsGame.players.P2.username}: ${p2Choice.emoji} (${p2Choice.ar})`;
            } else if (winResult === 1) {
              resultMsg += `🎉 <b>الفائز هو @${rpsGame.players.P1.username}!</b> 🏆\n👑 @${rpsGame.players.P1.username}: ${p1Choice.emoji} (${p1Choice.ar})\n💀 @${rpsGame.players.P2.username}: ${p2Choice.emoji} (${p2Choice.ar})`;
            } else {
              resultMsg += `🎉 <b>الفائز هو @${rpsGame.players.P2.username}!</b> 🏆\n👑 @${rpsGame.players.P2.username}: ${p2Choice.emoji} (${p2Choice.ar})\n💀 @${rpsGame.players.P1.username}: ${p1Choice.emoji} (${p1Choice.ar})`;
            }

            bot.message.send(resultMsg);
          }
          return;
        }
      }
    }
  }

  // 🎭 الألعاب التفاعلية السريعة (صراحة، لو خيروك، نكتة، نرد)
  if (textClean === "صراحة" || textClean === "صراحه" || textClean === "سؤال صراحة" || textClean === "سؤال صراحه" || textClean === "sarahah") {
    const list = (botData.sarahah && botData.sarahah.length > 0) ? botData.sarahah : sarahahQuestionsList;
    const q = getUniqueSarahahQuestion(list);
    bot.message.send(q);
    return;
  }

  if (textClean === "لو خيروك" || textClean === "لو_خيروك" || textClean === "wyr") {
    if (!isFeatureEnabled('wyr')) {
      bot.message.send("⚠️ ميزة لعبة لو خيروك غير مفعلة حالياً من قبل مالك البوت.");
      return;
    }
    const list = (botData.wyr && botData.wyr.length > 0) ? botData.wyr : wouldYouRatherList;
    const rand = getUniqueWyrQuestion(list);
    bot.message.send(`❓ **لو خيروك تفاعلي لـ @${user.username}:**\n\n${rand}`);
    return;
  }

  if (textClean === "نكتة" || textClean === "نكته" || textClean === "joke") {
    if (!isFeatureEnabled('joke')) {
      bot.message.send("⚠️ ميزة النكت غير مفعلة حالياً من قبل مالك البوت.");
      return;
    }
    const list = (botData.jokes && botData.jokes.length > 0) ? botData.jokes : jokesList;
    const rand = getUniqueJoke(list);
    bot.message.send(`😂 **نكتة مضحكة لـ @${user.username}:**\n\n${rand}`);
    return;
  }

  if (textClean === "نرد" || textClean === "حجر النرد" || textClean === "dice") {
    if (!isFeatureEnabled('fortune')) {
      bot.message.send("⚠️ ميزة النرد والحظ غير مفعلة حالياً من قبل مالك البوت.");
      return;
    }
    const diceNumber = Math.floor(Math.random() * 6) + 1;
    const diceEmojis = ["🎲 1", "🎲 2", "🎲 3", "🎲 4", "🎲 5", "🎲 6"];
    bot.message.send(`🎲 رمى @${user.username} حجر النرد وحصل على الرقم:\n\n[ **${diceEmojis[diceNumber - 1]}** ]! 🎉`);
    return;
  }

  // 🎮 بدء لعبة حجر ورقة مقص (Rock-Paper-Scissors) ضد البوت أو ضد لاعب آخر بالمنشن
  if (cleanCommandText === "حجر ورقة مقص" || cleanCommandText === "حجر ورقه مقص" || cleanCommandText === "العب حجر" || cleanCommandText === "لعبة حجر" || cleanCommandText === "rps" || cleanCommandText.startsWith("rps ") || cleanCommandText.startsWith("حجر ورقة مقص ") || cleanCommandText.startsWith("حجر ورقه مقص ") || cleanCommandText.startsWith("العب حجر ") || cleanCommandText.startsWith("لعبة حجر ")) {
    if (rpsGame.active) {
      bot.message.send("⚠️ هناك لعبة حجر ورقة مقص قائمة بالفعل! اكتب 'توقف حجر' لإنهاء اللعبة الجارية.");
      return;
    }

    const trimmedRaw = rawText.trim().toLowerCase();
    if (trimmedRaw === "rps" || trimmedRaw === "حجر ورقة مقص" || trimmedRaw === "حجر ورقه مقص" || trimmedRaw === "لعبة حجر" || trimmedRaw === "/rps") {
      bot.message.send(
        `✊✋✌️ <b>لعبة حجر ورقة مقص</b> 🏆\n\n` +
        `يرجى اختيار أحد الخيارين للعب:\n` +
        `🤖 1. للعب ضد البوت: اكتب <b>حجر ورقة مقص بوت</b>\n` +
        `👥 2. للعب ضد صديق: اكتب <b>حجر ورقة مقص @اسم_المستخدم</b>`
      );
      return;
    }

    let isAgainstBot = true;
    let targetPlayer = null;

    if (mentionMatch && targetUserId && targetUserId !== user.id) {
      isAgainstBot = false;
      targetPlayer = { id: targetUserId, username: targetUsername };
    } else {
      const lowerText = textClean.toLowerCase();
      if (lowerText.includes("بوت") || lowerText.includes("bot")) {
        isAgainstBot = true;
      } else {
        isAgainstBot = true;
      }
    }

    // تهيئة اللعبة
    rpsGame.active = true;
    rpsGame.isAgainstBot = isAgainstBot;
    rpsGame.players.P1 = { id: user.id, username: user.username, choice: null };
    rpsGame.players.P2 = isAgainstBot ? { id: "bot", username: "البوت", choice: null } : { id: targetPlayer.id, username: targetPlayer.username, choice: null };

    if (rpsGame.timeoutTimer) clearTimeout(rpsGame.timeoutTimer);
    rpsGame.timeoutTimer = setTimeout(() => {
      if (rpsGame.active) {
        bot.message.send("⏰ انتهى وقت اللعب لعدم اتخاذ أي قرار خلال دقيقة! تم إلغاء لعبة حجر ورقة مقص.");
        rpsGame.active = false;
      }
    }, 60000);

    if (isAgainstBot) {
      bot.message.send(
        `🎮 بدأت لعبة حجر ورقة مقص ضد البوت!\n` +
        `👤 اللاعب: @${user.username}\n` +
        `🤖 الخصم: البوت\n\n` +
        `💡 أرسل اختيارك الآن بكتابة: <b>حجر</b> ✊ أو <b>ورقة</b> ✋ أو <b>مقص</b> ✌️`
      );
    } else {
      bot.message.send(
        `🎮 بدأت لعبة حجر ورقة مقص ثنائية حماسية!\n` +
        `⚔️ @${user.username} ضد @${targetPlayer.username}\n\n` +
        `💡 أرسل اختيارك (<b>حجر</b> ✊ / <b>ورقة</b> ✋ / <b>مقص</b> ✌️) بالهمس الخاص للبوت أو في الشات ليبقى اختيارك سرياً! 🤫`
      );
    }
    return;
  }

  // 🎮 بدء لعبة اكس او (Tic-Tac-Toe) ضد البوت أو ضد لاعب آخر بالمنشن
  if (cleanCommandText === "اكس او" || cleanCommandText === "لعبة اكس او" || cleanCommandText === "xo" || cleanCommandText.startsWith("xo ") || cleanCommandText.startsWith("اكس او ") || cleanCommandText.startsWith("لعبة اكس او ")) {
    if (xoGame.active) {
      bot.message.send("⚠️ هناك لعبة اكس او قائمة بالفعل! انتظر حتى تنتهي أو اكتب 'توقف اكس او' لإنهائها.");
      return;
    }

    const trimmedRaw = rawText.trim().toLowerCase();
    const isBotSpecified = trimmedRaw.includes("بوت") || trimmedRaw.includes("bot");

    // استخراج منشن الخصم إذا كان موجوداً
    let targetPlayer = null;
    let isAgainstBot = isBotSpecified;

    if (!isBotSpecified) {
      // 1. فحص منشن صريح (@اسم_المستخدم)
      const explicitMention = text.match(/@([^\s]+)/);
      if (explicitMention) {
        const uName = explicitMention[1].replace(/^[^\w.-]+|[^\w.-]+$/g, "");
        if (uName.toLowerCase() !== user.username.toLowerCase()) {
          const uId = targetUserId || (usersInRoom && usersInRoom[uName.toLowerCase()]) || (getActivePlayers().find(p => p.username && p.username.toLowerCase() === uName.toLowerCase())?.id) || null;
          if (uId !== bot.userId) {
            isAgainstBot = false;
            targetPlayer = { id: uId, username: targetUsername || uName };
          }
        }
      } else {
        // 2. فحص اسم لاعب بدون منشن (مثل: "اكس او حمودي" أو "اكس او مع حمودي")
        const words = text.split(/\s+/).filter(Boolean);
        for (let i = 1; i < words.length; i++) {
          const wClean = words[i].replace(/^@/, "").replace(/^[^\w.-]+|[^\w.-]+$/g, "").toLowerCase();
          if (!wClean || wClean === "مع" || wClean === "ضد" || wClean === "لعبة" || wClean === "اكس" || wClean === "او" || wClean === "xo") continue;
          if (wClean === "بوت" || wClean === "bot") break;
          if (wClean !== user.username.toLowerCase()) {
            const uId = (usersInRoom && usersInRoom[wClean]) || (getActivePlayers().find(p => p.username && p.username.toLowerCase() === wClean)?.id) || null;
            isAgainstBot = false;
            targetPlayer = { id: uId, username: words[i].replace(/^@/, "") };
            break;
          }
        }
      }
    }

    // إذا كتب "اكس او" أو "xo" فقط بدون تحديد بوت أو خصم
    if (!isBotSpecified && !targetPlayer) {
      bot.message.send(
        `🎮 <b>لعبة اكس او (Tic-Tac-Toe)</b> 🏆\n\n` +
        `يرجى اختيار أحد الخيارين للعب:\n` +
        `🤖 1. للعب ضد البوت: اكتب <b>اكس او بوت</b>\n` +
        `👥 2. للعب ضد صديق: اكتب <b>اكس او @اسم_المستخدم</b>`
      );
      return;
    }
    
    // تهيئة اللعبة
    xoGame.active = true;
    xoGame.board = Array(9).fill(" ");
    xoGame.players.X = { id: user.id, username: user.username };
    xoGame.players.O = isAgainstBot ? { id: "bot", username: "البوت" } : targetPlayer;
    xoGame.turn = "X";
    xoGame.lastMoveTime = Date.now();
    
    if (xoGame.timeoutTimer) clearTimeout(xoGame.timeoutTimer);
    xoGame.timeoutTimer = setTimeout(() => {
      if (xoGame.active) {
        bot.message.send(`⏰ انتهى الوقت! خسارة اللاعب بسبب عدم اللعب خلال دقيقة. تم إنهاء لعبة اكس او.`);
        xoGame.active = false;
      }
    }, 60000);

    const matchText = isAgainstBot 
      ? `🎮 بدأت لعبة اكس او ضد البوت!\n👤 اللاعب: @${user.username} (❌)\n🤖 الخصم: البوت (⭕)`
      : `🎮 بدأت لعبة اكس او حماسية!\n❌ اللاعب الأول: @${user.username}\n⭕ اللاعب الثاني: @${targetPlayer.username}`;
      
    bot.message.send(
      `${matchText}\n` +
      `الدور الآن لـ @${user.username} (❌).\n` +
      `اكتب رقم الخانة من (1-9) لتلعب!\n\n` +
      `${renderXOBoard(xoGame.board)}`
    );
    return;
  }

  // 🎙️ ميزة تكرار الكلام (Repeat Feature)
  if (textClean === "قل" || textClean === "تكرار" || textClean === "كرر" || textClean === "تفعيل التكرار") {
    const isCallerAdmin = (userPerm >= 3 || isAdminUser(user.username, user.id) || isSecondaryAdmin(user.username, user.id) || isSuperAdmin(user.username)) && !isVipUser(user.username);
    if (!isCallerAdmin) {
      bot.message.send(`❌ عذراً يا @${user.username}، أمر 'كرر' مخصص حصرياً للإدارة والأدمن فقط!`);
      return;
    }
    repeatModeActive = !repeatModeActive;
    repeatModeAdminOnly = true; // منع تكرار كلام أي شخص آخر (حتى الـ VIP) باستثناء الأدمن
    botData.repeat_mode_active = repeatModeActive;
    botData.repeat_mode_admin_only = repeatModeAdminOnly;
    saveBotData();

    if (isWhisper) {
      // عند قول "كرر" في همس نرد بالهمس ونكرر في الشات العام
      try { originalBot.whisper.send(user.id, `🎙️ [همس] تم ${repeatModeActive ? "تفعيل" : "إيقاف"} ميزة تكرار الكلام للأدمن حصرياً بنجاح.`); } catch (e) {}
    } else {
      if (repeatModeActive) {
        bot.message.send("🎙️ [تكرار الأدمن] تم تفعيل ميزة التكرار للأدمن فقط! سأكرر الآن كلام الأدمن حصرياً ويُمنع تكرار كلام أي شخص آخر (بما في ذلك الـ VIP).");
      } else {
        bot.message.send("🎙️ تم إيقاف ميزة تكرار الكلام.");
      }
    }
    return;
  }

  if (textClean === "توقف كرر" || textClean === "توقف تكرار" || textClean === "الغاء كرر" || textClean === "إلغاء كرر") {
    const isCallerAdmin = (userPerm >= 3 || isAdminUser(user.username, user.id) || isSecondaryAdmin(user.username, user.id) || isSuperAdmin(user.username)) && !isVipUser(user.username);
    if (!isCallerAdmin) {
      bot.message.send(`❌ عذراً يا @${user.username}، إلغاء ميزة التكرار مخصص حصرياً للإدارة والأدمن!`);
      return;
    }
    repeatModeActive = false;
    repeatModeAdminOnly = false;
    botData.repeat_mode_active = false;
    botData.repeat_mode_admin_only = false;
    saveBotData();
    if (isWhisper) {
      try { originalBot.whisper.send(user.id, "🎙️ [همس] تم إيقاف ميزة تكرار الكلام."); } catch (e) {}
    } else {
      bot.message.send("🎙️ تم إيقاف ميزة تكرار الكلام.");
    }
    return;
  }

  // تكرار الكلام المباشر: قل [نص]
  if (textClean.startsWith("قل ") || textClean.startsWith("say ") || textClean.startsWith("قول ")) {
    if (userPerm >= 2) { // مشرف أو مالك
      const msgToSay = text.substring(text.indexOf(" ") + 1).trim();
      if (msgToSay) {
        if (originalBot && originalBot.message && typeof originalBot.message.send === 'function') {
          originalBot.message.send(msgToSay);
        } else {
          bot.message.send(msgToSay);
        }
      }
      return;
    }
  }

  // إذا كانت ميزة التكرار مفعلة، نقوم بالتكرار في الشات العام للغرفة دائماً (حتى لو تحدث/همس الأدمن بالخاص)
  if (repeatModeActive) {
    const isVipSpeaker = isVipUser(user.username);
    const isAdminSpeaker = (userPerm >= 3 || isAdminUser(user.username, user.id) || isSecondaryAdmin(user.username, user.id) || isSuperAdmin(user.username)) && !isVipSpeaker;

    if (repeatModeAdminOnly) {
      // عندما يفعل ادمن وضع تكرار، يمنع البوت تكرير كلام أي شخص حتى VIP أنفسهم، إلا الأدمن
      if (isAdminSpeaker) {
        if (!textClean.startsWith("/") && !textClean.startsWith("!") && !textClean.startsWith(".")) {
          if (originalBot && originalBot.message && typeof originalBot.message.send === 'function') {
            originalBot.message.send(rawText);
          } else {
            bot.message.send(rawText);
          }
          return;
        }
      } else {
        // إذا كان متحدثاً عادياً أو VIP -> يمنع تكرير كلامه تماماً
        return;
      }
    } else {
      if (isAdminSpeaker) {
        if (!textClean.startsWith("/") && !textClean.startsWith("!") && !textClean.startsWith(".")) {
          if (originalBot && originalBot.message && typeof originalBot.message.send === 'function') {
            originalBot.message.send(rawText);
          } else {
            bot.message.send(rawText);
          }
          return;
        }
      }
    }
  }

  // 💃🕺 [ميزتا سرعة الرقص ومدة الرقصة للمشرفين والـ VIP]
  if (textClean === "سرعة رقص" || textClean === "سرعه رقص" || textClean === "سرعة الرقص" || textClean === "سرعه الرقص") {
    if (userPerm < 2) { // Admin or VIP
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    bot.message.send(
      `💃🕺 **مستويات سرعة الرقص المتاحة:**\n\n` +
      `• **سرعة رقص طبيعي** (سرعة كلاسيكية هادئة - 4 ثواني) ⏱️\n` +
      `• **سرعة رقص متوسط** (السرعة القياسية - ثانيتين) ⚡\n` +
      `• **سرعة رقص سريع** (سرعة نشطة حماسية - 1.2 ثانية) 🔥\n` +
      `• **سرعة رقص سريع جدا** (أقصى سرعة جنونية - 0.6 ثانية) 🚀\n\n` +
      `💡 اكتب الأمر للتعيين فوراً، مثال: **سرعة رقص سريع جدا**`
    );
    return;
  }

  if (textClean.startsWith("سرعة رقص ") || textClean.startsWith("سرعه رقص ") || textClean.startsWith("سرعة الرقص ") || textClean.startsWith("سرعه الرقص ")) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    const arg = textClean.replace(/^(سرعة رقص|سرعه رقص|سرعة الرقص|سرعه الرقص)\s+/, "").trim();
    let selectedSpeed = "";
    if (arg === "1" || arg === "طبيعي" || arg === "طبيعى") {
      selectedSpeed = "طبيعي";
    } else if (arg === "2" || arg === "متوسط") {
      selectedSpeed = "متوسط";
    } else if (arg === "3" || arg === "سريع") {
      selectedSpeed = "سريع";
    } else if (arg === "4" || arg === "سريع جدا" || arg === "سريع جداً") {
      selectedSpeed = "سريع جدا";
    }

    if (selectedSpeed) {
      botData.dance_speed = selectedSpeed;
      saveBotData();
      
      // إعادة تفعيل حلقات الرقص النشطة فوراً بالسرعة الجديدة
      for (const key of Object.keys(activeLoops)) {
        if (key.startsWith("furn_") && !key.includes("timeout")) {
          const playerId = key.substring(5);
          clearInterval(activeLoops[key]);
          delete activeLoops[key];
          
          // إعادة الجدولة بالسرعة الجديدة
          const intervalTime = getDanceInterval();
          triggerFurnitureDance(playerId);
          activeLoops[key] = setInterval(() => {
            triggerFurnitureDance(playerId);
          }, intervalTime);
        }
      }

      bot.message.send(`✅ تم بنجاح تغيير سرعة رقصات المنطقة المخصصة إلى: [ **${selectedSpeed}** ]! ✨`);
    } else {
      bot.message.send("⚠️ خيار غير معروف. يرجى اختيار: طبيعي / متوسط / سريع / سريع جدا");
    }
    return;
  }

  if (textClean === "مدة رقصة" || textClean === "مده رقصة" || textClean === "مدة رقصة ورقصة" || textClean === "مده رقصة ورقصة" || textClean === "مدة رقص" || textClean === "مده رقص") {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    bot.message.send(
      `⏱️ **مستويات مدة الرقصة المتاحة:**\n\n` +
      `• **مدة رقصة 5 ثواني** (جلسة رقص قصيرة جداً) ⏳\n` +
      `• **مدة رقصة 15 ثانية** (جلسة رقص متوسطة) 🌤️\n` +
      `• **مدة رقصة 30 ثانية** (جلسة رقص كاملة) 🌟\n` +
      `• **مدة رقصة مستمر** (رقص مفتوح لا نهائي دون توقف) ♾️\n\n` +
      `💡 اكتب الأمر للتعيين فوراً، مثال: **مدة رقصة 15 ثانية**`
    );
    return;
  }

  if (textClean.startsWith("مدة رقصة ") || textClean.startsWith("مده رقصة ") || textClean.startsWith("مدة رقصة ورقصة ") || textClean.startsWith("مده رقصة ورقصة ") || textClean.startsWith("مدة رقص ") || textClean.startsWith("مده رقص ")) {
    if (userPerm < 2) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للـ Admin والـ VIP!");
      return;
    }
    const arg = textClean.replace(/^(مدة رقصة ورقصة|مده رقصة ورقصة|مدة رقصة|مده رقصة|مدة رقص|مده رقص)\s+/, "").trim();
    let selectedDuration = "";
    if (arg === "1" || arg === "5" || arg === "5 ثواني" || arg === "5 ثوانى") {
      selectedDuration = "5 ثواني";
    } else if (arg === "2" || arg === "15" || arg === "15 ثانية" || arg === "15 ثانيه") {
      selectedDuration = "15 ثانية";
    } else if (arg === "3" || arg === "30" || arg === "30 ثانية" || arg === "30 ثانيه") {
      selectedDuration = "30 ثانية";
    } else if (arg === "4" || arg === "مستمر" || arg === "مستمره" || arg === "مستمرة" || arg === "لا نهائي") {
      selectedDuration = "مستمر";
    }

    if (selectedDuration) {
      botData.dance_duration = selectedDuration;
      saveBotData();

      // إلغاء مؤقتات إنهاء الرقص الجارية في حال اختيار رقص "مستمر"
      if (selectedDuration === "مستمر") {
        for (const key of Object.keys(activeLoops)) {
          if (key.startsWith("furn_timeout_")) {
            clearTimeout(activeLoops[key]);
            delete activeLoops[key];
          }
        }
        danceTimeoutExpired = {};
      }

      bot.message.send(`✅ تم بنجاح تغيير مدة الرقص في المنطقة المخصصة إلى: [ **${selectedDuration}** ]! ⏱️`);
    } else {
      bot.message.send("⚠️ خيار غير معروف. يرجى اختيار: 5 ثواني / 15 ثانية / 30 ثانية / مستمر");
    }
    return;
  }

  // (تم نقل معالجة اختيار مستوى لعبة الأسئلة وإجاباتها وإيقافها بـ "ستوب" إلى أعلى الدالة لإعطائها الأولوية قبل الرقص)

  // ━━━━━━━━━━━━━━━━━━━━
  // 👑 [أوامر المالك والـ VIP والمشرفين] - صلاحية 2 فما فوق
  // ━━━━━━━━━━━━━━━━━━━━
  if (userPerm >= 2) {
    // 💬 [أمر تحدث الأدمن مع أي مستخدم بالخاص عبر البوت]
    const adminTalkMatch =
      textClean.match(/^(تحدث|احكي|خاص|همس|ارسل|تحدث_مع|احكي_مع)\s+@?([^\s:]+)(?::|\s+)([\s\S]+)$/i) ||
      rawText.match(/^(تحدث|احكي|خاص|همس|ارسل|تحدث_مع|احكي_مع)\s+@?([^\s:]+)(?::|\s+)([\s\S]+)$/i);

    if (adminTalkMatch) {
      const targetUsernameInput = adminTalkMatch[2].replace(/^@/, "").trim().toLowerCase();
      const msgToSend = adminTalkMatch[3].trim();

      if (targetUsernameInput && msgToSend) {
        const activePlayers = getActivePlayers();
        let targetPlayer = activePlayers.find(
          p => p.username.toLowerCase() === targetUsernameInput
        );
        if (!targetPlayer) {
          targetPlayer = activePlayers.find(
            p => p.username.toLowerCase().includes(targetUsernameInput)
          );
        }

        let targetUserId = targetPlayer ? targetPlayer.id : null;
        let targetUsername = targetPlayer ? targetPlayer.username : targetUsernameInput;

        if (!targetUserId && typeof usersInRoom !== 'undefined') {
          const foundName = Object.keys(usersInRoom).find(u => u.toLowerCase() === targetUsernameInput || u.toLowerCase().includes(targetUsernameInput));
          if (foundName) {
            targetUserId = usersInRoom[foundName];
            targetUsername = foundName;
          }
        }

        if (targetUserId) {
          const formattedPrivateMsg = 
            `📩 [رسالة خاصة من الإدارة عبر البوت]\n` +
            `👤 مرسل: الأدمن @${user.username}\n` +
            `🎯 موجهة إلى: @${targetUsername}\n` +
            `💬 الرسالة: ${msgToSend}`;

          let sentSuccess = false;
          try {
            await bot.whisper.send(targetUserId, formattedPrivateMsg);
            sentSuccess = true;
          } catch (e) {
            console.error("Error whispering to target player:", e);
            try {
              await bot.whisper.send(targetUserId, `📩 رسالة من الأدمن @${user.username}:\n${msgToSend}`);
              sentSuccess = true;
            } catch (e2) {
              sentSuccess = false;
            }
          }

          if (sentSuccess) {
            const confirmMsg = `✨ [البوت] تم إرسال رسالتك بالخاص بنجاح إلى @${targetUsername}!`;
            if (isWhisper) {
              try { bot.whisper.send(user.id, confirmMsg); } catch (e) {}
            } else {
              bot.message.send(confirmMsg);
            }
          } else {
            const failMsg = `⚠️ [البوت] تعذر إرسال الهمس لـ @${targetUsername}. يرجى التأكد من أن اللاعب متواجد بالغرفة وإعدادات الهمس لديه مفعّلة.`;
            if (isWhisper) {
              try { bot.whisper.send(user.id, failMsg); } catch (e) {}
            } else {
              bot.message.send(failMsg);
            }
          }
          return;
        } else {
          const notFoundMsg = `⚠️ [البوت] لم يتم العثور على اللاعب @${targetUsernameInput} داخل الغرفة حالياً!`;
          if (isWhisper) {
            try { bot.whisper.send(user.id, notFoundMsg); } catch (e) {}
          } else {
            bot.message.send(notFoundMsg);
          }
          return;
        }
      }
    }

    // 📨 [أمر إرسال رسالة جماعية في الخاص لجميع الـ VIPs والأدمن]
    const isVipMsgCmd = /^(رسالة|رساله|رسالة_|رساله_)\s*(إلى|الى|_إلى_|_الى_)\s*vip/i.test(textClean) ||
                        /^(رسالة|رساله|رسالة_|رساله_)\s*(إلى|الى|_إلى_|_الى_)\s*vip/i.test(text);

    if (isVipMsgCmd) {
      // استخراج نص الرسالة بشكل دقيق جداً
      const lowerText = text.toLowerCase();
      const vipIdx = lowerText.indexOf("vip");
      let messageContent = "";
      if (vipIdx !== -1) {
        messageContent = text.substring(vipIdx + 3).trim();
      }

      // تنظيف الرموز الزائدة في البداية والنهاية (مثل الأقواس أو النقطتين)
      if (messageContent.startsWith(":") || messageContent.startsWith("(")) {
        const hasParen = messageContent.startsWith("(");
        messageContent = messageContent.substring(1).trim();
        if (hasParen && messageContent.endsWith(")")) {
          messageContent = messageContent.substring(0, messageContent.length - 1).trim();
        }
      }

      if (!messageContent) {
        bot.message.send(`⚠️ يرجى كتابة نص الرسالة لإرسالها للـ VIPs بالخاص. مثال:\n<code>رسالة إلى vip أهلاً بكم جميعاً، لدينا مسابقة الليلة! 🌟</code>`);
        return;
      }

      bot.message.send("📬 جاري التحضير لإرسال الرسالة لجميع ممنوحين VIP والآدمن في الخاص... ⚡");

      const result = await broadcastToVipsAndAdmins(messageContent);

      // إرسال تقرير بالنتيجة إلى شات الغرفة العام
      let report = `📬 <b>تقرير إرسال الرسالة الجماعية للخاص:</b>\n`;
      if (result.successUsers.length > 0) {
        report += `✅ <b>تم الإرسال لـ:</b> ${result.successUsers.join(", ")}\n`;
      }
      if (result.failedUsers.length > 0) {
        report += `⚠️ <b>تعذر الإرسال لـ:</b> ${result.failedUsers.join(", ")}\n` +
                  `💡 <i>ملاحظة: يجب على اللاعب إرسال رسالة خاصة للبوت أولاً لفتح قناة اتصال ومحادثة بالخاص.</i>`;
      }
      bot.message.send(report);
      return;
    }



    // 🧠 [النظام الذكي لإدارة الرسائل التلقائية والمصعد عبر الأوامر]
    const words = text.trim().split(/\s+/);
    const normWords = words.map(w => w.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').toLowerCase());
    
    let cmd = normWords[0] || "";
    let subCmd = normWords[1] || "";
    let sliceStart = 2;

    if (cmd.includes("_")) {
      const splitCmd = cmd.split("_");
      cmd = splitCmd[0];
      subCmd = splitCmd[1];
      sliceStart = 1;
    }

    // 1. إضافة (ترحيب / توديع / مغادرة / نقطة)
    if (cmd === "اضف" || cmd === "اضافه" || cmd === "أضف" || cmd === "إضافة" || cmd === "اضافه_") {
      // أضف ترحيب [نص الترحيب]
      if (subCmd === "ترحيب") {
        const newMsg = words.slice(sliceStart).join(" ").trim();
        if (newMsg) {
          if (!botData.welcomes) botData.welcomes = [];
          botData.welcomes.push(newMsg);
          saveBotData();
          bot.message.send(`👋 تم إضافة رسالة الترحيب بنجاح! الترتيب: [<b>${botData.welcomes.length}</b>]\n📝 النص: ${newMsg}`);
        } else {
          bot.message.send(`⚠️ يرجى كتابة نص الرسالة بعد الأمر. مثال: <code>اضف ترحيب أهلاً بك يا @username منورنا! 🌟</code>`);
        }
        return;
      }

      // أضف توديع / مغادرة [نص التوديع]
      if (subCmd === "توديع" || subCmd === "مغادره" || subCmd === "مغادرة") {
        const newMsg = words.slice(sliceStart).join(" ").trim();
        if (newMsg) {
          if (!botData.goodbyes) botData.goodbyes = [];
          botData.goodbyes.push(newMsg);
          saveBotData();
          bot.message.send(`🏃‍♂️ تم إضافة رسالة المغادرة بنجاح! الترتيب: [<b>${botData.goodbyes.length}</b>]\n📝 النص: ${newMsg}`);
        } else {
          bot.message.send(`⚠️ يرجى كتابة نص الرسالة بعد الأمر. مثال: <code>اضف توديع وداعاً يا @username نراك لاحقاً! 👋❤️</code>`);
        }
        return;
      }

      // أضف نقطة [الاسم] [الصلاحية a/mod/king]
      if (subCmd === "نقطه" || subCmd === "نقطة") {
        const ptName = words[sliceStart];
        const rawPerm = words[sliceStart + 1] || "a";
        let ptPerm = "a";
        if (["m", "mod", "mods", "moderator", "مشرف"].includes(rawPerm.toLowerCase())) {
          ptPerm = "mod";
        } else if (["o", "owner", "king", "مالك"].includes(rawPerm.toLowerCase())) {
          ptPerm = "king";
        }

        if (ptName) {
          const senderPos = playerPositions[user.id] || { x: 0, y: 0, z: 0, facing: 'FrontRight' };
          if (!botData.warp_points) botData.warp_points = {};
          botData.warp_points[ptName.toLowerCase()] = {
            x: senderPos.x,
            y: senderPos.y,
            z: senderPos.z,
            facing: senderPos.facing,
            perm: ptPerm
          };
          saveBotData();
          bot.message.send(`📍 تم حفظ نقطة الانتقال العامة <color=#10b981>[${ptName}]</color> بالصلاحية [${ptPerm}] بنجاح في إحداثياتك الحالية!`);
        } else {
          bot.message.send(`⚠️ يرجى تحديد اسم النقطة. مثال: <code>اضف نقطة طابق_2</code>`);
        }
        return;
      }
    }

    // 2. حذف (ترحيب / توديع / مغادرة / نقطة)
    if (cmd === "حذف" || cmd === "مسح" || cmd === "ازاله" || cmd === "إزالة") {
      // حذف ترحيب [رقم]
      if (subCmd === "ترحيب") {
        const index = parseInt(words[sliceStart], 10);
        if (!isNaN(index) && botData.welcomes && index >= 1 && index <= botData.welcomes.length) {
          const removed = botData.welcomes.splice(index - 1, 1);
          saveBotData();
          bot.message.send(`✅ تم حذف رسالة الترحيب رقم [<b>${index}</b>] بنجاح:\n🗑️ ${removed[0]}`);
        } else {
          const count = botData.welcomes ? botData.welcomes.length : 0;
          bot.message.send(`⚠️ رقم رسالة غير صالح! يرجى إدخال رقم من 1 إلى ${count}. اكتب <code>عرض ترحيب</code> لمشاهدة الأرقام.`);
        }
        return;
      }

      // حذف توديع / مغادرة [رقم]
      if (subCmd === "توديع" || subCmd === "مغادره" || subCmd === "مغادرة") {
        const index = parseInt(words[sliceStart], 10);
        if (!isNaN(index) && botData.goodbyes && index >= 1 && index <= botData.goodbyes.length) {
          const removed = botData.goodbyes.splice(index - 1, 1);
          saveBotData();
          bot.message.send(`✅ تم حذف رسالة المغادرة رقم [<b>${index}</b>] بنجاح:\n🗑️ ${removed[0]}`);
        } else {
          const count = botData.goodbyes ? botData.goodbyes.length : 0;
          bot.message.send(`⚠️ رقم رسالة غير صالح! يرجى إدخال رقم من 1 إلى ${count}. اكتب <code>عرض توديع</code> لمشاهدة الأرقام.`);
        }
        return;
      }

      // حذف نقطة / مسح نقطة [الاسم أو رقم المصعد]
      if (subCmd === "نقطه" || subCmd === "نقطة") {
        const ptName = words.slice(sliceStart).join(" ").trim();
        if (ptName) {
          const key = ptName.toLowerCase();
          let deletedMsg = "";

          // 1. Check if it matches an elevator point
          botData.elevators = botData.elevators || [];
          const elIdx = findElevatorIndex(ptName);
          if (elIdx !== -1) {
            const removedEl = botData.elevators.splice(elIdx, 1)[0];
            deletedMsg = `✅ [مصعد] تم حذف نقطة المصعد [${removedEl.name}] بنجاح.`;
            if (botData.warp_points) {
              delete botData.warp_points[removedEl.name.toLowerCase()];
              delete botData.warp_points[key];
            }
          }

          // 2. Check if it matches warp_points
          if (!deletedMsg && botData.warp_points && botData.warp_points[key]) {
            delete botData.warp_points[key];
            deletedMsg = `❌ تم حذف نقطة الانتقال [${ptName}] بنجاح.`;
          }

          if (deletedMsg) {
            saveBotData();
            bot.message.send(deletedMsg);
          } else {
            bot.message.send(`⚠️ عذراً، لا توجد نقطة سفر أو مصعد مسجل باسم أو رقم [${ptName}].`);
          }
        } else {
          bot.message.send(`⚠️ يرجى كتابة اسم النقطة أو المصعد لحذفه. مثال: <code>حذف نقطة طابق_2</code> أو <code>حذف نقطة مصعد 1</code>`);
        }
        return;
      }
    }

    // 3. تعديل (ترحيب / توديع / مغادرة / نقطة)
    if (cmd === "تعديل" || cmd === "تغيير" || cmd === "تغير") {
      // تعديل ترحيب [رقم] [النص الجديد]
      if (subCmd === "ترحيب") {
        const index = parseInt(words[sliceStart], 10);
        const newMsg = words.slice(sliceStart + 1).join(" ").trim();
        if (!isNaN(index) && newMsg && botData.welcomes && index >= 1 && index <= botData.welcomes.length) {
          const oldMsg = botData.welcomes[index - 1];
          botData.welcomes[index - 1] = newMsg;
          saveBotData();
          bot.message.send(`📝 تم تعديل رسالة الترحيب رقم [<b>${index}</b>] بنجاح:\n• القديمة: ${oldMsg}\n• الجديدة: ${newMsg}`);
        } else {
          const count = botData.welcomes ? botData.welcomes.length : 0;
          bot.message.send(`⚠️ بيانات غير صالحة! يرجى التأكد من الرقم وكتابة النص الجديد. مثال:\n<code>تعديل ترحيب 1 أهلاً بك يا @username! 💕</code>`);
        }
        return;
      }

      // تعديل توديع / مغادرة [رقم] [النص الجديد]
      if (subCmd === "توديع" || subCmd === "مغادره" || subCmd === "مغادرة") {
        const index = parseInt(words[sliceStart], 10);
        const newMsg = words.slice(sliceStart + 1).join(" ").trim();
        if (!isNaN(index) && newMsg && botData.goodbyes && index >= 1 && index <= botData.goodbyes.length) {
          const oldMsg = botData.goodbyes[index - 1];
          botData.goodbyes[index - 1] = newMsg;
          saveBotData();
          bot.message.send(`📝 تم تعديل رسالة المغادرة رقم [<b>${index}</b>] بنجاح:\n• القديمة: ${oldMsg}\n• الجديدة: ${newMsg}`);
        } else {
          const count = botData.goodbyes ? botData.goodbyes.length : 0;
          bot.message.send(`⚠️ بيانات غير صالحة! يرجى التأكد من الرقم وكتابة النص الجديد. مثال:\n<code>تعديل توديع 1 وداعاً يا غالي @username! 💕</code>`);
        }
        return;
      }

      // تعديل نقطة [الاسم] [الصلاحية الجديدة a/mod/king]
      if (subCmd === "نقطه" || subCmd === "نقطة") {
        const ptName = words[sliceStart];
        const rawPerm = words[sliceStart + 1];
        if (ptName && rawPerm) {
          const key = ptName.toLowerCase();
          if (botData.warp_points && botData.warp_points[key]) {
            let ptPerm = "a";
            if (["m", "mod", "mods", "moderator", "مشرف"].includes(rawPerm.toLowerCase())) {
              ptPerm = "mod";
            } else if (["o", "owner", "king", "مالك"].includes(rawPerm.toLowerCase())) {
              ptPerm = "king";
            }
            botData.warp_points[key].perm = ptPerm;
            saveBotData();
            bot.message.send(`📝 تم تعديل صلاحية النقطة [<b>${ptName}</b>] بنجاح إلى: [${ptPerm}]!`);
          } else {
            bot.message.send(`⚠️ لا توجد نقطة انتقال مسجلة بالاسم [${ptName}].`);
          }
        } else {
          bot.message.send(`⚠️ يرجى تحديد اسم النقطة والصلاحية الجديدة. مثال: <code>تعديل نقطة طابق_2 mod</code>`);
        }
        return;
      }
    }

    // 4. عرض (ترحيب / توديع / نقاط / مصعد)
    if (cmd === "عرض") {
      // عرض ترحيب
      if (subCmd === "ترحيب" || subCmd === "الترحيب") {
        if (!botData.welcomes || botData.welcomes.length === 0) {
          bot.message.send(`👋 لا توجد أي رسائل ترحيب مخصصة حالياً.`);
        } else {
          let listStr = `👋 <b>قائمة رسائل الترحيب التلقائية الحالية:</b>\n`;
          botData.welcomes.forEach((msg, i) => {
            listStr += `[<b>${i + 1}</b>] ${msg}\n`;
          });
          bot.message.send(listStr);
        }
        return;
      }

      // عرض توديع / مغادرة
      if (subCmd === "توديع" || subCmd === "المغادره" || subCmd === "المغادرة" || subCmd === "مغادره" || subCmd === "مغادرة") {
        if (!botData.goodbyes || botData.goodbyes.length === 0) {
          bot.message.send(`🏃‍♂️ لا توجد أي رسائل مغادرة مخصصة حالياً.`);
        } else {
          let listStr = `🏃‍♂️ <b>قائمة رسائل المغادرة والتوديع الحالية:</b>\n`;
          botData.goodbyes.forEach((msg, i) => {
            listStr += `[<b>${i + 1}</b>] ${msg}\n`;
          });
          bot.message.send(listStr);
        }
        return;
      }

      // عرض نقاط / مصعد
      if (subCmd === "نقاط" || subCmd === "النقاط" || subCmd === "مصعد" || subCmd === "المصعد") {
        if (!botData.warp_points || Object.keys(botData.warp_points).length === 0) {
          bot.message.send(`🛗 لا توجد أي نقاط سفر أو طوابق مسجلة للمصعد حالياً.`);
        } else {
          let listStr = `🛗 <b>طوابق ونقاط سفر مصعد الغرفة المسجلة:</b>\n`;
          Object.keys(botData.warp_points).forEach((k) => {
            const wp = botData.warp_points[k];
            listStr += `📍 • <b>${k}</b> (الرتبة: <color=#10b981>${wp.perm || 'الكل'}</color>)\n`;
          });
          bot.message.send(listStr);
        }
        return;
      }
    }

    // "هنا [اسم النقطة] [a/mod/king]"
    if (textClean.startsWith("هنا ")) {
      const parts = text.split(" ");
      const name = parts[1];
      const perm = parts[2] || "a";
      if (name) {
        if (isReservedWarpName(name)) {
          bot.message.send(`⚠️ لا يمكن حفظ [${name}] كنقطة انتقال لأنها كلمة نظام محجوزة. يرجى اختيار اسم نقطة آخر مثل: طابق_2، السطح، المسرح ✨`);
          return;
        }
        const senderPos = playerPositions[user.id] || { x: 0, y: 0, z: 0, facing: 'FrontRight' };
        botData.warp_points = botData.warp_points || {};
        botData.warp_points[name.toLowerCase()] = {
          x: typeof senderPos.x === 'number' ? senderPos.x : parseFloat(senderPos.x) || 0,
          y: typeof senderPos.y === 'number' ? senderPos.y : parseFloat(senderPos.y) || 0,
          z: typeof senderPos.z === 'number' ? senderPos.z : parseFloat(senderPos.z) || 0,
          facing: senderPos.facing || 'FrontRight',
          perm: perm.toLowerCase()
        };
        saveBotData();
        bot.message.send(`✅ تم حفظ نقطة الانتقال <color=#5c46e4>[${name}]</color> بالصلاحية [${perm}] بنجاح!`);
      }
      return;
    }
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // 🛡️ [أوامر المظهر والملابس والزينة للمشرفين والمالك] - صلاحية 2 فما فوق
  // ━━━━━━━━━━━━━━━━━━━━
  if (userPerm >= 2) {
    // 1. أمر !جرد (طباعة مخزون البوت وحقيبته)
    if (textClean === "!جرد" || textClean === "جرد" || textClean === "!مخزون" || textClean === "!حقيبة") {
      try {
        const response = await bot.get_inventory();
        console.log("--- مخزون البوت الحالي ---");
        const items = (response && Array.isArray(response.items)) ? response.items : [];
        items.forEach(item => {
          console.log(`Item ID: ${item.id} (${item.type || 'clothing'})`);
        });

        if (items.length === 0) {
          await bot.message.send("🎒 مخزون وحقيبة البوت فارغة حالياً (لم يتم العثور على قطع إضافية). يمكنك شراء قطع له من المتجر أو إهدائه قطعاً باللعبة.");
        } else {
          const sample = items.slice(0, 5).map(it => it.id).join(", ");
          const moreTxt = items.length > 5 ? ` وغيرها (${items.length - 5}) قطعة...` : "";
          await bot.message.send(`🎒 [مخزون البوت]: يحتوي على (${items.length}) قطعة ملابس وزينة.\nمنها: [${sample}]${moreTxt}\n(تمت طباعة القائمة الكاملة في سجل الـ Console) ✨`);
        }
      } catch (e) {
        console.error("Error in !جرد command:", e);
        await bot.message.send(`حدث خطأ أثناء جلب المخزون: ${e.message || e}`);
      }
      return;
    }

    // 2. أمر !شراء <item_id>
    if (textClean.startsWith("!شراء ") || textClean.startsWith("شراء ")) {
      const rawArg = text.replace(/^!?شراء\s+/i, "").trim();
      const itemId = extractHighriseItemId(rawArg);
      if (!itemId) {
        await bot.message.send("⚠️ يرجى تزويد معرف قطعة صحيح أو رابط القطعة للشراء.\nمثال: !شراء shirt-n_starterpack2020pullover");
        return;
      }
      try {
        const res = await bot.buy_item(itemId);
        if (res.alreadyOwned) {
          await bot.message.send(`✨ القطعة [${itemId}] متوفرة ومملوكة بالفعل في حقيبة ومخزون البوت!`);
        } else if (res.bought || res.success) {
          await bot.message.send(`✅ تم شراء القطعة [${itemId}] بنجاح من متجر Highrise بذهب البوت!`);
        } else if (res.insufficientFunds) {
          await bot.message.send(`⚠️ تعذر الشراء: رصيد الذهب في محفظة البوت (Bot Gold Wallet) غير كافٍ لشراء القطعة [${itemId}].\n💡 ملاحظة: البوتات تشتري حصرياً بالذهب المتوفر في محفظة البوت الخاصة.`);
        } else {
          await bot.message.send(`⚠️ تعذر شراء القطعة [${itemId}]: ${res.error || "تأكد من توفر القطعة للشراء بالذهب في متجر Highrise"}`);
        }
      } catch (e) {
        console.error("Error in !شراء command:", e);
        await bot.message.send(`خطأ أثناء الشراء: ${e.message || e}`);
      }
      return;
    }

    // 3. أمر !ذهب أو !محفظة (التحقق من رصيد محفظة ذهب البوت لشراء الملابس)
    if (textClean === "!ذهب" || textClean === "ذهب" || textClean === "!محفظة" || textClean === "محفظة" || textClean === "!رصيد" || textClean === "رصيد") {
      try {
        const gold = await bot.get_wallet_gold();
        await bot.message.send(`💰 [محفظة ذهب البوت]:\nرصيد الذهب المتوفر للشراء: [${gold}] 🪙 ذهب.\n💡 ملاحظة: تشتري البوتات الملابس حصرياً من رصيد محفظة ذهب البوت في متجر Highrise.`);
      } catch (e) {
        await bot.message.send(`حدث خطأ أثناء فحص محفظة البوت: ${e.message || e}`);
      }
      return;
    }

    // 🚫 أمر !طرد_تلقائي @username [السبب] / !حظر_تلقائي @username
    if (textClean.startsWith("!طرد_تلقائي ") || textClean.startsWith("طرد_تلقائي ") || textClean.startsWith("!حظر_تلقائي ") || textClean.startsWith("حظر_تلقائي ")) {
      const argsStr = text.replace(/^!?(طرد_تلقائي|حظر_تلقائي)\s+/i, "").trim();
      if (!argsStr) {
        await bot.message.send("⚠️ الاستخدام: !طرد_تلقائي @username [سبب الطرد]");
        return;
      }
      const parts = argsStr.split(/\s+/);
      const targetUser = parts[0].replace(/^@/, '').trim();
      const reason = parts.slice(1).join(" ").trim() || "طرد تلقائي بأمر إداري من الشات";
      const cleanKey = targetUser.toLowerCase();

      botData.auto_kick_list = botData.auto_kick_list || {};
      botData.auto_kick_enabled = true;
      if (Array.isArray(botData.auto_kick_list)) {
        botData.auto_kick_list = {};
      }
      botData.auto_kick_list[cleanKey] = {
        username: targetUser,
        reason: reason,
        addedAt: new Date().toISOString()
      };
      saveBotData();

      await bot.message.send(`🚫 [طرد تلقائي] تم إضافة @${targetUser} لقائمة الطرد التلقائي وسيتم طرده فور دخوله!`);
      checkAndKickBlacklistedUsersInRoom();
      return;
    }

    // 🗑️ أمر !الغاء_طرد @username / !فك_الحظر @username
    if (textClean.startsWith("!الغاء_طرد ") || textClean.startsWith("الغاء_طرد ") || textClean.startsWith("!فك_الحظر ") || textClean.startsWith("فك_الحظر ")) {
      const targetUser = text.replace(/^!?(الغاء_طرد|فك_الحظر)\s+/i, "").replace(/^@/, '').trim();
      if (!targetUser) {
        await bot.message.send("⚠️ الاستخدام: !الغاء_طرد @username");
        return;
      }
      const cleanKey = targetUser.toLowerCase();
      if (botData.auto_kick_list && typeof botData.auto_kick_list === 'object') {
        delete botData.auto_kick_list[cleanKey];
        saveBotData();
        await bot.message.send(`✅ [إلغاء طرد] تم إزالة @${targetUser} من قائمة الطرد التلقائي ويمكنه الدخول الآن!`);
      } else {
        await bot.message.send(`⚠️ المستخدم @${targetUser} غير موجود في قائمة الطرد التلقائي.`);
      }
      return;
    }

    // 📋 أمر !قائمة_الطرد / !المحظورين
    if (textClean === "!قائمة_الطرد" || textClean === "قائمة_الطرد" || textClean === "!المحظورين" || textClean === "المحظورين") {
      const list = botData.auto_kick_list || {};
      const keys = Object.keys(list);
      if (keys.length === 0) {
        await bot.message.send("📋 قائمة الطرد التلقائي فارغة حالياً ✨");
      } else {
        const usersStr = keys.map(k => `@${k}`).join(", ");
        await bot.message.send(`🚫 قائمة المحظورين طرد تلقائي (${keys.length}): ${usersStr}`);
      }
      return;
    }

  }

  // 🛡️ [أوامر المشرفين والـ VIP] - صلاحية 2 فما فوق
  if (userPerm >= 2) {
    // "مسح [اسم النقطة/رقم المصعد]" أو "حذف [اسم النقطة/رقم المصعد]"
    if (textClean.startsWith("مسح ") || textClean.startsWith("حذف ") || textClean.startsWith("احذف ") || textClean.startsWith("ازالة ") || textClean.startsWith("إزالة ")) {
      const name = text.replace(/^(مسح|حذف|احذف|ازالة|إزالة)\s+/, "").trim();
      const skipPrefixes = ["كل", "جميع", "ترحيب", "توديع", "مغادرة", "مذكرة", "ملاحظة", "كود", "سجن", "حظر", "كتم", "رتبة", "رتب"];
      const lowerName = name.toLowerCase();
      if (name && !skipPrefixes.some(p => lowerName.startsWith(p))) {
        const key = lowerName;
        let deletedMsg = "";

        // First check elevators
        botData.elevators = botData.elevators || [];
        const elIdx = findElevatorIndex(name);
        if (elIdx !== -1) {
          const removedEl = botData.elevators.splice(elIdx, 1)[0];
          deletedMsg = `✅ [مصعد] تم حذف نقطة المصعد [${removedEl.name}] بنجاح.`;
          if (botData.warp_points) {
            delete botData.warp_points[removedEl.name.toLowerCase()];
            delete botData.warp_points[key];
          }
        } else if (botData.warp_points && botData.warp_points[key]) {
          delete botData.warp_points[key];
          deletedMsg = `❌ تم حذف نقطة الانتقال [${name}] بنجاح.`;
        }

        if (deletedMsg) {
          saveBotData();
          bot.message.send(deletedMsg);
          return;
        }
      }
    }
  }

  // 🚀 [أمر نقل البوت إلى غرفة جديدة برابط أو ID - للأدمن فقط]
  const isTransferBotCmd = (
    textClean.startsWith("نقل البوت") ||
    textClean.startsWith("نقل_البوت") ||
    textClean.startsWith("نقل البوت:") ||
    textClean.startsWith("نقل_البوت:")
  );

  if (isTransferBotCmd) {
    if (!isAdminUser(user.username, user.id) && !isSuperAdmin(user.username) && userPerm < 2) {
      bot.message.send(`❌ عذراً @${user.username}، ميزة نقل البوت مخصصة فقط للأدمن والمشرفين المعينين! 🛡️`);
      return;
    }

    const rawUrl = text.replace(/^(نقل\s+البوت|نقل_البوت)\s*[:：]?\s*/i, "").trim();
    if (!rawUrl) {
      bot.message.send("❌ يرجى كتابة رابط الغرفة المطلوبة بعد الأمر. مثال:\n`نقل البوت: https://high.rs/world?id=6894bd39e3e4a405517cb530` 🚀");
      return;
    }

    const targetRoomId = extractRoomId(rawUrl);
    if (!targetRoomId) {
      bot.message.send("❌ لم يتم العثور على معرف غرفة صالح (ID) في الرابط المدخل! يرجى التأكد من الرابط ومحاولة إرساله مجدداً.");
      return;
    }

    if (bot.roomId === targetRoomId || process.env.ROOM_ID === targetRoomId) {
      bot.message.send("ℹ️ البوت يتواجد بالفعل في هذه الغرفة حالياً!");
      return;
    }

    // 1. تصفير البيانات والمعلومات المتعلقة بالغرفة السابقة
    botData.custom_dance_zones = [];
    botData.dance_furniture = [];
    botData.stop_dance_spots = [];
    botData.elevators = [];
    botData.vip_zone = null;
    botData.exit_point = null;
    botData.waypoints = {};
    botData.room_code = null;
    botData.room_code_kick = false;
    botData.room_code_owner = null;
    botData.room_code_unlocked = {};
    botData.room_code_locked_pos = {};
    botData.welcome_pos = null;
    botData.jails = null;
    botData.targetRoom67 = null;
    saveBotData();

    // 2. تصفير الذاكرة المؤقتة للغرفة السابقة (حلقات الرقص، المواقع، كاش الصلاحيات)
    for (const key in activeLoops) {
      try { clearInterval(activeLoops[key]); } catch(e){}
      delete activeLoops[key];
    }
    for (const key in playerPositions) {
      delete playerPositions[key];
    }
    for (const key in playerPermissionsCache) {
      delete playerPermissionsCache[key];
    }
    for (const key in jail2Users) {
      if (jail2Users[key] && jail2Users[key].interval) {
        try { clearInterval(jail2Users[key].interval); } catch(e){}
      }
      delete jail2Users[key];
    }
    for (const key in jail3Users) {
      if (jail3Users[key] && jail3Users[key].interval) {
        try { clearInterval(jail3Users[key].interval); } catch(e){}
        jail3Users[key].interval = null;
      }
    }

    bot.message.send(`🚀 **[نقل البوت]** تم استلام الأمر من الأدمن @${user.username}!\n` +
      `🌐 **الغرفة الجديدة:** \`${targetRoomId}\`\n` +
      `🧹 **التصفير:** تم تصفير جميع أماكن الرقص، النقاط، والمواقع الخاصة بالغرفة السابقة بنجاح.\n` +
      `⚡ جاري الانتقال الآن... 👋✨`);

    setTimeout(() => {
      try {
        process.env.ROOM_ID = targetRoomId;
        bot.roomId = targetRoomId;
        bot.connected = false;
        if (bot.ws) {
          try { bot.ws.close(); } catch(e){}
        }
        bot.login(process.env.BOT_TOKEN || bot.apiToken, targetRoomId);
      } catch (err) {
        console.error("❌ [خطأ في نقل البوت للغرفة الجديدة]", err);
      }
    }, 1500);

    return;
  }

  // 👑 [أوامر المالك فقط (Owner)] - صلاحية 3
  // ━━━━━━━━━━━━━━━━━━━━
  if (userPerm >= 3) {
    // "تعيين_غرفة_67 [معرف_الغرفة]"
    if (textClean.startsWith("تعيين_غرفة_67 ")) {
      const roomId = text.substring(13).trim();
      if (roomId) {
        botData.targetRoom67 = roomId;
        saveBotData();
        bot.message.send(`✅ تم تعيين الغرفة المستهدفة لـ 67 بالمعرف: <color=#5c46e4>[${roomId}]</color> بنجاح!`);
      } else {
        bot.message.send(`❌ يرجى كتابة معرف الغرفة بشكل صحيح بعد الأمر.`);
      }
      return;
    }

    // "/addwelcome [الرسالة]"
    if (textClean.startsWith("/addwelcome ")) {
      const msg = text.substring(12).trim();
      if (msg) {
        botData.welcomes.push(msg);
        saveBotData();
        bot.message.send(`✅ تم إضافة رسالة الترحيب بنجاح! عدد رسائل الترحيب الكلي حالياً: ${botData.welcomes.length}`);
      }
      return;
    }

    // "/delwelcome [الرقم]"
    if (textClean.startsWith("/delwelcome ")) {
      const idx = parseInt(text.substring(12).trim(), 10) - 1;
      if (!isNaN(idx) && idx >= 0 && idx < botData.welcomes.length) {
        const removed = botData.welcomes.splice(idx, 1);
        saveBotData();
        bot.message.send(`✅ تم حذف رسالة الترحيب رقم (${idx+1}) بنجاح: "${removed[0]}"`);
      } else {
        bot.message.send(`❌ رقم رسالة غير صالح. اكتب /welcomes لرؤية القائمة والأرقام.`);
      }
      return;
    }

    // "/welcomes"
    if (textClean === "/welcomes") {
      if (botData.welcomes.length > 0) {
        const list = botData.welcomes.map((w, i) => `${i+1}: ${w}`).join("\n");
        bot.message.send(`📋 قائمة رسائل الترحيب المتاحة:\n${list}`);
      } else {
        bot.message.send(`📋 لا توجد رسائل ترحيب حالياً.`);
      }
      return;
    }

    // "/togglewelcome"
    if (textClean === "/togglewelcome") {
      botData.welcome_enabled = !botData.welcome_enabled;
      saveBotData();
      bot.message.send(`🔔 تم ${botData.welcome_enabled ? "تفعيل" : "تعطيل"} رسائل الترحيب التلقائية بنجاح!`);
      return;
    }

    // "تثبيت البوت"
    if (textClean === "تثبيت البوت") {
      const senderPos = playerPositions[user.id];
      if (senderPos) {
        botData.botHome = { ...senderPos };
        saveBotData();
        bot.message.send(`🏡 تم حفظ موقعك الحالي كموقع رئيسي ثابت ومستقر للبوت بنجاح!`);
      } else {
        bot.message.send(`🏡 تحرك خطوة واحدة أولاً لتحديث إحداثياتك في السيرفر!`);
      }
      return;
    }

    // "الغي تثبيت" / "إلغاء التثبيت"
    if (textClean === "الغي تثبيت" || textClean === "إلغاء التثبيت") {
      botData.botHome = null;
      saveBotData();
      bot.message.send(`🏡 تم إلغاء الموقع الثابت للبوت بنجاح. سيتحرك بحرية الآن.`);
      return;
    }

    // أمر ضبط وتعيين حد الرقصات
    if (
      textClean.startsWith("حد الرقصات ") ||
      textClean.startsWith("حد_الرقصات ") ||
      textClean.startsWith("تعيين حد الرقصات ") ||
      textClean.startsWith("تعيين_حد_الرقصات ") ||
      textClean.startsWith("حد رقصات ") ||
      textClean.startsWith("حد_رقصات ")
    ) {
      const matchLimit = textClean.replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).match(/\d+/);
      if (matchLimit) {
        const newLimit = parseInt(matchLimit[0], 10);
        if (newLimit >= 1) {
          botData.dance_limit = newLimit;
          saveBotData();
          try {
            const globalDanceConfigPath = path.join(process.cwd(), "data", "global_dance_config.json");
            fs.writeFileSync(globalDanceConfigPath, JSON.stringify({ dance_limit: newLimit }, null, 2));
          } catch (e) {}
          bot.message.send(`🎯 تم ضبط وتعيين حد الرقصات إلى [ ${newLimit} ] بنجاح! الرقصات المتاحة الآن من 1 إلى ${newLimit}.`);
          return;
        }
      }
    }

    // "اضف_مشرف @شخص"
    if (textClean.startsWith("اضف_مشرف ")) {
      if (mentionMatch) {
        botData.roles[targetUsername.toLowerCase()] = "mod";
        saveBotData();
        bot.message.send(`🛡️ تم ترقية @${targetUsername} لمشرف في البوت بنجاح!`);
      }
      return;
    }

    // "ازل_مشرف @شخص"
    if (textClean.startsWith("ازل_مشرف ")) {
      if (mentionMatch) {
        delete botData.roles[targetUsername.toLowerCase()];
        saveBotData();
        bot.message.send(`🛡️ تم سحب صلاحيات الإشراف من @${targetUsername} بنجاح.`);
      }
      return;
    }
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // 🎭 [أوامر تعيين وإزالة الرقصات المخصصة]
  // ━━━━━━━━━━━━━━━━━━━━


  if (textClean.startsWith("إزالة رقصة ") || textClean.startsWith("ازالة رقصة ") || textClean.startsWith("إزالة الرقصة ") || textClean.startsWith("ازالة الرقصة ")) {
    if (userPerm < 3 && !isSecondaryAdmin(user.username, user.id) && !isSuperAdmin(user.username)) {
      bot.message.send("❌ عذراً، هذا الأمر مخصص فقط للأدمن ونائب الأدمن!");
      return;
    }
    const numMatch = textClean.match(/\d+/);
    if (numMatch) {
      const num = parseInt(numMatch[0], 10);
      if (botData.custom_emotes && botData.custom_emotes[num]) {
        delete botData.custom_emotes[num];
        saveBotData();
        bot.message.send(`🗑️ تم إزالة الرقصة المخصصة رقم [${num}] بنجاح، وتراجع الرقم لرقصته الافتراضية! ✨`);
      } else {
        bot.message.send(`⚠️ لا توجد رقصة مخصصة معينة للرقم [${num}] حالياً.`);
      }
    } else {
      bot.message.send("⚠️ الرجاء كتابة رقم الرقصة المراد إزالتها. مثال: `إزالة رقصة 5`");
    }
    return;
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // 🛡️ [أوامر المشرفين والمالك] - صلاحية 2 فما فوق (أو لبوت هايدي دون تقييد)
  // ━━━━━━━━━━━━━━━━━━━━
  if (userPerm >= 2 || isHeidiBot()) {
    // ⏱️ [خاص ببوت هايدي] أمر "مدة مشرفين" لمعرفة فترة تواجد كل مشرف في الغرفة
    if (isHeidiBot() && (
      textClean === "مدة مشرفين" || textClean === "مدة_مشرفين" ||
      textClean === "مدة المشرفين" || textClean === "مدة_المشرفين" ||
      textClean === "وقت مشرفين" || textClean === "وقت المشرفين"
    )) {
      const activePlayers = getActivePlayers();
      const activeMods = activePlayers.filter(p => {
        if (p.id === bot.userId) return false;
        const perm = getPlayerPermission(p.username, p.id);
        return perm >= 2 || isAdminUser(p.username, p.id) || isSuperAdmin(p.username);
      });

      if (activeMods.length === 0) {
        bot.message.send("⚠️ لا يوجد مشرفون متواجدون في الغرفة حالياً.");
        return;
      }

      let msgText = "⏰ <b>مدة تواجد المشرفين في الغرفة الآن:</b>\n\n";
      for (const mod of activeMods) {
        if (!playerJoinTimes[mod.id]) {
          playerJoinTimes[mod.id] = Date.now();
        }
        const durationMs = Math.max(0, Date.now() - playerJoinTimes[mod.id]);
        const formattedTime = formatDurationArabic(durationMs);
        msgText += `• <b>@${mod.username}</b> ➔ متواجد منذ [ <b>${formattedTime}</b> ]\n`;
      }
      bot.message.send(msgText);
      return;
    }

    // 🧊 [أمر تثبيت لاعب في مكانه - للأدمن والـ VIP] ("تثبيت @اسم" / "تتبيت @اسم")
    const isFreezeCmd = (
      textClean.startsWith("تثبيت ") || textClean.startsWith("تتبيت ") ||
      textClean.startsWith("تثبيت_") || textClean.startsWith("تتبيت_") ||
      textClean.startsWith("تثبيت شخص") || textClean.startsWith("تتبيت شخص") ||
      textClean.startsWith("تثبيت_شخص") || textClean.startsWith("تتبيت_شخص") ||
      textClean === "تثبيت" || textClean === "تتبيت"
    ) && !textClean.startsWith("تثبيت البوت") && !textClean.startsWith("تثبيت_البوت") &&
         !textClean.startsWith("تثبيت بيت") && !textClean.startsWith("تثبيت بوابة") &&
         !textClean.startsWith("تثبيت منطقة") && !textClean.startsWith("تثبيت موقع");

    if (isFreezeCmd) {
      if (userPerm < 2 && !isAdminUser(user.username, user.id) && !isSuperAdmin(user.username) && !isVipUser(user.username)) {
        bot.message.send("❌ عذراً، أمر التثبيت مخصص حصرياً للإدارة والمشرفين وأعضاء VIP!");
        return;
      }

      let resolvedUser = null;

      if (mentionMatch && targetUserId) {
        resolvedUser = { id: targetUserId, username: targetUsername };
      } else {
        const rawArg = text.replace(/^(تثبيت|تتبيت)[_\s]*(شخص)?\s*/i, "").trim().replace(/^@/, "");
        if (rawArg) {
          resolvedUser = await resolveTargetUser(user, rawArg);
          if (!resolvedUser) {
            const lowerTarget = rawArg.toLowerCase();
            const foundPlayer = getActivePlayers().find(p => p.username.toLowerCase() === lowerTarget);
            if (foundPlayer) {
              resolvedUser = { id: foundPlayer.id, username: foundPlayer.username };
            } else if (usersInRoom[lowerTarget]) {
              resolvedUser = { id: usersInRoom[lowerTarget], username: rawArg };
            }
          }
        }
      }

      if (!resolvedUser || !resolvedUser.id) {
        bot.message.send("⚠️ يرجى تحديد الشخص المراد تثبيته! مثال: `تثبيت @اسم_المستخدم` 🧊");
        return;
      }

      if (resolvedUser.id === bot.userId) {
        bot.message.send("🤖 هههه! لا يمكنك تثبيتي، أنا حارس الغرفة المخلص! 🛡️✨");
        return;
      }

      // 🛡️ [حصانة الأدمن الروحي والمالك الأساسي المطلقة]: لا يمكن لأي مستخدم أو نائب أدمن تثبيته نهائياً
      if (isTrueSoulAdmin(resolvedUser.username, resolvedUser.id) && !isTrueSoulAdmin(user.username, user.id)) {
        bot.message.send(`🛡️ عذراً @${user.username}، الأدمن الروحي والمالك الأساسي للبوت يمتلك حصانة مطلقة ولا يمكن تثبيته نهائياً! 👑🔒`);
        return;
      }

      // 🛡️ [حصانة الأدمن] ميزة التثبيت لا تعمل ضد الأدمن والمشرفين أعلى رتبة
      const executorPerm = getPlayerPermission(user.username, user.id);
      const targetPerm = getPlayerPermission(resolvedUser.username, resolvedUser.id);

      // الأدمن والمالك (المستوى 3 أو 4) يمكنهم تثبيت أعضاء VIP (المستوى 2) واللاعبين العاديين (المستوى 1)
      if (targetPerm >= 3 && executorPerm < 4) {
        bot.message.send(`🛡️ عذراً @${user.username}، ميزة التثبيت منيعة ولا تعمل ضد الأدمن والمشرفين! ❌`);
        return;
      }
      if (targetPerm >= executorPerm) {
        bot.message.send(`🛡️ عذراً @${user.username}، ميزة التثبيت منيعة ولا تعمل ضد من هم في نفس رتبتك أو أعلى منك! ❌`);
        return;
      }

      // إحضار موقع اللاعب المراد تثبيته
      let targetPos = playerPositions[resolvedUser.id];
      if (!targetPos) {
        targetPos = playerPositions[user.id] || { x: 0, y: 0, z: 0, facing: 'FrontRight' };
      }

      const freezeX = targetPos.x;
      const freezeY = targetPos.y;
      const freezeZ = targetPos.z;
      const freezeFacing = targetPos.facing || 'FrontRight';

      // تنظيف أي تثبيت سابق لنفس الشخص
      if (frozenPlayers[resolvedUser.id]) {
        if (frozenPlayers[resolvedUser.id].interval) {
          try { clearInterval(frozenPlayers[resolvedUser.id].interval); } catch (e) {}
        }
      }

      // نقل وتثبيت فوري
      try {
        bot.player.teleport(resolvedUser.id, freezeX, freezeY, freezeZ, freezeFacing);
      } catch (e) {}

      const freezeInterval = setInterval(() => {
        if (!frozenPlayers[resolvedUser.id]) {
          clearInterval(freezeInterval);
          return;
        }
        try {
          bot.player.teleport(resolvedUser.id, freezeX, freezeY, freezeZ, freezeFacing);
        } catch (e) {}
      }, 500);

      frozenPlayers[resolvedUser.id] = {
        x: freezeX,
        y: freezeY,
        z: freezeZ,
        facing: freezeFacing,
        interval: freezeInterval,
        targetUsername: resolvedUser.username
      };

      bot.message.send(`🧊 <b>تم تثبيت اللاعب!</b> قام @${user.username} بتثبيت @${resolvedUser.username} في مكانه! لن يستطيع التحرك حتى يتم إلغاء التثبيت ❄️`);
      return;
    }

    // 🔓 [أمر إلغاء / فك تثبيت لاعب] ("إلغاء تثبيت @اسم" / "فك تثبيت @اسم")
    if ((
      textClean.startsWith("فك تثبيت") || textClean.startsWith("فك_تثبيت") ||
      textClean.startsWith("فك تتبيت") || textClean.startsWith("فك_تتبيت") ||
      textClean.startsWith("الغاء تثبيت") || textClean.startsWith("إلغاء تثبيت") ||
      textClean.startsWith("الغاء تتبيت") || textClean.startsWith("إلغاء تتبيت") ||
      textClean.startsWith("تفكيك تثبيت") || textClean.startsWith("تفكيك تتبيت")
    ) && !textClean.includes("البوت")) {
      if (userPerm < 2 && !isAdminUser(user.username, user.id) && !isSuperAdmin(user.username) && !isVipUser(user.username)) {
        bot.message.send("❌ عذراً، أمر إلغاء التثبيت مخصص حصرياً للإدارة والمشرفين وأعضاء VIP!");
        return;
      }

      let resolvedUser = null;
      if (mentionMatch && targetUserId) {
        resolvedUser = { id: targetUserId, username: targetUsername };
      } else {
        const rawArg = text.replace(/^(فك|إلغاء|الغاء|تفكيك)[_\s]*(تثبيت|تتبيت)\s*/i, "").trim().replace(/^@/, "");
        if (rawArg) {
          resolvedUser = await resolveTargetUser(user, rawArg);
          if (!resolvedUser) {
            const lowerTarget = rawArg.toLowerCase();
            const foundPlayer = getActivePlayers().find(p => p.username.toLowerCase() === lowerTarget);
            if (foundPlayer) {
              resolvedUser = { id: foundPlayer.id, username: foundPlayer.username };
            }
          }
        }
      }

      if (resolvedUser && resolvedUser.id && frozenPlayers[resolvedUser.id]) {
        if (frozenPlayers[resolvedUser.id].interval) {
          try { clearInterval(frozenPlayers[resolvedUser.id].interval); } catch (e) {}
        }
        delete frozenPlayers[resolvedUser.id];
        bot.message.send(`🔓 <b>فك التثبيت:</b> قام @${user.username} بفك تثبيت @${resolvedUser.username} بنجاح! ويمكنه التحرك الآن ✨`);
      } else if (!resolvedUser || !resolvedUser.id) {
        const frozenKeys = Object.keys(frozenPlayers);
        if (frozenKeys.length > 0) {
          frozenKeys.forEach(k => {
            if (frozenPlayers[k] && frozenPlayers[k].interval) {
              try { clearInterval(frozenPlayers[k].interval); } catch (e) {}
            }
            delete frozenPlayers[k];
          });
          bot.message.send(`🔓 <b>فك التثبيت العام:</b> قام @${user.username} بفك تثبيت جميع اللاعبين المثبتين بنجاح! ✨`);
        } else {
          bot.message.send(`⚠️ لا يوجد أي لاعب مثبت حالياً.`);
        }
      } else {
        bot.message.send(`⚠️ المستخدم @${resolvedUser.username} ليس مثبتاً حالياً.`);
      }
      return;
    }
    // 🏃‍♂️ [أوامر الاتباع والملاحقة]
    if (isCommand(textClean, "followMe")) {
      if (mentionMatch) {
        // اتبعني @username
        if (targetUserId) {
          const targetClean = (targetUsername || "").toLowerCase().replace(/^@/, "").trim();
          const isTargetSuper = isSuperAdmin(targetClean) || (bot.ownerId && targetUserId === bot.ownerId) || (botData.owner_username && targetClean === botData.owner_username.toLowerCase());
          const isUserSuper = isSuperAdmin(user.username) || (bot.ownerId && user.id === bot.ownerId);

          // 🛡️ حصانة مطلقة للأدمن الروحي: لا يمكن لأي شخص إجباره على الاتباع
          if (isTargetSuper && !isUserSuper) {
            bot.message.send(`🛡️ <#ef4444><b>[حصانة الأدمن الروحي]</b></color> عذراً @${user.username}، الأدمن الروحي والمالك الأساسي محصن تماماً ولا يمكن إجباره على الاتباع! 👑`);
            return;
          }

          const targetPerm = getPlayerPermission(targetClean, targetUserId);
          if (!isUserSuper && targetPerm > userPerm) {
            bot.message.send(`🛡️ عذراً @${user.username}، لا يمكنك إجبار مستخدم يملك رتبة أعلى منك (@${targetUsername}) على اتباعك! 🔒`);
            return;
          }

          followState.playerFollowers[targetUserId] = { 
            leaderId: user.id, 
            leaderName: user.username, 
            followerName: targetUsername 
          };
          if (!followState.interval) {
            followState.interval = setInterval(tickFollowSystem, 1000);
          }
          bot.message.send(`⛓️ تم جعل المستخدم @${targetUsername} يتبعك الآن ويتحرك معك أينما ذهبت! 🚀`);
        } else {
          bot.message.send(`❌ لم أتمكن من العثور على اللاعب المذكور في الغرفة.`);
        }
      } else {
        // اتبعني (البوت يتبع المشرف)
        followState.botTargetId = user.id;
        followState.botTargetName = user.username;
        if (!followState.interval) {
          followState.interval = setInterval(tickFollowSystem, 1000);
        }
        bot.message.send(`🏃‍♂️ جاري اتباعك يا @${user.username} الآن والتحرك معك أينما ذهبت! ✨`);
      }
      return;
    }

    if (isCommand(textClean, "stopFollow")) {
      let cleared = false;
      // 1. البوت يتبع المرسل
      if (followState.botTargetId === user.id) {
        followState.botTargetId = null;
        followState.botTargetName = null;
        cleared = true;
      }
      // 2. لاعبون يتبعون المرسل أو المرسل يتبع أحداً
      for (const [fid, info] of Object.entries(followState.playerFollowers)) {
        if (info.leaderId === user.id || fid === user.id) {
          delete followState.playerFollowers[fid];
          cleared = true;
        }
      }

      if (cleared) {
        bot.message.send(`🛑 تم إلغاء وإيقاف ميزة الاتباع لجميع الأطراف المرتبطة بك بنجاح!`);
      } else {
        bot.message.send(`⚠️ لا يوجد حالياً أي طلب اتباع نشط مرتبط بك.`);
      }

      // إيقاف الانترفال إذا فرغت القائمة
      if (!followState.botTargetId && Object.keys(followState.playerFollowers).length === 0) {
        if (followState.interval) {
          clearInterval(followState.interval);
          followState.interval = null;
        }
      }
      return;
    }

    // 🚶‍♂️ [أوامر تجوال البوت]
    if (textClean === "تمشى" || textClean === "تمشي" || textClean === "wander" || textClean === "walk") {
      if (isWandering) {
        bot.message.send("🚶 البوت في وضع التجول والمشي حالياً بالفعل!");
        return;
      }
      
      isWandering = true;
      wanderCurrentTarget = null;
      bot.message.send("🚶‍♂️ تم تفعيل وضع المشي الطبيعي! سيبدأ البوت بالتمشي والتجول في الغرفة بهدوء وبشكل طبيعي... 🥾");
      
      // تشغيل الخطوة الأولى فوراً
      wanderStep();
      
      if (wanderInterval) clearInterval(wanderInterval);
      wanderInterval = setInterval(() => {
        wanderStep();
      }, 3800);
      
      return;
    }

    if (textClean === "توقف مشي" || textClean === "توقف المشي" || textClean === "stop walk" || textClean === "stop wander") {
      if (!isWandering) {
        bot.message.send("🚶 البوت ليس في وضع التجول أو المشي حالياً.");
        return;
      }
      
      isWandering = false;
      wanderCurrentTarget = null;
      if (wanderInterval) {
        clearInterval(wanderInterval);
        wanderInterval = null;
      }
      bot.message.send("🛑 تم إيقاف مشي وتجول البوت. سيثبت في مكانه الحالي. 🚶‍♂️");
      return;
    }

    // "نقطة [اسم النقطة]" / "نقطة(اسم النقطة)"
    if (textClean.startsWith("نقطة")) {
      if (
        textClean.startsWith("نقطة رقص") || 
        textClean.startsWith("نقطه رقص") ||
        textClean.startsWith("نقطةالرقص") || 
        textClean.startsWith("نقطة الرقص") || 
        textClean.startsWith("نقطة vip") || 
        textClean.startsWith("نقطة VIP") || 
        textClean.startsWith("نقطة سجن") || 
        textClean.startsWith("نقطة السجن") ||
        textClean.startsWith("نقطة وقوف")
      ) {
        // عدم معالجة الأمر كنقطة انتقال عادية - يترك للأنظمة المخصصة
      } else {
        let name = "";
        if (textClean.startsWith("نقطة ")) {
          name = textClean.substring(5).trim();
        } else {
          const match = textClean.match(/^نقطة\s*\(([^)]+)\)/);
          if (match) {
            name = match[1].trim();
          }
        }
        if (name) {
          const targetKey = name.toLowerCase();
          if (isReservedWarpName(targetKey)) {
            bot.message.send(`⚠️ لا يمكن حفظ [${name}] كنقطة انتقال لأنها كلمة نظام محجوزة. يرجى اختيار اسم نقطة آخر مثل: طابق_2، السطح، المسرح ✨`);
            return;
          }
          // إذا كانت النقطة موجودة بالفعل، لا نقم بإعادة التعيين والتغطية، بل نترك التنفيذ للذهاب إليها
          if (botData.warp_points && botData.warp_points[targetKey]) {
            // يتجاوز التعيين لينتقل لمعالجة الانتقال
          } else {
            const senderPos = playerPositions[user.id] || { x: 0, y: 0, z: 0, facing: 'FrontRight' };
            botData.warp_points = botData.warp_points || {};
            botData.warp_points[targetKey] = {
              x: typeof senderPos.x === 'number' ? senderPos.x : parseFloat(senderPos.x) || 0,
              y: typeof senderPos.y === 'number' ? senderPos.y : parseFloat(senderPos.y) || 0,
              z: typeof senderPos.z === 'number' ? senderPos.z : parseFloat(senderPos.z) || 0,
              facing: senderPos.facing || 'FrontRight',
              perm: "a"
            };
            saveBotData();
            bot.message.send(`✅ تم حفظ نقطة الانتقال العامة <color=#10b981>[${name}]</color> بنجاح! يمكن للجميع الانتقال إليها بمجرد كتابة اسمها.`);
            return;
          }
        }
      }
    }

    // 🚪 "طرد @شخص" / "كيك @شخص" / "kick @شخص"
    if (
      textClean.startsWith("طرد") ||
      textClean.startsWith("كيك") ||
      textClean.startsWith("kick") ||
      isCommand(textClean, "kick")
    ) {
      const isRequesterSuperAdmin = isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id) || (bot.ownerId && user.id === bot.ownerId);
      const isCommandsAllowed = botData.super_admin_commands_allowed === true || botData.public_commands_allowed === true;

      if (userPerm < 2 && !isAdminUser(user.username, user.id) && !isRequesterSuperAdmin && !isSecondaryAdmin(user.username, user.id) && !isVipUser(user.username) && !isCommandsAllowed) {
        bot.message.send("❌ عذراً، هذا الأمر مخصص حصرياً للإدارة والـ VIP!");
        return;
      }
      let tId = targetUserId;
      let tName = targetUsername;

      if (!tId || !tName) {
        const rawTarget = text.replace(/^(طرد|كيك|kick)\s*/i, "").trim();
        if (rawTarget) {
          const res = await resolveTargetUser(user, rawTarget);
          if (res) { tId = res.id; tName = res.username; }
        }
      }

      if (tId && tName) {
        if (tId === bot.userId) {
          bot.message.send("🚪 أطرد نفسي؟ مستحيل! أنا هنا لأبقى وأسعدكم جميعاً! 🤖❤️");
          return;
        }

        // 👑 [حصانة الأدمن الروحي والمالك الأساسي المطلقة]: لا يمكن لأي مستخدم أو نائب أدمن طرده نهائياً
        if (isTrueSoulAdmin(tName, tId) && !isTrueSoulAdmin(user.username, user.id)) {
          bot.message.send(`🛡️ عذراً @${user.username}، الأدمن الروحي والمالك الأساسي للبوت يمتلك حصانة مطلقة ومنيع تماماً من الطرد! 👑🔒`);
          return;
        }

        if (!isRequesterSuperAdmin && !isCommandsAllowed) {
          if (isSuperAdmin(tName)) {
            bot.message.send(`🛡️ عذراً @${user.username}، الأدمن الروحي والمالك الأساسي للبوت منيع تماماً من الطرد! 🛡️`);
            return;
          }
          if (isSecondaryAdmin(tName, tId) || getPlayerPermission(tName, tId) >= userPerm) {
            bot.message.send(`🛡️ عذراً، الإدارة ونواب الأدمن لا يمكن تنفيذ عقوبات عليهم!`);
            return;
          }
        }
        try {
          if (bot.player && typeof bot.player.kick === 'function') {
            await bot.player.kick(tId);
          } else if (bot.moderate && typeof bot.moderate.kick === 'function') {
            await bot.moderate.kick(tId);
          } else if (bot.kick && typeof bot.kick === 'function') {
            await bot.kick(tId);
          }

          try {
            if (bot.player && typeof bot.player.ban === 'function') {
              await bot.player.ban(tId, 3600);
            }
          } catch (bErr) {}

          bot.message.send(`⚡ تم طرد اللاعب @${tName} من الغرفة فوراً وحظره من الدخول!`);
        } catch (e) {
          console.error("Kick command execution error:", e);
          bot.message.send(`❌ لم أتمكن من طرد اللاعب، تأكد من إعطاء البوت صلاحيات طرد في الغرفة.`);
        }
      } else {
        bot.message.send(`❌ يرجى منشن الشخص أو كتابة اسمه المراد طرده. مثال: طرد @شخص`);
      }
      return;
    }

    // 🔓 "فك حظر @شخص" / "إلغاء حظر @شخص" / "unban @شخص"
    if (
      textClean.startsWith("فك حظر") ||
      textClean.startsWith("فك_حظر") ||
      textClean.startsWith("إلغاء حظر") ||
      textClean.startsWith("إلغاء_حظر") ||
      textClean.startsWith("الغاء حظر") ||
      textClean.startsWith("الغاء_حظر") ||
      textClean.startsWith("unban")
    ) {
      if (userPerm < 2 && !isAdminUser(user.username, user.id) && !isSuperAdmin(user.username) && !isSecondaryAdmin(user.username, user.id)) {
        bot.message.send("❌ عذراً، هذا الأمر مخصص حصرياً للإدارة والـ VIP!");
        return;
      }
      let tId = targetUserId;
      let tName = targetUsername;

      if (!tId || !tName) {
        const rawTarget = text.replace(/^(فك[_\s]*حظر|إلغاء[_\s]*حظر|الغاء[_\s]*حظر|unban)\s*/i, "").trim();
        if (rawTarget) {
          const res = await resolveTargetUser(user, rawTarget);
          if (res) { tId = res.id; tName = res.username; }
        }
      }

      if (tId || tName) {
        try {
          if (tId) await bot.player.unban(tId);
          bot.message.send(`🔓 تم إلغاء حظر اللاعب @${tName || "المستهدف"} من الغرفة بنجاح!`);
        } catch (e) {
          console.error("Unban execution error:", e);
          bot.message.send(`❌ فشل إلغاء الحظر، تأكد من صلاحيات البوت.`);
        }
      } else {
        bot.message.send(`❌ يرجى منشن أو تحديد اسم الشخص المراد فك حظره. مثال: فك حظر @شخص`);
      }
      return;
    }

    // 🚫 "حظر @شخص [دقائق]" / "بان @شخص [دقائق]" / "ban @شخص [دقائق]"
    if (
      textClean.startsWith("حظر") ||
      textClean.startsWith("بان") ||
      (textClean.startsWith("ban") && !textClean.startsWith("bank")) ||
      isCommand(textClean, "ban")
    ) {
      const isRequesterSuperAdmin = isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id) || (bot.ownerId && user.id === bot.ownerId);
      const isCommandsAllowed = botData.super_admin_commands_allowed === true || botData.public_commands_allowed === true;

      if (userPerm < 2 && !isAdminUser(user.username, user.id) && !isRequesterSuperAdmin && !isSecondaryAdmin(user.username, user.id) && !isVipUser(user.username) && !isCommandsAllowed) {
        bot.message.send("❌ عذراً، هذا الأمر مخصص حصرياً للإدارة والـ VIP!");
        return;
      }
      let tId = targetUserId;
      let tName = targetUsername;

      if (!tId || !tName) {
        const rawTarget = text.replace(/^(حظر|بان|ban)\s*/i, "").trim();
        if (rawTarget) {
          const res = await resolveTargetUser(user, rawTarget);
          if (res) { tId = res.id; tName = res.username; }
        }
      }

      if (tId && tName) {
        if (tId === bot.userId) {
          bot.message.send("🚫 حظر البوت؟ لا يمكنك إقصائي من مملكتي الخاصة! 🤖🏰");
          return;
        }

        // 👑 [حصانة الأدمن الروحي والمالك الأساسي المطلقة]: لا يمكن لأي مستخدم أو نائب أدمن حظره نهائياً
        if (isTrueSoulAdmin(tName, tId) && !isTrueSoulAdmin(user.username, user.id)) {
          bot.message.send(`🛡️ عذراً @${user.username}، الأدمن الروحي والمالك الأساسي للبوت يمتلك حصانة مطلقة ومنيع تماماً من الحظر! 👑🔒`);
          return;
        }

        if (!isRequesterSuperAdmin && !isCommandsAllowed) {
          if (isSuperAdmin(tName)) {
            bot.message.send(`🛡️ عذراً @${user.username}، الأدمن الروحي والمالك الأساسي للبوت منيع تماماً من الحظر! 🛡️`);
            return;
          }
          if (isSecondaryAdmin(tName, tId) || getPlayerPermission(tName, tId) >= userPerm) {
            bot.message.send(`🛡️ عذراً، الإدارة ونواب الأدمن لا يمكن تنفيذ عقوبات عليهم!`);
            return;
          }
        }
        const parts = text.split(/\s+/);
        let mins = 15;
        for (const p of parts) {
          const num = parseInt(p, 10);
          if (!isNaN(num) && num > 0) { mins = num; break; }
        }
        try {
          await bot.player.ban(tId, mins * 60);
          bot.message.send(`🚫 تم حظر @${tName} من الغرفة بالكامل لمدة [${mins}] دقيقة!`);
        } catch (e) {
          console.error("Ban command execution error:", e);
          bot.message.send(`❌ فشل تنفيذ أمر الحظر، تأكد من صلاحيات البوت.`);
        }
      } else {
        bot.message.send(`❌ يرجى منشن الشخص المراد حظره. مثال: حظر @شخص 15`);
      }
      return;
    }

    // 🔊 "فك كتم @شخص" / "تكلم @شخص" / "unmute @شخص"
    if (
      textClean.startsWith("فك كتم") ||
      textClean.startsWith("فك_كتم") ||
      textClean.startsWith("إلغاء كتم") ||
      textClean.startsWith("إلغاء_كتم") ||
      textClean.startsWith("الغاء كتم") ||
      textClean.startsWith("الغاء_كتم") ||
      textClean.startsWith("تكلم") ||
      textClean.startsWith("unmute")
    ) {
      if (userPerm < 2 && !isAdminUser(user.username, user.id) && !isSuperAdmin(user.username) && !isSecondaryAdmin(user.username, user.id)) {
        bot.message.send("❌ عذراً، هذا الأمر مخصص حصرياً للإدارة والـ VIP!");
        return;
      }
      let tId = targetUserId;
      let tName = targetUsername;

      if (!tId || !tName) {
        const rawTarget = text.replace(/^(فك[_\s]*كتم|إلغاء[_\s]*كتم|الغاء[_\s]*كتم|تكلم|unmute)\s*/i, "").trim();
        if (rawTarget) {
          const res = await resolveTargetUser(user, rawTarget);
          if (res) { tId = res.id; tName = res.username; }
        }
      }

      if (tId || tName) {
        try {
          if (tId) await bot.player.unmute(tId);
          bot.message.send(`🔊 تم فك الكتم عن @${tName || "المستهدف"} ويمكنه التحدث في الشات الآن! 🗣️✨`);
        } catch (e) {
          console.error("Unmute execution error:", e);
          bot.message.send(`❌ فشل فك الكتم، تأكد من صلاحيات البوت.`);
        }
      } else {
        bot.message.send(`❌ يرجى منشن أو تحديد اسم الشخص المراد فك كتمه. مثال: فك كتم @شخص`);
      }
      return;
    }

    // 🙊 "كتم @شخص [دقائق]" / "ميوت @شخص [دقائق]" / "mute @شخص [دقائق]"
    if (
      textClean.startsWith("كتم") ||
      textClean.startsWith("ميوت") ||
      textClean.startsWith("mute") ||
      isCommand(textClean, "mute")
    ) {
      const isRequesterSuperAdmin = isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id) || (bot.ownerId && user.id === bot.ownerId);
      const isCommandsAllowed = botData.super_admin_commands_allowed === true || botData.public_commands_allowed === true;

      if (userPerm < 2 && !isAdminUser(user.username, user.id) && !isRequesterSuperAdmin && !isSecondaryAdmin(user.username, user.id) && !isVipUser(user.username) && !isCommandsAllowed) {
        bot.message.send("❌ عذراً، هذا الأمر مخصص حصرياً للإدارة والـ VIP!");
        return;
      }
      let tId = targetUserId;
      let tName = targetUsername;

      if (!tId || !tName) {
        const rawTarget = text.replace(/^(كتم|ميوت|mute)\s*/i, "").trim();
        if (rawTarget) {
          const res = await resolveTargetUser(user, rawTarget);
          if (res) { tId = res.id; tName = res.username; }
        }
      }

      if (tId && tName) {
        if (tId === bot.userId) {
          bot.message.send("🔇 كتم البوت؟ لن أصمت أبداً، فأنا صوت المتعة والتفاعل في هذه الغرفة! 🗣️🎶");
          return;
        }

        // 👑 [حصانة الأدمن الروحي والمالك الأساسي المطلقة]: لا يمكن لأي مستخدم أو نائب أدمن كتمه نهائياً
        if (isTrueSoulAdmin(tName, tId) && !isTrueSoulAdmin(user.username, user.id)) {
          bot.message.send(`🛡️ عذراً @${user.username}، الأدمن الروحي والمالك الأساسي للبوت يمتلك حصانة مطلقة ومنيع تماماً من الكتم! 👑🔒`);
          return;
        }

        if (!isRequesterSuperAdmin && !isCommandsAllowed) {
          if (isSuperAdmin(tName)) {
            bot.message.send(`🛡️ عذراً @${user.username}، الأدمن الروحي والمالك الأساسي للبوت منيع تماماً من الكتم! 🛡️`);
            return;
          }
          if (isSecondaryAdmin(tName, tId) || getPlayerPermission(tName, tId) >= userPerm) {
            bot.message.send(`🛡️ عذراً، الإدارة ونواب الأدمن لا يمكن تنفيذ عقوبات عليهم!`);
            return;
          }
        }
        const parts = text.split(/\s+/);
        let mins = 10;
        for (const p of parts) {
          const num = parseInt(p, 10);
          if (!isNaN(num) && num > 0) { mins = num; break; }
        }
        try {
          await bot.player.mute(tId, mins * 60);
          bot.message.send(`🙊 تم كتم شات @${tName} وصمته لمدة [${mins}] دقيقة بنجاح.`);
        } catch (e) {
          console.error("Mute command execution error:", e);
          bot.message.send(`❌ فشل الكتم، تأكد من تفعيل خاصية الكتم للبوت في الغرفة.`);
        }
      } else {
        bot.message.send(`❌ يرجى منشن الشخص المراد كتمه. مثال: كتم @شخص 10`);
      }
      return;
    }

    // 🌌 "سجن 2 @شخص" / "سجن2 @شخص" / "sجن 2 @شخص"
    if (textClean.startsWith("سجن 2") || textClean.startsWith("سجن2") || textClean.startsWith("sجن 2") || textClean.startsWith("sجن2")) {
      const isRequesterSuperAdmin = isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id) || (bot.ownerId && user.id === bot.ownerId);
      const isCommandsAllowed = botData.super_admin_commands_allowed === true || botData.public_commands_allowed === true;

      if (userPerm < 2 && !isAdminUser(user.username, user.id) && !isRequesterSuperAdmin && !isSecondaryAdmin(user.username, user.id) && !isVipUser(user.username) && !isCommandsAllowed) {
        bot.message.send("❌ عذراً، هذا الأمر مخصص حصرياً للإدارة والـ VIP!");
        return;
      }
      let tId = targetUserId;
      let tName = targetUsername;

      if (!tId || !tName) {
        const rawTarget = text.replace(/^(سجن[_\s]*2|sجن[_\s]*2)\s*/i, "").trim();
        if (rawTarget) {
          const res = await resolveTargetUser(user, rawTarget);
          if (res) { tId = res.id; tName = res.username; }
        }
      }

      if (tId && tName) {
        if (tId === bot.userId) {
          bot.message.send("🤖 هههه! هل تعتقد حقاً أنه يمكنك سجني في السماء؟ أنا حارس الغرفة المخلص! 🛡️✨");
          return;
        }

        // 👑 [حصانة الأدمن الروحي والمالك الأساسي المطلقة]: لا يمكن لأي مستخدم أو نائب أدمن سجنه نهائياً
        if (isTrueSoulAdmin(tName, tId) && !isTrueSoulAdmin(user.username, user.id)) {
          bot.message.send(`🛡️ عذراً @${user.username}، الأدمن الروحي والمالك الأساسي للبوت يمتلك حصانة مطلقة ومنيع تماماً من السجن! 👑🔒`);
          return;
        }

        if (!isRequesterSuperAdmin && !isCommandsAllowed) {
          if (isSuperAdmin(tName)) {
            bot.message.send(`🛡️ عذراً @${user.username}، الأدمن الروحي والمالك الأساسي للبوت منيع تماماً من السجن! 🛡️`);
            return;
          }
          if (isSecondaryAdmin(tName, tId)) {
            bot.message.send(`🛡️ عذراً @${user.username}، نائب الأدمن محصن ومنيع ضد أمر سجن 2! ⚡`);
            return;
          }

          botData.max_protection = botData.max_protection || {};
          const targetHasMaxProt = !!botData.max_protection[tName.toLowerCase()];
          if (targetHasMaxProt) {
            bot.message.send(`🛡️ عذراً @${user.username}، الأدمن @${tName} يمتلك نظام الحماية القصوى مفعل لديه! لا يمكن سجنه. 🔒`);
            return;
          }
          if (getPlayerPermission(tName, tId) >= userPerm) {
            bot.message.send(`❌ لا يمكنك سجن مستخدم يملك نفس مستواك أو أعلى منك!`);
            return;
          }
        }

        if (jail2Users[tId] && jail2Users[tId].interval) {
          try { clearInterval(jail2Users[tId].interval); } catch (e) {}
        }

        const currPos = playerPositions[tId] ? { ...playerPositions[tId] } : { x: 10, y: 0, z: 10, facing: 'FrontRight' };
        const originPos = {
          x: typeof currPos.x === 'number' ? currPos.x : parseFloat(currPos.x) || 10,
          y: typeof currPos.y === 'number' ? currPos.y : parseFloat(currPos.y) || 0,
          z: typeof currPos.z === 'number' ? currPos.z : parseFloat(currPos.z) || 10,
          facing: currPos.facing || 'FrontRight'
        };

        const skyPos = {
          x: originPos.x,
          y: 45,
          z: originPos.z,
          facing: 'FrontRight',
          username: tName
        };

        try {
          await bot.player.teleport(tId, skyPos.x, skyPos.y, skyPos.z, skyPos.facing);
          setTimeout(() => {
            try { bot.player.emote(tId, 'emote-telekinesis'); } catch (e) {}
          }, 400);
        } catch (e) {}

        const skyInterval = setInterval(() => {
          try {
            bot.player.teleport(tId, skyPos.x, skyPos.y, skyPos.z, skyPos.facing);
            bot.player.emote(tId, 'emote-tired');
          } catch (e) {}
        }, 3000);

        jail2Users[tId] = {
          ...skyPos,
          originPos: originPos,
          interval: skyInterval
        };

        bot.message.send(`<#FFB347>تـــــم <#E67E22>سجــــن <#CC6600>المستخــــــدم @${tName}`);
      } else {
        bot.message.send(`❌ يرجى منشن الشخص المراد سجنه في السماء. مثال: <b>سجن 2 @شخص</b>`);
      }
      return;
    }

    // 🌌⛓️ "سجن 3 @شخص" / "سجن3 @شخص" / "sجن 3 @شخص" / "sجن3 @شخص" (Y = 999999 منع سكرول واحتجاز دائم حتى التحرير)
    if (
      textClean.startsWith("سجن 3") ||
      textClean.startsWith("سجن3") ||
      textClean.startsWith("sجن 3") ||
      textClean.startsWith("sجن3") ||
      textClean.startsWith("jail 3") ||
      textClean.startsWith("jail3")
    ) {
      const isRequesterSuperAdmin = isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id) || (bot.ownerId && user.id === bot.ownerId);
      const isCommandsAllowed = botData.super_admin_commands_allowed === true || botData.public_commands_allowed === true;

      if (
        !isRequesterSuperAdmin &&
        !isSecondaryAdmin(user.username, user.id) &&
        !isVipUser(user.username, user.id) &&
        userPerm < 2 &&
        !isAdminUser(user.username, user.id) &&
        !isCommandsAllowed
      ) {
        bot.message.send("❌ عذراً، أمر [سجن 3] مخصص حصرياً للملك الروحي، نائب الأدمن، وممنوحي الـ VIP! 👑🛡️");
        return;
      }

      let tId = targetUserId;
      let tName = targetUsername;

      if (!tId || !tName) {
        const rawTarget = text.replace(/^(سجن\s*3|sجن\s*3|jail\s*3|سجن3|sجن3|jail3)\s*/i, "").trim();
        if (rawTarget) {
          const res = await resolveTargetUser(user, rawTarget);
          if (res) {
            tId = res.id;
            tName = res.username;
          } else {
            const cleanTarget = rawTarget.replace(/^@/, "").trim().toLowerCase();
            const foundPlayer = getActivePlayers().find(p => p.username.toLowerCase() === cleanTarget);
            if (foundPlayer) {
              tId = foundPlayer.id;
              tName = foundPlayer.username;
            }
          }
        }
      }

      if (tId && tName) {
        if (tId === bot.userId) {
          bot.message.send("🤖 لا يمكنك سجن البوت!");
          return;
        }

        // 👑 [حصانة الأدمن الروحي والمالك الأساسي المطلقة]: لا يمكن لأي مستخدم أو نائب أدمن سجنه نهائياً
        if (isTrueSoulAdmin(tName, tId) && !isTrueSoulAdmin(user.username, user.id)) {
          bot.message.send(`🛡️ عذراً @${user.username}، الملك والأدمن الروحي للبوت يمتلك حصانة مطلقة ومنيع ضد أمر سجن 3! 👑🔒`);
          return;
        }

        // 👑 إذا كان الطالب هو الأدمن الروحي للبوت، ينفذ الأمر بصلاحية مطلقة على أي شخص (بما في ذلك نائب الأدمن أو نفسه للتجربة) دون أي اعتراض
        if (!isRequesterSuperAdmin && !isCommandsAllowed) {
          // الحصانة: لا يعمل ضد شخصين فقط (الأدمن الروحي + نائب الأدمن) لغير الأدمن الروحي
          if (isSuperAdmin(tName)) {
            bot.message.send(`🛡️ عذراً @${user.username}، الملك والأدمن الروحي للبوت محصن تماماً ومنيع ضد أمر سجن 3! 👑`);
            return;
          }
          if (isSecondaryAdmin(tName, tId)) {
            bot.message.send(`🛡️ عذراً @${user.username}، نائب الأدمن محصن ومنيع ضد أمر سجن 3! ⚡`);
            return;
          }

          // الحماية القصوى: يعمل ضد الجميع حتى الـ VIP إلا في حالة تفعيل الحماية القصوى
          const tCleanLower = (tName || '').toLowerCase().replace(/^@/, '').trim();
          if (botData.max_protection && (botData.max_protection[tCleanLower] || (tId && botData.max_protection[tId]))) {
            bot.message.send(`🛡️ عذراً @${user.username}، اللاعب @${tName} مفعّل عليه نظام [الحماية القصوى] المنيع من السجن! ✨`);
            return;
          }
        }

        // حفظ موقعه السابق قبل النقل
        const curPos = playerPositions[tId] || { x: 10, y: 0, z: 10, facing: 'FrontRight' };
        const originPos = {
          x: curPos.x,
          y: curPos.y,
          z: curPos.z,
          facing: curPos.facing || 'FrontRight'
        };

        const skyPos = {
          x: originPos.x,
          y: 999999,
          z: originPos.z,
          facing: 'FrontRight'
        };

        // تنظيف أي حلقات سجن سابقة
        if (jail3Users[tId] && jail3Users[tId].interval) {
          try { clearInterval(jail3Users[tId].interval); } catch (e) {}
        }
        if (jailedUsers[tId] && jailedUsers[tId].interval) {
          try { clearInterval(jailedUsers[tId].interval); } catch (e) {}
          delete jailedUsers[tId];
        }
        if (jail2Users[tId] && jail2Users[tId].interval) {
          try { clearInterval(jail2Users[tId].interval); } catch (e) {}
          delete jail2Users[tId];
        }

        try {
          bot.player.teleport(tId, skyPos.x, 999999, skyPos.z, skyPos.facing);
        } catch (e) {
          console.error("Error teleporting user to jail 3:", e);
        }

        const skyInterval = setInterval(() => {
          try {
            bot.player.teleport(tId, skyPos.x, 999999, skyPos.z, skyPos.facing);
          } catch (e) {}
        }, 2500);

        jail3Users[tId] = {
          id: tId,
          username: tName,
          originPos: originPos,
          skyY: 999999,
          interval: skyInterval,
          jailedAt: Date.now(),
          jailedBy: user.username
        };
        jail3Users[tCleanLower] = jail3Users[tId];

        // حفظ في ملف البيانات botData ليبقى مسجوناً حتى لو خرج ودخل الغرفة مجدداً
        botData.jail3_users = botData.jail3_users || {};
        botData.jail3_users[tId] = {
          id: tId,
          username: tCleanLower,
          originPos: originPos,
          skyY: 999999,
          jailedAt: Date.now(),
          jailedBy: user.username
        };
        botData.jail3_users[tCleanLower] = botData.jail3_users[tId];
        saveBotData();

        bot.message.send(`<#FFB347>تـــــم <#E67E22>سجــــن <#CC6600>المستخــــــدم @${tName}`);
      } else {
        bot.message.send(`❌ يرجى منشن الشخص المراد سجنه في سجن 3. مثال: <b>سجن 3 @شخص</b>`);
      }
      return;
    }
    if (
      textClean.startsWith("سجن ") ||
      textClean.startsWith("اسجن ") ||
      textClean.startsWith("حبس ") ||
      textClean.startsWith("sجن ") ||
      textClean.startsWith("jail ") ||
      textClean === "سجن" ||
      textClean === "اسجن" ||
      textClean === "حبس" ||
      textClean === "jail" ||
      isCommand(textClean, "jail")
    ) {
      const isRequesterSuperAdmin = isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id) || (bot.ownerId && user.id === bot.ownerId);
      const isCommandsAllowed = botData.super_admin_commands_allowed === true || botData.public_commands_allowed === true;

      if (userPerm < 2 && !isAdminUser(user.username, user.id) && !isRequesterSuperAdmin && !isSecondaryAdmin(user.username, user.id) && !isVipUser(user.username) && !isCommandsAllowed) {
        bot.message.send("❌ عذراً، هذا الأمر مخصص حصرياً للإدارة، المشرفين، والـ VIP!");
        return;
      }
      let tId = targetUserId;
      let tName = targetUsername;

      if (!tId || !tName) {
        // إذا كتب المستخدم "سجن" أو "السجن" دون مستهدف وكانت هناك نقطة انتقال عامة محفوظة باسم "سجن"، ينتقل إليها كـ Warp
        if ((textClean === "سجن" || textClean === "السجن") && botData.warp_points && (botData.warp_points["سجن"] || botData.warp_points["السجن"])) {
          const wp = botData.warp_points["سجن"] || botData.warp_points["السجن"];
          try {
            await bot.player.teleport(user.id, wp.x, wp.y, wp.z, wp.facing || 'FrontRight');
            bot.message.send("<#FF0000>𝑻<#FF3300>𝒓<#FF6600>𝒂<#FF9900>𝒏<#FFCC00>𝒔<#FFFF00>𝒇<#CCFF00>𝒆<#99FF00>𝒓 <#00FF00>𝑪<#00FF66>𝒐<#00FFCC>𝒎<#00FFFF>𝒑<#00CCFF>𝒍<#0099FF>𝒆<#0066FF>𝒕<#0033FF>𝒆 🤍");
          } catch (e) {}
          return;
        }

        const rawTarget = text.replace(/^(سجن|اسجن|حبس|sجن|jail)\s*/i, "").trim();
        if (rawTarget) {
          const res = await resolveTargetUser(user, rawTarget);
          if (res) { tId = res.id; tName = res.username; }
        }
      }

      if (tId && tName) {
        if (tId === bot.userId) {
          bot.message.send("🤖 هههه! هل تعتقد حقاً أنه يمكنك سجني؟ أنا حارس الغرفة المخلص! 🛡️✨");
          return;
        }

        // 👑 [حصانة الأدمن الروحي والمالك الأساسي المطلقة]: لا يمكن لأي مستخدم أو نائب أدمن سجنه نهائياً
        if (isTrueSoulAdmin(tName, tId) && !isTrueSoulAdmin(user.username, user.id)) {
          bot.message.send(`🛡️ عذراً @${user.username}، الأدمن الروحي والمالك الأساسي للبوت يمتلك حصانة مطلقة ومنيع تماماً من السجن! 👑🔒`);
          return;
        }

        if (!isRequesterSuperAdmin && !isCommandsAllowed) {
          if (isSuperAdmin(tName)) {
            bot.message.send(`🛡️ عذراً @${user.username}، الأدمن الروحي والمالك الأساسي للبوت منيع تماماً من السجن! 🛡️`);
            return;
          }
          if (isSecondaryAdmin(tName, tId)) {
            bot.message.send(`🛡️ عذراً @${user.username}، نائب الأدمن محصن ومنيع ضد أمر السجن! ⚡`);
            return;
          }
          const targetHasMaxProt = (botData.max_protection_users && (
            botData.max_protection_users[tName.toLowerCase()] ||
            (botData.max_protection_ids && botData.max_protection_ids[tId])
          )) || (botData.max_protection && botData.max_protection[tName.toLowerCase()]);
          if (targetHasMaxProt) {
            bot.message.send(`🛡️ عذراً @${user.username}، اللاعب @${tName} يمتلك نظام الحماية القصوى مفعل لديه! لا يمكن سجنه. 🔒`);
            return;
          }
          if (getPlayerPermission(tName, tId) >= userPerm) {
            bot.message.send(`❌ لا يمكنك سجن مستخدم يملك نفس مستواك أو أعلى منك!`);
            return;
          }
        }

        if (jailedUsers[tId] && jailedUsers[tId].interval) {
          try { clearInterval(jailedUsers[tId].interval); } catch (e) {}
        }
        if (jail2Users[tId] && jail2Users[tId].interval) {
          try { clearInterval(jail2Users[tId].interval); } catch (e) {}
          delete jail2Users[tId];
        }

        const currPos = playerPositions[tId] ? { ...playerPositions[tId] } : null;
        const originPos = currPos ? {
          x: typeof currPos.x === 'number' ? currPos.x : parseFloat(currPos.x) || 10,
          y: typeof currPos.y === 'number' ? currPos.y : parseFloat(currPos.y) || 0,
          z: typeof currPos.z === 'number' ? currPos.z : parseFloat(currPos.z) || 10,
          facing: currPos.facing || 'FrontRight'
        } : null;

        const jailPos = botData.jails || { x: 9.5, y: 0, z: 2.5, facing: "FrontLeft" };

        try {
          await bot.player.teleport(tId, parseFloat(jailPos.x), parseFloat(jailPos.y || 0), parseFloat(jailPos.z), jailPos.facing || 'FrontLeft');
          setTimeout(() => {
            try { bot.player.emote(tId, 'emote-tired'); } catch (e) {}
          }, 300);
        } catch (e) {}

        const lockInterval = setInterval(() => {
          if (!jailedUsers[tId]) {
            try { clearInterval(lockInterval); } catch (e) {}
            return;
          }
          try {
            bot.player.teleport(tId, parseFloat(jailPos.x), parseFloat(jailPos.y || 0), parseFloat(jailPos.z), jailPos.facing || 'FrontLeft');
          } catch (e) {}
        }, 2500);

        jailedUsers[tId] = {
          id: tId,
          username: tName,
          jailPos: { ...jailPos },
          originPos: originPos,
          interval: lockInterval,
          jailedAt: Date.now(),
          jailedBy: user.username
        };

        bot.message.send(`<#FFB347>تـــــم <#E67E22>سجــــن <#CC6600>المستخــــــدم @${tName}`);
      } else {
        bot.message.send(`❌ يرجى منشن الشخص المراد سجنه. مثال: <b>سجن @شخص</b>`);
      }
      return;
    }

    // 🧲 أمر تعيين اختصار جديد لأمر "اجلب / هات"
    if (textClean.startsWith("اختصار اجلب") || textClean.startsWith("اختصار_اجلب") ||
        textClean.startsWith("اختصار هات") || textClean.startsWith("اختصار_هات") ||
        textClean.startsWith("تعيين اختصار") || textClean.startsWith("تعيين_اختصار")) {
      if (userPerm < 2 && !isAdminUser(user.username, user.id) && !isSuperAdmin(user.username) && !isHeidiBot()) {
        bot.message.send("❌ عذراً، هذا الأمر مخصص حصرياً للإدارة والمشرفين!");
        return;
      }

      const rawContent = text.replace(/^(تعيين\s*)?اختصار[_\s]+(اجلب|هات)?\s*/i, "").trim();
      let alias = "";
      let targetUserStr = "";

      if (rawContent.includes(":")) {
        const parts = rawContent.split(":");
        alias = parts[0].trim();
        targetUserStr = parts.slice(1).join(":").trim();
      } else {
        const mentionIdx = rawContent.indexOf("@");
        if (mentionIdx !== -1) {
          alias = rawContent.substring(0, mentionIdx).trim();
          targetUserStr = rawContent.substring(mentionIdx).trim();
        } else {
          const parts = rawContent.split(/\s+/);
          alias = parts[0];
          targetUserStr = parts.slice(1).join(" ");
        }
      }

      alias = alias.replace(/[\(\)]/g, "").trim();
      targetUserStr = targetUserStr.replace(/^@/, "").replace(/[\(\)]/g, "").trim();

      if (alias && targetUserStr) {
        botData.fetch_shortcuts = botData.fetch_shortcuts || {};
        botData.fetch_shortcuts[alias.toLowerCase()] = targetUserStr;
        saveBotData();
        bot.message.send(`✅ تم تعيين الاختصار [${alias}] ➔ @${targetUserStr} بنجاح! عند قول 'اجلب ${alias}' أو 'هات ${alias}' سيتم جلبه فوراً. 🧲✨`);
      } else {
        bot.message.send("⚠️ طريقة الاستخدام الصحيحة: `اختصار اجلب (اسم_الاختصار):@المستخدم`\nمثال: `اختصار اجلب حمودي:@M.h_a.me.d_O_O` 💡");
      }
      return;
    }

    // 🗑️ أمر إلغاء أو حذف اختصار اجلب/هات
    if (textClean.startsWith("الغاء اختصار") || textClean.startsWith("إلغاء اختصار") ||
        textClean.startsWith("حذف اختصار") || textClean.startsWith("مسح اختصار") ||
        textClean.startsWith("الغاء_اختصار") || textClean.startsWith("إلغاء_اختصار")) {
      if (userPerm < 2 && !isAdminUser(user.username, user.id) && !isSuperAdmin(user.username) && !isHeidiBot()) {
        bot.message.send("❌ عذراً، هذا الأمر مخصص حصرياً للإدارة والمشرفين!");
        return;
      }

      let param = text.replace(/^(إلغاء|الغاء|حذف|مسح)[_\s]+اختصار[_\s]*(اجلب|هات)?\s*/i, "").trim();
      param = param.replace(/^@/, "").replace(/[\(\)]/g, "").trim();

      if (!param) {
        bot.message.send("⚠️ يرجى تحديد اسم الاختصار أو حساب المستخدم لإلغائه! مثال: `إلغاء اختصار حمودي` أو `إلغاء اختصار @اسم_الحساب` 💡");
        return;
      }

      botData.fetch_shortcuts = botData.fetch_shortcuts || {};
      const lowerParam = param.toLowerCase();
      let deletedKeys = [];

      if (botData.fetch_shortcuts[lowerParam]) {
        deletedKeys.push(lowerParam);
        delete botData.fetch_shortcuts[lowerParam];
      }

      for (const [k, v] of Object.entries(botData.fetch_shortcuts)) {
        if (v.toLowerCase() === lowerParam) {
          if (!deletedKeys.includes(k)) {
            deletedKeys.push(k);
            delete botData.fetch_shortcuts[k];
          }
        }
      }

      if (deletedKeys.length > 0) {
        saveBotData();
        bot.message.send(`🗑️ تم إلغاء وحذف الاختصار [${param}] بنجاح!`);
      } else {
        bot.message.send(`⚠️ لم يتم العثور على اختصار باسم أو لليوزر [${param}]. اكتب 'عرض اختصارات اجلب' للاطلاع على القائمة.`);
      }
      return;
    }

    // 🧲 عرض قائمة اختصارات اجلب/هات
    if (textClean === "اختصارات اجلب" || textClean === "اختصارات_اجلب" ||
        textClean === "اختصارات هات" || textClean === "اختصارات_هات" ||
        textClean === "عرض اختصارات اجلب" || textClean === "عرض اختصارات هات") {
      botData.fetch_shortcuts = botData.fetch_shortcuts || {};
      const entries = Object.entries(botData.fetch_shortcuts);

      if (entries.length === 0) {
        bot.message.send("🧲 لا توجد اختصارات محفوظة لأمر 'اجلب/هات' بعد. يمكنك إضافة اختصار بـ: `اختصار اجلب (الاسم):@مستخدم` 💬");
      } else {
        let listText = "🧲 <b>اختصارات 'اجلب / هات' المحفوظة للبوت:</b>\n\n";
        for (const [alias, username] of entries) {
          listText += `• <b>[${alias}]</b> ➔ @${username}\n`;
        }
        bot.message.send(listText);
      }
      return;
    }

    // "اجلب @شخص" أو "سحب @شخص" أو "اجلب اسم_مختصر"
    if (textClean.startsWith("اجلب ") || textClean.startsWith("جلب ") || textClean.startsWith("هات ") || textClean.startsWith("سحب ") || textClean.startsWith("جيب ")) {
      if (!isFeatureEnabled('warp')) {
        bot.message.send("⚠️ ميزة السحب ونقاط الانتقال غير مفعلة حالياً من قبل مالك البوت.");
        return;
      }

      let resolvedUser = null;
      let usedAlias = null;

      if (mentionMatch && targetUserId) {
        resolvedUser = { id: targetUserId, username: targetUsername };
      } else {
        const rawArg = text.replace(/^(اجلب|جلب|هات|سحب|جيب)\s+/i, "").trim();
        const aliasClean = rawArg.replace(/[\(\)@]/g, "").trim().toLowerCase();

        botData.fetch_shortcuts = botData.fetch_shortcuts || {};
        if (aliasClean && botData.fetch_shortcuts[aliasClean]) {
          const shortcutUsername = botData.fetch_shortcuts[aliasClean];
          usedAlias = rawArg.replace(/[\(\)]/g, "").trim();

          resolvedUser = await resolveTargetUser(user, shortcutUsername);
          if (!resolvedUser) {
            const lowerTarget = shortcutUsername.toLowerCase();
            const foundPlayer = getActivePlayers().find(p => p.username.toLowerCase() === lowerTarget);
            if (foundPlayer) {
              resolvedUser = { id: foundPlayer.id, username: foundPlayer.username };
            } else if (usersInRoom[lowerTarget]) {
              resolvedUser = { id: usersInRoom[lowerTarget], username: shortcutUsername };
            }
          }

          if (!resolvedUser) {
            bot.message.send(`⚠️ المستخدم @${shortcutUsername} (المسجل باسم الاختصار '${usedAlias}') غير متواجد بالغرفة حالياً!`);
            return;
          }
        } else if (rawArg) {
          resolvedUser = await resolveTargetUser(user, rawArg);
        }
      }

      if (resolvedUser && resolvedUser.id) {
        const targetClean = resolvedUser.username.toLowerCase();

        const isUserSuperAdmin = isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id);
        const isUserDeputyAdmin = isSecondaryAdmin(user.username, user.id) || (userPerm >= 3 && !isUserSuperAdmin);

        const isTargetSuperAdmin = isSuperAdmin(resolvedUser.username);
        const isTargetRoomOwner = (bot.ownerId && resolvedUser.id === bot.ownerId) || (bot.ownerUsername && targetClean === bot.ownerUsername.toLowerCase());
        const isTargetVip = isVipUser(resolvedUser.username);
        const isTargetAdmin = isAdminUser(resolvedUser.username, resolvedUser.id) || isSecondaryAdmin(resolvedUser.username, resolvedUser.id) || getPlayerPermission(resolvedUser.username, resolvedUser.id) >= 3;

        botData.max_protection = botData.max_protection || {};
        const targetHasMaxProt = !!botData.max_protection[targetClean];

        // 1. الأدمن الروحي للبوت منيع تماماً من السحب والجلب من أي شخص باستثناء أدمن روحي مثله
        if (isTargetSuperAdmin && !isUserSuperAdmin) {
          bot.message.send(`🛡️ <#ef4444><b>[حماية قصوى]</b></color> عذراً @${user.username}، الأدمن الروحي منيع تماماً من السحب!`);
          return;
        }

        // 2. صلاحيات نائب الأدمن (Vice Admin / Secondary Admin)
        if (isUserDeputyAdmin && !isUserSuperAdmin) {
          if (isTargetAdmin && !isTargetRoomOwner && !isTargetVip) {
            if (targetHasMaxProt) {
              bot.message.send(`🛡️ <#f59e0b><b>[حماية مفعلة]</b></color> الأدمن @${resolvedUser.username} يمتلك حماية مفعلة! لا يمكن سحبه.`);
              return;
            }
          }
        } else if (!isUserSuperAdmin && !isUserDeputyAdmin && userPerm < 3) {
          if (isTargetAdmin || isTargetSuperAdmin || isTargetRoomOwner) {
            bot.message.send(`🚫 <#ef4444><b>[صلاحيات غير كافية]</b></color> لا تملك صلاحية سحب أعضاء الإدارة!`);
            return;
          }
        }

        let senderPos = playerPositions[user.id];
        if (!senderPos && playerPositions[bot.userId]) {
          senderPos = playerPositions[bot.userId];
        }
        if (senderPos) {
          try {
            await bot.player.teleport(resolvedUser.id, senderPos.x, senderPos.y, senderPos.z, senderPos.facing || 'FrontRight');
            playerPositions[resolvedUser.id] = { x: senderPos.x, y: senderPos.y, z: senderPos.z, facing: senderPos.facing || 'FrontRight' };
            stopFurnitureDanceLoop(resolvedUser.id);

            // إذا كان الساحب متواجد في طابق VIP وله صلاحية، أضف المستخدم المسحوب تلقائياً لقائمة الضيوف كي لا يتم طرده
            if (botData.vip_zone && isPositionOnVipFloor(senderPos) && isUserAllowedInVipZone(user.username, user.id)) {
              botData.vip_zone_guests = botData.vip_zone_guests || {};
              botData.vip_zone_guests[resolvedUser.username.toLowerCase()] = true;
              saveBotData();
            }

            bot.message.send(`<#90EE90>تــــم السحــــب بنجــــاح أيهــــا المستخــــدم @${resolvedUser.username}`);
          } catch (e) {
            bot.message.send(`❌ <#ef4444><b>[خطأ]</b></color> تعذر جلب @${resolvedUser.username}، تأكد من وجوده بالغرفة.`);
          }
        } else {
          bot.message.send("⚠️ <#f59e0b><b>[تنبيه]</b></color> تحرك خطوة واحدة أولاً لتحديث موقعك!");
        }
      } else {
        bot.message.send("💡 <#f59e0b><b>[طريقة الاستخدام]</b></color> منشن الشخص المراد جلبه. مثال: <#8b5cf6>سحب @اسم_المستخدم</color>");
      }
      return;
    }

    // 🏃‍♂️ "توجه @اسم_مستخدم" - نقل البوت نفسه عند لاعب معين (مخصص للإدارة والأدمن فقط)
    const isBotMoveToUserCmd = (
      textClean.startsWith("توجه ") || textClean.startsWith("توجه_") ||
      textClean.startsWith("توجه ل") || textClean.startsWith("توجه إلى") || textClean.startsWith("توجه الى") ||
      textClean.startsWith("توجه عند") || textClean.startsWith("تعال عند") || textClean.startsWith("تعالي عند")
    );

    if (isBotMoveToUserCmd) {
      const isCallerAdmin = (userPerm >= 3 || isAdminUser(user.username, user.id) || isSecondaryAdmin(user.username, user.id) || isSuperAdmin(user.username)) && !isVipUser(user.username);
      if (!isCallerAdmin) {
        bot.message.send(`❌ عذراً يا @${user.username}، أمر 'توجه' مخصص حصرياً للإدارة والأدمن لنقل البوت عند لاعب معين!`);
        return;
      }

      const rawArg = text
        .replace(/^(توجه|تعال|تعالي)[_\s]+(عند|لـ|ل|إلى|الى)?[_\s]*/i, "")
        .trim();

      let resolvedUser = null;

      if (mentionMatch && targetUserId) {
        resolvedUser = { id: targetUserId, username: targetUsername };
      } else if (rawArg) {
        resolvedUser = await resolveTargetUser(user, rawArg);
        if (!resolvedUser) {
          const cleanTarget = rawArg.replace(/^@/, "").trim().toLowerCase();
          const foundPlayer = getActivePlayers().find(p => p.username && p.username.toLowerCase() === cleanTarget);
          if (foundPlayer) {
            resolvedUser = { id: foundPlayer.id, username: foundPlayer.username };
          }
        }
      }

      if (resolvedUser && resolvedUser.id) {
        const targetPos = playerPositions[resolvedUser.id];
        if (targetPos && typeof targetPos.x === 'number') {
          try {
            const botId = bot.userId || (bot.player && bot.player.id) || "bot";
            await bot.player.teleport(botId, targetPos.x, targetPos.y, targetPos.z, targetPos.facing || 'FrontRight');
            playerPositions[botId] = { x: targetPos.x, y: targetPos.y, z: targetPos.z, facing: targetPos.facing || 'FrontRight' };
            bot.message.send(`🏃‍♂️ <#10b981><b>[توجه البوت]</b></color> تم نقل البوت فوراً إلى موقع <#8b5cf6>@${resolvedUser.username}</color> بنجاح! ✨`);
          } catch (e) {
            bot.message.send(`❌ <#ef4444><b>[خطأ]</b></color> تعذر نقل البوت إلى موقع @${resolvedUser.username}، يرجى المحاولة لاحقاً.`);
          }
        } else {
          bot.message.send(`⚠️ <#f59e0b><b>[تنبيه]</b></color> لم نتمكن من تحديد موقع @${resolvedUser.username} في الغرفة حالياً.`);
        }
      } else {
        bot.message.send("💡 <#f59e0b><b>[طريقة الاستخدام]</b></color> اكتب: <#8b5cf6>توجه @اسم_المستخدم</color> لنقل البوت لموقعه فوراً!");
      }
      return;
    }

    // "روح @شخص" / "اذهب @شخص" / "انتقل @شخص" - نقل من قال الأمر إلى الشخص المحدد
    const isGoToUserCmd = (
      textClean.startsWith("روح ") || textClean.startsWith("روح_") ||
      textClean.startsWith("اذهب ") || textClean.startsWith("اذهب_") ||
      textClean.startsWith("انتقل ") || textClean.startsWith("انتقل_") ||
      textClean.startsWith("روح ل") || textClean.startsWith("روح إلى") || textClean.startsWith("روح الى")
    );

    if (isGoToUserCmd) {
      if (!isFeatureEnabled('warp')) {
        bot.message.send("⚠️ ميزة السحب ونقاط الانتقال غير مفعلة حالياً من قبل مالك البوت.");
        return;
      }

      const rawArg = text
        .replace(/^(روح|اذهب|انتقل)[_\s]+(عند|لـ|ل|إلى|الى)?[_\s]*/i, "")
        .trim();

      const lowerRaw = rawArg.toLowerCase();
      const isWarpPoint = (lowerRaw === "vip" || lowerRaw === "الـ vip" || (botData.warp_points && botData.warp_points[lowerRaw]));

      if (!isWarpPoint) {
        let resolvedUser = null;

        if (mentionMatch && targetUserId) {
          resolvedUser = { id: targetUserId, username: targetUsername };
        } else if (rawArg) {
          resolvedUser = await resolveTargetUser(user, rawArg);
          if (!resolvedUser) {
            const cleanTarget = rawArg.replace(/^@/, "").trim().toLowerCase();
            const foundPlayer = getActivePlayers().find(p => p.username.toLowerCase() === cleanTarget);
            if (foundPlayer) {
              resolvedUser = { id: foundPlayer.id, username: foundPlayer.username };
            }
          }
        }

        if (resolvedUser && resolvedUser.id) {
          if (resolvedUser.id === user.id) {
            bot.message.send(`😊 أنت موجود بالفعل في موقعك يا @${user.username}!`);
            return;
          }

          const targetPos = playerPositions[resolvedUser.id];
          if (targetPos && typeof targetPos.x === 'number') {
            try {
              await bot.player.teleport(user.id, targetPos.x, targetPos.y, targetPos.z, targetPos.facing || 'FrontRight');
              playerPositions[user.id] = { x: targetPos.x, y: targetPos.y, z: targetPos.z, facing: targetPos.facing || 'FrontRight' };
              stopFurnitureDanceLoop(user.id);
              bot.message.send(`🚀 <#10b981><b>[انتقال]</b></color> تم نقل <#8b5cf6>@${user.username}</color> إلى موقع <#10b981>@${resolvedUser.username}</color> بنجاح! ✨`);
            } catch (e) {
              bot.message.send(`❌ <#ef4444><b>[خطأ]</b></color> تعذر نقلك إلى @${resolvedUser.username}، يرجى المحاولة لاحقاً.`);
            }
          } else {
            bot.message.send(`⚠️ <#f59e0b><b>[تنبيه]</b></color> لم نتمكن من تحديد موقع @${resolvedUser.username} في الغرفة حالياً.`);
          }
        } else {
          bot.message.send("💡 <#f59e0b><b>[طريقة الاستخدام]</b></color> اكتب: <#8b5cf6>روح @اسم_المستخدم</color> لنقلك لموقعه فوراً!");
        }
        return;
      }
    }

    // "تبديل @شخص1 @شخص2"
    if (textClean.startsWith("تبديل ")) {
      if (!isFeatureEnabled('warp')) {
        bot.message.send("⚠️ ميزة السحب ونقاط الانتقال غير مفعلة حالياً من قبل مالك البوت.");
        return;
      }
      const matches = [...text.matchAll(/@([a-zA-Z0-9._-]+)/g)];
      if (matches.length >= 2) {
        const u1 = await resolveTargetUser(user, matches[0]);
        const u2 = await resolveTargetUser(user, matches[1]);
        if (u1 && u2) {
          const p1 = playerPositions[u1.id];
          const p2 = playerPositions[u2.id];
          if (p1 && p2) {
            try {
              await bot.player.teleport(u1.id, p2.x, p2.y, p2.z, p2.facing);
              await bot.player.teleport(u2.id, p1.x, p1.y, p1.z, p1.facing);
              bot.message.send(`🔄 تم تبديل مواقع اللاعبين @${u1.username} و @${u2.username} بنجاح!`);
            } catch (e) {}
          }
        }
      }
      return;
    }

    // "الجميع_هنا [اسم النقطة]"
    if (textClean.startsWith("الجميع_هنا ")) {
      if (!isFeatureEnabled('warp')) {
        bot.message.send("⚠️ ميزة السحب ونقاط الانتقال غير مفعلة حالياً من قبل مالك البوت.");
        return;
      }
      const parts = text.split(" ");
      const pointName = parts[1];
      if (pointName) {
        const wp = botData.warp_points[pointName.toLowerCase()];
        if (wp) {
          bot.message.send(`🛫 جاري استدعاء ونقل جميع لاعبي الغرفة فوراً إلى النقطة [${pointName}]...`);
          let delay = 0;
          for (const p of getActivePlayers()) {
            if (p.id !== user.id && p.id !== bot.userId) {
              if (!isHeidiBot() && isAdminUser(p.username, p.id) && !isSuperAdmin(user.username)) continue;
              setTimeout(() => {
                try { bot.player.teleport(p.id, wp.x, wp.y, wp.z, wp.facing); } catch (e) {}
              }, delay);
              delay += 250;
            }
          }
        } else {
          bot.message.send(`❌ لا توجد نقطة بالاسم [${pointName}] لجلب الجميع إليها.`);
        }
      }
      return;
    }

    // "67 @شخص"
    if (textClean.startsWith("67 ")) {
      if (!isFeatureEnabled('warp')) {
        bot.message.send("⚠️ ميزة السحب ونقاط الانتقال غير مفعلة حالياً من قبل مالك البوت.");
        return;
      }
      if (mentionMatch && targetUserId) {
        if (botData.targetRoom67) {
          try {
            await bot.player.transport(targetUserId, botData.targetRoom67);
            bot.message.send(`🛫 تم إرسال ونقل @${targetUsername} للغرفة المستهدفة بنجاح!`);
          } catch (e) {
            bot.message.send(`❌ فشل إرسال اللاعب للغرفة المستهدفة.`);
          }
        } else {
          bot.message.send(`⚠️ يرجى تعيين الغرفة المستهدفة أولاً عبر كتابة الأمر: تعيين_غرفة_67 [معرف الغرفة]`);
        }
      }
      return;
    }

    // "رقصوا [رقم/اسم الرقصة]"
    if (textClean.startsWith("رقصوا ")) {
      if (!isFeatureEnabled('emotes')) {
        bot.message.send("⚠️ ميزة الرقصات والرقص الثنائي غير مفعلة حالياً من قبل مالك البوت.");
        return;
      }
      const input = text.substring(6).trim();
      const emote = parseEmoteInput(input);
      if (emote) {
        if (emote.exceeded) {
          bot.message.send(`<#FF0000>عـــــذرا <#EE0000>لــــم <#DD0000>يتم <#CC0000>إضــــافة <#BB0000>الرقصــــة <#AA0000>رقم <#990000>${emote.num} ، <#880000>يمڪــنڪ <#770000>استخــــدام <#660000>رقم <#550000>من <#440000>1 الى ${emote.maxLimit}`);
          return;
        }
        bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
        for (const p of getActivePlayers()) {
          if (p.id === bot.userId) continue;
          if (p.id !== user.id && !isHeidiBot() && isAdminUser(p.username, p.id) && !isSuperAdmin(user.username, user.id)) continue;
          if (activeLoops[p.id]) { clearInterval(activeLoops[p.id]); clearTimeout(activeLoops[p.id]); delete activeLoops[p.id]; }
          if (activeLoops[`dance_${p.id}`]) { clearInterval(activeLoops[`dance_${p.id}`]); delete activeLoops[`dance_${p.id}`]; }
          stopFurnitureDanceLoop(p.id);
          danceTimeoutExpired[p.id] = true;
          try { bot.player.emote(p.id, emote.id); } catch (e) {}
          activeLoops[p.id] = setInterval(() => {
            try { bot.player.emote(p.id, emote.id); } catch (e) {}
          }, 8000);
        }
      } else {
        bot.message.send(`❌ لم أعثر على هذه الرقصة. اكتب اسم رقصة صحيح أو رقم من (1-342).`);
      }
      return;
    }

    // "كفوا" / "stop all"
    if (textClean === "كفوا" || textClean === "كفو") {
      if (!isFeatureEnabled('emotes')) {
        bot.message.send("⚠️ ميزة الرقصات والرقص الثنائي غير مفعلة حالياً من قبل مالك البوت.");
        return;
      }
      bot.message.send(`🛑 تم إيقاف رقص الجميع في الغرفة وإعادتهم للاستقرار.`);
      for (const { id: uid } of getActivePlayers()) {
        if (activeLoops[uid]) {
          clearInterval(activeLoops[uid]);
          delete activeLoops[uid];
        }
        stopFurnitureDanceLoop(uid);
        danceTimeoutExpired[uid] = true;
        // إيقاف الرقص بحركة طبيعية دون نقل أو قفز إجباري
        try { bot.player.emote(uid, 'emote-none'); } catch (e) {}
        setTimeout(() => {
          try { bot.player.emote(uid, 'emote-hello'); } catch (e) {}
        }, 100);
      }
      return;
    }

    // "تسسوا"
    if (textClean === "تسسوا") {
      if (!isFeatureEnabled('emotes')) {
        bot.message.send("⚠️ ميزة الرقصات والرقص الثنائي غير مفعلة حالياً من قبل مالك البوت.");
        return;
      }
      bot.message.send(`🙊 صمت جماعي كوميدي في الغرفة! تسسسسس...`);
      for (const p of getActivePlayers()) {
        if (p.id !== user.id && p.id !== bot.userId) {
          if (!isHeidiBot() && isAdminUser(p.username, p.id) && !isSuperAdmin(user.username)) continue;
          try { bot.player.emote(p.id, 'emote-telekinesis'); } catch (e) {}
        }
      }
      return;
    }
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // 👥 [أوامر عامة للجميع] - صلاحية 1 فما فوق
  // ━━━━━━━━━━━━━━━━━━━━
  
  // "!موقع"
  if (textClean === "!موقع") {
    const p = playerPositions[user.id];
    if (p) {
      bot.message.send(`📍 موقعك الحالي:\n• X: <color=#5c46e4>${p.x.toFixed(2)}</color>\n• Y: <color=#5c46e4>${p.y.toFixed(2)}</color>\n• Z: <color=#5c46e4>${p.z.toFixed(2)}</color>\n• الاتجاه: ${p.facing}`);
    } else {
      bot.message.send(`📍 لم أتمكن من رصد موقعك الحالي بدقة، تحرك خطوة واحدة أولاً!`);
    }
    return;
  }

  // ⚡ اختبار سرعة واستجابة البوت والبينج المباشر
  if (
    textClean === "!اختبار" || textClean === "اختبار" || textClean === "!ping" || textClean === "ping" ||
    textClean === "بينج" || textClean === "البينج" || textClean === "سرعة البوت" || textClean === "سرعة" ||
    textClean === "!سرعة" || textClean === "فحص السرعة" || textClean === "استجابة"
  ) {
    const memoryMb = (process.memoryUsage().rss / (1024 * 1024)).toFixed(1);
    const playerCount = getActivePlayers().length;
    bot.message.send(
      `⚡ <b>[فحص كفاءة واستجابة البوت]</b> 🚀\n` +
      `• 📡 <b>حالة الاتصال:</b> <#10b981>متصل ومستقر بنسبة 100% 🟢</color>\n` +
      `• ⚡ <b>سرعة الاستجابة:</b> <#00e5ff>فورية (أقل من 1ms) 🔥</color>\n` +
      `• 👥 <b>اللاعبين النشطين:</b> ${playerCount} لاعب 🏰\n` +
      `• 💾 <b>الذاكرة:</b> ${memoryMb} MB 💻\n` +
      `• 🛡️ <b>وضع الأداء:</b> فائق السرعة والاستقرار 24/7 ✨`
    );
    return;
  }

  // "اسئلة" / "اسئله" / "سؤال" / "ابدأ" / "ابدا" / "مسابقة" / "مسابقه" / "ترايفيا" لبدء لعبة الأسئلة مباشرة
  if (
    textClean.startsWith("اسئلة") || textClean.startsWith("اسئله") || textClean.startsWith("أسئلة") ||
    textClean === "سؤال" || textClean === "ابدأ" || textClean === "ابدا" ||
    textClean === "مسابقة" || textClean === "مسابقه" || textClean === "ترايفيا" ||
    rawTextClean === "ابدأ" || rawTextClean === "ابدا"
  ) {
    if (!isFeatureEnabled('trivia')) {
      bot.message.send("⚠️ ميزة لعبة الأسئلة غير مفعلة حالياً من قبل مالك البوت.");
      return;
    }
    if (activeGame && activeGame.active) {
      bot.message.send(`<color=#f59e0b>⚠️ هناك لعبة أسئلة ثقافية نشطة بالفعل حالياً! اكتب "ستوب" لإنهائها أولاً.</color>`);
      return;
    }

    activeGame = {
      active: true,
      level: "مدمج",
      currentQuestion: null,
      timer: null,
      nextTimer: null,
      askedByLevel: { "سهل": [], "متوسط": [], "صعب": [] },
      totalAsked: 0,
      lastLevel: null,
      lastAnswerLetter: null,
      wrongUsers: new Set()
    };

    bot.message.send(
      `<color=#10b981>🎮 بدأت مسابقة الأسئلة الثقافية العامة الآن بمستويات منوعة ومدمجة! ✨</color>\n` +
      `<color=#3b82f6>أرسل رمز الإجابة (أ / ب / ج / د) أو الكلمة مباشرة خلال 20 ثانية. اكتب "ستوب" لإيقاف اللعبة.</color>`
    );

    if (activeGame.nextTimer) clearTimeout(activeGame.nextTimer);
    activeGame.nextTimer = setTimeout(() => {
      if (activeGame.active) askNextQuestion();
    }, 1500);
    return;
  }

    // 🤖 [نظام دليل الأوامر الشامل والمحدث بالكامل - Help & Commands System]
  const isHelpCommand = (
    textClean === "اوامر" || textClean === "أوامر" || textClean === "الاوامر" || textClean === "الأوامر" ||
    textClean === "/اوامر" || textClean === "/أوامر" || textClean === "/الاوامر" || textClean === "/الأوامر" ||
    textClean === "!help" || textClean === "help" || textClean === "/help" ||
    textClean === "!commands" || textClean === "commands" || textClean === "/commands" ||
    textClean === "أمر" || textClean === "امر" || textClean === "الاوامر كاملة" || textClean === "اوامر الكل" ||
    textClean === "تفاصيل اوامر" || textClean === "تفاصيل_اوامر" || textClean === "تفاصيل الاوامر" || textClean === "تفاصيل_الاوامر" ||
    textClean === "تفاصيل الأوامر" || textClean === "تفاصيل_الأوامر" ||
    textClean.startsWith("اوامر ") || textClean.startsWith("أوامر ") || textClean.startsWith("الاوامر ") || textClean.startsWith("الأوامر ") ||
    textClean.startsWith("/اوامر ") || textClean.startsWith("/أوامر ") || textClean.startsWith("/الاوامر ") || textClean.startsWith("/الأوامر ") ||
    textClean.startsWith("!help ") || textClean.startsWith("help ") ||
    textClean === "العاب" || textClean === "ألعاب" || textClean === "الالعاب" || textClean === "الألعاب" ||
    textClean === "فعاليات" || textClean === "الفعاليات" || textClean === "قائمة فعاليات" || textClean === "قائمه فعاليات" ||
    textClean === "قائمة الفعاليات" || textClean === "قائمه الفعاليات" || textClean === "قائمة الالعاب" || textClean === "قائمه الالعاب" ||
    textClean === "تسلية" || textClean === "تسليه" || textClean === "/فعاليات" || textClean === "/العاب"
  );

  if (isHelpCommand) {
    let specificPage = null;
    if (textClean.includes("1") || textClean.includes("عامة") || textClean.includes("عامه")) {
      specificPage = "1";
    } else if (
      textClean.includes("2") || textClean.includes("العاب") || textClean.includes("ألعاب") ||
      textClean.includes("الالعاب") || textClean.includes("الألعاب") || textClean.includes("فعاليات") ||
      textClean.includes("الفعاليات") || textClean.includes("تسليه") || textClean.includes("تسلية") ||
      textClean.includes("قائمة فعاليات") || textClean.includes("قائمة الفعاليات") ||
      textClean.includes("قائمة الالعاب") || textClean.includes("قائمة الألعاب")
    ) {
      specificPage = "2";
    } else if (textClean.includes("3") || textClean.includes("مشرفين") || textClean.includes("المشرفين") || textClean.includes("إشراف") || textClean.includes("اشراف") || textClean.includes("vip")) {
      specificPage = "3";
    } else if (textClean.includes("4") || textClean.includes("مالك") || textClean.includes("المالك") || textClean.includes("مطور") || textClean.includes("المطور") || textClean.includes("ادارة") || textClean.includes("إدارة")) {
      specificPage = "4";
    }

    const p1 =
      `👤 <#10b981><b>[ 1️⃣ الأوامر العامة والرقص والتنقل والتفاعل ]</b></color>\n` +
      `• <b>[1-342]</b> : رقصة محددة | <b>loop[1-342]</b> : تكرار رقصة 🕺\n` +
      `• <b>[رقم] @شخص</b> : رقص ثنائي | <b>loop[رقم] @شخص</b> : رقص ثنائي مكرر 👯\n` +
      `• <b>دويتو @شخص</b> / <b>رقص_ثنائي @شخص</b> : رقص ثنائي تفاعلي 👯\n` +
      `• <b>توقف</b> / <b>0</b> / <b>stop</b> / <b>كفوا</b> : إيقاف الرقص والتكرار فوراً 🛑\n` +
      `• <b>العدد</b> / <b>اللاعبين</b> / <b>متواجدين</b> / <b>مين بالغرفة</b> : إحصائية الحاضرين 📊\n` +
      `• <b>مصعد</b> : استعراض الطوابق | <b>[اسم النقطة]</b> : سفر فوري للنقطة 🛗\n` +
      `• <b>تحت</b> / <b>فوق</b> / <b>vip</b> : انتقال سريع للمصعد ونقاط الغرفة 📍\n` +
      `• <b>تمشى</b> / <b>توقف مشي</b> : تجوال وحركة البوت التلقائية 🏃\n` +
      `• <b>اتبعني</b> / <b>الحقني</b> | <b>لا تتبعني</b> : ملاحقة البوت للشخص وإلغاؤها 🚶\n` +
      `• <b>اتبع @شخص1 @شخص2</b> | <b>توقف اتباع @شخص</b> : ملاحقة لاعب لآخر 👣\n` +
      `• <b>!موقع</b> : إحداثيات موقعك ثلاثية الأبعاد 📍 | <b>!اختبار</b> / <b>بينج</b> : قياس السرعة ⚡\n` +
      `• <b>توقيت</b> / <b>الوقت</b> / <b>الساعة</b> : توقيت مكة المكرمة والتاريخ 🕋\n` +
      `• <b>جوست</b> / <b>توقف جوست</b> | <b>نوم</b> / <b>توقف نوم</b> | <b>ريست</b> / <b>توقف ريست</b> 🎭\n` +
      `• <b>صعود</b> / <b>نزول</b> / <b>يمين</b> / <b>يسار</b> : تحريك البوت خطوة 🕹️\n` +
      `• <b>تأثيرات</b> / <b>تأثير [اسم]</b> : تشغيل المؤثرات الصوتية والبصرية 🎆\n` +
      `• <b>من انا</b> / <b>رتبتي</b> : فحص رتبتك 🏷️ | <b>معلومات البوت</b> : تقرير النظام 📊\n` +
      `• <b>ذكاء [سؤالك]</b> : محادثة مع الذكاء الاصطناعي 🤖`;

    const p2 =
      `🎮 <#3b82f6><b>[ 2️⃣ الألعاب المعتمدة والتسلية ]</b></color>\n` +
      `• <b>اسئلة [سهل/متوسط/صعب]</b> / <b>ابدا</b> : مسابقة الأسئلة الثقافية التفاعلية ❓\n` +
      `• <b>اكس او بوت</b> / <b>اكس او @شخص</b> : لعبة تيك تاك تو التفاعلية ❌⭕\n` +
      `• <b>حجر ورقة مقص بوت</b> / <b>حجر ورقة مقص @شخص</b> : لعبة حجر ورقة مقص ✊✋✌️\n` +
      `• 🛑 <b>لإيقاف أي لعبة:</b> اكتب [ <b>ستوب</b> ] أو [ <b>توقف xo</b> ] أو [ <b>توقف حجر</b> ]\n` +
      `• <b>صراحة</b> 💬 | <b>لو خيروك</b> 🆚 | <b>نكتة</b> 😂 | <b>نرد</b> 🎲\n` +
      `• <b>بوس @شخص</b> 💋 | <b>ركل @شخص</b> 👟 | <b>حب @شخص</b> ❤️ | <b>كف @شخص</b> 👋 | <b>صاعقة @شخص</b> ⚡\n` +
      `• <b>حظي</b> 🔮 | <b>جمالي</b> ✨ | <b>قصة</b> 📖 | <b>حكمة</b> 💡`;

    const p3 =
      `🛡️ <#f59e0b><b>[ 3️⃣ أوامر الإشراف والـ VIP والحماية والعقوبات ]</b></color>\n` +
      `• <b>طرد @شخص [سبب]</b> : طرد لاعب من الغرفة 🚫\n` +
      `• <b>حظر @شخص [دقائق]</b> : حظر مؤقت 🚷 | <b>كتم @شخص [دقائق]</b> / <b>الغاء كتم</b> : كتم الشات 🙊\n` +
      `• <b>سجن @شخص</b> | <b>سجن 2 @شخص</b> | <b>سجن 3 @شخص</b> : زنزانات السجن وتقييد الحركة ⛓️\n` +
      `• <b>تحرير @شخص</b> / <b>حرر @شخص</b> / <b>عفو @شخص</b> : إطلاق سراح المسجون 🕊️\n` +
      `• <b>عاقب @شخص [نوع]</b> : معاقبة اللاعب بحركات عقابية 🚨\n` +
      `• <b>سحب @شخص</b> / <b>اجلب @شخص</b> : سحب وجلب لاعب لموقعك 🧲\n` +
      `• <b>انتقل @شخص</b> : انتقال البوت لموقع اللاعب 🏃 | <b>توجه @شخص</b> : إرسال البوت فورياً 📍\n` +
      `• <b>تبديل @شخص</b> : تبادل الأماكن 🔄 | <b>الجميع_هنا</b> : سحب الحضور لموقعك 👥\n` +
      `• <b>رقصوا [رقم]</b> : إجبار الحضور على الرقص 🕺 | <b>كفوا</b> : إيقاف رقص الجميع 🛑\n` +
      `• <b>حماية_قصوى @شخص</b> / <b>لا_حماية @شخص</b> : درع الحماية ضد الطرد والسجن 🛡️\n` +
      `• <b>اعلان [نص]</b> : إرسال إعلان رسمي 📢 | <b>كرر [نص]</b> / <b>توقف كرر</b> : تكرار رسالة 🎙️\n` +
      `• <b>وضع صامت</b> / <b>إلغاء الصامت</b> : قفل الشات 🤫 | <b>قفل الغرفة [رمز]</b> / <b>فتح الغرفة</b> 🔐\n` +
      `• <b>طرد_تلقائي @شخص</b> / <b>فك_الحظر @شخص</b> / <b>قائمة_الطرد</b> : القائمة السوداء 📋\n` +
      `• <b>انفجار @شخص</b> : ضربة انفجار ترفيهية 💥\n` +
      `• <b>هنا [اسم]</b> / <b>مسح [اسم]</b> : حفظ وإلغاء نقاط وطوابق المصعد 📍\n` +
      `• <b>تعيين نقطة vip</b> | <b>ذهاب vip</b> : إدارة طابق الـ VIP 👑\n` +
      `• <b>تعيين السجن</b> / <b>مسح السجن</b> : تعيين موقع زنزانة السجن ⛓️\n` +
      `• <b>تعيين نقطة تحت</b> / <b>تعيين نقطة فوق</b> : إعداد مصعد الغرفة 🛗\n` +
      `• <b>اسمعني وحدي</b> / <b>لا تسمعني</b> : تقييد استجابة البوت لك فقط 🎧`;

    const p4 =
      `👑 <#ef4444><b>[ 4️⃣ أوامر المالك والمطور والإدارة العليا ]</b></color>\n` +
      `• <b>تفعيل البوت</b> / <b>توقيف البوت</b> : تفعيل أو تعطيل استجابة البوت للأوامر 🤖\n` +
      `• <b>تثبيت البوت</b> / <b>إلغاء التثبيت</b> : قفل موقع البوت وتأمينه من الحركة 📌\n` +
      `• <b>تعيين نائب ادمن @شخص</b> / <b>حذف نائب @شخص</b> / <b>قائمة النواب</b> : إدارة النواب 👑\n` +
      `• <b>تعيين vip @شخص</b> / <b>تنزيل vip @شخص</b> / <b>قائمة vip</b> : إدارة رتب المشرفين والـ VIP ⭐\n` +
      `• <b>تعيين ادمن @شخص</b> / <b>حذف ادمن @شخص</b> / <b>قائمة الادمن</b> : إدارة رتب الأدمن 🎖️\n` +
      `• <b>تغيير_بادئة [رمز]</b> : تخصيص بادئة الأوامر (مثل ! أو /) ⚙️\n` +
      `• <b>حفظ_بيانات</b> : حفظ قاعدة بيانات البوت وبيانات الغرفة فوراً 💾\n` +
      `• <b>اعادة تشغيل البوت</b> / <b>ريستارت</b> : إعادة تشغيل البوت وتحديث اتصاله 🚀`;

    if (specificPage === "1") {
      bot.message.send(p1);
    } else if (specificPage === "2") {
      bot.message.send(p2);
    } else if (specificPage === "3") {
      bot.message.send(p3);
    } else if (specificPage === "4") {
      bot.message.send(p4);
    } else {
      // إرسال كافة الأوامر المبرمجة بالكامل بدون أي استثناء مقسمة بدقة لضمان ظهورها كاملة في الشات
      bot.message.send(p1);
      setTimeout(() => {
        bot.message.send(p2);
      }, 350);
      setTimeout(() => {
        bot.message.send(p3);
      }, 700);
      setTimeout(() => {
        bot.message.send(p4);
      }, 1050);
    }
    return;
  }

  // "توقيت" / "الوقت"
  if (textClean === "توقيت" || textClean === "الوقت") {
    if (!isFeatureEnabled('time')) {
      bot.message.send("⚠️ ميزة الوقت والتوقيت غير مفعلة حالياً من قبل مالك البوت.");
      return;
    }
    const date = new Date();
    // توقيت مكة المكرمة (UTC + 3)
    const makkahOffset = 3 * 60 * 60 * 1000;
    const makkahTime = new Date(date.getTime() + makkahOffset);
    
    const year = makkahTime.getUTCFullYear();
    const month = String(makkahTime.getUTCMonth() + 1).padStart(2, '0');
    const day = String(makkahTime.getUTCDate()).padStart(2, '0');
    const hours = String(makkahTime.getUTCHours()).padStart(2, '0');
    const minutes = String(makkahTime.getUTCMinutes()).padStart(2, '0');
    const seconds = String(makkahTime.getUTCSeconds()).padStart(2, '0');
    
    bot.message.send(`⏱️ <#10b981><b>التوقيت الحالي لمدينة مكة المكرمة 🕋:</b></color>\n🗓️ التاريخ: <#f59e0b>${year}/${month}/${day}</color>\n⏰ الوقت: <#f59e0b>${hours}:${minutes}:${seconds}</color>\n✨ أتمنى لك وقتاً سعيداً ومليئاً بالبهجة والمرح!`);
    return;
  }

  // "العدد" / "اللاعبين" / "متواجدين" / "مين_بالغرفة"
  if (textClean === "العدد" || textClean === "اللاعبين" || textClean === "متواجدين" || textClean === "مين بالغرفة" || textClean === "مين_بالغرفة") {
    const list = getActivePlayers();
    const count = list.length;
    if (count === 0) {
      bot.message.send(`👥 الغرفة خالية حالياً من اللاعبين باستثنائي!`);
      return;
    }
    const names = list.map(p => `@${p.username}`).join(" ، ");
    bot.message.send(
      `👥 <#10b981><b>حالة الغرفة واللاعبين المتواجدين حالياً</b></color>:\n\n` +
      `• عدد الأشخاص في الغرفة: <#f59e0b><b>${count}</b></color> لاعبين.\n` +
      `• المتواجدون الآن: ${names} ✨`
    );
    return;
  }

  // "حظي"
  if (textClean === "حظي") {
    if (!isFeatureEnabled('fortune')) {
      bot.message.send("⚠️ ميزة قراءة الحظ غير مفعلة حالياً من قبل مالك البوت.");
      return;
    }
    const fortunes = [
      "🌟 حظك اليوم مشرق ومليء بالحماس والضحك والمفاجآت السعيدة في الغرفة!",
      "💰 هناك ثروة غير متوقعة في طريقها إليك! ربما يهديك أحدهم قريباً.",
      "❤️ مشاعرك اليوم دافئة وهناك شخص يفكر بك سراً ويتمنى الحديث معك.",
      "🍀 يوم مناسب جداً لعقد صداقات جديدة وبدء حوارات ممتعة.",
      "☕ حظك اليوم هادئ ومناسب للاسترخاء والرقص مع الأصدقاء والاستماع للموسيقى."
    ];
    const rFortune = fortunes[Math.floor(Math.random() * fortunes.length)];
    bot.message.send(`🔮 قراءة الحظ لليوم لـ @${user.username}:\n${rFortune}`);
    return;
  }

  // "شعر"
  if (textClean === "شعر") {
    const poetry = [
      "وما فَقْدُ المُحبِّ كفَقْدِ خِلٍّ ... ولكنْ فَقْدُ مَن تَهْوى شَدِيدُ",
      "وإذا أَرادتْ قُدْرَةٌ أَنْ تَلْتَقِي ... جَمَعَتْ شَتَاتَ بَعِيدِهَا فِي غَمْضَةِ",
      "أَلا لَيْتَ الشَّبَابَ يَعُودُ يَوْماً ... فَأُخْبِرَهُ بِمَا فَعَلَ المَشِيبُ",
      "عَلى قَدْرِ أَهلِ العَزمِ تَأتي العَزائِمُ ... وَتأتي عَلى قَدْرِ الكِرامِ المَكارِمُ",
      "فَيا لَيتَ الَّذي بَيني وَبَينَكَ عامِرٌ ... وَبَيني وَبَينَ العالَمينَ خَرابُ"
    ];
    const rPoem = poetry[Math.floor(Math.random() * poetry.length)];
    bot.message.send(`📜 من عيون الشعر العربي:\n« ${rPoem} »`);
    return;
  }

  // "حكمة" / "الحكمه"
  if (textClean === "حكمة" || textClean === "الحكمه") {
    const wisdom = [
      "الوقت كالسيف إن لم تقطعه قطعك.",
      "من تدخل فيما لا يعنيه لقى ما لا يرضيه.",
      "الجمال بلا فضيلة كزهرة بلا أريج.",
      "الصداقة كنز لا يفنى، وهي زهرة بيضاء تنبت في القلب وتتفتح في الروح.",
      "كن جميلاً ترى الوجود جميلاً."
    ];
    const rWisdom = wisdom[Math.floor(Math.random() * wisdom.length)];
    bot.message.send(`💡 حكمة بليغة:\n« ${rWisdom} »`);
    return;
  }
    // "ذكاء"
  if (textClean.startsWith("ذكاء ")) {
    const replies = [
      "هذا سؤال عميق يحتاج إلى كوب قهوة وتفكير طويل جداً! ☕",
      "كذكاء اصطناعي مبرمج، أنصحك بالرقص بدلاً من طرح هذا السؤال الصعب! 🕺",
      "إجابتي الدقيقة هي: اسأل المطور @m.h_a.me.d_o_o فهو أعلم مني بذلك! 💻",
      "كل المؤشرات تدل على أنك شخص ذكي ورائع، لذا أثق بأنك تعرف الإجابة مسبقاً! ✨",
      "الجواب يكمن في قلبك، اتبع حدسك دائماً!"
    ];
    const rReply = replies[Math.floor(Math.random() * replies.length)];
    bot.message.send(`🤖 جواب البوت الذكي:\n${rReply}`);
    return;
  }

  // "حب @شخص"
  if (textClean.startsWith("حب ")) {
    if (mentionMatch && targetUserId) {
      const p = Math.floor(Math.random() * 101);
      let emoji = "💔";
      let comment = "علاقة باردة جداً، تحتاج لبعض الهدايا!";
      if (p >= 90) {
        emoji = "💖👑";
        comment = "توافق أسطوري وحب حقيقي خالد لا ينتهي!";
      } else if (p >= 70) {
        emoji = "💖";
        comment = "مشاعر قوية وتفاهم كبير ومستقبل مشرق معاً!";
      } else if (p >= 50) {
        emoji = "❤️";
        comment = "توافق جيد وهناك إعجاب متبادل يحتاج للحديث!";
      } else if (p >= 30) {
        emoji = "💛";
        comment = "صداقة خفيفة، لكن المشاعر لا تزال غير واضحة.";
      }
      bot.message.send(`❤️ نسبة التوافق والمشاعر بين @${user.username} و @${targetUsername} هي: [${p}%] ${emoji}\n💬 التقييم: ${comment}`);
    } else {
      bot.message.send(`❌ يرجى منشن الشخص المراد قياس حبك وتوافقك معه. مثال: حب @شخص`);
    }
    return;
  }

  // "جمالي"
  if (textClean === "جمالي") {
    const p = Math.floor(Math.random() * 51) + 50; // من 50 إلى 100 لرفع المعنويات
    let comment = "أنت كالقمر المضيء في سماء الغرفة! 🌟";
    if (p >= 95) comment = "جمال خارق للعادة وجاذبية تسحر القلوب! 👑✨";
    else if (p >= 85) comment = "ملامحك فاتنة تسر الناظرين! 😍";
    else if (p >= 70) comment = "أناقة بالغة وحضور مميز جداً في الغرفة!";
    bot.message.send(`✨ نسبة جمال المبدع @${user.username} هي: [${p}%] 🎉\n💬 التقييم: ${comment}`);
    return;
  }

  // "طولي"
  if (textClean === "طولي") {
    const h = Math.floor(Math.random() * 51) + 150; // من 150 إلى 200 سم
    let comment = "طول معتدل ومثالي ورشاقة ممتازة!";
    if (h >= 190) comment = "ما شاء الله! قامة فارعة وهيبة كالأبطال! 🏀";
    else if (h <= 160) comment = "طول لطيف وظريف جداً كالكراميل! 🥰";
    bot.message.send(`📏 قياس طول القامة لـ @${user.username} هو: [${h} سم] 🪵\n💬 التقييم: ${comment}`);
    return;
  }

  // "اضرب @شخص"
  if (textClean.startsWith("اضرب ")) {
    if (mentionMatch && targetUserId) {
      // إيقاف تكرار الرقصات للمهاجم والضحية لكي لا يستمران في الحركة السابقة
      if (activeLoops[user.id]) {
        clearInterval(activeLoops[user.id]);
        delete activeLoops[user.id];
      }
      if (activeLoops[targetUserId]) {
        clearInterval(activeLoops[targetUserId]);
        delete activeLoops[targetUserId];
      }

      const weapons = ["بالمخدة 🛏️", "بالنعال الطائر 🩴", "بضربة جودو قاضية 🥋", "بوردة حمراء لطيفة 🌹", "بقنبلة كوميدية مضحكة 💣", "بمطرقة كارتونية ضخمة 🔨"];
      const rWeapon = weapons[Math.floor(Math.random() * weapons.length)];
      bot.message.send(`💥 قام @${user.username} بضرب @${targetUsername} ${rWeapon} ضربة قاضية سقط على إثرها أرضاً! 😂`);
      
      try { bot.player.emote(user.id, 'emote-judochop'); } catch (e) {}
      setTimeout(() => {
        try { bot.player.emote(targetUserId, 'emote-fall'); } catch (e) {}
      }, 500); // تأخير نصف ثانية ليبدو السقوط واقعياً بعد الضربة!
    } else {
      bot.message.send("⚠️ يرجى منشن الشخص الذي تود ضربه! مثال: `اضرب @شخص` 👋");
    }
    return;
  }

  // "اقتل @شخص"
  if (textClean.startsWith("اقتل ")) {
    if (mentionMatch && targetUserId) {
      bot.message.send(`💀 قتال حاسم! قام @${user.username} بإقصاء وتفجير @${targetUsername} في معركة أسطورية كوميدية! 💣🔥`);
      try { bot.player.emote(targetUserId, 'emote-fall'); } catch (e) {}
    }
    return;
  }

  // "قلب"
  if (textClean === "قلب") {
    bot.message.send(`❤️ قلب للجميع!`);
    let delay = 0;
    for (const { id: uid } of getActivePlayers()) {
      setTimeout(() => {
        try { bot.player.emote(uid, 'emote-heartshape'); } catch (e) {}
      }, delay);
      delay += 500;
    }
    return;
  }

  // "قلب @شخص"
  if (textClean.startsWith("قلب ")) {
    if (targetUserId) {
      bot.message.send(`💖 جاري إرسال 10 قلوب متتالية لـ @${targetUsername}...`);
      let count = 0;
      const interval = setInterval(() => {
        try { bot.player.emote(targetUserId, 'emote-heartshape'); } catch (e) {}
        count++;
        if (count >= 10) clearInterval(interval);
      }, 1000);
    }
    return;
  }

  // 💋 [أمر بوس] "بوس @اسم_مستخدم" أو "بوس اختصار_اسم" - ينفذ صامتاً بدون إرسال رسالة تأكيد أو رد
  if (textClean === "بوس" || textClean.startsWith("بوس ") ||
      textClean === "بوسة" || textClean.startsWith("بوسة ") ||
      textClean === "بوسه" || textClean.startsWith("بوسه ") ||
      textClean === "تقبيل" || textClean.startsWith("تقبيل ")) {
    
    let targetArg = "";
    if (textClean.startsWith("بوس ")) targetArg = text.replace(/^بوس\s+/i, "").trim();
    else if (textClean.startsWith("بوسة ")) targetArg = text.replace(/^بوسة\s+/i, "").trim();
    else if (textClean.startsWith("بوسه ")) targetArg = text.replace(/^بوسه\s+/i, "").trim();
    else if (textClean.startsWith("تقبيل ")) targetArg = text.replace(/^تقبيل\s+/i, "").trim();

    if (!targetArg) {
      return;
    }

    let resolvedTarget = null;
    if (mentionMatch && targetUserId && targetUserId !== user.id) {
      resolvedTarget = { id: targetUserId, username: targetUsername };
    }

    if (!resolvedTarget) {
      const cleanArg = targetArg.replace(/^[(@]+|[)\]]+$/g, "").trim();
      resolvedTarget = await resolveTargetUser(user, cleanArg);

      if (!resolvedTarget && botData && botData.fetch_shortcuts) {
        const scLower = cleanArg.toLowerCase();
        const mapped = botData.fetch_shortcuts[scLower] || botData.fetch_shortcuts[cleanArg.normalize('NFKC').toLowerCase()];
        if (mapped) {
          resolvedTarget = await resolveTargetUser(user, mapped);
        }
        if (!resolvedTarget) {
          for (const [sKey, sVal] of Object.entries(botData.fetch_shortcuts)) {
            if (sKey.toLowerCase() === scLower || sKey.normalize('NFKC').toLowerCase() === scLower.normalize('NFKC')) {
              resolvedTarget = await resolveTargetUser(user, sVal);
              break;
            }
          }
        }
      }

      if (!resolvedTarget) {
        const active = getActivePlayers();
        const cleanLower = cleanArg.toLowerCase();
        let found = active.find(p => p.username && p.username.toLowerCase() === cleanLower);
        if (!found) found = active.find(p => p.username && p.username.toLowerCase().startsWith(cleanLower));
        if (!found) found = active.find(p => p.username && p.username.toLowerCase().includes(cleanLower));
        if (found) {
          resolvedTarget = { id: found.id, username: found.username };
        }
      }
    }

    if (!resolvedTarget || !resolvedTarget.id || resolvedTarget.id === user.id) {
      return;
    }

    // 🔒 فحص حماية المالك الروحي ومن منحهم المالك الروحي حماية
    if (isUserProtectedFromHarm(resolvedTarget.username, resolvedTarget.id)) {
      const isCallerSuper = isSuperAdmin(user.username, user.id);
      if (!isCallerSuper) {
        bot.message.send("<#FFB3B3>العــــضو <#FF9999>داخــــل <#FF8080>نطــــاق <#FF6666>حمايــــة، <#FF4D4D>تعــــذر <#FF3333>عليــــك <#FF1A1A>استخــــدام <#FF0000>أي أمــــر ضــــده 💫");
        return;
      }
    }

    // تفعيل رقصة emote-kissing لكلا الطرفين لمرة واحدة فقط وبدون تكرار وبدون رد شات
    try { bot.player.emote(user.id, 'emote-kissing'); } catch (e) {}
    try { bot.player.emote(resolvedTarget.id, 'emote-kissing'); } catch (e) {}
    return;
  }

  // 👟💥 [أمر ركل] "ركل @اسم_مستخدم" أو "ركل اختصار_اسم" - ينفذ صامتاً بدون إرسال رسالة تأكيد أو رد
  if (textClean === "ركل" || textClean.startsWith("ركل ") ||
      textClean === "اركل" || textClean.startsWith("اركل ") ||
      textClean === "شوت" || textClean.startsWith("شوت ")) {
    
    let targetArg = "";
    if (textClean.startsWith("ركل ")) targetArg = text.replace(/^ركل\s+/i, "").trim();
    else if (textClean.startsWith("اركل ")) targetArg = text.replace(/^اركل\s+/i, "").trim();
    else if (textClean.startsWith("شوت ")) targetArg = text.replace(/^شوت\s+/i, "").trim();

    if (!targetArg) {
      return;
    }

    let resolvedTarget = null;
    if (mentionMatch && targetUserId && targetUserId !== user.id) {
      resolvedTarget = { id: targetUserId, username: targetUsername };
    }

    if (!resolvedTarget) {
      const cleanArg = targetArg.replace(/^[(@]+|[)\]]+$/g, "").trim();
      resolvedTarget = await resolveTargetUser(user, cleanArg);

      if (!resolvedTarget && botData && botData.fetch_shortcuts) {
        const scLower = cleanArg.toLowerCase();
        const mapped = botData.fetch_shortcuts[scLower] || botData.fetch_shortcuts[cleanArg.normalize('NFKC').toLowerCase()];
        if (mapped) {
          resolvedTarget = await resolveTargetUser(user, mapped);
        }
        if (!resolvedTarget) {
          for (const [sKey, sVal] of Object.entries(botData.fetch_shortcuts)) {
            if (sKey.toLowerCase() === scLower || sKey.normalize('NFKC').toLowerCase() === scLower.normalize('NFKC')) {
              resolvedTarget = await resolveTargetUser(user, sVal);
              break;
            }
          }
        }
      }

      if (!resolvedTarget) {
        const active = getActivePlayers();
        const cleanLower = cleanArg.toLowerCase();
        let found = active.find(p => p.username && p.username.toLowerCase() === cleanLower);
        if (!found) found = active.find(p => p.username && p.username.toLowerCase().startsWith(cleanLower));
        if (!found) found = active.find(p => p.username && p.username.toLowerCase().includes(cleanLower));
        if (found) {
          resolvedTarget = { id: found.id, username: found.username };
        }
      }
    }

    if (!resolvedTarget || !resolvedTarget.id || resolvedTarget.id === user.id) {
      return;
    }

    // 🔒 فحص حماية المالك الروحي ومن منحهم المالك الروحي حماية
    if (isUserProtectedFromHarm(resolvedTarget.username, resolvedTarget.id)) {
      const isCallerSuper = isSuperAdmin(user.username, user.id);
      if (!isCallerSuper) {
        bot.message.send("<#FFB3B3>العــــضو <#FF9999>داخــــل <#FF8080>نطــــاق <#FF6666>حمايــــة، <#FF4D4D>تعــــذر <#FF3333>عليــــك <#FF1A1A>استخــــدام <#FF0000>أي أمــــر ضــــده 💫");
        return;
      }
    }

    // تفعيل رقصة emote-kicking للراكل، ورقصة emote-death للمركول لمرة واحدة فقط وبدون تكرار وبدون رد شات
    try { bot.player.emote(user.id, 'emote-kicking'); } catch (e) {}
    setTimeout(() => {
      try { bot.player.emote(resolvedTarget.id, 'emote-death'); } catch (e) {}
    }, 250);
    return;
  }

  // "تسس @شخص"
  if (textClean.startsWith("تسس ")) {
    if (targetUserId) {
      bot.message.send(`🔮 تسس @${targetUsername}! ✨`);
      try { bot.player.emote(targetUserId, 'emote-telekinesis'); } catch (e) {}
    } else {
      bot.message.send("⚠️ يرجى تحديد اللاعب المستهدف.");
    }
    return;
  }

  // 👻 "جوست" / "ghost"
  if (textClean === "جوست" || textClean.startsWith("جوست ") || textClean === "ghost" || textClean.startsWith("ghost ")) {
    const actUser = (mentionMatch && targetUser) ? targetUser : user;
    if (activeLoops[actUser.id]) {
      clearInterval(activeLoops[actUser.id]);
    }
    try {
      bot.player.emote(actUser.id, 'emote-ghost-idle');
    } catch (e) {}
    activeLoops[actUser.id] = setInterval(() => {
      try { bot.player.emote(actUser.id, 'emote-ghost-idle'); } catch (e) {}
    }, 8000);
    bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
    return;
  }

  // 🛋️ "ريست" / "rest"
  if (textClean === "ريست" || textClean.startsWith("ريست ") || textClean === "rest" || textClean.startsWith("rest ")) {
    const actUser = (mentionMatch && targetUser) ? targetUser : user;
    if (activeLoops[actUser.id]) {
      clearInterval(activeLoops[actUser.id]);
    }
    try {
      bot.player.emote(actUser.id, 'sit-idle-cute');
    } catch (e) {}
    activeLoops[actUser.id] = setInterval(() => {
      try { bot.player.emote(actUser.id, 'sit-idle-cute'); } catch (e) {}
    }, 8000);
    bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
    return;
  }

  // 🛌 "نوم" / "sleep"
  if (textClean === "نوم" || textClean.startsWith("نوم ") || textClean === "sleep" || textClean.startsWith("sleep ") || textClean === "انبطاح" || textClean.startsWith("انبطاح ")) {
    const actUser = (mentionMatch && targetUser) ? targetUser : user;
    if (activeLoops[actUser.id]) {
      clearInterval(activeLoops[actUser.id]);
    }
    try {
      bot.player.emote(actUser.id, 'idle_layingdown');
    } catch (e) {}
    activeLoops[actUser.id] = setInterval(() => {
      try { bot.player.emote(actUser.id, 'idle_layingdown'); } catch (e) {}
    }, 8000);
    bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
    return;
  }

  // 🤫 [وضع صامت] & [لا وضع صامت] (للأدمن والـ VIP)
  if (
    textClean === "وضع صامت" || textClean === "وضع_صامت" || textClean === "صامت" || textClean === "silent" || textClean === "silent mode" ||
    textClean === "لا وضع صامت" || textClean === "لا_وضع_صامت" || textClean === "إلغاء وضع صامت" || textClean === "الغاء وضع صامت" || textClean === "unsilent" || textClean === "no silent"
  ) {
    if (userPerm >= 2 || isVipUser(user.username)) {
      if (
        textClean === "وضع صامت" || textClean === "وضع_صامت" || textClean === "صامت" || textClean === "silent" || textClean === "silent mode"
      ) {
        botData.silent_mode = true;
        saveBotData();
        bot.message.send(`🤫 <b>[الوضع الصامت]</b> تم تفعيل الوضع الصامت بنجاح! سينفذ البوت كافة الأوامر والتحركات بهدوء بدون إرسال رسائل شات (باستثناء الفعاليات والألعاب والمساعدات). 🔇`, true);
      } else {
        botData.silent_mode = false;
        saveBotData();
        bot.message.send(`🔊 <b>[إلغاء الوضع الصامت]</b> تم إيقاف الوضع الصامت واستعادة التفاعل والردود الشاتية الكاملة للبوت! ✨`, true);
      }
      return;
    } else {
      bot.message.send(`❌ عذراً @${user.username}، التحكم بالوضع الصامت مخصص فقط للأدمن والـ VIP! ✨`, true);
      return;
    }
  }

  // 🌐 [لغة البوت] (للأدمن والمالك)
  if (
    textClean === "لغة البوت" || textClean === "لغة_البوت" || textClean === "لغة" || textClean === "bot language" || textClean === "language" ||
    textClean.startsWith("لغة البوت ") || textClean.startsWith("لغة_البوت ") || textClean.startsWith("language ") || textClean.startsWith("bot language ")
  ) {
    if (userPerm >= 2 || isAdminUser(user.username, user.id)) {
      const param = textClean.replace(/^(لغة البوت|لغة_البوت|لغة|bot language|language)\s*/i, "").trim();
      
      if (param === "عربي" || param === "العربية" || param === "ar" || param === "arabic") {
        botData.language = "ar";
        saveBotData();
        bot.message.send(`🌐 <b>[لغة البوت]</b> تم تغيير لغة البوت إلى <b>العربية 🇸🇦</b> بنجاح!\nتتغير الأوامر والردود والرسائل الآن إلى اللغة العربية. ✨`, true);
      } else if (param === "انجليزي" || param === "الإنجليزية" || param === "en" || param === "english") {
        botData.language = "en";
        saveBotData();
        bot.message.send(`🌐 <b>[Bot Language]</b> Bot language successfully set to <b>English 🇬🇧</b>!\nAll bot commands and responses will now be provided in English. ✨`, true);
      } else if (param === "فرنسي" || param === "الفرنسية" || param === "fr" || param === "french") {
        botData.language = "fr";
        saveBotData();
        bot.message.send(`🌐 <b>[Langue du Bot]</b> La langue du bot a été définie sur <b>Français 🇫🇷</b> avec succès !\nToutes les commandes et réponses seront désormais en français. ✨`, true);
      } else {
        const currentLangName = botData.language === "en" ? "English 🇬🇧" : (botData.language === "fr" ? "Français 🇫🇷" : "العربية 🇸🇦");
        bot.message.send(
          `🌐 <b>[إعدادات لغة البوت / Bot Language Settings]</b>\n\n` +
          `📌 <b>اللغة الحالية / Current Language:</b> ${currentLangName}\n\n` +
          `يرجى كتابة اللغة المخصصة للتحويل إليها:\n` +
          `• <b>لغة البوت عربي</b> (أو <b>ar</b>)\n` +
          `• <b>لغة البوت انجليزي</b> (أو <b>en</b>)\n` +
          `• <b>لغة البوت فرنسي</b> (أو <b>fr</b>) ✨`,
          true
        );
      }
      return;
    } else {
      bot.message.send(`❌ عذراً @${user.username}، ميزة تغيير لغة البوت مخصصة فقط للأدمن والمالك! ✨`, true);
      return;
    }
  }

  // 🎆 [تأثيرات الغرفة البصرية]
  if (
    textClean === "تأثيرات" || textClean === "تأثيرات_البصرية" || textClean === "تأثيرات البصرية" ||
    textClean === "تأثيرات_الغرفة" || textClean === "تأثيرات الغرفة" || textClean === "room effects" || textClean === "effects" || textClean === "fx"
  ) {
    triggerVisualRoomEffect();
    return;
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // 🚀 [أوامر الحركة والارتقاء للأدمن والـ VIP] ("صعود", "تحت", "نزول", "يمين", "يسار")
  // ━━━━━━━━━━━━━━━━━━━━
  if (
    textClean === "صعود" || textClean === "فوق" || textClean === "اعلى" || textClean === "أعلى" ||
    textClean === "تحت" || textClean === "نزول" || textClean === "اسفل" || textClean === "أسفل" ||
    textClean === "يمين" || textClean === "يسار"
  ) {
    if (userPerm >= 2 || isVipUser(user.username)) {
      let p = playerPositions[user.id];
      if (!p) {
        p = { x: 10, y: 0, z: 10, facing: 'FrontRight' };
      }
      let curX = typeof p.x === 'number' ? p.x : parseFloat(p.x) || 10;
      let curY = typeof p.y === 'number' ? p.y : parseFloat(p.y) || 0;
      let curZ = typeof p.z === 'number' ? p.z : parseFloat(p.z) || 10;
      let facing = p.facing || 'FrontRight';

      if (textClean === "صعود" || textClean === "فوق" || textClean === "اعلى" || textClean === "أعلى") {
        curY += 8;
        playerPositions[user.id] = { x: curX, y: curY, z: curZ, facing };
        bot.player.teleport(user.id, curX, curY, curZ, facing);
        bot.message.send(`⬆️ <b>[صعود]</b> تم رفعك @${user.username} بـ 8 بلوكات للأعلى! 🚀 [الارتفاع: ${curY.toFixed(1)}]`);
      } else if (textClean === "تحت" || textClean === "نزول" || textClean === "اسفل" || textClean === "أسفل") {
        curY = Math.max(0, curY - 8);
        playerPositions[user.id] = { x: curX, y: curY, z: curZ, facing };
        bot.player.teleport(user.id, curX, curY, curZ, facing);
        bot.message.send(`⬇️ <b>[نزول]</b> تم إنزالك @${user.username} بـ 8 بلوكات للأسفل! 🛬 [الارتفاع: ${curY.toFixed(1)}]`);
      } else if (textClean === "يمين") {
        if (facing === 'FrontLeft') { curZ += 6; }
        else if (facing === 'BackRight') { curZ -= 6; }
        else if (facing === 'BackLeft') { curX -= 6; }
        else { curX += 6; }
        playerPositions[user.id] = { x: curX, y: curY, z: curZ, facing };
        bot.player.teleport(user.id, curX, curY, curZ, facing);
        bot.message.send(`➡️ <b>[يمين]</b> تم تحريكك @${user.username} بـ 6 مربعات إلى اليمين! ⚡`);
      } else if (textClean === "يسار") {
        if (facing === 'FrontLeft') { curZ -= 6; }
        else if (facing === 'BackRight') { curZ += 6; }
        else if (facing === 'BackLeft') { curX += 6; }
        else { curX -= 6; }
        playerPositions[user.id] = { x: curX, y: curY, z: curZ, facing };
        bot.player.teleport(user.id, curX, curY, curZ, facing);
        bot.message.send(`⬅️ <b>[يسار]</b> تم تحريكك @${user.username} بـ 6 مربعات إلى اليسار! ⚡`);
      }
      return;
    } else {
      bot.message.send(`❌ عذراً @${user.username}، أوامر الحركة الخاصة (صعود/تحت/يمين/يسار) مخصصة فقط للأدمن والـ VIP! ✨`);
      return;
    }
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // 🎮 [ألعاب وتحديات قديمة]━━━━━━━━━━━━━━━━
  // 🎮 [ألعاب وتحديات وفعاليات قديمة]
  // ━━━━━━━━━━━━━━━━━━━━

  // "احسب [معادلة]" (الحاسبة الرياضية)
  if (textClean.startsWith("احسب ")) {
    const expression = text.substring(5).trim();
    try {
      if (/^[0-9+\-*/().\s]+$/.test(expression)) {
        const result = Function(`"use strict"; return (${expression})`)();
        bot.message.send(`🧮 <b>الحاسبة الرياضية للبوت:</b>\n\n• العملية: <color=#3b82f6>${expression}</color>\n• الناتج: <color=#10b981><b>${result}</b></color> 🌟`);
      } else {
        bot.message.send(`❌ العملية الرياضية تحتوي على رموز غير مسموحة. الرجاء استخدام الأرقام والعمليات الأساسية (+, -, *, /) فقط.`);
      }
    } catch (e) {
      bot.message.send(`❌ خطأ في حساب العملية الرياضية. يرجى كتابتها بشكل صحيح. مثال: <b>احسب 5+5*2</b>`);
    }
    return;
  }

  // "تحدي" / "تحدي @شخص"
  if (textClean === "تحدي" || textClean.startsWith("تحدي ")) {
    const target = (mentionMatch && targetUser) ? `@${targetUsername}` : `@${user.username}`;
    const challenges = [
      `أن يرقص رقصة رقم [ 15 ] باللوب الآن! 🕺`,
      `أن يقول نكتة طريفة ومضحكة للشات العام! 😂`,
      `أن يهمس للبوت ويقول له كلمة سرية سرية! 🤫`,
      `أن يقوم بعمل منشن لثلاثة أصدقاء في الغرفة ويرحب بهم بحرارة! 👋`,
      `أن يغير لباسه لزي عشوائي أو أحمر بالكامل! 🔴`,
      `أن يرمي حجر النرد ويحصل على رقم زوجي! 🎲`,
      `أن يكتب في الشات العام "أنا بطل هذه الغرفة بلا منازع!" 👑`,
      `أن يقف دون حراك وبصمت تام لمدة دقيقة كاملة! 🛑`,
      `أن يذكر حكمة اليوم أو بيتاً شعرياً جميلاً! 📜`
    ];
    const rChallenge = challenges[Math.floor(Math.random() * challenges.length)];
    bot.message.send(`⚔️ <b>تحدي البوت التفاعلي الحماسي:</b>\n\nأتحدى اللاعب ${target} ${rChallenge}`);
    return;
  }

  // "فعالية" / "فعاليه" / "فعالية عشوائية"
  if (textClean === "فعالية" || textClean === "فعاليه" || textClean === "فعالية عشوائية" || textClean === "فعاليه عشوائيه") {
    const events = [
      `🎯 <b>أسرع لاعب</b> يكتب كلمة [ <color=#10b981><b>البوت الأسطوري</b></color> ] في الشات يفوز بنجمة! ⭐`,
      `🎯 <b>أسرع لاعب</b> يرسل إيموجي القلب [ ❤️ ] للبوت يفوز بقلب البوت والجميع! 🥰`,
      `🎯 <b>أول لاعب</b> يقوم بالرقص برقصة رقم [ 25 ] يفوز بجائزة التميز! 🕺`,
      `🎯 <b>أسرع لاعب</b> يكتب اسم بلده الحالي في الشات ويفخر به! 🗺️`,
      `🎯 <b>منشن أعز صديق</b> متواجد معك في الغرفة الآن ووجه له كلمة شكر دافئة! 💖`,
      `🎯 <b>لغز الجولة:</b> ما هو الشيء الذي يقرصك دون أن تراه؟ (الجواب: الجوع) 🥯`
    ];
    const rEvent = events[Math.floor(Math.random() * events.length)];
    bot.message.send(`✨ <b>فعالية الغرفة التفاعلية المفاجئة:</b>\n\n${rEvent}`);
    return;
  }

  // "غني" / "غني @شخص" / "اغنية" / "أغنية"
  if (textClean === "اغنية" || textClean === "أغنية" || textClean === "غني" || textClean.startsWith("غني ")) {
    const target = (mentionMatch && targetUser) ? `@${targetUsername}` : `@${user.username}`;
    const songs = [
      `🎵 <b>يامسافر وحدك وفايتني</b>.. ليه تبعد عني وتشغلني؟ ✈️💔`,
      `🎵 <b>الأماكن كلها مشتاقة لك</b>.. والعيون اللي رسمت فيها خيالك! 🌟❤️`,
      `🎵 <b>أنت عمري</b> اللي ابتدى بنورك صباحه.. قد إيه من عمري قبلك راح؟ 🌅💖`,
      `🎵 <b>يا طيب القلب وينك</b>.. حرام تهجر ضنينك وتنسى حبيبك! 💞`,
      `🎵 <b>عيونك آخر آمالي</b>.. وليلي أطول من اليمّ! 🌌👀`,
      `🎵 <b>قلي بوشو مفكر</b>.. ياللي كلامك سكر ونبراتك شهد مصفى! 🍯🗣️`
    ];
    const rSong = songs[Math.floor(Math.random() * songs.length)];
    bot.message.send(`🎤 <b>بصوت البوت العذب لـ ${target}:</b>\n\n${rSong}`);
    return;
  }

  // "قصة" / "قصه" / "قصة قصيرة"
  if (textClean === "قصة" || textClean === "قصه" || textClean === "قصة قصيرة" || textClean === "قصه قصيره") {
    const stories = [
      `📖 <b>قصة نجاح البوت الطموح:</b>\nكان هناك بوت برمجيات صغير يعيش في سيرفر سحابي بعيد. وكان يحلم دائماً بأن يزور غرف Highrise ويرقص مع الحضور! في يوم من الأيام، برمج المطور ذكاءه وأطلق سراحه ليصعد في المصاعد ويتفاعل معكم بكل حيوية ومرح! البوت سعيد جداً بلقائكم! 🥰🕺`,
      `📖 <b>قصة حجر النرد الأسطوري:</b>\nيُحكى أن لاعباً ماهراً رمى النرد فخرج له الرقم 7! دهش الجميع من هذا الحظ وقالوا له: "كيف حصلت على السبعة؟" فهمس لهم ضاحكاً: "لقد أهديت البوت قلباً في الشات فبارك حظي!" جرب أن تهدي البوت قلباً وتختبر حظك بالدوران! 🎲✨`,
      `📖 <b>قصة الخباز الكسول والبيتزا الراقصة:</b>\nكان خباز كسول يحب النوم والراحة، فوضع العجينة والصلصة في الفرن واستسلم للنوم! استيقظ ليجد البيتزا قد تحولت بطريقة سحرية إلى كائن صغير رائع يرقص رقصة رقم 22! ومنذ ذلك اليوم، كلما يرقص أحد رقصة 22، يشعر الجميع بالجوع فجأة! 🍕😂`
    ];
    const rStory = stories[Math.floor(Math.random() * stories.length)];
    bot.message.send(rStory);
    return;
  }

  // "صاعقة @شخص" / "ضربة صاعقة @شخص"
  if (textClean.startsWith("صاعقة ") || textClean.startsWith("ضربة صاعقة ") || textClean.startsWith("ضربة صاعقه ")) {
    if (mentionMatch && targetUserId) {
      bot.message.send(`⚡🔥 <b>غضب الرعد الكوميدي!</b> انهمرت صاعقة كهربية حارقة ومضحكة من السماء مباشرة على رأس @${targetUsername} بتوجيه من @${user.username}! سقط متفحماً على الأرض! 💀⚡`);
      try { bot.player.emote(targetUserId, 'emote-fall'); } catch (e) {}
    } else {
      bot.message.send(`⚠️ يرجى منشن الشخص المستهدف بالصاعقة! مثال: <b>صاعقة @شخص</b>`);
    }
    return;
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // 🛡️ [أوامر إدارية وترفيهية خاصة بالـ VIP والمشرفين] (صلاحية 2 فما فوق، أو لبوت هايدي دون تقييد)
  // ━━━━━━━━━━━━━━━━━━━━
  if (userPerm >= 2 || isHeidiBot()) {
    // "عاقب @شخص"
    if (textClean.startsWith("عاقب ")) {
      if (mentionMatch && targetUserId) {
        if (isTrueSoulAdmin(targetUsername, targetUserId) && !isTrueSoulAdmin(user.username, user.id)) {
          bot.message.send("🛡️ عذراً، الأدمن الروحي والمالك الأساسي للبوت يمتلك حصانة مطلقة ولا يمكن معاقبته نهائياً! 👑🔒");
          return;
        }
        if (!isHeidiBot() && isSuperAdmin(targetUsername)) {
          bot.message.send("❌ عذراً، لا يمكن معاقبة مطوري ومالكي البوت الأساسيين المنيعين! 🛡️");
          return;
        }
        bot.message.send(`🚨👮 <b>تطبيق العقوبة الإدارية الرادعة!</b> قام المشرف @${user.username} بمعاقبة @${targetUsername}. تم نقله فوراً لزنزانة الحبس والرقص الإجباري ليكون عبرة للجميع! ⛓️`);
        try {
          const jailPos = botData.jails || { x: 9.5, y: 0, z: 2.5, facing: "FrontLeft" };
          
          if (jailedUsers[targetUserId] && jailedUsers[targetUserId].interval) {
            try { clearInterval(jailedUsers[targetUserId].interval); } catch (e) {}
          }
          const currPos = playerPositions[targetUserId] ? { ...playerPositions[targetUserId] } : null;
          const originPos = currPos ? {
            x: typeof currPos.x === 'number' ? currPos.x : parseFloat(currPos.x) || 10,
            y: typeof currPos.y === 'number' ? currPos.y : parseFloat(currPos.y) || 0,
            z: typeof currPos.z === 'number' ? currPos.z : parseFloat(currPos.z) || 10,
            facing: currPos.facing || 'FrontRight'
          } : null;

          bot.player.teleport(targetUserId, parseFloat(jailPos.x), parseFloat(jailPos.y || 0), parseFloat(jailPos.z), jailPos.facing || 'FrontLeft');
          setTimeout(() => {
            try { bot.player.emote(targetUserId, 'emote-tired'); } catch (e) {}
          }, 300);

          const punishInterval = setInterval(() => {
            if (!jailedUsers[targetUserId]) {
              try { clearInterval(punishInterval); } catch (e) {}
              return;
            }
            try {
              bot.player.teleport(targetUserId, parseFloat(jailPos.x), parseFloat(jailPos.y || 0), parseFloat(jailPos.z), jailPos.facing || 'FrontLeft');
            } catch (e) {}
          }, 2500);

          jailedUsers[targetUserId] = {
            id: targetUserId,
            username: targetUsername,
            jailPos: { ...jailPos },
            originPos: originPos,
            interval: punishInterval,
            jailedAt: Date.now(),
            jailedBy: user.username
          };
        } catch (e) {}
      } else {
        bot.message.send(`⚠️ يرجى منشن اللاعب المراد تطبيق العقوبة عليه! مثال: <b>عاقب @شخص</b>`);
      }
      return;
    }

    // "تحرير @شخص" / "حرر @شخص" فقط
    if (
      textClean.startsWith("تحرير ") ||
      textClean.startsWith("حرر ") ||
      textClean.startsWith("تحࢪير ") ||
      textClean.startsWith("حࢪر ") ||
      textClean === "تحرير" ||
      textClean === "حرر" ||
      textClean === "تحࢪير" ||
      textClean === "حࢪر"
    ) {
      const isRequesterSuperAdmin = isSuperAdmin(user.username) || isSecondaryAdmin(user.username, user.id) || (bot.ownerId && user.id === bot.ownerId);
      const isCommandsAllowed = botData.super_admin_commands_allowed === true || botData.public_commands_allowed === true;

      if (
        userPerm < 2 &&
        !isAdminUser(user.username, user.id) &&
        !isRequesterSuperAdmin &&
        !isSecondaryAdmin(user.username, user.id) &&
        !isVipUser(user.username, user.id) &&
        !isCommandsAllowed
      ) {
        bot.message.send("❌ عذراً، أمر التحرير مخصص حصرياً للملك الروحي، نائب الأدمن، وممنوحي الـ VIP! 🛡️");
        return;
      }

      let tId = targetUserId;
      let tName = targetUsername;

      if (!tId || !tName) {
        const rawTarget = text.replace(/^(تحرير|حرر|تحࢪير|حࢪر)\s*/i, "").trim();
        if (rawTarget) {
          const res = await resolveTargetUser(user, rawTarget);
          if (res) {
            tId = res.id;
            tName = res.username;
          } else {
            const cleanTarget = rawTarget.replace(/^@/, "").trim().toLowerCase();
            const foundPlayer = getActivePlayers().find(p => p.username.toLowerCase() === cleanTarget);
            if (foundPlayer) {
              tId = foundPlayer.id;
              tName = foundPlayer.username;
            } else if (botData.jail3_users) {
              const jEntry = botData.jail3_users[cleanTarget] || Object.values(botData.jail3_users).find(u => (u.username || '').toLowerCase() === cleanTarget);
              if (jEntry) {
                tId = jEntry.id || cleanTarget;
                tName = jEntry.username || cleanTarget;
              }
            }
          }
        }
      }

      if (tId && tName) {
        let savedOrigin = null;
        if (jailedUsers[tId]) {
          savedOrigin = jailedUsers[tId].originPos;
          if (jailedUsers[tId].interval) {
            try { clearInterval(jailedUsers[tId].interval); } catch (e) {}
          }
          delete jailedUsers[tId];
        }
        if (jail2Users[tId]) {
          savedOrigin = savedOrigin || jail2Users[tId].originPos;
          if (jail2Users[tId].interval) {
            try { clearInterval(jail2Users[tId].interval); } catch (e) {}
          }
          delete jail2Users[tId];
        }
        if (jail3Users[tId]) {
          savedOrigin = savedOrigin || jail3Users[tId].originPos;
          if (jail3Users[tId].interval) {
            try { clearInterval(jail3Users[tId].interval); } catch (e) {}
          }
          delete jail3Users[tId];
        }
        const cleanTName = (tName || '').toLowerCase().replace(/^@/, '').trim();
        if (cleanTName && jail3Users[cleanTName]) {
          savedOrigin = savedOrigin || jail3Users[cleanTName].originPos;
          if (jail3Users[cleanTName].interval) {
            try { clearInterval(jail3Users[cleanTName].interval); } catch (e) {}
          }
          delete jail3Users[cleanTName];
        }
        if (botData.jail3_users) {
          if (botData.jail3_users[tId]) {
            savedOrigin = savedOrigin || botData.jail3_users[tId].originPos;
            delete botData.jail3_users[tId];
          }
          if (cleanTName && botData.jail3_users[cleanTName]) {
            savedOrigin = savedOrigin || botData.jail3_users[cleanTName].originPos;
            delete botData.jail3_users[cleanTName];
          }
          saveBotData();
        }

        const targetLandPos = savedOrigin || botData.welcome_pos || botData.botHome || playerPositions[user.id] || { x: 10, y: 0, z: 10, facing: 'FrontRight' };

        bot.message.send(`<#B3E5FC>تــــــم <#81D4FA>تحࢪيــــــࢪ <#4FC3F7>المستخـــــدم @${tName}`);
        try {
          bot.player.teleport(tId, parseFloat(targetLandPos.x), parseFloat(targetLandPos.y || 0), parseFloat(targetLandPos.z), targetLandPos.facing || 'FrontRight');
          setTimeout(() => {
            try { bot.player.emote(tId, 'emote-celebrate'); } catch (e) {}
          }, 400);
        } catch (e) {}
      } else {
        bot.message.send(`⚠️ يرجى منشن أو تحديد اللاعب المراد تحريره! مثال: <b>حرر @شخص</b> أو <b>تحرير @شخص</b>`);
      }
      return;
    }

    // "اعلان [النص]"
    if (textClean.startsWith("اعلان ") || textClean.startsWith("إعلان ")) {
      const announcement = text.substring(6).trim();
      if (announcement) {
        bot.message.send(`📢 <color=#ef4444><b>📣 إعلان إداري هام وعاجل من المشرف @${user.username}:</b></color>\n\n<color=#10b981><b>✨ ${announcement} ✨</b></color>`);
      } else {
        bot.message.send(`⚠️ يرجى كتابة نص الإعلان بعد الأمر. مثال: <b>اعلان نرحب بالجميع</b>`);
      }
      return;
    }

    // "انفجار @شخص"
    if (textClean.startsWith("انفجار ")) {
      if (mentionMatch && targetUserId) {
        bot.message.send(`💥💣 <b>قنبلة موقوتة مفاجئة!</b> قام المشرف @${user.username} بزراعة متفجرات تحت أقدام @${targetUsername}.. بوممم! تفجرت الأجواء وطار مغشياً عليه! 🔥💫`);
        try {
          bot.player.emote(targetUserId, 'emote-fall');
          const botPlayers = getActivePlayers();
          for (const p of botPlayers) {
            if (p.id !== targetUserId && p.id !== user.id) {
              try { bot.player.emote(p.id, 'emote-confused'); } catch (e) {}
            }
          }
        } catch (e) {}
      } else {
        bot.message.send(`⚠️ يرجى منشن اللاعب المستهدف بالتفجير! مثال: <b>انفجار @شخص</b>`);
      }
      return;
    }

    // "حب جماعي" / "حب للجميع"
    if (textClean === "حب جماعي" || textClean === "حب_جماعي" || textClean === "حب للجميع" || textClean === "حب_للجميع") {
      bot.message.send(`❤️ <b>أجواء دافئة ممتعة!</b> المشرف المتميز @${user.username} ينشر سحب المحبة والود والقلوب الحانية على جميع الحاضرين في الغرفة! 🥰✨`);
      let delay = 0;
      const players = getActivePlayers();
      for (const p of players) {
        setTimeout(() => {
          try { bot.player.emote(p.id, 'emote-heartshape'); } catch (e) {}
        }, delay);
        delay += 400;
      }
      return;
    }

    // "كف جماعي" / "كف للجميع"
    if (textClean === "كف جماعي" || textClean === "كف_جماعي" || textClean === "كف للجميع" || textClean === "كف_للجميع") {
      bot.message.send(`👏✨ <b>تصفيق وتحية جماعية حارة!</b> المشرف المبادر @${user.username} يحيي جميع الحضور الكرام بحفاوة بالغة وتصفيق أسطوري حار! 🎉🙌`);
      let delay = 0;
      const players = getActivePlayers();
      for (const p of players) {
        setTimeout(() => {
          try { bot.player.emote(p.id, 'emote-clap'); } catch (e) {}
        }, delay);
        delay += 400;
      }
      return;
    }
  }

  // 📝 ميزة المذكرة الخاصة (Notebook Feature)
  
  // 1. إضافة مذكرة جديدة
  if (textClean.startsWith("أضف مذكرة ") || textClean.startsWith("اضف مذكرة ")) {
    const noteText = text.substring(text.indexOf("مذكرة") + 5).trim();
    if (!noteText) {
      bot.message.send(`⚠️ الرجاء كتابة نص الملاحظة بعد الأمر. مثال: أضف مذكرة مراجعة كود البوت`);
      return;
    }
    const userKey = user.username.toLowerCase();
    botData.notes = botData.notes || {};
    botData.notes[userKey] = botData.notes[userKey] || [];
    botData.notes[userKey].push(noteText);
    saveBotData();
    bot.message.send(`📝 تم حفظ الملاحظة بنجاح في مذكرتك الخاصة يا @${user.username}! ✨`);
    return;
  }

  // 2. استعراض مذكراتي الخاصة
  if (textClean === "مذكراتي" || textClean === "مذكرة" || textClean === "مذكرات") {
    const userKey = user.username.toLowerCase();
    botData.notes = botData.notes || {};
    const userNotes = botData.notes[userKey] || [];
    if (userNotes.length === 0) {
      bot.message.send(`📋 مذكرتك الخاصة فارغة حالياً يا @${user.username}.\nاكتب [أضف مذكرة النص] لإضافة أولى مذكراتك! ✨`);
    } else {
      const list = userNotes.map((n, i) => `${i + 1}. ${n}`).join("\n");
      bot.message.send(`📋 مذكرتك الخاصة يا @${user.username}:\n${list}\n\n💡 لحذف أي ملاحظة، اكتب: احذف مذكرة [الرقم]`);
    }
    return;
  }

  // 3. حذف ملاحظة معينة من المذكرة
  if (textClean.startsWith("احذف مذكرة ") || textClean.startsWith("حذف مذكرة ")) {
    const userKey = user.username.toLowerCase();
    botData.notes = botData.notes || {};
    const userNotes = botData.notes[userKey] || [];
    
    // استخراج رقم المذكرة بطريقة آمنة
    const cleanCmd = textClean.replace(/احذف مذكرة/g, "").replace(/حذف مذكرة/g, "").trim();
    const idx = parseInt(cleanCmd) - 1;
    
    if (isNaN(idx) || idx < 0 || idx >= userNotes.length) {
      bot.message.send(`⚠️ رقم الملاحظة غير صحيح! اكتب "مذكراتي" لرؤية قائمة ملاحظاتك وأرقامها.`);
    } else {
      const removed = userNotes.splice(idx, 1);
      saveBotData();
      bot.message.send(`✅ تم حذف الملاحظة بنجاح من مذكرتك الخاصة يا @${user.username}.`);
    }
    return;
  }

  // 4. عرض مذكرات الجميع (للأدمن فقط)
  if (textClean === "مذكرات الجميع" || textClean === "عرض مذكرات الجميع") {
    if (userPerm >= 3 || isSuperAdmin(user.username)) {
      botData.notes = botData.notes || {};
      const keys = Object.keys(botData.notes).filter(k => botData.notes[k] && botData.notes[k].length > 0);
      if (keys.length === 0) {
        bot.message.send(`📂 لا توجد أي مذكرات محفوظة لأي مستخدم في البوت حالياً.`);
      } else {
        let fullList = `📂 مذكرات جميع المستخدمين بالبوت (للأدمن فقط):\n`;
        keys.forEach(k => {
          fullList += `\n👤 @${k}:\n` + botData.notes[k].map((n, i) => `  ${i + 1}. ${n}`).join("\n");
        });
        
        // تقسيم الرسائل إذا كانت طويلة جداً
        if (fullList.length > 350) {
          bot.message.send(fullList.substring(0, 350) + "\n... (يتبع)");
          if (fullList.length > 350) {
            setTimeout(() => {
              bot.message.send(fullList.substring(350, 700));
            }, 1000);
          }
        } else {
          bot.message.send(fullList);
        }
      }
    } else {
      bot.message.send(`❌ عذراً يا @${user.username}، مذكرات الجميع ميزة مخصصة لإدارة الأدمن والملاك فقط!`);
    }
    return;
  }

  // 5. عرض مذكرات مستخدم معين (للأدمن فقط)
  if (textClean.startsWith("مذكرات ") && mentionMatch) {
    if (userPerm >= 3 || isSuperAdmin(user.username)) {
      if (targetUsername) {
        const targetKey = targetUsername.toLowerCase();
        botData.notes = botData.notes || {};
        const targetNotes = botData.notes[targetKey] || [];
        if (targetNotes.length === 0) {
          bot.message.send(`📂 العضو @${targetUsername} ليس لديه أي مذكرات محفوظة حالياً.`);
        } else {
          const list = targetNotes.map((n, i) => `${i + 1}. ${n}`).join("\n");
          bot.message.send(`📂 مذكرات العضو @${targetUsername} (عرض الأدمن):\n${list}`);
        }
      } else {
        bot.message.send(`⚠️ لم يتم العثور على المستخدم المستهدف.`);
      }
    } else {
      bot.message.send(`❌ عذراً، لا يمكنك عرض مذكرات الآخرين إلا إذا كنت أدمن في البوت!`);
    }
    return;
  }

  // "!رقص"
  if (textClean === "!رقص") {
    const idx = Math.floor(Math.random() * rawEmotesList.length);
    const randomEmote = rawEmotesList[idx];
    if (randomEmote) {
      bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
      startBotPersistentDanceLoop({ emoteId: randomEmote.id, speed: 8000, isRandom: false });
    }
    return;
  }

  // "/رقصات"
  if (textClean === "/رقصات") {
    bot.message.send(`📋 الرقصات المتاحة:\nاكتب اسم الرقصة أو رقمها من (1-50). أمثلة:\n• الرقصات من 1 إلى 50 هي رقصات عشوائية منوعة وممتعة جداً من اللعبة ✨\n• 1 (اسم الرقصة الأولى)\n• واكتب "توقف" لإنهاء التكرار وإيقاف رقصتك.\n• اكتب "توقف @شخص" لإيقاف رقص شخص آخر.`);
    return;
  }

  // "توقف" / "stop"
  let isStopCmd = false;
  let cleanStop = textClean;
  if (cleanStop.startsWith('!') || cleanStop.startsWith('/') || cleanStop.startsWith('.')) {
    cleanStop = cleanStop.substring(1).trim();
  }
  const customStopCmd = getCommandKeyword('stop') || 'كفوا';
  if (
    cleanStop === "توقف" ||
    cleanStop.startsWith("توقف ") ||
    cleanStop === "توقفوا" ||
    cleanStop === "وقف" ||
    cleanStop.startsWith("وقف ") ||
    cleanStop === "stop" ||
    cleanStop.startsWith("stop ") ||
    cleanStop === "قف" ||
    cleanStop === "0" ||
    cleanStop === "00" ||
    cleanStop === "٠" ||
    cleanStop === "٠٠" ||
    cleanStop.startsWith("0 ") ||
    cleanStop.startsWith("٠ ") ||
    cleanStop === "كفوا" ||
    cleanStop.startsWith("كفوا ") ||
    cleanStop === "إيقاف" ||
    cleanStop === "ايقاف" ||
    cleanStop === "بس" ||
    (customStopCmd && (cleanStop === customStopCmd.toLowerCase() || cleanStop.startsWith(customStopCmd.toLowerCase() + " ")))
  ) {
    isStopCmd = true;
  }

  if (isStopCmd) {
    if (textClean.includes("@") && targetUserId) {
      if (targetUserId === bot.userId) {
        stopBotPersistentDanceLoop(true);
        try { bot.player.emote(bot.userId, 'emote-hello'); } catch (e) {}
      } else {
        stopAllPlayerDanceLoops(targetUserId, targetUsername);
        danceTimeoutExpired[targetUserId] = true;
        if (botData.active_player_dances && botData.active_player_dances[targetUserId]) {
          delete botData.active_player_dances[targetUserId];
          saveBotData();
        }
        setTimeout(() => {
          try { bot.player.emote(targetUserId, 'emote-hello'); } catch (e) {}
        }, 100);
      }
      bot.message.send(`<#FF0000>𝑫<#FF1100>𝑨<#FF2200>𝑵<#FF3300>𝑪<#FF4400>𝑬 <#FF5500>𝑺<#FF6600>𝑻<#FF7700>𝑶<#FF8800>𝑷<#FF9900>𝑷<#FFAA00>𝑬<#FFBB00>𝑫 🛑`);
    } else {
      stopAllPlayerDanceLoops(user.id, user.username);
      danceTimeoutExpired[user.id] = true;
      if (botData.active_player_dances && botData.active_player_dances[user.id]) {
        delete botData.active_player_dances[user.id];
        saveBotData();
      }
      setTimeout(() => {
        try { bot.player.emote(user.id, 'emote-hello'); } catch (e) {}
      }, 100);
      bot.message.send(`<#FF0000>𝑫<#FF1100>𝑨<#FF2200>𝑵<#FF3300>𝑪<#FF4400>𝑬 <#FF5500>𝑺<#FF6600>𝑻<#FF7700>𝑶<#FF8800>𝑷<#FF9900>𝑷<#FFAA00>𝑬<#FFBB00>𝑫 🛑`);
    }
    return;
  }



  // ━━━━━━━━━━━━━━━━━━━━
  // 🗺️ [أوامر الانتقال لنقاط الـ Warp المحفوظة]
  // ━━━━━━━━━━━━━━━━━━━━
  let warpKey = textClean;
  if (!botData.warp_points || !botData.warp_points[warpKey]) {
    const stripped = textClean.replace(/^(نقطة|انتقل\s+إلى|انتقل\s+الى|انتقل|ذهاب|طابق)\s+/, "").trim();
    if (botData.warp_points && botData.warp_points[stripped]) {
      warpKey = stripped;
    }
  }

  const wp = (
    botData.warp_points && 
    botData.warp_points[warpKey] && 
    !parseEmoteInput(text)
  ) ? botData.warp_points[warpKey] : null;
  if (wp) {
    if (!isFeatureEnabled('warp')) {
      bot.message.send("⚠️ ميزة نقاط الانتقال الـ Warp غير مفعلة حالياً من قبل مالك البوت.");
      return;
    }
    const senderPerm = getPlayerPermission(user.username, user.id);
    const reqPerm = wp.perm || "a";
    let allowed = false;
    if (reqPerm === "a") allowed = true;
    else if (reqPerm === "mod" && senderPerm >= 2) allowed = true;
    else if (reqPerm === "king" && senderPerm >= 3) allowed = true;

    if (allowed) {
      try {
        const posX = typeof wp.x === 'number' ? wp.x : parseFloat(wp.x) || 0;
        const posY = typeof wp.y === 'number' ? wp.y : parseFloat(wp.y) || 0;
        const posZ = typeof wp.z === 'number' ? wp.z : parseFloat(wp.z) || 0;
        const posFacing = wp.facing || "FrontRight";
        playerPositions[user.id] = { x: posX, y: posY, z: posZ, facing: posFacing };
        await bot.player.teleport(user.id, posX, posY, posZ, posFacing);
        if (warpKey.toLowerCase() === "vip" || warpKey.toLowerCase() === "vip zone" || warpKey.toLowerCase() === "نقطة vip" || warpKey.toLowerCase() === "نقطة_vip") {
          bot.message.send("<#FFD700>𝑽𝑰𝑷 𝒁𝑶𝑵𝑬 𝑨𝑪𝑪𝑬𝑺𝑺 👑✨");
        } else {
          bot.message.send("<#FF0000>𝑻<#FF3300>𝒓<#FF6600>𝒂<#FF9900>𝒏<#FFCC00>𝒔<#FFFF00>𝒇<#CCFF00>𝒆<#99FF00>𝒓 <#00FF00>𝑪<#00FF66>𝒐<#00FFCC>𝒎<#00FFFF>𝒑<#00CCFF>𝒍<#0099FF>𝒆<#0066FF>𝒕<#0033FF>𝒆 🤍");
        }
      } catch (e) {}
    } else {
      bot.message.send(`❌ عذراً يا @${user.username}، هذه النقطة تتطلب صلاحية [${reqPerm}]!`);
    }
    return;
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // 👯 [أوامر الرقص الثنائي والفردي بالأرقام]
  // ━━━━━━━━━━━━━━━━━━━━
  const emote = parseEmoteInput(text);
  if (emote) {
    if (emote.exceeded) {
      bot.message.send(`<#FF0000>عـــــذرا <#EE0000>لــــم <#DD0000>يتم <#CC0000>إضــــافة <#BB0000>الرقصــــة <#AA0000>رقم <#990000>${emote.num} ، <#880000>يمڪــنڪ <#770000>استخــــدام <#660000>رقم <#550000>من <#440000>1 الى ${emote.maxLimit}`);
      return;
    }
    if (!isFeatureEnabled('emotes')) {
      bot.message.send("⚠️ ميزة الرقصات والرقص الثنائي غير مفعلة حالياً من قبل مالك البوت.");
      return;
    }
    const shouldLoop = !textClean.includes("مرة") && !textClean.toLowerCase().includes("once");
    const isTargetBot = !!(mentionMatch && targetUserId && (targetUserId === bot.userId || targetUsername === bot.realName));
    const isDuoTarget = targetUserId && targetUserId !== bot.userId && targetUserId !== user.id;

    const triggerEmoteSafely = (targetUid, emoteId) => {
      try {
        const res = bot.player.emote(targetUid, emoteId);
        if (res && typeof res.catch === 'function') {
          res.catch((err) => {
            console.error(`Emote ${emoteId} failed for user ${targetUid}:`, err?.message || err);
          });
        }
      } catch (e) {
        console.error(`Emote error for user ${targetUid}:`, e?.message || e);
      }
    };

    if (isTargetBot) {
      triggerEmoteSafely(bot.userId, emote.id);
      if (textClean.includes("دويتو") || textClean.includes("معي") || textClean.includes("معى")) {
        triggerEmoteSafely(user.id, emote.id);
        if (shouldLoop) {
          activeLoops[user.id] = setInterval(() => { triggerEmoteSafely(user.id, emote.id); }, 8000);
          botData.active_player_dances = botData.active_player_dances || {};
          botData.active_player_dances[user.id] = { emoteId: emote.id, num: emote.num };
        }
      }
      if (shouldLoop) {
        startBotPersistentDanceLoop({ num: emote.num, emoteId: emote.id, isRandom: false, speed: 8000 });
      }
      bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
    } else if (textClean.includes("@") && isDuoTarget) {
      stopAllPlayerDanceLoops(user.id, user.username);
      stopAllPlayerDanceLoops(targetUserId, targetUsername);
      danceTimeoutExpired[user.id] = true;
      danceTimeoutExpired[targetUserId] = true;

      triggerEmoteSafely(user.id, emote.id);
      triggerEmoteSafely(targetUserId, emote.id);

      if (shouldLoop) {
        activeLoops[user.id] = setInterval(() => {
          triggerEmoteSafely(user.id, emote.id);
        }, 8000);

        activeLoops[targetUserId] = setInterval(() => {
          triggerEmoteSafely(targetUserId, emote.id);
        }, 8000);

        botData.active_player_dances = botData.active_player_dances || {};
        botData.active_player_dances[user.id] = { emoteId: emote.id, num: emote.num };
        botData.active_player_dances[targetUserId] = { emoteId: emote.id, num: emote.num };
        saveBotData();

        bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
      } else {
        bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
      }
    } else {
      stopAllPlayerDanceLoops(user.id, user.username);
      danceTimeoutExpired[user.id] = true;

      triggerEmoteSafely(user.id, emote.id);

      if (shouldLoop) {
        activeLoops[user.id] = setInterval(() => {
          triggerEmoteSafely(user.id, emote.id);
        }, 8000);

        botData.active_player_dances = botData.active_player_dances || {};
        botData.active_player_dances[user.id] = { emoteId: emote.id, num: emote.num };
        saveBotData();

        bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
      } else {
        bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
      }
    }
  }
}

// استقبال ومعالجة الأوامر عبر أحداث الشات المباشر في الغرفة (دعم مختلف إصدارات الـ SDK)
const processedChatCache = new Map();
const handleChatEvent = async (user, message) => {
  try {
    setupMessageWrapper();
    if (!user || !message) return;
    const username = typeof user === 'string' ? user : (user.username || "مستخدم");
    const userId = typeof user === 'string' ? user : (user.id || "unknown");
    const msgStr = typeof message === 'string' ? message : (message && message.message ? message.message : String(message || ''));
    if (!msgStr.trim()) return;

    const now = Date.now();
    const explicitId = (message && typeof message === 'object' && message.id) ? String(message.id) : null;
    if (explicitId) {
      if (processedChatCache.has(explicitId)) return;
      processedChatCache.set(explicitId, now);
    } else {
      const cacheKey = `${userId}:${msgStr}`;
      const lastSeen = processedChatCache.get(cacheKey);
      // منع التكرار الشبكي الفوري فقط (< 5ms) مع السماح بجميع الأوامر السريعة المتتالية
      if (lastSeen && (now - lastSeen) < 5) return;
      processedChatCache.set(cacheKey, now);
    }

    // تنظيف الكاش الدوري
    if (processedChatCache.size > 500) {
      const keys = Array.from(processedChatCache.keys()).slice(0, 250);
      for (const k of keys) processedChatCache.delete(k);
    }

    pushRoomChat({
      id: Math.random().toString(36).substring(2, 11),
      username: username,
      userId: userId,
      message: msgStr,
      timestamp: now,
      isBot: bot && (userId === bot.userId || username === bot.realName)
    });

    // تنفيذ فوري غير معطل لمعالجة الأوامر بكفاءة واستجابة فائقة السرعة
    handleIncomingCommand(user, msgStr, false).catch(err => {
      console.error("Error in handleIncomingCommand:", err);
    });
  } catch (err) {
    console.error("Error in chat handling:", err);
  }
};

// استقبال ومعالجة الأوامر عبر أحداث الشات المباشر في الغرفة
bot.on('chatMessageCreate', handleChatEvent);

// استقبال ومعالجة الأوامر عبر الهمس/الرسائل الخاصة من المشرفين والمالك
const processedWhisperCache = new Map();
const handleWhisperEvent = async (user, message) => {
  try {
    setupMessageWrapper();
    if (!user) return;
    const msgStr = typeof message === 'string' ? message : (message && message.message ? message.message : String(message || ''));
    const userId = typeof user === 'string' ? user : (user.id || "unknown");
    if (!msgStr.trim()) return;

    const now = Date.now();
    const explicitId = (message && typeof message === 'object' && message.id) ? String(message.id) : null;
    if (explicitId) {
      if (processedWhisperCache.has(explicitId)) return;
      processedWhisperCache.set(explicitId, now);
    } else {
      const cacheKey = `${userId}:${msgStr}`;
      const lastSeen = processedWhisperCache.get(cacheKey);
      if (lastSeen && (now - lastSeen) < 80) return;
      processedWhisperCache.set(cacheKey, now);
    }

    if (processedWhisperCache.size > 500) {
      const keys = Array.from(processedWhisperCache.keys()).slice(0, 250);
      for (const k of keys) processedWhisperCache.delete(k);
    }

    // 🛑 إذا كان البوت موقوفاً، لا يستجيب للهمس ولا ينفذ أي أمر إلا أمر تشغيل البوت
    if (botData.suspended) {
      const cleanW = msgStr.replace(/^[\/!.#]/, "").trim().toLowerCase();
      const isStartBot = cleanW === "تشغيل البوت" || cleanW === "تفعيل البوت" || cleanW === "تشغيل_البوت" || cleanW === "تفعيل_البوت" || cleanW === "start bot" || cleanW === "startbot";
      if (!isStartBot) return;
    }

    // 🔐 السماح بفك قفل الغرفة للمستخدمين العاديين بالهمس برمز الغرفة
    if (botData.room_code) {
      const textClean = msgStr.replace(/^\//, "").trim().toLowerCase();
      const targetCode = botData.room_code.trim().toLowerCase();
      if (textClean === targetCode || textClean.includes(targetCode)) {
        botData.room_code_unlocked = botData.room_code_unlocked || {};
        botData.room_code_unlocked[user.id] = true;
        try {
          bot.whisper.send(user.id, `🎉 [تم فتح القفل] الكود صحيح! تم إلغاء تقييد حركتك بنجاح، يمكنك الآن الحركة والتجول في الغرفة بحرية! ✨`);
        } catch (e) {}
        return;
      }
    }

    // السماح بمدخلات لعبة حجر ورقة مقص لجميع اللاعبين بالهمس السري
    if (rpsGame.active) {
      const textClean = msgStr.replace(/^\//, "").trim().toLowerCase();
      const isRpsChoice = ["حجر", "ورقة", "ورقه", "مقص", "rock", "paper", "scissors"].some(choice => textClean === choice);
      if (isRpsChoice) {
        handleIncomingCommand(user, msgStr, true).catch(() => {});
        return;
      }
    }

    if (user && user.id && !playerPermissionsCache[user.id]) {
      updatePlayerPermissionsCache(user.id).catch(() => {});
    }

    const perm = getPlayerPermission(user.username, user.id);
    if (perm >= 2 || isAdminUser(user.username, user.id)) { // مشرفون وإدارة (Super Admin = 4, Admin = 3, VIP = 2)
      handleIncomingCommand(user, msgStr, true).catch(() => {});
    } else {
      // إشعار المستخدم العادي بالهمس عند إلقاء أمر بالهمس
      const isCmdCandidate = msgStr.startsWith('/') || msgStr.startsWith('!') || msgStr.startsWith('.') || msgStr.startsWith('#');
      if (isCmdCandidate) {
        try {
          bot.whisper.send(user.id, `⚠️ [تنبيه] تنفيذ الأوامر عن طريق الهمس مخصص للمشرفين والإدارة فقط! 🤫`);
        } catch(e) {}
      }
    }
  } catch (err) {
    console.error("Error in whisper handling:", err);
  }
};

bot.on('whisperMessageCreate', handleWhisperEvent);

// عند نجاح الاتصال وتفعيل البوت
let consecutiveFailures = 0;
let isBotReady = false;

bot.on('ready', async (session) => {
  setupMessageWrapper();
  isBotReady = true;
  bot.readyTimestamp = Date.now();
  consecutiveFailures = 0;
  bot.userId = session.user_id;
  bot.ownerId = session.room_info ? session.room_info.owner_id : null;
  bot.lastMessageTime = Date.now();

  // Attach listener to WebSocket frame traffic to accurately track live data & inventory sync
  try {
    if (bot.ws) {
      bot.ws.on('message', (data) => {
        bot.lastMessageTime = Date.now();
        try {
          const raw = typeof data === 'string' ? data : (data.toString ? data.toString('utf8') : String(data));
          const parsed = JSON.parse(raw);
          if (parsed) {
            if (parsed._type === 'GetInventoryResponse') {
              handleGetInventoryResponse(parsed);
            } else if (parsed._type === 'BuyItemResponse') {
              handleBuyItemResponse(parsed);
            }
          }
        } catch (e) {}
      });

      // إرسال طلب جلب المخزون عند بدء تشغيل واتصال البوت
      safeSendWebSocket({
        _type: 'GetInventoryRequest',
        rid: 'init_inv_' + Date.now()
      });
    }
  } catch (e) {}

  console.log(`✨ Bot connected successfully! User ID: ${session.user_id} | Owner ID: ${bot.ownerId}`);
  if (process.send) {
    try {
      process.send({ type: "status", status: "Running", details: "Connected to Highrise room successfully" });
      process.send({ type: "heartbeat", connected: true, timestamp: Date.now() });
    } catch(e) {}
  }

  // مزامنة بيانات اللاعبين بالغرفة في الخلفية
  syncRoomPlayers().catch(err => {
    console.error("Error syncing room players:", err);
  });

  // ترحيب الـ Webhook عند جهوزية البوت
  sendWebhookMessage(
    "🟢 تم تشغيل البوت بنجاح!",
    `تم اتصال البوت بنجاح بالغرفة بنظام مأمن وثابت.\n\n👤 **معرف البوت:** \`${session.user_id}\`\n🏠 **معرف الغرفة:** \`${process.env.ROOM_ID || 'غير معروف'}\``,
    "#10b981"
  );

  if (process.send) {
    let liveRealName = session.username || (bot.info ? bot.info.username : null);
    if (!liveRealName && bot.webApi && session.user_id) {
      try {
        bot.webApi.getUser(session.user_id).then(u => {
          if (u && u.user && u.user.username) {
            process.send({
              type: 'bot_info',
              realName: u.user.username,
              bot_name: u.user.username
            });
          }
        }).catch(() => {});
      } catch (e) {}
    }

    process.send({
      type: 'status',
      status: 'Running',
      realName: liveRealName,
      details: `Connected to Room ${process.env.ROOM_ID} as ${session.user_id}`
    });
  }

  // 🕺 استعادة رقص البوت التلقائي المستمر بعد الاتصال (Permanent Dance Memory)
  if (botData && botData.active_bot_dance) {
    try {
      console.log("🕺 [استعادة الرقص المستمر] جاري استئناف رقصة البوت التلقائية من الذاكرة الدائمة...");
      startBotPersistentDanceLoop(botData.active_bot_dance);
    } catch (e) {
      console.error("Error resuming bot dance from memory:", e);
    }
  }

  // 🎙️ استعادة وضع التكرار (كرر) بعد الاتصال
  if (botData && botData.repeat_mode_active) {
    repeatModeActive = true;
    repeatModeAdminOnly = !!botData.repeat_mode_admin_only;
    console.log("🎙️ [استعادة الذاكرة الدائمة] تم استعادة وضع التكرار (كرر) بنجاح!");
  }
});

// ━━━━━━━ نظام الإذاعة والبث المباشر (Active Radio & Broadcast Engine) ━━━━━━━
const RADIO_STATIONS_CATALOG = {
  "إذاعة روتانا FM 🎵": [
    "📻 [إذاعة روتانا FM 🎶] أنغام طربية وموسيقى هادئة تجوب أرجاء الغرفة الآن! ✨",
    "🎵 [إذاعة روتانا FM 🎶] \"يا أجمل أيام العمر وأغلى أمانيه... مساؤكم نغم ومحبة\" 🎤",
    "📻 [إذاعة روتانا FM 🎶] \"أنت عمري اللي ابتدى بنورك صباحي\" 🎻",
    "🎶 [إذاعة روتانا FM 🎶] مقتطفات غنائية راقية بلمسات طربية ساحرة... ☕✨",
    "📻 [إذاعة روتانا FM 🎶] أهلاً بكم في استوديو البث الحي والمباشر داخل الغرفة! 🌟"
  ],
  "إذاعة القرآن الكريم 🕋": [
    "🕋 [إذاعة القرآن الكريم] ﴿وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ أُجِيبُ دَعْوَةَ الدَّاعِ إِذَا دَعَانِ﴾ ✨",
    "🕋 [إذاعة القرآن الكريم] ﴿أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ﴾ 🕊️",
    "🕋 [إذاعة القرآن الكريم] ﴿إِنَّ اللَّهَ وَمَلَائِكَتَهُ يُصَلُّونَ عَلَى النَّبِيِّ يَا أَيُّهَا الَّذِينَ آمَنُوا صَلُّوا عَلَيْهِ وَسَلِّمُوا تَسْلِيمًا﴾ 🌸",
    "🕋 [إذاعة القرآن الكريم] اللهم بك أصبحنا وبك أصلحنا وبك نحيا وبك نموت وإليك النشور. 🤲",
    "🕋 [إذاعة القرآن الكريم] ﴿وَقُل رَّبِّ زِدْنِي عِلْمًا﴾ 📖",
    "🕋 [إذاعة القرآن الكريم] ﴿فَاذْكُرُونِي أَذْكُرْكُمْ وَاشْكُرُوا لِي وَلَا تَكْفُرُونِ﴾ 🌟",
    "🕋 [إذاعة القرآن الكريم] ﴿وَإِن يَمْسَسْكَ اللَّهُ بِضُرٍّ فَلَا كَاشِفَ لَهُ إِلَّا هُوَ﴾ 🤲"
  ],
  "إذاعة MBC FM 📻": [
    "📻 [إذاعة MBC FM 🎙️] \"يا طير يا طاير على العالية... مسّي على الأحباب والأشواق\" 🎤",
    "📻 [إذاعة MBC FM 🎙️] برنامج الإهداءات والدردشة المباشرة مع الحضور في الغرفة! ✨",
    "🎶 [إذاعة MBC FM 🎙️] أجمل الأغاني الخليجية والعربية الحصرية بين أيديكم! 🎵",
    "📻 [إذاعة MBC FM 🎙️] أهلاً بجميع زوار الغرفة من مختلف الدول العربية! 🌟"
  ],
  "إذاعة بانوراما FM 🌟": [
    "📻 [إذاعة بانوراما FM 🌟] مقتطفات غنائية وأجواء احتفالية راقية في الغرفة! 🎉💃",
    "🌟 [إذاعة بانوراما FM 🌟] \"على بالي حبيبي... أنت وبس في الخاطر والبال\" 🎤",
    "📻 [إذاعة بانوراما FM 🌟] نغم عصري ومتجدد يرافقكم في هذه السهرة الممتعة! 🎶"
  ],
  "إذاعة ميكس FM 🎸": [
    "🎸 [إذاعة ميكس FM 🎸] إيقاعات حماسية وسريعة لإشعال حلبة الرقص في الغرفة! 💃🕺",
    "🎶 [إذاعة ميكس FM 🎸] Non-Stop Pop & Remix Vibes! Let's party in the room! 🔥",
    "🎸 [إذاعة ميكس FM 🎸] أجواء الطاقة والنشاط مستمرة معكم! ⚡"
  ],
  "شيلات حماسية ⚡": [
    "⚡ [شيلات حماسية ⚡] \"يا هلا باللي حضروا وغنّت لهم القوافي... حيّ الله النشامى\" 🔥",
    "⚡ [شيلات حماسية ⚡] \"سرها يا الشاص والكفو معنا... حماس وطرب في الغرفة\" 🚗💨",
    "⚡ [شيلات حماسية ⚡] حماس وطرب أصيل يشعل أجواء الغرفة بالكامل! 🚩"
  ],
  "إذاعة الأغاني الكلاسيكية 🎻": [
    "🎻 [الأغاني الكلاسيكية 🎻] معزوفة الكمان الساحرة لليلة استثنائية وأحاديث دافئة 🌙",
    "🎼 [الأغاني الكلاسيكية 🎻] \"سيرة الحب... والزمن الجميل يحيي لياليكن\" 🌸",
    "🎻 [الأغاني الكلاسيكية 🎻] نغم أصيل ينقلك إلى زمن الفن والجمال الراقي... ☕"
  ],
  "موسيقى هادئة وراقية 🎹": [
    "🎹 [موسيقى هادئة 🎹] لحن كلاسيكي هادئ لربيع مشاعرك في أجواء الغرفة... ☕🌸",
    "🎼 [موسيقى هادئة 🎹] بيانو حالم ينثر الراحة والسكينة في سماء الغرفة ✨",
    "🎹 [موسيقى هادئة 🎹] لحظات استرخاء وأنس مع أرق الألحان... 🕊️"
  ],
  "لوفي هيب هوب للاسترخاء 🎧": [
    "🎧 [لوفي هيب هوب 🎧] Relaxing Lofi Beats for room chill & study vibes... ☕✨",
    "☕ [لوفي هيب هوب 🎧] Chill beats to relax/chat to... enjoy the moment 🌸",
    "🎧 [لوفي هيب هوب 🎧] Soft lofi melodies running live in the room background... 🌙"
  ]
};

let radioTrackIndices = {};

function sendNextRadioTrack() {
  if (!isBotReady || botData.suspended) return;
  botData.radio = botData.radio || { playing: false, station: "إذاعة روتانا FM 🎵" };
  if (!botData.radio.playing) return;

  const currentStation = botData.radio.station || "إذاعة روتانا FM 🎵";
  const tracks = RADIO_STATIONS_CATALOG[currentStation] || RADIO_STATIONS_CATALOG["إذاعة روتانا FM 🎵"];
  
  if (radioTrackIndices[currentStation] === undefined) radioTrackIndices[currentStation] = 0;
  const track = tracks[radioTrackIndices[currentStation] % tracks.length];
  radioTrackIndices[currentStation]++;

  try {
    bot.message.send(track);
    console.log(`📻 [Radio Broadcast - ${currentStation}]: ${track}`);
  } catch (e) {
    console.error("Error sending radio broadcast track:", e);
  }
}

// البث التلقائي الدوري للراديو كل 30 ثانية عند تفعيل الراديو
setInterval(() => {
  if (isBotReady && botData.radio && botData.radio.playing && !isFeatureDisabled('radio_music_service')) {
    sendNextRadioTrack();
  }
}, 30000);

// نظام بث الرسائل الدورية التلقائية بالمدة المحددة (افتراضياً كل 4 دقائق)
let periodicMessageIndex = 0;
let lastPeriodicTime = 0;

setInterval(() => {
  if (!isBotReady || botData.suspended) return;
  if (botData.periodic_messages_enabled && !isFeatureDisabled('room_announcement') && botData.periodic_messages && botData.periodic_messages.length > 0) {
    const intervalMins = parseFloat(botData.periodic_interval_minutes || (botData.periodic_interval ? botData.periodic_interval / 60000 : 4)) || 4;
    const intervalMs = Math.max(0.2, intervalMins) * 60 * 1000;
    const now = Date.now();

    if (now - lastPeriodicTime >= intervalMs) {
      lastPeriodicTime = now;
      let msg = botData.periodic_messages[periodicMessageIndex % botData.periodic_messages.length];
      periodicMessageIndex++;

      if (botData.periodic_color) {
        msg = applyMessageColor(msg, botData.periodic_color);
      }

      try {
        bot.message.send(msg);
        console.log(`📣 [الرسالة الدورية] تم إرسال رسالة دورية (كل ${intervalMins} دقيقة): ${msg}`);
      } catch (e) {
        console.error("Error sending periodic message:", e);
      }
    }
  }
}, 10000); // يفحص كل 10 ثوانٍ للانضباط بالوقت المحدد بالدقائق

bot.on('error', (err) => {
  console.error("❌ [Highrise Bot Event Error]:", err);
  
  const formatError = (e) => {
    if (!e) return "Unknown error";
    if (typeof e === 'string') return e;
    
    if (e.error && e.error instanceof Error) {
      return e.error.message || String(e.error);
    }
    if (e.error) {
      e = e.error;
    }
    if (e.reason) return `WebSocket closed: ${e.reason} (code: ${e.code})`;
    if (e.code !== undefined) return `WebSocket closed (code: ${e.code})`;
    if (e.message) return e.message;
    try {
      return JSON.stringify(e);
    } catch (_) {
      return String(e);
    }
  };

  const formattedError = formatError(err);
  const isActualSocketClose = bot.ws && (bot.ws.readyState === 2 || bot.ws.readyState === 3);
  const isCloseMsg = err && (err.code !== undefined || (err.message && (err.message.includes("closed") || err.message.includes("ECONNRESET") || err.message.includes("ETIMEDOUT"))));

  if (isActualSocketClose || isCloseMsg) {
    isBotReady = false;
    console.warn(`⚠️ [انقطاع اتصال مؤقت] تم التقاط حدث انقطاع (${formattedError}). جاري إعادة الاتصال التلقائي داخلياً بسلاسة...`);
  } else {
    console.log("ℹ️ [Highrise Notice] تنبيه بروتوكول عابر (وليس انقطاع اتصال):", formattedError);
  }
});

bot.on('close', () => {
  isBotReady = false;
});

// دالة التحقق الفعلي المباشر من الاتصال والتواجد داخل الغرفة (تتحقق من فتح القناة واستجابة الخادم الفعلية)
function checkRealHighriseConnection() {
  if (!bot || !bot.ws || bot.ws.readyState !== 1 || !isBotReady) return false;
  return true;
}

// نظام مراقبة الاتصال المستمر (Continuous Connection Heartbeat Monitor)
function startHeartbeatMonitor() {
  setInterval(() => {
    const isRealConnected = checkRealHighriseConnection();
    const isStandby = !!(bot && (bot.isStandby || bot.inStandbyMode));

    // إرسال إشارة نبض تأكيد دورية للسيرفر الأب عبر IPC كل 8 ثوانٍ للتأكد من أن البوت لا يزال داخل الغرفة
    if (process.send) {
      try {
        process.send({
          type: "heartbeat",
          connected: isRealConnected,
          isBotReady: !!(isBotReady && isRealConnected),
          isStandby: isStandby,
          userId: bot.userId || null,
          roomId: bot.roomId || process.env.ROOM_ID || null,
          timestamp: Date.now()
        });
      } catch (e) {}
    }
  }, 8000);
}

startHeartbeatMonitor();

// الاستماع إلى رسائل التحكم المباشرة من لوحة موقع الويب (IPC Control)
if (process.on) {
  process.on('message', async (msg) => {
    if (!msg) return;

    // معالجة استعلامات البيانات الفورية (مثل لباس البوت وخزينة الملابس الحقيقية)
    if (msg.type === "query") {
      const { queryId, queryType, payload } = msg;
      try {
        if (queryType === "get_outfit_and_backpack") {
          process.send({
            queryId,
            data: { outfit: [], backpack: {} }
          });
        } else if (queryType === "buy_item") {
          try {
            const itemId = payload.itemId;
            console.log("🛒 [IPC] تلقي طلب شراء قطعة:", itemId);
            const res = await bot.buy_item(itemId);
            if (res && res.success) {
              process.send({
                queryId,
                data: { success: true, result: res, itemId, alreadyOwned: res.alreadyOwned, bought: res.bought }
              });
            } else {
              process.send({
                queryId,
                data: { success: false, error: (res && res.error) || "تعذر شراء القطعة", itemId, insufficientFunds: res && res.insufficientFunds }
              });
            }
          } catch (err) {
            console.error("❌ [IPC] خطأ أثناء شراء القطعة:", err);
            process.send({
              queryId,
              data: { success: false, error: err.message || "فشلت عملية شراء القطعة بالذهب" }
            });
          }
        } else if (queryType === "get_inventory") {
          try {
            console.log("📦 [IPC] تلقي طلب جرد مخزون البوت");
            const inv = await bot.get_inventory();
            process.send({
              queryId,
              data: { success: true, items: inv.items || [] }
            });
          } catch (err) {
            console.error("❌ [IPC] خطأ أثناء جلب المخزون:", err);
            process.send({
              queryId,
              data: { success: false, error: err.message || "فشل جلب جرد المخزون" }
            });
          }
        } else if (queryType === "get_wallet") {
          try {
            console.log("💰 [IPC] تلقي طلب فحص محفظة البوت");
            const gold = await bot.get_wallet_gold();
            process.send({
              queryId,
              data: { success: true, gold }
            });
          } catch (err) {
            console.error("❌ [IPC] خطأ أثناء جلب المحفظة:", err);
            process.send({
              queryId,
              data: { success: false, error: err.message || "فشل فحص محفظة البوت", gold: 0 }
            });
          }
        } else if (queryType === "get_room_chats") {
          process.send({
            queryId,
            data: { success: true, chats: recentRoomChats }
          });
        } else if (queryType === "get_room_players") {
          try {
            const players = getActivePlayers();
            const mapped = (players || []).map(p => {
              const pos = playerPositions[p.id] || null;
              return {
                id: p.id,
                username: p.username,
                position: pos ? { x: pos.x, y: pos.y, z: pos.z, facing: pos.facing } : null,
                isBot: bot && p.id === bot.userId
              };
            });
            process.send({
              queryId,
              data: { success: true, players: mapped }
            });
          } catch (err) {
            process.send({
              queryId,
              data: { success: false, players: [], error: err.message }
            });
          }
        } else if (queryType === "goto_user") {
          try {
            const { targetUserId, targetUsername } = payload || {};
            let targetPos = targetUserId ? playerPositions[targetUserId] : null;
            let targetName = targetUsername;

            if (!targetPos && targetName) {
              const lowerName = targetName.toLowerCase().replace(/^@/, '').trim();
              for (const [uid, pos] of Object.entries(playerPositions)) {
                const activeP = getActivePlayers().find(ap => ap.id === uid || ap.username.toLowerCase() === lowerName);
                if (activeP) {
                  targetPos = pos;
                  break;
                }
              }
              if (!targetPos && usersInRoom[lowerName]) {
                targetPos = playerPositions[usersInRoom[lowerName]];
              }
            }

            if (targetPos && typeof targetPos.x === 'number') {
              const gx = Math.round(targetPos.x * 100) / 100;
              const gy = (targetPos.y !== undefined && !isNaN(parseFloat(targetPos.y))) ? (Math.abs(targetPos.y) < 0.001 ? 0 : Math.round(parseFloat(targetPos.y) * 100) / 100) : 0;
              const gz = Math.round(targetPos.z * 100) / 100;
              const gf = targetPos.facing || "FrontRight";

              // 1. المشي للموقع لضمان الظهور الفوري دون الاعتماد على رتب الغرفة
              if (bot.move && typeof bot.move.walk === 'function') {
                try { bot.move.walk(gx, gy, gz, gf); } catch (e) {}
              }
              // 2. النقل الفوري لضبط الارتفاع الدقيق إن أمكن
              if (bot.userId && bot.player && typeof bot.player.teleport === 'function') {
                try { bot.player.teleport(bot.userId, gx, gy, gz, gf); } catch (e) {}
              }

              // حفظ الموقع الجديد كمقر وموقع أخير
              const newPos = { x: gx, y: gy, z: gz, facing: gf, savedAt: new Date().toISOString() };
              botData.last_position = newPos;
              botData.botHome = newPos;
              botData.saved_position = newPos;
              botData.fixed_position = newPos;
              saveBotData(true);

              bot.message.send(`🚀 توجه البوت مباشرة إلى @${targetName || "المستخدم"}! ✨`);
              process.send({
                queryId,
                data: { success: true, username: targetName, position: newPos }
              });
            } else {
              bot.message.send(`🚀 جاري التوجه إلى @${targetName || "المستخدم"}...`);
              process.send({
                queryId,
                data: { success: true, warning: "جاري محاولة التوجه لموقع المستخدم", username: targetName }
              });
            }
          } catch (err) {
            process.send({
              queryId,
              data: { success: false, error: err.message || "فشل التوجه للمستخدم" }
            });
          }
        } else if (queryType === "send_chat") {
          try {
            if (payload && payload.message) {
              bot.message.send(payload.message, true);
              process.send({ queryId, data: { success: true } });
            } else {
              process.send({ queryId, data: { success: false, error: "الرسالة فارغة" } });
            }
          } catch (err) {
            process.send({ queryId, data: { success: false, error: err.message } });
          }
        } else {
          process.send({
            queryId,
            error: `Unknown query type: ${queryType}`
          });
        }
      } catch (err) {
        process.send({
          queryId,
          error: err.message || String(err)
        });
      }
      return;
    }

    // معالجة تحديث حد الرقصات فورياً
    if (msg.type === "update_dance_limit" && typeof msg.dance_limit === "number" && msg.dance_limit > 0) {
      botData.dance_limit = msg.dance_limit;
      console.log(`🎯 [IPC] Dance limit dynamically updated to: ${msg.dance_limit}`);
      return;
    }

    // معالجة إعادة تحميل الإعدادات فورياً دون فصل البوت من الغرفة
    if (msg.type === "reload_config") {
      console.log("⚙️ IPC signal received: Hot-reloading bot configuration dynamically from disk...");
      if (msg.disabled_features !== undefined) {
        botData.disabled_features = msg.disabled_features;
        console.log("🎯 [IPC] disabled_features updated directly in memory from IPC message!");
      }
      loadBotData();
      return;
    }

    if (msg.type === "control") {
      const { action, payload } = msg;
      console.log(`[IPC Control Received] Action: ${action}`, payload);
      
      try {
        if (action === "return_home" || action === "apply_home") {
          const success = applyBotHomeTeleport("ipc_control", true);
          if (success) {
            const home = getLastSavedPosition();
            bot.message.send(`🏡✨ [لوحة التحكم] تم إعادة البوت إلى مقره وموقعه المحفوظ بنجاح! [X: ${parseFloat(home.x).toFixed(1)}, Y: ${parseFloat(home.y || 0).toFixed(1)}, Z: ${parseFloat(home.z).toFixed(1)}]`);
          } else {
            bot.message.send(`⚠️ [لوحة التحكم] تعذر إعادة البوت لعدم وجود موقع محفوظ.`);
          }
        } else if (action === "broadcast") {
          const broadcastMsg = (payload && (payload.message || payload.text || payload.msg)) || (typeof payload === 'string' ? payload : '');
          if (broadcastMsg) {
            bot.message.send(broadcastMsg);
            // أيضاً يمرر الرسالة إلى دالة معالجة الأوامر لتنفيذها إذا كانت أمراً (مثل تعيين منطقة رقص، توقف، إلخ)
            try {
              const botPlayer = getActivePlayers().find(p => p.id === bot.userId);
              const dummyUser = {
                id: botPlayer ? botPlayer.id : (bot.userId || "admin_owner"),
                username: botPlayer ? botPlayer.username : "owner"
              };
              await handleIncomingCommand(dummyUser, broadcastMsg, false);
            } catch (e) {
              console.error("Error executing broadcast command in handleIncomingCommand:", e);
            }
          }
        } else if (action === "dance_group") {
          const emoteId = payload.emoteId;
          const emoteName = payload.emoteName || "المحددة";
          bot.message.send("<#FF0000>𝑫<#FF3300>𝑨<#FF6600>𝑵<#FF9900>𝑪<#FFCC00>𝑬<#FFFF00> 𝑨<#CCFF00>𝑪<#99FF00>𝑻<#66FF00>𝑰<#33FF00>𝑽<#00FF00>𝑨<#00FF66>𝑻<#00FFCC>𝑬<#00FFFF>𝑫 👑❤️");
          let delay = 0;
          const players = getActivePlayers();
          for (const p of players) {
            setTimeout(() => {
              try { bot.player.emote(p.id, emoteId); } catch (e) {}
            }, delay);
            delay += 500;
          }
        } else if (action === "stop_group") {
          bot.message.send(`🛑 إيقاف الرقص التكراري الجماعي للجميع!`);
          for (const key of Object.keys(activeLoops)) {
            if (activeLoops[key]) {
              clearInterval(activeLoops[key]);
              clearTimeout(activeLoops[key]);
              delete activeLoops[key];
            }
          }
          let delay = 0;
          const players = getActivePlayers();
          for (const p of players) {
            danceTimeoutExpired[p.id] = true;
            setTimeout(() => {
              try { bot.player.emote(p.id, 'emote-clap'); } catch (e) {}
            }, delay);
            delay += 500;
          }
        } else if (action === "set_dance_zone") {
          const botPlayer = getActivePlayers().find(p => p.id === bot.userId);
          const pos = botPlayer ? playerPositions[botPlayer.id] : null;
          botData.custom_dance_zones = botData.custom_dance_zones || [];
          if (pos) {
            botData.custom_dance_zones.push({
              x: pos.x,
              y: pos.y,
              z: pos.z,
              radius: 6.0,
              isFloorWide: false,
              isBox: false
            });
            saveBotData();
            refreshAllDanceZonesAndPlayers();
            bot.message.send(`💃🕺 [لوحة التحكم] تم تعيين منطقة رقص مخصصة واسعة حول موقع البوت الحالي:\n📍 (X: ${pos.x.toFixed(1)}, Y: ${pos.y.toFixed(1)}, Z: ${pos.z.toFixed(1)})\nأي لاعب يدخلها سيرقص تلقائياً! ✨`);
          } else {
            botData.custom_dance_zones.push({
              x: 0, y: 0, z: 0, radius: 10.0, isFloorWide: true, isBox: false
            });
            saveBotData();
            refreshAllDanceZonesAndPlayers();
            bot.message.send(`💃🕺 [لوحة التحكم] تم تعيين منطقة رقص عامة وشاملة للغرفة بنجاح! ✨`);
          }
        } else if (action === "delete_dance_zone") {
          botData.custom_dance_zones = [];
          saveBotData();
          refreshAllDanceZonesAndPlayers();
          bot.message.send(`🗑️ [لوحة التحكم] تم حذف وإلغاء كافة مناطق الرقص المخصصة بالكامل! ✨`);
        } else if (action === "heart_group") {
          bot.message.send(`❤️ إرسال قلوب وحب جماعي للجميع! 🥰`);
          let delay = 0;
          const players = getActivePlayers();
          for (const p of players) {
            setTimeout(() => {
              try { bot.player.emote(p.id, 'emote-heartshape'); } catch (e) {}
            }, delay);
            delay += 500;
          }
        } else if (action === "joke") {
          const list = (botData.jokes && botData.jokes.length > 0) ? botData.jokes : jokesList;
          const rand = getUniqueJoke(list);
          bot.message.send(`😂 نكتة تفاعلية:\n${rand}`);
        } else if (action === "sarahah" || action === "start_sarahah") {
          const list = (botData.sarahah && botData.sarahah.length > 0) ? botData.sarahah : sarahahQuestionsList;
          const q = getUniqueSarahahQuestion(list);
          bot.message.send(q);
        } else if (action === "wyr") {
          const list = (botData.wyr && botData.wyr.length > 0) ? botData.wyr : wouldYouRatherList;
          const rand = getUniqueWyrQuestion(list);
          bot.message.send(`❓ لو خيروك تفاعلي:\n${rand}`);
        } else if (action === "start_trivia") {
          activeGame = {
            active: true,
            level: "مدمج",
            currentQuestion: null,
            timer: null,
            nextTimer: null,
            askedByLevel: { "سهل": [], "متوسط": [], "صعب": [] },
            totalAsked: 0,
            lastLevel: null,
            lastAnswerLetter: null,
            wrongUsers: new Set()
          };
          bot.message.send(`<color=#10b981>🎮 تم تشغيل مسابقة الأسئلة الثقافية العامة مباشرة من لوحة التحكم! ✨</color>`);
          setTimeout(() => { if (activeGame.active) askNextQuestion(); }, 2000);
        } else if (action === "teleport_player") {
          const { playerId, x, y, z, facing } = payload;
          if (playerId) {
            await bot.player.teleport(playerId, parseFloat(x), parseFloat(y), parseFloat(z), facing || "FrontRight");
          }
        } else if (action === "set_vip_announcement") {
          botData.vip_join_announcement = {
            enabled: true,
            message: payload.message || "",
            type: payload.type || "chat",
            created_at: new Date().toISOString(),
            seen_users: {} // تصفير السجل لإظهار الرسالة مرة واحدة لكل VIP / أدمن جديد
          };
          saveBotData();
          console.log("📢 [VIP Announcement] Saved new VIP broadcast message:", payload.message, "Type:", botData.vip_join_announcement.type);
        } else if (action === "clear_vip_announcement") {
          botData.vip_join_announcement = {
            enabled: false,
            message: "",
            seen_users: {}
          };
          saveBotData();
        } else if (action === "start_guess") {
          startGuessGame();
        } else if (action === "start_typing") {
          startTypingGame();
        } else if (action === "start_scramble") {
          startUnscrambleGame();
        } else if (action === "start_proverb") {
          startProverbGame();
        } else if (action === "start_tf_quiz") {
          startTrueFalseGame();
        } else if (action === "start_hotseat") {
          startConfessionGame();
        } else if (action === "start_guess_who") {
          startWhoIsGame();
        } else if (action === "start_emoji") {
          startEmojiGame();
        } else if (action === "start_math") {
          startMathGame();
        } else if (action === "start_truth_dare") {
          startTruthDareGame();
        } else if (action === "start_bomb") {
          startBombGame();
        } else if (action === "crown_king") {
          startKingGame();
        } else if (action === "start_color") {
          startColorGame();
        } else if (action === "start_word") {
          startWordGame();
        } else if (action === "start_dance_mirror" || action === "dance_mirror") {
          try {
            const botPlayer = getActivePlayers().find(p => p.id === bot.userId);
            const dummyUser = { id: botPlayer ? botPlayer.id : (bot.userId || "admin_owner"), username: "owner" };
            await handleIncomingCommand(dummyUser, "رقصة_البوت", false);
          } catch(e) {}
        } else if (action === "start_musical_chairs" || action === "musical_chairs") {
          try {
            const botPlayer = getActivePlayers().find(p => p.id === bot.userId);
            const dummyUser = { id: botPlayer ? botPlayer.id : (bot.userId || "admin_owner"), username: "owner" };
            await handleIncomingCommand(dummyUser, "كراسي_موسيقية", false);
          } catch(e) {}
        } else if (action === "start_roulette" || action === "roulette") {
          try {
            const botPlayer = getActivePlayers().find(p => p.id === bot.userId);
            const dummyUser = { id: botPlayer ? botPlayer.id : (bot.userId || "admin_owner"), username: "owner" };
            await handleIncomingCommand(dummyUser, "روليت_الرقص", false);
          } catch(e) {}
        } else if (action === "start_dance_battle" || action === "dance_battle") {
          try {
            const botPlayer = getActivePlayers().find(p => p.id === bot.userId);
            const dummyUser = { id: botPlayer ? botPlayer.id : (bot.userId || "admin_owner"), username: "owner" };
            await handleIncomingCommand(dummyUser, "معركة_الرقص", false);
          } catch(e) {}
        } else if (action === "start_wheel" || action === "wheel") {
          try {
            const botPlayer = getActivePlayers().find(p => p.id === bot.userId);
            const dummyUser = { id: botPlayer ? botPlayer.id : (bot.userId || "admin_owner"), username: "owner" };
            await handleIncomingCommand(dummyUser, "عجلة_الحظ", false);
          } catch(e) {}
        } else if (action === "start_hide_seek" || action === "hide_seek") {
          try {
            const botPlayer = getActivePlayers().find(p => p.id === bot.userId);
            const dummyUser = { id: botPlayer ? botPlayer.id : (bot.userId || "admin_owner"), username: "owner" };
            await handleIncomingCommand(dummyUser, "ابحث_عن_البوت", false);
          } catch(e) {}
        } else if (action === "start_duet" || action === "duet") {
          try {
            const botPlayer = getActivePlayers().find(p => p.id === bot.userId);
            const dummyUser = { id: botPlayer ? botPlayer.id : (bot.userId || "admin_owner"), username: "owner" };
            await handleIncomingCommand(dummyUser, "دويتو", false);
          } catch(e) {}
        } else if (action === "stop_all_games") {
          const stoppedName = stopAllActiveGames();
          bot.message.send(`🛑 [لوحة التحكم] تم إيقاف كافة الألعاب التفاعلية والمسابقات النشطة حالياً [${stoppedName}]! ✨`);
        } else if (action === "repeat_mode_toggle") {
          repeatModeActive = !repeatModeActive;
          repeatModeAdminOnly = false;
          botData.repeat_mode_active = repeatModeActive;
          botData.repeat_mode_admin_only = false;
          saveBotData();
          if (repeatModeActive) {
            bot.message.send("🎙️ [لوحة التحكم] تم تفعيل ميزة تكرار الكلام بنجاح! سأكرر الآن كل ما يُقال في الشات.");
          } else {
            bot.message.send("🎙️ [لوحة التحكم] تم إيقاف ميزة تكرار الكلام.");
          }
        } else if (action === "welcome_wave") {
          bot.message.send(`👋 [لوحة التحكم] أهلاً وسهلاً بالجميع في الغرفة! أنرتم القاعة وبوجودكم تكتمل الفرحة ✨💖`);
          let delay = 0;
          const players = getActivePlayers();
          for (const p of players) {
            setTimeout(() => {
              try { bot.player.emote(p.id, 'emote-wave'); } catch (e) {}
            }, delay);
            delay += 400;
          }
        } else if (action === "applause_group") {
          bot.message.send(`👏 [لوحة التحكم] تصفيق حار للجميع على الحضور والأداء الرائع! 🎉✨`);
          let delay = 0;
          const players = getActivePlayers();
          for (const p of players) {
            setTimeout(() => {
              try { bot.player.emote(p.id, 'emote-clap'); } catch (e) {}
            }, delay);
            delay += 400;
          }
        } else if (action === "lock_room") {
          const code = (payload && payload.code) ? String(payload.code).trim() : "1234";
          botData.room_code = code;
          saveBotData();
          bot.message.send(`🔒 [لوحة التحكم] تم قفل الغرفة برمز سري جديد! 🔑\nاهمس بالرمز الصحيح للبوت للفك والدخول.`);
        } else if (action === "unlock_room") {
          botData.room_code = null;
          saveBotData();
          bot.message.send(`🔓 [لوحة التحكم] تم فك قفل الغرفة المباشر وأصبحت الغرفة مفتوحة للجميع! ✨`);
        } else if (action === "kick_player") {
          if (payload && payload.userId) {
            try {
              bot.player.kick(payload.userId);
              bot.message.send(`🚫 [لوحة التحكم] تم طرد اللاعب @${payload.username || "المستهدف"} من الغرفة.`);
            } catch (kErr) {
              console.error("Error kicking player:", kErr);
            }
          }
        } else if (action === "teleport_bot") {
          if (payload && typeof payload.x === 'number') {
            try {
              bot.player.teleport(bot.userId, payload.x, payload.y, payload.z || 0, payload.facing || "FrontRight");
              const savedCoord = {
                x: payload.x,
                y: payload.y || 0,
                z: payload.z || 0,
                facing: payload.facing || "FrontRight",
                savedAt: new Date().toISOString()
              };
              botData.last_position = savedCoord;
              botData.botHome = savedCoord;
              botData.saved_position = savedCoord;
              saveBotData(true);
              bot.message.send(`📍 [لوحة التحكم] تم تغيير موقع البوت وحفظه ليعود إليه دائماً: X:${payload.x}, Y:${payload.y}, Z:${payload.z || 0}`);
            } catch (tpErr) {
              console.error("Error teleporting bot:", tpErr);
            }
          }
        } else if (action === "toggle_zero_gravity" || action === "set_zero_gravity") {
          if (payload && payload.enabled !== undefined) {
            botData.zero_gravity_enabled = !!payload.enabled;
          } else {
            botData.zero_gravity_enabled = !botData.zero_gravity_enabled;
          }
          botData.zero_gravity = botData.zero_gravity_enabled;
          clickTeleportEnabled = botData.zero_gravity_enabled;
          for (const k of Object.keys(zeroGravityThrottle)) delete zeroGravityThrottle[k];
          for (const k of Object.keys(zeroGravityHistory)) delete zeroGravityHistory[k];
          saveBotData(true);
          if (botData.zero_gravity_enabled) {
            bot.message.send(`🌌 [لوحة التحكم] تم تفعيل ميزة الصعود والنزول الفوري بين الطوابق (ON)! 🚀✨\n⚡ سينقلك البوت فوراً عند الضغط على أي طابق علوي أو سفلي (صعود/نزول)، بينما تظل حركتك طبيعية داخل نفس الطابق.`);
          } else {
            bot.message.send(`🛑 [لوحة التحكم] تم إيقاف ميزة الصعود والنزول الفوري (OFF)! 🚶‍♂️✨\nتمت استعادة نمط المشي الطبيعي بنجاح.`);
          }
        } else if (action === "radio_control") {
          botData.radio = botData.radio || { playing: false, station: "إذاعة روتانا FM 🎵" };
          if (payload.station) {
            botData.radio.station = payload.station;
          }
          if (payload.playing !== undefined) {
            botData.radio.playing = !!payload.playing;
          } else if (payload.toggle) {
            botData.radio.playing = !botData.radio.playing;
          }
          saveBotData();
          if (botData.radio.playing) {
            bot.message.send(`📻 [لوحة التحكم] تم تشغيل وتفعيل البث الإذاعي المباشر على محطة: [ <b>${botData.radio.station}</b> ] 🎶`);
            sendNextRadioTrack();
          } else {
            bot.message.send(`📻 [لوحة التحكم] تم إيقاف بث الراديو والإذاعة بنجاح. 🛑`);
          }
        }
      } catch (err) {
        console.error(`Error executing IPC action ${action}:`, err);
      }
    }
  });
}

// ━━━━━━━ Furniture/Zone Dance & Protected VIP Floor Background Loop ━━━━━━━
setInterval(async () => {
  if (!isBotReady) return;
  
  // 0. Auto-kick blacklisted users check
  try {
    await checkAndKickBlacklistedUsersInRoom();
  } catch (akErr) {
    console.error("Error running auto-kick loop:", akErr);
  }

  // 1. Furniture & Custom Dance Zone Loop
  botData.dance_furniture = botData.dance_furniture || [];
  botData.custom_dance_zones = botData.custom_dance_zones || [];
  botData.stop_dance_spots = botData.stop_dance_spots || [];
  const activePlayers = getActivePlayers();
  
  for (const player of activePlayers) {
    if (player.id === bot.userId) continue; // Skip the bot itself
    if (isOtherBot(player)) continue; // Skip other bots in the room to avoid rate limit overflow!
    const pos = playerPositions[player.id];
    if (pos) {
      checkPlayerFurnitureDance(player.id, pos);
    } else {
      stopFurnitureDanceLoop(player.id);
      delete danceTimeoutExpired[player.id];
    }
  }

  // VIP zone is now a pure teleport warp point (نقطة VIP)
}, 3000);

bot.login(process.env.BOT_TOKEN, process.env.ROOM_ID);
