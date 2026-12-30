import { useEffect, useState, type FormEvent } from 'react';
import { COLOURS, type Colour } from '../rules.ts';
import type { Person } from '../session.ts';
import { api, ApiError, testSignIn } from './api.ts';
import { BotGame, loadGame, newBotGame, type Saved } from './BotGame.tsx';
import { drawBoard, LOOKS } from './draw.js';
import { useLook } from './GameScreen.tsx';
import { DiceChoice } from './DiceChoice.tsx';
import { HowToPlay } from './HowToPlay.tsx';
import { RoomScreen } from './RoomScreen.tsx';
import { store } from './store.ts';

type Screen = { at: 'home' | 'setup' | 'friends' | 'rules' } | { at: 'bots'; game: Saved; n: number } | { at: 'room'; code: string };

const invited = () => /^\/r\/([^/]+)\/?$/.exec(location.pathname)?.[1]?.toUpperCase() ?? '';
const EMPTY = Object.fromEntries(COLOURS.map(c => [c, [-1, -1, -1, -1]])) as Record<Colour, number[]>;
const PROBLEMS: Record<string, string> = {
  cancelled: 'Sign-in was cancelled.',
  expired: 'Sign-in took too long. Try again.',
  failed: 'Sign-in did not work. Try again.',
};
/** AUTH-04: Google refuses to sign in inside some apps' own browsers. */
const inApp = /FBAN|FBAV|Instagram|Line\/|; wv\)/.test(navigator.userAgent);

export function App() {
  const [screen, setScreen] = useState<Screen>(invited() ? { at: 'friends' } : { at: 'home' });
  const [look] = useLook();
  const go = (next: Screen) => {
    const home = import.meta.env.BASE_URL;
    if (next.at === 'home' && location.pathname !== home) history.replaceState(null, '', home);
    scrollTo(0, 0);
    setScreen(next);
  };
  const L = LOOKS[look];
  useEffect(() => {
    document.documentElement.style.setProperty('--bg', L.bg);
    document.documentElement.style.setProperty('--fg', L.fg);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', L.bg);
  }, [L]);

  switch (screen.at) {
    case 'bots':
      return <BotGame key={screen.n} start={screen.game} onLeave={() => go({ at: 'home' })} onAgain={() => go({ at: 'setup' })} />;
    case 'room':
      return <RoomScreen code={screen.code} onHome={() => go({ at: 'home' })} />;
    case 'setup':
      return <Setup onBack={() => go({ at: 'home' })} onStart={game => go({ at: 'bots', game, n: Date.now() })} />;
    case 'friends':
      return <Friends onBack={() => go({ at: 'home' })} onRoom={code => { history.replaceState(null, '', `/r/${code}`); go({ at: 'room', code }); }} />;
    case 'rules':
      return <div className="screen"><HowToPlay onDone={() => go({ at: 'home' })} /></div>;
    default: {
      const saved = loadGame();
      return (
        <div className="screen">
          <h1 className="title">Ludo</h1>
          <svg className="hero" viewBox="0 0 15 15" aria-hidden="true" dangerouslySetInnerHTML={{ __html: drawBoard({ key: look, mine: 'red', names: {}, turn: 'red', tokens: EMPTY }) }} />
          <div className="foot">
            {saved && <button className="go" onClick={() => go({ at: 'bots', game: saved, n: Date.now() })}>Continue your game</button>}
            <button className={saved ? 'second' : 'go'} onClick={() => go({ at: 'setup' })}>Play with bots</button>
            <button className="second" onClick={() => go({ at: 'friends' })}>Play with friends</button>
            <button className="link" onClick={() => go({ at: 'rules' })}>How to play</button>
            <p className="links"><a href={`${import.meta.env.BASE_URL}privacy`}>Privacy</a><a href={`${import.meta.env.BASE_URL}terms`}>Terms</a></p>
          </div>
        </div>
      );
    }
  }
}

