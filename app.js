const REFRESH_INTERVAL_MS = 10000;
const FALLBACK_RANKINGS = [
    { team: "India", rating: 124 },
    { team: "Australia", rating: 118 },
    { team: "England", rating: 115 },
    { team: "South Africa", rating: 111 },
    { team: "New Zealand", rating: 107 },
    { team: "Pakistan", rating: 103 }
];

let runsChartInstance = null;
let searchTimer = null;

const byId = (id) => document.getElementById(id);

function escapeHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function numberOrZero(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

function setText(id, value) {
    const element = byId(id);
    if (element) {
        element.textContent = String(value);
    }
}

function normalizeStatus(status) {
    return String(status || "").trim().toUpperCase();
}

function statusClass(status) {
    const normalized = normalizeStatus(status);
    if (normalized === "LIVE") return "status-live";
    if (normalized === "COMPLETED") return "status-completed";
    return "status-upcoming";
}

function safeArray(value) {
    return Array.isArray(value) ? value : [];
}

function getMatches() {
    try {
        return safeArray(getAllMatches());
    } catch (error) {
        console.error("Failed to load matches", error);
        return [];
    }
}

function getTeamsData() {
    try {
        return safeArray(getTeams());
    } catch (error) {
        console.error("Failed to load teams", error);
        return [];
    }
}

function getPlayersData() {
    try {
        return safeArray(getPlayers());
    } catch (error) {
        console.error("Failed to load players", error);
        return [];
    }
}

function getNewsData() {
    try {
        return safeArray(getAllNews());
    } catch (error) {
        console.error("Failed to load news", error);
        return [];
    }
}

function getTournamentsData() {
    try {
        return safeArray(getTournaments());
    } catch (error) {
        console.error("Failed to load tournaments", error);
        return [];
    }
}

function getCurrentQuery() {
    return (byId("globalSearch")?.value || "").trim().toLowerCase();
}

function getLiveMatches() {
    return getMatches().filter((match) => normalizeStatus(match.status) === "LIVE");
}

function initials(name) {
    const cleaned = String(name || "").trim();
    if (!cleaned) return "--";
    const parts = cleaned.split(/\s+/).slice(0, 2);
    return parts.map((part) => part.charAt(0).toUpperCase()).join("");
}

function matchesQuery(values, query) {
    if (!query) return true;
    return values.join(" ").toLowerCase().includes(query);
}

function safeImageSrc(raw) {
    const source = String(raw || "").trim();
    if (!source) return "";
    if (source.startsWith("data:image/")) return source;
    if (source.startsWith("images/")) return source;
    if (source.startsWith("http://") || source.startsWith("https://")) return source;
    return "";
}

function emptyState(message) {
    return `<div class="empty-state">${escapeHTML(message)}</div>`;
}

function activateTab(tabId) {
    const allSections = document.querySelectorAll(".user-tab-content");
    const requested = `${tabId}Section`;
    let selectedSection = byId(requested);

    if (!selectedSection) {
        selectedSection = byId("homeSection");
        tabId = "home";
    }

    allSections.forEach((section) => {
        section.style.display = "none";
    });

    selectedSection.style.display = "block";

    document.querySelectorAll("[data-tab]").forEach((item) => {
        item.classList.toggle("active", item.dataset.tab === tabId);
    });
}

function switchUserTab(tabId) {
    activateTab(tabId);
}

window.switchUserTab = switchUserTab;

function initializeNavigation() {
    document.querySelectorAll("[data-tab]").forEach((item) => {
        item.addEventListener("click", () => {
            activateTab(item.dataset.tab);
        });
    });
}

function initializeSearch() {
    const input = byId("globalSearch");
    if (!input) return;

    input.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            renderAll(getCurrentQuery());
        }, 180);
    });
}

function initializeFloatingButton() {
    byId("floatingLiveBtn")?.addEventListener("click", () => {
        activateTab("live");
    });
}

