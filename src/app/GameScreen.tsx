// The game screen: the board, the die, one line of text and Settings (UI-02).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { COLOURS, current, movable, onlyMove, type Colour, type Game, type Last } from '../rules.ts';
import { drawBoard, LOOKS, spot, type LookKey } from './draw.js';
import { muted, play, setMuted } from './sound.ts';
import { store } from './store.ts';
import { HowToPlay } from './HowToPlay.tsx';

const STEP = 200;
const ROLL = 800;
/** A caught pawn's run home, in frames. */
const BACK = 12;
const FRAME = 45;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ORDINAL = ['first', 'second', 'third', 'fourth'];

export function useLook(): [LookKey, (key: LookKey) => void] {
  const [look, set] = useState<LookKey>(() => {
    const kept = store.get('look');
    return kept && kept in LOOKS ? (kept as LookKey) : 'wood';
  });
  return [look, key => { store.set('look', key); set(key); }];
}

/** How long the screen takes to show what just happened. */
export function duration(last: Last): number {
  if (last.kind === 'start') return 0;
  if (last.kind !== 'moved') return ROLL;
  return (last.from < 0 ? 1 : last.to - last.from) * STEP + (last.caught.length ? BACK * FRAME : 0);
}

/** Shows a move square by square (UI-04), with its sounds, then settles on the real positions. */
function useShown(game: Game, look: LookKey) {
  const [shown, setShown] = useState({ tokens: game.tokens, hop: '', busy: false, rolling: false, die: game.die, spins: 0 });
  const seen = useRef(game);
  const voice = useRef(look);
  voice.current = look;
  useEffect(() => {
    const before = seen.current;
    seen.current = game;
    if (before === game || before.version === game.version) return;
    const last = game.last;
    const settle = () => setShown(s => ({ tokens: game.tokens, hop: '', busy: false, rolling: false, die: game.die, spins: s.spins }));
    // After a gap, such as a locked phone, jump straight to the present.
    if (game.version !== before.version + 1 || last.kind === 'start') return settle();
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));
    if (last.kind !== 'moved') {
      play(voice.current, 'roll');
      if (last.die === 6 && last.kind === 'rolled') later(0, () => play(voice.current, 'six'));
      if (last.kind !== 'rolled') later(ROLL, () => play(voice.current, 'none'));
      // UI-14 and UI-09: the die tumbles before the result is told, unless motion is turned down.
      if (still()) settle();
      else {
        setShown(s => ({ tokens: game.tokens, hop: '', busy: true, rolling: true, die: game.die, spins: s.spins + 1 }));
        later(ROLL, settle);
      }
    } else {
      const { colour, token, from, to, caught } = last;
      const steps = from < 0 ? 1 : to - from;
      for (let k = 1; k <= steps; k++) {
        later((k - 1) * STEP, () => {
          play(voice.current, from < 0 ? 'out' : 'hop', k);
          const tokens = structuredClone(before.tokens);
          tokens[colour][token] = from < 0 ? 0 : from + k;
          setShown(s => ({ tokens, hop: `${colour}-${token}`, busy: true, rolling: false, die: game.die, spins: s.spins }));
        });
      }
      later(steps * STEP, () => {
        if (caught.length) play(voice.current, 'capture');
        if (to === 56) play(voice.current, 'home');
        if (!caught.length || still()) return settle();
        // UI-04: whoever was caught runs back along the track to their yard.
        for (let f = 1; f <= BACK; f++) {
          later(f * FRAME, () => {
            if (f === BACK) return settle();
            const tokens = structuredClone(game.tokens);
            for (const c of caught) tokens[c.colour][c.token] = Math.round(before.tokens[c.colour][c.token]! * (1 - f / BACK));
            setShown(s => ({ ...s, tokens, hop: '', busy: true }));
          });
        }
      });
    }
    return () => { timers.forEach(clearTimeout); settle(); };
  }, [game]);
  return shown;
}

/** UI-12: the screen stays on during a game, where the browser allows it. */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const ask = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then(l => { lock = l; }, () => {}); };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => {}); };
  }, []);
}

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

