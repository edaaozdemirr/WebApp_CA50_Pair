
const mongoose = require("mongoose");

const humanitarianIndicatorSchema = new mongoose.Schema({
    time_period: String,
    pop_type: String,
    pop_type_label: String,
    ref_area_adm0: String,
    ref_area_adm0_label: String,
    obs_value: Number,
    unit_measure_label: String,
    unit_comp_label: String
}, {
    collection: "humanitarianIndicators"
});

module.exports = mongoose.model(
    "HumanitarianIndicator",
    humanitarianIndicatorSchema
);
