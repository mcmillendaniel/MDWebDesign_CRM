import { Routes, Route, Link } from 'react-router-dom';
import ListPage from './pages/ListPage.jsx';
import ProspectPage from './pages/ProspectPage.jsx';

export default function App() {
  return (
    <div className="min-h-screen">
      <header className="bg-slate-900 text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link to="/" className="text-lg font-semibold tracking-tight">
            MD Web Design <span className="text-sky-400">CRM</span>
          </Link>
          <span className="text-xs text-slate-400">prospect scanner &amp; pipeline</span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Routes>
          <Route path="/" element={<ListPage />} />
          <Route path="/prospect/:id" element={<ProspectPage />} />
        </Routes>
      </main>
    </div>
  );
}
