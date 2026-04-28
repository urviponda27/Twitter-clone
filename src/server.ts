import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import cookieParser from "cookie-parser";
import session from "express-session";

import { checkDbConnection } from "./config/db.ts";
import { userRoutes } from "./routes/userRoutes.ts";
import { forgotRoutes } from "./routes/forgotRoutes.ts";
import { viewRoutes } from "./routes/viewRoutes.ts";
import { errorHandler } from "./middlewares/errorHandler.ts";

const PORT = 9000;
const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const viewPath = path.join(__dirname, "..", "views");

app.set("view engine", "ejs");
app.set("views", viewPath);

app.use(express.static(path.join(process.cwd(), "public")));
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(
  session({
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      maxAge: 30 * 60 * 1000,
    },
  }),
);

app.use("/api/users", userRoutes);
app.use("/api/auth", forgotRoutes);
app.use("/", viewRoutes);

app.use(errorHandler);
async function startServer() {
  try {
    await checkDbConnection();
    app.listen(PORT, () => {
      console.log(`server is running on ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup error:", error);
  }
}
startServer();
