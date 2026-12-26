// 对照组：同一个应用，完全不用我们的协议。普通链接，换页就拆旧的、建新的。
export const Stage = ({ children }) => children;
export const Pages = ({ location, children }) => <div key={location.pathname}>{children(location)}</div>;
let navigate = null;
export const thinLayer = router => { navigate = router; };
export const Door = ({ to, params }) => <div className="door"><a className="hit" href={to.url(params)} onClick={e => { e.preventDefault(); navigate(to.url(params)); }}><to.Face {...params} /></a></div>;
export const PageFace = ({ page, params }) => <div className="top"><page.Face {...params} /></div>;

import { A, withRouter } from './接别家路由.jsx';
export { A };
export const root = withRouter({ Stage, Pages, thinLayer });
