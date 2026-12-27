/**
 * A race that is simulated while it is watched. The picture runs a moment behind it, so the director can see what
 * is coming. The team's live calls go in here as commands.
 */
import { createRace, raceResults, step, TICK, TimelineBuffer, writeFrame, type Command, type Race, type RaceContext, type RaceSetup } from 'race-manager-3d-engine';

/** Ticks between two frames of the picture: 15 a second. */
const FRAME_EVERY = 4;

export class LiveRace {
  readonly race: Race;
  readonly buffer: TimelineBuffer;
  private readonly inbox: Command[] = [];
  /** Hears of every call the rules said no to. */
  onRefused: ((command: Command, reason: string) => void) | null = null;

  constructor(ctx: RaceContext, setup: RaceSetup) {
    this.race = createRace(ctx, setup, { frames: 'latest' });
    this.buffer = new TimelineBuffer(this.race.info(), FRAME_EVERY);
    this.buffer.addFrame(0, writeFrame(this.race));
  }

  get finished(): boolean {
    return this.race.finished;
  }

  /** Seconds simulated so far. */
  get simulated(): number {
    return this.race.tick * TICK;
  }

  /** A live call, for the next tick. */
  send(command: Command): void {
    this.inbox.push(command);
  }

  /**
   * Simulate until the race is `t` seconds old, or over, or `budget` milliseconds have gone.
   * @returns true when it got there
   */
  runTo(t: number, budget = Infinity): boolean {
    const { race, buffer } = this;
    const until = performance.now() + budget;
    let n = 0;
    while (!race.finished && race.tick * TICK < t) {
      // Looking at the clock costs more than a tick does.
      if (++n % 32 === 0 && performance.now() > until) return false;
      const { events, rejected } = step(race, this.inbox.splice(0));
      buffer.addEvents(events);
      for (const { command, reason } of rejected) this.onRefused?.(command, reason);
      if (race.tick % FRAME_EVERY === 0) buffer.addFrame(race.tick, writeFrame(race));
      if (race.finished) buffer.finish(raceResults(race));
    }
    return true;
  }
}
