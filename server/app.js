require("dotenv").config();

const express = require("express");
const connectDB = require("./config/database");

const app = express();

app.use(express.json());
app.use(express.static("client"));

async function startServer() {
    await connectDB();

    app.listen(process.env.PORT || 3000, () => {
        console.log("Server running");
    });
}

startServer();