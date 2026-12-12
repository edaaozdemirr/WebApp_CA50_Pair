/* === SHARED RESOURCES OF THE DASHBOARD ===*/

//Resources : 
//charts: https://stackoverflow.com/questions/32092676/using-chart-js-inside-node-js
//        https://www.chartjs.org/docs/latest/getting-started/using-from-node-js.html
//Tabs: https://www.w3schools.com/howto/howto_js_tabs.asp
//Connections: https://www.mongodb.com/company/blog/technical/quick-start-nodejs-mongodb-how-to-get-connected-to-your-database
//Filterng: https://www.geeksforgeeks.org/javascript/how-to-implement-a-filter-for-objects-in-javascript/ 
//          https://www.w3schools.com/howto/howto_js_filter_elements.asp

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
        //filters for elements the 'data-tab' attribute and the role is defined as 'tab'
        document.querySelectorAll('[role="tab"], .tab-btn, [data-tab]')
        //cannot match a button to a tab panel
        ).filter((el)=> el.dataset.tab); //finds elements that look like tabs and filter
}
//finds the panel name for each of the tabs
function getTabPanel(tabName){
    return(
        document.getElementById(`${tabName}-panel`)
    );
}
//returns the dropdown element for selecting a country
function getCountrySelect(){
    return document.getElementById("country-select");
}
//return the dropdown element for selecting a timeperiod of which the data is displayed
function getPeriodSelect(){
    return document.getElementById("country-period-select");
}

