
const mongoose = require("mongoose");

const dns = require("dns");

// Use Cloudflare DNS for MongoDB SRV lookups
dns.setServers(["1.1.1.1", "1.0.0.1"]);

async function connectDB() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);

        console.log("MongoDB connected successfully");
    } catch (error) {
        console.error("MongoDB connection failed:", error);
        process.exit(1);
    }
}

module.exports = connectDB;
