import { getBots, isPermanentBotAuthOrConfigError } from "./storage.js";
import {
  activeProcesses,
  botStartTimes,
  lastBotHeartbeat,
  lastSupervisorAttempt,
  pendingRestarts,
  restartAttempts,
  stoppingBots,
  changingRoomBots,
  startBot,
  isPrimaryBotRunner
} from "./botProcessManager.js";

let supervisorTimer: NodeJS.Timeout | null = null;

export function startSupervisorDaemon(options: { isPreview?: boolean } = {}) {
  if (supervisorTimer) return;

  supervisorTimer = setInterval(() => {
    if (options.isPreview || !isPrimaryBotRunner()) return;
    try {
      const bots = getBots();
      const now = Date.now();
      for (const bot of bots) {
        if (
          bot.status === 'Stopped' ||
          bot.stoppedByUser ||
          isPermanentBotAuthOrConfigError(bot.errorDetails) ||
          stoppingBots.has(bot.id) ||
          changingRoomBots.has(bot.id)
        ) {
          continue;
        }

        if (bot.status === 'Running') {
          const child = activeProcesses.get(bot.id);
          const hasProcess = !!child;
          const hasPendingRestart = pendingRestarts.has(bot.id);

          if (!hasProcess && !hasPendingRestart) {
            const lastAttempt = lastSupervisorAttempt.get(bot.id) || 0;
            if (now - lastAttempt > 8000) {
              console.log(`⚠️ [Supervisor Daemon] Recovering running bot: ${bot.name} (${bot.id}). Starting fresh process...`);
              lastSupervisorAttempt.set(bot.id, now);
              try {
                restartAttempts.set(bot.id, 0);
                startBot(bot.id);
              } catch (e: any) {
                console.error(`❌ [Supervisor Daemon] Recovery failed for bot ${bot.id}: ${e.message}`);
              }
              break; // Stagger recoveries across ticks
            }
          } else if (hasProcess && child) {
            const hb = lastBotHeartbeat.get(bot.id);
            const processStart = botStartTimes.get(bot.id) || now;
            const lastAttempt = lastSupervisorAttempt.get(bot.id) || 0;

            // Notice: if hb.isStandby is true, the bot is intentionally in Multilogin Standby Mode.
            // Do NOT force kill standby bots! They will probe when their timer expires or user claims session.
            if (hb?.isStandby) {
              continue;
            }

            const isDisconnectedLong = hb && !hb.connected && hb.disconnectedSince && (now - hb.disconnectedSince > 300000);
            const isStaleHeartbeat = hb && (now - hb.time > 120000);
            const isHungOnStartup = !hb && (now - processStart > 120000);

            if ((isDisconnectedLong || isStaleHeartbeat || isHungOnStartup) && (now - lastAttempt > 60000)) {
              console.log(`⚠️ [Supervisor Daemon] Bot ${bot.name} (${bot.id}) process is unresponsive/disconnected (Disconnected >5m: ${!!isDisconnectedLong}, Stale HB >120s: ${!!isStaleHeartbeat}, Hung Startup >120s: ${!!isHungOnStartup}). Force restarting...`);
              lastSupervisorAttempt.set(bot.id, now);
              lastBotHeartbeat.delete(bot.id);
              try {
                child.kill("SIGKILL");
              } catch (e) {}
              activeProcesses.delete(bot.id);
              restartAttempts.set(bot.id, 0);
              try {
                startBot(bot.id);
              } catch (e: any) {
                console.error(`❌ [Supervisor Daemon] Force restart failed for bot ${bot.id}: ${e.message}`);
              }
              break;
            }
          }
        } else if (bot.status === 'Error' && !bot.stoppedByUser && bot.token && bot.roomId) {
          const lastAttempt = lastSupervisorAttempt.get(bot.id) || 0;
          if (now - lastAttempt > 30000) {
            console.log(`🔄 [Supervisor Daemon] Attempting periodic auto-recovery for bot: ${bot.name} (${bot.id}) [Status: ${bot.status}]...`);
            lastSupervisorAttempt.set(bot.id, now);
            try {
              restartAttempts.set(bot.id, 0);
              startBot(bot.id);
            } catch (e: any) {
              console.error(`❌ [Supervisor Daemon] Auto-recovery retry failed for bot ${bot.id}: ${e.message}`);
            }
            break;
          }
        }
      }
    } catch (err: any) {
      console.error("❌ [Supervisor Daemon] Exception during health audit:", err.message);
    }
  }, 5000);
}
