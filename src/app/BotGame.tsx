// Playing with bots (spec section 6): everything happens on this device.
import { useEffect, useState } from 'react';
import { choose } from '../bots.ts';
import { COLOURS, current, endNow, move, newGame, onlyMove, roll, type Colour, type Game, type Player } from '../rules.ts';
import { GameScreen } from './GameScreen.tsx';
import { store } from './store.ts';

export interface Saved { game: Game; mine: Colour }

/** BOT-06, and nothing broken is ever loaded. */
export function loadGame(): Saved | null {
  try {
    const saved = JSON.parse(store.get('game') ?? '') as Saved;
    const ok = COLOURS.includes(saved.mine) && saved.game.phase !== 'over'
      && saved.game.players.every(p => saved.game.tokens[p.colour].length === 4 && saved.game.tokens[p.colour].every(n => Number.isInteger(n) && n >= -1 && n <= 56))
      && !!current(saved.game);
    return ok ? saved : null;
  } catch {
    return null;
  }
}

/** ROLL-01: every face equally likely. */
function die(): number {
  for (;;) {
    const byte = crypto.getRandomValues(new Uint8Array(1))[0]!;
    if (byte < 252) return 1 + (byte % 6);
  }
}

const BOTS = ['Meera', 'Ravi', 'Asha', 'Kabir'];

export function newBotGame(name: string, mine: Colour, bots: number): Saved {
  const start = COLOURS.indexOf(mine);
  const seats = bots === 1 ? [2] : bots === 2 ? [1, 2] : [1, 2, 3]; // SET-02: one bot sits opposite
  const names = BOTS.filter(n => n.toLowerCase() !== name.toLowerCase());
  const players: Player[] = [{ colour: mine, name, bot: false }, ...seats.map((s, i) => ({ colour: COLOURS[(start + s) % 4]!, name: names[i]!, bot: true }))];
  return { mine, game: newGame(players, die() - 1) };
}

export function BotGame({ start, onLeave, onAgain }: { start: Saved; onLeave: () => void; onAgain: () => void }) {
  const [game, setGame] = useState(start.game);
  const [hurry, setHurry] = useState(false);
  const { mine } = start;

  useEffect(() => {
    store.set('game', game.phase === 'over' ? null : JSON.stringify({ game, mine }));
  }, [game, mine]);

  useEffect(() => {
    if (game.phase === 'over') return;
    const person = current(game).colour === mine;
    const single = game.phase === 'move' ? onlyMove(game) : null;
    if (person && single === null) return;
    // Long enough to watch the last move finish.
    const last = game.last;
    const walking = last.kind === 'moved' ? (last.from < 0 ? 1 : last.to - last.from) * 170 : 0;
    const wait = walking + (hurry ? 150 : person ? 600 : 800);
    const timer = setTimeout(() => {
      setHurry(false);
      setGame(g => (g.phase === 'roll' ? roll(g, die()) : move(g, single ?? choose(g))));
    }, wait);
    return () => clearTimeout(timer);
  }, [game, mine, hurry]);

  const finished = game.places.includes(mine);
  return (
    <div onPointerDown={() => { if (current(game).colour !== mine) setHurry(true); }}>
      <GameScreen
        game={game}
        mine={mine}
        onRoll={() => setGame(g => (g.phase === 'roll' && current(g).colour === mine ? roll(g, die()) : g))}
        onMove={token => setGame(g => (g.phase === 'move' && current(g).colour === mine ? move(g, token) : g))}
        over={<span className="row"><button className="link" onClick={onAgain}>Play again</button><button className="link" onClick={onLeave}>Home</button></span>}
        menu={close => (
          <>
            {finished && game.phase !== 'over' && <button className="option" onClick={() => { setGame(endNow); close(); }}>End the game here</button>}
            <button className="option" onClick={() => { close(); onAgain(); }}>New game</button>
            <button className="option" onClick={onLeave}>Home</button>
          </>
        )}
      />
    </div>
  );
}
