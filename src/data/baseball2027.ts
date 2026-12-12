// Baseball, 2027 season. Memberships and program strength are simulation estimates; see notes.
//
// Notes
// - Memberships reflect announced 2026-27 realignment as found in conference and school releases
//   (searched 2026-12-12). Key moves for the 2027 season:
//   * Pac-12 (rebuilt): Oregon State, Washington State, Fresno State, San Diego State, Texas State,
//     Gonzaga, plus Dallas Baptist as a baseball-only affiliate. Boise State, Colorado State and
//     Utah State do not sponsor baseball.
//   * Mountain West: nine baseball programs, adding Hawaii, UC Davis and Utah Tech (affiliate).
//     Grand Canyon is a full member. UTEP has no baseball.
//   * Big West: adds Cal Baptist, Sacramento State and Utah Valley (July 2026). UC San Diego and
//     UC Santa Barbara leave for the WCC only after 2026-27, so both stay in the Big West for 2027.
//   * WCC: Oregon State's affiliate stint ended and Gonzaga left for the Pac-12.
//   * Sun Belt: Louisiana Tech replaces Texas State. C-USA loses Louisiana Tech and Dallas Baptist.
//   * WAC rebranded as the United Athletic Conference (UAC) and took Austin Peay, Central Arkansas,
//     Eastern Kentucky, North Alabama and West Georgia from the ASUN. ASUN adds West Florida.
//   * Horizon adds Northern Illinois for baseball in 2027 (Purdue Fort Wayne no longer in the league).
//   * The MEAC no longer sponsors baseball; Coppin State, Delaware State, Maryland Eastern Shore and
//     Norfolk State play as NEC baseball affiliates.
// - Uncertain: Chicago State baseball status (not in the 2026 NEC baseball poll; omitted); exact
//   UAC baseball lineup (assumed the eight members that sponsor the sport); Southland assumed to be
//   11 teams (30-game round robin), East Texas A&M not sponsoring baseball.
// - No varsity baseball (excluded): Colorado, Iowa State, SMU, Syracuse, Wisconsin, Boise State,
//   Colorado State, Utah State, Wyoming, UTEP, North Texas, Tulsa, Temple, Arkansas State, Akron,
//   Buffalo, Drake, Northern Iowa, Furman, Chattanooga, Howard, Morgan State, NC Central, and others.
// - Prestige blends long-run tradition with 2026 results (Oklahoma champion; North Carolina runner-up;
//   Georgia, West Virginia, Texas, Alabama, Ole Miss, Troy in Omaha).
// - BASE_TOP25 is an internal estimate: no 2027 preseason poll had been published as of 2026-12-12.

export interface SportSchool { id: string; name: string; fullName: string; nickname: string; abbr: string; city: string; state: string; lat: number; lon: number; colors: [string, string] }
export interface SportConf { id: string; name: string; short: string; tier: 'power' | 'high' | 'mid' | 'low'; members: string[] }

const s = (id: string, name: string, fullName: string, nickname: string, abbr: string, city: string, state: string, lat: number, lon: number, c1: string, c2: string): SportSchool =>
  ({ id, name, fullName, nickname, abbr, city, state, lat, lon, colors: [c1, c2] });

