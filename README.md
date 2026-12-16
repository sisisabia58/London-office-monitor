# London Office Monitor

Version 16 source snapshot for a London office transaction dashboard with mapping, market analytics, comparable sales, investor profiles and data quality checks.

## Build and test

Use Node.js 24 and npm.

```sh
npm ci
node --test *.test.mjs
npm run build
```

The build writes the frontend to `dist/index.html` and a Fetch-compatible worker to `dist/server/index.js`. Serve the application and API together. Static hosting alone cannot serve the workspace API.

## Deployment and data

- Configure secrets on the server using the names in `.env.example`. Keep local values in an ignored environment file.
- Use a separate Neon development database. Review the SQL in `migrations/` and the migration runner before running `npm run migrate`. The investor migration includes public reference information.
- **Authentication is required.** The original host supplies trusted `oai-authenticated-user-id` and `oai-authenticated-user-email` headers. Before deploying elsewhere, authenticate users at a trusted gateway, strip any incoming identity headers, set them from the verified session and block direct access to the origin.
- Production transaction records, credentials and hosting project metadata are excluded. Test fixtures and examples are included.

This snapshot has no automatic deployment connection to the live dashboard.
