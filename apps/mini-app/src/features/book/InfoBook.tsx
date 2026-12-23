import { library } from '@dark-frontier/game-content';
import {
  isGear,
  isRailcar,
  type CardEffect,
  type CharacterEffect,
  type EventEffect,
  type GoodsEffect,
  type Role,
} from '@dark-frontier/game-domain';
import { useEffect, useState } from 'react';
import { loadCharacter, loadExpansions, picture } from '../../design/design';
import { Button, Sheet } from '../../ui/ui';
import { rulesOfPlay, tips } from './tips';

const { cards, characters, roles, events, goods } = library;
type Entry = CardEffect | CharacterEffect | Role | EventEffect | `goods-${GoodsEffect}`;

const keys = <K extends string>(record: Record<K, unknown>) => Object.keys(record) as K[];
const CHAPTERS = {
  cards: { title: 'Cards', entries: keys(cards) as Entry[] },
  characters: { title: 'Characters', entries: keys(characters) as Entry[] },
  events: { title: 'Events', entries: keys(events) as Entry[] },
  goods: { title: 'Goods', entries: keys(goods).map((g) => `goods-${g}`) as Entry[] },
  roles: { title: 'Roles', entries: keys(roles) as Entry[] },
  rules: { title: 'Rules', entries: [] as Entry[] },
};
type Chapter = keyof typeof CHAPTERS;
const words: Record<string, { name: string; text: string }> = {
  ...cards,
  ...characters,
  ...roles,
  ...events,
  ...Object.fromEntries(keys(goods).map((g) => [`goods-${g}`, goods[g]])),
};
const nameOf = (entry: string) => words[entry]?.name ?? entry;

/** Opens on the page about one card or character. */
export function infoPage(entry: Entry): { chapter: Chapter; entry: Entry } {
  const chapter = keys(CHAPTERS).find((c) => CHAPTERS[c].entries.includes(entry));
  return { chapter: chapter ?? 'cards', entry };
}

function pictureOf(chapter: Chapter, entry: Entry): string | null {
  if (chapter === 'cards') return window.Cards.whole(entry as CardEffect, 'AS', true);
  if (chapter === 'goods') return picture(entry);
  if (chapter === 'events') return picture(`event-${entry}`);
  if (chapter === 'characters') return window.Cards.person(entry as CharacterEffect);
  return null;
}

/** Replaces names in braces with the edition's own words. */
function Filled({ text }: { text: string }) {
  return text
    .split(/\{(\w+)\}/)
    .map((part, i) => (i % 2 ? <b key={i}>{nameOf(part)}</b> : <span key={i}>{part}</span>));
}

/** The reference for every card, character, role and rule. */
export function InfoBook({ start, onClose }: { start?: Entry | undefined; onClose: () => void }) {
  const [page, setPage] = useState<{ chapter: Chapter; entry: Entry | null }>(() =>
    start ? infoPage(start) : { chapter: 'cards', entry: null },
  );
  const [painted, setPainted] = useState(false);
  const { chapter, entry } = page;
  const { entries } = CHAPTERS[chapter];

  useEffect(() => {
    let gone = false;
    void Promise.all([
      loadExpansions(),
      Promise.allSettled(keys(characters).map(loadCharacter)),
    ]).then(() => {
      if (!gone) setPainted(true);
    });
    return () => {
      gone = true;
    };
  }, []);

  return (
    <Sheet title="Info book" className="book" onClose={onClose}>
      <div className="tabs">
        {keys(CHAPTERS).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={c === chapter}
            onClick={() => {
              setPage({ chapter: c, entry: null });
            }}
          >
            {CHAPTERS[c].title}
          </button>
        ))}
      </div>
      {(chapter === 'characters' || chapter === 'cards') && !painted ? (
        <p className="hint">Opening the book</p>
      ) : entry ? (
        <Page
          chapter={chapter}
          entry={entry}
          onTurn={(next) => {
            setPage({ chapter, entry: next });
          }}
        />
      ) : chapter === 'rules' ? (
        <dl className="rules">
          {rulesOfPlay.map(([title, text]) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>
                <Filled text={text} />
              </dd>
            </div>
          ))}
        </dl>
      ) : chapter === 'roles' ? (
        <ul className="list">
          {entries.map((e) => (
            <li key={e} className="one">
              <button
                type="button"
                onClick={() => {
                  setPage({ chapter, entry: e });
                }}
              >
                <b>{nameOf(e)}</b>
                <small>{words[e]?.text}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className={`shelf ${chapter === 'goods' ? 'events' : chapter}`}>
          {entries.map((e) => (
            <button
              key={e}
              type="button"
              aria-label={nameOf(e)}
              onClick={() => {
                setPage({ chapter, entry: e });
              }}
            >
              <img src={pictureOf(chapter, e) ?? ''} alt="" />
              {(chapter === 'events' || chapter === 'goods') && <b>{nameOf(e)}</b>}
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

function Page({
  chapter,
  entry,
  onTurn,
}: {
  chapter: Chapter;
  entry: Entry;
  onTurn: (entry: Entry) => void;
}) {
  const { entries } = CHAPTERS[chapter];
  const at = entries.indexOf(entry);
  const near = (step: number) => entries[(at + step + entries.length) % entries.length] ?? entry;
  const picture = pictureOf(chapter, entry);
  const kind =
    chapter === 'cards'
      ? isRailcar(entry as CardEffect)
        ? 'Railcar, taken from the train'
        : isGear(entry as CardEffect)
          ? 'Gear, stays in front of you'
          : 'Action, goes to the pile'
      : chapter === 'characters'
        ? `Character, ${String(characters[entry as CharacterEffect].health)} health`
        : chapter === 'goods'
          ? 'Goods, bought with nuggets'
          : chapter === 'events'
            ? 'Event, counts for everyone'
            : 'Role';
  const advice =
    chapter === 'events' || chapter === 'goods' ? undefined : tips[entry as keyof typeof tips];
  return (
    <>
      <article className="page">
        <div className={picture ? 'top2' : ''}>
          {picture && <img src={picture} alt="" />}
          <div>
            <h3>{nameOf(entry)}</h3>
            <p className="kind">{kind}</p>
            <p>{words[entry]?.text}</p>
          </div>
        </div>
        {advice && (
          <>
            <h4>Good to know</h4>
            <ul>
              {advice.map((text) => (
                <li key={text}>
                  <Filled text={text} />
                </li>
              ))}
            </ul>
          </>
        )}
      </article>
      <div className="turnp">
        <Button
          className="sm"
          aria-label={`Previous: ${nameOf(near(-1))}`}
          onClick={() => {
            onTurn(near(-1));
          }}
        >
          Back
        </Button>
        <span>
          {at + 1} of {entries.length}
        </span>
        <Button
          className="sm"
          aria-label={`Next: ${nameOf(near(1))}`}
          onClick={() => {
            onTurn(near(1));
          }}
        >
          Next
        </Button>
      </div>
    </>
  );
}