// Schools that sponsor D1 baseball but are not in the football data set.
export const BASE_EXTRA_SCHOOLS: SportSchool[] = [
  s('dallas-baptist', 'Dallas Baptist', 'Dallas Baptist University', 'Patriots', 'DBU', 'Dallas', 'TX', 32.71, -96.94, '#002D62', '#C8102E'),
  s('gonzaga', 'Gonzaga', 'Gonzaga University', 'Bulldogs', 'GONZ', 'Spokane', 'WA', 47.67, -117.40, '#041E42', '#C8102E'),
  s('wichita-state', 'Wichita State', 'Wichita State University', 'Shockers', 'WICH', 'Wichita', 'KS', 37.72, -97.29, '#FFCD00', '#000000'),
  s('cal-state-bakersfield', 'Cal State Bakersfield', 'California State University, Bakersfield', 'Roadrunners', 'CSUB', 'Bakersfield', 'CA', 35.35, -119.10, '#003594', '#FFC72C'),
  s('cal-state-fullerton', 'Cal State Fullerton', 'California State University, Fullerton', 'Titans', 'CSUF', 'Fullerton', 'CA', 33.88, -117.89, '#00274C', '#FF7900'),
  s('cal-state-northridge', 'Cal State Northridge', 'California State University, Northridge', 'Matadors', 'CSUN', 'Northridge', 'CA', 34.24, -118.53, '#D22030', '#000000'),
  s('long-beach-state', 'Long Beach State', 'California State University, Long Beach', 'Dirtbags', 'LBSU', 'Long Beach', 'CA', 33.78, -118.11, '#000000', '#F0B323'),
  s('uc-irvine', 'UC Irvine', 'University of California, Irvine', 'Anteaters', 'UCI', 'Irvine', 'CA', 33.65, -117.84, '#0064A4', '#FFD200'),
  s('uc-riverside', 'UC Riverside', 'University of California, Riverside', 'Highlanders', 'UCR', 'Riverside', 'CA', 33.97, -117.33, '#003DA5', '#FFB81C'),
  s('uc-san-diego', 'UC San Diego', 'University of California San Diego', 'Tritons', 'UCSD', 'La Jolla', 'CA', 32.88, -117.24, '#182B49', '#C69214'),
  s('uc-santa-barbara', 'UC Santa Barbara', 'University of California, Santa Barbara', 'Gauchos', 'UCSB', 'Santa Barbara', 'CA', 34.41, -119.85, '#003660', '#FEBC11'),
  s('cal-baptist', 'Cal Baptist', 'California Baptist University', 'Lancers', 'CBU', 'Riverside', 'CA', 33.93, -117.43, '#002554', '#A27D2E'),
  s('utah-valley', 'Utah Valley', 'Utah Valley University', 'Wolverines', 'UVU', 'Orem', 'UT', 40.28, -111.71, '#275D38', '#FFFFFF'),
  s('grand-canyon', 'Grand Canyon', 'Grand Canyon University', 'Antelopes', 'GCU', 'Phoenix', 'AZ', 33.51, -112.13, '#522398', '#FFFFFF'),
  s('loyola-marymount', 'Loyola Marymount', 'Loyola Marymount University', 'Lions', 'LMU', 'Los Angeles', 'CA', 33.97, -118.42, '#00205B', '#AB0C2F'),
  s('pacific', 'Pacific', 'University of the Pacific', 'Tigers', 'PAC', 'Stockton', 'CA', 37.98, -121.31, '#F47920', '#000000'),
  s('pepperdine', 'Pepperdine', 'Pepperdine University', 'Waves', 'PEPP', 'Malibu', 'CA', 34.04, -118.71, '#00205C', '#F26D21'),
  s('portland', 'Portland', 'University of Portland', 'Pilots', 'PORT', 'Portland', 'OR', 45.57, -122.73, '#1E1656', '#FFFFFF'),
  s('saint-marys', "Saint Mary's", "Saint Mary's College of California", 'Gaels', 'SMC', 'Moraga', 'CA', 37.84, -122.11, '#D50032', '#06315B'),
  s('santa-clara', 'Santa Clara', 'Santa Clara University', 'Broncos', 'SCU', 'Santa Clara', 'CA', 37.35, -121.94, '#862633', '#FFFFFF'),
  s('san-francisco', 'San Francisco', 'University of San Francisco', 'Dons', 'USF', 'San Francisco', 'CA', 37.78, -122.45, '#00543C', '#FDBB30'),
  s('seattle-u', 'Seattle U', 'Seattle University', 'Redhawks', 'SEA', 'Seattle', 'WA', 47.61, -122.32, '#AA0000', '#FFFFFF'),
  s('belmont', 'Belmont', 'Belmont University', 'Bruins', 'BEL', 'Nashville', 'TN', 36.13, -86.79, '#002469', '#C8102E'),
  s('bradley', 'Bradley', 'Bradley University', 'Braves', 'BRAD', 'Peoria', 'IL', 40.70, -89.62, '#A50000', '#FFFFFF'),
  s('evansville', 'Evansville', 'University of Evansville', 'Purple Aces', 'EVAN', 'Evansville', 'IN', 37.97, -87.53, '#4F2683', '#F47920'),
  s('uic', 'UIC', 'University of Illinois Chicago', 'Flames', 'UIC', 'Chicago', 'IL', 41.87, -87.65, '#001E62', '#D50032'),
  s('charleston', 'Charleston', 'College of Charleston', 'Cougars', 'COFC', 'Charleston', 'SC', 32.78, -79.94, '#800000', '#C5B783'),
  s('hofstra', 'Hofstra', 'Hofstra University', 'Pride', 'HOF', 'Hempstead', 'NY', 40.71, -73.60, '#00338D', '#FFD100'),
  s('northeastern', 'Northeastern', 'Northeastern University', 'Huskies', 'NE', 'Boston', 'MA', 42.34, -71.09, '#C8102E', '#000000'),
  s('unc-wilmington', 'UNC Wilmington', 'University of North Carolina Wilmington', 'Seahawks', 'UNCW', 'Wilmington', 'NC', 34.23, -77.87, '#006666', '#FFD600'),
  s('george-mason', 'George Mason', 'George Mason University', 'Patriots', 'GMU', 'Fairfax', 'VA', 38.83, -77.31, '#006633', '#FFCC33'),
  s('george-washington', 'George Washington', 'The George Washington University', 'Revolutionaries', 'GW', 'Washington', 'DC', 38.90, -77.05, '#033C5A', '#AA9868'),
  s('la-salle', 'La Salle', 'La Salle University', 'Explorers', 'LAS', 'Philadelphia', 'PA', 40.04, -75.16, '#003366', '#FFCC00'),
  s('saint-josephs', "Saint Joseph's", "Saint Joseph's University", 'Hawks', 'SJU', 'Philadelphia', 'PA', 39.99, -75.24, '#9E1B32', '#A1A1A4'),
  s('saint-louis', 'Saint Louis', 'Saint Louis University', 'Billikens', 'SLU', 'St. Louis', 'MO', 38.64, -90.23, '#003DA5', '#FFFFFF'),
  s('st-bonaventure', 'St. Bonaventure', 'St. Bonaventure University', 'Bonnies', 'SBU', 'St. Bonaventure', 'NY', 42.08, -78.48, '#54261A', '#FFFFFF'),
  s('vcu', 'VCU', 'Virginia Commonwealth University', 'Rams', 'VCU', 'Richmond', 'VA', 37.55, -77.45, '#000000', '#FFB300'),
  s('bellarmine', 'Bellarmine', 'Bellarmine University', 'Knights', 'BELL', 'Louisville', 'KY', 38.22, -85.70, '#A6192E', '#787878'),
  s('florida-gulf-coast', 'Florida Gulf Coast', 'Florida Gulf Coast University', 'Eagles', 'FGCU', 'Fort Myers', 'FL', 26.46, -81.77, '#002D72', '#00885A'),
  s('jacksonville', 'Jacksonville', 'Jacksonville University', 'Dolphins', 'JU', 'Jacksonville', 'FL', 30.35, -81.61, '#004638', '#FFFFFF'),
  s('lipscomb', 'Lipscomb', 'Lipscomb University', 'Bisons', 'LIP', 'Nashville', 'TN', 36.11, -86.80, '#331E54', '#F4AA00'),
  s('north-florida', 'North Florida', 'University of North Florida', 'Ospreys', 'UNF', 'Jacksonville', 'FL', 30.27, -81.51, '#002D72', '#8A8D8F'),
  s('queens', 'Queens', 'Queens University of Charlotte', 'Royals', 'QU', 'Charlotte', 'NC', 35.19, -80.83, '#002D62', '#A6A6A6'),
  s('creighton', 'Creighton', 'Creighton University', 'Bluejays', 'CREI', 'Omaha', 'NE', 41.27, -95.95, '#005CA9', '#FFFFFF'),
  s('st-johns', "St. John's", "St. John's University", 'Red Storm', 'SJU', 'Queens', 'NY', 40.72, -73.79, '#BA0C2F', '#FFFFFF'),
  s('seton-hall', 'Seton Hall', 'Seton Hall University', 'Pirates', 'HALL', 'South Orange', 'NJ', 40.74, -74.25, '#004488', '#A2AAAD'),
  s('xavier', 'Xavier', 'Xavier University', 'Musketeers', 'XAV', 'Cincinnati', 'OH', 39.15, -84.47, '#0C2340', '#9EA2A2'),
  s('high-point', 'High Point', 'High Point University', 'Panthers', 'HPU', 'High Point', 'NC', 35.97, -79.99, '#330072', '#FFFFFF'),
  s('longwood', 'Longwood', 'Longwood University', 'Lancers', 'LONG', 'Farmville', 'VA', 37.30, -78.40, '#003273', '#9EA2A2'),
  s('radford', 'Radford', 'Radford University', 'Highlanders', 'RAD', 'Radford', 'VA', 37.14, -80.55, '#C2011B', '#FFFFFF'),
  s('unc-asheville', 'UNC Asheville', 'University of North Carolina Asheville', 'Bulldogs', 'UNCA', 'Asheville', 'NC', 35.62, -82.57, '#003DA5', '#FFFFFF'),
  s('usc-upstate', 'USC Upstate', 'University of South Carolina Upstate', 'Spartans', 'UPST', 'Spartanburg', 'SC', 34.99, -81.97, '#00703C', '#000000'),
  s('winthrop', 'Winthrop', 'Winthrop University', 'Eagles', 'WIN', 'Rock Hill', 'SC', 34.94, -81.03, '#872434', '#FFC72C'),
  s('unc-greensboro', 'UNC Greensboro', 'University of North Carolina at Greensboro', 'Spartans', 'UNCG', 'Greensboro', 'NC', 36.07, -79.81, '#0F2044', '#FFB71B'),
  s('new-orleans', 'New Orleans', 'University of New Orleans', 'Privateers', 'UNO', 'New Orleans', 'LA', 30.03, -90.07, '#003399', '#A7A9AC'),
  s('texas-am-corpus-christi', 'Texas A&M-Corpus Christi', 'Texas A&M University-Corpus Christi', 'Islanders', 'AMCC', 'Corpus Christi', 'TX', 27.71, -97.33, '#0067C5', '#007F3E'),
  s('ut-arlington', 'UT Arlington', 'University of Texas at Arlington', 'Mavericks', 'UTA', 'Arlington', 'TX', 32.73, -97.11, '#0064B1', '#F58025'),
  s('milwaukee', 'Milwaukee', 'University of Wisconsin-Milwaukee', 'Panthers', 'MILW', 'Milwaukee', 'WI', 43.08, -87.88, '#000000', '#FFBD00'),
  s('northern-kentucky', 'Northern Kentucky', 'Northern Kentucky University', 'Norse', 'NKU', 'Highland Heights', 'KY', 39.03, -84.46, '#000000', '#FFC72C'),
  s('oakland', 'Oakland', 'Oakland University', 'Golden Grizzlies', 'OAK', 'Rochester', 'MI', 42.67, -83.22, '#000000', '#B59A57'),
  s('wright-state', 'Wright State', 'Wright State University', 'Raiders', 'WRST', 'Dayton', 'OH', 39.78, -84.06, '#006A4D', '#CBA052'),
  s('omaha', 'Omaha', 'University of Nebraska Omaha', 'Mavericks', 'OMA', 'Omaha', 'NE', 41.26, -96.01, '#000000', '#D71920'),
  s('oral-roberts', 'Oral Roberts', 'Oral Roberts University', 'Golden Eagles', 'ORU', 'Tulsa', 'OK', 36.05, -95.95, '#002F5F', '#C5B358'),
  s('binghamton', 'Binghamton', 'Binghamton University', 'Bearcats', 'BING', 'Vestal', 'NY', 42.09, -75.97, '#005A43', '#FFFFFF'),
  s('njit', 'NJIT', 'New Jersey Institute of Technology', 'Highlanders', 'NJIT', 'Newark', 'NJ', 40.74, -74.18, '#D22630', '#071D49'),
  s('umass-lowell', 'UMass Lowell', 'University of Massachusetts Lowell', 'River Hawks', 'UML', 'Lowell', 'MA', 42.65, -71.32, '#0067B1', '#C8102E'),
  s('umbc', 'UMBC', 'University of Maryland, Baltimore County', 'Retrievers', 'UMBC', 'Baltimore', 'MD', 39.26, -76.71, '#000000', '#FDB515'),
  s('canisius', 'Canisius', 'Canisius University', 'Golden Griffins', 'CAN', 'Buffalo', 'NY', 42.93, -78.85, '#0E2756', '#FFBA00'),
  s('fairfield', 'Fairfield', 'Fairfield University', 'Stags', 'FAIR', 'Fairfield', 'CT', 41.16, -73.26, '#C8102E', '#000000'),
  s('iona', 'Iona', 'Iona University', 'Gaels', 'IONA', 'New Rochelle', 'NY', 40.93, -73.79, '#6F2C3F', '#FFB81C'),
  s('manhattan', 'Manhattan', 'Manhattan University', 'Jaspers', 'MAN', 'Riverdale', 'NY', 40.89, -73.90, '#00703C', '#FFFFFF'),
  s('mount-st-marys', "Mount St. Mary's", "Mount St. Mary's University", 'Mountaineers', 'MSM', 'Emmitsburg', 'MD', 39.68, -77.35, '#003366', '#85754E'),
  s('niagara', 'Niagara', 'Niagara University', 'Purple Eagles', 'NIAG', 'Lewiston', 'NY', 43.14, -79.04, '#582C83', '#FFFFFF'),
  s('quinnipiac', 'Quinnipiac', 'Quinnipiac University', 'Bobcats', 'QUIN', 'Hamden', 'CT', 41.42, -72.89, '#0C2340', '#FFB81C'),
  s('rider', 'Rider', 'Rider University', 'Broncs', 'RID', 'Lawrenceville', 'NJ', 40.28, -74.74, '#981E32', '#FFFFFF'),
  s('saint-peters', "Saint Peter's", "Saint Peter's University", 'Peacocks', 'SPU', 'Jersey City', 'NJ', 40.73, -74.06, '#0033A0', '#FFFFFF'),
  s('siena', 'Siena', 'Siena College', 'Saints', 'SIE', 'Loudonville', 'NY', 42.72, -73.75, '#006B54', '#FFC72C'),
  s('le-moyne', 'Le Moyne', 'Le Moyne College', 'Dolphins', 'LEM', 'Syracuse', 'NY', 43.05, -76.09, '#006341', '#B4975A'),
  s('fairleigh-dickinson', 'Fairleigh Dickinson', 'Fairleigh Dickinson University', 'Knights', 'FDU', 'Teaneck', 'NJ', 40.89, -74.03, '#002D62', '#C8102E'),
  s('coppin-state', 'Coppin State', 'Coppin State University', 'Eagles', 'COPP', 'Baltimore', 'MD', 39.31, -76.66, '#2D2A7B', '#FFC72C'),
  s('maryland-eastern-shore', 'Maryland Eastern Shore', 'University of Maryland Eastern Shore', 'Hawks', 'UMES', 'Princess Anne', 'MD', 38.21, -75.68, '#8B0000', '#A2AAAD'),
  s('siue', 'SIUE', 'Southern Illinois University Edwardsville', 'Cougars', 'SIUE', 'Edwardsville', 'IL', 38.79, -89.99, '#C8102E', '#000000'),
  s('little-rock', 'Little Rock', 'University of Arkansas at Little Rock', 'Trojans', 'UALR', 'Little Rock', 'AR', 34.72, -92.34, '#6F263D', '#A2AAAD'),
  s('southern-indiana', 'Southern Indiana', 'University of Southern Indiana', 'Screaming Eagles', 'USI', 'Evansville', 'IN', 37.96, -87.68, '#002D72', '#C8102E'),
];

