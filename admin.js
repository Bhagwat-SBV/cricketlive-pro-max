document.addEventListener("DOMContentLoaded", () => {
    initAdmin();
    initializeAdminV2();
});

window.addEventListener("cricket-data-updated", () => {
    refreshDashboard();
    renderCommentary();
    renderMatchCenter();
    renderPartnership();
    renderFallOfWickets();
    renderWinningProbability();
});

function initAdmin(){
    const loginScreen = document.getElementById("loginScreen");
    const dashboard = document.getElementById("adminDashboard");
    const isLoggedIn = localStorage.getItem("adminLoggedIn");

    if(isLoggedIn === "true"){
        if(loginScreen) loginScreen.style.display = "none";
        if(dashboard) dashboard.style.display = "flex";
        refreshDashboard();
    }
}

function checkLogin(){
    const password = document.getElementById("adminPassword")?.value.trim();
    const ADMIN_PASSWORD = localStorage.getItem("adminPassword") || "admin123";

    if(password === ADMIN_PASSWORD){
        localStorage.setItem("adminLoggedIn", "true");
        document.getElementById("loginScreen").style.display = "none";
        document.getElementById("adminDashboard").style.display = "flex";
        showToast("Welcome Admin", "success");
        addActivity("Admin Login");
        refreshDashboard();
    } else {
        showToast("Invalid Password", "error");
    }
}

function logoutAdmin(){
    localStorage.removeItem("adminLoggedIn");
    showToast("Logged Out", "success");
    setTimeout(() => { location.reload(); }, 500);
}

function switchAdminView(view){
    document.querySelectorAll(".admin-view-panel").forEach(panel => {
        panel.style.display = "none";
    });
    document.querySelectorAll(".menu-item").forEach(item => {
        item.classList.remove("active");
    });
    const target = document.getElementById(view + "View");
    if(target) target.style.display = "block";

    const activeItem = document.querySelector(`.menu-item[onclick*="${view}"]`);
    if(activeItem) {
        activeItem.classList.add("active");
    }
    refreshDashboard();
}

let originalRefresh = function(){
    renderAnalyticsCards();
    renderLiveOverview();
    renderBackupStats();
    renderMatchesTable();
    renderTeamsTable();
    renderPlayersTable();
    renderNewsTable();
    renderTournamentTable();
    renderActivityLog();
};

function refreshDashboard(){
    originalRefresh();
    renderAdvancedAnalytics();
    updateBackupStats();
    renderLivePlayers();
}

function renderLivePlayers() {
    const container = document.getElementById("livePlayersContainer");
    if(!container) return;
    const match = getSelectedMatch();
    if(!match) {
        container.innerHTML = '<p style="color:var(--muted)">No Match Selected</p>';
        return;
    }
    const striker = document.getElementById("strikerName")?.value || "Striker";
    const nonStriker = document.getElementById("nonStrikerName")?.value || "Non-Striker";
    const bowler = document.getElementById("bowlerName")?.value || "Bowler";

    container.innerHTML = `
        <div class="metric-box" style="border-left: 4px solid var(--primary);">
            <h4 style="color: var(--primary);">Striker 🏏</h4>
            <div style="font-size: 20px;">${striker}</div>
        </div>
        <div class="metric-box">
            <h4>Non-Striker 🏏</h4>
            <div style="font-size: 20px;">${nonStriker}</div>
        </div>
        <div class="metric-box" style="border-left: 4px solid var(--danger);">
            <h4 style="color: var(--danger);">Bowler ⚾</h4>
            <div style="font-size: 20px;">${bowler}</div>
        </div>
    `;
}

function renderAnalyticsCards(){
    const matches = getAllMatches();
    const teams = getTeams();
    const players = getPlayers();
    const news = getAllNews();
    
    setText("countMatches", matches.length);
    setText("countTeams", teams.length);
    setText("countPlayers", players.length);
    setText("countNews", news.length);
}

function renderAdvancedAnalytics(){
    const players = getPlayers();
    const matches = getAllMatches();
    const tournaments = getTournaments();
    
    const orangeCap = [...players].sort((a,b)=> (b.runs||0)-(a.runs||0))[0];
    const purpleCap = [...players].sort((a,b)=> (b.wickets||0)-(a.wickets||0))[0];
    
    setText("orangeCapName", orangeCap ? orangeCap.name : "-");
    setText("purpleCapName", purpleCap ? purpleCap.name : "-");
    setText("liveMatchesCount", matches.filter(m => m.status === "LIVE").length);
    setText("tournamentCount", tournaments.length);
}

