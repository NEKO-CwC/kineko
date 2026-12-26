// 让接上窗口的舞台，照协议反例.jsx 的写法用起来，拿同一批反例去撞它。
import { Door as RealDoor, page, PageFace as RealFace, Stage } from './舞台.jsx';
export const Door = props => <RealDoor className="door" {...props} />;
export const PageFace = props => <RealFace className="top" {...props} />;
export const A = ({ to, ...rest }) => <a href={to} {...rest} />;
export const root = ({ List, Song, song }) => { Object.assign(song, page(song.path, { Face: song.Face, View: ({ id }) => <Song id={+id} /> })); const pages = [song, page('/', { View: List })]; return () => <Stage pages={pages} />; };
