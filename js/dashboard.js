/* === SHARED RESOURCES OF THE DASHBOARD ===*/

const dashboardState ={
    activeTab:"country",
    selectedCountry:"",
    reportingPeriod:"12m",
    countries:[],
    eventeFilters:{
        q:"",
        region:"",
        country:"",
        category:"",
        from:"",
        to:"",
    }
};

// ---- DOM ELEMENTS ----
function getTabButtons(){
    return Array.from(
        document.querySelectorAll('[role="tab"], .tab-btn, [data-tab]')
        ).filter((el)=> el.dataset.tab);
}
function getTabPanel(tabName){
    return(
        document.getElementById(`panel-${tabName}`) || document.getElementById(`${tabName}-panel`)
    );
}
function getCountrySelect(){
    return document.getElementById("country-select");
}
function getPeriodSelect(){
    return document.getElementById("country-period-select");
}

//Function to display the KPI country dropdowns
function getCountryKpiElements(){
    return{
        activeConflicts:
            document.getElementById("kpi-active-conflicts")||
            document.getElementById("acyive-conflicts-value"),
        recordedIncidents:
            document.getElementById("kpi-recorded-incidents")||
            document.getElementById("recorded-incidents-value"),
        peopleDisplaced:
            document.getElementById("kpi-people-displaced")||
            document.getElementById("people-displaced-value"),
        peopleInNeed:
        document.getElementById("kpi-people-in-need")||
        document.getElementById("people-in-need-value")
    };
}
// === TAB SWITCHING === 
function setActiveTab(tabName, {syncUrl = true} = {}){
    const validTabs = ["country", "global", "events"];
    const targetTab = validTabs.includes(tabName) ? tabName: "country";
    dashboardState.activeTab = targetTab;

    //updates the tab buttons
    getTabButtons().forEach((btn) => {
        const isSelected = btn.dataset.tab === targetTab;
        btn.classList.toggle("active", isSelected);
        btn.setAttribute("aria-selected", String(isSelected));
    });

    //showing the active panels and hidding the inactive ones
    validTabs.forEach((name) =>{
        const panel = getTabPanel(name);
        if(!panel) return;
        const isCurrent = name === targetTab;
        panel.classList.toggle("active", isCurrent);
        panel.hidden = !isCurrent;
    });

    //hook for when switching tabs
    document.dispatchEvent(
        new CustomEvent("dashboard:tabchange",{
            detail:{tab:targetTab, state:dashboardState}
        })
    );
}
function initTabSwitching(){
    getTabButtons().forEach((btn) =>{
        btn.addEventListener("click", () =>{
            setActiveTab(btn.dataset.tab);
        });
    });

    setActiveTab(dashboardState.activeTab, {syncUrl: false});
}

// === SELECTING COUNTRIES AND SYNCING THE METADATA ===
function renderCountryMetaData(countryObj){
    const flagEl = document.getElementById("country-flag")
    const nameEl = document.getElementById("country-name")
    const regionEl = document.getElementById("country-region")
    const statusEl = document.getElementById("country-status")

    if(!countryObj){
        if(flagEl) flagEl.textContent = "FLAG";
        if(nameEl) nameEl.textContent = dashboardState.selectedCountry || "-";
        if(regionEl) regionEl.textContent = "Region: -";
        if(statusEl) statusEl.textContent = "Status: -";
        return;
    }
    if(flagEl)flagEl.textContent = countryObj.flag || "FLAG";
    if(nameEl)nameEl.textContent = countryObj.countryName || dashboardState.selectedCountry || "-";
    if(regionEl){
        regionEl.textContent = countryObj.region
        ? `Region: ${countryObj.region}`
        :"Region: -";
    }
    if(statusEl){
        statusEl.textContent = countryObj.conflictStatus
        ? `Status: ${countryObj.conflictStatus}`
        :"Status: -";
    }
}
function setSelectedCountry(countryValue, {syncUrl = true}={}){
    dashboardState.selectedCountry = countryValue || "";

    const selectEl = getCountrySelect();
    if(selectEl && selectEl.value !== dashboardState.selectedCountry){
        selectEl.value = dashboardState.selectedCountry;
    }
    const matchedCountry = dashboardState.countries.find((c) =>{
            const cName = c.countryName;
            const cCode = c.countryCode
            return(
                cName === dashboardState.selectedCountry ||
                cCode === dashboardState.selectedCountry
            );
    });

    renderCountryMetaData(matchedCountry || null);

    if(syncUrl){
        const url = new URL(window.location.href);
        if(dashboardState.selectedCountry){
            url.searchParams.set("country", dashboardState.selectedCountry);
        }else{
            url.searchParams.delete("country");
        }
        window.history.replaceState({},"",url);
    }

    document.dispatchEvent(
        new CustomEvent("dashboard:countryChange",{
            detail:{
                country:dashboardState.selectedCountry,
                period:dashboardState.reportingPeriod,
                state:dashboardState
            }
        })
    );
}
function setReportingPeriod(periodValue){
    dashboardState.reportingPeriod = periodValue || "12m";

    const periodEl = getPeriodSelect();
    if(periodEl && periodEl.value !== dashboardState.reportingPeriod){
        periodEl.value = dashboardState.reportingPeriod;
    }

    document.dispatchEvent(
        new CustomEvent("dashboard:periodChange",{
            detail:{
                country:dashboardState.selectedCountry,
                period:dashboardState.reportingPeriod,
                state:dashboardState
            }
        })
    );
}

