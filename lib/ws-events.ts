/**
 * Event notification stubs.
 * WebSocket transport has been removed. These functions are retained as no-ops
 * so that API routes that call them continue to compile without changes.
 * Events are consumed via polling on the frontend.
 */

export interface WSEvent {
  type: 'chat:message' | 'request:update' | 'connection:update' | 'ping';
  payload: Record<string, unknown>;
}

export function sendToUser(_userId: string, _event: WSEvent): void {
  // no-op: real-time transport removed
}

export function broadcast(_event: WSEvent): void {
  // no-op: real-time transport removed
}

export function emitChatMessage(
  _userId: string,
  _message: {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
  }
): void {
  // no-op
}

export function emitRequestUpdate(
  _userId: string,
  _update: {
    requestId: string;
    status: string;
    title?: string;
    message?: string;
  }
): void {
  // no-op
}

export function emitConnectionUpdate(
  _userId: string,
  _update: {
    provider: string;
    action: 'connected' | 'disconnected';
  }
): void {
  // no-op
}
