# SIDELINE: College Football Career

A browser game in which you coach a real 2026 Division I program as offensive coordinator, defensive coordinator or head coach. It covers all 266 FBS and FCS programs, with generated players and staff. It is a playable, multi-season foundation, **not a finished game**. See *Known limitations*.

## Launch

Requires Node 20+.

```bash
npm install
```

```bash
npm run dev          # http://localhost:5173
```

```bash
npm run build        # type-check + static build in dist/ (open with any static server)
```

```bash
npm test             # all tests (~2.5 min, includes the 5-season soak)
```

```bash
npm run soak         # 5-season soak only (~70 s)
```

```bash
npm run build-data   # rebuild src/data/schools2026.json from data/raw/*.json
```

## Deploy to Vercel

SIDELINE is a static site with no server and no environment variables. Saves stay in each player's browser (IndexedDB).

1. Push this folder to a GitHub repository.
2. In Vercel: **Add New → Project**, then import the repository.
3. Keep the detected settings and deploy. `vercel.json` already sets the Vite framework, `npm run build`, the `dist` output folder and long-lived caching for hashed assets.

Every push to the default branch redeploys, and pull requests get preview URLs.

## Look and feel

App-style dashboard: big screen titles, rounded cards, a team stat grid (prestige, offense and defense talent, job security), team-colored last-game and next-game cards, a swipeable Top 25 results strip and a league leaders carousel. Recruiting shows star ratings and a scouted letter-grade potential that sharpens as you scout. On phones a bottom tab bar replaces the sidebar. Stadium-and-turf styling: an illustrated stadium hero painted in your school's colors, shield badges for every program, a broadcast-style scorebug, a striped turf field with end-zone art, hash marks and pylons, and a sidebar with icons. Fonts (Graduate, Saira Condensed, Barlow) load from Google Fonts; without a connection the game falls back to system fonts.

## Watching games, NIL and player development

