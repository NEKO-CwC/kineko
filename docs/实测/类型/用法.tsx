// 类型对不对：照使用文档的写法都能过，写错的都报错。@ts-expect-error 的下一行必须报错
import { lazy, useRef } from 'react';
import { back, Door, go, Landing, page, Spot, Stage, useBeat, useCurrentPage, useOpen, usePhase } from 'kineko';

const Card = ({ id }: { id: string }) => <h2 data-part="title">{useOpen() ? id : 'closed'}</h2>;
const View = ({ id }: { id: string }) => <Landing className={id} />;

const home = page('/', { view: () => <main /> });
const recipe = page('/recipes/:id', {
  view: View,
  card: Card,
  up: home,
  between: { photo: [0, 0.6] },
  motion: { speed: 1.2 },
  lock: 'clear',
});
const step = page('/steps/:dish/:n', {
  view: ({ dish, n }) => <p>{dish.toUpperCase() + n}</p>,
  up: ({ dish }) => [recipe, { id: dish }],
  enter: (el, { lead, from }) => el.animate([{ opacity: 0 }, { opacity: 1 }], lead === 'card' || from ? 200 : 400),
});
const about = page('/about', { view: lazy(async () => ({ default: () => <p>about</p> })), enter: 'none' });
const rest = page('*', { view: () => <p>404</p> });

const urls: string[] = [home.url(), recipe.url({ id: 'ramen' }), step.url({ dish: 'ramen', n: 2 })];
// @ts-expect-error 少了参数
recipe.url();
// @ts-expect-error 参数名写错了
recipe.url({ name: 'ramen' });
// @ts-expect-error 没有这个选项
page('/x', { view: () => null, card2: Card });
// @ts-expect-error view 要的参数，路径里没有
page('/x', { view: View });

function Bar() {
  const { page: current, params } = useCurrentPage();
  const phase = usePhase();
  return <nav data-phase={phase} aria-current={current === home ? 'page' : undefined}>{params.id}</nav>;
}

function Dot() {
  const ref = useRef<HTMLSpanElement>(null);
  useBeat(ref, [{ scale: 1 }, { scale: 1.4 }], 2);
  return <span ref={ref} />;
}

export const app = (
  <Stage pages={[home, recipe, step, about, rest]} anchor={<Dot />} fixed={<Bar />} beat={120} base="/app" motion={{ speed: 1, distance: 28 }} className="x">
    {null}
  </Stage>
);

export const doors = (
  <main>
    <Door to={recipe} params={{ id: 'ramen' }} className="grid" aria-label="拉面" prepare={false} motion={{ speed: 1.5 }} data-testid="x" />
    <Door to={home} lead="anchor">首页</Door>
    {/* @ts-expect-error 少了参数 */}
    <Door to={recipe} />
    {/* @ts-expect-error 没有这种切换方式 */}
    <Door to={home} lead="slide" />
    <Spot className="size-40" />
    <Spot aria-label="返回" onPress={back} disabled />
  </main>
);

go(home);
go(home, {}, { lead: 'anchor' });
go(recipe, { id: 'ramen' }, { replace: true });
// @ts-expect-error 少了参数
go(recipe);
// @ts-expect-error go 不能从卡片展开
go(home, {}, { lead: 'card' });

export { urls };