export const BASE_CONFS: SportConf[] = [
  { id: 'sec', name: 'Southeastern Conference', short: 'SEC', tier: 'power', members: ['alabama', 'arkansas', 'auburn', 'florida', 'georgia', 'kentucky', 'lsu', 'mississippi-state', 'missouri', 'oklahoma', 'ole-miss', 'south-carolina', 'tennessee', 'texas', 'texas-am', 'vanderbilt'] },
  { id: 'acc', name: 'Atlantic Coast Conference', short: 'ACC', tier: 'power', members: ['boston-college', 'california', 'clemson', 'duke', 'florida-state', 'georgia-tech', 'louisville', 'miami', 'north-carolina', 'nc-state', 'notre-dame', 'pittsburgh', 'stanford', 'virginia', 'virginia-tech', 'wake-forest'] },
  { id: 'big12', name: 'Big 12 Conference', short: 'Big 12', tier: 'power', members: ['arizona', 'arizona-state', 'baylor', 'byu', 'cincinnati', 'houston', 'kansas', 'kansas-state', 'oklahoma-state', 'tcu', 'texas-tech', 'ucf', 'utah', 'west-virginia'] },
  { id: 'b1g', name: 'Big Ten Conference', short: 'Big Ten', tier: 'power', members: ['illinois', 'indiana', 'iowa', 'maryland', 'michigan', 'michigan-state', 'minnesota', 'nebraska', 'northwestern', 'ohio-state', 'oregon', 'penn-state', 'purdue', 'rutgers', 'ucla', 'usc', 'washington'] },
  { id: 'pac12', name: 'Pac-12 Conference', short: 'Pac-12', tier: 'high', members: ['oregon-state', 'washington-state', 'fresno-state', 'san-diego-state', 'texas-state', 'gonzaga', 'dallas-baptist'] },
  { id: 'sbc', name: 'Sun Belt Conference', short: 'Sun Belt', tier: 'high', members: ['appalachian-state', 'coastal-carolina', 'georgia-southern', 'georgia-state', 'james-madison', 'louisiana', 'louisiana-monroe', 'louisiana-tech', 'marshall', 'old-dominion', 'south-alabama', 'southern-miss', 'troy'] },
  { id: 'aac', name: 'American Conference', short: 'American', tier: 'high', members: ['charlotte', 'east-carolina', 'florida-atlantic', 'memphis', 'rice', 'south-florida', 'tulane', 'uab', 'utsa', 'wichita-state'] },
  { id: 'cusa', name: 'Conference USA', short: 'C-USA', tier: 'high', members: ['delaware', 'fiu', 'jacksonville-state', 'kennesaw-state', 'liberty', 'middle-tennessee', 'missouri-state', 'new-mexico-state', 'sam-houston', 'western-kentucky'] },
  { id: 'bigwest', name: 'Big West Conference', short: 'Big West', tier: 'high', members: ['cal-poly', 'cal-state-bakersfield', 'cal-state-fullerton', 'cal-state-northridge', 'long-beach-state', 'uc-irvine', 'uc-riverside', 'uc-san-diego', 'uc-santa-barbara', 'cal-baptist', 'sacramento-state', 'utah-valley'] },
  { id: 'mw', name: 'Mountain West Conference', short: 'Mountain West', tier: 'mid', members: ['air-force', 'nevada', 'new-mexico', 'san-jose-state', 'unlv', 'grand-canyon', 'hawaii', 'uc-davis', 'utah-tech'] },
  { id: 'wcc', name: 'West Coast Conference', short: 'WCC', tier: 'mid', members: ['loyola-marymount', 'pacific', 'pepperdine', 'portland', 'saint-marys', 'san-diego', 'santa-clara', 'san-francisco', 'seattle-u'] },
  { id: 'mvc', name: 'Missouri Valley Conference', short: 'MVC', tier: 'mid', members: ['belmont', 'bradley', 'evansville', 'illinois-state', 'indiana-state', 'murray-state', 'southern-illinois', 'uic', 'valparaiso'] },
  { id: 'caa', name: 'Coastal Athletic Association', short: 'CAA', tier: 'mid', members: ['campbell', 'charleston', 'elon', 'hofstra', 'monmouth', 'north-carolina-at', 'northeastern', 'stony-brook', 'towson', 'unc-wilmington', 'william-and-mary'] },
  { id: 'a10', name: 'Atlantic 10 Conference', short: 'A-10', tier: 'mid', members: ['davidson', 'dayton', 'fordham', 'george-mason', 'george-washington', 'la-salle', 'rhode-island', 'richmond', 'saint-josephs', 'saint-louis', 'st-bonaventure', 'vcu'] },
  { id: 'asun', name: 'ASUN Conference', short: 'ASUN', tier: 'mid', members: ['bellarmine', 'florida-gulf-coast', 'jacksonville', 'lipscomb', 'north-florida', 'queens', 'stetson', 'west-florida'] },
  { id: 'bigeast', name: 'Big East Conference', short: 'Big East', tier: 'mid', members: ['butler', 'creighton', 'georgetown', 'seton-hall', 'st-johns', 'uconn', 'villanova', 'xavier'] },
  { id: 'bigsouth', name: 'Big South Conference', short: 'Big South', tier: 'mid', members: ['charleston-southern', 'gardner-webb', 'high-point', 'longwood', 'presbyterian', 'radford', 'unc-asheville', 'usc-upstate', 'winthrop'] },
  { id: 'socon', name: 'Southern Conference', short: 'SoCon', tier: 'mid', members: ['etsu', 'mercer', 'samford', 'the-citadel', 'unc-greensboro', 'vmi', 'western-carolina', 'wofford'] },
  { id: 'southland', name: 'Southland Conference', short: 'Southland', tier: 'mid', members: ['houston-christian', 'incarnate-word', 'lamar', 'mcneese', 'new-orleans', 'nicholls', 'northwestern-state', 'southeastern-louisiana', 'stephen-f-austin', 'texas-am-corpus-christi', 'utrgv'] },
  { id: 'uac', name: 'United Athletic Conference', short: 'UAC', tier: 'mid', members: ['abilene-christian', 'austin-peay', 'central-arkansas', 'eastern-kentucky', 'north-alabama', 'tarleton-state', 'ut-arlington', 'west-georgia'] },
  { id: 'mac', name: 'Mid-American Conference', short: 'MAC', tier: 'mid', members: ['ball-state', 'bowling-green', 'central-michigan', 'eastern-michigan', 'kent-state', 'miami-oh', 'ohio', 'toledo', 'umass', 'western-michigan'] },
  { id: 'horizon', name: 'Horizon League', short: 'Horizon', tier: 'low', members: ['milwaukee', 'northern-illinois', 'northern-kentucky', 'oakland', 'wright-state', 'youngstown-state'] },
  { id: 'summit', name: 'Summit League', short: 'Summit', tier: 'low', members: ['north-dakota-state', 'northern-colorado', 'omaha', 'oral-roberts', 'south-dakota-state', 'st-thomas'] },
  { id: 'ae', name: 'America East Conference', short: 'America East', tier: 'low', members: ['albany', 'binghamton', 'bryant', 'maine', 'njit', 'umass-lowell', 'umbc'] },
  { id: 'patriot', name: 'Patriot League', short: 'Patriot', tier: 'low', members: ['army', 'bucknell', 'holy-cross', 'lafayette', 'lehigh', 'navy'] },
  { id: 'ivy', name: 'Ivy League', short: 'Ivy', tier: 'low', members: ['brown', 'columbia', 'cornell', 'dartmouth', 'harvard', 'penn', 'princeton', 'yale'] },
  { id: 'maac', name: 'Metro Atlantic Athletic Conference', short: 'MAAC', tier: 'low', members: ['canisius', 'fairfield', 'iona', 'manhattan', 'marist', 'merrimack', 'mount-st-marys', 'niagara', 'quinnipiac', 'rider', 'sacred-heart', 'saint-peters', 'siena'] },
  { id: 'nec', name: 'Northeast Conference', short: 'NEC', tier: 'low', members: ['central-connecticut', 'fairleigh-dickinson', 'le-moyne', 'liu', 'mercyhurst', 'new-haven', 'stonehill', 'wagner', 'coppin-state', 'delaware-state', 'maryland-eastern-shore', 'norfolk-state'] },
  { id: 'ovc', name: 'Ohio Valley Conference', short: 'OVC', tier: 'low', members: ['eastern-illinois', 'lindenwood', 'little-rock', 'morehead-state', 'siue', 'southeast-missouri', 'southern-indiana', 'tennessee-tech', 'ut-martin', 'western-illinois'] },
  { id: 'swac', name: 'Southwestern Athletic Conference', short: 'SWAC', tier: 'low', members: ['alabama-am', 'alabama-state', 'alcorn-state', 'arkansas-pine-bluff', 'bethune-cookman', 'florida-am', 'grambling-state', 'jackson-state', 'mississippi-valley-state', 'prairie-view-am', 'southern', 'texas-southern'] },
  // No D1 baseball independents identified for 2027 (Oregon State's independent years ended in 2025).
  { id: 'ind', name: 'Independents', short: 'Ind', tier: 'low', members: [] },
];

