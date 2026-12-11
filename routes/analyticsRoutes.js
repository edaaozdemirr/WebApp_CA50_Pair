//express routes - The backend engine tat connects the conflct, incdent 
//and humanitarian data from the MongoDB to the dashboard
const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

//retrive a MongoDB collection safely
function getCollection(name) {
  return mongoose.models[name]
    ? mongoose.models[name].collection
    : mongoose.connection.db.collection(name); //fallback to the native driver
}

//fix country names so special characters such as - /[.*+?^${}()|[\]\\]/ do not break the query
function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

//The databae contain UCDP event codes
//They are mapped into labels for the violence type chart
const UCDP_VIOLENCE_LABELS = {
  1: "State-based conflict",
  2: "Non-state conflict",
  3: "One-sided violence"
};

//function to calculate the start date 
function getPeriodCutoff(latestDateStr, period) {
  //anchor to the most recent recorded incident
  //so the data still remain meaningful and not empty charts
  if (!latestDateStr || period === "all") return null;

  const anchor = new Date(latestDateStr);
  if (Number.isNaN(anchor.getTime())) return null;
  //define the drpdown cutoffs
  const monthsBack =
    period === "3m" ? 3 :
    period === "6m" ? 6 :
    period === "1y" || period === "12m" ? 12 :
    null;

  if (!monthsBack) return null;

  const cutoff = new Date(anchor);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - monthsBack);
  return cutoff;
}

