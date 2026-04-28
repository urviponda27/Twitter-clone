import "dotenv/config";
import mysql from "mysql2/promise";
const { DB_HOST, DB_USER, DB_PASS, DB_NAME } = process.env;

if (!DB_HOST || !DB_USER || !DB_PASS || !DB_NAME) {
  throw new Error("Missing database environment variables");
}
const db = mysql.createPool({
  host: DB_HOST,
  user: DB_USER,
  password: DB_PASS,
  database: DB_NAME,
  namedPlaceholders: true,
});

async function checkDbConnection() {
  try {
    // Request a connection from the pool
    const connection = await db.getConnection();
    console.log("✅ Database is connected successfully");

    // ALWAYS release the connection back to the pool
    connection.release();
  } catch (error) {
    console.error("❌ Database connection failed:");
    if (error instanceof Error) {
      console.error(error.message);
    }
    // Optional: Exit the process if the DB is required for the app to run
    process.exit(1);
  }
}

export { db, checkDbConnection };
