# Vercel classroom preview

- Use branch `vercel-preview`; the existing Sites deployment and database are not changed.
- Import this repository into Vercel. Use the repository root, Framework Preset **Other**, and the build configuration in `vercel.json`.
- First deploy without any classroom environment variables. The home page, assets and teacher entry can be checked; classroom endpoints intentionally return 503 with a preview explanation. Do not expect this deployment to accept sign-in, progress, or uploads.
- Vercel normalizes URLs ending in a slash with a method-preserving redirect, so the shared client's existing API URLs also reach the relay. For example, `/api/session/` should redirect to `/api/session` and then return the isolated 503.
- For a data-connected deployment, first test against an isolated backend with synthetic groups. Before live use, rotate the shared teacher password and session credential, add login rate limits on the backend, and verify that the R2 bucket remains private. Do not commit any credentials.
- The relay remains disabled on Preview and Development. Activation on an approved Production deployment requires all of: `CLASSROOM_RELAY_ENABLED=true`, `CLASSROOM_CANONICAL_ORIGIN` set to the actual Vercel HTTPS origin, and `CLASSROOM_BACKEND_ORIGIN` set to the chosen HTTPS Worker/Sites origin. Use only origins with no trailing slash or path. Never configure live data access until the test backend checks are complete.
- Observe teacher login/logout, protected photo list/image, group claim, cross-group ROV rejection and a complete mock classroom run. Keep the original classroom URL available until the cutover between sessions.