// Funtion to populate country dropdown by fetching from MongoDB 
//Also add the functionality that any country passed from page 1 is preserved.

function populatedCountryDropdown(countriesList){
    dashboardState.countries = Array.isArray(countriesList)? countriesList:[];
    const selectEl = getCountrySelect();
    if(!selectEl)return;

    selectEl.innerHTML = "";

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a country";
    selectEl.appendChild(placeholder);

    dashboardState.countries.forEach((country) =>{
        const label = country.countryName || country.name;
        if(!label) return
        const option = document.createElement("option");
        option.value = label
        option.textContent = label
        selectEl.appendChild(option);
    });

    //if the country is pre selected in page 1 globe keep it selected
    if(dashboardState.selectedCountry){
        setSelectedCountry(dashboardState.selectedCountry, {syncUrl:false});
    }else if (dashboardState.countries.length > 0){
        const firstLabel = dashboardState.countries[0].countryName || dashboardState.countries[0].name
        setSelectedCountry(firstLabel,{syncUrl: false});
    }
    if (typeof populateEventsCountryDropdown === "function") {
    populateEventsCountryDropdown(dashboardState.countries);
}
}

function initCountrySelection(){
    const params = new URLSearchParams(window.location.search);
    const countryFromUrl = params.get("country");
    const periodFromUrl = params.get("period");
    const tabFromUrl = params.get("tab");

    if(countryFromUrl){
        dashboardState.selectedCountry = countryFromUrl;
        renderCountryMetaData(null);
    }
    if(periodFromUrl){
        dashboardState.reportingPeriod = periodFromUrl;
        const periodEl = getPeriodSelect();
        if(periodEl) periodEl.value = periodFromUrl;
    }
    if (tabFromUrl) {
        setActiveTab(tabFromUrl, { syncUrl: false });
    }
    const selectEl = getCountrySelect();
    if(selectEl){
        selectEl.addEventListener("change",(event) => {
            setSelectedCountry(event.target.value);
        });
    }
    const periodEl = getPeriodSelect();
    if(periodEl){
        periodEl.addEventListener("change", (event) =>{
            setReportingPeriod(event.target.value);
        });
    }      
}    
// Fecthing dropdown countries and KPIs from MongoDB
function formatKpiNumber(value){
    const num = Number(value);
    return Number.isFinite(num) ? num.toLocaleString(): "-";

}
function renderCountryKpis(kpis = {}){
    const els = getCountryKpiElements();
    if(els.activeConflicts){
        els.activeConflicts.textContent = formatKpiNumber(kpis.activeConflicts);

    }
    if(els.recordedIncidents){
        els.recordedIncidents.textContent = formatKpiNumber(kpis.recordedIncidents);
    }
     if(els.peopleDisplaced){
        els.peopleDisplaced.textContent = formatKpiNumber(kpis.peopleDisplaced);
    }
     if(els.peopleInNeed){
        els.peopleInNeed.textContent = formatKpiNumber(kpis.peopleInNeed);
    }
}
async function fetchCountriesList(){
    try{
        const res = await fetch("/api/countries");
        if(!res.ok){
            throw new Error(`HTTP ${res.status} loading /api/countries`);
        }
        const data = await res.json();
        populatedCountryDropdown(data);
    }catch(err){
        console.error("Failed to fetch countries:", err);
        populatedCountryDropdown([]);
    }
}
async function fetchCountryIntelligence(country, period) {
    if (!country) {
        renderCountryKpis({
            activeConflicts: "-",
            recordedIncidents: "-",
            peopleDisplaced: "-",
            peopleInNeed: "-"
        });
        renderCountryCharts([], []);
        return;
    }

    try {
        const params = new URLSearchParams({
            country,
            period: period || dashboardState.reportingPeriod || "12m"
        });
        const res = await fetch(`/api/analytics/country?${params.toString()}`);
        if (!res.ok) {
            throw new Error(`HTTP ${res.status} loading /api/analytics/country`);
        }
        const payload = await res.json();

        if (payload.country) {
            renderCountryMetaData(payload.country);
        }
        renderCountryKpis(payload.kpis || {});
        renderCountryCharts(payload.monthlyTrend || [], payload.categories || []);
    } catch (err) {
        console.error("Failed to fetch country analytics", err);
        renderCountryCharts([], []);
    }
}
function initDataSync(){
    const refreshCurrentCountry = () => {
        fetchCountryIntelligence(
            dashboardState.selectedCountry,
            dashboardState.reportingPeriod
        );
    };
    document.addEventListener("dashboard:countryChange", refreshCurrentCountry);
    document.addEventListener("dashboard:periodChange", refreshCurrentCountry);

    fetchCountriesList();
}

