const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

function getCollection(name) {
  return mongoose.models[name]
    ? mongoose.models[name].collection
    : mongoose.connection.db.collection(name);
}

// GET /api/overview/global
router.get("/", async (req, res) => {
  try {
    const conflictsCol = getCollection("conflicts");
    const incidentsCol = getCollection("incidents");
    const humanitarianCol = getCollection("humanitarianIncidents");

    const [
      uniqueConflictIds,
      incidentSummary,
      regionRows,
      topCountryRows,
      monthlyRows,
      latestHumPeriodDoc
    ] = await Promise.all([
      conflictsCol.distinct("conflict_id").catch(() => []),
      incidentsCol
        .aggregate([
          {
            $group: {
              _id: null,
              totalIncidents: { $sum: 1 },
              totalFatalities: { $sum: { $ifNull: ["$best", 0] } },
              affectedCountries: { $addToSet: "$country" }
            }
          }
        ])
        .toArray()
        .catch(() => []),
      incidentsCol
        .aggregate([
          { $match: { region: { $nin: [null, ""] } } },
          {
            $group: {
              _id: "$region",
              incidents: { $sum: 1 },
              fatalities: { $sum: { $ifNull: ["$best", 0] } }
            }
          },
          { $sort: { incidents: -1 } }
        ])
        .toArray()
        .catch(() => []),
      incidentsCol
        .aggregate([
          { $match: { country: { $nin: [null, ""] } } },
          {
            $group: {
              _id: "$country",
              region: { $first: "$region" },
              incidents: { $sum: 1 },
              fatalities: { $sum: { $ifNull: ["$best", 0] } }
            }
          },
          { $sort: { incidents: -1 } },
          { $limit: 10 }
        ])
        .toArray()
        .catch(() => []),
      incidentsCol
        .aggregate([
          { $match: { date_start: { $regex: /^\d{4}-\d{2}/ } } },
          {
            $group: {
              _id: { $substrBytes: ["$date_start", 0, 7] },
              count: { $sum: 1 }
            }
          },
          { $sort: { _id: -1 } },
          { $limit: 24 },
          { $sort: { _id: 1 } }
        ])
        .toArray()
        .catch(() => []),
      humanitarianCol
        .find({}, { projection: { time_period: 1 } })
        .sort({ time_period: -1 })
        .limit(1)
        .toArray()
        .catch(() => [])
    ]);

    let globalDisplaced = 0;
    let globalPeopleInNeed = 0;
    const latestPeriod = latestHumPeriodDoc[0]?.time_period || null;

    if (latestPeriod) {
      const humSummary = await humanitarianCol
        .aggregate([
          { $match: { time_period: latestPeriod } },
          {
            $group: {
              _id: { $toUpper: { $ifNull: ["$pop_type", ""] } },
              total: { $sum: { $toDouble: { $ifNull: ["$obs_value", 0] } } }
            }
          }
        ])
        .toArray()
        .catch(() => []);

      for (const row of humSummary) {
        const popType = row._id || "";
        const val = Number(row.total || 0);
        if (!Number.isFinite(val)) continue;

        if (
          popType.startsWith("IDP") ||
          popType.startsWith("REF") ||
          popType.startsWith("ASY")
        ) {
          globalDisplaced += val;
        }
        globalPeopleInNeed += val;
      }
    }

    const summary = incidentSummary[0] || {};
    const affectedCountriesCount = Array.isArray(summary.affectedCountries)
      ? summary.affectedCountries.filter(Boolean).length
      : 0;

    return res.json({
      kpis: {
        activeConflicts: uniqueConflictIds.length,
        recordedIncidents: Number(summary.totalIncidents || 0),
        totalFatalities: Number(summary.totalFatalities || 0),
        affectedCountries: affectedCountriesCount,
        peopleDisplaced: globalDisplaced,
        peopleInNeed: globalPeopleInNeed
      },
      asOf: latestPeriod,
      monthlyTrend: monthlyRows.map((r) => ({ month: r._id, count: r.count })),
      byRegion: regionRows.map((r) => ({
        region: r._id,
        incidents: r.incidents,
        fatalities: r.fatalities
      })),
      topCountries: topCountryRows.map((r) => ({
        country: r._id,
        region: r.region || "-",
        incidents: r.incidents,
        fatalities: r.fatalities
      }))
    });
  } catch (err) {
    console.error("Error fetching global analytics:", err);
    return res.status(500).json({ error: "Failed to retrieve global statistics" });
  }
});

module.exports = router;