function renderLiveOverview(){
    const container = document.getElementById("dashboardLiveMatches");
    if(!container) return;
    const matches = getAllMatches().filter(m => m.status === "LIVE");
    if(matches.length === 0){
        container.innerHTML = `<div style="color:var(--muted)">No Live Matches</div>`;
        return;
    }
    container.innerHTML = matches.map(match => `
    <div class="match-card" style="margin-bottom:15px;">
        <h3>${match.teamA} vs ${match.teamB}</h3><br>
        <strong>${match.scoreA || 0}/${match.wicketsA || 0}</strong><br>
        <small>${match.oversA || "0.0"} Overs</small>
    </div>
    `).join("");
}

function renderBackupStats(){
    setText("backupMatchCount", getAllMatches().length);
    setText("backupTeamCount", getTeams().length);
    setText("backupPlayerCount", getPlayers().length);
    setText("backupNewsCount", getAllNews().length);
}

function updateBackupStats() { renderBackupStats(); }

function setText(id,value){
    const element = document.getElementById(id);
    if(element) element.innerText = value;
}

document.addEventListener("input", (e)=>{
    if(e.target.id === "adminGlobalSearch"){
        const query = e.target.value.toLowerCase().trim();
        searchEverything(query);
    }
    
    if(e.target.id === "activitySearch") {
        const query = e.target.value.toLowerCase().trim();
        const table = document.getElementById("activityTableBody");
        if(!table) return;
        const logs = getActivityLog().filter(log => 
            log.action.toLowerCase().includes(query) || 
            log.time.toLowerCase().includes(query)
        );
        table.innerHTML = logs.map(log => `<tr><td>${log.action}</td><td>${log.time}</td></tr>`).join("");
    }
});

function searchEverything(query){
    filterMatches(query);
    filterTeams(query);
    filterPlayers(query);
}

// MATCH FUNCTIONS
function addMatch(e){
    e.preventDefault();
    const matches = getAllMatches();
    const match = createMatchTemplate();
    match.tournament = document.getElementById("matchType").value.trim();
    match.teamA = document.getElementById("teamA").value.trim();
    match.teamB = document.getElementById("teamB").value.trim();
    match.venue = document.getElementById("venue").value.trim();
    match.date = document.getElementById("matchDate").value;
    match.status = document.getElementById("matchStatus").value;
    matches.unshift(match);
    saveAllMatches(matches);
    addActivity(`Match Added (${match.teamA} vs ${match.teamB})`);
    showToast("Match Added Successfully", "success");
    e.target.reset();
    refreshDashboard();
}

function deleteMatch(id){
    if(!confirm("Delete Match?")) return;
    const matches = getAllMatches().filter(match => match.id !== id);
    saveAllMatches(matches);
    addActivity("Match Deleted");
    showToast("Match Deleted", "success");
    refreshDashboard();
}

function editMatch(id){
    const matches = getAllMatches();
    const match = matches.find(m => m.id === id);
    if(!match) return;
    const newVenue = prompt("Venue", match.venue);
    if(newVenue === null) return;
    match.venue = newVenue;
    saveAllMatches(matches);
    addActivity("Match Updated");
    showToast("Match Updated", "success");
    refreshDashboard();
}

function renderMatchesTable(){
    const table = document.getElementById("matchesTableBody");
    if(!table) return;
    const matches = getAllMatches();
    table.innerHTML = matches.map(match => `
    <tr>
        <td>${match.tournament || "-"}</td>
        <td>${match.teamA}</td>
        <td>${match.teamB}</td>
        <td><span class="status-badge status-${(match.status || '').toLowerCase()}">${match.status}</span></td>
        <td>${match.venue}</td>
        <td>
            <button class="btn-submit" onclick="editMatch('${match.id}')">Edit</button>
            <button class="btn-submit btn-danger" onclick="deleteMatch('${match.id}')">Delete</button>
        </td>
    </tr>
    `).join("");
}

function filterMatches(query){
    const table = document.getElementById("matchesTableBody");
    if(!table) return;
    const matches = getAllMatches().filter(match => 
        (match.teamA || "").toLowerCase().includes(query) ||
        (match.teamB || "").toLowerCase().includes(query) ||
        (match.tournament || "").toLowerCase().includes(query)
    );
    table.innerHTML = matches.map(match => `
    <tr>
        <td>${match.tournament}</td><td>${match.teamA}</td><td>${match.teamB}</td>
        <td>${match.status}</td><td>${match.venue}</td>
        <td><button class="btn-submit" onclick="editMatch('${match.id}')">Edit</button></td>
    </tr>`).join("");
}

