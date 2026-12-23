import type { CardEffect, CharacterEffect, Engine, Station } from '@dark-frontier/game-domain';
import type { CardText, PowerText } from '../../base/text';

export const characters = {
  many_cars: {
    name: 'Boone Mercer',
    health: 4,
    text: 'May take as many railcars in a turn as they can pay for.',
  },
  pass_shot: {
    name: 'Ellis Wren',
    health: 4,
    text: 'When a BANG! is aimed at you, discard a card of its suit to send it to another player at distance 1.',
  },
  draw_at_end: {
    name: 'Jimmy Sutter',
    health: 4,
    text: 'Draws a card at the very end of each of their turns.',
  },
  draw_at_terminus: {
    name: 'Paloma Cruz',
    health: 4,
    text: 'Draws 2 cards whenever the train reaches the end of the line.',
  },
  free_ride: {
    name: 'Paco Ibarra',
    health: 4,
    text: 'Does not pay for the first railcar they take in a turn.',
  },
  swap_at_terminus: {
    name: 'Declan Moss',
    health: 4,
    text: 'When the train reaches the end of the line, may swap any hand cards for new ones.',
  },
  spare_one: {
    name: 'Sergeant Hale',
    health: 4,
    text: 'May leave one player out of any brown card they play that is for several players.',
  },
  double_advance: {
    name: 'Theo Swift',
    health: 4,
    text: 'Once a turn, moves the train one more station, without having to take a railcar.',
  },
} satisfies Partial<Record<CharacterEffect, CardText & { health: number }>>;

export const cards = {
  map: {
    name: 'Map',
    short: 'See your next 2 cards',
    text: 'Before you draw, look at the top 2 cards of the deck. You may discard one of them.',
  },
  refund: {
    name: 'Refund',
    short: 'Lost a card? Draw 1',
    text: 'Each time another player takes or discards one of your cards, draw a card.',
  },
  strongbox: {
    name: 'Strongbox',
    short: 'Draw 1 as you finish',
    text: 'At the very end of each of your turns, draw a card.',
  },
  dragoon: {
    name: 'Dragoon',
    short: 'Range 3, 2 shots a turn',
    text: 'Shoots up to distance 3. You may play 2 BANG! a turn.',
  },
  cactus: {
    name: 'Cactus',
    short: 'Regain 1 health',
    text: 'Regain 1 health, or 2 if you are down to your last.',
  },
  evaded: {
    name: 'Evaded!',
    short: 'Stop it and keep it',
    text: 'Stop a shot aimed at you and take the card it was made with.',
  },
  full_steam: {
    name: 'Full Steam',
    short: 'To the end of the line',
    text: 'The train goes straight to the end of the line. Choose if the locomotive does its work twice or not at all.',
  },
  knife_revolver: {
    name: 'Knife Revolver',
    short: 'Shoot in range',
    text: 'Shoot a player in range, on top of your one BANG!. If the shot is stopped, take this card back.',
  },
  money_bag: {
    name: 'Money Bag',
    short: 'Copies the last card',
    text: 'Play it as the brown card on top of the discard pile.',
  },
  most_wanted: {
    name: 'Most Wanted',
    short: 'Shoot the healthiest',
    text: 'Shoots at the other player who has the most health, at any distance. If several do, at all of them.',
  },
  next_stop: {
    name: 'Next Stop',
    short: 'Draw 1, train moves',
    text: 'Draw a card. The train moves one station.',
  },
  switch: {
    name: 'Switch',
    short: 'Trade gear',
    text: 'Swap a card in play in front of you with one in front of another player.',
  },
  train_robbery: {
    name: 'Train Robbery',
    short: 'Hand it over or be shot',
    text: 'For each card in play in front of one player, they discard it or are shot at. It is your one BANG! for the turn.',
  },
  water_tower: {
    name: 'Water Tower',
    short: 'A free railcar',
    text: 'Take one more railcar this turn, without paying for it.',
  },
  baggage_car: {
    name: 'Baggage Car',
    short: 'Missed!, Beer or a shot',
    text: 'Discard it to stop a shot, to drink it as a Beer or to shoot a player in range.',
  },
  caboose: {
    name: 'Caboose',
    short: 'Other gear stops shots',
    text: 'You may discard any other gear of yours to stop a shot.',
  },
  cattle_truck: {
    name: 'Cattle Truck',
    short: 'Take 1 of 3 discards',
    text: 'Discard it to take one of the top 3 cards of the discard pile.',
  },
  circus_wagon: {
    name: 'Circus Wagon',
    short: 'Others discard a card',
    text: 'Discard it, and every other player discards a hand card.',
  },
  coal_hopper: {
    name: 'Coal Hopper',
    short: 'Draw 1, lose their car',
    text: "Discard it to draw a card and discard another player's railcar.",
  },
  dining_car: {
    name: 'Dining Car',
    short: 'Hearts bring 1 health',
    text: 'Each turn starts with a check while you are hurt. A heart brings back 1 health.',
  },
  express_car: {
    name: 'Express Car',
    short: 'Take another turn',
    text: 'Discard it and your whole hand to start another turn. Not twice in a row.',
  },
  ghost_car: {
    name: 'Ghost Car',
    short: 'Its rider stays on',
    text: 'Goes to any player but the Sheriff, even one who is out. When out, they keep playing as a ghost for as long as they have it.',
  },
  lounge_car: {
    name: 'Lounge Car',
    short: '2 railcars, share them',
    text: 'Discard it to turn over the next 2 railcars. One is yours, the other goes to a player you choose.',
  },
  lumber_flatcar: {
    name: 'Lumber Flatcar',
    short: 'All are 1 further away',
    text: 'Goes to any player. They see everybody else 1 further away.',
  },
  mail_car: {
    name: 'Mail Car',
    short: 'Draw 3, give 1',
    text: 'Discard it to draw 3 cards. Then give a hand card to another player.',
  },
  observation_car: {
    name: 'Observation Car',
    short: 'Closer and further',
    text: 'You see others 1 closer, and they see you 1 further away.',
  },
  passenger_car: {
    name: 'Passenger Car',
    short: 'Take any card',
    text: 'Discard it to take a card from any player, from the hand or in play.',
  },
  prisoner_car: {
    name: 'Prisoner Car',
    short: 'No Duels, no Indians!',
    text: 'Duel and Indians! do nothing to you.',
  },
  private_car: {
    name: 'Private Car',
    short: 'Safe with no cards',
    text: 'While your hand is empty, no BANG! can be aimed at you.',
  },
  sleeper_car: {
    name: 'Sleeper Car',
    short: 'Gear stops one attack',
    text: 'Once a turn you may discard other gear of yours to stop a shot, or in place of a BANG! against Indians! and in a Duel.',
  },
} satisfies Partial<Record<CardEffect, CardText & { short: string }>>;

