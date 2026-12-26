// 给 步数.mjs 用的应用：列表里同一首歌有两张卡片；歌的页面很长，有一个输入框，底下还能点去别的歌
import { createRoot } from 'react-dom/client';
import { Door, page, PageFace, Part, Stage } from 'kineko';

const names = { a: '夜车', b: '纸月亮', c: '退潮' }, card = 'flex items-center gap-4 rounded-2xl border bg-card p-3 w-72';
const song = page('/tracks/:id', {
  Face: ({ id }) => <><Part name="cover" className="size-12 rounded-xl bg-primary" /><Part name="title" className={open => (open ? 'text-4xl' : 'text-base')}>{names[id]}</Part></>,
  View: ({ id }) => <article className="min-h-full bg-background p-10"><PageFace className="flex items-center gap-6" />
    <input data-testid="note" className="mt-6 border p-2" />
    <ol className="mt-6">{Array.from({ length: 60 }, (_, i) => <li key={i} className="py-2">第 {i} 行</li>)}</ol>
    <section className="mt-6 flex gap-4">{Object.keys(names).filter(k => k !== id).map(k => <Door key={k} to={song} params={{ id: k }} data-testid={`next-${k}`} className={card} />)}</section></article>,
});
const home = page('/', { View: () => <main className="min-h-full bg-background p-10"><Door to={song} params={{ id: 'c' }} data-testid="home-1" className={card} /><div className="h-64" /><Door to={song} params={{ id: 'c' }} data-testid="home-2" className={card + ' ml-96'} /></main> });
createRoot(document.getElementById('root')).render(<Stage pages={[home, song]} className="bg-background text-foreground" />);
