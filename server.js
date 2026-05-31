const http = require("http");
const fs = require("fs");
const path = require("path");
const fsp = require("fs/promises");

const HOST = process.env.HOST || "0.0.0.0";
const PORT = Number(process.env.PORT) || 3000;

const ROOT_DIR = __dirname;
const DATA_FILE = process.env.DATA_FILE
    ? path.resolve(process.env.DATA_FILE)
    : path.join(ROOT_DIR, "data", "storage.json");
const DATA_DIR = path.dirname(DATA_FILE);

const DEFAULT_STORAGE = {
    cl_matches_v3: [],
    cl_teams_v3: [],
    cl_players_v3: [],
    cl_news_v3: [],
    cl_tournaments_v3: [],
    cl_activity_v3: [],
    cl_settings_v3: {},
    cl_rankings_v3: [],
    cl_commentary: []
};

const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
    ".ico": "image/x-icon"
};

let writeLock = Promise.resolve();

function corsHeaders() {
    return {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
    };
}

function sendJson(res, statusCode, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
        ...corsHeaders(),
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(body)
    });
    res.end(body);
}

function sendText(res, statusCode, message) {
    res.writeHead(statusCode, {
        ...corsHeaders(),
        "Content-Type": "text/plain; charset=utf-8"
    });
    res.end(message);
}

function normalizeStorage(input) {
    const source = input && typeof input === "object" ? input : {};
    const normalized = { ...DEFAULT_STORAGE };

    for (const [key, value] of Object.entries(source)) {
        normalized[key] = value;
    }

    return normalized;
}

async function ensureDataFile() {
    await fsp.mkdir(DATA_DIR, { recursive: true });
    try {
        await fsp.access(DATA_FILE);
    } catch (_error) {
        await fsp.writeFile(DATA_FILE, JSON.stringify(DEFAULT_STORAGE, null, 2), "utf8");
    }
}

async function readStorage() {
    await ensureDataFile();
    const raw = await fsp.readFile(DATA_FILE, "utf8");

    if (!raw.trim()) {
        return { ...DEFAULT_STORAGE };
    }

    try {
        const parsed = JSON.parse(raw);
        return normalizeStorage(parsed);
    } catch (error) {
        console.error("Invalid storage.json. Resetting to defaults.", error);
        await writeStorage(DEFAULT_STORAGE);
        return { ...DEFAULT_STORAGE };
    }
}

async function writeStorage(nextStorage) {
    const normalized = normalizeStorage(nextStorage);
    await ensureDataFile();
    await fsp.writeFile(DATA_FILE, JSON.stringify(normalized, null, 2), "utf8");
}

function updateStorage(mutator) {
    const runner = writeLock.then(async () => {
        const current = await readStorage();
        const next = await mutator({ ...current });
        const finalState = normalizeStorage(next ?? current);
        const revision = Number(current?._meta?.revision || 0) + 1;
        finalState._meta = {
            revision,
            updatedAt: new Date().toISOString()
        };
        await writeStorage(finalState);
        return finalState;
    });

    writeLock = runner.catch(() => {});
    return runner;
}

function parseJsonBody(req) {
    return new Promise((resolve, reject) => {
        let raw = "";
        req.on("data", (chunk) => {
            raw += chunk;
            if (raw.length > 2_000_000) {
                reject(new Error("Request body too large"));
                req.destroy();
            }
        });
        req.on("end", () => {
            if (!raw.trim()) {
                resolve({});
                return;
            }
            try {
                resolve(JSON.parse(raw));
            } catch (_error) {
                reject(new Error("Invalid JSON body"));
            }
        });
        req.on("error", reject);
    });
}

function resolveStaticFilePath(pathname) {
    let normalizedPath = pathname;
    if (normalizedPath === "/") normalizedPath = "/index.html";
    if (normalizedPath === "/admin") normalizedPath = "/admin.html";
    if (normalizedPath === "/index") normalizedPath = "/index.html";

    const resolved = path.normalize(path.join(ROOT_DIR, normalizedPath));
    if (!resolved.startsWith(ROOT_DIR)) return null;

    const relativePath = path.relative(ROOT_DIR, resolved).replace(/\\/g, "/");
    if (relativePath.startsWith("data/")) return null;

    return resolved;
}

