import type { Role } from "../../generated/prisma/enums.js";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        firstName: string;
        email: string;
        role: Role;
        onboardedAt: Date | null;
        interests: string[];
      };
    }
  }
}

export {};