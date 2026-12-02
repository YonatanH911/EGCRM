const path = require('node:path');

module.exports = {
  apps: [
    {
      name: 'egcrm-backend',
      cwd: path.join(__dirname, 'backend'),
      script: path.join(__dirname, 'backend', 'venv', 'bin', 'uvicorn'),
      args: 'main:app --host 0.0.0.0 --port 8000',
      interpreter: 'none',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
    },
    {
      name: 'egcrm-frontend',
      cwd: path.join(__dirname, 'frontend'),
      script: 'npm',
      args: 'start',
      env: {
        PORT: 3000,
        NODE_ENV: 'production',
      },
      autorestart: true,
      watch: false,
    },
  ],
};
