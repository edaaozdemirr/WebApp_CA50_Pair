const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

function getCollection(name) {
  return mongoose.models[name]
    ? mongoose.models[name].collection
    : mongoose.connection.db.collection(name);
}

// GET /api/analytics/country?country=Costa%20Rica&period=12m
router.get("/country", async (req, res) => {
  try {
    const countryParam = (req.query.country || "").trim();
    const period = (req.query.period || "12m").trim();

    if (!countryParam) {
      return res.status(400).json({ error: "country query parameter is required" });
    }

    // 1. Look up the country document by countryName, countryCode, or name
    const countryDoc = await getCollection("countries").findOne({
      $or: [
        { countryName: countryParam },
        { countryCode: countryParam },
        { name: countryParam }
      ]
    });

    const countryName = countryDoc?.countryName || countryDoc?.name || countryParam;
    const countryCode = countryDoc?.countryCode || countryDoc?.code || "";

    // Shared filter for collections that reference country by name, code, or label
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

    // 2. Query conflicts, incidents/events, and humanitarian collections
    // Update collection names below if yours in Compass differ
    const conflictsCol = getCollection("conflicts");
    const incidentsCol = getCollection("incidents");
    const humanitarianCol = getCollection("humanitarianIndicators");

    const [conflicts, incidents, latestHumDoc] = await Promise.all([
      conflictsCol.find(countryFilter).toArray().catch(() => []),
      incidentsCol.find(countryFilter).toArray().catch(() => []),
      humanitarianCol
        .findOne(countryFilter, { sort: { time_period: -1 } })
        .catch(() => null)
    ]);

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

    const peopleDisplaced = internallyDisplaced + refugees;

    return res.json({
      period,
      country: {
        name: countryName,
        code: countryCode,
        region: countryDoc?.region || regionFromHum || "",
        conflictStatus: countryDoc?.conflictStatus || ""
      },
      kpis: {
        activeConflicts: conflicts.length,
        recordedIncidents: incidents.length,
        peopleDisplaced,
        peopleInNeed
      },
      monthlyTrend: [],
      categories: [],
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