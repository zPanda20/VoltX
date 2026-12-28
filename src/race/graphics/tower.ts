/** The timing tower: place, team, number, name, places won or lost, damage, battery, and gap or interval. */
import type { Entry } from 'race-manager-3d-engine';
import { makeOf } from '../../../data/makes.ts';
import type { TowerRow } from '../rows.ts';
import { esc, plate, setClass, setText, teamBar } from './dom.ts';

/** Places always shown when the window is too low for the whole field. */
const TOP = 3;

interface Row {
  li: HTMLLIElement;
  pos: Element;
  moved: Element;
  hurt: Element;
  cell: HTMLElement;
  pct: Element;
  gap: Element;
  /** Place last shown, to flash a change. */
  last: number;
  slot: number;
}

export class Tower {
  private rows: Row[] = [];
  interval = false;

  constructor(
    private readonly list: HTMLOListElement,
    entries: readonly Entry[],
    pick: (car: number) => void,
    mine: readonly number[] = [],
  ) {
    list.innerHTML = '';
    this.rows = entries.map(({ driver }, i) => {
      const make = makeOf(driver.team);
      const li = document.createElement('li');
      li.innerHTML = `<span class="pos"></span>${teamBar(make.colors)}${plate(driver.number, make.colors)}<span class="code">${esc(driver.code)}</span><span class="moved"></span><span class="hurt" title="Damage"></span><span class="cell" title="Battery. Green: lift and coast. Orange: attacking. Purple: Attack Mode."><i></i></span><span class="pct"></span><span class="gap"></span>`;
      li.title = `${driver.name}, ${make.name}`;
      setClass(li, 'mine', mine.includes(i));
      li.onclick = () => pick(i);
      list.append(li);
      const q = (c: string) => li.querySelector(`.${c}`)!;
      return { li, pos: q('pos'), moved: q('moved'), hurt: q('hurt'), cell: q('cell') as HTMLElement, pct: q('pct'), gap: q('gap'), last: 0, slot: -2 };
    });
  }

  /**
   * @param rows best first
   * @param racing false on the grid: nobody has won or lost a place yet
   * @param onAir the car the picture is on
   * @param picked the car the viewer chose to stay with
   */
  update(rows: readonly TowerRow[], racing: boolean, onAir: number, picked: number | null): void {
    const style = getComputedStyle(this.list);
    const pitch = parseFloat(style.getPropertyValue('--row')) || 24;
    // As many rows as fit. If that isn't everyone: the front, then the cars around the one on air.
    const room = Math.max(TOP + 3, Math.floor((window.innerHeight - this.list.getBoundingClientRect().top - (parseFloat(style.getPropertyValue('--clear')) || 8)) / pitch));
    const shown = Math.min(rows.length, room, parseInt(style.getPropertyValue('--most')) || Infinity);
    const focus = rows.findIndex((row) => row.car === (picked ?? onAir));
    const rest = shown - TOP;
    const from = shown === rows.length ? TOP : Math.min(rows.length - rest, Math.max(TOP, focus - (rest >> 1)));
    this.list.style.height = `${shown * pitch}px`;
    setClass(this.list, 'timed', !!rows[0]?.timed);
    setClass(this.list, 'split', from > TOP);
    rows.forEach((row, i) => {
      const r = this.rows[row.car]!;
      const slot = i < TOP ? i : i >= from && i < from + rest ? TOP + i - from : -1;
      if (slot !== r.slot) {
        r.slot = slot;
        r.li.style.transform = `translateY(${Math.max(0, slot) * pitch}px)`;
        setClass(r.li, 'hidden', slot < 0);
        setClass(r.li, 'after-gap', slot === TOP && from > TOP);
      }
      if (r.last !== row.position) {
        // Restart the flash if one is still running.
        if (r.last && racing) {
          r.li.classList.remove('up', 'down');
          void r.li.offsetWidth;
          r.li.classList.add(row.position < r.last ? 'up' : 'down');
        }
        r.last = row.position;
      }
      setText(r.pos, String(row.position));
      setText(r.moved, row.moved === 0 ? '' : `${row.moved > 0 ? '▲' : '▼'}${Math.abs(row.moved)}`);
      setClass(r.moved, 'lost', row.moved < 0);
      setClass(r.hurt, 'bent', row.hurt === 1);
      setClass(r.hurt, 'broken', row.hurt === 2);
      const pct = Math.round(row.energy * 100);
      r.cell.style.setProperty('--e', `${pct}%`);
      setClass(r.cell, 'low', pct < 12);
      setClass(r.cell, 'coast', row.doing.rolling && !row.doing.attacking);
      setClass(r.cell, 'attack', row.doing.attacking);
      setClass(r.cell, 'mode', row.doing.attackMode);
      setText(r.pct, row.out || row.timed ? '' : String(pct));
      setClass(r.gap, 'run', !!row.timed && row.timed.lap === null && !row.out);
      setText(r.gap, row.gap);
      setClass(r.gap, 'pit', row.inPit);
      setClass(r.li, 'onair', row.car === onAir);
      setClass(r.li, 'picked', row.car === picked);
      setClass(r.li, 'out', row.out);
    });
  }

  /** Forget the places shown, so that a jump in playback doesn't flash every row. */
  settle(): void {
    for (const r of this.rows) {
      r.last = 0;
      r.li.classList.remove('up', 'down');
    }
    // They land where they belong in the next frame, without sliding there.
    this.list.classList.add('still');
    requestAnimationFrame(() => requestAnimationFrame(() => this.list.classList.remove('still')));
  }
}
