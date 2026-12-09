import { newLiveGame, simulateToEnd } from '../src/sim/engine/game';
import { RULESET_2026 } from '../src/data/ruleset2026';
import { synthCtx } from './helpers';
test('calibration print', () => {
  for (const [lh, la] of [[65, 65], [75, 60], [60, 75]]) {
    let pts = 0, ypp = 0, cmp = 0, att = 0, ints = 0, sacks = 0, plays = 0, hw = 0, ot = 0, to = 0, third = 0, thirdA = 0, n = 200;
    for (let i = 0; i < n; i++) {
      const h = synthCtx('home', lh, 'h' + i); h.homeBoost = 1; const a = synthCtx('away', la, 'a' + i);
      const g = newLiveGame('g' + i, h, a, 'seed' + i, { temp: 60, wind: 5, rain: false });
      simulateToEnd(g, RULESET_2026);
      pts += g.score.home + g.score.away; plays += g.team.home.plays + g.team.away.plays;
      ypp += g.team.home.yds + g.team.away.yds; to += g.team.home.turnovers + g.team.away.turnovers;
      third += g.team.home.thirdConv + g.team.away.thirdConv; thirdA += g.team.home.thirdAtt + g.team.away.thirdAtt;
      for (const s of Object.values(g.stats)) { cmp += s.passCmp ?? 0; att += s.passAtt ?? 0; ints += s.passInt ?? 0; sacks += s.sacked ?? 0; }
      if (g.score.home > g.score.away) hw++; if (g.quarter > 4) ot++;
    }
    console.log(`${lh}v${la}: ppg/team ${(pts / n / 2).toFixed(1)} plays/team ${(plays / n / 2).toFixed(1)} ypp ${(ypp / plays).toFixed(2)} cmp% ${(100 * cmp / att).toFixed(1)} int% ${(100 * ints / att).toFixed(1)} sack/g ${(sacks / n / 2).toFixed(1)} TO/g ${(to / n / 2).toFixed(2)} 3rd% ${(100 * third / thirdA).toFixed(0)} homeWin ${(100 * hw / n).toFixed(0)}% OT ${ot}`);
  }
});