export const BASE_PRESTIGE: Record<string, number> = {
  // SEC
  lsu: 95, tennessee: 92, arkansas: 92, florida: 91, georgia: 91, oklahoma: 91, vanderbilt: 90, texas: 89, 'texas-am': 88,
  'ole-miss': 87, alabama: 85, auburn: 85, 'mississippi-state': 85, kentucky: 76, 'south-carolina': 74, missouri: 58,
  // ACC
  'north-carolina': 91, 'florida-state': 87, 'wake-forest': 86, 'georgia-tech': 86, virginia: 85, clemson: 84, louisville: 82,
  'nc-state': 82, stanford: 80, miami: 80, duke: 78, 'virginia-tech': 72, 'notre-dame': 72, 'boston-college': 66, california: 62, pittsburgh: 60,
  // Big 12
  tcu: 84, 'west-virginia': 83, arizona: 79, 'oklahoma-state': 79, 'arizona-state': 76, kansas: 74, ucf: 71, 'texas-tech': 70,
  'kansas-state': 70, baylor: 66, houston: 65, cincinnati: 63, utah: 62, byu: 60,
  // Big Ten
  ucla: 92, oregon: 82, usc: 74, nebraska: 74, michigan: 72, indiana: 70, iowa: 70, maryland: 70, illinois: 66, purdue: 64,
  rutgers: 64, 'ohio-state': 62, washington: 62, 'penn-state': 60, minnesota: 58, 'michigan-state': 58, northwestern: 54,
  // Pac-12
  'oregon-state': 88, 'dallas-baptist': 82, 'texas-state': 64, gonzaga: 62, 'san-diego-state': 60, 'fresno-state': 58, 'washington-state': 56,
  // Sun Belt
  'coastal-carolina': 86, 'southern-miss': 82, troy: 81, louisiana: 74, 'louisiana-tech': 68, 'georgia-southern': 68, 'appalachian-state': 66,
  'south-alabama': 64, 'old-dominion': 62, 'james-madison': 60, 'georgia-state': 58, marshall: 50, 'louisiana-monroe': 50,
  // American
  'east-carolina': 82, 'florida-atlantic': 68, tulane: 66, 'wichita-state': 64, 'south-florida': 64, charlotte: 62, utsa: 62,
  uab: 58, rice: 56, memphis: 56,
  // C-USA
  liberty: 64, 'kennesaw-state': 58, 'western-kentucky': 56, 'jacksonville-state': 56, 'missouri-state': 54, 'middle-tennessee': 52,
  'sam-houston': 52, fiu: 50, 'new-mexico-state': 48, delaware: 46,
  // Big West
  'uc-irvine': 72, 'cal-poly': 72, 'uc-santa-barbara': 72, 'cal-state-fullerton': 66, 'long-beach-state': 64, 'uc-san-diego': 58,
  'cal-baptist': 52, 'sacramento-state': 52, 'cal-state-northridge': 48, 'utah-valley': 48, 'uc-riverside': 46, 'cal-state-bakersfield': 40,
  // Mountain West
  'grand-canyon': 60, 'new-mexico': 54, hawaii: 54, nevada: 52, unlv: 52, 'air-force': 50, 'san-jose-state': 48, 'uc-davis': 42, 'utah-tech': 38,
  // WCC
  'san-diego': 58, 'loyola-marymount': 56, 'saint-marys': 54, pepperdine: 54, portland: 50, 'santa-clara': 50, 'san-francisco': 50,
  pacific: 44, 'seattle-u': 42,
  // MVC
  'indiana-state': 60, 'murray-state': 58, 'southern-illinois': 56, uic: 54, 'illinois-state': 52, evansville: 50, belmont: 50,
  bradley: 44, valparaiso: 38,
  // CAA
  'unc-wilmington': 62, northeastern: 62, campbell: 60, charleston: 58, elon: 54, 'stony-brook': 50, hofstra: 46, 'william-and-mary': 44,
  monmouth: 42, towson: 42, 'north-carolina-at': 40,
  // A-10
  'rhode-island': 56, vcu: 56, 'saint-louis': 52, davidson: 50, 'george-mason': 48, fordham: 46, richmond: 46, 'george-washington': 44,
  'saint-josephs': 44, dayton: 42, 'st-bonaventure': 38, 'la-salle': 32,
  // ASUN
  'north-florida': 56, 'florida-gulf-coast': 56, stetson: 56, jacksonville: 50, lipscomb: 50, bellarmine: 40, 'west-florida': 40, queens: 38,
  // Big East
  uconn: 64, 'st-johns': 62, creighton: 54, xavier: 50, 'seton-hall': 50, georgetown: 40, butler: 40, villanova: 38,
  // Big South
  'high-point': 54, 'usc-upstate': 50, winthrop: 46, radford: 44, 'charleston-southern': 44, 'gardner-webb': 40, presbyterian: 38,
  longwood: 38, 'unc-asheville': 36,
  // SoCon
  samford: 54, etsu: 52, mercer: 52, wofford: 48, 'unc-greensboro': 46, 'the-citadel': 44, 'western-carolina': 42, vmi: 36,
  // Southland
  lamar: 54, 'southeastern-louisiana': 54, mcneese: 50, utrgv: 50, nicholls: 48, 'northwestern-state': 44, 'stephen-f-austin': 42,
  'new-orleans': 42, 'houston-christian': 40, 'incarnate-word': 40, 'texas-am-corpus-christi': 38,
  // UAC
  'austin-peay': 52, 'central-arkansas': 48, 'ut-arlington': 46, 'abilene-christian': 46, 'tarleton-state': 44, 'north-alabama': 44,
  'eastern-kentucky': 42, 'west-georgia': 36,
  // MAC
  'kent-state': 52, 'ball-state': 52, 'central-michigan': 48, toledo: 42, 'miami-oh': 40, ohio: 40, 'bowling-green': 40,
  'western-michigan': 36, 'eastern-michigan': 34, umass: 34,
  // Horizon
  'wright-state': 50, milwaukee: 40, 'northern-kentucky': 38, 'northern-illinois': 38, oakland: 36, 'youngstown-state': 34,
  // Summit
  'oral-roberts': 54, omaha: 40, 'st-thomas': 40, 'south-dakota-state': 40, 'north-dakota-state': 36, 'northern-colorado': 30,
  // America East
  bryant: 46, binghamton: 42, njit: 36, maine: 36, 'umass-lowell': 32, albany: 30, umbc: 28,
  // Patriot
  army: 46, navy: 42, bucknell: 30, lehigh: 30, 'holy-cross': 28, lafayette: 26,
  // Ivy
  penn: 40, columbia: 38, yale: 34, harvard: 30, princeton: 30, dartmouth: 28, cornell: 26, brown: 24,
  // MAAC
  fairfield: 40, niagara: 32, rider: 32, canisius: 32, marist: 32, quinnipiac: 30, 'sacred-heart': 30, 'mount-st-marys': 28,
  siena: 26, iona: 24, manhattan: 24, merrimack: 22, 'saint-peters': 18,
  // NEC
  'central-connecticut': 38, liu: 32, wagner: 30, 'le-moyne': 28, 'fairleigh-dickinson': 26, 'new-haven': 22, stonehill: 18,
  mercyhurst: 18, 'norfolk-state': 18, 'coppin-state': 16, 'delaware-state': 12, 'maryland-eastern-shore': 10,
  // OVC
  'little-rock': 46, 'southeast-missouri': 40, siue: 38, 'tennessee-tech': 38, 'eastern-illinois': 34, 'morehead-state': 32,
  'southern-indiana': 30, lindenwood: 28, 'ut-martin': 26, 'western-illinois': 22,
  // SWAC
  'alabama-state': 32, 'jackson-state': 30, 'bethune-cookman': 30, southern: 30, 'florida-am': 28, 'grambling-state': 26,
  'texas-southern': 24, 'alcorn-state': 22, 'alabama-am': 22, 'prairie-view-am': 20, 'arkansas-pine-bluff': 18, 'mississippi-valley-state': 12,
};

