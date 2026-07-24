// PM2 process definition for the GoAudits backend.
//
// Deployed by .github/workflows/deploy.yml, which runs:
//   pm2 startOrReload ecosystem.config.cjs --update-env
//
// IMPORTANT — single fork instance on purpose:
// This service runs an IMAP poller + cron jobs (see src/interface/jobs/*).
// Running more than one instance would double-fire those jobs and fight over
// the same mailbox. Do NOT switch this to cluster mode or instances > 1.
module.exports = {
  apps: [
    {
      name: 'goaudits-server',
      cwd: '/var/www/goaudits-server',

      // Run the TypeScript entry directly with tsx (matches the Dockerfile).
      // Equivalent to `tsx src/index.ts`, but invoked as `node <tsx-cli> <entry>`
      // so PM2 never has to guess an interpreter path.
      script: './node_modules/tsx/dist/cli.mjs',
      args: './src/index.ts',
      interpreter: 'node',

      instances: 1,
      exec_mode: 'fork',

      autorestart: true,
      max_restarts: 10,
      min_uptime: '15s',
      max_memory_restart: '400M', // 1 GB droplet — recycle if it balloons

      env: {
        NODE_ENV: 'production',
      },

      time: true,        // timestamp each log line
      merge_logs: true,
    },
  ],
};
