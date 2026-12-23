import { picture } from '../../design/design';
import { useScreen } from '../../ui/screen';
import { Button, Icon } from '../../ui/ui';

export function Menu({
  online,
  onCreate,
  onJoin,
  onPractice,
  onHelp,
  onBook,
  onSettings,
}: {
  /** False in the practice-only build, which has no server behind it. */
  online: boolean;
  onCreate: () => void;
  onJoin: () => void;
  onPractice: () => void;
  onHelp: () => void;
  onBook: () => void;
  onSettings: () => void;
}) {
  const { wide } = useScreen();
  return (
    <section className="screen menu">
      <img className="bg" src={picture(wide ? 'town-wide' : 'town')} alt="" />
      <header>
        <h1>Dark Frontier</h1>
        <p>Trust the cards. Not the company.</p>
      </header>
      <div className="acts">
        {online ? (
          <>
            <Button className="main big" onClick={onCreate}>
              Open a room
            </Button>
            <Button onClick={onJoin}>Join with a code</Button>
          </>
        ) : (
          <Button className="main big" onClick={onPractice}>
            Play
          </Button>
        )}
        <nav className="row beta-row">
          {online && (
            <button type="button" onClick={onPractice}>
              <Icon name="cards" />
              Practice
            </button>
          )}
          <button type="button" onClick={onHelp}>
            <Icon name="help" />
            How to play
          </button>
          <button type="button" onClick={onBook}>
            <Icon name="book" />
            Info book
          </button>
          <button type="button" onClick={onSettings}>
            <Icon name="gear" />
            Settings
          </button>
        </nav>
      </div>
    </section>
  );
}
