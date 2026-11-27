'use client';

import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@innovanta/api-contracts';

export type RealtimeClient = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Creates an authenticated Socket.IO client using HttpOnly session cookies
 * (withCredentials: true) and bounded exponential backoff reconnection.
 */
export function createRealtimeClient(apiBaseUrl?: string): RealtimeClient {
  const base =
    apiBaseUrl ??
    process.env.NEXT_PUBLIC_REALTIME_URL?.replace(/\/$/, '') ??
    process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/api\/v1\/?$/, '') ??
    'http://localhost:4000';

  return io(`${base}/realtime`, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 15000,
  });
}