- **Watch the sim:** on game day, pick Coach the game, 📺 Watch the sim or Sim to final. Watching plays every snap on the animated field with your staff making the calls, at 1×, 2× or 4×. Press Take control at any point to grab the headset.
- **Watch other games:** Game Day, Home and National World → scores list the day's games with a Watch button. The spectator view shows the field, the scorebug, scoring plays and team stats; leaving early simulates the rest, so the result always counts. Add a later game to your watch list and advancing stops on that day.
- **NIL screen:** every player has a market value (talent, position, production, recruiting stars, awards, the school's market). That is set against what they earn: your revenue-share deal plus outside brand deals from the collective. Underpaid players lose morale and become portal risks. You can offer revenue-share deals from your allocation (1–4 seasons). As head coach you can host a collective fundraiser once a month to grow brand money.
- **Delegated recruiting:** flip "Let your assistants handle recruiting" on the Recruiting screen. Your staff then build the board, spend the weekly calls and make scholarship offers at your positions, using the same rules as every AI program, and better staff recruiters land better classes. You can still visit, promise or offer anyone yourself, and turn it off at any time.
- **Player development:** players grow through practice, playing time, staff teaching and facilities during the season, and most over the summer. The roster shows each player's change since August, a scouted potential grade and a development trait (Elite, Star, Impact, Normal). Roster → Development lists this season's risers with trend lines, and an offseason progression report arrives in your inbox each summer.

## Game reports, recruiting pitch and locker-room stories
- **Always see the situation:** the scorebug stays pinned under the top bar with down & distance and the ball spot; the field shows a TV-style down-and-distance box and a marker at the line; the play-call card opens with a big "3rd & 7 at OPP 35" header, clock, score margin, this drive's plays and yards, a situation tag (red zone, two-minute drill, 3rd & long) and a mini field with the ball and line to gain.
- **Broadcast feel:** a pregame show (rankings, records, line and win probability from team strength, stadium, weather, rivalry flag, players to watch), big-play banners (touchdown, pick six, sack, fumble, 4th-down stop, big play, move the chains) and a momentum meter built from recent plays (display only; the engine does not read it).
- **Press conference:** after every game the media ask two or three questions (the result, your star or a struggling quarterback, the rivalry). Answers nudge team and player morale, fan support and job security, and the best quote makes the news.
- **Live game:** the ball carrier's name rides above the ball, play descriptions bold every player, and "Your leaders tonight" tracks your passer, rusher, receiver and top defender snap by snap. When the other unit is on the field you can watch each play (default) or skip ahead and read a recap of what happened.
- **Game report:** a drive-by-drive log you can open to see every play, player box scores for both teams (passing, rushing, receiving, defense, kicking) and team efficiency (yards per play, success rate, points per drive, explosive plays, third down, red zone, field position, time of possession).
- **Recruiting pitch:** every school is graded A+ to F in 15 categories (playing time, proximity, contender, tradition, campus life, stadium, pro potential, exposure, academics, conference, coach prestige, coach stability, facilities, NIL, scheme fit). Each recruit has five ranked priorities and ignores everything else (a Georgia pitch on proximity means nothing to a kid from Alaska, and plenty of players don't weigh academics). You learn his priorities as you talk. Weekly phone calls pitch two topics against his top schools' grades, official visits are built from an itinerary of stops that each cost hours, and an in-home visit (once per recruit) lets you pick who comes and what you discuss with his family. Every conversation is logged.
- **Scouting beyond stars:** film study unlocks three levels: his senior-season stats, then his key traits and other positions he could play, then the staff's verdict on whether he's a hidden gem or a bust risk compared with his star tier. Gems and busts get a badge on your board.
- **Top 10 / 5 / 3:** recruits narrow their lists as signing day nears. Schools that are cut stop gaining ground, you get a note if it's you, and he only commits to a school on his final list.
- **Transfer portal recruiting:** during the January window each player names a Top 5, cuts to a Top 3 a few days before his decision and commits on his own timeline. Offer him a spot (you get onto his list if you can use him) and pitch him with the same report card.
- **Coordinators** are no longer nagged about an empty board: the head coach hands you a target list at your positions.
- **Locker room:** human storylines on your roster (homecoming games, revenge games against a former school, senior night, comebacks from long injuries, a new baby, a loss in the family, a walk-on earning a scholarship, a first-generation graduate). Some need your call; later beats are written from the player's real stat line. Stories show on Home, on the player's profile and as chips during the game, and the national news carries stories from around the country.

## Coaching ladder, realignment and legacy careers

- **Coaching ladder:** jobs sit on rungs: FCS coordinator, FCS head coach, Group of Five coordinator, G5 head coach or Power coordinator, elite coordinator, Power head coach, elite head coach. A coach can only be hired about two rungs above the best job they've held (three with a strong reputation), so an FCS head coach can't jump straight to Georgia. The job board explains why a job is out of reach.
- **Conference realignment:** strong FCS programs (big stadiums, winning records, fan support) can reclassify to FBS and join the nearest Group of Five league. Moves only go up: no school ever drops from FBS to FCS, and FBS lineups otherwise stay as they are. Moves are announced a season ahead and shown in National World → realignment. All of this is alternate history.
- **Randomize:** one click picks a random coach, school, role, schemes and background.
- **Start in the future:** simulate 20–30 seasons of history first (about a minute in the browser, using a simplified quick-result model), then start as the son or daughter of one of that era's legendary head coaches. You can take over their job, join their staff, or pick any program. You can also start on your own name.
- **Pass the whistle:** from Staff & Career → Retire & legacy, retire your coach and hand the career to their kid, now or after skipping ahead 20–30 years.
- **Record book:** National World → records lists dynasties, national champions and your program's season-by-season history.

## Playoff race and awards

- **CFP committee rankings:** a top 25 is revealed every Tuesday on the real 2026 schedule: Nov 3, 10, 17, 24 and Dec 1, then the final ranking on selection Sunday (Dec 6). Each reveal plays as a broadcast: 25 to 13 roll in, then the top 12 one at a time, then the projected 12-team bracket ("if the season ended today"). The bracket follows the 2026 format: the five highest-ranked conference champions plus seven at-large teams, seeded straight by ranking, with byes for the top four.
- **CFP & Awards screen:** every ranking with week-to-week movement and each team's projected seed, the bracket (projected, then the real one with scores and a champion), a Heisman watch list, and the national awards.
- **Heisman Trophy:** finalists are announced Monday, Dec 7; the ceremony is Saturday, Dec 12. Voting is simulated with 891 ballots (870 media, 20 former winners, one fan vote) scored 3-2-1, and you open the envelope.
- **Awards show (Dec 10):** Maxwell, Walter Camp, Davey O'Brien, Doak Walker, Biletnikoff, John Mackey, Outland, Bronko Nagurski, Butkus, Jim Thorpe, Lou Groza, Ray Guy, Paul "Bear" Bryant (coach), Broyles (assistant), coordinators of the year, and the FCS Walter Payton, Buck Buchanan and Eddie Robinson awards. Winners go into player and coach histories and the season archive.
- Reveals and shows open automatically after you advance; turn that off in Saves & Settings, or replay them from Home.

## Quick guide

1. **Start a career**
   - *Open career*: pick any school and any role.
   - *Earned career*: choose from plausible starting jobs that fit your background.
   - Job-security difficulty changes only how quickly bad evaluations cost you your job. It never changes game results.
2. **Advance time** from the top bar:
   - **+1 day**
   - **Next decision**: stops when something needs you, such as a job offer, an injured starter or a portal risk.
   - **To game day**
   - If items are unresolved, a confirmation lists them first. The game autosaves after every advance.
3. **Your role decides your controls.** The engine enforces this, not just the UI.
   - **DC:** defensive depth chart, practice, scheme, play calls and recruiting.
   - **OC:** the same for the offense.
   - **HC:** everything, plus 4th downs, two-point tries, timeouts, fakes, onside kicks, who calls plays, and staff hiring.
   - **Special teams** (HC, or a special teams coordinator): a standing plan (deep or squib kickoffs; standard, directional or rugby punts; return or safe kick returns; return, fair catch or block-rush punt returns) that applies to every kick, including simulated snaps. You can override each kickoff and punt live. Only the HC calls onside kicks (a surprise onside recovers about 40% of the time, an expected one about 13%) and fake punts or field goals. Game Day also scouts the opponent's special teams plan.
   - Units you don't control are run by AI staff.
   - Locked screens are read-only and marked 🔒.
4. **Game day: coach it or simulate it.** Both use the same engine.
   - Each snap: pick a call (basic categories or advanced concepts/presets), read the pre-snap look, and watch the play on the field.
   - **Replay** re-runs the recorded animation without re-resolving the play.
   - Plays you don't call can auto-run, or you can sim to the end of a possession, quarter or game. You can save midgame.
5. **Week loop**
   - **Practice** (Thursday): intensity, time allocation and up to 3 emphases. Affects prep, familiarity, development, fatigue and injuries.
   - **Recruiting** (Wednesday cycle): you have weekly hours for film, calls and visits, plus offers, promises and institutional compensation. AI schools recruit the same prospects every week.
6. **Offseason:** signing days, portal window (Jan 2–16), coaching carousel, departures, development and next season's schedule.
7. **Career**
   - Coordinators are evaluated on their own unit: opponent-adjusted yards per play compared with unit talent, plus a small team component. Head coaches are evaluated on wins against expectations.
   - Offers arrive unsolicited and have deadlines. A move takes effect after your current team's last game.
   - You can express interest in any opening.
8. **Staff (head coaches):** *Staff & Career → Staff*.
   - Dismiss coordinators or position coaches. A dismissal costs half a year's salary from the season's staff pool.
   - Hire from a candidate pool. Each candidate shows tactics, teaching, recruiting, scheme fit, market salary and the chance they accept at your offer.
     - Employed coaches move only for a better job or more money.
     - A refusal rules that coach out for the season.
   - New coordinators bring their scheme, and practice familiarity partially resets.
   - AI searches leave your open jobs alone. If a job is still empty after five weeks, the athletic director fills it.
   - When you become a head coach, you inherit the staff and decide who stays.

## Data sources and confidence

- **Schools:** `src/data/schools2026.json`, built from `data/raw/fbs2026.json` and `data/raw/fcs2026.json`.
  - 138 FBS and 128 FCS programs: names, conferences, locations, colors and rivalries.
  - Each school entry has a source list and confidence notes. `manifest.sources` lists every URL with its access date.
  - Some major reference hosts (Wikipedia, ESPN, NCAA.com) could not be fetched directly, so several memberships were confirmed through search-result summaries and conference/school sites.
- **Rules:** `src/data/ruleset2026.ts` (`ncaa-d1-football-2026.2`; saves made on `.1` keep it) tags each fact as *verified*, *reported* or *estimate*:
  - **CFP:** stays 12 teams for 2026-27. Five highest-ranked conference champions plus seven at-large teams, straight seeding, title game Jan 25 2027. The 24-team format starts in 2027-28 and is **not** applied.
  - **FCS playoffs:** 24 teams with 11 automatic bids. MEAC and SWAC champions meet in the Celebration Bowl.
  - **Finance and rosters:** revenue-sharing cap about $21.3M (reported); FBS opt-in roster limit 105 (reported).
  - **Overtime:** rules as listed.
  - **CFP sites (verified via the CFP and ESPN schedules):**
    - First round: Dec 18–19 at campus sites.
    - Quarterfinals: Fiesta (Dec 30); Rose, Peach and Cotton (Jan 1).
    - Semifinals: Orange (Jan 14) and Sugar (Jan 15).
  - **Bowl tie-ins:** `src/data/bowls2026.ts` lists 34 bowls in pecking order, each with its conference slots, city and date. It is built from the 2026–2031 tie-in cycle as reported by FanSided, Yahoo, College Football News and the CFP/ESPN bowl schedule.
    - Selection runs in pecking order. It avoids conference rematches and regular-season rematches, then fills open slots with at-large teams (5–7 teams if needed).
    - Notre Dame is treated as part of the ACC pool, and UConn as part of the AAC pool.
    - Sources disagree on a few slots. The file notes them: Las Vegas (Pac-12 vs SEC/Big Ten), Duke's Mayo and Independence.
    - Real selection committees also weigh travel and ticket sales, which aren't modeled.
  - **Estimates:** calendar dates, a few bowl dates, the portal window, and early/national signing days (Dec 2 2026 / Feb 3 2027).
- **People:** all players and coaches are generated. No real people.
- **Seasons after 2026** are alternate history on the pinned ruleset. Each save stores its ruleset id.

## Verification (run on this build)

- `npx tsc --noEmit`: clean. `vite build`: succeeds (one ~610 KB JS chunk).
- `npm test`: **111 tests pass** (29 files), including `tests/picks.test.ts` (spreads, moneylines and totals; the stats model and guest picker; the underdog speech following the picks), `tests/h2h.test.ts` (school, coach-vs-school and coach-vs-coach records from both sides; football and basketball games recorded from the start of the save), `tests/marquee.test.ts` (real 2026 neutral-site football games and rivalries on the schedule, booking and invitations, booked games landing on next season's schedule, multi-team basketball brackets, baseball showcases and series bookings), `tests/sports.test.ts` (basketball and baseball box-score realism, a full basketball season through the 76-team field, a full baseball season through regionals, supers and Omaha, and live coaching in both sports), `tests/venue.test.ts` (noise risk, busted calls on the road and hand signals, booster-funded construction raising recruit-facing grades, rivalry upset factor), `tests/round4.test.ts` (scouting percentages and self-scouting, TV slots and the road show, contract talks and incentives, team editor and an expansion season), `tests/bracket.test.ts` (4-, 12- and 24-team FBS and 12-, 16- and 24-team FCS seasons finish with a champion; no title games at 24; NY6 rotation at 4), `tests/trophies.test.ts` (All-Americans, record books, banners, rings, senior day), `tests/challenge.test.ts`, `tests/media.test.ts`, `tests/skills.test.ts` and `tests/draft_boosters.test.ts`. Earlier suites:, including `tests/career2.test.ts` (ladder, realignment, legacy handoff) and `tests/watch_nil.test.ts` (watch mode, spectating, the watch list stop, NIL offers, development tracking) `tests/autorecruit.test.ts` (the staff land commits with no input from you), `tests/stories_stats.test.ts` (drives account for every snap and touchdown; storylines start, take decisions and resolve) `tests/pitch.test.ts` (report card, calls, visits, home visits, coordinator targets) and `tests/scout_lists.test.ts` (top-5 priorities, scouting levels and gem/bust rates, Top 10/5/3 lists, live portal).
  - **Engine (`tests/engine.acceptance.test.ts`):**
    - Score equals the sum of scoring plays and the quarter line.
    - Downs, distance, ball position and clock stay legal.
    - Box yards match the play-by-play.
    - Animation starts at the snap spot and ends at the engine's spot (2,000+ plays checked).
    - A stale event count is refused, so replay and skip never re-resolve.
    - A mid-game JSON snapshot resumes to an identical result.
    - Preparation measurably changes margins (about 15 points between extremes).
    - Balance: an 8-point talent edge wins about 97% of games, a 3-point edge about 79%, and evenly matched teams average a 12-point margin, with about 1% of games decided by 45 or more. Across a season, teams average about 26 points, 35 passes and 30 runs a game; starters sit once a game is decided, and backup running backs share carries.
  - **World (`tests/world.acceptance.test.ts`):**
    - **Coordinator independence:** a DC's offensive depth, scheme, practice and recruiting actions are refused. In a live game the DC was never asked for an offensive call, and every offensive input was rejected.
    - **Financial obligations:** commitments, including next-year recruit deals, reduce the coach's allocation and cannot exceed it. Ivy schools cannot pay.
    - **Changing jobs:** employer and permissions switch on the effective date.
    - **Transfers:** both rosters and depth charts update.
    - **Saves:** IndexedDB round trip and file import are identical; malformed imports are rejected; seeded worlds advance identically.
    - **Full season:**
      - 11 CFP games and a 23-game FCS bracket, both with champions; a MEAC vs SWAC Celebration Bowl.
      - Every team played at least 10 games.
      - Top prospects averaged about 7.8 offers, and 265 schools signed players; some commitments flipped.
      - The coaching carousel ran, and no vacancy stayed open more than 90 days.
      - Coordinator scores track their own unit far more than the other unit's.
    - **Bowls:** at least 30 bowls with no duplicate or CFP teams, at least 70% of slots filled by contract tie-ins, and no same-conference bowls. Citrus is Big Ten vs SEC in Orlando. CFP quarterfinals are Rose, Peach, Cotton and Fiesta; semifinals are Orange and Sugar.
  - **Special teams (`tests/specialteams.test.ts`, 600 trials each):**
    - Squibs never go for touchbacks and shorten returns.
    - Surprise onsides recover more than 30% of the time; expected ones under 20%.
    - Safe returns fair-catch more and allow fewer long returns.
    - Directional punts pin more often and travel shorter.
    - Rugby punts allow fewer fair catches.
    - Block rushes block more punts and sometimes draw roughing.
    - Fakes both convert and fail, and downs and score stay consistent.
    - **AI plans:** across 400 games every kickoff, punt and return option shows up, none takes more than 92%, and the same game always gets the same plan.
    - **Permissions:** a DC can't set the plan or call kicks; an HC can call kickoffs and fakes, but only on their own fourth down.
  - **Staff (`tests/staff.test.ts`):**
    - A DC can't hire or fire.
    - An HC's dismissal opens a search with at least 3 free agents, and the AI leaves it alone for 20 days.
    - Out-of-band or non-candidate offers are refused, and refusals are remembered.
    - A hire installs the coordinator's scheme within budget.
    - The athletic director fills a job left empty for five weeks.
  - **Soak (`tests/soak.test.ts`): 5 complete seasons (2026–2030)**, about 14 s each.
    - Integrity checks: no duplicate people, roster sizes and position minimums, staff links, vacancies open under 60 days, finances within allocation, valid schedules, complete archives.
    - Zero problems across all five seasons. Save size held at about 37–42 MB.
- **Browser (Playwright, headless Chromium):**
  - Created a Cornell DC career and opened every screen.
  - The QB depth chart was locked for the DC.
  - Advanced to week 3, then coached a full game: 78 defensive calls, through to the final. No console errors.

## Game day controls, media and coaching staff

- **Sim controls:** call every snap, or sim to your next snap, the end of the quarter, halftime, the 2:00 mark or the end of the game. Use the Q1–Q4/OT toggles to choose which quarters you call; your staff calls the others.
- **Penalties and replay:** penalties are flagged during the play (holding, face mask, roughing the passer, defensive holding). You can accept or decline each one with a preview of both outcomes. You can challenge catches, fumbles, spots and first downs; a failed challenge costs a timeout. A coordinator has to ask the head coach to throw the flag.
- **Real plays:** in basic mode each category (inside run, quick pass, …) opens into the actual concepts and formations underneath it.
- **Substitutions:** start or bench any player for the rest of the game. The season depth chart stays as it is.
- **Pregame and halftime speeches** change your team's game-day form; how well a speech fits depends on the matchup, rivalry, morale and score.
- **Head coach game plan:** run/pass lean, aggressiveness and blitz rate.
- **Coordinator directives:** as a coordinator you get weekly instructions from the head coach, and after the game you are judged on whether you followed them.
- **Social feed:** national insiders and beat writers, plus rival coaches who call you out. You can fire back, take it to the board, or take the high road; the choice affects your team's motivation for that game.
- **Coach skill trees** (scheme, players' coach, offense, defense, physical): every coach, AI included, earns XP and spends points.
  - Your coordinators can leave for retirement, the NFL or a bigger job. You can try to keep them or hire a replacement.
  - Players develop from game reps, practice focus and winning as well as from offseason growth.
- **NIL negotiation:** counter offers that were turned down. Optionally (off by default) you can ask the AD for a bigger football share of NIL money and pitch boosters for a reserve fund. A title promise is judged at season's end.
- **NFL Draft:**
  - Underclassmen weigh declaring after the season; you can pitch them to stay (title run, guaranteed starting job, development, degree).
  - The draft itself runs on April 29, 2027 (Washington, D.C.): 257 picks ranked by rating, position, production, awards, team success and a combine roll. Results are in CFP & Awards → NFL Draft and in player histories.

## Playoff format, bowls and stadiums

- **Configurable playoff** (Saves & Settings):
  - FBS: 4, 8, 12 (the 2026 format, the default), 16 or 24 teams. FCS: 8, 12, 16, 24 (the 2026 format, the default) or 32 teams.
  - Seeding is straight by ranking, and the top seeds get byes whenever the field isn't a power of two.
  - Automatic bids: none at 4; the five highest-ranked conference champions at 8, 12 and 16; all ten conference champions at 24.
  - **24 teams means no conference championship games.**
  - A change made after this season's field is set applies from next season.
- **New Year's Six:**
  - At 8 or more teams, all six are playoff games.
  - At 4 teams, two NY6 bowls host the semifinals on the historical rotation (Rose/Sugar, Orange/Cotton, Fiesta/Peach). The other four are major bowls for the best remaining teams, with a spot for the highest-ranked Group of Five champion.
- **Stadiums:**
  - Every bowl and playoff game names its venue. The 2027 title game is at Allegiant Stadium, Las Vegas.
  - Added the New Orleans Bowl (Caesars Superdome) and the GameAbove Sports Bowl (Ford Field; not confirmed for 2026-27, so marked as an estimate). The Celebration Bowl is at Mercedes-Benz Stadium.
  - Updated the reported Armed Forces (Dec 23) and Myrtle Beach (Dec 21) dates.

## Trophies, records and multiple careers

- **More named awards:** Chuck Bednarik, Lombardi, Johnny Unitas Golden Arm and the Shaun Alexander Freshman of the Year join the awards show.
- **All-America teams** (FBS first and second team, FCS first team) and **first-team All-Conference** for every league are announced with the awards. They go into player histories, and the draft counts them.
- **Record books:**
  - Single-game, single-season and career marks for every school, plus FBS and FCS national books.
  - Team records: points in a game, margin, wins and points in a season.
  - Records start with your career's first season, and you get a note when one of your players breaks a school record.
- **Coach milestones:** first win, 25, 50, 75, 100, 150 … 400 career wins as a head coach, with a game ball and a news item from 100 up.
- **Championships:**
  - Conference and national titles raise a banner on the school's profile and on the profile of every coach on that staff.
  - When your team wins one you get a celebration and a ring; your rings are in Staff & Career → History. Bowl wins don't come with rings.
- **Senior Day:** at the last regular-season home game, the seniors are honored before kickoff and the home side gets a small lift.
- **Multiple careers:** Saves & Settings → Start another career. Each career keeps its own autosave, and any of them can be loaded from the save list.

## Scouting, TV, contracts and the commissioner tools

- **Opponent tendencies.** Every program's calls are logged as the season goes: run/pass by down and distance, play types, formations, coverages (overall and on long yardage), fronts and blitz rate, all as percentages. See it on Game Day under the next opponent, or on any school's profile. Opposing coordinators know their tendencies too: before your game, a sharp DC may play away from a favorite coverage. You get an inbox note when they did.
- **TV and Game of the Week.** Each Sunday the coming week's games are ranked by national interest and get a TV window: Game of the Week (top crew, 7:30 PM ET badge), prime time, national, regional or streaming. Each tier has its own generated broadcast crew, whose lines appear in the booth during televised games. Winning big TV games adds program momentum.
- **Campus Countdown.** A fictional traveling pregame show visits one campus a week; it can differ from the Game of the Week. When it comes to your game, go on set from Game Day: your answers can fire up either locker room, lift player morale or build recruiting buzz.
- **Contract negotiation.** Job offers are full packages: salary, years, a NIL fund for your roster, incentives (9+ wins, conference title, playoff berth, national title) and perks (car, club, house, suite, private plane, staff pool, facility upgrade, recruiting budget). Push on any part of it, shop one school's offer to another, or ask your current school to match. Leverage depends on your reputation, competing offers and how long the job has been open. Push too hard and a school makes a final offer or walks away. Incentives pay out at season end; see them on Career → Job.
- **Potential grades.** The roster, depth chart and player cards show a potential grade and an estimated peak overall: the overall a player would reach if they max out. Estimates are a little blurry, by design.
- **Commissioner tools** (World → commissioner, or "Edit team" on any school). Rename any school and change its nickname, abbreviation, colors, city, stadium, capacity, prestige, facilities, fan support and academics. Move a school to any conference, up or down a level; the move takes effect next season. Create expansion programs: name, colors, home, stadium, conference (18-team cap), starting prestige and a rival. They're built with a full roster and staff at the offseason rollover and play a full schedule the next season. You can choose to become a program's first head coach. Edits live in your save only.

## Crowd noise, facilities and rivalries

- **Crowd noise.** Every home stadium has a loudness level from its capacity, fan support, rankings, rivalry, night TV windows and any building upgrades. It gets louder in a close fourth quarter and quieter in a blowout. Only the visiting offense suffers. Loud places cause more false starts and **busted calls**: the call isn't heard, so a receiver runs the wrong route (pass plays collapse, interceptions rise) or the line misses an assignment (runs get stuffed). A "MISCOMMUNICATION" banner flags each one.
  - How the call gets in (Game Day before kickoff, or live in the Crowd noise card): **verbal** (full playbook, most exposed), **hand signals** (far fewer busts, slightly simpler passing game), **wristbands** (fewer busts, a few seconds slower each snap) or **silent count** (cuts false starts, the line gets off the ball a hair late). Crowd-noise practice and a smart quarterback help too. Nothing makes it zero. AI staffs choose too, and sharper head coaches adapt more often.
- **Facilities.** Under Finances, the head coach runs capital campaigns with boosters (once a month) or moves money from the NIL booster reserve into a facilities fund. That fund pays for construction: stadium renovation (three phases), seating expansion, a sound-trapping canopy, video board and lights, training center, indoor practice facility, locker room and recovery center. Each project shows the grade recruits will see before and after (for example Stadium B− → A−). Finished buildings raise the stadium and facilities grades in your recruiting pitch, and stadium projects make the crowd louder. Other programs build in the offseason too.
- **Rivalries.** Rival games carry a 🔥 tag on schedules, profiles and the pregame show. They show the series record in this career, any winning streak and an **upset factor**: the underdog plays above itself, so the favorite's odds move toward a coin flip (for example 61% on paper → 59%). Mutual rivals, conference rivals and recent close games heat things up. Add or remove rivals for any school in the commissioner team editor.

## Basketball and baseball careers

Pick **Football, Basketball or Baseball** at the top of the new-career screen. Each sport is its own save, and you coach as head coach.

- **Programs are rated for that sport.**
  - Georgia is an SEC power in baseball but a rebuild in basketball. Duke, Houston, Kansas and UConn are basketball blue bloods. LSU, Tennessee, Arkansas and UCLA lead baseball.
  - **Basketball:** all 365 Division I men's programs in 32 conferences, on the 2026-27 alignment. That alignment includes the rebuilt Pac-12, the WAC becoming the UAC and the MAAC becoming the Metro Conference.
  - **Baseball:** 307 programs in 30 leagues, on the 2027 alignment.
  - Schools without football, such as Gonzaga, Creighton and Dallas Baptist, are included.
- **Seasons:**
  - **Basketball:** a 2026-27 calendar with about 31 games. That means non-conference games from November (with neutral-site holiday events), then conference play. Conference tournaments give out automatic bids.
  - **Baseball:** a 2027 calendar with about 56 games. Opening day is Feb. 19, followed by weekend three-game series, midweek games against nearby schools, ten conference weekends and conference tournaments.
  - **Both sports:** a weekly Top 25, a NET-style rating, conference standings and stat leaders.
- **Conference tournaments:** every league plays one for its automatic bid, with its real format and site where known. Open **Postseason** and pick any conference to see its full bracket.
  - **Basketball (March 2027):**
    - SEC: 16 teams at Bridgestone Arena in Nashville, Mar 10-14; seeds 1-4 start in the quarterfinals.
    - ACC: 15 of 18 teams at First Horizon Coliseum in Greensboro, Mar 9-13.
    - Big Ten: all 18 at Gainbridge Fieldhouse in Indianapolis, Mar 9-14 (the shape of the 18-team bracket is estimated).
    - Big 12: all 16 at T-Mobile Center in Kansas City, Mar 9-13.
    - Big East: 11 teams at Madison Square Garden.
    - Pac-12: nine teams at the MGM Grand Garden Arena, with a stepladder bracket.
    - Also real sites for the Mountain West, WCC, A-10, American, MVC, Sun Belt, C-USA, MAC and Big West.
    - Smaller leagues use typical neutral-site or campus formats.
  - **Baseball (May 2027):**
    - SEC: all 16 teams at the Hoover Met, May 25-30, single elimination with double byes for the top four.
    - ACC: all 16 at Durham Bulls Athletic Park, May 25-30, same format.
    - Big 12: in Surprise, Ariz. Big Ten: at Charles Schwab Field in Omaha.
    - Pac-12: at Oregon State's Goss Stadium.
    - Others: Sun Belt in Montgomery, the American in Clearwater, the Big East at Prasco Park, the ASUN at JetBlue Park, and more.
    - Several leagues play four-team double-elimination pools with the pool winners meeting in a final.
  - Formats not yet announced for 2027 are carried over from 2026 and labeled "format estimated" in the bracket view.
- **March Madness:**
  - Selection Sunday is March 14, 2027. The field has **76 teams**: 12 Opening Round games in Dayton and Wichita (the 12 lowest automatic qualifiers and the 12 lowest at-large teams), then 64 teams in four regions.
  - Seeding follows an S-curve, with last four in and first four out. Overall seeds 1 and 4 meet in one national semifinal, 2 and 3 in the other.
  - **Real 2027 sites:** the men's tournament plays its first and second rounds at neutral sites, not on campus.
    - Thursday/Saturday: Fort Worth, Omaha, Pittsburgh and Spokane. Friday/Sunday: Charlotte, Louisville, Minneapolis and Sacramento.
    - Each city hosts two pods from different regions. Top seeds pick first and go to the open site nearest campus.
    - Regionals: South in San Antonio and West in Los Angeles (March 25 and 27), East in New York and Midwest in Kansas City (March 26 and 28). Each No. 1 seed is sent to the nearest open regional, in S-curve order.
    - Opening Round games go to Dayton or Wichita, whichever is nearer the winner's next site. The Final Four is at Ford Field in Detroit on April 3 and 5.
- **Road to Omaha:**
  - **Selection and regionals:** Selection Monday sets 64 teams. The 16 national seeds host four-team double-elimination regionals; three and four seeds are placed near the host.
  - **Supers:** eight best-of-three super regionals.
  - **Omaha:** the Men's College World Series has two four-team double-elimination brackets and a best-of-three final.
- **Coaching basketball live:**
  - **Calls:** offensive call (staff call, pick and roll, post up, isolation, drive and kick, spread for three, motion), defense (man, 2-3 zone, full-court press) and tempo.
  - **Clock and fouls:** timeouts, fouling on purpose when trailing, and the bonus and double bonus.
  - **Substitutions:** subs with fatigue and foul-trouble meters, or let the staff handle them.
  - **Simming:** next possession, to the next media timeout, to the half, or to the final.
- **Coaching baseball live:**
  - **On defense:** call each pitch's **type and location** from that pitcher's arsenal (fastball, slider, curveball, changeup, cutter), watched on a strike-zone chart.
    - To skip calls, let the catcher call one pitch, the rest of the at-bat, the rest of the inning, everything except big spots (runners in scoring position, late and close, full counts), or the whole game.
    - Intentional walks and bullpen changes, with pitch counts and fatigue.
  - **On offense:**
    - **Calls:** hitter decides, take, swing away, sacrifice bunt, squeeze, hit-and-run, steal second or steal third.
    - **Baserunning:** set it to safe, normal or aggressive.
    - **Send or hold:** on a close play at the plate, the game stops and you **send or hold** the runner, with the safe chance shown.
  - Set the batting order, positions, weekend rotation and closer on the Roster screen.
- **Recruiting and the offseason:**
  - **Recruiting:** a 12-player board with scholarship offers, eight official visits, weekly interest against a rival school, and commitments.
  - **Offseason:** seniors graduate and some players leave early for the NBA or MLB draft. Everyone else develops toward their potential.
  - **Program and job:** program prestige moves with results. The board sets a goal each season, so winning brings job offers and missing goals can get you fired.

## Lines and expert picks

Every game you play has a betting line and expert picks, not just the TV games.

- **The line:** spread (baseball: the 1.5 run line), moneyline for both sides and an over/under, with the win chance behind them.
  - **Win chance:** football uses the pregame odds, including the rivalry upset factor; basketball and baseball use the team ratings and home court/field.
  - **Football total:** both teams' scoring this season, with blowouts capped and a 27-point prior.
- **Picks:** each sport has its own studio panel, and every panel includes a stats model that follows the numbers.
  - **Football:** The Saturday Slate, four analysts plus the Gridiron Index model.
  - **Basketball:** the Hoops Desk. **Baseball:** the Diamond Report.
  - **Road show:** when the traveling show is at your game, the Campus Countdown desk makes the picks instead, plus a guest picker, a celebrity alum of the home school who almost always picks the home team.
- **Where you see it:**
  - **Football:** the Game Day next-game card; Calendar rows show the line for games in the next week.
  - **Basketball and baseball:** the next-game card.
- **"Nobody believes in us":** this speech now depends on the picks. It works best when most experts picked against you and you are the underdog, and backfires when the experts picked you. The speech button shows how many picked against you this week.

## Head-to-head history

Every sport keeps head-to-head records that start when your save starts. No history before the save is made up, and the fast-forwarded years before a legacy start are not counted.

- **Where you see it:**
  - **Football:** the Game Day next-game card. Calendar rows show the series record ("Series 2-1 (W2)").
  - **Basketball and baseball:** the next-game card on Home and Game Day. Schedule rows show the series record.
- **Four records for each opponent:**
  - Your school against theirs: every meeting, including games played before you arrived during the save.
  - You against their school, across every job you have held.
  - You against their head coach, wherever either of you was coaching.
  - Their head coach against your school.
- **Recent meetings:** the last five, with season, date, score, home/away/neutral and the game's name (for example, a bowl, the Florida–Georgia game or a conference tournament round).
- **Coach records** count games your school or your coach played; school-vs-school records count every game in the save.

## Marquee games and non-conference scheduling

All three sports have real neutral-site events and let a head coach build the non-conference schedule.

- **Your schedule:**
  - **Football:** Calendar → Future schedule. Basketball and baseball: the Schedule screen.
  - **What you book:** next season's non-conference games: home, away or neutral (baseball books three-game weekend series).
  - **Will they sign?** Each opponent answers by prestige: anyone takes a home game at your place, a much stronger program won't come to you, and neutral sites work for programs at a similar level. You see the likely answer before you offer.
  - **Who fills the rest:** open slots go to the athletic department. Protected non-conference rivals (Georgia–Georgia Tech) stay on.
  - **Conference schedules:** opponents and dates are drawn fresh every season.
- **Invitations:**
  - Each season, event organizers invite programs at or above their level. Accept or decline from the same screen.
  - Games your school is already under contract for (for example, Pitt–Wisconsin in Dublin in 2027) are added and locked.
- **Football events:**
  - Aflac Kickoff Game (Mercedes-Benz Stadium; Auburn–Baylor in 2026).
  - Aer Lingus Classic in Dublin (TCU–North Carolina in 2026, Pitt–Wisconsin in 2027).
  - Vegas Kickoff Classic (Miami–Utah in 2027) and Texas Kickoff (LSU–Houston in 2027).
  - Duke's Mayo Classic (West Virginia–Virginia in 2026, Notre Dame–Wake Forest in 2027).
  - Notre Dame's Shamrock Series, the AT&T Stadium opener (Oklahoma–SMU in 2027) and the Cricket MEAC/SWAC Challenge.
- **Football neutral-site rivalries:**
  - Florida–Georgia: Atlanta in 2026, Tampa in 2027, then back to Jacksonville. It is kept on the SEC schedule every year near its traditional weekend.
  - Red River at the Cotton Bowl, and Army–Navy (MetLife Stadium in 2026, Philadelphia in 2027).
  - The Bayou, State Fair, Magic City, Florida and Southern Heritage Classics.
- **Basketball events (2026-27):**
  - Champions Classic (United Center) and the CBS Sports Classic and Jimmy V Classic (Madison Square Garden).
  - Hall of Fame Series in Las Vegas.
  - Multi-team events: Maui, Battle 4 Atlantis, Players Era and Baha Mar. Each has full championship and consolation brackets, so every team plays every day.
  - Neutral-site rivalries such as the Kansas–Missouri Border Showdown in Kansas City and Indiana–Kentucky at Lucas Oil Stadium.
- **Baseball events (2027):**
  - Shriners Children's College Showdown and both Amegy Bank College Baseball Series weekends at Globe Life Field.
  - The Round Rock, Frisco, Jax, Orlando, Las Vegas and BRUCE BOLT classics.
  - Neutral-site rivalries:
    - Florida–FSU in Jacksonville.
    - Georgia–Georgia Tech at Truist Park.
    - The Governor's Cup at Trustmark Park.
    - Clemson–South Carolina's Palmetto Series, with the middle game at a neutral park.

## Known limitations

- **Basketball and baseball:**
  - **Engines:** separate, simpler models than football's play-by-play: possessions in basketball, pitches in live baseball and plate appearances in background games. They are tuned to aggregate college numbers (about 72 points a team on 43% shooting; about 5.7 runs a team, a .298 average and a 19% strikeout rate), not to real team data.
  - **Not included:** transfer portal, NIL, staff hiring, facilities, NIT or CBI, conference-tournament double elimination (conference tournaments are single elimination), or bullpen fatigue between games.
  - **Bracket rules:** the committee's same-conference and geography rules are simplified.
  - **Marquee events:** after the announced years, fields are invited by prestige, and some details (such as the Navy–Notre Dame site rotation) are estimates.
  - **Conference tournaments:** baseball formats with complex hybrid stages (such as the Big Ten's double-elimination stage feeding a single-elimination bracket) are simplified to single elimination with byes or to double-elimination pools.
  - **Sites:** the basketball sites are the announced 2027 sites in every season, including later ones. Baseball regionals and supers are on campus, and the College World Series is in Omaha.
  - **Data:** program prestige, colors and venue capacities are estimates. Baseball tournament dates other than opening day and Omaha follow the 2026 pattern.

- **Balance** is tuned on aggregate statistics: about 26 points per team per game, 5.4 yards per play, 59% completions. It has not been tuned against real team-level 2026 data. The best quarterbacks still put up record-level seasons (5,000+ yards), and passing touchdowns outnumber rushing ones more than in real games.
- **Records and banners** start with your career; real school history (pre-2026 titles and records) is not included.
- **Playoff formats** other than 12 and 24 are what-ifs: there are no real 2026 rules for them, so auto-bid counts and the NY6 assignment follow the historical or proposed formats described above.
- **Committee rankings** use the same formula as the weekly poll (results, margin and strength via team ratings); there is no separate committee 'eye test' or head-to-head rule.
- **Saves** are large (about 40 MB). Autosave after each advance can take a moment on slow machines. Older national box scores are pruned; your own games are kept as scores.
- **Playbook:** about 30 offensive concepts and 9 defensive presets.
- **Special teams:**
  - Resolved from a call plus kicker, punter and special teams coordinator ratings. There are no individual coverage-unit players or return formations.
  - AI staffs choose a plan per game from their personnel, the opponent's returner and punter, the weather and the head coach's aggressiveness. They don't change it mid-game, and they don't call fakes or surprise onside kicks.
  - Fakes resolve as one designed run or pass, not a full play.
- **Postseason:** bowl selection follows contracts and pecking order but ignores travel and ticket politics. NIL market values and brand deals are formulas, not real figures, and AI programs don't negotiate NIL with their own players beyond retention deals.
- **Staff:**
  - Contracts are simple: salary plus a flat dismissal settlement, with no multi-year buyout schedules.
  - Position coaches are not tied to specific position groups. Their teaching and recruiting attributes are averaged across the staff.
- **Recruiting:** visits are abstracted; there are no in-season contact-period restrictions beyond hours.
- **Interface:** the UI is desktop-first, with keyboard shortcuts (Alt+1–0, Alt+W, Alt+S). On phones there is a bottom tab bar, but most tables are still dense.
- **Fast-forwarded history** uses a quick-result model (scores from starter ratings, plausible stat lines, simplified recruiting) rather than the full play-by-play engine, so stats from those seasons are approximate. A 25-season skip makes the save larger (about 40 MB).
- **Realignment** is one-directional by design: FCS schools move up to FBS, nothing else moves. There are no Power-conference raids, departures to independence or conferences folding.

## Suggested next steps

Special-teams return formations, in-game AI special-teams adjustments and AI fakes, contract negotiation for staff, save compression and web-worker simulation for faster advancing, team-level balance tuning, and a mobile layout.

## Layout

- `src/sim`: the engine and world simulation, with no React.
  - `engine/`: the football engine, AI, playbook and context.
  - `actions.ts`: permission-checked entry points used by the UI and tests.
- `src/ui`: React screens and the SVG field.
- `src/store`: IndexedDB persistence and migrations.
- `tests/`: Vitest checks.
