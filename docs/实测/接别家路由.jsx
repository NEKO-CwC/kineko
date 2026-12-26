// 把 React Router 接到协议上的一层，几个对照版本共用。
import { useEffect } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router';
export { Link as A };
export const withRouter = ({ Stage, Pages, thinLayer }) => ({ List, Song }) => {
  const One = () => <Song id={+useParams().id} />;
  const pages = at => <Routes location={at}><Route path="/song/:id" element={<One />} /><Route path="*" element={<List />} /></Routes>;
  function App() { const location = useLocation(), navigate = useNavigate(); useEffect(() => thinLayer(navigate), []); return <Pages location={location}>{pages}</Pages>; }
  return () => <BrowserRouter><Stage><App /></Stage></BrowserRouter>;
};
