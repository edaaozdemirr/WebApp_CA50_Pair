//load env variables (mongoDB and port specified)
require("dotenv").config();

//import the web server, Cross-origin-resource-sharing 
const express = require("express");
const cors = require("cors");
const path = require("path"); //for safe cross-platform paths
const connectDB = require("./config/database"); //connection logic for database

//imprt the routing files as well
const countryRoutes = require("../routes/countryRoutes");
const conflictRoutes = require("../routes/conflictRoutes");
const analyticsRoutes = require("../routes/analyticsRoutes");
const overviewRoutes = require("../routes/overviewRoutes");

const app = express();
const clientDir = path.join(__dirname, "../client");

//allow frontend to make api requests without being blocked by policies
app.use(cors());
app.use(express.json()); //parse JSON requests

// Silence Chrome DevTools automatic probe 
app.get("/.well-known/appspecific/com.chrome.devtools.json", (req, res) => {
    res.status(204).end();
});

// Startup page on http://localhost:3000/
app.get("/", (req, res) => {
    res.sendFile(path.join(clientDir, "globe.html")); //set root route as the 3d globe page
});

// Serve frontend files
app.use(express.static(clientDir)); // expose client folder for othe html pages
app.use("/css", express.static(path.join(__dirname, "../css"))); //same for css and js files
app.use("/js", express.static(path.join(__dirname, "../js")));

// API routes
app.use("/api/countries", countryRoutes);
app.use("/api/conflicts", conflictRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/overview", overviewRoutes);

async function startServer() {
    await connectDB();

    app.listen(process.env.PORT || 3000, () => {
        console.log("Server running on http://localhost:3000");
    });
}

startServer();