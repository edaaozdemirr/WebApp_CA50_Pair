const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

//access MongoDB collection through the Mongoose model
function getCollection(name) {
  return mongoose.models[name]
    ? mongoose.models[name].collection
    : mongoose.connection.db.collection(name);
}

//ANy special characters are ignored so user inputs don't break the app
function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); //data validation
}

//map the numeric based system in the database to my sleected topis 
const UCDP_VIOLENCE_LABELS = { //readable labels for better understanding
  1: "State-based conflict",
  2: "Non-state conflict",
  3: "One-sided violence"
};

//filter catrgories in my events tab
const CATEGORY_TO_UCDP_CODES = {
  "State-based conflict": [1],
  "Non-state conflict": [2],
  "One-sided violence": [3],
  "Battles": [1],
  "Violence against civilians": [3]
};

router.get("/", async (req, res) => {
  //read and trim query parameters
  try {
    const q = (req.query.q || "").trim();
    const region = (req.query.region || "").trim();
    const country = (req.query.country || "").trim();
    const category = (req.query.category || "").trim();
    const from = (req.query.from || "").trim();
    const to = (req.query.to || "").trim();

    const conditions = [];
    //pushes the active filter rules to the conditions array
    if (region) {
      conditions.push({ region: new RegExp(`^${escapeRegex(region)}$`, "i") }); //Case - sensative
    }

    if (country) {
      //anchoring the special characters
      conditions.push({ country: new RegExp(`^${escapeRegex(country)}$`, "i") });
    }
    //uses $in operator when code in MongoDB
    if (category && CATEGORY_TO_UCDP_CODES[category]) {
      conditions.push({
        type_of_violence: { $in: CATEGORY_TO_UCDP_CODES[category] }
      });
    }

    if (from || to) {// builds a date starting range
      const dateQuery = {};
      if (from) dateQuery.$gte = `${from} 00:00:00.000`; //set the format for calculating the dates
      if (to) dateQuery.$lte = `${to} 23:59:59.999`;
      conditions.push({ date_start: dateQuery }); //if any coditions are there combined using $and 
    }
    
    if (q) {
      const keywordRegex = new RegExp(escapeRegex(q), "i");
      conditions.push({
        $or: [
          { where_coordinates: keywordRegex },
          { where_description: keywordRegex },
          { adm_1: keywordRegex },
          { conflict_name: keywordRegex },
          { dyad_name: keywordRegex },
          { side_a: keywordRegex },
          { side_b: keywordRegex },
          { source_article: keywordRegex }
        ]
      });
    }
    //otherwise fetches unfiltered records
    const filter = conditions.length > 0 ? { $and: conditions } : {};

    const docs = await getCollection("incidents")
      .find(filter, { //projection used so only the data needed to build the tabel is fetched
        projection: {date_start: 1, country: 1, region: 1, adm_1: 1, where_coordinates: 1, where_description: 1,
          type_of_violence: 1, conflict_name: 1, dyad_name: 1, source_article: 1, best: 1,
          latitude: 1, longitude: 1
        }
      })
      .sort({ date_start: -1 }) //the newest data is sorted first in line
      .limit(50) //only 50 results are displayed. // keep the browser response fast
      .toArray();
    //convert the UCDP fields into readable front end properties
    const events = docs.map((doc) => {
      const code = Number(doc.type_of_violence);
      const eventType =
        UCDP_VIOLENCE_LABELS[code] ||
        (doc.type_of_violence != null ? `Type ${doc.type_of_violence}` : "Uncategorized");

        //formats the data into a proper structure
      const rawDate = String(doc.date_start || "");
      const formattedDate = rawDate ? rawDate.slice(0, 10) : "-";

      //fallback chains, ick the first available value
      const location =
        doc.where_coordinates ||
        doc.adm_1 ||
        doc.where_description ||
        "-";

      const description =
        doc.source_article ||
        doc.where_description ||
        doc.dyad_name ||
        doc.conflict_name ||
        "No description available.";

      return {
        date: formattedDate,
        country: doc.country || "-",
        region: doc.region || "-",
        location,
        eventType,
        description,
        fatalities: Number(doc.best ?? 0), //format the figuers into numbers
        source: doc.conflict_name || doc.dyad_name || "UCDP GED",
        dyadName: doc.dyad_name || "",
        coordinates: //format the longitude and latitude as "lat, lng"
          doc.latitude != null && doc.longitude != null //only when both are present
            ? `${doc.latitude}, ${doc.longitude}`
            : ""
      };
    });

    return res.json({ count: events.length, events }); //output JSON return with status 200 if succesful
  } catch (err) {  //error catching if something fails
    console.error("Error fetching filtered incidents:", err);
    return res.status(500).json({ error: "Failed to retrieve incident records" });
  }
});

module.exports = router;