// Ballpark and approximate seating capacity (power and high tiers).
export const BASE_VENUES: Record<string, [string, number]> = {
  // SEC
  alabama: ['Sewell-Thomas Stadium', 5800], arkansas: ['Baum-Walker Stadium', 11084], auburn: ['Plainsman Park', 4096],
  florida: ['Condron Family Ballpark', 7000], georgia: ['Foley Field', 3633], kentucky: ['Kentucky Proud Park', 4000],
  lsu: ['Alex Box Stadium, Skip Bertman Field', 10326], 'mississippi-state': ['Dudy Noble Field', 15000], missouri: ['Taylor Stadium', 3031],
  oklahoma: ["L. Dale Mitchell Park", 3180], 'ole-miss': ['Swayze Field', 10715], 'south-carolina': ['Founders Park', 8242],
  tennessee: ['Lindsey Nelson Stadium', 4283], texas: ['UFCU Disch-Falk Field', 7373], 'texas-am': ['Olsen Field at Blue Bell Park', 6100],
  vanderbilt: ['Hawkins Field', 3700],
  // ACC
  'boston-college': ['Harrington Athletics Village', 1000], california: ['Evans Diamond', 2500], clemson: ['Doug Kingsmore Stadium', 6217],
  duke: ['Jack Coombs Field', 2000], 'florida-state': ['Dick Howser Stadium', 6700], 'georgia-tech': ['Russ Chandler Stadium', 4157],
  louisville: ['Jim Patterson Stadium', 6000], miami: ['Alex Rodriguez Park at Mark Light Field', 5000], 'north-carolina': ['Boshamer Stadium', 4100],
  'nc-state': ['Doak Field', 3048], 'notre-dame': ['Frank Eck Stadium', 2500], pittsburgh: ['Charles L. Cost Field', 900],
  stanford: ['Klein Field at Sunken Diamond', 4000], virginia: ['Disharoon Park', 5919], 'virginia-tech': ['English Field', 4000],
  'wake-forest': ['David F. Couch Ballpark', 3823],
  // Big 12
  arizona: ['Hi Corbett Field', 9500], 'arizona-state': ['Phoenix Municipal Stadium', 8775], baylor: ['Baylor Ballpark', 5000],
  byu: ['Larry H. Miller Field', 2204], cincinnati: ['Marge Schott Stadium', 3085], houston: ['Schroeder Park', 3500],
  kansas: ['Hoglund Ballpark', 2500], 'kansas-state': ['Tointon Family Stadium', 2331], 'oklahoma-state': ["O'Brate Stadium", 8000],
  tcu: ['Lupton Stadium', 4500], 'texas-tech': ['Dan Law Field at Rip Griffin Park', 5050], ucf: ['John Euliano Park', 3841],
  utah: ['Smith\'s Ballpark', 14511], 'west-virginia': ['Kendrick Family Ballpark', 3500],
  // Big Ten
  illinois: ['Illinois Field', 3000], indiana: ['Bart Kaufman Field', 2500], iowa: ['Duane Banks Field', 3000],
  maryland: ['Bob "Turtle" Smith Stadium', 2500], michigan: ['Ray Fisher Stadium', 4000], 'michigan-state': ['McLane Stadium at Kobs Field', 2500],
  minnesota: ['Siebert Field', 1420], nebraska: ['Haymarket Park', 8500], northwestern: ['Rocky & Berenice Miller Park', 600],
  'ohio-state': ['Bill Davis Stadium', 4450], oregon: ['PK Park', 4000], 'penn-state': ['Medlar Field at Lubrano Park', 5570],
  purdue: ['Alexander Field', 1500], rutgers: ['Bainton Field', 1500], ucla: ['Jackie Robinson Stadium', 1820],
  usc: ['Dedeaux Field', 2500], washington: ['Husky Ballpark', 2200],
  // Pac-12
  'oregon-state': ['Goss Stadium at Coleman Field', 3248], 'washington-state': ['Bailey-Brayton Field', 3500], 'fresno-state': ['Pete Beiden Field', 3575],
  'san-diego-state': ['Tony Gwynn Stadium', 3000], 'texas-state': ['Bobcat Ballpark', 2600], gonzaga: ['Patterson Baseball Complex', 1500],
  'dallas-baptist': ['Horner Ballpark', 2000],
  // Sun Belt
  'appalachian-state': ['Beaver Field at Jim and Bettie Smith Stadium', 1000], 'coastal-carolina': ['Springs Brooks Stadium', 5500],
  'georgia-southern': ['J.I. Clements Stadium', 3000], 'georgia-state': ['GSU Baseball Complex', 1000], 'james-madison': ['Eagle Field at Veterans Memorial Park', 1200],
  louisiana: ['M.L. "Tigue" Moore Field at Russo Park', 3755], 'louisiana-monroe': ['Lou St. Amant Field', 2000], 'louisiana-tech': ['J.C. Love Field at Pat Patterson Park', 3000],
  marshall: ['Jack Cook Field', 3500], 'old-dominion': ['Bud Metheny Baseball Complex', 2500], 'south-alabama': ['Eddie Stanky Field', 3500],
  'southern-miss': ['Pete Taylor Park', 4300], troy: ['Riddle-Pace Field', 2000],
  // American
  charlotte: ['Robert & Mariam Hayes Stadium', 3000], 'east-carolina': ['Clark-LeClair Stadium', 5000], 'florida-atlantic': ['FAU Baseball Stadium', 2000],
  memphis: ['FedExPark', 2000], rice: ['Reckling Park', 3000], 'south-florida': ['USF Baseball Stadium', 3211], tulane: ['Greer Field at Turchin Stadium', 5000],
  uab: ['Jerry D. Young Memorial Field', 1000], utsa: ['Roadrunner Field', 800], 'wichita-state': ['Eck Stadium', 7851],
  // C-USA
  delaware: ['Bob Hannah Stadium', 1300], fiu: ['FIU Baseball Stadium', 2000], 'jacksonville-state': ['Rudy Abbott Field', 1000],
  'kennesaw-state': ['Stillwell Stadium', 1200], liberty: ['Liberty Baseball Stadium', 4000], 'middle-tennessee': ['Reese Smith Jr. Field', 2600],
  'missouri-state': ['Hammons Field', 7986], 'new-mexico-state': ['Presley Askew Field', 1000], 'sam-houston': ['Don Sanders Stadium', 1163],
  'western-kentucky': ['Nick Denes Field', 1500],
  // Big West
  'cal-poly': ['Robin Baggett Stadium', 3138], 'cal-state-bakersfield': ['Hardt Field', 1000], 'cal-state-fullerton': ['Goodwin Field', 3500],
  'cal-state-northridge': ['Matador Field', 1200], 'long-beach-state': ['Blair Field', 3238], 'uc-irvine': ['Cicerone Field at Anteater Ballpark', 3200],
  'uc-riverside': ['Riverside Sports Complex', 2500], 'uc-san-diego': ['Triton Ballpark', 1000], 'uc-santa-barbara': ['Caesar Uyesaka Stadium', 1000],
  'cal-baptist': ['James W. Totman Stadium', 500], 'sacramento-state': ['John Smith Field', 1200], 'utah-valley': ['UCCU Ballpark', 5000],
  // Selected mid-tier parks
  'grand-canyon': ['Brazell Field at GCU Ballpark', 3500], hawaii: ['Les Murakami Stadium', 4312], 'indiana-state': ['Bob Warn Field at Sycamore Stadium', 2000],
  'saint-marys': ['Louis Guisto Field', 500], 'loyola-marymount': ['Page Stadium', 600], pepperdine: ['Eddy D. Field Stadium', 1800],
  'san-diego': ['Fowler Park', 1700], 'unc-wilmington': ['Brooks Field', 3500], northeastern: ['Friedman Diamond', 1000],
  campbell: ['Jim Perry Stadium', 1500], 'rhode-island': ['Bill Beck Field', 1000], vcu: ['The Diamond', 9560],
  stetson: ['Melching Field at Conrad Park', 2500], creighton: ['Charles Schwab Field Omaha', 24000], uconn: ['Elliot Ballpark', 1500],
  'st-johns': ['Jack Kaiser Stadium', 3500], 'little-rock': ['Gary Hogan Field', 1200], 'oral-roberts': ['J.L. Johnson Stadium', 2418],
};

