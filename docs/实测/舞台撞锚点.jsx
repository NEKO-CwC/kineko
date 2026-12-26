// 让接上窗口的舞台，照锚点.jsx 的写法用起来：圆盘和顶栏从 always 交进去，一直在台上。门和页面用舞台撞反例.jsx 里那几个。
import { Anchor, page, Spot, Stage } from './舞台.jsx';
export { A, Door, PageFace } from './舞台撞反例.jsx';
export { Anchor, Spot };
export const rootWith = (always, { List, Song, song }) => { Object.assign(song, page(song.path, { Face: song.Face, View: ({ id }) => <Song id={+id} /> })); const pages = [song, page('/', { View: List })]; return () => <Stage pages={pages} always={always} />; };
