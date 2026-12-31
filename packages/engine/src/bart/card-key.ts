/** Where a card is kept. By itself, so that one can be thrown away before the subway is fetched. */

export type Purse = 'own' | 'story' | 'career';

export const cardKey = (purse: Purse): string => `upstart.bart.card.${purse}`;
