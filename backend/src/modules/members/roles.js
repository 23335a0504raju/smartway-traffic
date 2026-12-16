// Roles and the limits on admins.

/** Per 24 hours, for admins. The super admin has no limit. */
export const DAILY_LIMITS = { upload: 5, report: 10, count: 20 };

export const isSuper = (user) => user?.role === 'super_admin';

/** Admins can only email themselves, so the app cannot be used to mail strangers. */
export const alertRecipient = (user, typed, fallback) => (isSuper(user) ? typed || fallback : user.email);
