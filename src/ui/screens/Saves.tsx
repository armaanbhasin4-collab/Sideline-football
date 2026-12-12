import { useEffect, useState } from 'react';
import { useW } from '../state';
import { listSaves, deleteSave, exportWorld, type SaveMeta } from '../../store/db';
import { RULESETS } from '../../data/ruleset2026';
import { DATA } from '../../sim/world';
import { FBS_SIZES, FCS_SIZES, fbsPlayoffSize, fcsPlayoffSize, setPlayoffSize } from '../../sim/bracket';
import { fieldRule } from '../components/honors';

const CAREER_NOTE: Record<number, string> = { 4: 'Four-team era: two New Year\'s Six bowls host the semifinals (rotating each year), the other four are major bowls.', 8: 'Quarterfinals at four New Year\'s Six bowls, semifinals at the other two.', 12: 'The 2026 format. All six New Year\'s Six bowls are playoff games.', 16: 'Eight campus first-round games, then the New Year\'s Six.', 24: 'Two campus rounds and no conference championship games.' };

export function SavesScreen() {
  const { w, save, load, newCareer, prefs, setPrefs, bump, toast } = useW();
  const [newAsk, setNewAsk] = useState(false);
  const [del, setDel] = useState<string | null>(null);
  const [saves, setSaves] = useState<SaveMeta[]>([]);
  const [name, setName] = useState('');
  const refresh = () => listSaves().then(setSaves).catch(() => setSaves([]));
  useEffect(() => { refresh(); }, []);
  const rs = RULESETS[w.rulesetId];
  const download = () => { const url = URL.createObjectURL(exportWorld(w)); const a = document.createElement('a'); a.href = url; a.download = `sideline-${w.seed}-${w.season}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000); };
  return (
    <div>
      <h2>Saves & settings</h2>
      <div className="grid2">
        <div className="card"><h3>Save</h3>
          <div className="row"><input placeholder="Save name (optional)" value={name} onChange={(e) => setName(e.target.value)} /><button className="primary" onClick={() => save('manual', name || undefined).then(refresh)}>Save now</button><button onClick={download}>Export to file</button></div>
          <p className="muted" style={{ fontSize: 12 }}>Autosaves happen after each advance. Saves live in this browser's IndexedDB; export a file to back up or move a career. (Some embedded viewers block storage or downloads; run it locally with <code>npm run dev</code> for full save support.)</p>
          <div className="row" style={{ marginTop: 8 }}>{newAsk ? <><span>Save this career and open the new-career screen?</span><button className="primary small" onClick={() => newCareer()}>Yes, start another</button><button className="small" onClick={() => setNewAsk(false)}>Cancel</button></> : <button onClick={() => setNewAsk(true)}>Start another career</button>}</div>
          <p className="muted" style={{ fontSize: 12 }}>Each career keeps its own autosave, so you can run several side by side and load any of them below.</p>
          <h3>Saved games</h3>
          <table><thead><tr><th>Name</th><th>Season</th><th>School</th><th>Kind</th><th>Updated</th><th /></tr></thead><tbody>
            {saves.map((s) => <tr key={s.id}><td>{s.name}</td><td>{s.season}</td><td>{s.school} {s.role}</td><td>{s.kind}</td><td>{new Date(s.updated).toLocaleString()}</td>
              <td><button className="small" onClick={() => load(s.id)}>Load</button> {del === s.id ? <><button className="small primary" onClick={() => deleteSave(s.id).then(() => { setDel(null); refresh(); })}>Confirm delete</button> <button className="small" onClick={() => setDel(null)}>Keep</button></> : <button className="small" onClick={() => setDel(s.id)}>Delete</button>}</td></tr>)}
          </tbody></table></div>
        <div className="card"><h3>Display</h3>
          <div className="slider"><span>Animation speed</span><input type="range" min={0.5} max={3} step={0.25} value={prefs.animSpeed} onChange={(e) => setPrefs({ ...prefs, animSpeed: +e.target.value })} /><span>{prefs.animSpeed}×</span></div>
          <label className="row" style={{ marginTop: 6 }}><input type="checkbox" checked={prefs.reducedMotion} onChange={(e) => setPrefs({ ...prefs, reducedMotion: e.target.checked })} /> Reduced motion (show end positions without animation)</label>
          <label className="row" style={{ marginTop: 6 }}><input type="checkbox" checked={prefs.autoReveals !== false} onChange={(e) => setPrefs({ ...prefs, autoReveals: e.target.checked })} /> Play CFP rankings reveals and award shows when they happen</label>
          <div className="row" style={{ marginTop: 6 }}>Play-calling detail: <div className="tabs" style={{ margin: 0 }}>{(['basic', 'advanced'] as const).map((d) => <button key={d} className={prefs.detail === d ? 'on' : ''} onClick={() => setPrefs({ ...prefs, detail: d })}>{d}</button>)}</div></div>
          <h3 style={{ marginTop: 14 }}>Playoff format</h3>
          {(['FBS', 'FCS'] as const).map((sub) => { const cur = sub === 'FBS' ? fbsPlayoffSize(w) : fcsPlayoffSize(w); return <div key={sub} style={{ marginBottom: 8 }}>
            <div className="row">{sub}: <div className="tabs" style={{ margin: 0 }}>{(sub === 'FBS' ? FBS_SIZES : FCS_SIZES).map((n) => <button key={n} className={cur === n ? 'on' : ''} onClick={() => { const r = setPlayoffSize(w, sub, n); toast(r.msg, r.ok); bump(); }}>{n}{(sub === 'FBS' ? n === 12 : n === 24) ? ' (2026)' : ''}</button>)}</div></div>
            <p className="muted" style={{ fontSize: 12, margin: '4px 0 0' }}>{sub === 'FBS' ? `${fieldRule(cur)}${CAREER_NOTE[cur] ?? ''}` : `${cur} teams; conference champions with automatic bids get in first, the rest by ranking; the top ${[8, 16, 32].includes(cur) ? 'seeds play from the first round' : `${(cur === 12 ? 16 : 32) - cur} seeds get byes`}.`}</p></div>; })}
          <h3 style={{ marginTop: 14 }}>This career</h3>
          <div style={{ fontSize: 13 }}>Seed <code>{w.seed}</code> · save format v{w.version}<br />Ruleset <code>{w.rulesetId}</code> (pinned to this save)<br />Data <code>{w.dataVersion}</code> · {DATA.manifest.totals.FBS} FBS / {DATA.manifest.totals.FCS} FCS programs</div>
          <h3 style={{ marginTop: 14 }}>Data sources & confidence</h3>
          <ul style={{ fontSize: 12, paddingLeft: 18 }}>{(rs?.sources ?? []).map((s, i) => <li key={i}>{s.covers} — {s.url.startsWith('http') ? <a href={s.url} target="_blank" rel="noreferrer">{new URL(s.url).hostname}</a> : <span className="muted">general knowledge</span>} <span className="pill">{s.confidence}</span></li>)}</ul>
          <p className="muted" style={{ fontSize: 12 }}>Schools, conferences, colors and locations are real; all players and coaches are generated.</p></div>
      </div>
    </div>
  );
}
