import { runApiHandler } from '../../api-lib/externalApi.js';

export default async function handler(req, res) {
  return runApiHandler(req, res, ['GET'], async () => {
    return res.status(200).json({ ok: true, service: 'budgetpro-api' });
  }, { needsDatabase: false });
}
