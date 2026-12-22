// Rewrites the block between the activity markers in README.md. Any API failure throws, leaving README untouched.
import { readFile, writeFile } from 'node:fs/promises';

const user = 'KaranVish20';
const weeks = 26;
const readme = new URL('../README.md', import.meta.url);

const query = `{ user(login: "${user}") {
  followers { totalCount }
  repositories(privacy: PUBLIC, ownerAffiliations: OWNER, isFork: false, first: 10, orderBy: { field: PUSHED_AT, direction: DESC }) { totalCount nodes { name url pushedAt } }
  contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { contributionCount weekday date } } } }
} }`;
const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.GH_TOKEN}` },
  body: JSON.stringify({ query }),
});
const { data, errors } = await response.json();
if (!data?.user) throw new Error(`GitHub API ${response.status}: ${JSON.stringify(errors)}`);

const { followers, repositories, contributionsCollection: { contributionCalendar: calendar } } = data.user;
const recent = calendar.weeks.slice(-weeks);
const level = count => (count > 10 ? '@' : count > 5 ? '#' : count > 2 ? '+' : count ? '-' : '.');
const grid = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label, weekday) =>
  `  ${label}  ${recent.map(week => { const day = week.contributionDays.find(d => d.weekday === weekday); return day ? level(day.contributionCount) : ' '; }).join(' ')}`.trimEnd());

const month = date => new Date(date).toLocaleString('en', { month: 'short', timeZone: 'UTC' });
const names = recent.map(week => month(week.contributionDays[0].date));
let months = '';
names.forEach((name, i) => {
  // Label a month at its first week; skip a leading one-week sliver so it can't push out the next label.
  if (name !== names[i - 1] && (i > 0 || name === names[1])) months = months.padEnd(i * 2) + `${name} `;
});

const pushes = repositories.nodes.filter(repo => repo.name !== user).slice(0, 4)
  .map(repo => `  ${repo.pushedAt.slice(0, 10)}   <a href="${repo.url}">${repo.name}</a>`);

const block = `<pre>
karan@github:~$ git activity
----------------------------
  ${calendar.totalContributions} contributions in the last year
  ${repositories.totalCount} public repos  |  ${followers.totalCount} followers

       ${months.trimEnd()}
${grid.join('\n')}

       less  . - + # @  more

  LATEST PUSHES
${pushes.join('\n')}
</pre>`;

const text = await readFile(readme, 'utf8');
const marked = /(<!-- activity:start -->)[\s\S]*?(<!-- activity:end -->)/;
if (!marked.test(text)) throw new Error('activity markers missing from README.md');
await writeFile(readme, text.replace(marked, (_, start, end) => `${start}\n${block}\n${end}`));
