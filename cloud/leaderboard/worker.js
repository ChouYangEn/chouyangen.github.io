// The Worker's entry: wrangler.toml points `main` here. The logic and its comments are in leaderboard.js (one file, no npm packages);
// this file only has the default export, because a Worker module's other exports are read as entrypoints.
import { handle, cleanup } from './leaderboard.js';

export default {
  fetch: (request, env) => handle(request, env),
  scheduled: (event, env, ctx) => ctx.waitUntil(cleanup(env)),
};
