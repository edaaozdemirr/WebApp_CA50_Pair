
const mongoose = require("mongoose");

const countrySchema = new mongoose.Schema({
    countryName: String,
    countryCode: String,
    capital: String,
    population: Number,
    populationYear: Number
}, {
    collection: "countries"
});

module.exports = mongoose.model("Country", countrySchema);
