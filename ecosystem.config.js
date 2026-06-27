module.exports = {
  apps: [
    {
      name: 'app-proxy',
      script: 'src/server.js',
      cwd: '/root/app-proxy',
      env: {
        NODE_ENV: 'production'
      }
    }
  ]
};
