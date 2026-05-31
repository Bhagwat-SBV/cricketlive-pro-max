const DB_KEYS = {
    MATCHES: "cl_matches_v3",
    TEAMS: "cl_teams_v3",
    PLAYERS: "cl_players_v3",
    NEWS: "cl_news_v3",
    TOURNAMENTS: "cl_tournaments_v3",
    ACTIVITY: "cl_activity_v3",
    SETTINGS: "cl_settings_v3",
    RANKINGS: "cl_rankings_v3",
    COMMENTARY: "cl_commentary"
};

const DEFAULT_DATA_BY_KEY = {
    [DB_KEYS.MATCHES]: [],
    [DB_KEYS.TEAMS]: [],
    [DB_KEYS.PLAYERS]: [],
    [DB_KEYS.NEWS]: [],
    [DB_KEYS.TOURNAMENTS]: [],
    [DB_KEYS.ACTIVITY]: [],
    [DB_KEYS.SETTINGS]: {},
    [DB_KEYS.RANKINGS]: [],
    [DB_KEYS.COMMENTARY]: []
};

const API_BASE_URL = resolveApiBaseUrl();
const API_ENDPOINTS = {
    HEALTH: `${API_BASE_URL}/api/health`,
    SNAPSHOT: `${API_BASE_URL}/api/storage`,
    BULK: `${API_BASE_URL}/api/storage/bulk`,
    RESET: `${API_BASE_URL}/api/storage/reset`
};

let serverReachable = false;
let bootstrappedFromServer = false;
let syncTimer = null;
let reconnectTimer = null;
let pullTimer = null;
let pullInFlight = false;
const pendingSync = new Map();

function resolveApiBaseUrl() {
    const configBase = String(window.CRICKET_CONFIG?.apiBaseUrl || "").trim();
    if (configBase) {
        return configBase.replace(/\/+$/, "");
    }

    const globalBase = String(window.CRICKET_API_BASE_URL || "").trim();
    if (globalBase) {
        return globalBase.replace(/\/+$/, "");
    }

    const customBase = (localStorage.getItem("cl_api_base_url") || "").trim();
    if (customBase) {
        return customBase.replace(/\/+$/, "");
    }
    if (location.protocol === "http:" || location.protocol === "https:") {
        return location.origin;
    }
    return "http://localhost:3000";
}

function generateId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).substring(2);
}

function cloneDefaultValue(value) {
    if (Array.isArray(value)) return [...value];
    if (value && typeof value === "object") return { ...value };
    return value;
}

function safeParse(jsonValue, fallback) {
    try {
        return JSON.parse(jsonValue);
    } catch (error) {
        console.error(error);
        return cloneDefaultValue(fallback);
    }
}

function getDB(key, defaultValue = []) {
    try {
        const data = localStorage.getItem(key);
        if (!data) {
            const fallback = cloneDefaultValue(defaultValue);
            localStorage.setItem(key, JSON.stringify(fallback));
            return fallback;
        }
        return safeParse(data, defaultValue);
    } catch (error) {
        console.error(error);
        return cloneDefaultValue(defaultValue);
    }
}

function saveDB(key, value, options = {}) {
    localStorage.setItem(key, JSON.stringify(value));
    if (!options.skipSync) {
        queueServerSync(key, value);
    }
}

function buildSnapshotFromLocal() {
    const snapshot = {};
    Object.values(DB_KEYS).forEach((key) => {
        const fallback = cloneDefaultValue(DEFAULT_DATA_BY_KEY[key] ?? []);
        snapshot[key] = getDB(key, fallback);
    });
    return snapshot;
}

function hasData(value) {
    if (Array.isArray(value)) return value.length > 0;
    if (value && typeof value === "object") return Object.keys(value).length > 0;
    return Boolean(value);
}

function snapshotHasData(snapshot) {
    return Object.keys(DEFAULT_DATA_BY_KEY).some((key) => hasData(snapshot[key]));
}

function writeSnapshotToLocal(snapshot) {
    Object.keys(DEFAULT_DATA_BY_KEY).forEach((key) => {
        const fallback = cloneDefaultValue(DEFAULT_DATA_BY_KEY[key]);
        const value = key in snapshot ? snapshot[key] : fallback;
        localStorage.setItem(key, JSON.stringify(value));
    });

    window.dispatchEvent(new CustomEvent("cricket-data-updated"));
}

