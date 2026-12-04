import { start } from './http';

const port = Number(process.env.PORT || 3000);
await start(port, process.env.KAMI_HOST || '127.0.0.1');
console.log(`KAMI Video Studio · http://localhost:${port}`);
