
const mongoose = require("mongoose");

const conflictSchema = new mongoose.Schema({
    conflict_id: Number,
    location: String,
    territory_name: String,
    side_a: String,
    side_b: String,
    year: Number,
    intensity_level: Number,
    type_of_conflict: Number,
    start_date: Date,
    region: Number
}, {
    collection: "conflicts"
});

module.exports = mongoose.model("Conflict", conflictSchema);
