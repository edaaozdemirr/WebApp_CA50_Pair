const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

function getCollection(name) {
  return mongoose.models[name]
    ? mongoose.models[name].collection
    : mongoose.connection.db.collection(name);
}

// GET /api/incidents?country=&region=&category=&q=&from=&to=
router.get("/", async (req, res) => {
  try {
    const { country, region, category, q, from, to } = req.query;
    const filter = {};

    if (country) filter.country = country;
    if (region) filter.region = region;
    if (category) filter.category = category;

    if (from || to) {
      filter.date = {};
      if (from) filter.date.$gte = new Date(from);
      if (to) filter.date.$lte = new Date(to);
    }

    if (q) {
      filter.$or = [
        { location: { $regex: q, $options: "i" } },
        { description: { $regex: q, $options: "i" } }
      ];
    }

    const incidents = await getCollection("incidents")
      .find(filter)
      .sort({ date: -1 })
      .limit(100)
      .toArray();

    res.json(incidents);
  } catch (err) {
    console.error("Error fetching incidents:", err);
    res.status(500).json({ error: "Failed to retrieve incident records" });
  }
});

module.exports = router;