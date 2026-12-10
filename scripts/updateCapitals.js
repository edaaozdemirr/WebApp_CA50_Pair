
require("dotenv").config();

const mongoose = require("mongoose");
const Country = require("../models/Country");

async function updateCapitals() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("Connected to MongoDB");

        const response = await fetch(
            "https://raw.githubusercontent.com/mledoze/countries/master/countries.json"
        );

        if (!response.ok) {
            throw new Error(`Dataset request failed: ${response.status}`);
        }

        const countries = await response.json();

        if (!Array.isArray(countries)) {
            throw new Error("Invalid country dataset");
        }

        const operations = countries
            .filter(country => country.cca3 && country.capital?.length)
            .map(country => ({
                updateOne: {
                    filter: { countryCode: country.cca3 },
                    update: {
                        $set: { capital: country.capital[0] }
                    }
                }
            }));

        const result = await Country.bulkWrite(operations);

        console.log("Capital update completed!");
        console.log("Countries matched:", result.matchedCount);
        console.log("Countries updated:", result.modifiedCount);

    } catch (error) {
        console.error("Error updating capitals:", error);
    } finally {
        await mongoose.disconnect();
    }
}

updateCapitals();
