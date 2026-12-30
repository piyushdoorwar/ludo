import { WEIGHTS } from '../dice.ts';

/** ROLL-07, said in words for the setting and the rules. */
export const ODDS = WEIGHTS.map((w, i) => `${i + 1}: ${w / 10}%`).join(', ');

export function DiceChoice({ weighted, onChange }: { weighted: boolean; onChange: (weighted: boolean) => void }) {
  return (
    <div>
      <p className="label">Dice</p>
      <div className="choices">
        {[false, true].map(w => <button type="button" key={String(w)} className="choice" aria-pressed={weighted === w} onClick={() => onChange(w)}>{w ? 'Weighted' : 'Fair'}</button>)}
      </div>
      <p className="small">{weighted ? `Same odds for everyone. ${ODDS}.` : 'Every number is equally likely.'}</p>
    </div>
  );
}