/** Each face's place on the cube, and the turn that brings it to the front. */
const SIDES: Record<number, { at: string; show: [number, number] }> = {
  1: { at: 'rotateY(0deg)', show: [0, 0] }, 6: { at: 'rotateY(180deg)', show: [0, 180] },
  2: { at: 'rotateY(90deg)', show: [0, -90] }, 5: { at: 'rotateY(-90deg)', show: [0, 90] },
  3: { at: 'rotateX(90deg)', show: [-90, 0] }, 4: { at: 'rotateX(-90deg)', show: [90, 0] },
};

/** UI-14: a cube that turns right over, twice each way, before it lands on the number. */
function Die({ face, spins }: { face: number; spins: number }) {
  const [x, y] = SIDES[face]!.show;
  return (
    <span key={spins} className="throw" aria-hidden="true">
      <span className="cube" style={{ '--x': `${x}deg`, '--y': `${y}deg` } as React.CSSProperties}>
        {Object.entries(SIDES).map(([n, side]) => (
          <svg key={n} viewBox="0 0 3 3" style={{ transform: `${side.at} translateZ(30px)` }}>
            <rect width="3" height="3" rx=".45" fill="#fffdf5" stroke="#c9bfa8" strokeWidth=".08" />
            {PIPS[Number(n)]!.map(p => <circle key={p} cx={.7 + (p % 3) * .8} cy={.7 + Math.floor(p / 3) * .8} r=".29" fill="#221a14" />)}
          </svg>
        ))}
      </span>
    </span>
  );
}

export interface Props {
  game: Game;
  /** The colour this person plays, or null when only watching. */
  mine: Colour | null;
  onRoll: () => void;
  onMove: (token: number) => void;
  /** A problem or a note that matters more than the usual line. */
  notice?: string;
  /** Extra buttons in Settings, such as leaving. */
  menu: (close: () => void) => ReactNode;
  /** Buttons under the text once the game is over. */
  over?: ReactNode;
}

