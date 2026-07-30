import "dotenv/config";
import app from "./app.js";
import prisma from "./database/prisma.js";

const PORT = Number(process.env.PORT) || 3000;

const startServer = async () => {
  try {

    await prisma.$connect();
    console.log("PostgreSQL connected");
    
    app.listen(PORT, () => {
      console.log(`Apex API running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Startup error:", error);
    process.exit(1);
  }
};

process.on("uncaughtException", (error) => {
  console.error("Uncaught Exception:", error);
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled Rejection:", reason);
  process.exit(1);
});

startServer();