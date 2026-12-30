import type { ComponentPropsWithoutRef, ComponentPropsWithRef, ComponentType, JSX, ReactNode } from 'react';

// ---- The table: every page, why it is there, where one comes from ----

type Name<T> = Extract<keyof T, string>;
type PathParams<P> = P extends `${string}:${infer K}/${infer R}` ? { [k in K]: string } & PathParams<`/${R}`> : P extends `${string}:${infer K}` ? { [k in K]: string } : {};
type QueryParams<Q> = Q extends `${infer H}&${infer R}` ? QueryParams<H> & QueryParams<R> :
  Q extends `${string}=:${infer K}` ? { [k in K]: string } : {};
type Params<P> = P extends `${infer Path}?${infer Q}` ? PathParams<Path> & QueryParams<Q> : PathParams<P>;
type ParamsOf<T, K extends keyof T> = Params<T[K] extends { path: infer P } ? P : never>;
type Row<N extends string> = Way | { in: Way; back: N };

/** One page of the table. */
export type Page<T, K extends keyof T> = {
  /** Starts with `/`. `:id` matches one segment and is passed to `page` and `card` as a prop. A fixed word wins over a parameter. Declared query parameters such as `?id=:id` also identify a page. */
  path: string;
  /** What a visitor comes here to do, in one sentence. No two pages may say the same. */
  why: string;
  page: ComponentType<ParamsOf<T, K>>;
  /** Skip automatic preparation with false. Explicit prepare() still works. */
  ahead?: boolean;
  /** The card of this page: drawn by a `Door` that leads here, and by its own `Spot` when no card came in. */
  card?: ComponentType<ParamsOf<T, K>>;
  /**
   * The pages one comes from, and how the two relate. Going back runs the same way in reverse.
   * `direct` is what happens when the address is opened directly; `back` is where the visitor returns to then, `null` for the outermost page.
   * `'*'` stands for every page that is not listed. `{ in, back }` sends the visitor somewhere else than the page they came from.
   */
  ways: { direct: { in: Way; back: Exclude<Name<T>, K> | null } } & (T[K] extends { ways: infer W } ? { [w in keyof W]: w extends 'direct' ? unknown : w extends Name<T> | '*' ? Row<Name<T>> : never } : unknown);
};

/** Something that stays while pages come and go. */
export interface Resident<T> {
  /** Why it stays, in one sentence. */
  why: string;
  thing: ComponentType;
  /** The pages that have a `Spot` for it, `'missing'` included. It fades out on the others. */
  on: readonly (Name<T> | 'missing')[];
  /** Lets it follow a value: `follow(beat(1000), (b) => ({ scale: 1 + 0.02 * b }))`. */
  moves?: Moves;
  /** Vertical lift in CSS pixels while changing pages. Negative values bend downwards. */
  arc?: number | { height: number; bounce?: number };
}

export interface Site<T = any> {
  /** The address of a page, `base` included. */
  href<K extends Name<T>>(name: K, ...params: {} extends ParamsOf<T, K> ? [] : [params: ParamsOf<T, K>]): string;
}

/** Writes down every page of the site. Call it once, outside of components, and hand the result to `Stage`. */
export function pages<const T extends { [K in keyof T]: Page<T, K> }>(
  pages: T,
  more?: {
    /** The directory the site lives in, for example `'/blog/'`. Default `'/'`. */
    base?: string;
    things?: Record<string, Resident<T>>;
    /** Shown when an address that no page matches is opened directly. */
    missing?: { why: string; page: ComponentType; back: Name<T>; in?: Way };
    /** Takes the place of a page that throws while rendering. Without it, the visitor is sent back. */
    broken?: { why: string; page: ComponentType };
  },
): Site<T>;

// ---- How two pages relate ----

/** How two pages relate. Call it to change the feel of this one path: `grow({ slow: 1.4 })`. */
export interface Way {
  (feel: Feel): Way;
  readonly kind: string;
}

/** The page is this card: the `Door` grows into it, and going back returns it to its place. */
export const grow: Way;
/** The two pages stand side by side. Left and right follow the order of the table, or `rel="prev"` on a link between pages of the same kind. */
export const beside: Way;
/** One level further in: the page floats up. */
export const rise: Way;
/** Something that stays leads: the old page shrinks towards it, and the new content spreads out from it. */
export function along(thing: string, feel?: Feel): Way;
/** Your own: the new page comes in from `enter`, the old one goes to `leave`. */
export function way(ends: { enter?: End; leave?: End }): Way;

