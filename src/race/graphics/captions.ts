/** The caption under the top of the picture: NEW LEADER, FINAL LAP, DAMAGE and so on, one at a time. */
import type { Entry } from 'race-manager-3d-engine';
import { makeOf } from '../../../data/makes.ts';
import type { Caption } from '../story.ts';
import { esc, teamBar } from './dom.ts';

export class Captions {
  private shown: Caption | null = null;

  constructor(
    private readonly box: HTMLElement,
    private readonly entries: readonly Entry[],
  ) {}

  show(caption: Caption | null): void {
    if (caption === this.shown) return;
    this.shown = caption;
    // Keep the words while it slides away.
    if (!caption) return this.box.classList.remove('show');
    const bars = caption.cars.map((car) => teamBar(makeOf(this.entries[car]!.driver.team).colors)).join('');
    this.box.innerHTML = `<b>${esc(caption.label)}</b>${caption.text && `<span>${bars}${esc(caption.text)}</span>`}`;
    this.box.className = `show ${caption.tone}`;
  }
}
