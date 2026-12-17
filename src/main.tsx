import React from 'react';
import { createRoot } from 'react-dom/client';
import '@xyflow/react/dist/style.css';
import './styles.css';
import App from './App';

class Boundary extends React.Component<{ children: React.ReactNode }, { err: any }> {
  state = { err: null as any };
  static getDerivedStateFromError(err: any) { return { err }; }
  render() {
    if (this.state.err) return (
      <div style={{ padding: 40, fontFamily: 'system-ui' }}>
        <h2>Something went wrong</h2><p style={{ color: '#64748b' }}>{String(this.state.err?.message || this.state.err)}</p>
        <button onClick={() => { try { localStorage.removeItem('journey-studio-v3'); } catch {} location.reload(); }}>Reset workspace and reload</button>
      </div>
    );
    return this.props.children;
  }
}
createRoot(document.getElementById('root')!).render(<Boundary><App /></Boundary>);
