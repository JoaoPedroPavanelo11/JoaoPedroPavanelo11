// Gera assets/stats.svg e assets/activity.svg com dados da API GraphQL do GitHub.
// Roda na GitHub Action (.github/workflows/metrics.yml). Sem dependências: Node 20+.
// Teste local sem API: MOCK=1 node scripts/generate-metrics.mjs

import { writeFileSync, mkdirSync } from "node:fs";

const LOGIN = process.env.GH_LOGIN || "JoaoPedroPavanelo11";
const DISPLAY_NAME = "João Pedro";
const TOKEN = process.env.GITHUB_TOKEN;
const DAYS = 31;

const C = {
  bg: "#0d1117", border: "#30363d", title: "#ffffff", text: "#c9d1d9",
  muted: "#8b949e", accent: "#ffffff",
};
const FONT = "'Segoe UI', Ubuntu, 'Helvetica Neue', Sans-Serif";

// ---------------- dados ----------------
const QUERY = `
query($login: String!) {
  user(login: $login) {
    followers { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    repositoriesContributedTo(contributionTypes: [COMMIT, ISSUE, PULL_REQUEST, REPOSITORY]) { totalCount }
    repositories(ownerAffiliations: OWNER, isFork: false, first: 100) { nodes { stargazerCount } }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestReviewContributions
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    }
  }
}`;