function Setup({ onBack, onStart }: { onBack: () => void; onStart: (game: Saved) => void }) {
  const [name, setName] = useState(() => store.get('name') ?? '');
  const [bots, setBots] = useState(3);
  const [colour, setColour] = useState<Colour>('red');
  const [look] = useLook();
  const [weighted, setWeighted] = useState(() => store.get('weighted') === '1');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    store.set('name', clean);
    store.set('weighted', weighted ? '1' : null);
    onStart(newBotGame(clean, colour, bots, weighted));
  };
  return (
    <form className="screen" onSubmit={submit}>
      <h1>Play with bots</h1>
      <label className="label">Your name<input className="field" value={name} maxLength={20} required autoComplete="nickname" onChange={e => setName(e.target.value)} /></label>
      <div>
        <p className="label">How many bots</p>
        <div className="choices">{[1, 2, 3].map(n => <button type="button" key={n} className="choice" aria-pressed={bots === n} onClick={() => setBots(n)}>{n}</button>)}</div>
      </div>
      <div>
        <p className="label">Your colour</p>
        <div className="choices">{COLOURS.map(c => <button type="button" key={c} className="choice" aria-pressed={colour === c} onClick={() => setColour(c)}><i style={{ background: LOOKS[look].C[c] }} aria-hidden="true" />{c}</button>)}</div>
      </div>
      <DiceChoice weighted={weighted} onChange={setWeighted} />
      <div className="foot"><button className="go" type="submit">Start</button><button type="button" className="link" onClick={onBack}>Back</button></div>
    </form>
  );
}

function Friends({ onBack, onRoom }: { onBack: () => void; onRoom: (code: string) => void }) {
  const [me, setMe] = useState<{ you: Person | null; rooms: boolean; test: boolean } | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState(invited);
  const [error, setError] = useState(() => PROBLEMS[new URLSearchParams(location.search).get('sign-in') ?? ''] ?? '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // TECH-10: the GitHub Pages prototype has no server, so no rooms.
    if (import.meta.env.MODE === 'pages') return setMe({ you: null, rooms: false, test: false });
    api.me().then(async m => {
      // NET-04: someone who already has a seat goes straight back to it.
      if (m.you && invited()) {
        const room = await api.findRoom(invited()).catch(() => null);
        if (room?.seated) return onRoom(room.code);
      }
      setMe(m);
      setName(m.you?.name ?? '');
    }, (e: ApiError) => setError(e.message));
    // eslint-disable-next-line
  }, []);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await work(); } catch (e) { setError(e instanceof ApiError ? e.message : 'That did not work. Try again.'); }
    setBusy(false);
  };
  /** AUTH-05: the name as typed is the one the room sees. */
  const named = async () => { if (name.trim() && name.trim() !== me!.you!.name) await api.rename(name.trim()); };
  const create = () => attempt(async () => { await named(); onRoom((await api.createRoom()).code); });
  const join = (event: FormEvent) => {
    event.preventDefault();
    void attempt(async () => {
      await named();
      const room = await api.findRoom(code.trim());
      if (!room.seated && room.playing) setError('That game has already started.');
      else if (room.full) setError('That room is full.');
      else onRoom(room.code);
    });
  };

  return (
    <div className="screen">
      <h1>Play with friends</h1>
      {error && <p role="alert">{error}</p>}
      {!me ? <p>One moment…</p> : !me.rooms ? <p>Rooms are not open yet. You can play with bots today.</p> : !me.you ? <SignIn test={me.test} onDone={you => { setMe({ ...me, you }); setName(you.name); }} /> : (
        <>
          <label className="label">Your name<input className="field" value={name} maxLength={20} onChange={e => setName(e.target.value)} /></label>
          {!invited() && <button className="go" disabled={busy} onClick={create}>Create a room</button>}
          <form className="stack" onSubmit={join}>
            <label className="label">{invited() ? 'You are invited to room' : 'Or join with a code'}<input className="field code" value={code} maxLength={6} autoCapitalize="characters" onChange={e => setCode(e.target.value.toUpperCase())} /></label>
            <button className={invited() ? 'go' : 'second'} disabled={busy || code.trim().length !== 6}>Join the room</button>
          </form>
          <button className="link" onClick={() => attempt(async () => { await api.signOut(); setMe({ ...me, you: null }); })}>Sign out</button>
        </>
      )}
      <div className="foot"><button className="link" onClick={onBack}>Back</button></div>
    </div>
  );
}

function SignIn({ test, onDone }: { test: boolean; onDone: (you: Person) => void }) {
  const [name, setName] = useState('');
  if (inApp) return <><p>Open this page in your browser to sign in.</p><button className="go" onClick={() => void navigator.clipboard.writeText(location.href)}>Copy link</button></>;
  return (
    <>
      <p>Sign in to make or join a room. We keep only your first name.</p>
      <a className="go" href={`/auth/start${invited() ? `?room=${encodeURIComponent(invited())}` : ''}`}>Sign in with Google</a>
      {import.meta.env.DEV && test && (
        <form className="stack" onSubmit={e => { e.preventDefault(); void testSignIn(name).then(r => onDone(r.you)); }}>
          <label className="label">Test player name<input className="field" name="test" value={name} onChange={e => setName(e.target.value)} /></label>
          <button className="second">Test sign-in</button>
        </form>
      )}
    </>
  );
}