function renderLiveTicker() {
    const ticker = byId("liveTickerContent");
    if (!ticker) return;

    const liveMatches = getLiveMatches();

    if (!liveMatches.length) {
        ticker.textContent = "No live matches at the moment.";
        return;
    }

    const text = liveMatches.map((match) => {
        const a = `${match.teamA || "Team A"} ${numberOrZero(match.scoreA)}/${numberOrZero(match.wicketsA)}`;
        const b = `${match.teamB || "Team B"} ${numberOrZero(match.scoreB)}/${numberOrZero(match.wicketsB)}`;
        return `${a} vs ${b}`;
    }).join(" | ");

    ticker.textContent = text;
}

function renderFeaturedMatch() {
    const container = byId("featuredMatchContent");
    if (!container) return;

    const matches = getMatches();
    const match = getLiveMatches()[0] || matches[0];

    if (!match) {
        container.innerHTML = emptyState("No featured match available.");
        return;
    }

    const teamA = escapeHTML(match.teamA || "Team A");
    const teamB = escapeHTML(match.teamB || "Team B");
    const scoreA = `${numberOrZero(match.scoreA)}/${numberOrZero(match.wicketsA)}`;
    const scoreB = `${numberOrZero(match.scoreB)}/${numberOrZero(match.wicketsB)}`;
    const oversA = escapeHTML(match.oversA || "0.0");
    const oversB = escapeHTML(match.oversB || "0.0");
    const message = escapeHTML(match.resultMessage || `${teamA} vs ${teamB} in progress`);

    container.innerHTML = `
        <div class="match-card" style="margin:0;">
            <div class="card-header-status">
                <span>${escapeHTML(match.tournament || "Featured Match")}</span>
                <span class="status-badge ${statusClass(match.status)}">${escapeHTML(normalizeStatus(match.status) || "UPCOMING")}</span>
            </div>
            <div class="card-team-row">
                <span class="team-title">${teamA}</span>
                <span class="team-score-info">${scoreA} <span class="team-overs">(${oversA})</span></span>
            </div>
            <div class="card-team-row">
                <span class="team-title">${teamB}</span>
                <span class="team-score-info">${scoreB} <span class="team-overs">(${oversB})</span></span>
            </div>
            <div class="card-footer-msg">${message}</div>
        </div>
    `;
}

function createMatchCard(match, liveVariant = false) {
    const teamA = escapeHTML(match.teamA || "Team A");
    const teamB = escapeHTML(match.teamB || "Team B");
    const status = normalizeStatus(match.status) || "UPCOMING";
    const scoreA = `${numberOrZero(match.scoreA)}/${numberOrZero(match.wicketsA)}`;
    const scoreB = `${numberOrZero(match.scoreB)}/${numberOrZero(match.wicketsB)}`;
    const oversA = escapeHTML(match.oversA || "0.0");
    const oversB = escapeHTML(match.oversB || "0.0");

    return `
        <article class="match-card ${liveVariant ? "glow-border" : ""}">
            <div class="card-header-status">
                <span>${escapeHTML(match.tournament || "Match")}</span>
                ${liveVariant
                    ? "<span class=\"live-dot\">Live</span>"
                    : `<span class="status-badge ${statusClass(status)}">${escapeHTML(status)}</span>`}
            </div>
            <div class="card-team-row">
                <span class="team-title">${teamA}</span>
                <span class="team-score-info">${scoreA} <span class="team-overs">(${oversA})</span></span>
            </div>
            <div class="card-team-row">
                <span class="team-title">${teamB}</span>
                <span class="team-score-info">${scoreB} <span class="team-overs">(${oversB})</span></span>
            </div>
            <p class="card-footer-msg">
                Venue: ${escapeHTML(match.venue || "TBD")}<br>
                Date: ${escapeHTML(match.date || "TBD")}<br>
                ${escapeHTML(match.resultMessage || "")}
            </p>
        </article>
    `;
}

