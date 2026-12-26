// 同一张活卡片来回搬。里面有填到一半的字、选中的几个字、一直在转的动画、自己的状态、自己的定时器
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Door, page, PageFace, Stage } from 'kineko';
const n = window.n = { 建: 0, 拆: 0 };
const Face = ({ id }) => { const [me] = useState(() => (id === 'x' && n.建++, Math.random())), [x, set] = useState(0); if (id === 'x') { window.me = me; window.add = () => set(v => v + 1); } useEffect(() => () => { if (id === 'x' && !document.querySelector('#text')) n.拆++; }, []); return <><b>{id}</b>{id === 'x' && <><input id="text" /><i id="spin" style={{ display: 'inline-block', width: 20, height: 20, background: 'red', animation: 'turn 1000s linear infinite' }} /><em id="count">{x}</em></>}</>; };
const song = page('/s/:id', { Face, View: () => <main style={{ minHeight: '100%', background: '#fff', padding: 80 }}><PageFace style={{ display: 'flex', gap: 20, fontSize: 40 }} /><p>正文</p></main> });
function Home() { const [ids, set] = useState(['a', 'b', 'x', 'c']), [t, tick] = useState(0); window.edit = f => set(f); window.tick = () => tick(v => v + 1); return <main style={{ padding: 40 }}><p>{t}</p>{ids.map(id => <Door key={id} to={song} params={{ id }} data-testid={id} style={{ display: 'flex', gap: 8, padding: 12, border: '1px solid #ccc', margin: 8 }} />)}</main>; }
document.head.append(Object.assign(document.createElement('style'), { textContent: '@keyframes turn{to{rotate:360000deg}}' }));
createRoot(document.getElementById('root'), { onUncaughtError: e => (window.bad ??= []).push(String(e)), onCaughtError: e => (window.bad ??= []).push(String(e)) }).render(<Stage pages={[page('/', { View: Home }), song]} />);