export interface End {
  /** Pixels, or a share of the page such as `'100%'`. */
  x?: number | `${number}%`;
  y?: number | `${number}%`;
  scale?: number;
  opacity?: number;
}

export interface Feel extends Partial<Omit<Manners, 'press' | 'panel' | 'side'>> {
  /** How many times slower than usual. Default `1`. */
  slow?: number;
  /** The law of motion. `'glide'` starts softer and turns wider. Default `'spring'`. */
  law?: 'spring' | 'glide' | Law;
  /** Whether a second click in the same place counts right after the page has changed. Default `false`. */
  repeat?: boolean;
}

/** Your own law of motion. Times are milliseconds on the clock of the engine. */
export type Law = (start: {
  /** Where it is, how fast it moves in units per millisecond, how fast that changes, and where it goes. */
  from: number;
  v: number;
  a: number;
  to: number;
  /** When it starts. */
  t0: number;
  /** Stiffness: larger is faster. */
  k: number;
  /** Close enough to count as there. */
  eps: number;
}) => {
  at(time: number): number;
  vel(time: number): number;
  /** The time from which it stands still. */
  rest: number;
};

/** How things enter, leave and answer. */
export interface Manners {
  /** How much a card shrinks while it is pressed, 12 pixels at most. `0` turns it off. Default `0.02`. */
  press: number;
  /** How far a `Thing` dips when it is clicked and its destination is not known yet. Default `0.06`. */
  answer: number;
  /** `rise`: pixels a page floats up as it enters. Going back reverses it. Default `12`. */
  page: number;
  /** `beside`: how far a page comes in from the side, in pixels, or as a share of its width such as `'100%'`. Default `96`. */
  beside: number | `${number}%`;
  /** `along`: scale the old page shrinks to. Default `0.94`. */
  shrink: number;
  /** Milliseconds after the click before the content of the new page starts to enter. Default `50`. */
  after: number;
  /** Opacity the current page fades to while the next one is still rendering, after a click on a plain link. Default `0.4`. */
  dim: number;
  /** Pixels a `Panel` travels as it enters from the top or the bottom. Default `12`. */
  panel: number;
  /** Pixels a `Panel` travels as it enters from the left or the right. Default `48`. */
  side: number;
  /** Scale of a `Thing` as it fades out. Default `0.96`. */
  gone: number;
  /** Milliseconds the first mover has to itself before the others start. Default `50`. */
  head: number;
  /** How fast the start spreads outwards, in pixels per millisecond. Default `6`. */
  speed: number;
  /** The last one starts within this many milliseconds. Default `160`. */
  cap: number;
}

// ---- Components ----

export interface StageProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
  /** What `pages()` returned. */
  pages: Site;
  /** Components that render nothing, for example to call `useStage`. */
  children?: ReactNode;
  /** Slows every motion down, your own CSS transitions and animations included. Default `1`. */
  slow?: number;
  /** How many visited pages to keep besides the current one. Default `5`. */
  keep?: number;
  /** Render the pages of visible links in the background, the six nearest to the pointer. Default `true`. */
  ahead?: boolean;
  /** How the whole site moves. What a single way says for itself comes first. */
  manners?: Partial<Manners> & Pick<Feel, 'slow' | 'law' | 'repeat'>;
}

/** The root of the application. Use one. */
export function Stage(props: StageProps): JSX.Element;

export interface DoorProps extends Omit<ComponentPropsWithRef<'div'>, 'id'> {
  /** The page it opens. */
  href: string;
  /** Matches `of` of the `Spot` on the page it opens. Defaults to the path of `href` and the query parameters declared in the page table. */
  id?: string;
  /** Name of the link. Defaults to the first heading inside, then to the text, then to the `alt` of an image. */
  'aria-label'?: string;
  /** Defaults to the `card` of the page it opens. */
  children?: ReactNode;
}

/** A card that grows into the page at `href`. It is a real link. */
export function Door(props: DoorProps): JSX.Element;

export interface SpotProps extends ComponentPropsWithRef<'div'> {
  /** What sits here: the name of something that stays, or the `id` of a `Door` or a `Thing`. Defaults to the card of this page. */
  of?: string;
  /** Data for the card in this spot, or its stand-in when opened directly. */
  data?: unknown;
  /** Shown while nothing sits here, for example when the address is opened directly. Defaults to the `card` of this page when `of` is left out. */
  children?: ReactNode;
}

/** The place on a page where something comes to rest. Size it with CSS. */
export function Spot(props: SpotProps): JSX.Element;

