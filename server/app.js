require("dotenv").config();

const express = require("express");
const path = require("path");
const connectDB = require("./config/database");

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, "../client")));
app.use("/css", express.static(path.join(__dirname, "../css")));

async function startServer() {
    await connectDB();

    app.listen(process.env.PORT || 3000, () => {
        console.log("Server running");
    });
}

startServer();