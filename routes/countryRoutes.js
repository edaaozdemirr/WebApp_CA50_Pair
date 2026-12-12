const express = require("express");
const router = express.Router();

const Country = require("../models/Country");
const Incident = require("../models/Incident");
const HumanitarianIndicator = require("../models/HumanitarianIndicator");

function escapeRegex(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET /api/countries query all documents in the countries collection via Mongoose model
router.get("/", async (req, res) => {
    try {
        const countries = await Country.find({})
            .sort({ countryName: 1 }) //sort them alphabetically 
            .lean(); //returns plain JS objects faster
        res.json(countries);
    } catch (err) {
        console.error("Error fetching countries:", err);
        res.status(500).json({ error: "Failed to retrieve countries" });
    }
});//return as JSON remove full MOngoose overhead

// GET /api/countries/:countryName
router.get("/:countryName", async (req, res) => {
    try {
        const countryFilter = new RegExp(`^${escapeRegex(req.params.countryName)}$`, "i"); //initialise safe case sensitive lookup 
        const country = await Country.findOne({ countryName: countryFilter }).lean();

        //if no match exist throws a HTTP 404 error
        if (!country) {
            return res.status(404).json({ message: "Country not found" });
        }

        const [incidentStats, humanitarianRecords] = await Promise.all([
            //filter incidents matching the country filter
            Incident.aggregate([
                { $match: { country: countryFilter } },
                { $group: { _id: null, totalIncidents: { $sum: 1 } } } //counts total records inside $group
            ]),
            //filter 
            HumanitarianIndicator.aggregate([
                {
                    $match: {
                        ref_area_adm0: country.countryCode, //filters added
                        pop_type: { $in: ["REF_UNHCR", "ASY", "IDP_UNHCR"] }, //different displacement types
                        unit_comp: "TOT", 
                        unit_measure: "IND"
                    }
                },
                { $sort: { time_period: -1 } }, //sorts the newest period first 
                {
                    $group: {
                        //grab the newest label, vale and period for each category
                        _id: "$pop_type", //group by the type using $first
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
        //reshape and return the merged cuntry profile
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

//routing sources: https://www.geeksforgeeks.org/node-js/routing-in-node-js/