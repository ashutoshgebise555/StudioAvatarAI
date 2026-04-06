const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = function(app) {
  app.use(
    ['/generate', '/progress', '/download', '/voices', '/health'],
    createProxyMiddleware({
      target: 'http://localhost:8000',
      changeOrigin: true,
      limit: '100mb',
      proxyTimeout: 600000,
      timeout: 600000,
    })
  );
};
