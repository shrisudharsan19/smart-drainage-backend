
require("dotenv").config();

const express = require("express");
const axios = require("axios");
const cors = require("cors");
const crypto = require("crypto");

const app = express();

// ========================================
// CONFIGURATION
// ========================================

const PORT = process.env.PORT || 3000;

const THINGSBOARD_URL = process.env.THINGSBOARD_URL;

const THINGSBOARD_TOKEN = process.env.THINGSBOARD_TOKEN;

const API_KEY = process.env.API_KEY;

// ========================================
// MIDDLEWARE
// ========================================

app.use(cors());

app.use(express.json({ limit: "1mb" }));

// ========================================
// DASHBOARD DATA STORAGE
// ========================================

// Stores the latest successfully forwarded telemetry
let latestTelemetry = null;

// Stores recent telemetry for dashboard graphs
const telemetryHistory = [];

// Maximum history readings stored in memory
const MAX_HISTORY = 300;

// ========================================
// API KEY AUTHENTICATION
// ========================================

function authenticateAPIKey(req, res, next) {

    const providedKey = req.headers["x-api-key"];

    const actualKey = API_KEY;

    // API key not configured on server
    if (!actualKey) {

        return res.status(503).json({
            success: false,
            message: "API authentication is not configured"
        });

    }

    // API key not provided by client
    if (!providedKey) {

        return res.status(401).json({
            success: false,
            message: "Unauthorized: API key missing"
        });

    }

    const providedBuffer = Buffer.from(
        String(providedKey)
    );

    const actualBuffer = Buffer.from(
        String(actualKey)
    );

    // Secure comparison
    if (
        providedBuffer.length !== actualBuffer.length ||
        !crypto.timingSafeEqual(
            providedBuffer,
            actualBuffer
        )
    ) {

        return res.status(401).json({
            success: false,
            message: "Unauthorized: Invalid API key"
        });

    }

    next();
}

// ========================================
// HEALTH CHECK
// ========================================

app.get("/", (req, res) => {

    res.send("Smart Drainage Backend is running!");

});

// ========================================
// POST TELEMETRY
// ========================================

app.post(
    "/api/telemetry/ingest",
    authenticateAPIKey,
    async (req, res) => {

        try {

            // Check that the request contains JSON data
            if (
                !req.body ||
                typeof req.body !== "object" ||
                Array.isArray(req.body) ||
                Object.keys(req.body).length === 0
            ) {

                return res.status(400).json({
                    success: false,
                    message: "Invalid telemetry data"
                });

            }

            // Check ThingsBoard configuration
            if (
                !THINGSBOARD_URL ||
                !THINGSBOARD_TOKEN
            ) {

                return res.status(500).json({
                    success: false,
                    message: "ThingsBoard configuration is missing"
                });

            }

            // ThingsBoard telemetry URL
            const thingsBoardTelemetryURL =
                `${THINGSBOARD_URL}/api/v1/` +
                `${THINGSBOARD_TOKEN}/telemetry`;

            // Forward telemetry to ThingsBoard
            const thingsBoardResponse = await axios.post(
                thingsBoardTelemetryURL,
                req.body,
                {
                    headers: {
                        "Content-Type": "application/json"
                    },
                    timeout: 15000
                }
            );

            // Create a dashboard telemetry record
            const telemetry = {
                ...req.body,
                timestamp: new Date().toISOString()
            };

            // Update latest telemetry
            latestTelemetry = telemetry;

            // Store telemetry history
            telemetryHistory.push(telemetry);

            // Remove oldest readings when limit is reached
            if (
                telemetryHistory.length > MAX_HISTORY
            ) {

                telemetryHistory.shift();

            }

            // Successful response
            return res.status(200).json({

                success: true,

                message:
                    "Telemetry sent to ThingsBoard successfully",

                data: telemetry

            });

        }

        catch (error) {

            console.error(
                "Telemetry error:",
                error.response?.data || error.message
            );

            return res.status(500).json({

                success: false,

                message:
                    "Failed to send telemetry to ThingsBoard"

            });

        }

    }
);

// ========================================
// GET LATEST TELEMETRY
// ========================================

app.get(
    "/api/telemetry/latest",
    (req, res) => {

        res.status(200).json({

            success: true,

            data: latestTelemetry

        });

    }
);

// ========================================
// GET TELEMETRY HISTORY
// ========================================

app.get(
    "/api/telemetry/history",
    (req, res) => {

        res.status(200).json({

            success: true,

            data: telemetryHistory

        });

    }
);

// ========================================
// START SERVER
// ========================================

app.listen(PORT, () => {

    console.log(
        `Smart Drainage Backend running on port ${PORT}`
    );

});
