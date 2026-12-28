/** The driver card, bottom left: who the picture is on, where they run and what is left in the battery. */
import type { Entry } from 'race-manager-3d-engine';
import { makeOf } from '../../../data/makes.ts';
import { doingWords, type TowerRow } from '../rows.ts';
import { lapWords } from '../story.ts';
import { esc, plate, setClass, setText, teamBar } from './dom.ts';

/** Seconds it stays after a cut to another car. */
const SHOW = 5;

export class NameCard {
  private car = -1;
  private left = 0;

  constructor(
    private readonly box: HTMLElement,
    private readonly entries: readonly Entry[],
  ) {}

  hide(): void {
    this.car = -1;
    this.left = 0;
    this.box.classList.remove('show');
  }

  /**
   * @param row the car on air
   * @param rival the car it is fighting, if the picture is about two
   * @param stay keep it up: the viewer picked this car
   */
  update(row: TowerRow, rival: TowerRow | null, seen: number, stay: boolean): void {
    const { box } = this;
    if (row.car !== this.car) {
      this.car = row.car;
      this.left = SHOW;
      const { driver } = this.entries[row.car]!;
      const make = makeOf(driver.team);
      box.innerHTML = `<div class="place"></div>${teamBar(make.colors)}<div class="who"><strong>${plate(driver.number, make.colors)}${esc(driver.name)}</strong><span class="team">${esc(make.name)}</span><span class="versus"></span></div><div class="battery"><b></b><span class="cell"><i></i></span><small></small></div>`;
      box.classList.add('show');
    }
    this.left -= seen;
    if (this.left <= 0 && !stay) return box.classList.remove('show');
    if (stay) box.classList.add('show');
    // In qualifying a car has a place once it has a lap.
    setText(box.querySelector('.place')!, row.timed && row.timed.lap === null ? '' : `P${row.position}`);
    const pct = Math.round(row.energy * 100);
    // In qualifying no energy is counted: the lap is what matters.
    setText(box.querySelector('.battery b')!, row.timed ? (row.timed.lap === null ? '' : lapWords(row.timed.lap)) : `${pct}%`);
    setClass(box, 'timed', !!row.timed);
    const cell = box.querySelector<HTMLElement>('.cell')!;
    cell.style.setProperty('--e', `${pct}%`);
    setClass(cell, 'low', pct < 12);
    setClass(cell, 'coast', row.doing.rolling && !row.doing.attacking);
    setClass(cell, 'attack', row.doing.attacking);
    setClass(cell, 'mode', row.doing.attackMode);
    setText(box.querySelector('.battery small')!, doingWords(row));
    const versus = rival && !rival.out && !row.timed ? `${rival.position < row.position ? 'chasing' : 'ahead of'} ${this.entries[rival.car]!.driver.name}, ${Math.round(rival.energy * 100)}%` : '';
    setText(box.querySelector('.versus')!, versus);
  }
}
