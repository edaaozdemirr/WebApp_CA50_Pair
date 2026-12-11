// === GLOBAL OVERVIEW TAB  ===

//lazy loading
//doesn't dynamically fetch with filters or selection like the other two tabs
let globalDataLoaded = false;

//prevents repeated query of the backend after a successful fetch

//matching the data into my cards in global section using element ID
function renderGlobalKpis(kpis = {}) {
    const fmt = (val) => {
        const n = Number(val);
        return Number.isFinite(n) ? n.toLocaleString() : "-";
    };

    const activeConflictsEl = document.getElementById("global-active-conflicts");
    if (activeConflictsEl) {
        activeConflictsEl.textContent = fmt(kpis.activeConflicts);
    }

    const recordedIncidentsEl = document.getElementById("global-recorded-incidents");
    if (recordedIncidentsEl) {
        recordedIncidentsEl.textContent = fmt(kpis.recordedIncidents);
    }

    const peopleDisplacedEl = document.getElementById("global-people-displaced");
    if (peopleDisplacedEl) {
        peopleDisplacedEl.textContent = fmt(kpis.peopleDisplaced);
    }

    const peopleInNeedEl = document.getElementById("global-people-in-need");
    if (peopleInNeedEl) {
        peopleInNeedEl.textContent = fmt(kpis.peopleInNeed);
    }
}

//API fetching
async function fetchGlobalOverview() {
    try {
        //sends a request toapi/overview
        const res = await fetch("/api/overview");
        if (!res.ok) {
            throw new Error(`HTTP ${res.status} loading /api/overview`);
        }

        const payload = await res.json();
        globalDataLoaded = true; //only after a successful reponse, can try again

        renderGlobalKpis(payload.kpis || {});
        
    } catch (err) {
        console.error("Failed to fetch global overview:", err);
    }
}

//startup initialising
function initGlobalTab() {
    //listens to tab change and only fetchh data when clicked for the first time.
    document.addEventListener("dashboard:tabchange", (e) => {
        if (e.detail?.tab === "global" && !globalDataLoaded) {
            fetchGlobalOverview();
        }
    });

    //check if global is set to active 
    if (typeof dashboardState !== "undefined" && dashboardState.activeTab === "global") {
        fetchGlobalOverview();
    }
}

document.addEventListener("DOMContentLoaded", () => {
    initGlobalTab();
});