export const BASE_FACTS = {
  season: 2027,
  defendingChampion: 'oklahoma', // 2026 MCWS: Oklahoma beat North Carolina 13-2 in Game 3 (June 22, 2026). Verified.
  openingDay: '2027-02-19', // Verified: Friday Feb. 19, 2027 openers (Baylor schedule; Shriners Children's Showdown, Globe Life Field).
  // Estimated: Memorial Day selection show (May 31, 2027), following the 2026 pattern (selection May 25, regionals May 29).
  selectionMonday: '2027-05-31',
  regionals: ['2027-06-04', '2027-06-07'] as string[], // Estimated (Fri-Mon, six days before supers' start pattern).
  supers: ['2027-06-11', '2027-06-14'] as string[], // Estimated (Fri-Mon, week before Omaha).
  // MCWS window from the NCAA championship page (June 18-27/28, 2027); listed as provisional.
  cws: { city: 'Omaha', venue: 'Charles Schwab Field Omaha', dates: ['2027-06-18', '2027-06-28'] as string[] },
  sources: [
    'https://www.ncaa.com/live-updates/baseball/d1/oklahoma-captures-third-mcws-title-defeating-north-carolina-13-2',
    'https://www.mlb.com/news/mens-college-world-series-2026-preview',
    'https://www.ncaa.org/championship/division-i/baseball/',
    'https://baylorbears.com/news/2026/8/20/baseball-bsb-announces-2027-schedule',
    'https://globelifefield.com/event/shriners-childrens-college-showdown-20270221/',
    'https://wtop.com/sports/2026/05/ucla-earns-no-1-seed-for-ncaa-baseball-tournament-ahead-of-offensive-juggernaut-georgia-tech/',
    'https://troytrojans.com/news/2026/6/23/troy-baseball-achieves-program-record-no-6-ranking-in-final-top-25',
    'https://www.si.com/college/oregon-state/baseball/oregon-state-baseball-will-host-2027-pac-12-tournament',
    'https://www.dbu.edu/News/2025/08/dbu-baseball-joins-the-pac-12.html',
    'https://unlvrebels.com/news/2026/4/29/2027-mountain-west-baseball-schedule-announced.aspx',
    'https://utahtechtrailblazers.com/news/2025/10/29/utah-tech-baseball-set-to-join-the-mountain-west-conference-in-2026-27.aspx',
    'https://bigwest.org/news/2026/7/1/california-baptist-sacramento-state-and-utah-valley-officially-join-the-big-west.aspx',
    'https://wccsports.com/news/2026/4/16/general-monumental-move-unites-the-west-coast-conference-and-uc-santa-barbara-in-historic-expansion.aspx',
    'https://asunsports.org/news/2026/7/16/atlantic-sun-conference-announces-2026-27-mens-womens-basketball-schedules.aspx',
    'https://www.athleticbusiness.com/operations/governing-bodies/article/15749533/wac-to-rebrand-as-uac-add-five-more-schools-in-202627',
    'https://sunbeltsports.org/news/2025/7/15/football-louisiana-tech-joins-sun-belt-conference.aspx',
    'https://bvmsports.com/2026/11/24/niu-baseball-announces-2027-schedule-with-20-home-games/',
    'https://necsports.com/news/2026/1/15/BASE_PreseasonPollRel_26.aspx',
    'https://ovcsports.com/news/2026/1/14/picked-to-win-2026-ovc-baseball-title.aspx',
    'https://bigsouthsports.com/news/2026/1/21/big-south-announces-2026-preseason-baseball-poll-honors.aspx',
    'https://americaeast.com/news/2026/1/21/2026-aebase-preseason-poll.aspx',
    'https://caasports.com/news/2026/2/3/northeastern-uncw-picked-as-division-favorites-in-2026-caa-baseball-poll.aspx',
    'https://thesummitleague.org/news/2026/5/17/baseball-oral-roberts-owns-top-seed-for-summitbsb-championship.aspx',
    'https://www.southland.org/news/2025/8/27/southland-conference-announces-2026-baseball-conference-schedule.aspx',
  ] as string[],
};

// Estimated 2027 preseason order (no 2027 poll published as of 2026-12-12); built from the 2026 final
// polls, national seeds and returning-roster expectations.
export const BASE_TOP25: string[] = [
  'ucla', 'georgia', 'north-carolina', 'lsu', 'oklahoma', 'texas', 'georgia-tech', 'florida', 'arkansas', 'auburn',
  'tennessee', 'alabama', 'ole-miss', 'texas-am', 'florida-state', 'mississippi-state', 'oregon-state', 'west-virginia',
  'vanderbilt', 'wake-forest', 'troy', 'oregon', 'southern-miss', 'clemson', 'coastal-carolina',
];
