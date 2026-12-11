const express = require("express");
const router = express.Router();

const Country = require("../models/Country");
const Incident = require("../models/Incident");
const HumanitarianIndicator = require("../models/HumanitarianIndicator");

function escapeRegex(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET /api/countries
router.get("/", async (req, res) => {
    try {
        const countries = await Country.find({})
            .sort({ countryName: 1 })
            .lean();
        res.json(countries);
    } catch (err) {
        console.error("Error fetching countries:", err);
        res.status(500).json({ error: "Failed to retrieve countries" });
    }
});

// GET /api/countries/:countryName
router.get("/:countryName", async (req, res) => {
    try {
        const countryFilter = new RegExp(`^${escapeRegex(req.params.countryName)}$`, "i");
        const country = await Country.findOne({ countryName: countryFilter }).lean();

        if (!country) {
            return res.status(404).json({ message: "Country not found" });
        }

        const [incidentStats, humanitarianRecords] = await Promise.all([
            Incident.aggregate([
                { $match: { country: countryFilter } },
                { $group: { _id: null, totalIncidents: { $sum: 1 } } }
            ]),
            HumanitarianIndicator.aggregate([
                {
                    $match: {
                        ref_area_adm0: country.countryCode,
                        pop_type: { $in: ["REF_UNHCR", "ASY", "IDP_UNHCR"] },
                        unit_comp: "TOT",
                        unit_measure: "IND"
                    }
                },
                { $sort: { time_period: -1 } },
                {
                    $group: {
                        _id: "$pop_type",
                        label: { $first: "$pop_type_label" },
                        value: { $first: "$obs_value" },
                        period: { $first: "$time_period" }
                    }
                }
            ])
        ]);

        const humanitarian = {};
        for (const record of humanitarianRecords) {
            humanitarian[record._id] = {
                label: record.label,
                value: record.value,
                period: record.period
            };
        }

        res.json({
            ...country,
            conflictActivity: {
                totalIncidents: incidentStats[0]?.totalIncidents || 0
            },
            humanitarian
        });
    } catch (error) {
        console.error("Country API error:", error);
        res.status(500).json({ message: "Server error" });
    }
});

module.exports = router;