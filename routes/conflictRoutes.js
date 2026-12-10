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

const UCDP_VIOLENCE_LABELS = {
  1: "State-based conflict",
  2: "Non-state conflict",
  3: "One-sided violence"
};

const CATEGORY_TO_UCDP_CODES = {
  "State-based conflict": [1],
  "Non-state conflict": [2],
  "One-sided violence": [3],
  "Battles": [1],
  "Violence against civilians": [3]
};

// GET /api/incidents?q=&region=&country=&category=&from=&to=
router.get("/", async (req, res) => {
  try {
    const q = (req.query.q || "").trim();
    const region = (req.query.region || "").trim();
    const country = (req.query.country || "").trim();
    const category = (req.query.category || "").trim();
    const from = (req.query.from || "").trim();
    const to = (req.query.to || "").trim();

    const conditions = [];

    if (region) {
      conditions.push({ region: new RegExp(`^${escapeRegex(region)}$`, "i") });
    }

    if (country) {
      conditions.push({ country: new RegExp(`^${escapeRegex(country)}$`, "i") });
    }

    if (category && CATEGORY_TO_UCDP_CODES[category]) {
      conditions.push({
        type_of_violence: { $in: CATEGORY_TO_UCDP_CODES[category] }
      });
    }

    if (from || to) {
      const dateQuery = {};
      if (from) dateQuery.$gte = `${from} 00:00:00.000`;
      if (to) dateQuery.$lte = `${to} 23:59:59.999`;
      conditions.push({ date_start: dateQuery });
    }

    if (q) {
      const keywordRegex = new RegExp(escapeRegex(q), "i");
      conditions.push({
        $or: [
          { where_coordinates: keywordRegex },
          { where_description: keywordRegex },
          { adm_1: keywordRegex },
          { conflict_name: keywordRegex },
          { dyad_name: keywordRegex },
          { side_a: keywordRegex },
          { side_b: keywordRegex },
          { source_article: keywordRegex }
        ]
      });
    }

    const filter = conditions.length > 0 ? { $and: conditions } : {};
    const incidentsCol = getCollection("incidents");

    const docs = await incidentsCol
      .find(filter, {
        projection: {
          id: 1,
          relid: 1,
          date_start: 1,
          country: 1,
          region: 1,
          adm_1: 1,
          where_coordinates: 1,
          where_description: 1,
          type_of_violence: 1,
          conflict_name: 1,
          dyad_name: 1,
          side_a: 1,
          side_b: 1,
          source_article: 1,
          best: 1,
          deaths_civilians: 1,
          latitude: 1,
          longitude: 1
        }
      })
      .sort({ date_start: -1 })
      .limit(200)
      .toArray();

    const events = docs.map((doc) => {
      const code = Number(doc.type_of_violence);
      const eventType =
        UCDP_VIOLENCE_LABELS[code] ||
        (doc.type_of_violence != null ? `Type ${doc.type_of_violence}` : "Uncategorized");

      const rawDate = String(doc.date_start || "");
      const formattedDate = rawDate ? rawDate.slice(0, 10) : "-";

      const location =
        doc.where_coordinates ||
        doc.adm_1 ||
        doc.where_description ||
        "-";

      const description =
        doc.source_article ||
        doc.where_description ||
        doc.dyad_name ||
        doc.conflict_name ||
        "No description available.";

      return {
        id: String(doc._id),
        relid: doc.relid || "",
        date: formattedDate,
        country: doc.country || "-",
        region: doc.region || "-",
        location,
        eventType,
        description,
        fatalities: Number(doc.best ?? 0),
        civilianDeaths: Number(doc.deaths_civilians ?? 0),
        source: doc.conflict_name || doc.dyad_name || "UCDP GED",
        dyadName: doc.dyad_name || "",
        coordinates:
          doc.latitude != null && doc.longitude != null
            ? `${doc.latitude}, ${doc.longitude}`
            : ""
      };
    });

    return res.json({ count: events.length, events });
  } catch (err) {
    console.error("Error fetching filtered incidents:", err);
    return res.status(500).json({ error: "Failed to retrieve incident records" });
  }
});

module.exports = router;