
const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

const Country = require("../models/Country");
const Incident = require("../models/Incident");
const Conflict = require("../models/Conflicts");
const HumanitarianIndicator = require("../models/HumanitarianIndicator");

function getCollection(name) {
    return mongoose.connection.db.collection(name);
}

// GET /api/countries
// Retrieve all countries
router.get("/", async (req, res) => {
    try {
        const countries = await getCollection("countries")
            .find({})
            .sort({ countryName: 1 })
            .toArray();

        res.json(countries);

    } catch (err) {
        console.error("Error fetching countries:", err);
        res.status(500).json({
            error: "Failed to retrieve countries"
        });
    }
});

// GET /api/countries/:countryName
// Get country information and conflict statistics
router.get("/:countryName", async (req, res) => {
    try {
        const countryName = req.params.countryName;

        const countryFilter = {
            $regex: `^${countryName}$`,
            $options: "i"
        };

        // Find country information
        const country = await Country.findOne({
            countryName: countryFilter
        });

        if (!country) {
            return res.status(404).json({
                message: "Country not found"
            });
        }

        // Get incident statistics
        const incidentStats = await Incident.aggregate([
            {
                $match: {
                    country: countryFilter
                }
            },
            {
                $group: {
                    _id: null,
                    totalIncidents: { $sum: 1 },
                    totalFatalities: {
                        $sum: { $ifNull: ["$best", 0] }
                    },
                    civilianFatalities: {
                        $sum: { $ifNull: ["$deaths_civilians", 0] }
                    },
                    latestYear: { $max: "$year" }
                }
            }
        ]);

        // Find conflicts associated with this country
        const conflictIds = await Conflict.distinct("conflict_id", {
            $or: [
                { territory_name: countryFilter },
                { location: countryFilter }
            ]
        });

        // Get latest humanitarian figures
        const humanitarianRecords = await HumanitarianIndicator.aggregate([
            {
                $match: {
                    ref_area_adm0: country.countryCode,
                    pop_type: {
                        $in: ["REF_UNHCR", "ASY", "IDP_UNHCR"]
                    },
                    unit_comp: "TOT",
                    unit_measure: "IND"
                }
            },
            {
                $sort: {
                    time_period: -1
                }
            },
            {
                $group: {
                    _id: "$pop_type",
                    label: { $first: "$pop_type_label" },
                    value: { $first: "$obs_value" },
                    period: { $first: "$time_period" }
                }
            }
        ]);

        const humanitarian = {};

        humanitarianRecords.forEach(record => {
            humanitarian[record._id] = {
                label: record.label,
                value: record.value,
                period: record.period
            };
        });

        const stats = incidentStats[0] || {
            totalIncidents: 0,
            totalFatalities: 0,
            civilianFatalities: 0,
            latestYear: null
        };

        res.json({
            ...country.toObject(),

            conflictActivity: {
                totalConflicts: conflictIds.length,
                totalIncidents: stats.totalIncidents,
                totalFatalities: stats.totalFatalities,
                civilianFatalities: stats.civilianFatalities,
                latestIncidentYear: stats.latestYear
            },

            humanitarian: humanitarian
        });

    } catch (error) {
        console.error("Country API error:", error);

        res.status(500).json({
            message: "Server error"
        });
    }
});

module.exports = router;
