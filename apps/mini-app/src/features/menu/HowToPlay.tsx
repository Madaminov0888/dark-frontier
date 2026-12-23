import { library } from '@dark-frontier/game-content';
import type { Role } from '@dark-frontier/game-domain';
import { TopBar } from '../../ui/ui';

const { cards, roles } = library;

export function HowToPlay({ onBack }: { onBack: () => void }) {
  return (
    <section className="screen">
      <TopBar title="How to play" onBack={onBack} />
      <div className="scroll grow">
        <h2 className="sub first">Your role</h2>
        <p>Only the {roles.sheriff.name} is known. Everyone else keeps their role secret.</p>
        <ul className="list roles">
          {(Object.keys(roles) as Role[]).map((role) => (
            <li key={role}>
              <span>
                <b>{roles[role].name}</b>
                <small>{roles[role].text}</small>
              </span>
            </li>
          ))}
        </ul>
        <h2 className="sub">Your turn</h2>
        <ol className="steps">
          <li>Draw 2 cards.</li>
          <li>
            Play as many cards as you like, but only one {cards.shot.name}. Tap a card, then tap a
            player who lights up.
          </li>
          <li>End your turn. You can keep as many cards as you have health.</li>
        </ol>
        <h2 className="sub">A duel</h2>
        <p>
          Two players, and the last one standing wins. Nobody has extra health, and whoever goes
          second starts with 1 more card. {cards.heal.name} and {cards.jail.name} stay out of the
          deck. If you leave or miss 2 turns in a row, you lose the duel.
        </p>
        <h2 className="sub">Distance</h2>
        <p>
          The arrows show turn order. The number on an arrow is your distance to that player. It
          turns orange when your weapon reaches them. A {cards.mustang.name} works one way: you are
          harder to reach, and you still shoot at your normal distance.
        </p>
        <h2 className="sub">When you are shot</h2>
        <p>
          You have 5 seconds, with or without a card to play, so nobody can tell what you hold. Play{' '}
          {cards.dodge.name}, or take the hit.
        </p>
        <h2 className="sub">Testing fate</h2>
        <p>
          {cards.barrel.name}, {cards.jail.name} and {cards.dynamite.name} need a check. Tap the
          deck when it says Check. The suit and number of the top card decide what happens.
        </p>
      </div>
    </section>
  );
}
