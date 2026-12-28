// 开发时在控制台说的话：违反了规矩、查得出来的都说，写明是哪个元素；没毛病的一句不说；同一件事只说一次
import { eq, ok, sleep } from './lab.mjs'
export const T = new Map(), test = (name, f, ms = 20000) => T.set(name, [f, ms])
const says = (v, ...words) => { const l = v.said.filter(x => x.startsWith('kineko：')); ok(l.length === 1 && words.every(w => l[0].includes(w)), '没说，或者说得不对', v.said) }
for (const [id, name, words] of [['all', '自己写了改大小的过渡', ['Door "x"', 'transition: all', 'transition-colors']], ['far', '样子靠外层的选择器', ['Door "x"', '<h2>', 'color', 'rgb(0, 128, 0)']], ['same', '一页里两个同名的 Thing', ['/wrong/same', 'Thing', '"x"']]]) test(name, async open => { const v = await open('/wrong/' + id, { quiet: true }); await v.rest(); await sleep(1100); says(v, ...words); await sleep(500); says(v, ...words) })
test('点击里先干重活再跳转', async open => { const v = await open('/wrong/late', { quiet: true }); await v.rest(); await v.tap('#late'); await sleep(400); says(v, '才跳转', 'after') })
test('Door 里面再放 Thing：报错写明白', async open => { const v = await open('/tools', { quiet: true }); await v.rest(); await v.go('/wrong/nest'); await sleep(900); ok(v.said.some(x => x.includes('Thing 不能放在 Thing、Door 里面')), '没说', v.said); eq(await v.run(() => location.pathname), '/tools', '没退回来') })
test('一个网页两个 Stage', async open => { const v = await open('/chip?two', { quiet: true }); await sleep(400); ok(v.said.some(x => x.includes('两个 Stage')), '没说', v.said) })
test('来去表写在组件里面，每次渲染都是一张新表', async open => { const v = await open('/chip?inline', { quiet: true }); await v.rest(); for (let i = 0; i < 4; i++) { await v.run(() => lab.again()); await sleep(80) } says(v, '每次渲染都是一张新表', '写到组件外面') })
test('没毛病的，一句不说', async open => { for (const at of ['/wrong/good', '/kinds', '/tools', '/flow', '/twice', '/links']) { const v = await open(at); await v.rest(); await sleep(1100); eq(v.said, [], at) } })
