// The negotiating table for a job offer, and your current contract.
import { useState } from 'react';
import type { JobOffer } from '../../sim/types';
import { useW, money } from '../state';
import { PERKS, askToMatch, ceilings, leverage, negotiate, pkgOf, shopOffer, type Ask } from '../../sim/negotiate';

export function NegotiationTable({ o }: { o: JobOffer }) {
  const { w, bump, toast } = useW();
  const [open, setOpen] = useState(false);
  const pkg = pkgOf(w, o);
  const tk = o.talks;
  const others = w.user.offers.filter((x) => x.status === 'open' && x.id !== o.id);
  const L = leverage(w, o);
  const cap = ceilings(w, o);
  const sid = w.coaches[w.user.coachId].job?.schoolId;
  const go = (a: Ask) => { const r = negotiate(w, o.id, a); toast(r.msg, r.ok); bump(); };
  const r5 = (x: number) => Math.round(x / 5000) * 5000, r25 = (x: number) => Math.round(x / 25000) * 25000;
  const patience = tk?.patience ?? 100;
  return <div className="negot">
    <div className="row"><b>Contract package</b><span className="pill">{o.years} yrs</span><span className="pill">Salary {money(o.salary)}/yr</span><span className="pill good">NIL fund {money(pkg.nilPool)}/yr</span>
      <span className="grow" /><button className="small" onClick={() => setOpen(!open)}>{open ? 'Close the table' : 'Negotiate…'}</button></div>
    <div style={{ fontSize: 12.5, marginTop: 4 }}><b>Perks:</b> {pkg.perks.map((id) => PERKS.find((p) => p.id === id)?.label).join(' · ') || 'none'}<br />
      <b>Incentives:</b> {pkg.incentives.map((i) => `${i.label} ${money(i.amount)}`).join(' · ')}</div>
    {open && <div className="negot-body">
      <div className="row" style={{ fontSize: 12.5 }}>
        <span>Leverage</span><i className="meter"><b style={{ width: `${Math.round(L * 100)}%` }} /></i>
        <span>Their patience</span><i className="meter warn"><b style={{ width: `${Math.max(0, patience)}%` }} /></i>
        {tk?.final && <span className="pill warn">Final offer</span>}
      </div>
      <p className="muted" style={{ fontSize: 12, margin: '4px 0 8px' }}>Leverage comes from your reputation, how long they've been searching, and other open offers. Every ask uses up patience; a school with little reason to wait can walk away.</p>
      <div className="negot-grid">
        <div><span className="eyebrow">Money</span>
          <div className="row"><button className="small" onClick={() => go({ kind: 'salary', target: r5(o.salary * 1.05) })}>Salary +5%</button><button className="small" onClick={() => go({ kind: 'salary', target: r5(o.salary * 1.15) })}>Salary +15%</button></div>
          <div className="row"><button className="small" onClick={() => go({ kind: 'nil', target: r25(Math.max(pkg.nilPool * 1.25, pkg.nilPool + 50000)) })}>NIL fund +25%</button><button className="small" onClick={() => go({ kind: 'nil', target: r25(Math.max(pkg.nilPool * 1.6, pkg.nilPool + 150000)) })}>NIL fund +60%</button></div>
          <div className="row"><button className="small" onClick={() => go({ kind: 'years' })}>Add a year</button><button className="small" onClick={() => go({ kind: 'incentives' })}>Bigger incentives</button></div>
        </div>
        <div><span className="eyebrow">Perks</span>
          <div className="perklist">{PERKS.filter((p) => !pkg.perks.includes(p.id)).map((p) => <button key={p.id} className="small" title={p.effect} onClick={() => go({ kind: 'perk', perk: p.id })}>{p.label}<span>{p.effect}</span></button>)}</div>
        </div>
        <div><span className="eyebrow">Leverage plays</span>
          {others.map((x) => { const xp = pkgOf(w, x); return <div key={x.id} className="row" style={{ fontSize: 12.5 }}>
            <span>{w.schools[x.schoolId].abbr}: {money(x.salary)} · NIL {money(xp.nilPool)}</span>
            {x.salary > o.salary && <button className="small" onClick={() => { const r = shopOffer(w, o.id, x.id, 'salary'); toast(r.msg, r.ok); bump(); }}>Ask to match salary</button>}
            {xp.nilPool > pkg.nilPool && <button className="small" onClick={() => { const r = shopOffer(w, o.id, x.id, 'nil'); toast(r.msg, r.ok); bump(); }}>Ask to match NIL</button>}</div>; })}
          {!others.length && <p className="muted" style={{ fontSize: 12 }}>No competing offers to shop right now.</p>}
          {sid && sid !== o.schoolId && <button className="small" onClick={() => { const r = askToMatch(w, o.id); toast(r.msg, r.ok); bump(); }}>Ask {w.schools[sid].name} to match</button>}
        </div>
      </div>
      {tk?.log.length ? <ul className="negot-log">{tk.log.slice().reverse().map((l, i) => <li key={i}>{l}</li>)}</ul> : null}
      <p className="muted" style={{ fontSize: 11.5 }}>Rough ceiling on this school's side right now: salary ≈ {money(cap.salary)}, NIL fund ≈ {money(cap.nilPool)} (your agent's read; it moves with leverage).</p>
    </div>}
  </div>;
}

export function MyContract() {
  const { w } = useW();
  const c = w.coaches[w.user.coachId], j = c.job;
  if (!j) return null;
  return <div className="card"><h3>My contract</h3>
    <p style={{ fontSize: 13 }}>{j.role} at {w.schools[j.schoolId].name}: {money(j.salary)}/yr, {j.years} years left, buyout {money(j.buyout)}{j.nilCommit ? `, NIL fund ${money(j.nilCommit)}/yr` : ''}.</p>
    {j.perks?.length ? <p style={{ fontSize: 13 }}><b>Perks:</b> {j.perks.map((id) => PERKS.find((p) => p.id === id)?.label).join(' · ')}</p> : null}
    {j.incentives?.length ? <p style={{ fontSize: 13 }}><b>Incentives:</b> {j.incentives.map((i) => `${i.label} ${money(i.amount)}`).join(' · ')}</p> : null}
    {c.earnings ? <p style={{ fontSize: 13 }}><b>Incentives earned to date:</b> {money(c.earnings)}</p> : null}
  </div>;
}
