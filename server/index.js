import { createServer } from './server.js';

const port = Number(process.env.PORT) || 5000;
const { server, close } = createServer();

server.listen(port, process.env.HOST, () => console.log(`Mario Party is running on http://localhost:${port}`));

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => close().then(() => process.exit(0)));
