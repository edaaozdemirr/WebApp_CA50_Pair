// === GLOBAL OVERVIEW TAB  ===
let globalDataLoaded = false;
let globalRegionChartInstance = null;
let globalTrendChartInstance = null;

function setFirstAvailableText(ids, formattedValue) {
    for (const id of ids) {
        const el = document.getElementById(id);
        if (el) {
            el.textContent = formattedValue;
            return;
        }
    }
}

function renderGlobalKpis(kpis = {}) {
    const fmt = (val) => {
        const n = Number(val);
        return Number.isFinite(n) ? n.toLocaleString() : "-";
    };

    setFirstAvailableText(
        ["global-active-conflicts", "global-kpi-conflicts", "kpi-global-conflicts"],
        fmt(kpis.activeConflicts)
    );
    setFirstAvailableText(
        ["global-recorded-incidents", "global-kpi-incidents", "kpi-global-incidents"],
        fmt(kpis.recordedIncidents)
    );
    setFirstAvailableText(
        ["global-total-fatalities", "global-kpi-fatalities", "kpi-global-fatalities"],
        fmt(kpis.totalFatalities)
    );
    setFirstAvailableText(
        ["global-affected-countries", "global-kpi-countries", "kpi-global-countries"],
        fmt(kpis.affectedCountries)
    );
    setFirstAvailableText(
        ["global-people-displaced", "global-kpi-displaced", "kpi-global-displaced"],
        fmt(kpis.peopleDisplaced)
    );
    setFirstAvailableText(
        ["global-people-in-need", "global-kpi-in-need", "kpi-global-in-need"],
        fmt(kpis.peopleInNeed)
    );
}

function renderGlobalCharts(byRegion = [], monthlyTrend = []) {
    if (typeof Chart === "undefined") return;

    const regionCanvas =
        document.getElementById("global-region-chart") ||
        document.getElementById("global-regions-chart");

    if (regionCanvas) {
        if (globalRegionChartInstance) {
            globalRegionChartInstance.destroy();
            globalRegionChartInstance = null;
        }

        globalRegionChartInstance = new Chart(regionCanvas.getContext("2d"), {
            type: "bar",
            data: {
                labels: byRegion.map((r) => r.region),
                datasets: [
                    {
                        label: "Recorded Incidents",
                        data: byRegion.map((r) => r.incidents),
                        backgroundColor: [
                            "#2563eb",
                            "#dc2626",
                            "#d97706",
                            "#0d9488",
                            "#4f46e5",
                            "#64748b"
                        ]
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: true } }
            }
        });
    }

    const trendCanvas =
        document.getElementById("global-trend-chart") ||
        document.getElementById("global-activity-chart");

    if (trendCanvas) {
        if (globalTrendChartInstance) {
            globalTrendChartInstance.destroy();
            globalTrendChartInstance = null;
        }

        globalTrendChartInstance = new Chart(trendCanvas.getContext("2d"), {
            type: "line",
            data: {
                labels: monthlyTrend.map((m) => m.month),
                datasets: [
                    {
                        label: "Global Monthly Incidents",
                        data: monthlyTrend.map((m) => m.count),
                        borderColor: "#2563eb",
                        backgroundColor: "rgba(37, 99, 235, 0.15)",
                        tension: 0.3,
                        fill: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: { y: { beginAtZero: true } }
            }
        });
    }
}

function renderGlobalTopCountries(topCountries = []) {
    const tbody =
        document.getElementById("global-top-countries-tbody") ||
        document.getElementById("global-countries-tbody");
    if (!tbody) return;

    tbody.innerHTML = "";

    if (topCountries.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty-state">No global country data available.</td></tr>';
        return;
    }

    topCountries.forEach((row) => {
        const tr = document.createElement("tr");
        tr.style.cursor = "pointer";

        const cells = [
            row.country,
            row.region,
            Number(row.incidents || 0).toLocaleString(),
            Number(row.fatalities || 0).toLocaleString()
        ];

        cells.forEach((val) => {
            const td = document.createElement("td");
            td.textContent = val;
            tr.appendChild(td);
        });

        // Clicking a country jumps straight into its Country tab view
        tr.addEventListener("click", () => {
            if (window.InteliigenceDashboard) {
                window.InteliigenceDashboard.setSelectedCountry(row.country);
                window.InteliigenceDashboard.setActiveTab("country");
            }
        });

        tbody.appendChild(tr);
    });
}

async function fetchGlobalOverview() {
    try {
        const res = await fetch("/api/overview");
        if (!res.ok) {
            throw new Error(`HTTP ${res.status} loading /api/overview`);
        }

        const payload = await res.json();
        globalDataLoaded = true;

        renderGlobalKpis(payload.kpis || {});
        renderGlobalCharts(payload.byRegion || [], payload.monthlyTrend || []);
        renderGlobalTopCountries(payload.topCountries || []);
    } catch (err) {
        console.error("Failed to fetch global overview:", err);
    }
}

function initGlobalTab() {
    document.addEventListener("dashboard:tabchange", (e) => {
        if (e.detail?.tab === "global" && !globalDataLoaded) {
            fetchGlobalOverview();
        }
    });

    if (typeof dashboardState !== "undefined" && dashboardState.activeTab === "global") {
        fetchGlobalOverview();
    }
}

document.addEventListener("DOMContentLoaded", () => {
    initGlobalTab();
});