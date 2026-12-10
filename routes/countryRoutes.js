const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

function getCollection(name) {
    return mongoose.models[name]
        ? mongoose.models[name].collection
        : mongoose.connection.db.collection(name);
}

// GET /api/countries
router.get("/", async (req, res) => {
    try {
        const countries = await getCollection("countries")
            .find({})
            .sort({ name: 1 })
            .toArray();
        res.json(countries);
    } catch (err) {
        console.error("Error fetching countries:", err);
        res.status(500).json({ error: "Failed to retrieve countries" });
    }
});

module.exports = router;