/** The page `Back` leads to. */
export interface Destination {
  readonly name: string;
  readonly why: string;
  readonly href: string;
  /** The `:id` parts of that page's address. */
  readonly params: Readonly<Record<string, string>>;
}

export interface BackProps extends Omit<ComponentPropsWithRef<'a'>, 'href' | 'children'> {
  children?: ReactNode | ((to: Destination) => ReactNode);
}

/** A link back to the page the visitor came from, following the table. Renders nothing where there is no way back. */
export function Back(props: BackProps): JSX.Element | null;

export interface ThingProps {
  /** Why it is there, in one sentence. */
  why: string;
  /** Matches `of` of a `Spot` on another page. Unique within a page. */
  id: string;
  /**
   * Who leads when several things move at once; the others start later the farther away they are. Default `'primary'`.
   * `anchor` leads and stays on top. Without one, what was clicked leads, then the `primary` nearest to the centre. `backdrop` never waits.
   */
  role?: 'anchor' | 'primary' | 'secondary' | 'backdrop';
  children: ReactNode;
}

/** An element of a page that travels to the `Spot` of the same name on the next one, and returns. */
export function Thing(props: ThingProps): JSX.Element;

export interface PanelProps extends ComponentPropsWithRef<'div'> {
  /** Why it opens, in one sentence. */
  why: string;
  open: boolean;
  /** The side it enters from and leaves to. Default `'bottom'`. */
  from?: 'top' | 'right' | 'bottom' | 'left';
  children: ReactNode;
}

/** A part of a page that opens and closes. Its state is kept while it is closed. */
export function Panel(props: PanelProps): JSX.Element;

// ---- Following a value ----

/** What a value looks like. Added to where the element is and how large it is anyway. */
export interface Look {
  scaleX?: number;
  scaleY?: number;
  /** Pixels. */
  x?: number;
  y?: number;
  scale?: number;
  /** Degrees. */
  rotate?: number;
  opacity?: number;
  brightness?: number;
}

/** A function of time known in advance. What follows it keeps moving while the main thread is busy. */
export interface Source {
  at(time: number): number;
  vel(time: number): number;
  readonly rest: number;
  readonly period: number;
}

export interface LiveValue {
  read(): number;
  wake(resume: () => void): () => void;
}
export function usePageScroll(axis?: 'x' | 'y'): LiveValue;
export function useSpotData<T = unknown>(): T | undefined;

export interface Moves {
  readonly value: Source | LiveValue | (() => number);
  readonly as: (value: number) => Look;
}

/** For `moves` in the table. A function is called once per frame. */
export function follow(value: Source | LiveValue | (() => number), as: (value: number) => Look): Moves;

export interface FollowProps extends Omit<ComponentPropsWithRef<'div'>, 'children'> {
  /** A source, a function called once per frame, or a number, which is glided to whenever it changes. */
  value: Source | LiveValue | (() => number) | number;
  as: (value: number) => Look;
  children?: ReactNode;
}

/** A block that follows a value without rendering again. */
export function Follow(props: FollowProps): JSX.Element;

/** `1` on every beat, falling to `0` before the next. `origin` is a time at which a beat falls, on the clock of `performance.now()`. */
export function beat(period: number, origin?: number): Source;

/** Repeats every `period` milliseconds. `shape` receives the phase from `0` to `1`; phase `0` falls on `origin`. */
export function cycle(period: number, shape?: (phase: number) => number, origin?: number): Source;

/** Any function of time in milliseconds. `rest`: the time from which it no longer changes. */
export function func(at: (time: number) => number, options?: { rest?: number; period?: number }): Source;

// ---- Hooks ----

/** Inside a `Door` or a `Spot`: `true` from the click that opens the card until the card is back in place. */
export function useOpen(): boolean;

/** `true` once this page has arrived and everything has come to rest, `false` again when the visitor leaves. */
export function useSettled(): boolean;

/**
 * Inside a page: the address of that page, query included. It does not change after the visitor leaves.
 * Anywhere else, `Stage` or not: the address of the page in front.
 */
export function useUrl(): URL;

/** Goes to a page from your own code. Works anywhere, also in browsers without the Navigation API. `replace`: leaves no step in the history. */
export function navigate(url: string | URL, options?: { replace?: boolean }): void;

/** The stage around this component. */
export function useStage(): StageHandle;

export interface StageHandle {
  /** Renders a page in the background. The last six are kept, apart from those picked by `ahead`. */
  prepare(url: string | URL): void;
  /** Runs `work` once the first frame of the motion is on screen. */
  after(work: () => void): void;
}