function snapshotDigest(snapshot) {
    const normalized = {};
    Object.keys(DEFAULT_DATA_BY_KEY).forEach((key) => {
        normalized[key] = key in snapshot ? snapshot[key] : cloneDefaultValue(DEFAULT_DATA_BY_KEY[key]);
    });
    return JSON.stringify(normalized);
}

function getLocalSnapshotDigest() {
    return snapshotDigest(buildSnapshotFromLocal());
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 1600) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal, cache: "no-store" });
    } finally {
        clearTimeout(timeout);
    }
}

async function checkServerHealth() {
    try {
        const response = await fetchWithTimeout(API_ENDPOINTS.HEALTH, {}, 1200);
        return response.ok;
    } catch (_error) {
        return false;
    }
}

async function pushSnapshotToServer(snapshot) {
    const response = await fetch(API_ENDPOINTS.BULK, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: snapshot })
    });

    if (!response.ok) {
        throw new Error(`Failed to sync snapshot: ${response.status}`);
    }
}

async function loadSnapshotFromServer() {
    const response = await fetchWithTimeout(API_ENDPOINTS.SNAPSHOT, {}, 2500);
    if (!response.ok) {
        throw new Error(`Failed to fetch server storage: ${response.status}`);
    }
    const payload = await response.json();
    if (!payload || typeof payload !== "object" || !payload.data || typeof payload.data !== "object") {
        throw new Error("Invalid server payload");
    }
    return payload.data;
}

async function flushPendingSync() {
    if (syncTimer) {
        clearTimeout(syncTimer);
        syncTimer = null;
    }
    if (!serverReachable || !pendingSync.size) return;

    const payload = {};
    pendingSync.forEach((value, key) => {
        payload[key] = value;
    });
    pendingSync.clear();

    try {
        await pushSnapshotToServer(payload);
    } catch (error) {
        console.warn("Failed to sync pending changes", error);
        Object.entries(payload).forEach(([key, value]) => pendingSync.set(key, value));
        serverReachable = false;
        scheduleReconnect();
    }
}

async function bootstrapServerSync() {
    serverReachable = await checkServerHealth();
    if (!serverReachable) return false;

    try {
        const localSnapshot = buildSnapshotFromLocal();
        const serverSnapshot = await loadSnapshotFromServer();
        const localHasData = snapshotHasData(localSnapshot);
        const serverHasData = snapshotHasData(serverSnapshot);

        if (!serverHasData && localHasData) {
            await pushSnapshotToServer(localSnapshot);
        } else {
            writeSnapshotToLocal(serverSnapshot);
        }

        bootstrappedFromServer = true;
        await flushPendingSync();
        return true;
    } catch (error) {
        console.warn("Backend sync bootstrap failed", error);
        serverReachable = false;
        scheduleReconnect();
        return false;
    }
}

function queueServerSync(key, value) {
    pendingSync.set(key, value);
    if (!serverReachable) {
        scheduleReconnect();
        return;
    }

    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
        flushPendingSync();
    }, 250);
}

function scheduleReconnect() {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(async () => {
        reconnectTimer = null;
        await bootstrapServerSync();
    }, 2000);
}

async function syncFromServer() {
    if (pullInFlight) return false;
    pullInFlight = true;
    serverReachable = await checkServerHealth();
    if (!serverReachable) {
        pullInFlight = false;
        return false;
    }

    try {
        const before = getLocalSnapshotDigest();
        const snapshot = await loadSnapshotFromServer();
        const after = snapshotDigest(snapshot);
        if (before !== after) {
            writeSnapshotToLocal(snapshot);
        }
        return true;
    } finally {
        pullInFlight = false;
    }
}

async function resetAllData() {
    Object.keys(DEFAULT_DATA_BY_KEY).forEach((key) => {
        localStorage.setItem(key, JSON.stringify(cloneDefaultValue(DEFAULT_DATA_BY_KEY[key])));
    });
    pendingSync.clear();

    if (serverReachable) {
        try {
            const response = await fetch(API_ENDPOINTS.RESET, { method: "POST" });
            if (!response.ok) {
                throw new Error(`Failed reset: ${response.status}`);
            }
        } catch (error) {
            console.warn("Backend reset failed", error);
        }
    }

    window.dispatchEvent(new CustomEvent("cricket-data-updated"));
}

