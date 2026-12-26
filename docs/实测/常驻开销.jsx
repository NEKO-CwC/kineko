// 24 张卡片各自带着一整页（120 行），比较几种藏法。跑法见同目录的 README。
import { Activity, memo, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

const mode = new URLSearchParams(location.search).get('mode');
let rowsRun = 0, effects = 0, setQuery;
const openers = [];

const Row = ({ i, tag }) => { rowsRun++; return <div className="row" data-tag={tag}><i className="pic" /><b>Track {i}</b><span>Someone</span><button>+</button></div>; };
function Page({ tag }) {
  useEffect(() => { effects++; return () => { effects--; }; }, []);
  return <div>{Array.from({ length: 120 }, (_, i) => <Row key={i} i={i} tag={tag} />)}</div>;
}
const StablePage = memo(Page);

function Card({ i, query }) {
  const [open, setOpen] = useState(false);
  openers[i] = setOpen;
  const page = {
    face: () => open && <Page tag={query} />,
    opacity: () => <div style={{ opacity: open ? 1 : 0 }}><Page tag={query} /></div>,
    hidden: () => <div style={{ display: open ? 'block' : 'none' }}><Page tag={query} /></div>,
    activity: () => <Activity mode={open ? 'visible' : 'hidden'}><Page tag={query} /></Activity>,
    stable: () => <Activity mode={open ? 'visible' : 'hidden'}><StablePage /></Activity>,
    cv: () => <div style={{ contentVisibility: open ? 'visible' : 'hidden' }}><StablePage /></div>,
  }[mode]();
  return <div className="card"><b>Album {i} {query}</b>{page}</div>;
}
function App() {
  const [query, set] = useState('');
  setQuery = set;
  return <div>{Array.from({ length: 24 }, (_, i) => <Card key={i} i={i} query={query} />)}</div>;
}
createRoot(document.getElementById('root')).render(<App />);

const median = a => a.sort((x, y) => x - y)[a.length >> 1];
const settle = async () => { let last = -1; while (last !== rowsRun) { last = rowsRun; await new Promise(r => setTimeout(r, 70)); } };
const time = async change => { const t = performance.now(); flushSync(change); document.body.offsetHeight; const ms = performance.now() - t; return ms; };
window.measure = async () => {
  await settle();
  const updates = [], opens = [];
  let now = 0, later = 0;
  for (let k = 0; k < 7; k++) {
    const before = rowsRun; updates.push(await time(() => setQuery(`q${k}`)));
    const mid = rowsRun; await settle(); now = mid - before; later = rowsRun - mid;
  }
  for (let k = 0; k < 5; k++) { opens.push(await time(() => openers[k](true))); await settle(); }
  return { update: median(updates), now, later, open: median(opens), effects };
};
