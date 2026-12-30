// The live connection to a room, which comes back by itself (NET-04).
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Action } from '../table.ts';
import type { View } from '../view.ts';

export type Link = 'joining' | 'live' | 'lost' | { code: number; reason: string };

const PING = 20_000;
const PONG_WAIT = 6_000;
/** Closes after which the phone should not come back by itself: left, moved, refused, ended, flood. */
const FINAL = new Set([1000, 4000, 4003, 4004, 4008]);

export function useRoom(code: string) {
  const [view, setView] = useState<View | null>(null);
  const [link, setLink] = useState<Link>('joining');
  const [refused, setRefused] = useState('');
  const [session, setSession] = useState(0);
  const socket = useRef<WebSocket | null>(null);

  useEffect(() => {
    let stopped = false;
    let tries = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let pongBy: ReturnType<typeof setTimeout> | undefined;

    const lost = () => {
      clearTimeout(pongBy);
      socket.current = null;
      if (stopped) return;
      setLink(l => (l === 'joining' ? l : 'lost'));
      clearTimeout(retry);
      retry = setTimeout(connect, Math.min(500 * 2 ** tries++, 5000));
    };

    const connect = () => {
      clearTimeout(retry);
      if (stopped) return;
      const ws = new WebSocket(`${location.origin.replace('http', 'ws')}/api/rooms/${encodeURIComponent(code)}/live`);
      socket.current = ws;
      ws.onmessage = event => {
        if (socket.current !== ws) return;
        if (event.data === 'pong') { clearTimeout(pongBy); return; }
        const message = JSON.parse(event.data as string);
        if (message.type === 'view') { tries = 0; setRefused(''); setView(message.view); setLink('live'); }
        else if (message.type === 'refused') setRefused(message.message);
        else if (message.type === 'closed' && FINAL.has(message.code)) { stopped = true; setLink({ code: message.code, reason: message.reason }); }
      };
      ws.onclose = () => { if (socket.current === ws) lost(); };
    };

    const ping = () => {
      const ws = socket.current;
      if (ws?.readyState !== WebSocket.OPEN) return;
      ws.send('ping');
      clearTimeout(pongBy);
      pongBy = setTimeout(() => { if (socket.current === ws) { ws.close(); lost(); } }, PONG_WAIT);
    };
    const wake = () => {
      if (document.visibilityState !== 'visible') return;
      if (socket.current?.readyState === WebSocket.OPEN) ping();
      else if (!stopped && socket.current?.readyState !== WebSocket.CONNECTING) connect();
    };

    setLink('joining');
    connect();
    const pings = setInterval(ping, PING);
    document.addEventListener('visibilitychange', wake);
    addEventListener('online', wake);
    return () => {
      stopped = true;
      clearInterval(pings);
      clearTimeout(retry);
      clearTimeout(pongBy);
      document.removeEventListener('visibilitychange', wake);
      removeEventListener('online', wake);
      const ws = socket.current;
      socket.current = null;
      ws?.close();
    };
  }, [code, session]);

  const send = useCallback((action: Action) => {
    const ws = socket.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(action));
    else setRefused('You are offline for a moment. Try again when you are back.');
  }, []);

  return { view, link, refused, send, reopen: useCallback(() => setSession(n => n + 1), []) };
}
