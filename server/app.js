require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const connectDB = require("./config/database");

const countryRoutes = require("../routes/countryRoutes");
const conflictRoutes = require("../routes/conflictRoutes");
const incidentRoutes = require("../routes/incidentRoutes");
const analyticsRoutes = require("../routes/analyticsRoutes");
const proposalRoutes = require("../routes/proposalRoutes");

const app = express();

app.use(cors());
app.use(express.json());

// Serve frontend files
app.use(express.static(path.join(__dirname, "../client")));
app.use("/css", express.static(path.join(__dirname, "../css")));
app.use("/js", express.static(path.join(__dirname, "../js")));

// API routes
app.use("/api/countries", countryRoutes);
app.use("/api/conflicts", conflictRoutes);
app.use("/api/incidents", incidentRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/proposals", proposalRoutes);

async function startServer() {
    await connectDB();

    app.listen(process.env.PORT || 3000, () => {
        console.log("Server running");
    });
}

startServer();