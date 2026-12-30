// A room (spec section 7): the lobby, then the game.
import { useState } from 'react';
import { COLOURS } from '../rules.ts';
import { DiceChoice, ODDS } from './DiceChoice.tsx';
import { GameScreen } from './GameScreen.tsx';
import { LOOKS } from './draw.js';
import { useRoom } from './useRoom.ts';

export function RoomScreen({ code, onHome }: { code: string; onHome: () => void }) {
  const { view, link, refused, send, reopen } = useRoom(code);
  const [copied, setCopied] = useState(false);

  if (typeof link === 'object') {
    return (
      <div className="screen">
        <h1>{link.reason}</h1>
        <div className="foot">
          {(link.code === 4000 || link.code === 4008) && <button className="go" onClick={reopen}>Use this phone</button>}
          <button className="second" onClick={onHome}>Home</button>
        </div>
      </div>
    );
  }
  const me = view?.seats.find(s => s.id === view.you);
  if (!view || !me) {
    return <div className="screen"><p>Joining the room…</p><div className="foot"><button className="second" onClick={onHome}>Home</button></div></div>;
  }

  const host = view.hostId === view.you;
  const leave = () => {
    const playing = view.game && view.game.phase !== 'over';
    if (playing && !confirm('Leave the game? A bot will play your pawns.')) return; // NET-07
    send({ type: 'leave' });
    onHome();
  };
  const away = view.seats.filter(s => s.away && s.id !== view.you).map(s => s.name);
  const notice = link === 'lost' ? 'Connection lost. Coming back…' : refused && refused !== 'The game has moved on.' ? refused : away.length ? `${away.join(' and ')} disconnected.` : '';

  if (view.game) {
    const game = view.game;
    return (
      <GameScreen
        game={game}
        mine={me.colour}
        notice={me.auto ? 'A bot is playing for you.' : notice}
        onRoll={() => send({ type: 'roll', version: game.version })}
        onMove={token => send({ type: 'move', version: game.version, token })}
        over={<span className="row">{host && <button className="link" onClick={() => send({ type: 'again' })}>Play again</button>}<button className="link" onClick={leave}>Leave</button></span>}
        menu={() => (
          <>
            {me.auto && <button className="option" onClick={() => send({ type: 'back' })}>I am back</button>}
            <p className="small">Room {code}</p>
            <button className="option" onClick={leave}>Leave the room</button>
          </>
        )}
      />
    );
  }

  const url = `${location.origin}/r/${code}`;
  const copy = () => navigator.clipboard.writeText(url).then(() => setCopied(true), () => {});
  const invite = () => (navigator.share ? navigator.share({ title: 'Ludo', text: 'Join my Ludo room', url }).catch(() => {}) : copy());
  const C = LOOKS.wood.C;
  return (
    <div className="screen">
      <div><p className="label">Room</p><h1 className="code">{code}</h1></div>
      <ul className="seats">
        {view.seats.map(s => (
          <li key={s.id}>
            <i style={{ background: C[s.colour] }} aria-hidden="true" />
            <span className="name">{s.name}</span>
            <small>{[s.id === view.hostId && 'Host', s.id === view.you && 'You', s.bot && 'Bot', s.away && 'Away'].filter(Boolean).join(', ')}</small>
            {host && s.id !== view.you && <button className="link" onClick={() => send({ type: 'remove', id: s.id })}>Remove</button>}
          </li>
        ))}
      </ul>
      {host && view.seats.length < 4 && <button className="second" onClick={() => send({ type: 'addBot' })}>Add a bot</button>}
      <div>
        <p className="label">Your colour</p>
        <div className="choices">
          {COLOURS.map(c => (
            <button key={c} className="choice" aria-pressed={me.colour === c} disabled={view.seats.some(s => s !== me && s.colour === c)} onClick={() => send({ type: 'colour', colour: c })}>
              <i style={{ background: C[c] }} aria-hidden="true" />{c}
            </button>
          ))}
        </div>
      </div>
      {host
        ? <DiceChoice weighted={view.weighted} onChange={weighted => send({ type: 'dice', weighted })} />
        : <p className="small">{view.weighted ? `Weighted dice. ${ODDS}.` : 'Fair dice.'}</p>}
      <div className="foot">
        {notice && <p role="status">{notice}</p>}
        <button className="second" onClick={invite}>Invite friends</button>
        <button className="link" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</button>
        {host
          ? <button className="go" disabled={view.seats.length < 2} onClick={() => send({ type: 'start' })}>{view.seats.length < 2 ? 'Waiting for one more player' : `Start with ${view.seats.length} players`}</button>
          : <p>Waiting for the host to start.</p>}
        <button className="link" onClick={leave}>Leave</button>
      </div>
    </div>
  );
}
