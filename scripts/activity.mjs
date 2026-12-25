// Draws assets/activity.svg: a pixel cat running over the contribution graph.
// Runs daily from .github/workflows/activity.yml. No dependencies.
//   GITHUB_TOKEN=... GITHUB_USER=Rya-i node scripts/activity.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const at = (p) => new URL(p, import.meta.url);
const art = JSON.parse(readFileSync(at('./art.json'), 'utf8'));
const RAMP = ['#2a2233', '#6b2a3c', '#b8433e', '#f08a3c', '#fbd27a'];
const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

async function fetchWeeks(login, token) {
  const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{
    totalContributions weeks{contributionDays{contributionCount contributionLevel weekday}}}}}}`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { login } }),
  });
  const json = await res.json();
  if (!json.data?.user) throw new Error(`GitHub returned ${res.status}: ${JSON.stringify(json.errors ?? json)}`);
  return json.data.user.contributionsCollection.contributionCalendar;
}

export function streaks(counts) {
  let longest = 0, run = 0;
  for (const n of counts) { run = n ? run + 1 : 0; longest = Math.max(longest, run); }
  // A quiet today doesn't break the streak until the day is over.
  const past = counts.at(-1) ? counts : counts.slice(0, -1);
  let current = 0;
  while (current < past.length && past[past.length - 1 - current]) current++;
  return { current, longest };
}

function text(str, size, x, y, fill, anchor = 'start') {
  const k = size / 1000;
  const chars = [...String(str)].map((c) => art.glyphs[c] ?? art.glyphs['?']);
  const width = chars.reduce((w, [a]) => w + a * size, 0);
  let cx = anchor === 'end' ? x - width : anchor === 'middle' ? x - width / 2 : x;
  return chars.map(([adv, d]) => {
    const p = d ? `<path fill="${fill}" transform="translate(${cx.toFixed(1)} ${y}) scale(${k})" d="${d}"/>` : '';
    cx += adv * size;
    return p;
  }).join('');
}

/** calendar = null draws the empty "waiting for the first run" state. */
export function render(calendar) {
  const weeks = calendar?.weeks ?? Array.from({ length: 53 }, () =>
    ({ contributionDays: Array.from({ length: 7 }, (_, weekday) => ({ contributionLevel: 'NONE', weekday })) }));
  const STEP = 15, X0 = (880 - weeks.length * STEP + 3) / 2, Y0 = 138, RUN = 12;
  const from = -70, to = 890;

  const columns = weeks.map((week, i) => {
    const x = X0 + i * STEP;
    // The cat's front paws reach column i at this moment of the lap.
    const delay = ((x - 44 - from) / (to - from)) * RUN - RUN;
    const cells = week.contributionDays.map((d) =>
      `<rect x="${x}" y="${Y0 + d.weekday * STEP}" width="12" height="12" fill="${RAMP[LEVEL[d.contributionLevel]]}"/>`).join('');
    return `<g class="col" style="animation-delay:${delay.toFixed(2)}s">${cells}</g>`;
  }).join('');

  let stats;
  if (calendar) {
    const counts = weeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount));
    const { current, longest } = streaks(counts);
    const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
    stats = [
      [calendar.totalContributions.toLocaleString('en-US'), 'contributions this past year', X0, 'start'],
      [days(current), 'current streak', 520, 'middle'],
      [days(longest), 'longest streak', 880 - X0, 'end'],
    ].map(([n, label, x, a]) => text(n, 32, x, 52, '#fbd27a', a) + text(label, 17, x, 74, '#f6ecd6', a)).join('');
  } else {
    stats = text('The cat is warming up', 28, X0, 50, '#fbd27a') + text('Your graph appears after the first daily run.', 17, X0, 74, '#f6ecd6');
  }

  const cat = art.cat.map((f, i) => `<g class="fr" style="animation-delay:${(-0.48 + i * 0.12).toFixed(2)}s">${f}</g>`).join('');
  const label = calendar ? `${calendar.totalContributions} GitHub contributions in the past year` : 'Contribution graph, waiting for its first update';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 268" width="880" height="268" role="img" aria-label="${label}"><title>${label}</title><style>
.col{animation:hop ${RUN}s ease-out infinite}@keyframes hop{0%{transform:none}1.2%{transform:translateY(5px)}4%{transform:none}100%{transform:none}}
.cat{transform:translateX(${from}px);animation:run ${RUN}s linear infinite}@keyframes run{from{transform:translateX(${from}px)}to{transform:translateX(${to}px)}}
.fr{opacity:0;animation:fr .48s step-end infinite}@keyframes fr{0%{opacity:1}25%{opacity:0}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.col,.cat,.fr{animation:none}.cat{transform:translateX(400px)}.fr:first-child{opacity:1}}
</style>${art.panel}${stats}<clipPath id="p"><rect x="4" y="4" width="872" height="260"/></clipPath><g shape-rendering="crispEdges">${columns}<g clip-path="url(#p)"><g class="cat"><g transform="translate(0 ${Y0 - 43})">${cat}</g></g></g></g></svg>`;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const { GITHUB_TOKEN, GITHUB_USER = 'Rya-i' } = process.env;
  const calendar = process.argv.includes('--empty') ? null : await fetchWeeks(GITHUB_USER, GITHUB_TOKEN);
  writeFileSync(at('../assets/activity.svg'), render(calendar));
}
