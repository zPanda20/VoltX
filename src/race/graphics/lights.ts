/** The five start lights: on one by one, all out when the race starts. */
import { setClass } from './dom.ts';

export class Lights {
  private readonly lamps: HTMLElement[];

  constructor(private readonly box: HTMLElement) {
    box.innerHTML = '<span></span>'.repeat(5);
    this.lamps = [...box.children] as HTMLElement[];
  }

  hide(): void {
    this.box.classList.remove('show');
  }

  /** @param startTime when the lights go out (s) */
  update(t: number, startTime: number): void {
    // They stay dark for a blink after going out, then leave.
    setClass(this.box, 'show', t < startTime + 0.6);
    const on = t >= startTime ? 0 : Math.min(5, Math.floor((t / startTime) * 5.5) + 1);
    this.lamps.forEach((lamp, i) => setClass(lamp, 'on', i < on));
  }
}
