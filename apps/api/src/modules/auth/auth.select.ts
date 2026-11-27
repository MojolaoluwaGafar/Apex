/** The user fields the web app sees (never the password hash). */
export const publicUserSelect = {
  id: true,
  firstName: true,
  email: true,
  role: true,
  onboardedAt: true,
  interests: true,
} as const;