async function serveStatic(req, res, pathname) {
    const filePath = resolveStaticFilePath(pathname);
    if (!filePath) {
        sendText(res, 404, "Not found");
        return;
    }

    try {
        const stat = await fsp.stat(filePath);
        if (stat.isDirectory()) {
            sendText(res, 404, "Not found");
            return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || "application/octet-stream";

        res.writeHead(200, {
            ...corsHeaders(),
            "Content-Type": contentType,
            "Content-Length": stat.size
        });
        fs.createReadStream(filePath).pipe(res);
    } catch (error) {
        if (error && error.code === "ENOENT") {
            sendText(res, 404, "Not found");
            return;
        }
        console.error("Static file error", error);
        sendText(res, 500, "Internal server error");
    }
}

async function handleApi(req, res, pathname) {
    if (req.method === "OPTIONS") {
        res.writeHead(204, corsHeaders());
        res.end();
        return true;
    }

    if (pathname === "/api/health" && req.method === "GET") {
        sendJson(res, 200, {
            ok: true,
            timestamp: Date.now(),
            dataFile: DATA_FILE
        });
        return true;
    }

    if (pathname === "/api/storage" && req.method === "GET") {
        const storage = await readStorage();
        sendJson(res, 200, { ok: true, data: storage });
        return true;
    }

    if (pathname === "/api/storage/reset" && req.method === "POST") {
        const resetState = await updateStorage(() => ({ ...DEFAULT_STORAGE }));
        sendJson(res, 200, { ok: true, data: resetState });
        return true;
    }

    if (pathname === "/api/storage/bulk" && req.method === "POST") {
        const body = await parseJsonBody(req);
        const updates = body && typeof body === "object" && !Array.isArray(body)
            ? (body.data && typeof body.data === "object" && !Array.isArray(body.data) ? body.data : body)
            : null;

        if (!updates) {
            sendJson(res, 400, { ok: false, message: "Expected an object payload." });
            return true;
        }

        const nextState = await updateStorage((current) => {
            for (const [key, value] of Object.entries(updates)) {
                current[key] = value;
            }
            return current;
        });

        sendJson(res, 200, { ok: true, data: nextState });
        return true;
    }

    const match = pathname.match(/^\/api\/storage\/([^/]+)$/);
    if (match) {
        const key = decodeURIComponent(match[1]);

        if (req.method === "GET") {
            const storage = await readStorage();
            sendJson(res, 200, { ok: true, key, value: key in storage ? storage[key] : null });
            return true;
        }

        if (req.method === "PUT") {
            const body = await parseJsonBody(req);
            if (!body || typeof body !== "object" || !Object.prototype.hasOwnProperty.call(body, "value")) {
                sendJson(res, 400, { ok: false, message: "Expected payload with { value }." });
                return true;
            }

            const nextState = await updateStorage((current) => {
                current[key] = body.value;
                return current;
            });

            sendJson(res, 200, { ok: true, key, value: nextState[key] });
            return true;
        }

        sendJson(res, 405, { ok: false, message: "Method not allowed." });
        return true;
    }

    return false;
}

const server = http.createServer(async (req, res) => {
    try {
        const requestUrl = new URL(req.url, `http://${req.headers.host || `localhost:${PORT}`}`);
        const pathname = requestUrl.pathname;

        if (pathname.startsWith("/api/")) {
            const handled = await handleApi(req, res, pathname);
            if (!handled) sendJson(res, 404, { ok: false, message: "API route not found." });
            return;
        }

        await serveStatic(req, res, pathname);
    } catch (error) {
        console.error("Unhandled request error", error);
        sendJson(res, 500, { ok: false, message: "Internal server error." });
    }
});

ensureDataFile()
    .then(() => {
        server.listen(PORT, HOST, () => {
            console.log(`Cricket backend running at http://localhost:${PORT}`);
        });
    })
    .catch((error) => {
        console.error("Failed to initialize storage", error);
        process.exit(1);
    });
