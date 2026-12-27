import type { ComponentPropsWithoutRef, ComponentPropsWithRef, JSX, ReactNode } from 'react';

/** How things enter, leave and answer. */
export interface Manners {
  /** How much a card shrinks while it is pressed, 12 pixels at most. `0` turns it off. Default `0.02`. */
  press: number;
  /** How far a `Thing` dips when it is clicked and its destination is not known yet. Default `0.06`. */
  answer: number;
  /** Pixels a page floats up as it enters. Leaving goes the same way, going back reverses it. Default `12`. */
  page: number;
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

export interface StageProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
  /**
   * What to show at an address. Return `null` for addresses the browser should handle itself.
   * Define it outside of components, or wrap it in `useCallback`. It is also called outside of rendering: no hooks in it.
   */
  view: (url: URL) => ReactNode;
  /** `Thing`s that exist on every page, and components that render nothing. */
  children?: ReactNode;
  /** Slows every motion down, your own CSS transitions and animations included. Default `1`. */
  slow?: number;
  /** How many visited pages to keep besides the current one. Default `5`. */
  keep?: number;
  /** Render the pages of visible links in the background. Default `true`. */
  ahead?: boolean;
  /**
   * Which addresses are pages of the same kind: `/dishes/1` and `/dishes/2` by default, where everything after the first digit of a segment is ignored.
   * A page that was never visited is guessed from one of its kind that was.
   */
  kind?: (pathname: string) => string;
  manners?: Partial<Manners>;
}

/** The root of the application. Use one. */
export function Stage(props: StageProps): JSX.Element;

export interface DoorProps extends Omit<ComponentPropsWithRef<'div'>, 'id'> {
  /** Matches `of` of the `Spot` on the page it opens. */
  id: string;
  /** The page it opens. */
  href: string;
  /** Name of the link. Defaults to the first heading inside, or to all the text. */
  'aria-label'?: string;
  children: ReactNode;
}

/** A card that grows into the page at `href`. It is a real link. */
export function Door(props: DoorProps): JSX.Element;

export interface SpotProps extends ComponentPropsWithRef<'div'> {
  /** The `id` of the `Door` or `Thing` that sits here. */
  of: string;
  /** Shown while nothing sits here, for example when the address is opened directly. */
  children?: ReactNode;
}

/** The place on a page where a `Door` or a `Thing` comes to rest. Size it with CSS. */
export function Spot(props: SpotProps): JSX.Element;

export interface ThingProps {
  /** Matches `of` of a `Spot`. Unique within a page, or in the whole application when written directly in `Stage`. */
  id: string;
  /**
   * Who leads when several things move at once; the others start later the farther away they are. Default `'primary'`.
   * `anchor` leads and stays on top. Without one, what was clicked leads, then the `primary` nearest to the centre. `backdrop` never waits.
   */
  role?: 'anchor' | 'primary' | 'secondary' | 'backdrop';
  children: ReactNode;
}

/** An element that travels between pages. Written directly in `Stage` it exists on every page; written in a page it belongs to that page. */
export function Thing(props: ThingProps): JSX.Element;

export interface PanelProps extends ComponentPropsWithRef<'div'> {
  open: boolean;
  /** The side it enters from and leaves to. Default `'bottom'`. */
  from?: 'top' | 'right' | 'bottom' | 'left';
  children: ReactNode;
}

/** A part of a page that opens and closes. Its state is kept while it is closed. */
export function Panel(props: PanelProps): JSX.Element;

/** Inside a `Door` or a `Spot`: `true` from the click that opens the card until the card is back in place. */
export function useOpen(): boolean;

/** The current address. Works outside of `Stage` too. */
export function useUrl(): URL;

/** The stage around this component. */
export function useStage(): StageHandle;

export interface StageHandle {
  /** Renders a page in the background. */
  prepare(url: string | URL): void;
  /** Runs `work` once the first frame of the motion is on screen. */
  after(work: () => void): void;
  /** One property of a `Thing` written directly in `Stage`, to put rules on. */
  cell(id: string, name: 'x' | 'y' | 'scale' | 'rotate' | 'opacity' | 'brightness'): Cell;
  readonly engine: Engine;
}

/** A number the engine keeps: a property of an element, or a named value. */
export interface Cell {
  readonly name: string;
}

export interface Engine {
  /** The clock of every motion, in milliseconds. Runs slower with `slow`. */
  now(): number;
  /** Starts an action. Everything it feeds and every rule it adds is undone when it ends. `decor` pauses under reduced motion. */
  begin(options?: { name?: string; purpose?: 'transition' | 'decor' }): Action;
  /** A named value. The same name returns the same value. */
  value(name: string, options?: { initial?: number }): Cell;
}

export interface Action {
  /** Hands a value to a source: a function of time, something read every frame, or a number. The first number is glided to, later ones are set at once. */
  feed(cell: Cell, source: Source | LiveSource | number): this;
  /** Lets `on` depend on other values. */
  rule(
    rule: { on: Cell; inputs?: readonly Cell[] } & (
      | { op: 'add' | 'mul'; fn: (...values: number[]) => number }
      | { op: 'clamp'; fn: (...values: number[]) => readonly [min: number, max: number] }
    ),
  ): { drop(): void };
  end(): void;
}

/** A function of time known in advance. Motions that read it keep running while the main thread is busy. */
export interface Source {
  at(time: number): number;
  vel(time: number): number;
  readonly rest: number;
  readonly period: number;
}

/** A value that is only known now, such as volume. Read once per frame on the main thread. */
export interface LiveSource {
  read(time: number): number;
}

/** Repeats every `period` milliseconds. `shape` receives the phase from `0` to `1`; phase `0` falls on `origin`, a time on the clock of `engine.now()`. */
export function cycle(period: number, shape?: (phase: number) => number, origin?: number): Source;

/** Any function of time in milliseconds. `rest`: the time from which it no longer changes. */
export function func(at: (time: number) => number, options?: { rest?: number; period?: number }): Source;
