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
const clientDir = path.join(__dirname, "../client");

app.use(cors());
app.use(express.json());

// Silence Chrome DevTools automatic probe
app.get("/.well-known/appspecific/com.chrome.devtools.json", (req, res) => {
    res.status(204).end();
});

// Startup page on http://localhost:3000/
app.get("/", (req, res) => {
    res.sendFile(path.join(clientDir, "globe.html"));
});

// Serve frontend files
app.use(express.static(clientDir));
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
        console.log("Server running on http://localhost:3000");
    });
}

startServer();