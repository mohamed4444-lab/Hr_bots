export interface BotHeartbeatInfo {
  lastBeat: number;
  connected: boolean;
  isBotReady?: boolean;
  isStandby?: boolean;
  reconnectAttempts?: number;
  reason?: string;
  ageSeconds?: number;
}

export interface Bot {
  id: string;
  name: string;
  realName?: string;
  bot_name?: string;
  token: string;
  roomId: string;
  originalUrl: string;
  code: string;
  status: 'Stopped' | 'Running' | 'Error';
  errorDetails?: string;
  createdAt: string;
  ownerUsername?: string;
  features?: Record<string, boolean>;
  webhookUrl?: string;
  isCustomCode?: boolean;
  heartbeat?: BotHeartbeatInfo | null;
  stoppedByUser?: boolean;
  pid?: number;
}

export interface LogResponse {
  logs: string[];
}