export const powers = {
  double_advance: { button: 'Move the train', ask: '' },
} satisfies Partial<Record<CharacterEffect, PowerText>>;

/** `pay` is what a railcar costs there, short enough for the sign. */
export const stations: Record<Station, { name: string; pay: string }> = {
  boom_town: { name: 'Boom Town', pay: 'a BANG!' },
  catico: { name: 'Catico', pay: 'a Cat Balou or Panic!' },
  creepy_creek: { name: 'Creepy Creek', pay: 'a card of spades' },
  crowns_hole: { name: "Crown's Hole", pay: 'a Beer' },
  deathwood: { name: 'Deathwood', pay: 'blue gear' },
  dodgeville: { name: 'Dodgeville', pay: 'a Missed!' },
  fort_wroth: { name: 'Fort Wroth', pay: 'a card from 10 to ace' },
  frisco: { name: 'Frisco', pay: 'a card of clubs' },
  miners_oath: { name: "Miner's Oath", pay: 'a card of diamonds' },
  san_tafe: { name: 'San Tafe', pay: 'a card of hearts' },
  tombrock: { name: 'Tombrock', pay: '1 health' },
  yooma: { name: 'Yooma', pay: 'a card from 2 to 9' },
  virginia_town: { name: 'Virginia Town', pay: 'any 2 cards' },
};

export const engines: Record<Engine, CardText> = {
  ironhorse: {
    name: 'Ironhorse',
    text: 'At the end of the line it shoots at everybody. Nobody fired, so nobody is to blame.',
  },
  leland: {
    name: 'Leland',
    text: 'At the end of the line everybody takes a card, as with General Store.',
  },
};
