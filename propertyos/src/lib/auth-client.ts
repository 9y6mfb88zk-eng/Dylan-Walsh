"use client";

import { createAuthClient } from "better-auth/react";
import { twoFactorClient } from "better-auth/client/plugins";

/** Talks to our own /api/auth. Holds no secrets: the session lives in a cookie that scripts can't read. */
export const authClient = createAuthClient({ plugins: [twoFactorClient()] });
