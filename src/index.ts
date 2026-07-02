/**
 * Local/dev entrypoint: starts the HTTP API AND an inline worker in one process.
 * In docker-compose these run as separate services (`npm run server` /
 * `npm run worker`); this monolith entry is for convenience.
 */
import "./api/server";
import "./queue/worker";
