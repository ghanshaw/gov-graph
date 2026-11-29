import https from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { typeDefs } from './schema.js';
import { resolvers } from './resolvers.js';
import { pdfRouter } from './pdf.js';
import { currentUser } from './users.js';
import { basicAuth } from './auth.js';
import { warmSearch } from './search.js';

https.globalAgent.setMaxListeners(50);

const app = express();
const PORT = process.env.PORT || 9001;
const CLIENT_DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'dist');

const server = new ApolloServer({ typeDefs, resolvers });

await server.start();

// First, so nothing (not even the built client) is served without the shared login. /health stays open.
app.use(basicAuth);
app.use(cors());
app.use(express.json());
// Resolvers read the user from context.user; only currentUser knows where it comes from.
app.use('/graphql', expressMiddleware(server, {
  context: async ({ req }) => ({ user: await currentUser(req) }),
}));
app.use('/pdf', pdfRouter);

app.get('/health', (_, res) => res.json({ status: 'ok' }));

// In deployment the built client is served from here, so the page and the API share one origin.
// Skipped when client/dist does not exist, so local development (Vite on :9000) is unchanged.
if (fs.existsSync(path.join(CLIENT_DIST, 'index.html'))) {
  app.use(express.static(CLIENT_DIST));
  // Client-side routing: any other GET gets index.html. The API paths are left to answer (or 404) themselves.
  app.get(/^\/(?!graphql(\/|$)|pdf(\/|$)|health$).*/, (_, res) => {
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
  console.log(`Serving the client from ${CLIENT_DIST}`);
}

app.listen(PORT, () => {
  console.log(`🚀 Server ready at http://localhost:${PORT}/graphql`);
  warmSearch();
});