export function GameScreen({ game, mine, onRoll, onMove, notice, menu, over }: Props) {
  const [look, setLook] = useLook();
  const [sound, setSound] = useState(!muted());
  const [open, setOpen] = useState<'' | 'menu' | 'rules'>('');
  const board = useRef<SVGSVGElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const { tokens, hop, busy, rolling, die, spins } = useShown(game, look);
  useAwake();

  const L = LOOKS[look];
  const player = current(game);
  // While the die is in the air the turn still looks like the roller's, even if it is about to pass.
  const turn = rolling && game.last.kind !== 'start' ? game.last.colour : player.colour;
  const names = Object.fromEntries(game.players.map(p => [p.colour, p.colour === mine ? 'You' : p.name])) as Partial<Record<Colour, string>>;
  const myTurn = mine === player.colour && game.phase !== 'over';
  const canRoll = myTurn && game.phase === 'roll' && !busy;
  const ready = myTurn && game.phase === 'move' && !busy && onlyMove(game) === null ? movable(game) : [];
  const svg = useMemo(
    () => drawBoard({ key: look, mine, names, turn, tokens, ready, hop, ring: game.phase !== 'over' }),
    // eslint-disable-next-line
    [look, mine, JSON.stringify(names), turn, game.phase, tokens, ready.join(), hop],
  );

  useEffect(() => {
    if (open && !dialog.current!.open) dialog.current!.showModal();
    if (!open && dialog.current!.open) dialog.current!.close();
  }, [open]);

  /** A tap picks the nearest token that can move (UI-03). */
  const tap = (event: React.MouseEvent) => {
    if (!ready.length) return;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(board.current!.getScreenCTM()!.inverse());
    const near = ready
      .map(i => { const [x, y] = spot(look, mine, player.colour, tokens[player.colour][i]!, i); return [Math.hypot(at.x - x, at.y - y + .15), i] as const; })
      .sort((a, b) => a[0] - b[0])[0]!;
    if (near[0] < 1.6) onMove(near[1]);
  };

  const whose = (c: Colour) => (c === mine ? 'Your' : `${names[c]}'s`);
  const title = game.phase === 'over'
    ? (game.places[0] === mine ? 'You won' : `${names[game.places[0]!]} won`)
    : turn === mine ? 'Your turn' : `${names[turn]}'s turn`;

  let line = '';
  const last = game.last;
  if (game.phase === 'over') {
    const place = mine ? game.places.indexOf(mine) : -1;
    line = place > 0 ? `You came ${ORDINAL[place]}.` : '';
  } else if (last.kind === 'start') line = canRoll ? 'You start. Tap the die.' : `${names[last.colour]} starts.`;
  else if (last.kind === 'void') line = `Third 6 in a row. ${whose(last.colour)} turn is lost.`;
  else if (last.kind === 'none') line = `${last.colour === mine ? 'You' : names[last.colour]} rolled ${last.die}. No move.`;
  else if (last.kind === 'rolled') line = myTurn ? `You rolled ${last.die}. ${ready.length ? 'Tap a ringed pawn.' : ''}` : `${names[last.colour]} rolled ${last.die}.`;
  else if (last.kind === 'moved' && last.caught.length) line = `${last.colour === mine ? 'You' : names[last.colour]} caught ${last.caught.map(c => (c.colour === mine ? 'your pawn' : `${names[c.colour]}'s pawn`)).join(' and ')}.`;
  else if (last.kind === 'moved' && last.to === 56) line = `${whose(last.colour)} pawn is home.`;
  if (canRoll && last.kind !== 'start') line = `${line} Tap the die.`.trim();
  if (rolling) line = 'Rolling…';

  return (
    <div className="screen game" style={{ '--bg': L.bg, '--fg': L.fg, '--turn': L.C[turn] } as React.CSSProperties}>
      <svg ref={board} className="board" viewBox="0 0 15 15" role="img" aria-label={summary(game, names)} onClick={tap} dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="panel">
        <button className={`die${canRoll ? ' ready' : ''}${rolling ? ' rolling' : ''}`} disabled={!canRoll} onClick={onRoll} aria-label={canRoll ? 'Roll the die' : rolling ? 'The die is rolling' : `The die shows ${die}`}>
          <Die face={die} spins={spins} />
        </button>
        <div className="say" aria-live="polite">
          <strong>{title}</strong>
          <span>{notice || line}</span>
          {game.phase === 'over' && over}
        </div>
        <button className="gear" aria-label="Settings" onClick={() => setOpen('menu')}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3.2" /><circle cx="12" cy="12" r="7.5" />
            <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" />
          </svg>
        </button>
      </div>
      <dialog ref={dialog} onClose={() => setOpen('')} onClick={e => { if (e.target === dialog.current) setOpen(''); }}>
        {open === 'rules' ? <HowToPlay onDone={() => setOpen('menu')} /> : (
          <div className="stack">
            <h2>Settings</h2>
            <button className="option" aria-pressed={sound} onClick={() => { setMuted(sound); setSound(!sound); }}>Sound: {sound ? 'on' : 'off'}</button>
            <p className="small">Dice: {game.weighted ? 'weighted' : 'fair'}</p>
            <h3>Board look</h3>
            {(Object.keys(LOOKS) as LookKey[]).map(k => <button key={k} className="option" aria-pressed={k === look} onClick={() => setLook(k)}>{LOOKS[k].label}</button>)}
            <h3>Game</h3>
            <button className="option" onClick={() => setOpen('rules')}>How to play</button>
            {menu(() => setOpen(''))}
            <button className="option" onClick={() => setOpen('')}>Back to the game</button>
          </div>
        )}
      </dialog>
    </div>
  );
}

/** UI-10: what the picture shows, in words. */
function summary(game: Game, names: Partial<Record<Colour, string>>) {
  return `Ludo board. ${COLOURS.filter(c => names[c]).map(c => {
    const t = game.tokens[c];
    return `${names[c]}, ${c}: ${t.filter(p => p === -1).length} waiting, ${t.filter(p => p >= 0 && p < 56).length} out, ${t.filter(p => p === 56).length} home`;
  }).join('. ')}.`;
}