function renderLiveMatches(query = "") {
    const container = byId("frontendLiveGrid");
    if (!container) return;

    const liveMatches = getLiveMatches().filter((match) => matchesQuery([
        match.teamA || "",
        match.teamB || "",
        match.tournament || "",
        match.venue || "",
        match.status || ""
    ], query));

    if (!liveMatches.length) {
        container.innerHTML = emptyState("No live matches for the current filter.");
        return;
    }

    container.innerHTML = liveMatches.map((match) => createMatchCard(match, true)).join("");
}

function renderAllMatches(query = "") {
    const container = byId("allMatchesGrid");
    if (!container) return;

    const matches = getMatches().filter((match) => matchesQuery([
        match.teamA || "",
        match.teamB || "",
        match.tournament || "",
        match.venue || "",
        match.status || ""
    ], query));

    if (!matches.length) {
        container.innerHTML = emptyState("No matches found.");
        return;
    }

    container.innerHTML = matches.map((match) => createMatchCard(match)).join("");
}

function renderTeams(query = "") {
    const container = byId("teamsGrid");
    if (!container) return;

    const allTeams = getTeamsData();
    const teams = allTeams.filter((team) => matchesQuery([
        team.name || "",
        team.short || ""
    ], query));

    setText("teamCountCard", allTeams.length);

    const topTeam = [...allTeams].sort((a, b) => numberOrZero(b.points) - numberOrZero(a.points))[0];
    setText("topTeamCard", topTeam ? (topTeam.short || topTeam.name) : "-");
    setText("topPointsCard", topTeam ? numberOrZero(topTeam.points) : 0);

    if (!teams.length) {
        container.innerHTML = emptyState("No teams match your search.");
        return;
    }

    container.innerHTML = teams.map((team) => {
        const logoSrc = safeImageSrc(team.logo);
        const logoNode = logoSrc
            ? `<img src="${escapeHTML(logoSrc)}" alt="${escapeHTML(team.name || "Team")} logo" class="team-logo-image">`
            : `<div class="team-logo">${escapeHTML(initials(team.short || team.name))}</div>`;

        return `
            <article class="match-card team-card">
                ${logoNode}
                <h3>${escapeHTML(team.name || "Unknown Team")}</h3>
                <p class="team-short">${escapeHTML(team.short || "-")}</p>
                <div class="team-stat-row"><span>Played</span><strong>${numberOrZero(team.played)}</strong></div>
                <div class="team-stat-row"><span>Won</span><strong>${numberOrZero(team.won)}</strong></div>
                <div class="team-stat-row"><span>Lost</span><strong>${numberOrZero(team.lost)}</strong></div>
                <div class="team-stat-row"><span>Points</span><strong>${numberOrZero(team.points)}</strong></div>
            </article>
        `;
    }).join("");
}

function renderPlayers(query = "") {
    const container = byId("playersGrid");
    if (!container) return;

    const allPlayers = getPlayersData();
    const players = allPlayers.filter((player) => matchesQuery([
        player.name || "",
        player.team || "",
        player.role || ""
    ], query));

    setText("playerCountCard", allPlayers.length);

    const orangeCap = [...allPlayers].sort((a, b) => numberOrZero(b.runs) - numberOrZero(a.runs))[0];
    const purpleCap = [...allPlayers].sort((a, b) => numberOrZero(b.wickets) - numberOrZero(a.wickets))[0];
    setText("playerOrangeCap", orangeCap ? orangeCap.name : "-");
    setText("playerPurpleCap", purpleCap ? purpleCap.name : "-");

    if (!players.length) {
        container.innerHTML = emptyState("No players match your search.");
        return;
    }

    container.innerHTML = players.map((player) => {
        const avatar = safeImageSrc(player.image)
            ? `<img src="${escapeHTML(player.image)}" alt="${escapeHTML(player.name || "Player")}" class="player-avatar">`
            : `<div class="player-avatar-fallback">${escapeHTML(initials(player.name))}</div>`;

        return `
            <article class="match-card player-card">
                ${avatar}
                <h3>${escapeHTML(player.name || "Unknown Player")}</h3>
                <p>${escapeHTML(player.team || "-")} | ${escapeHTML(player.role || "-")}</p>
                <div class="player-stat-row"><span>Runs</span><strong>${numberOrZero(player.runs)}</strong></div>
                <div class="player-stat-row"><span>Wickets</span><strong>${numberOrZero(player.wickets)}</strong></div>
                <div class="player-stat-row"><span>Fours</span><strong>${numberOrZero(player.fours)}</strong></div>
                <div class="player-stat-row"><span>Sixes</span><strong>${numberOrZero(player.sixes)}</strong></div>
            </article>
        `;
    }).join("");
}

