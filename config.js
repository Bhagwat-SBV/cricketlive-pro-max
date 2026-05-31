window.CRICKET_CONFIG = Object.freeze({
    // Set your deployed backend URL once (for example: https://your-api.onrender.com)
    // If empty, app will use same-origin /api routes.
    apiBaseUrl: "",

    // Background sync intervals
    pushIntervalMs: 5000,
    pullIntervalMs: 3000
});

window.setCricketApiBaseUrl = function setCricketApiBaseUrl(url, persist = true) {
    const normalized = String(url || "").trim().replace(/\/+$/, "");
    if (persist) {
        if (normalized) {
            localStorage.setItem("cl_api_base_url", normalized);
        } else {
            localStorage.removeItem("cl_api_base_url");
        }
    }
    return normalized;
};
