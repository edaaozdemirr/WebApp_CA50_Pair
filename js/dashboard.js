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
    if(nameEl)nameEl.textContent = countryObj.name || "-";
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
function setselectedCountry(countryValue, {syncUrl = true}={}){
    dashboardState.selectedCountry = countryValue || "";

    const selectEl = getCountrySelect();
    if(selectEl && selectEl.value !== dashboardState.selectedCountry){
        selectEl.value = dashboardState.selectedCountry;
    }
    const matchedCountry = dashboardState.countries.find(
        (c) =>
            c.name === dashboardState.selectedCountry ||
            c.code === dashboardState.SelectedCountry
    );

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
        const option = document.createElement("option");
        option.value = country.name;
        option.textContent = country.name;
        selectEl.appendChild(option);
    });

    //if the country is pre selected in page 1 globe keep it selected
    if(dashboardState.selectedCountry){
        setSelectedCountry(dashboardState.selectedCountry, {syncUrl:false});
    }else if (dashboardState.countries.length > 0){
        setSelectedCountry(dashboardState.countries[0].name,{syncUrl: false});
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
document.addEventListener("DOMContentLoaded",() =>{
    initTabSwitching();
    initCountrySelection();
});
window.InteliigenceDashboard ={
    state:dashboardState,
    setActiveTab,
    setSelectedCountry,
    setReportingPeriod,
    populatedCountryDropdown
};