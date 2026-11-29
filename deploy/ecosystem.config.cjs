// PM2 settings for irrssue.com on the home server.
//   pm2 start deploy/ecosystem.config.cjs && pm2 save
const path = require('node:path');

const HOME = process.env.HOME;

module.exports = {
    apps: [
        {
            name: 'irrssue',
            cwd: path.join(__dirname, '..'),
            script: 'dist/server/entry.mjs',
            interpreter: `${HOME}/.nvm/versions/node/v22.23.5/bin/node`,
            node_args: '--disable-warning=ExperimentalWarning',
            max_memory_restart: '300M',
            env: {
                NODE_ENV: 'production',
                HOST: '127.0.0.1',
                PORT: '3010',
                SITE_DB: `${HOME}/data/irrssue/site.db`,
                UPLOAD_ENDPOINT: 'http://127.0.0.1:8088/upload',
                UPLOAD_TOKEN_FILE: `${HOME}/.media-upload-token`,
            },
        },
    ],
};