// TEAM FUNCTIONS
function addTeam(e){
    e.preventDefault();
    const teams = getTeams();
    const name = document.getElementById("teamName").value.trim();
    const short = document.getElementById("teamShort").value.trim();
    if(teams.some(team => team.name.toLowerCase() === name.toLowerCase())){
        showToast("Team Already Exists", "error"); return;
    }
    const team = createTeamTemplate();
    team.name = name; team.short = short;
    const logoInput = document.getElementById("teamLogo");
    const file = logoInput.files[0];
    
    if(file){
        const reader = new FileReader();
        reader.onload = function(event){
            team.logo = event.target.result;
            teams.push(team); saveTeams(teams);
            addActivity(`Team Added (${team.name})`); showToast("Team Added", "success"); refreshDashboard();
        };
        reader.readAsDataURL(file);
    } else {
        teams.push(team); saveTeams(teams);
        addActivity(`Team Added (${team.name})`); showToast("Team Added", "success"); refreshDashboard();
    }
    e.target.reset();
}

function deleteTeam(id){
    if(!confirm("Delete Team?")) return;
    const teams = getTeams().filter(team => team.id !== id);
    saveTeams(teams); addActivity("Team Deleted"); showToast("Team Deleted", "success"); refreshDashboard();
}

function editTeam(id){
    const teams = getTeams();
    const team = teams.find(t => t.id === id);
    if(!team) return;
    const name = prompt("Team Name", team.name); if(!name) return;
    const short = prompt("Short Name", team.short);
    team.name = name; team.short = short || "";
    saveTeams(teams); addActivity("Team Updated"); showToast("Team Updated", "success"); refreshDashboard();
}

function renderTeamsTable(){
    const table = document.getElementById("teamsTableBody");
    if(!table) return;
    const teams = getTeams();
    table.innerHTML = teams.map(team => `
    <tr>
        <td><img src="${team.logo || 'https://via.placeholder.com/50'}" style="width:50px;height:50px;border-radius:50%;object-fit:cover;"></td>
        <td>${team.name}</td><td>${team.short}</td><td>${team.played || 0}</td>
        <td>${team.won || 0}</td><td>${team.lost || 0}</td><td>${team.points || 0}</td>
        <td>${team.netRunRate || 0}</td>
        <td>
            <button class="btn-submit" onclick="editTeam('${team.id}')">Edit</button>
            <button class="btn-submit btn-danger" onclick="deleteTeam('${team.id}')">Delete</button>
        </td>
    </tr>`).join("");
}

function filterTeams(query){
    if(document.getElementById("teamsView").style.display === "none") return;
    const teams = getTeams().filter(team => (team.name || "").toLowerCase().includes(query) || (team.short || "").toLowerCase().includes(query));
    document.getElementById("teamsTableBody").innerHTML = teams.map(team => `
    <tr>
        <td><img src="${team.logo || 'https://via.placeholder.com/50'}" style="width:50px;height:50px;border-radius:50%;"></td>
        <td>${team.name}</td><td>${team.short}</td><td>${team.points||0}</td>
        <td><button class="btn-submit" onclick="editTeam('${team.id}')">Edit</button></td>
    </tr>`).join("");
}

// PLAYER FUNCTIONS
function addPlayer(e){
    e.preventDefault();
    const players = getPlayers();
    const player = createPlayerTemplate();
    player.name = document.getElementById("playerName").value.trim();
    player.role = document.getElementById("playerRole").value;
    player.team = document.getElementById("playerTeam").value.trim();
    players.push(player); savePlayers(players);
    addActivity(`Player Added (${player.name})`); showToast("Player Added", "success");
    e.target.reset(); refreshDashboard();
}

function deletePlayer(id){
    if(!confirm("Delete Player?")) return;
    const players = getPlayers().filter(p => p.id !== id);
    savePlayers(players); addActivity("Player Deleted"); showToast("Player Deleted", "success"); refreshDashboard();
}

function editPlayer(id){
    const players = getPlayers();
    const player = players.find(p => p.id === id);
    if(!player) return;
    const name = prompt("Player Name", player.name); if(!name) return;
    player.name = name;
    savePlayers(players); addActivity("Player Updated"); showToast("Player Updated", "success"); refreshDashboard();
}

