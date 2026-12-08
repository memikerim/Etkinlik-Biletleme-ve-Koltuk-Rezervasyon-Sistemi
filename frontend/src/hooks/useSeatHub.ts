import { useEffect, useRef, useState } from 'react';
import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';
import { API_BASE_URL } from '../api/client';
import type {
  EventCancelledPayload,
  SeatLockedPayload,
  SeatReleasedPayload,
  SeatSoldPayload,
} from '../types/api';

export type SignalRStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

interface UseSeatHubOptions {
  sessionId: string | undefined;
  onSeatLocked?: (payload: SeatLockedPayload) => void;
  onSeatReleased?: (payload: SeatReleasedPayload) => void;
  onSeatSold?: (payload: SeatSoldPayload) => void;
  onEventCancelled?: (payload: EventCancelledPayload) => void;
  onReconnected?: () => void;
}

export function useSeatHub({
  sessionId,
  onSeatLocked,
  onSeatReleased,
  onSeatSold,
  onEventCancelled,
  onReconnected,
}: UseSeatHubOptions): SignalRStatus {
  const [status, setStatus] = useState<SignalRStatus>('disconnected');

  const handlersRef = useRef({
    onSeatLocked,
    onSeatReleased,
    onSeatSold,
    onEventCancelled,
    onReconnected,
  });

  useEffect(() => {
    handlersRef.current = {
      onSeatLocked,
      onSeatReleased,
      onSeatSold,
      onEventCancelled,
      onReconnected,
    };
  }, [onSeatLocked, onSeatReleased, onSeatSold, onEventCancelled, onReconnected]);

  useEffect(() => {
    if (!sessionId) return;

    let isDisposed = false;
    const connection: HubConnection = new HubConnectionBuilder()
      .withUrl(`${API_BASE_URL}/hubs/seats`)
      .withAutomaticReconnect([0, 2000, 5000, 10000])
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on('SeatLocked', (payload: SeatLockedPayload) => {
      handlersRef.current.onSeatLocked?.(payload);
    });

    connection.on('SeatReleased', (payload: SeatReleasedPayload) => {
      handlersRef.current.onSeatReleased?.(payload);
    });

    connection.on('SeatSold', (payload: SeatSoldPayload) => {
      handlersRef.current.onSeatSold?.(payload);
    });

    connection.on('ReservationExpired', (payload: SeatReleasedPayload) => {
      handlersRef.current.onSeatReleased?.(payload);
    });

    connection.on('EventCancelled', (payload: EventCancelledPayload) => {
      handlersRef.current.onEventCancelled?.(payload);
    });

    connection.onreconnecting(() => {
      if (!isDisposed) setStatus('reconnecting');
    });

    connection.onreconnected(async () => {
      if (isDisposed) return;
      setStatus('connected');
      try {
        await connection.invoke('JoinSessionGroup', sessionId);
        handlersRef.current.onReconnected?.();
      } catch {
        // Grup katilimi yeniden denenecek
      }
    });

    connection.onclose(() => {
      if (!isDisposed) setStatus('disconnected');
    });

    setStatus('connecting');
    connection
      .start()
      .then(async () => {
        if (isDisposed) return;
        await connection.invoke('JoinSessionGroup', sessionId);
        if (!isDisposed) setStatus('connected');
      })
      .catch(() => {
        if (!isDisposed) setStatus('disconnected');
      });

    return () => {
      isDisposed = true;
      if (connection.state === HubConnectionState.Connected) {
        connection.invoke('LeaveSessionGroup', sessionId).catch(() => undefined);
      }
      connection.stop().catch(() => undefined);
    };
  }, [sessionId]);

  return status;
}
