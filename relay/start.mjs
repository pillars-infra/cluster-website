import { siteServer } from './site.mjs';

siteServer({
  id: process.env.SITE_ID,
  peers: JSON.parse(process.env.ECHO_PEERS),
  secret: process.env.ECHO_SECRET,
}).listen(Number(process.env.PORT || 8080));
