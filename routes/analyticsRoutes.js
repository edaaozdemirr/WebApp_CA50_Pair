const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

function getCollection(name) {
  return mongoose.models[name]
    ? mongoose.models[name].collection
    : mongoose.connection.db.collection(name);
}

function getStartDate(period) {
  const monthsMap = { "3m": 3, "6m": 6, "12m": 12, "1y": 12 };
  const months = monthsMap[period];
  if (!months) return null;

  const date = new Date();
  date.setMonth(date.getMonth() - months);
  return date;
}

// GET /api/analytics/country?country=Ukraine&period=12m
router.get("/country", async (req, res) => {
  try {
    const { country, period = "12m" } = req.query;
    if (!country) {
      return res.status(400).json({ error: "Country parameter is required" });
    }

    const startDate = getStartDate(period);
    const incidentMatch = { country };
    if (startDate) {
      incidentMatch.date = { $gte: startDate };
    }

    const [
      countryDoc,
      activeConflicts,
      recordedIncidents,
      monthlyTrend,
      categories,
      humanitarianDoc
    ] = await Promise.all([
      getCollection("countries").findOne({ name: country }),
      getCollection("conflicts").countDocuments({
        country,
        status: { $regex: /^active$/i }
      }),
      getCollection("incidents").countDocuments(incidentMatch),
      // Monthly incident totals for line chart
      getCollection("incidents")
        .aggregate([
          { $match: incidentMatch },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$date" } },
              count: { $sum: 1 }
            }
          },
          { $sort: { _id: 1 } }
        ])
        .toArray(),
      // Incident counts by violence category for horizontal bar chart
      getCollection("incidents")
        .aggregate([
          { $match: incidentMatch },
          { $group: { _id: "$category", count: { $sum: 1 } } },
          { $sort: { count: -1 } }
        ])
        .toArray(),
      // Latest humanitarian statistics
      getCollection("humanitarianIndicators")
        .find({ country })
        .sort({ year: -1, updatedAt: -1 })
        .limit(1)
        .next()
    ]);

    const internallyDisplaced = humanitarianDoc?.internallyDisplaced ?? 0;
    const refugees = humanitarianDoc?.refugees ?? 0;
    const peopleInNeed = humanitarianDoc?.peopleInNeed ?? 0;

    res.json({
      country: countryDoc || { name: country },
      kpis: {
        activeConflicts,
        recordedIncidents,
        peopleDisplaced: internallyDisplaced + refugees,
        peopleInNeed
      },
      monthlyTrend,
      categories,
      humanitarian: {
        internallyDisplaced,
        refugees,
        peopleInNeed
      }
    });
  } catch (err) {
    console.error("Error in /api/analytics/country:", err);
    res.status(500).json({ error: "Failed to load country intelligence" });
  }
});

// GET /api/analytics/overview
router.get("/overview", async (req, res) => {
  try {
    const [
      activeConflicts,
      recordedIncidents,
      humanitarianTotals,
      globalTrend,
      regionalComparison
    ] = await Promise.all([
      getCollection("conflicts").countDocuments({ status: { $regex: /^active$/i } }),
      getCollection("incidents").countDocuments({}),
      // Sum humanitarian metrics across all countries
      getCollection("humanitarianIndicators")
        .aggregate([
          {
            $group: {
              _id: null,
              totalIDP: { $sum: "$internallyDisplaced" },
              totalRefugees: { $sum: "$refugees" },
              totalNeed: { $sum: "$peopleInNeed" }
            }
          }
        ])
        .toArray(),
      // Worldwide monthly incident trend
      getCollection("incidents")
        .aggregate([
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$date" } },
              count: { $sum: 1 }
            }
          },
          { $sort: { _id: 1 } }
        ])
        .toArray(),
      // Incident counts grouped by region
      getCollection("incidents")
        .aggregate([
          { $group: { _id: "$region", count: { $sum: 1 } } },
          { $sort: { count: -1 } }
        ])
        .toArray()
    ]);

    const hum = humanitarianTotals[0] || { totalIDP: 0, totalRefugees: 0, totalNeed: 0 };

    res.json({
      kpis: {
        activeConflicts,
        recordedIncidents,
        peopleDisplaced: hum.totalIDP + hum.totalRefugees,
        peopleInNeed: hum.totalNeed
      },
      globalTrend,
      regionalComparison
    });
  } catch (err) {
    console.error("Error in /api/analytics/overview:", err);
    res.status(500).json({ error: "Failed to load global overview" });
  }
});

module.exports = router;