//Function to display the KPI country dropdowns
function getCountryKpiElements(){
    //collects the references to the four KPI display cards 
    return{
        activeConflicts:
            document.getElementById("kpi-active-conflicts"),
        recordedIncidents:
            document.getElementById("kpi-recorded-incidents"),
        peopleDisplaced:
            document.getElementById("kpi-people-displaced"),
        peopleInNeed:
        document.getElementById("kpi-people-in-need")
    };
}
// === TAB SWITCHING === 
function setActiveTab(tabName, {syncUrl = true} = {}){
    //validates the tab names in html 
    const validTabs = ["country", "global", "events"];
    const targetTab = validTabs.includes(tabName) ? tabName: "country"; //the default is set to country tab
    dashboardState.activeTab = targetTab; 

    //updates the tab buttons
    getTabButtons().forEach((btn) => {
        const isSelected = btn.dataset.tab === targetTab;
        btn.classList.toggle("active", isSelected); //adds the active class to the chosen tab 
        btn.setAttribute("aria-selected", String(isSelected)); //sets true on ative tabs
        //useful for screen readers??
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
//each tab is attached with 'click' listeners 
function initTabSwitching(){
    getTabButtons().forEach((btn) =>{
        btn.addEventListener("click", () =>{
            setActiveTab(btn.dataset.tab); // calls when clicked
        });
    });

    setActiveTab(dashboardState.activeTab, {syncUrl: false}); //initial tab is activate without syncing URL
}

// === SELECTING COUNTRIES AND SYNCING THE METADATA ===
function renderCountryMetaData(countryObj){
    //defines and takes the elements to update the country header (meta data of countries)
    const flagEl = document.getElementById("country-flag")
    const nameEl = document.getElementById("country-name")
    const regionEl = document.getElementById("country-region")
    const statusEl = document.getElementById("country-status")

    if(!countryObj){
        //if no match is found for the variables resetted into placeholders
        if(regionEl) regionEl.textContent = "Region: -";
        return;
    }
    if(regionEl){
        regionEl.textContent = countryObj.region
        ? `Region: ${countryObj.region}`
        :"Region: -";
    }
}
//updates the country selected from the dropdown
function setSelectedCountry(countryValue, {syncUrl = true}={}){
    dashboardState.selectedCountry = countryValue || "";

    const selectEl = getCountrySelect();
    if(selectEl && selectEl.value !== dashboardState.selectedCountry){
        selectEl.value = dashboardState.selectedCountry;
    }
    //find the matching country using the country name or the code
    const matchedCountry = dashboardState.countries.find((c) =>{
            const cName = c.countryName; //should match field names in database collection
            const cCode = c.countryCode
            return(
                cName === dashboardState.selectedCountry ||
                cCode === dashboardState.selectedCountry
            );
    });
    //call the function to update themeta data of the selected country
    renderCountryMetaData(matchedCountry || null);

    //boardcast that the selected country in the drpdown has changed
    document.dispatchEvent(
        //listen to this and initDataSync() call fetchCountryIntelligence loads the new stats for  the new selection
        new CustomEvent("dashboard:countryChange",{
            detail:{
                country:dashboardState.selectedCountry,
                period:dashboardState.reportingPeriod,
                state:dashboardState
            }
        })
    );
}
//update the time period of data displayed
function setReportingPeriod(periodValue){
    dashboardState.reportingPeriod = periodValue || "3m"; //default is set to th epast 3 months

    const periodEl = getPeriodSelect();
    if(periodEl && periodEl.value !== dashboardState.reportingPeriod){
        periodEl.value = dashboardState.reportingPeriod;
    }
     //any listener hears changing of the period and refreshes the dashboard to suite the new data.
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

//important to get countries from database
function populatedCountryDropdown(countriesList){
    dashboardState.countries = Array.isArray(countriesList)? countriesList:[];
    const selectEl = getCountrySelect();
    if(!selectEl)return;

    selectEl.innerHTML = "";

    //creates a new <option> HTML element in memory
    const placeholder = document.createElement("option");
    //initialized as an epty string
    placeholder.value = "";
    //placeholder if data from collection is not read
    placeholder.textContent = "Select a country";

    //adds the <option> placeholder into the <select> dropdown
    selectEl.appendChild(placeholder);
    //clears and repopulate the country dropdown

    //loop thru every country object in dashboardState.countries 
    dashboardState.countries.forEach((country) =>{
        const label = country.countryName
        if(!label) return
        const option = document.createElement("option");
        option.value = label
        option.textContent = label
        selectEl.appendChild(option);
    });
    if (typeof populateEventsCountryDropdown === "function") {
        populateEventsCountryDropdown(dashboardState.countries);
    }

    
}
//reads the initial parameters on load and sets the layout (tabs, dropdown)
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
    //doesn't switch countries or time period without this
    //change lsteners attached to both the drpdowns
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
    const num = Number(value); //vale is converted to a number
    return Number.isFinite(num) ? num.toLocaleString(): "-"; //return a blank if t is finite number 

}
//the repective DOM elements (my kpi cards) get formatted number information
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
//calls the api and countries data
async function fetchCountriesList(){
    try{
        //calls the api fetch
        //send a http request to the backend server
        //wait for the respone headers (res)
        const res = await fetch("/api/countries");
        if(!res.ok){
            throw new Error(`HTTP ${res.status} loading /api/countries`);
        }
        const data = await res.json(); //parse it as a json
        populatedCountryDropdown(data); //the formatted data is passed on to the function
    }catch(err){ //run without data
        console.error("Failed to fetch countries:", err);
        populatedCountryDropdown([]); //if there are errors passes empty [] so the initialisation is still done safely.
    }
}
async function fetchCountryIntelligence(country, period) {
    //if a country is nt selected the cards are resseted into '-' and both charts are empty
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
    //error handling so network or parsing errors don't make the app crash
    try {
        const params = new URLSearchParams({
            country, //set defaults and falling backs
            period: period || dashboardState.reportingPeriod || "3m"
        });
        
        //sets the GET request to the routes and wait 
        const res = await fetch(`/api/analytics/country?${params.toString()}`);
        if (!res.ok) { //check whether http code is in the succes range (200-299)
            throw new Error(`HTTP ${res.status} loading /api/analytics/country`);
        }//404 or 500 throws an error
        const payload = await res.json(); //The JSON response is turned into a JS object (payload)

        if (payload.country) {
            renderCountryMetaData(payload.country); //Updates the country region if API returns a country
        }
        renderCountryKpis(payload.kpis || {}); //update the cards which gives the overview
        renderCountryCharts(payload.monthlyTrend || [], payload.categories || []); //redraws the line and bar charts (default to empty arrays [] for error handling)
    } catch (err) {
        //log the error into console for debugging
        console.error("Failed to fetch country analytics", err);
        renderCountryCharts([], []); //the charts are reset so any misleading data isn't displayed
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