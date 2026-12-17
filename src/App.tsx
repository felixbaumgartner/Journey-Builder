import { useEffect } from 'react';
import { useStore } from './lib/store';
import { Home } from './components/Home';
import { Builder } from './components/Builder';
import { Toasts, ConfirmDialog } from './components/ui';
import { CommandPalette, ShortcutsDialog, TemplateGallery } from './components/Dialogs';

export default function App() {
  const st = useStore();
  useEffect(() => { document.documentElement.dataset.theme = st.theme; }, [st.theme]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (st.currentId) return;
      const t = e.target as HTMLElement; const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); st.set({ cmdkOpen: true }); }
      else if (e.key === '?' && !typing) st.set({ shortcutsOpen: true });
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [st.currentId]);
  // open the flagship journey on first load so the tool opens mid-use
  useEffect(() => {
    let seen = false;
    try { seen = !!sessionStorage.getItem('js-opened'); sessionStorage.setItem('js-opened', '1'); } catch { /* storage blocked */ }
    if (!st.currentId && !seen) { const j = st.journeys.find(x => x.status === 'live'); if (j) st.openJourney(j.id); }
  }, []);
  return (
    <>
      {st.currentId && st.cur() ? <Builder /> : <Home />}
      {st.cmdkOpen && <CommandPalette />}
      {st.shortcutsOpen && <ShortcutsDialog />}
      {st.templatesOpen && <TemplateGallery />}
      <ConfirmDialog />
      <Toasts />
    </>
  );
}
