/** Load tokens, on a character or on a piece of gear. */
export function Tokens({ count }: { count: number }) {
  return (
    <span className="load-n" aria-label={count === 1 ? '1 token' : `${String(count)} tokens`}>
      <i aria-hidden="true" />
      {count}
    </span>
  );
}
