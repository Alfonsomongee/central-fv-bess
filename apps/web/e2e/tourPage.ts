import type { Locator, Page } from "@playwright/test";
import { readFileSync } from "node:fs";

interface ChapterTexts {
  readonly title: string;
  readonly beats?: readonly { readonly title: string }[];
}

/** Titles of the beats of the tour in the order in which they are told, from the cover's way in to the closing. */
export function beatTitles(locale: "es" | "en" = "es"): { readonly chapter: number; readonly beat: number; readonly title: string }[] {
  const file = new URL(`../src/story/chapters.${locale}.json`, import.meta.url);
  const { chapters } = JSON.parse(readFileSync(file, "utf8")) as { chapters: ChapterTexts[] };
  return chapters
    .slice(1, 6)
    .flatMap(({ title, beats = [] }, i) => [title, ...beats.map((b) => b.title)].map((text, beat) => ({ chapter: i + 1, beat, title: text })));
}

/** The beat that the scene, the hour and the address follow. */
export const activeBeat = (page: Page): Locator => page.locator(".beat[data-active]");
/** Its figure: painted large, or written under the two bands of money. */
export const activeFigure = (page: Page): Locator => activeBeat(page).locator(".beat__number, .bands__added dd");

export const FRAME_READY = '.scene[data-frame-ready="true"]';

/** Address of a beat. */
export const beatPath = (chapter: number, beat = 0, more = ""): string =>
  `/planta?paso=${chapter === 5 ? "cierre" : String(chapter)}${beat > 0 ? `&plano=${String(beat + 1)}` : ""}${more}`;