// GET /api/analytics
router.get("/country", async (req, res) => {
  try {
    const countryParam = (req.query.country || "").trim();
    const period = (req.query.period || "12m").trim();

    //reject any missing or blank country parameter with a 400 request
    if (!countryParam) {
      return res.status(400).json({ error: "country query parameter is required" });
    }

    const escapedParam = escapeRegex(countryParam);
    const paramRegex = new RegExp(`^${escapedParam}$`, "i");

    // 1. Look up the country document
    const countryDoc = await getCollection("countries").findOne({
      //build a unified query for every collection countryNames to match
      $or: [
        { countryName: paramRegex },
        { countryCode: paramRegex },
        { name: paramRegex }
      ]
    });

    const countryName = countryDoc?.countryName || countryDoc?.name || countryParam;
    const countryCode = countryDoc?.countryCode || countryDoc?.code || "";

    // Filter object for UCDP GED incidents & UNHCR humanitarian records
    const countryFilter = {
      //MongoDB operator - A document is a match if any condition inside the array is true
      $or: [
        //match the left to the right
        { country: countryName },
        { countryName },
        { ref_area_adm0_label: countryName },
        //add ISO country codee checks (only if data avilable)
        ...(countryCode
          ? [
              { countryCode },
              { iso3: countryCode },
              { ref_area_adm0: countryCode }
            ]
          : [])//empty array is countryCode is empty
      ]
    };//important because the collections store data in different formats. This guarantee ever matching record is found

    // Filter for UCDP Armed Conflicts (matches territory_name or location)
    const escapedName = escapeRegex(countryName); //special characters in country names --- treated as plain text
    const nameRegex = new RegExp(`(^|[,\\s(])${escapedName}($|[,\\s)])`, "i");
    const conflictFilter = {
      $or: [
        { territory_name: nameRegex },
        { location: nameRegex }
      ]
    };

    const conflictsCol = getCollection("conflicts");
    const incidentsCol = getCollection("incidents");
    const humanitarianCol = getCollection("humanitarianIndicators");

    // RUn all 3 MongoDB queries simultaneously with 'promise.all' 
    //reduce reponse time.
    const [conflictDocs, allIncidents, latestHumList] = await Promise.all([
      conflictsCol
        .find(conflictFilter, { projection: { conflict_id: 1 } })
        .toArray()
        .catch(() => []),
      incidentsCol
        .find(countryFilter, {
          //The database only send the 3 fields needed not the whole fields of data.
          projection: { date_start: 1, type_of_violence: 1, region: 1 }
        })
        .toArray()
        .catch(() => []),
      humanitarianCol
        .find(countryFilter, {
          projection: { time_period: 1, ref_area_region_unhcr_label: 1 }
        })
        .sort({ time_period: -1 })
        .limit(1)
        .toArray()
        //each query has catch
        // To ensure if a collection is missing the rest of the dashboard load regardless
        .catch(() => [])
    ]);
    const latestHumDoc = latestHumList[0] || null;

    // Deduplicate UCDP conflict-year rows by conflict_id
    const uniqueConflictIds = new Set(
      conflictDocs.map((doc) => doc.conflict_id ?? String(doc._id))
    );
    const activeConflicts = uniqueConflictIds.size;

    // 3. Apply reporting period window anchored to the country's latest incident date
    let latestIncidentDate = "";
    let latestIncidentMs = -Infinity;
    let regionFromInc = "";

    for (const inc of allIncidents) {
      if (!regionFromInc && inc.region) regionFromInc = inc.region;
      const d = String(inc.date_start || "");
      const parsedMs = d ? new Date(d).getTime() : NaN;
      if (d && Number.isFinite(parsedMs) && parsedMs > latestIncidentMs) {
        latestIncidentMs = parsedMs;
        latestIncidentDate = d;
      }
    }

    const cutoffDate = getPeriodCutoff(latestIncidentDate, period);
    const filteredIncidents = cutoffDate
      ? allIncidents.filter((inc) => {
          const d = new Date(inc.date_start);
          return !Number.isNaN(d.getTime()) && d >= cutoffDate;
        })
      : allIncidents;

    // 4. Build monthlyTrend (from date_start) & categories (from type_of_violence)
    const monthCounts = new Map();
    const categoryCounts = new Map();

    for (const inc of filteredIncidents) {
      const code = Number(inc.type_of_violence);
      const catLabel =
        UCDP_VIOLENCE_LABELS[code] ||
        (inc.type_of_violence != null ? `Type ${inc.type_of_violence}` : "Uncategorized");
      categoryCounts.set(catLabel, (categoryCounts.get(catLabel) || 0) + 1);

      const rawDate = String(inc.date_start || "");
      if (/^\d{4}-\d{2}/.test(rawDate)) {
        const monthKey = rawDate.slice(0, 7); // "YYYY-MM"
        monthCounts.set(monthKey, (monthCounts.get(monthKey) || 0) + 1);
      }
    }

    const monthlyTrend = Array.from(monthCounts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, count]) => ({ month, count }));

    const categories = Array.from(categoryCounts.entries())
      .sort(([, a], [, b]) => b - a)
      .map(([category, count]) => ({ category, count }));

    // 5. Aggregate UNHCR humanitarian numbers for the latest time_period
    let internallyDisplaced = 0;
    let refugees = 0;
    let peopleInNeed = 0;
    const regionFromHum = latestHumDoc?.ref_area_region_unhcr_label || "";

    if (latestHumDoc?.time_period) {
      const humRows = await humanitarianCol
        .find({
          $and: [
            countryFilter,
            { time_period: latestHumDoc.time_period }
          ]
        })
        .toArray();

      for (const row of humRows) {
        const value = Number(row.obs_value || 0);
        if (!Number.isFinite(value)) continue;

        const popType = String(row.pop_type || "").toUpperCase();

        if (popType.startsWith("IDP")) {
          internallyDisplaced += value;
        } else if (popType.startsWith("REF") || popType.startsWith("ASY")) {
          refugees += value;
        }

        peopleInNeed += value;
      }
    }

    return res.json({
      period,
      country: {
        name: countryName,
        code: countryCode,
        region: countryDoc?.region || regionFromHum || regionFromInc || "",
        conflictStatus:
          countryDoc?.conflictStatus ||
          (activeConflicts > 0 ? "Active / Historical Conflict" : "No Recorded Conflicts")
      },
      kpis: {
        activeConflicts,
        recordedIncidents: filteredIncidents.length,
        peopleDisplaced: internallyDisplaced + refugees,
        peopleInNeed
      },
      monthlyTrend,
      categories
    });
  } catch (err) {
    console.error("Error fetching country analytics:", err);
    return res.status(500).json({ error: "Failed to retrieve country analytics" });
  }
});

module.exports = router;