import express from "express";
import cors from "cors";
import { config } from "./config/env";
import apiRoutes from "./routes";
import { errorMiddleware } from "./middleware/error.middleware";
import { WorkerHealthMonitor } from "./health/worker.monitor";

const app = express();

app.use(cors());
app.use(express.json());

// Health Check
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Distributed Job Scheduler API is running",
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use("/api", apiRoutes);

// Error Middleware
app.use(errorMiddleware);

const PORT = config.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  WorkerHealthMonitor.start();
});

export default app;