function renderPointsTable() {
    const body = byId("pointsTableBody");
    if (!body) return;

    const teams = [...getTeamsData()].sort((a, b) => numberOrZero(b.points) - numberOrZero(a.points));

    if (!teams.length) {
        body.innerHTML = `<tr><td colspan="7" class="empty-state">No points table data available.</td></tr>`;
        return;
    }

    body.innerHTML = teams.map((team, index) => `
        <tr>
            <td>${index + 1}</td>
            <td>${escapeHTML(team.name || "-")}</td>
            <td>${numberOrZero(team.played)}</td>
            <td>${numberOrZero(team.won)}</td>
            <td>${numberOrZero(team.lost)}</td>
            <td>${numberOrZero(team.netRunRate).toFixed(2)}</td>
            <td><strong>${numberOrZero(team.points)}</strong></td>
        </tr>
    `).join("");
}

function renderNews(query = "") {
    const container = byId("newsListingLayout");
    if (!container) return;

    const newsItems = getNewsData().filter((item) => matchesQuery([
        item.tag || "",
        item.title || "",
        item.author || ""
    ], query));

    if (!newsItems.length) {
        container.innerHTML = emptyState("No news stories available.");
        return;
    }

    container.innerHTML = newsItems.map((item) => `
        <article class="match-card news-card">
            <div class="news-meta">
                <span class="news-tag">${escapeHTML(item.tag || "Cricket")}</span>
                <span>${escapeHTML(item.date || "")}</span>
            </div>
            <h3>${escapeHTML(item.title || "Untitled Story")}</h3>
            <p class="card-footer-msg">By ${escapeHTML(item.author || "Admin Desk")}</p>
        </article>
    `).join("");
}

function getRankingData() {
    try {
        const parsed = JSON.parse(localStorage.getItem("cl_rankings_v3") || "[]");
        if (Array.isArray(parsed) && parsed.length) {
            return parsed;
        }
    } catch (error) {
        console.error("Failed to parse rankings", error);
    }
    return FALLBACK_RANKINGS;
}

function renderRankings() {
    const body = byId("iccRankingBody");
    if (!body) return;

    const rankings = getRankingData();

    body.innerHTML = rankings.map((row, index) => `
        <tr>
            <td>${index + 1}</td>
            <td>${escapeHTML(row.team || "-")}</td>
            <td>${numberOrZero(row.rating)}</td>
        </tr>
    `).join("");
}

