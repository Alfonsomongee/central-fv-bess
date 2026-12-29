/**
 * Texts of the pages whose code comes apart from the entry, next to the common ones. Only modules of those
 * pages import this file: from any other, it would bring them all back to the cover.
 */
import type { Locale } from "@vega/units";
import { messages, useLocale, type Messages } from ".";
import en from "./pages.en.json";
import es from "./pages.es.json";

export type PageMessages = Messages & typeof es;

export const pageMessages: Record<Locale, PageMessages> = { es: { ...messages.es, ...es }, en: { ...messages.en, ...en } };

export function usePageMessages(): PageMessages {
  return pageMessages[useLocale()];
}
