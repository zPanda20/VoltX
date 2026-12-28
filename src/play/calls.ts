/** The live calls for one of the player's cars: what has been ordered, and what the race made of it. No page, so the tests can read it. */
import type { Command, RaceEvent } from 'race-manager-3d-engine';
import type { EnergyCall } from '../../shared/street.ts';

/** Race seconds a hip check that has been called waits for a car to come alongside. */
export const LEAN_WAITS = 12;
const DIVED = { gained: 'The dive got the place', cost: 'The dive went wrong', held: 'The dive gained nothing' };
/** The same for one that never found its corner. */
const NEVER_DIVED = { gained: 'Got past without the dive', cost: 'Lost out before it could dive', held: 'No chance came to dive' };
/** Race seconds a word about what came of a call stays up. */
const NOTE = 4;

export class CarCalls {
  energy: EnergyCall = 'hold';
  /** The order about the pits. Null until there is one, and again after a stop: then the driver decides. */
  box: 'in' | 'stay' | null = null;
  /** It has been told to dive, and that is not over yet: waiting for a corner, or in the move. */
  dive: 'waits' | 'goes' | null = null;
  /** It has been told to let its teammate past. */
  swapping = false;
  private leanUntil = -1;
  /** What was sent and has not been answered yet. A call that is not refused in the next step has been taken. */
  private readonly sent = new Map<Command, { at: number; undo: () => void }>();
  private note = '';
  private noteUntil = -1;

  constructor(
    readonly car: number,
    private readonly send: (command: Command) => void,
    /** The plan says to keep going with broken parts: that holds from the grid, and again after every stop. */
    private staysOut = false,
  ) {
    if (staysOut) this.setBox('stay', 0);
  }

  /** A hip check has been called, and nobody has been alongside yet. */
  get leaning(): boolean {
    return this.leanUntil >= 0;
  }

  setEnergy(value: EnergyCall, now: number): void {
    if (value === this.energy) return;
    const was = this.energy;
    this.energy = value;
    this.order('energy', value, now, () => (this.energy = was));
  }

  /** The same order again takes it back: then the plan holds, or the driver decides. */
  setBox(value: 'in' | 'stay', now: number): void {
    const { box: was, staysOut } = this;
    if (value !== was) this.box = value;
    else if (value === 'in') this.box = this.staysOut ? 'stay' : null;
    else {
      this.box = null;
      this.staysOut = false;
    }
    this.order('box', this.box === null ? null : this.box === 'in', now, () => Object.assign(this, { box: was, staysOut }));
  }

  /** Go for the car ahead. Once told, it can't be called off. */
  callDive(now: number): void {
    if (this.dive) return;
    this.dive = 'waits';
    this.noteUntil = -1;
    this.order('dive', null, now, () => (this.dive = null));
  }

  /** Let the teammate past, or call that off. */
  toggleSwap(now: number): void {
    this.swapping = !this.swapping;
    this.noteUntil = -1;
    // Calling it off is only refused when it is over already.
    this.order('swap', this.swapping, now, () => (this.swapping = false));
  }

  /** What the race says about this car's orders. */
  happened(event: RaceEvent, now: number): void {
    if (event.cars[0] !== this.car) return;
    if (event.type === 'pit-out') this.stopped(now);
    else if (event.type === 'dive') this.dive = 'goes';
    else if (event.type === 'dive-over') {
      const words = this.dive === 'goes' ? DIVED : NEVER_DIVED;
      this.dive = null;
      this.say(words[event.note as keyof typeof words], now);
    } else if (event.type === 'swap') this.swapping = true;
    else if (event.type === 'swap-over') {
      this.swapping = false;
      this.say(event.note === 'done' ? 'The teammate is past' : 'The swap is off', now);
    }
  }

  /** Call the hip check, or call it off while it waits. */
  toggleLean(now: number): void {
    this.leanUntil = this.leaning ? -1 : now + LEAN_WAITS;
    this.noteUntil = -1;
  }

  /** The rules said no to a call. Commands of other cars are passed over. */
  refused(command: Command, reason: string, now: number): void {
    // The engine hands back a copy, so an order is known by what it says.
    const own = [...this.sent.keys()].find((mine) => mine.car === command.car && mine.type === command.type && mine.value === command.value);
    if (!own) return;
    const order = this.sent.get(own)!;
    this.sent.delete(own);
    // Nobody alongside yet: the call stands and is tried again.
    if (command.type === 'lean' && reason === 'nobody is alongside') return;
    // A later order of the kind stands, or falls back to where this one started.
    const later = [...this.sent].find(([{ type }]) => type === own.type)?.[1];
    if (later) later.undo = order.undo;
    else order.undo();
    // Nothing left to call off: how it ended has been said.
    if (command.type === 'swap' && !command.value) return;
    this.say(`${reason[0]!.toUpperCase()}${reason.slice(1)}`, now);
  }

  /** Before the race is moved on. `now`: seconds simulated. */
  update(now: number): void {
    for (const [command, { at }] of this.sent) {
      if (now <= at) continue;
      this.sent.delete(command);
      if (command.type === 'lean') {
        this.leanUntil = -1;
        this.say('Leaning on them', now);
      }
    }
    if (!this.leaning || [...this.sent.keys()].some(({ type }) => type === 'lean')) return;
    if (now > this.leanUntil) {
      this.leanUntil = -1;
      this.say('Nobody came alongside', now);
    } else this.order('lean', null, now, () => (this.leanUntil = -1));
  }

  /** It has left the pits: that order is done, and the plan holds again. */
  stopped(now: number): void {
    this.box = null;
    if (this.staysOut) this.setBox('stay', now);
  }

  /** A word about the last call, or ''. */
  words(now: number): string {
    if (now <= this.noteUntil) return this.note;
    if (this.leaning) return 'Waiting for a car alongside';
    if (this.dive) return this.dive === 'goes' ? 'Diving' : 'Looking for a corner to dive';
    return this.swapping ? 'Letting the teammate past' : '';
  }

  private say(note: string, now: number): void {
    this.note = note;
    this.noteUntil = now + NOTE;
  }

  private order(type: string, value: Command['value'], at: number, undo: () => void): void {
    const command: Command = { car: this.car, type, value };
    this.sent.set(command, { at, undo });
    this.send(command);
  }
}

const MARKS = 20;

/** How long a car's battery lasts at the pace of its last lap. */
export class BatteryPace {
  /** Battery left as the car passed each twentieth of a lap. */
  private readonly marks: number[] = [];

  /**
   * @param energy share of the battery left
   * @param laps driven so far
   * @returns laps the battery is still good for, or null before a whole lap has been seen
   */
  update(energy: number, laps: number): number | null {
    const at = Math.floor(laps * MARKS);
    if (at < 0) return null;
    this.marks[at] ??= energy;
    const before = this.marks[at - MARKS];
    if (before === undefined) return null;
    const used = before - this.marks[at]!;
    return used > 0 ? energy / used : null;
  }
}
