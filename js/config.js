// UG Swapper settings.
// 1. Create a free project at https://supabase.com
// 2. Project Settings → API → copy "Project URL" and the "anon public" key here.
//    The anon key is meant to be public: access is protected by the rules in supabase/schema.sql.
// While these are left empty the site runs in DEMO mode with 20 made-up students.

export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';

// E-mail endings allowed to sign in (keep in sync with is_allowed_email() in schema.sql)
export const ALLOWED_EMAIL_DOMAINS = ['warwick.ac.uk', 'live.warwick.ac.uk'];

// Shown on the Info page (data controller + contact for reports and data requests). Fill these in before launch.
export const OPERATOR_NAME = 'the UG Swapper team';
export const CONTACT_EMAIL = '';
