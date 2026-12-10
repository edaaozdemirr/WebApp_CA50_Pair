const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

function getCollection(name) {
  return mongoose.models[name]
    ? mongoose.models[name].collection
    : mongoose.connection.db.collection(name);
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET /api/analytics/country?country=Sudan&period=12m
router.get("/country", async (req, res) => {
  try {
    const countryParam = (req.query.country || "").trim();
    const period = (req.query.period || "12m").trim();

    if (!countryParam) {
      return res.status(400).json({ error: "country query parameter is required" });
    }

    // 1. Look up the country document
    const countryDoc = await getCollection("countries").findOne({
      $or: [
        { countryName: countryParam },
        { countryCode: countryParam },
        { name: countryParam }
      ]
    });

    const countryName = countryDoc?.countryName || countryDoc?.name || countryParam;
    const countryCode = countryDoc?.countryCode || countryDoc?.code || "";

    // Filter for incidents & humanitarian collections
    const countryFilter = {
      $or: [
        { countryName },
        { country: countryName },
        { ref_area_adm0_label: countryName },
        ...(countryCode
          ? [
              { countryCode },
              { iso3: countryCode },
              { ref_area_adm0: countryCode }
            ]
          : [])
      ]
    };

    // Filter specifically for UCDP conflicts (matches territory_name or location)
    const escapedName = escapeRegex(countryName);
    const nameRegex = new RegExp(`(^|[,\\s(])${escapedName}($|[,\\s)])`, "i");
    const conflictFilter = {
      $or: [
        { territory_name: nameRegex },
        { location: nameRegex }
      ]
    };

    // 2. Query conflicts, incidents, and humanitarian collections in parallel
    const conflictsCol = getCollection("conflicts");
    const incidentsCol = getCollection("incidents");
    const humanitarianCol = getCollection("humanitarian");

    const [conflictDocs, incidents, latestHumDoc] = await Promise.all([
      conflictsCol.find(conflictFilter).toArray().catch(() => []),
      incidentsCol.find(countryFilter).toArray().catch(() => []),
      humanitarianCol
        .findOne(countryFilter, { sort: { time_period: -1 } })
        .catch(() => null)
    ]);

    // Deduplicate UCDP conflict-year rows by conflict_id
    const uniqueConflictIds = new Set(
      conflictDocs.map((doc) => doc.conflict_id ?? String(doc._id))
    );
    const activeConflicts = uniqueConflictIds.size;

    // 3. Aggregate UNHCR humanitarian numbers for the latest time_period
    let internallyDisplaced = 0;
    let refugees = 0;
    let peopleInNeed = 0;
    let regionFromHum = latestHumDoc?.ref_area_region_unhcr_label || "";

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

    // 4. Build monthlyTrend and categories from incidents
    const monthCounts = new Map();
    const categoryCounts = new Map();

    for (const inc of incidents) {
      const rawCat =
        inc.event_type ||
        inc.category ||
        inc.sub_event_type ||
        "Uncategorized";
      categoryCounts.set(rawCat, (categoryCounts.get(rawCat) || 0) + 1);

      const rawDate = inc.event_date || inc.date || inc.time_period || "";
      const parsedDate = new Date(rawDate);
      let monthKey = "";

      if (!Number.isNaN(parsedDate.getTime()) && rawDate) {
        monthKey = parsedDate.toISOString().slice(0, 7);
      } else if (typeof rawDate === "string" && /^\d{4}-\d{2}/.test(rawDate)) {
        monthKey = rawDate.slice(0, 7);
      }

      if (monthKey) {
        monthCounts.set(monthKey, (monthCounts.get(monthKey) || 0) + 1);
      }
    }

    const monthlyTrend = Array.from(monthCounts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, count]) => ({ month, count }));

    const categories = Array.from(categoryCounts.entries())
      .sort(([, a], [, b]) => b - a)
      .map(([category, count]) => ({ category, count }));

    return res.json({
      period,
      country: {
        name: countryName,
        code: countryCode,
        region: countryDoc?.region || regionFromHum || "",
        conflictStatus:
          countryDoc?.conflictStatus ||
          (activeConflicts > 0 ? "Active / Historical Conflict" : "No Recorded Conflicts")
      },
      kpis: {
        activeConflicts,
        recordedIncidents: incidents.length,
        peopleDisplaced: internallyDisplaced + refugees,
        peopleInNeed
      },
      monthlyTrend,
      categories,
      humanitarian: {
        internallyDisplaced,
        refugees,
        peopleInNeed,
        asOf: latestHumDoc?.time_period || null
      }
    });
  } catch (err) {
    console.error("Error fetching country analytics:", err);
    return res.status(500).json({ error: "Failed to retrieve country analytics" });
  }
});

module.exports = router;