function renderPlayersTable(){
    const table = document.getElementById("playersTableBody");
    if(!table) return;
    const players = getPlayers();
    updatePlayerAnalytics();
    table.innerHTML = players.map(player => `
    <tr>
        <td>${player.name}</td><td>${player.team}</td><td>${player.role}</td>
        <td>${player.runs || 0}</td><td>${player.balls || 0}</td><td>${player.fours || 0}</td>
        <td>${player.sixes || 0}</td><td>${player.wickets || 0}</td>
        <td>
            <button class="btn-submit" onclick="editPlayer('${player.id}')">Edit</button>
            <button class="btn-submit btn-danger" onclick="deletePlayer('${player.id}')">Delete</button>
        </td>
    </tr>`).join("");
}

function filterPlayers(query){
    if(document.getElementById("playersView").style.display === "none") return;
    const players = getPlayers().filter(player => (player.name || "").toLowerCase().includes(query) || (player.team || "").toLowerCase().includes(query));
    document.getElementById("playersTableBody").innerHTML = players.map(player => `
    <tr>
        <td>${player.name}</td><td>${player.team}</td><td>${player.role}</td>
        <td>${player.runs||0}</td><td>${player.wickets||0}</td>
        <td><button class="btn-submit" onclick="editPlayer('${player.id}')">Edit</button></td>
    </tr>`).join("");
}

function updatePlayerAnalytics(){
    const players = getPlayers();
    const orangeCap = [...players].sort((a,b)=> (b.runs||0)-(a.runs||0))[0];
    const purpleCap = [...players].sort((a,b)=> (b.wickets||0)-(a.wickets||0))[0];
    const sixKing = [...players].sort((a,b)=> (b.sixes||0)-(a.sixes||0))[0];
    const fourKing = [...players].sort((a,b)=> (b.fours||0)-(a.fours||0))[0];
    
    setText("orangeCapPlayer", orangeCap ? orangeCap.name : "-");
    setText("purpleCapPlayer", purpleCap ? purpleCap.name : "-");
    setText("mostSixesPlayer", sixKing ? sixKing.name : "-");
    setText("mostFoursPlayer", fourKing ? fourKing.name : "-");
}

// NEWS FUNCTIONS
function addNews(e){
    e.preventDefault();
    const news = getAllNews();
    news.unshift({
        id: generateId(),
        tag: document.getElementById("newsTag").value.trim(),
        title: document.getElementById("newsTitle").value.trim(),
        author: document.getElementById("newsAuthor").value.trim(),
        date: new Date().toLocaleDateString()
    });
    saveAllNews(news); addActivity("News Published"); showToast("News Published", "success");
    e.target.reset(); renderNewsTable();
}

function deleteNews(id){
    if(!confirm("Delete News?")) return;
    const news = getAllNews().filter(item => item.id !== id);
    saveAllNews(news); addActivity("News Deleted"); showToast("News Deleted", "success"); renderNewsTable();
}

function editNews(id){
    const news = getAllNews();
    const item = news.find(n => n.id === id);
    if(!item) return;
    const title = prompt("News Title", item.title); if(!title) return;
    item.title = title;
    saveAllNews(news); addActivity("News Updated"); showToast("News Updated", "success"); renderNewsTable();
}

function renderNewsTable(){
    const table = document.getElementById("newsTableBody");
    if(!table) return;
    table.innerHTML = getAllNews().map(item => `
    <tr>
        <td>${item.tag}</td><td>${item.title}</td><td>${item.author}</td><td>${item.date}</td>
        <td>
            <button class="btn-submit" onclick="editNews('${item.id}')">Edit</button>
            <button class="btn-submit btn-danger" onclick="deleteNews('${item.id}')">Delete</button>
        </td>
    </tr>`).join("");
}

// TOURNAMENTS
function addTournament(e){
    e.preventDefault();
    const tournaments = getTournaments();
    tournaments.unshift({
        id: generateId(),
        name: document.getElementById("tournamentName").value.trim(),
        teams: parseInt(document.getElementById("tournamentTeams").value) || 0,
        status: document.getElementById("tournamentStatus").value
    });
    saveTournaments(tournaments); addActivity("Tournament Added"); showToast("Tournament Added", "success");
    e.target.reset(); renderTournamentTable();
}

function deleteTournament(id){
    if(!confirm("Delete Tournament?")) return;
    const tournaments = getTournaments().filter(t => t.id !== id);
    saveTournaments(tournaments); addActivity("Tournament Deleted"); showToast("Tournament Deleted", "success"); renderTournamentTable();
}

function editTournament(id){
    const tournaments = getTournaments();
    const tournament = tournaments.find(t => t.id === id);
    if(!tournament) return;
    const name = prompt("Tournament Name", tournament.name); if(!name) return;
    tournament.name = name;
    saveTournaments(tournaments); addActivity("Tournament Updated"); showToast("Tournament Updated", "success"); renderTournamentTable();
}

