import type { Verdict } from './words';

/** What came of a check: green when it helps, red when it does not, black for dynamite. */
export const VerdictText = ({ verdict }: { verdict: Verdict }) => (
  <b className={`verdict ${verdict.tone}`}>{verdict.text}</b>
);