function setupSyncLifecycle() {
    bootstrapServerSync();

    const pushIntervalMs = Number(window.CRICKET_CONFIG?.pushIntervalMs) || 5000;
    const pullIntervalMs = Number(window.CRICKET_CONFIG?.pullIntervalMs) || 3000;

    setInterval(() => {
        if (!bootstrappedFromServer) {
            bootstrapServerSync();
            return;
        }
        if (pendingSync.size > 0) {
            flushPendingSync();
        }
    }, pushIntervalMs);

    pullTimer = setInterval(() => {
        if (!document.hidden && pendingSync.size === 0) {
            syncFromServer();
        }
    }, pullIntervalMs);

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
            if (pendingSync.size > 0) {
                flushPendingSync();
            }
            syncFromServer();
        }
    });
}

const DEFAULT_TEAMS = [];
const DEFAULT_PLAYERS = [];
const DEFAULT_NEWS = [];
const DEFAULT_TOURNAMENTS = [];
const DEFAULT_MATCHES = [];
const DEFAULT_ACTIVITY = [];

function getAllMatches() { return getDB(DB_KEYS.MATCHES, DEFAULT_MATCHES); }
function saveAllMatches(data) { saveDB(DB_KEYS.MATCHES, data); }
function getTeams() { return getDB(DB_KEYS.TEAMS, DEFAULT_TEAMS); }
function saveTeams(data) { saveDB(DB_KEYS.TEAMS, data); }
function getPlayers() { return getDB(DB_KEYS.PLAYERS, DEFAULT_PLAYERS); }
function savePlayers(data) { saveDB(DB_KEYS.PLAYERS, data); }
function getAllNews() { return getDB(DB_KEYS.NEWS, DEFAULT_NEWS); }
function saveAllNews(data) { saveDB(DB_KEYS.NEWS, data); }
function getTournaments() { return getDB(DB_KEYS.TOURNAMENTS, DEFAULT_TOURNAMENTS); }
function saveTournaments(data) { saveDB(DB_KEYS.TOURNAMENTS, data); }
function getActivityLog() { return getDB(DB_KEYS.ACTIVITY, DEFAULT_ACTIVITY); }

function addActivity(action) {
    const logs = getActivityLog();
    logs.unshift({ id: generateId(), action, time: new Date().toLocaleString() });
    saveDB(DB_KEYS.ACTIVITY, logs.slice(0, 500));
}

function createMatchTemplate() {
    return {
        id: generateId(), tournament: "", teamA: "", teamB: "", venue: "", date: "",
        status: "UPCOMING", tossWinner: "", tossDecision: "", innings: 1, currentBatting: "A",
        striker: "", nonStriker: "", bowler: "",
        scoreA: 0, wicketsA: 0, ballsA: 0, oversA: "0.0",
        scoreB: 0, wicketsB: 0, ballsB: 0, oversB: "0.0",
        target: 0, requiredRunRate: 0, currentRunRate: 0, resultMessage: "",
        ballHistory: [], manOfTheMatch: "", playingXI: { teamA: [], teamB: [] },
        commentary: [], partnershipRuns: 0, partnershipBalls: 0, superOver: false,
        umpires: [], matchReferee: "", weather: "", pitchReport: "", playerOfMatch: "",
        highlights: [], fallOfWickets: [], winningProbability: 50, requiredRuns: 0,
        requiredBalls: 0, partnershipPlayers: [], lastUpdated: Date.now()
    };
}

function createPlayerTemplate() {
    return {
        id: generateId(), name: "", role: "Batsman", team: "", matches: 0, runs: 0, balls: 0,
        fours: 0, sixes: 0, wickets: 0, overs: 0, maidens: 0, economy: 0, catches: 0, stumpings: 0,
        image: "", country: "", battingStyle: "", bowlingStyle: "", strikeRate: 0, average: 0,
        bestScore: 0, bestBowling: "", highestScore: 0, fifties: 0, hundreds: 0, ducks: 0,
        bestEconomy: 0, playerRating: 0
    };
}

function createTeamTemplate() {
    return {
        id: generateId(), name: "", short: "", logo: "", played: 0, won: 0, lost: 0, tied: 0,
        points: 0, netRunRate: 0, flag: "", captain: "", coach: "", titles: 0, homeGround: "",
        owner: "", founded: ""
    };
}

window.syncFromServer = syncFromServer;
window.resetAllData = resetAllData;
window.isBackendConnected = () => serverReachable;
window.getCricketApiBaseUrl = () => API_BASE_URL;

setupSyncLifecycle();
