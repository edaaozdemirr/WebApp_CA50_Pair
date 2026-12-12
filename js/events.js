// === EVENTS & RECORDS TAB  ===
let currentEventsList = [];

//store latest array of incident taken from the backend
function populateEventsCountryDropdown(countriesList = []) {
    const filterCountryEl = document.getElementById("filter-country"); //clear and add the default message
    if (!filterCountryEl) return;
//tab kws whether data is already loaded
    filterCountryEl.innerHTML = '<option value="">All countries</option>';
    //appends the countries passed in from dashboard.js
    countriesList.forEach((country) => {
        const label = country.countryName || country.name;
        if (!label) return;
        const option = document.createElement("option");
        option.value = label;
        option.textContent = label;
        filterCountryEl.appendChild(option);
    });
}

function showIncidentDetails(eventItem) {
    const placeholderEl = document.getElementById("detail-placeholder"); //The placeholder to be shown when n record is selected
    const contentEl = document.getElementById("detail-content"); //The details are displayed when a row is clicked
    if (!contentEl) return;

    //Lgic to display the info or display placeholder
    if (!eventItem) {
        if (placeholderEl) placeholderEl.hidden = false;
        contentEl.hidden = true;
        return;
    }

    if (placeholderEl) placeholderEl.hidden = true;
    contentEl.hidden = false;

    const setDetail = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = value ?? "—";
    };

    //Formats used for appending co-ordinates.
    const locationText = eventItem.coordinates
        ? `${eventItem.location} (${eventItem.country}) [${eventItem.coordinates}]`
        : `${eventItem.location} (${eventItem.country})`;

    const sourceText = eventItem.dyadName
        ? `${eventItem.source} — ${eventItem.dyadName}`
        : eventItem.source;
    
    //
    setDetail("detail-date", eventItem.date);
    setDetail("detail-location", locationText);
    setDetail("detail-category", eventItem.eventType);
    setDetail("detail-fatalities", Number(eventItem.fatalities || 0).toLocaleString());
    setDetail("detail-source", sourceText);
    setDetail("detail-description", eventItem.description);
}


function renderEventsTable(events = []) {
    const tbody = document.getElementById("incidents-tbody");
    if (!tbody) return;

    currentEventsList = events;
    tbody.innerHTML = "";

    //render a 7- column row
    if (events.length === 0) {
        const emptyRow = document.createElement("tr");
        const emptyCell = document.createElement("td");
        emptyCell.colSpan = 7;
        emptyCell.className = "empty-state";
        emptyCell.textContent = "No incident records match the current filters."; //error msg display if no row is selected
        emptyRow.appendChild(emptyCell);
        tbody.appendChild(emptyRow); //resets the detail panel
        showIncidentDetails(null);
        return;
    }
    //a focusable table row for each incident is created
    events.forEach((item) => {
        const tr = document.createElement("tr");
        tr.tabIndex = 0;
        tr.style.cursor = "pointer";

        const shortDesc =
            item.description.length > 75 //the info is capped at 75 characters. For easy reading and layout
                ? `${item.description.slice(0, 72)}...`
                : item.description;

        const cells = [
            item.date,
            item.country,
            item.location,
            item.eventType,
            shortDesc,
            Number(item.fatalities || 0).toLocaleString(), //formatted 
            item.source
        ];

        cells.forEach((text) => {
            const td = document.createElement("td");
            td.textContent = text;
            tr.appendChild(td);
        });

        const selectRow = () => {
            tbody.querySelectorAll("tr.selected").forEach((r) => r.classList.remove("selected"));
            tr.classList.add("selected");
            showIncidentDetails(item); //calls the function when event listeners are triggered
        };

        //event listeners attached when mouse is clickd or enter button pushed.
        tr.addEventListener("click", selectRow);
        tr.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                selectRow();
            }
        });

        tbody.appendChild(tr);
    });
}

async function fetchEventsRecords() {
    const tbody = document.getElementById("incidents-tbody");
    if (tbody) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Loading records...</td></tr>'; //temp placehlder while the request is still running
    }

    try {
        const filters = dashboardState.eventeFilters; //reads the active filter value from the filter form
        const params = new URLSearchParams(); //build a query string to fetch that specific information

        if (filters.q) params.set("q", filters.q);
        if (filters.region) params.set("region", filters.region);
        if (filters.country) params.set("country", filters.country);
        if (filters.category) params.set("category", filters.category);
        if (filters.from) params.set("from", filters.from);
        if (filters.to) params.set("to", filters.to);

        //call the conflicts route
        const res = await fetch(`/api/conflicts?${params.toString()}`);
        if (!res.ok) {
            throw new Error(`HTTP ${res.status} loading /api/conflicts`);
        }

        //passes the elements into the table
        const payload = await res.json();
        renderEventsTable(payload.events || []);
    } catch (err) { //catches the error and display message
        console.error("Failed to fetch events:", err);
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Error loading incident records.</td></tr>';
        }
    }
}

function initEventsTab() {
    const form = document.getElementById("events-filter-form");
    if (form) {
        form.addEventListener("submit", (e) => {
            e.preventDefault(); //prevent a full page reload
            const formData = new FormData(form);
            //the events are updaated
            dashboardState.eventeFilters = {
                //reads all filter inputs data using FormDatta
                q: (formData.get("q") || "").toString().trim(),
                region: (formData.get("region") || "").toString(),
                country: (formData.get("country") || "").toString(),
                category: (formData.get("category") || "").toString(),
                from: (formData.get("from") || "").toString(),
                to: (formData.get("to") || "").toString()
            };
            fetchEventsRecords(); //call the function
        });
        //event listeners attached to the filters in the form for detecting changes
        form.addEventListener("reset", () => {
            setTimeout(() => {
                dashboardState.eventeFilters = {
                    q: "",
                    region: "",
                    country: "",
                    category: "",
                    from: "",
                    to: ""
                };
                fetchEventsRecords();
            }, 0);
        });
    }

    document.addEventListener("dashboard:tabchange", (e) => {
        if (e.detail?.tab === "events" && currentEventsList.length === 0) {
            fetchEventsRecords();
        }
    });
}

document.addEventListener("DOMContentLoaded", () => {
    initEventsTab();
});