//The two charts in the country tab
let activityChartInstance = null;
let violenceChartInstance = null;

function renderCountryCharts(monthlyTrend =[], categories =[]){
    if(typeof Chart === "undefined") return;

    const activityCanvas = document.getElementById("country-activity-chart");
    const violenceCanvas = document.getElementById("country-violence-chart");

    //1. Conflict activity over time card
    if(activityCanvas){
        if(activityChartInstance){
            activityChartInstance.destroy();
            activityChartInstance = null;
        }

        const trendLabels = monthlyTrend.map(
            (item, idx) => item.month || item.period || item.label || `#${idx + 1}`
        );
        const trendValues = monthlyTrend.map(
            (item) => Number(item.count ?? item.incidents ?? item.value ?? 0)
        );
        
        activityChartInstance = new Chart(activityCanvas.getContext("2d"),{
            type: "line",
            data:{
                labels:trendLabels,
                datasets: [{
                    label:"Recorded Incidents",
                    data:trendValues,
                    borderColor:"#2563eb",
                    backgroundColor:"rgba(37, 99, 235, 0.15)",
                    tension:0.3,
                    fill:true
                }
                ]
            },
            options: {
                responsive:true,
                maintainAspectRatio:false,
                plugins:{
                    legend:{display:true}
                },
                scales:{
                    y:{beginAtZero:true}
                }
            }
        });
    }
    //2. The violence categories chart
    if (violenceCanvas){
        if(violenceChartInstance){
            violenceChartInstance.destroy();
            violenceChartInstance = null;
        }
        const categoryLabels = categories.map(
            (item, idx) => item.category || item.name || item.name || item.label || `Category ${idx + 1}`
        );
        const categoryValues = categories.map(
            (item) => Number(item.count ?? item.value ?? 0)
        );

        violenceChartInstance = new Chart(violenceCanvas.getContext("2d"),{
            type:"bar",
            data:{
                labels:categoryLabels,
                datasets:[{
                    label:"Incidents by Category",
                    data:categoryValues,
                    backgroundColor:[
                        "#dc2626",
                        "#ea580c",
                        "#d97706",
                        "#4f46e5",
                        "#0d9488"

                    ]
                }]

            },
            options:{
                responsive:true,
                maintainAspectRatio:false,
                plugins:{
                    legend:{display:false}
                },
                scales:{
                    y:{beginAtZero:true}
                }
            }
        });
    }
}
document.addEventListener("DOMContentLoaded",() =>{
    initTabSwitching();
    initCountrySelection();
    initDataSync();
});
window.InteliigenceDashboard ={
    state:dashboardState,
    setActiveTab,
    setSelectedCountry,
    setReportingPeriod,
    populatedCountryDropdown,
    fetchCountriesList,
    fetchCountryIntelligence
};