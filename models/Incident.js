
const mongoose = require("mongoose");

const incidentSchema = new mongoose.Schema({
    id: Number,
    year: Number,
    active_year: Boolean,
    country: String,
    country_id: Number,
    conflict_name: String,
    type_of_violence: Number,
    deaths_a: Number,
    deaths_b: Number,
    deaths_civilians: Number,
    deaths_unknown: Number,
    best: Number,
    high: Number,
    low: Number,
    latitude: Number,
    longitude: Number,
    date_start: String,
    date_end: String
}, {
    collection: "incidents"
});

module.exports = mongoose.model("Incident", incidentSchema);
