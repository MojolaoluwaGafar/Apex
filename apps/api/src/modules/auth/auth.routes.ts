import { Router } from "express";
import { register, login, me } from "./auth.controller.js";
import { authenticate } from "../../shared/middleware/auth.js";
const authRouter = Router();

authRouter.post("/register", register);
authRouter.post("/login", login)
authRouter.get("/me",authenticate, me)
export default authRouter;