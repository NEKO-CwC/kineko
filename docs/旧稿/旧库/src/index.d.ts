import type {
  ButtonHTMLAttributes,
  ComponentType,
  HTMLAttributes,
  JSX,
  ReactNode,
  Ref,
  RefObject,
} from 'react';

/** How a page is entered. The same way is played backwards when leaving. */
export type Lead = 'card' | 'anchor' | 'none';

/**
 * - `show`: entering or leaving
 * - `rest`: settled
 * - `ready`: rendered in the background, not opened yet
 * - `under`: covered by a page that was opened from one of its cards
 * - `sleep`: paused
 */
export type Phase = 'show' | 'rest' | 'ready' | 'under' | 'sleep';

/** Parameter names in a path: `'/users/:id/posts/:post'` → `'id' | 'post'`. */
export type ParamNames<Path extends string> = Path extends `${string}:${infer Rest}`
  ? Rest extends `${infer Name}/${infer Tail}`
    ? Name | ParamNames<Tail>
    : Rest
  : never;

/** Parameters of a path, always strings. */
export type Params<Path extends string> = string extends Path
  ? Record<string, string>
  : { [Name in ParamNames<Path>]: string };

type Args<Path extends string> = string extends Path
  ? [params?: Record<string, string | number>]
  : [ParamNames<Path>] extends [never]
    ? [params?: {}]
    : [params: Input<Path>];

type Input<Path extends string> = string extends Path
  ? Record<string, string | number>
  : { [Name in ParamNames<Path>]: string | number };

type View<Path extends string> = ComponentType<Params<Path>>;

export interface Speed {
  /** Playback rate. Larger is faster. Default `1`. */
  speed?: number;
}

export interface PageOptions<Path extends string = string> {
  /** The full page. Receives the path parameters as string props. */
  view: View<Path>;
  /** How this page looks as a card in other places. */
  card?: View<Path>;
  /** The parent page: where `back()` goes when there is no history, and which way pages slide. */
  up?: AnyPage | ((params: Params<Path>) => AnyPage | readonly [page: AnyPage, params: Record<string, string>]);
  /** `'none'` to skip the entrance, or a function returning Web Animations. Ignored when opened from a card. */
  enter?: 'none' | ((el: HTMLElement, context: { lead: Lead; from: string | null }) => Animation | Animation[] | void);
  /** Let a `data-part` arrive early. The numbers are progress of the page, from `0` to `1`. */
  between?: Record<string, readonly [start: number, end: number]>;
  /** What to do with a second click in the same place right after a switch. Default `'shake'`. */
  lock?: 'shake' | 'none' | 'clear';
  motion?: Speed;
}

export interface Page<Path extends string = string> extends PageOptions<Path> {
  readonly path: Path;
  /** The address of this page, including `base`. */
  url(...args: Args<Path>): string;
}

/** Any page, whatever its path. */
export type AnyPage = Page<any>;

/** Defines a page. Call it outside of components. `page('*', …)` matches everything else. */
export function page<const Path extends string>(path: Path, options: PageOptions<Path>): Page<Path>;

export interface StageProps extends HTMLAttributes<HTMLDivElement> {
  /** All pages, matched in order. */
  pages: readonly AnyPage[];
  /** One element shared by every page. It moves to the `Spot` of the current page. */
  anchor?: ReactNode;
  /** Content that stays put while pages change. */
  fixed?: ReactNode;
  /** Beats per minute for `useBeat`. `0` stops it. Default `60`. */
  beat?: number;
  motion?: Speed & {
    /** How far a page slides when the whole page changes, in pixels. Default `28`. */
    distance?: number;
  };
  /** Address prefix, for example `'/app'`. */
  base?: string;
}

/** The root of the application. Use one. */
export function Stage(props: StageProps): JSX.Element;

type Target<Path extends string> = [ParamNames<Path>] extends [never]
  ? { params?: {} }
  : string extends Path
    ? { params?: Record<string, string | number> }
    : { params: Input<Path> };

export type DoorProps<Path extends string = string> = Omit<HTMLAttributes<HTMLDivElement>, 'children'> &
  Target<Path> & {
    /** The page to open. */
    to: Page<Path>;
    /** Default `'card'`. */
    lead?: Lead;
    /** Default: the `card` of the target page. */
    children?: ReactNode;
    /** Render the target page in the background before it is opened. Default `true`. */
    prepare?: boolean;
    motion?: Speed;
    ref?: Ref<HTMLDivElement>;
  };

/** An entrance to a page. It is a real link. */
export function Door<Path extends string>(props: DoorProps<Path>): JSX.Element;

/** Where the opened card lands inside `view`. */
export function Landing(props: HTMLAttributes<HTMLDivElement>): JSX.Element;

export type SpotProps =
  | ({ onPress: () => void } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'type'>)
  | ({ onPress?: undefined } & HTMLAttributes<HTMLElement>);

/** The place this page leaves for the `anchor`. */
export function Spot(props: SpotProps): JSX.Element;

export interface GoOptions {
  /** Default `'none'`. */
  lead?: 'anchor' | 'none';
  /** Replace the current history entry instead of adding one. Default `false`. */
  replace?: boolean;
}

/** Go forward to a page. */
export function go<Path extends string>(
  page: Page<Path>,
  ...args: [ParamNames<Path>] extends [never] ? [params?: {}, options?: GoOptions] : [params: Input<Path>, options?: GoOptions]
): void;

/** Go back. A page that was opened directly goes to its `up`, or to `/`. */
export function back(): void;

/** In a `card`: whether it is open. */
export function useOpen(): boolean;

/** The current page. Works inside `fixed` and `anchor`. */
export function useCurrentPage(): { page: AnyPage; params: Record<string, string> };

/** The phase of the page this component is in, or of the current page inside `fixed` and `anchor`. */
export function usePhase(): Phase;

/** Play an animation on every beat, or every few beats, without rendering. */
export function useBeat(ref: RefObject<Element | null>, keyframes: Keyframe[] | PropertyIndexedKeyframes, beats?: number): void;