async function fetchData() {
  if (process.env.MOCK) {
    const days = [];
    const today = new Date();
    for (let i = 364; i >= 0; i--) {
      const d = new Date(today); d.setUTCDate(d.getUTCDate() - i);
      days.push({ date: d.toISOString().slice(0, 10), contributionCount: [0, 0, 1, 2, 3, 5, 8, 2][(i * 7) % 8] });
    }
    return {
      stars: 3, commits: 180, prs: 12, issues: 5, contributedTo: 4, followers: 6, reviews: 0,
      totalContributions: days.reduce((s, d) => s + d.contributionCount, 0), days,
    };
  }
  if (!TOKEN) throw new Error("GITHUB_TOKEN não definido");
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": LOGIN },
    body: JSON.stringify({ query: QUERY, variables: { login: LOGIN } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  const u = json.data.user;
  const cc = u.contributionsCollection;
  return {
    stars: u.repositories.nodes.reduce((s, r) => s + r.stargazerCount, 0),
    commits: cc.totalCommitContributions + cc.restrictedContributionsCount,
    prs: u.pullRequests.totalCount,
    issues: u.issues.totalCount,
    contributedTo: u.repositoriesContributedTo.totalCount,
    followers: u.followers.totalCount,
    reviews: cc.totalPullRequestReviewContributions,
    totalContributions: cc.contributionCalendar.totalContributions,
    days: cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays),
  };
}

// ---------------- rank (mesma ideia do github-readme-stats) ----------------
function rank({ commits, prs, issues, reviews, stars, followers }) {
  const exp = (x) => 1 - 2 ** -x;
  const logn = (x) => x / (1 + x);
  const score =
    (2 * exp(commits / 250) + 3 * exp(prs / 50) + 1 * exp(issues / 25) +
     1 * exp(reviews / 2) + 4 * logn(stars / 50) + 1 * logn(followers / 10)) / 12;
  const percentile = (1 - score) * 100;
  const thresholds = [1, 12.5, 25, 37.5, 50, 62.5, 75, 87.5, 100];
  const levels = ["S", "A+", "A", "A-", "B+", "B", "B-", "C+", "C"];
  return { level: levels[thresholds.findIndex((t) => percentile <= t)], percentile };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

// ---------------- cartão de estatísticas ----------------
function statsSvg(d) {
  const { level, percentile } = rank(d);
  const icons = {
    star: "M8 .25a.75.75 0 01.673.418l1.882 3.815 4.21.612a.75.75 0 01.416 1.279l-3.046 2.97.719 4.192a.75.75 0 01-1.088.791L8 12.347l-3.766 1.98a.75.75 0 01-1.088-.79l.72-4.194L.818 6.374a.75.75 0 01.416-1.28l4.21-.611L7.327.668A.75.75 0 018 .25z",
    commit: "M1.643 3.143L.427 1.927A.25.25 0 000 2.104V5.75c0 .138.112.25.25.25h3.646a.25.25 0 00.177-.427L2.715 4.215a6.5 6.5 0 11-1.18 4.458.75.75 0 10-1.493.154 8.001 8.001 0 101.6-5.684zM7.75 4a.75.75 0 01.75.75v2.992l2.028.812a.75.75 0 01-.557 1.392l-2.5-1A.75.75 0 017 8.25v-3.5A.75.75 0 017.75 4z",
    pr: "M7.177 3.073L9.573.677A.25.25 0 0110 .854v4.792a.25.25 0 01-.427.177L7.177 3.427a.25.25 0 010-.354zM3.75 2.5a.75.75 0 100 1.5.75.75 0 000-1.5zm-2.25.75a2.25 2.25 0 113 2.122v5.256a2.251 2.251 0 11-1.5 0V5.372A2.25 2.25 0 011.5 3.25zM11 2.5h-1V4h1a1 1 0 011 1v5.628a2.251 2.251 0 101.5 0V5A2.5 2.5 0 0011 2.5zm1 10.25a.75.75 0 111.5 0 .75.75 0 01-1.5 0zM3.75 12a.75.75 0 100 1.5.75.75 0 000-1.5z",
    issue: "M8 9.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM8 0a8 8 0 100 16A8 8 0 008 0zM1.5 8a6.5 6.5 0 1113 0 6.5 6.5 0 01-13 0z",
    repo: "M2 2.5A2.5 2.5 0 014.5 0h8.75a.75.75 0 01.75.75v12.5a.75.75 0 01-.75.75h-2.5a.75.75 0 110-1.5h1.75v-2h-8a1 1 0 00-.714 1.7.75.75 0 01-1.072 1.05A2.495 2.495 0 012 11.5v-9zm10.5-1V9h-8c-.356 0-.694.074-1 .208V2.5a1 1 0 011-1h8zM5 12.25v3.25a.25.25 0 00.4.2l1.45-1.087a.25.25 0 01.3 0L8.6 15.7a.25.25 0 00.4-.2v-3.25a.25.25 0 00-.25-.25h-3.5a.25.25 0 00-.25.25z",
  };
  const rows = [
    ["star", "Total de estrelas:", d.stars],
    ["commit", "Commits (último ano):", d.commits],
    ["pr", "Total de PRs:", d.prs],
    ["issue", "Total de issues:", d.issues],
    ["repo", "Contribuiu para:", d.contributedTo],
  ];
  const body = rows.map(([ic, label, val], i) => {
    const y = 72 + i * 25;
    return `<g transform="translate(25,${y - 12})"><path fill="${C.accent}" d="${icons[ic]}"/></g>
    <text x="50" y="${y}" fill="${C.text}" font-size="14" font-weight="600">${label}</text>
    <text x="250" y="${y}" fill="${C.text}" font-size="14" font-weight="700">${val}</text>`;
  }).join("\n");
  const r = 40, circ = 2 * Math.PI * r;
  const offset = circ * (percentile / 100);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="467" height="195" viewBox="0 0 467 195" role="img" aria-label="Estatísticas do GitHub">
<rect x="0.5" y="0.5" width="466" height="194" rx="4.5" fill="${C.bg}" stroke="${C.border}"/>
<g font-family="${FONT}">
<text x="25" y="35" fill="${C.title}" font-size="18" font-weight="600">Estatísticas do GitHub de ${esc(DISPLAY_NAME)}</text>
${body}
<circle cx="380" cy="105" r="${r}" fill="none" stroke="${C.accent}" stroke-opacity="0.2" stroke-width="6"/>
<circle cx="380" cy="105" r="${r}" fill="none" stroke="${C.accent}" stroke-width="6" stroke-linecap="round"
  stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 380 105)"/>
<text x="380" y="114" text-anchor="middle" fill="${C.title}" font-size="24" font-weight="700">${level}</text>
</g></svg>`;
}

// ---------------- gráfico de contribuições ----------------
function activitySvg(d) {
  const days = d.days.slice(-DAYS);
  const vals = days.map((x) => x.contributionCount);
  const W = 1200, H = 420, L = 70, R = 30, T = 70, B = 60;
  const pw = W - L - R, ph = H - T - B;
  const step = Math.max(1, Math.ceil(Math.max(...vals, 4) / 4));
  const max = step * 4;
  const pts = vals.map((v, i) => [L + (i * pw) / (vals.length - 1), T + ph - (v / max) * ph]);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${L},${T + ph} ${line} ${L + pw},${T + ph}`;
  const grid = [0, 1, 2, 3, 4].map((k) => {
    const y = (T + ph - (k * ph) / 4).toFixed(1);
    return `<line x1="${L}" x2="${L + pw}" y1="${y}" y2="${y}" stroke="${C.border}" stroke-dasharray="3 4"/>
<text x="${L - 12}" y="${+y + 4}" fill="${C.text}" font-size="13" text-anchor="end">${k * step}</text>`;
  }).join("\n");
  const xl = days.map((x, i) => `<text x="${pts[i][0].toFixed(1)}" y="${T + ph + 22}" fill="${C.text}" font-size="12" text-anchor="middle">${+x.date.slice(8, 10)}</text>`).join("");
  const dots = pts.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${C.accent}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de contribuições">
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="6" fill="${C.bg}" stroke="${C.border}"/>
<g font-family="${FONT}">
<text x="${W / 2}" y="40" fill="${C.title}" font-size="22" font-weight="600" text-anchor="middle">Contribuições de ${esc(DISPLAY_NAME)} — últimos ${DAYS} dias</text>
${grid}
${xl}
<polygon points="${area}" fill="${C.accent}" fill-opacity="0.12"/>
<polyline points="${line}" fill="none" stroke="${C.accent}" stroke-width="2.5" stroke-linejoin="round"/>
${dots}
<text x="${W / 2}" y="${H - 12}" fill="${C.text}" font-size="14" text-anchor="middle">Dias</text>
<text x="24" y="${T + ph / 2}" fill="${C.text}" font-size="14" text-anchor="middle" transform="rotate(-90 24 ${T + ph / 2})">Contribuições</text>
</g></svg>`;
}

const data = await fetchData();
mkdirSync("assets", { recursive: true });
writeFileSync("assets/stats.svg", statsSvg(data));
writeFileSync("assets/activity.svg", activitySvg(data));
console.log(`ok: ${data.commits} commits, ${data.totalContributions} contribuições no último ano`);
