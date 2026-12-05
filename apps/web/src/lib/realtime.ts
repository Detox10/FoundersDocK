'use client';

import { io, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  RealtimeTokenResponse,
  ServerToClientEvents,
} from '@innovanta/api-contracts';
import { apiFetch, isAuthRequiredError } from './api';

export type RealtimeClient = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Creates an authenticated Socket.IO client supporting both same-origin HttpOnly
 * cookies and cross-origin short-lived single-use handshake tickets obtained via
 * `POST /api/v1/auth/realtime-token`.
 */
export function createRealtimeClient(apiBaseUrl?: string): RealtimeClient {
  const base =
    apiBaseUrl ??
    process.env.NEXT_PUBLIC_REALTIME_URL?.replace(/\/$/, '') ??
    process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/api\/v1\/?$/, '') ??
    'http://localhost:4000';

  const socket: RealtimeClient = io(`${base}/realtime`, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 15000,
    auth: (cb) => {
      void apiFetch<RealtimeTokenResponse>('/auth/realtime-token', { method: 'POST' })
        .then((res) => {
          cb({ token: res.token });
        })
        .catch((err) => {
          if (isAuthRequiredError(err)) {
            socket.io.opts.reconnection = false;
            cb({});
            socket.disconnect();
            return;
          }
          cb({});
        });
    },
  });

  return socket;
}
