/* VisionAuth HOD Dashboard – deployment configuration.
   This file is public. Never put secrets, API keys or database credentials here. */
window.VISIONAUTH_CONFIG = Object.freeze({
  /* "demo"       – fictional data generated in the browser; no network calls.
     "production" – real backend only. Demo data is never loaded or substituted. */
  mode: 'demo',

  apiBaseUrl: '',                 // e.g. 'https://api.example.edu'
  timeoutMs: 12000,
  csrfCookieName: 'csrftoken',    // match your backend; '' to disable
  csrfHeaderName: 'X-CSRF-Token',

  loginUrl: './login.html',       // your central VisionAuth login page

  institution: 'MIT Academy of Engineering, Alandi, Pune',
  appVersion: '1.0.0',

  endpoints: {
    logout: '/api/auth/logout'   // other HOD calls use /api/hod/<name>
  }
});