function renderTournaments(query = "") {
    const container = byId("tournamentsGrid");
    if (!container) return;

    const allTournaments = getTournamentsData();
    const tournaments = allTournaments.filter((item) => matchesQuery([
        item.name || "",
        item.status || ""
    ], query));

    if (!allTournaments.length) {
        container.innerHTML = [
            { name: "IPL", status: "ACTIVE" },
            { name: "World Cup", status: "UPCOMING" },
            { name: "WTC", status: "ACTIVE" },
            { name: "Champions Trophy", status: "UPCOMING" }
        ].map((item) => `
            <article class="match-card tournament-card">
                <h3>${escapeHTML(item.name)}</h3>
                <span class="status-badge ${statusClass(item.status)}">${escapeHTML(item.status)}</span>
            </article>
        `).join("");
        return;
    }

    if (!tournaments.length) {
        container.innerHTML = emptyState("No tournaments match your search.");
        return;
    }

    container.innerHTML = tournaments.map((item) => `
        <article class="match-card tournament-card">
            <h3>${escapeHTML(item.name || "Tournament")}</h3>
            <p>Teams: ${numberOrZero(item.teams)}</p>
            <span class="status-badge ${statusClass(item.status)}">${escapeHTML(normalizeStatus(item.status) || "UPCOMING")}</span>
        </article>
    `).join("");
}

function renderPlayerAwards(players) {
    if (!players.length) {
        setText("orangeCapCard", "-");
        setText("purpleCapCard", "-");
        setText("mostSixesCard", "-");
        setText("mostFoursCard", "-");
        return;
    }

    const orangeCap = [...players].sort((a, b) => numberOrZero(b.runs) - numberOrZero(a.runs))[0];
    const purpleCap = [...players].sort((a, b) => numberOrZero(b.wickets) - numberOrZero(a.wickets))[0];
    const sixes = [...players].sort((a, b) => numberOrZero(b.sixes) - numberOrZero(a.sixes))[0];
    const fours = [...players].sort((a, b) => numberOrZero(b.fours) - numberOrZero(a.fours))[0];

    setText("orangeCapCard", orangeCap ? `${orangeCap.name} (${numberOrZero(orangeCap.runs)})` : "-");
    setText("purpleCapCard", purpleCap ? `${purpleCap.name} (${numberOrZero(purpleCap.wickets)})` : "-");
    setText("mostSixesCard", sixes ? `${sixes.name} (${numberOrZero(sixes.sixes)})` : "-");
    setText("mostFoursCard", fours ? `${fours.name} (${numberOrZero(fours.fours)})` : "-");
}

function renderAnalyticsCards() {
    const matches = getMatches();
    const teams = getTeamsData();
    const players = getPlayersData();

    setText("analyticsMatches", matches.length);
    setText("analyticsTeams", teams.length);
    setText("analyticsPlayers", players.length);
    setText("analyticsLive", getLiveMatches().length);

    renderPlayerAwards(players);
    renderAnalyticsChart(players);
}

function renderAnalyticsChart(players) {
    const canvas = byId("runsChart");
    if (!canvas || typeof Chart === "undefined") return;

    const topPlayers = [...players]
        .sort((a, b) => numberOrZero(b.runs) - numberOrZero(a.runs))
        .slice(0, 6);

    const labels = topPlayers.map((player) => player.name || "Player");
    const data = topPlayers.map((player) => numberOrZero(player.runs));

    if (runsChartInstance) {
        runsChartInstance.destroy();
    }

    runsChartInstance = new Chart(canvas, {
        type: "bar",
        data: {
            labels,
            datasets: [
                {
                    label: "Runs",
                    data,
                    borderRadius: 8,
                    backgroundColor: "rgba(56, 189, 248, 0.72)",
                    borderColor: "rgba(14, 165, 233, 1)",
                    borderWidth: 1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: "#dbeafe" }
                }
            },
            scales: {
                x: {
                    ticks: { color: "#cbd5e1" },
                    grid: { color: "rgba(148,163,184,0.16)" }
                },
                y: {
                    ticks: { color: "#cbd5e1" },
                    grid: { color: "rgba(148,163,184,0.16)" }
                }
            }
        }
    });
}

