/** Small helpers for the graphics. */
export const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A new element inside `parent`. */
export function el<K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, id = '', html = ''): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (id) made.id = id;
  if (html) made.innerHTML = html;
  parent.append(made);
  return made;
}

/** Set text only when it changed: cheap enough for every frame. */
export function setText(node: Element, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

export function setClass(node: Element, name: string, on: boolean): void {
  if (node.classList.contains(name) !== on) node.classList.toggle(name, on);
}

/** A team's two colours as a small bar. The colours come from data/makes.json. */
export const teamBar = ([a, b]: readonly [string, string]): string => `<i class="bar" style="background:linear-gradient(${esc(a)} 62%,${esc(b)} 62%)"></i>`;

/** Black or white, whichever reads on this colour. */
export function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const light = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return light > 150 ? '#0b0f14' : '#ffffff';
}

/** A race number on its team's colour. */
export const plate = (number: number, [a]: readonly [string, string]): string => `<span class="plate" style="background:${esc(a)};color:${inkOn(a)}">${esc(number)}</span>`;
