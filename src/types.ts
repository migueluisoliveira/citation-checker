export interface Law { id: string; name: string; short: string[]; source: string; complete: boolean; last: number; inserted: string[] }
export interface Court { id: string; name: string; short: string[]; source: string }
export interface Ruling { court: string; case: string; date: string }
export interface Index { asOf: string; laws: Law[]; courts: Court[]; rulings: Ruling[] }
export interface Sources { articles: { law: string; article: string }[]; rulings: Ruling[] }

/** `at` and `end` are places in the answer, so every verdict can be traced back to its words. */
interface Span { at: number; end: number }
export interface ArticleCite extends Span { kind: 'article'; law: string; from: string; to?: string; paragraph: boolean }
export interface RulingCite extends Span { kind: 'ruling'; case: string; court?: string; date?: { said: string; iso: string | null } }
/** Looks like a citation, but it can't be tied to one article or ruling. Always reported (ADR 004). */
export interface UnreadCite extends Span { kind: 'unread'; why: string }
export type Cite = ArticleCite | RulingCite | UnreadCite;

export type Verdict = 'in the sources' | 'not in the sources' | "doesn't exist" | "can't be checked";
export interface Judged { cite: Cite; verdict: Verdict; why: string }
