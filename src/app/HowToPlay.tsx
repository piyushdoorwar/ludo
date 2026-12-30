import { ODDS } from './DiceChoice.tsx';

/** Section 4 of the spec, in plain words. */
export function HowToPlay({ onDone }: { onDone: () => void }) {
  return (
    <div className="stack rules">
      <h2>How to play</h2>
      <p>Take all four of your pawns once round the board, then up your own colour to the middle. The first to get all four home wins.</p>
      <h3>Rolling</h3>
      <ul>
        <li>You need a 6 to bring a pawn out.</li>
        <li>A 6 gives you another roll. A third 6 in a row is lost.</li>
        <li>If you can move, you must.</li>
        <li>Dice are fair unless a game is set to weighted. Weighted odds, the same for everyone: {ODDS}.</li>
      </ul>
      <h3>Catching</h3>
      <ul>
        <li>Land on a lone pawn of another colour to send it back. You roll again.</li>
        <li>Passing a pawn does nothing.</li>
        <li>Pawns are safe on start squares, marked safe squares, and in pairs of one colour.</li>
      </ul>
      <h3>Finishing</h3>
      <ul>
        <li>You need the exact number to get home.</li>
        <li>Getting a pawn home gives you another roll.</li>
      </ul>
      <button className="go" onClick={onDone}>Got it</button>
    </div>
  );
}
