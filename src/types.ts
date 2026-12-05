export interface BotHeartbeatInfo {
  lastBeat: number;
  connected: boolean;
  isBotReady?: boolean;
  isStandby?: boolean;
  reconnectAttempts?: number;
  reason?: string;
  ageSeconds?: number;
  designerPrivilege?: boolean;
  moderatorPrivilege?: boolean;
}

export interface Bot {
  id: string;
  name: string;
  realName?: string;
  bot_name?: string;
  botUserId?: string;
  realNameAutoResolved?: boolean;
  roomName?: string;
  room_name?: string;
  token: string;
  roomId: string;
  originalUrl: string;
  code: string;
  status: 'Stopped' | 'Running' | 'Error';
  errorDetails?: string;
  privilegeWarning?: string;
  visibilityWarning?: string;
  createdAt: string;
  updatedAt?: string;
  roomUpdatedAt?: string;
  tokenUpdatedAt?: string;
  ownerUsername?: string;
  createdByUserId?: string;
  createdByUsername?: string;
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