function renderTournamentTable(){
    const table = document.getElementById("tournamentTableBody");
    if(!table) return;
    const tournaments = getTournaments();
    setText("activeTournamentCount", tournaments.filter(t => t.status === "ACTIVE").length);
    setText("upcomingTournamentCount", tournaments.filter(t => t.status === "UPCOMING").length);
    setText("completedTournamentCount", tournaments.filter(t => t.status === "COMPLETED").length);
    setText("totalTournamentCount", tournaments.length);
    
    table.innerHTML = tournaments.map(item => `
    <tr>
        <td>${item.name}</td><td>${item.teams}</td><td><span class="status-badge">${item.status}</span></td>
        <td>
            <button class="btn-submit" onclick="editTournament('${item.id}')">Edit</button>
            <button class="btn-submit btn-danger" onclick="deleteTournament('${item.id}')">Delete</button>
        </td>
    </tr>`).join("");
}

// ACTIVITY LOG
function renderActivityLog(){
    const table = document.getElementById("activityTableBody");
    if(!table) return;
    table.innerHTML = getActivityLog().map(log => `<tr><td>${log.action}</td><td>${log.time}</td></tr>`).join("");
}

// LIVE SCORING ENGINE
let currentLiveMatchId = null;

function loadLiveMatchSelector(){
    const select = document.getElementById("liveMatchSelect");
    if(!select) return;
    const matches = getAllMatches();
    select.innerHTML = matches.map(match => `<option value="${match.id}">${match.teamA} vs ${match.teamB} (${match.status})</option>`).join("");
    if(matches.length){ currentLiveMatchId = matches[0].id; updateLivePanel(); }
}

function getSelectedMatch(){
    const select = document.getElementById("liveMatchSelect");
    if(select && select.value) currentLiveMatchId = select.value;
    return getAllMatches().find(m => m.id === currentLiveMatchId);
}

document.addEventListener("change", e => {
    if(e.target.id === "liveMatchSelect"){ currentLiveMatchId = e.target.value; updateLivePanel(); }
});

