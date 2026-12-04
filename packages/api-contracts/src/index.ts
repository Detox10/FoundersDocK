import type { ApiErrorDetail, ApiErrorEnvelope } from '@innovanta/types';

export type { ApiErrorDetail, ApiErrorEnvelope };

export interface HealthLiveResponse {
  status: 'ok';
  service: string;
  timestamp: string;
}

export interface HealthReadyResponse {
  status: 'ready' | 'degraded';
  service: string;
  database: 'connected' | 'unavailable';
  timestamp: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export interface OpenApiContractInfo {
  title: string;
  version: string;
  jsonPath: string;
  docsPath: string;
}

export interface RealtimeNotificationEvent {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string | null;
  createdAt: string;
}

export interface RealtimeMessageNewEvent {
  id: string;
  conversationId: string;
  senderId: string | null;
  body: string;
  createdAt: string;
}

export interface RealtimeMessageReadEvent {
  conversationId: string;
  userId: string;
  readAt: string;
  unreadCount?: number;
}

export interface ServerToClientEvents {
  'notification:new': (payload: RealtimeNotificationEvent) => void;
  'message:new': (payload: RealtimeMessageNewEvent) => void;
  'message:read': (payload: RealtimeMessageReadEvent) => void;
}

export interface RealtimeTokenResponse {
  token: string;
  expiresInSeconds: number;
}

export interface ClientToServerEvents {
  'conversation:join': (
    payload: { conversationId: string },
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'conversation:leave': (payload: { conversationId: string }) => void;
}