function renderCommentaryFeed() {
    const container = byId("commentaryFeed");
    if (!container) return;

    const liveMatch = getLiveMatches()[0];
    let commentary = [];

    if (liveMatch && Array.isArray(liveMatch.commentary) && liveMatch.commentary.length) {
        commentary = liveMatch.commentary;
    } else {
        try {
            commentary = safeArray(JSON.parse(localStorage.getItem("cl_commentary") || "[]"));
        } catch (error) {
            commentary = [];
        }
    }

    if (!commentary.length) {
        container.innerHTML = emptyState("Commentary will appear here when a live match starts.");
        return;
    }

    container.innerHTML = commentary.slice(0, 25).map((item) => {
        const time = escapeHTML(item.time || "");
        const text = escapeHTML(item.text || "");
        return `<div class="commentary-item"><strong>${time}</strong><br>${text}</div>`;
    }).join("");
}

function renderMatchCenter() {
    const scoreBox = byId("scorecardContainer");
    const partnershipBox = byId("partnershipContainer");

    if (!scoreBox || !partnershipBox) return;

    const match = getLiveMatches()[0];

    if (!match) {
        scoreBox.innerHTML = emptyState("No live scorecard available.");
        partnershipBox.innerHTML = "";
        return;
    }

    const batting = match.currentBatting === "B" ? "B" : "A";
    const runs = numberOrZero(match[`score${batting}`]);
    const wickets = numberOrZero(match[`wickets${batting}`]);
    const balls = numberOrZero(match[`balls${batting}`]);
    const overs = escapeHTML(match[`overs${batting}`] || "0.0");
    const crr = balls > 0 ? (runs / (balls / 6)).toFixed(2) : "0.00";

    scoreBox.innerHTML = `
        <div class="match-card" style="margin:0;">
            <h3>${escapeHTML(match.teamA || "Team A")} vs ${escapeHTML(match.teamB || "Team B")}</h3>
            <p class="card-footer-msg">${escapeHTML(match.tournament || "Live Match")}</p>
            <div class="section-header" style="margin:10px 0 8px;">${runs}/${wickets}</div>
            <p class="card-footer-msg">Overs: ${overs} | Current Run Rate: ${crr}</p>
            <p class="card-footer-msg">Target: ${numberOrZero(match.target) || "-"}</p>
        </div>
    `;

    const partnershipRuns = numberOrZero(match.partnershipRuns);
    const partnershipBalls = numberOrZero(match.partnershipBalls);

    partnershipBox.innerHTML = `
        <div class="metric-box" style="margin-top:10px;">
            <h4>Current Partnership</h4>
            <div>${partnershipRuns} (${partnershipBalls})</div>
        </div>
    `;
}

function updatePageTitle() {
    const liveCount = getLiveMatches().length;
    if (liveCount > 0) {
        document.title = `CricketLive Pro Max | ${liveCount} Live`;
    } else {
        document.title = "CricketLive Pro Max";
    }
}

function renderAll(query = "") {
    renderLiveTicker();
    renderFeaturedMatch();
    renderLiveMatches(query);
    renderAllMatches(query);
    renderTeams(query);
    renderPlayers(query);
    renderPointsTable();
    renderNews(query);
    renderRankings();
    renderTournaments(query);
    renderAnalyticsCards();
    renderCommentaryFeed();
    renderMatchCenter();
    updatePageTitle();
}

function refreshFrontend() {
    renderAll(getCurrentQuery());
}

function showFrontendToast(message) {
    const container = byId("toastContainer");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = "toast toast-success";
    toast.textContent = message;

    container.appendChild(toast);
    setTimeout(() => toast.remove(), 2600);
}

function initializeFrontend() {
    initializeNavigation();
    initializeSearch();
    initializeFloatingButton();
    activateTab("home");
    refreshFrontend();
    showFrontendToast("CricketLive Pro loaded successfully.");
}

window.addEventListener("storage", refreshFrontend);
window.addEventListener("cricket-data-updated", refreshFrontend);

document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        refreshFrontend();
    }
});

setInterval(() => {
    if (!document.hidden) {
        refreshFrontend();
    }
}, REFRESH_INTERVAL_MS);

document.addEventListener("DOMContentLoaded", initializeFrontend);
