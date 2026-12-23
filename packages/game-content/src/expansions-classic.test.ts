import { describe, it } from 'vitest';
import { expectAllSeen, playExpansions } from '../test/match';

describe('expansions in classic', () => {
  playExpansions('classic');

  it('sees every card and event of every expansion used', expectAllSeen);
});
