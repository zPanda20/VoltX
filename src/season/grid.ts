/**
 * Before the first round of a season the player can change its grid: a make from the garage takes over a team's place,
 * and the player's own team picks its chassis. No page here, so the tests can read it.
 */
import type { Chassis } from '../../assets/cars/cars.ts';
import { ALL_MAKES, makeOf, type Make } from '../../data/makes.ts';
import type { Kept } from './market.ts';
import { isCurrent, save, type Season, type Store } from './season.ts';

export const canChange = ({ rounds }: Season): boolean => rounds.length === 0;
/** The makes without a place this season. */
export const waiting = ({ teams }: Season): Make[] => ALL_MAKES.filter(({ id }) => !teams.includes(id));

/**
 * A make takes over a team's place: its drivers, their contracts, and the player when it was the player's. Doing it the
 * other way round undoes it, but for the chassis: a new make comes with its own.
 */
export function takePlace(season: Season, leaves: string, comes: string): Season {
  const swap = (id: string) => (id === leaves ? comes : id);
  return {
    ...season,
    team: season.team && swap(season.team),
    teams: season.teams.map(swap),
    chassis: season.team === leaves ? null : season.chassis,
    // Whoever moved there in the winter now drives for the new make.
    moves: season.moves.map((move) => ({ ...move, to: move.to && swap(move.to) })),
  };
}

/** Looks only: all chassis are equally fast. */
export const pickChassis = (season: Season, chassis: Chassis): Season => ({ ...season, chassis: chassis === makeOf(season.team!).chassis ? null : chassis });

/** @param season as it was before the changes */
export const keepGrid = (store: Store, season: Season, changed: Season): Kept => (!canChange(season) || !isCurrent(store, season) ? 'gone' : save(store, changed) ? 'saved' : 'full');