function calculateOvers(balls){
    return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function quickScore(runs){
    const match = getSelectedMatch(); if(!match) return;
    const batting = match.currentBatting || "A";
    
    if(batting === "A"){
        match.scoreA += Number(runs); match.ballsA++;
        match.oversA = calculateOvers(match.ballsA);
    } else {
        match.scoreB += Number(runs); match.ballsB++;
        match.oversB = calculateOvers(match.ballsB);
    }
    match.ballHistory.push(`${runs}`);
    generateBallCommentary(runs, "run");
    autoStrikeChange(runs);
    updatePartnership(runs);
    updatePlayerRuns(document.getElementById("strikerName")?.value, runs);
    
    const matches = getAllMatches();
    const index = matches.findIndex(m => m.id === match.id);
    if(index >= 0) matches[index] = match;
    saveAllMatches(matches); updateLivePanel();
}

function quickWicket(){
    const match = getSelectedMatch(); if(!match) return;
    if(match.currentBatting === "A"){
        match.wicketsA++; match.ballsA++; match.oversA = calculateOvers(match.ballsA);
    } else {
        match.wicketsB++; match.ballsB++; match.oversB = calculateOvers(match.ballsB);
    }
    match.ballHistory.push("W");
    addFallOfWicket(); generateBallCommentary(0, "wicket");
    updatePlayerWickets(document.getElementById("bowlerName")?.value);
    
    const matches = getAllMatches(); const index = matches.findIndex(m => m.id === match.id);
    if(index >= 0) matches[index] = match; saveAllMatches(matches); updateLivePanel();
}

function runOutWicket(){
    const match = getSelectedMatch(); if(!match) return;
    if(match.currentBatting === "A"){
        match.wicketsA++; match.ballsA++; match.oversA = calculateOvers(match.ballsA);
    } else {
        match.wicketsB++; match.ballsB++; match.oversB = calculateOvers(match.ballsB);
    }
    match.ballHistory.push("RO");
    const matches = getAllMatches(); const index = matches.findIndex(m => m.id === match.id);
    if(index >= 0) matches[index] = match; saveAllMatches(matches); updateLivePanel();
}

function retiredOut(){
    const match = getSelectedMatch(); if(!match) return;
    if(match.currentBatting === "A"){ match.wicketsA++; } else { match.wicketsB++; }
    match.ballHistory.push("RET");
    const matches = getAllMatches(); const index = matches.findIndex(m => m.id === match.id);
    if(index >= 0) matches[index] = match; saveAllMatches(matches); updateLivePanel();
}

function addWide(){
    const match = getSelectedMatch(); if(!match) return;
    if(match.currentBatting === "A"){ match.scoreA++; } else { match.scoreB++; }
    match.ballHistory.push("WD");
    const matches = getAllMatches(); const index = matches.findIndex(m => m.id === match.id);
    if(index >= 0) matches[index] = match; saveAllMatches(matches); updateLivePanel();
}

function addNoBall(){
    const match = getSelectedMatch(); if(!match) return;
    if(match.currentBatting === "A"){ match.scoreA++; } else { match.scoreB++; }
    match.ballHistory.push("NB");
    const matches = getAllMatches(); const index = matches.findIndex(m => m.id === match.id);
    if(index >= 0) matches[index] = match; saveAllMatches(matches); updateLivePanel();
}

function addBye(){
    quickScore(1); const match = getSelectedMatch(); match.ballHistory.pop(); match.ballHistory.push("B");
    const matches = getAllMatches(); const index = matches.findIndex(m => m.id === match.id);
    if(index >= 0) matches[index] = match; saveAllMatches(matches); updateLivePanel();
}

function addLegBye(){
    quickScore(1); const match = getSelectedMatch(); match.ballHistory.pop(); match.ballHistory.push("LB");
    const matches = getAllMatches(); const index = matches.findIndex(m => m.id === match.id);
    if(index >= 0) matches[index] = match; saveAllMatches(matches); updateLivePanel();
}

function finishMatch(){
    const match = getSelectedMatch(); if(!match) return;
    match.status = "COMPLETED";
    if(match.scoreA > match.scoreB) match.resultMessage = `${match.teamA} won by ${match.scoreA - match.scoreB} runs`;
    else if(match.scoreB > match.scoreA) match.resultMessage = `${match.teamB} won`;
    else match.resultMessage = "Match Tied";
    
    updatePointsTable(match); addActivity("Match Finished");
    const matches = getAllMatches(); const index = matches.findIndex(m => m.id === match.id);
    if(index >= 0) matches[index] = match; saveAllMatches(matches);
    updateLivePanel(); refreshDashboard();
}

function updateLivePanel(){
    const match = getSelectedMatch(); if(!match) return;
    const score = match.currentBatting === "A" ? `${match.scoreA}/${match.wicketsA}` : `${match.scoreB}/${match.wicketsB}`;
    const overs = match.currentBatting === "A" ? match.oversA : match.oversB;
    const runs = match.currentBatting === "A" ? match.scoreA : match.scoreB;
    const balls = match.currentBatting === "A" ? match.ballsA : match.ballsB;
    const rr = balls > 0 ? (runs / (balls / 6)).toFixed(2) : "0.00";
    
    setText("liveScoreDisplay", score); setText("liveOversDisplay", overs);
    setText("liveRunRateDisplay", rr); setText("liveTargetDisplay", match.target || "-");
    
    const history = document.getElementById("ballHistoryContainer");
    if(history) history.innerHTML = match.ballHistory.slice().reverse().map(ball => `<span style="display:inline-block; padding:8px 12px; margin:4px; border-radius:12px; background:rgba(255,255,255,.08);">${ball}</span>`).join("");
}

function initializeAdminV2(){
    refreshDashboard(); renderAdvancedAnalytics(); loadLiveMatchSelector(); updateLivePanel(); updateBackupStats();
}

function addCommentary(text){
    const match = getSelectedMatch(); if(!match) return;
    if(!Array.isArray(match.commentary)) match.commentary = [];
    match.commentary.unshift({ text, time: new Date().toLocaleTimeString() });
    const matches = getAllMatches(); const index = matches.findIndex(m => m.id === match.id);
    if(index >= 0){ matches[index] = match; saveAllMatches(matches); }
    renderCommentary();
}

function renderCommentary(){
    const container = document.getElementById("commentaryFeed"); if(!container) return;
    const match = getSelectedMatch();
    if(!match || !match.commentary || !match.commentary.length){
        container.innerHTML = `<div style="color:var(--muted)">No Commentary Yet</div>`; return;
    }
    container.innerHTML = match.commentary.map(item => `<div class="commentary-item"><strong>${item.time}</strong><br>${item.text}</div>`).join("");
}

function updatePartnership(runs){
    const match = getSelectedMatch(); if(!match) return;
    match.partnershipRuns = (match.partnershipRuns || 0) + runs;
    match.partnershipBalls = (match.partnershipBalls || 0) + 1;
    const matches = getAllMatches(); const index = matches.findIndex(m => m.id === match.id);
    if(index >= 0) { matches[index] = match; saveAllMatches(matches); }
}

function updatePlayerRuns(playerName, runs){
    const players = getPlayers(); const player = players.find(p => p.name === playerName); if(!player) return;
    player.runs = (player.runs||0) + runs; player.balls = (player.balls||0) + 1;
    if(runs===4) player.fours++; if(runs===6) player.sixes++; savePlayers(players);
}

function updatePlayerWickets(playerName){
    const players = getPlayers(); const player = players.find(p => p.name === playerName); if(!player) return;
    player.wickets = (player.wickets||0) + 1; savePlayers(players);
}

function updatePointsTable(match){
    const teams = getTeams();
    const teamA = teams.find(t => t.name === match.teamA); const teamB = teams.find(t => t.name === match.teamB);
    if(!teamA || !teamB) return;
    teamA.played++; teamB.played++;
    if(match.scoreA > match.scoreB){ teamA.won++; teamB.lost++; teamA.points += 2; }
    else if(match.scoreB > match.scoreA){ teamB.won++; teamA.lost++; teamB.points += 2; }
    saveTeams(teams);
}

function renderMatchCenter(){
    const container = document.getElementById("scorecardContainer"); if(!container) return;
    const match = getSelectedMatch();
    if(!match){ container.innerHTML = "No Match Selected"; return; }
    container.innerHTML = `
    <div class="glass-card" style="padding:20px;">
        <h2>${match.teamA} vs ${match.teamB}</h2><br>
        <h1>${match.scoreA || 0} / ${match.wicketsA || 0}</h1><br>
        <div>Overs: ${match.oversA || "0.0"}</div>
        <div>CRR: ${match.ballsA > 0 ? (match.scoreA / (match.ballsA / 6)).toFixed(2) : "0.00"}</div>
        <div>Target: ${match.target || "-"}</div>
    </div>`;
}

function generateBallCommentary(runs, type="run"){
    const striker = document.getElementById("strikerName")?.value || "Batsman";
    const bowler = document.getElementById("bowlerName")?.value || "Bowler";
    let text = "";
    switch(type){
        case "wicket": text = `${bowler} to ${striker}, OUT!`; break;
        case "wide": text = `${bowler} bowls a WIDE`; break;
        case "noball": text = `${bowler} bowls a NO BALL`; break;
        case "run":
            if(runs===0) text = `${bowler} to ${striker}, DOT BALL`;
            else if(runs===4) text = `${bowler} to ${striker}, FOUR!`;
            else if(runs===6) text = `${bowler} to ${striker}, SIX!`;
            else text = `${bowler} to ${striker}, ${runs} Run`;
            break;
    }
    addCommentary(text);
}

function autoStrikeChange(runs){
    if(runs === 1 || runs === 3 || runs === 5) changeStrike();
}

function renderPartnership(){
    const box = document.getElementById("partnershipContainer"); if(!box) return;
    const match = getSelectedMatch(); if(!match) return;
    box.innerHTML = `
    <div class="metric-box">
        <h4>Partnership</h4>
        <div>${match.partnershipRuns || 0} Runs</div>
        <small>${match.partnershipBalls || 0} Balls</small>
    </div>`;
}

function addFallOfWicket(){
    const match = getSelectedMatch(); if(!match) return;
    if(!match.fallOfWickets) match.fallOfWickets = [];
    match.fallOfWickets.push({ score: match.scoreA, wicket: match.wicketsA, over: match.oversA });
}

function renderFallOfWickets(){
    const container = document.getElementById("fallOfWicketsContainer"); if(!container) return;
    const match = getSelectedMatch();
    if(!match || !match.fallOfWickets){ container.innerHTML = "No Wickets"; return; }
    container.innerHTML = match.fallOfWickets.map(f=>`<div class="commentary-item">${f.score}/${f.wicket} (${f.over})</div>`).join("");
}

function renderWinningProbability(){
    const box = document.getElementById("winningProbability"); if(!box) return;
    const match = getSelectedMatch(); if(!match || !match.target) { box.innerHTML = "50%"; return; }
    const remaining = match.target - (match.scoreB||0);
    if(remaining <= 0) { box.innerHTML = "100%"; return; }
    const oversLeft = 20 - parseFloat(match.oversB || 0);
    const pressure = remaining / Math.max(oversLeft, 1);
    let probability = 100 - (pressure * 5);
    probability = Math.max(0, Math.min(100, probability));
    box.innerHTML = probability.toFixed(0) + "%";
}

setInterval(() => {
    refreshDashboard();
    renderCommentary();
    renderMatchCenter();
    renderPartnership();
    renderFallOfWickets();
    renderWinningProbability();
}, 3000);

function changeStrike(){
    const striker = document.getElementById("strikerName");
    const nonStriker = document.getElementById("nonStrikerName");
    if(!striker || !nonStriker) return;
    const temp = striker.value; striker.value = nonStriker.value; nonStriker.value = temp;
}

function startSecondInnings(){
    const match = getSelectedMatch(); if(!match) return;
    match.innings = 2; match.target = (match.scoreA || 0) + 1; match.currentBatting = "B";
    const matches = getAllMatches(); const index = matches.findIndex(m => m.id === match.id);
    if(index >= 0){ matches[index] = match; saveAllMatches(matches); }
    updateLivePanel();
}

function clearActivity(){
    if(!confirm("Clear all activity logs?")) return;
    saveDB(DB_KEYS.ACTIVITY, []);
    refreshDashboard();
}

function showToast(message, type) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<i class="fa-solid ${type === 'success' ? 'fa-check-circle' : 'fa-triangle-exclamation'}"></i> ${message}`;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// BACKUP IMPORT & RESET
function importBackup(event) {
    const file = event.target.files[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const data = JSON.parse(e.target.result);
            if(data.matches) saveAllMatches(data.matches);
            if(data.teams) saveTeams(data.teams);
            if(data.players) savePlayers(data.players);
            if(data.news) saveAllNews(data.news);
            if(data.tournaments) saveTournaments(data.tournaments);
            if(data.activity) saveDB(DB_KEYS.ACTIVITY, data.activity);
            
            showToast("Backup Imported Successfully!", "success");
            setTimeout(() => location.reload(), 1000);
        } catch(err) {
            showToast("Invalid Backup File", "error");
        }
    };
    reader.readAsText(file);
    addActivity("Backup Imported");
}

function resetDatabaseLegacy() {
    if(!confirm("⚠️ Are you sure you want to completely Reset the Database? This cannot be undone!")) return;
    Object.values(DB_KEYS).forEach(key => localStorage.removeItem(key));
    showToast("Database Reset Successful", "success");
    setTimeout(() => location.reload(), 1000);
}

function exportBackup() {
    const backup = {
        matches: getAllMatches(), teams: getTeams(), players: getPlayers(),
        news: getAllNews(), tournaments: getTournaments(), activity: getActivityLog(),
        exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "cricketlive_v3_backup.json";
    a.click(); URL.revokeObjectURL(url);
    addActivity("Backup Exported"); showToast("Backup Exported", "success");
}
function exportMatchReport() {
    const match = getSelectedMatch();
    if (!match) {
        showToast("Select a match first", "error");
        return;
    }

    const batting = match.currentBatting === "B" ? "B" : "A";
    const battingTeam = batting === "B" ? (match.teamB || "Team B") : (match.teamA || "Team A");
    const score = batting === "B"
        ? `${match.scoreB || 0}/${match.wicketsB || 0}`
        : `${match.scoreA || 0}/${match.wicketsA || 0}`;
    const overs = batting === "B" ? (match.oversB || "0.0") : (match.oversA || "0.0");

    const report = [
        "CRICKETLIVE PRO - MATCH REPORT",
        "--------------------------------",
        `Tournament: ${match.tournament || "-"}`,
        `Match: ${match.teamA || "Team A"} vs ${match.teamB || "Team B"}`,
        `Status: ${match.status || "-"}`,
        `Venue: ${match.venue || "-"}`,
        `Date: ${match.date || "-"}`,
        "",
        `Current Batting: ${battingTeam}`,
        `Score: ${score}`,
        `Overs: ${overs}`,
        `Target: ${match.target || "-"}`,
        "",
        `Result: ${match.resultMessage || "In Progress"}`,
        `Generated At: ${new Date().toLocaleString()}`
    ].join("\n");

    const blob = new Blob([report], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(match.teamA || "teamA")}_vs_${(match.teamB || "teamB")}_report.txt`;
    a.click();
    URL.revokeObjectURL(url);

    addActivity("Match Report Exported");
    showToast("Match Report Exported", "success");
}

async function resetDatabase() {
    if(!confirm("Are you sure you want to completely reset the database? This cannot be undone.")) return;
    if (typeof resetAllData === "function") {
        await resetAllData();
    } else {
        Object.values(DB_KEYS).forEach((key) => localStorage.removeItem(key));
    }
    showToast("Database Reset Successful", "success");
    setTimeout(() => location.reload(), 1000);
}
