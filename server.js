const http = require('http');
const { Server } = require('socket.io');
const attach = require('./relay');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
  res.end('aim-trainer relay ok');
});

const io = new Server(server, {
  cors: { origin: '*' },
  pingInterval: 20000,
  pingTimeout: 30000
});

attach(io);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('listening on', PORT));
