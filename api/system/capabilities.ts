import type { Request, Response } from 'express';
import { buildOrbitSystemCapabilities } from '../../src/lib/orbitCapabilities';

export default function handler(req: Request, res: Response): void {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({
      ok: false,
      code: 'method_not_allowed',
      message: 'Bu uç nokta yalnızca GET isteklerini kabul eder.',
    });
    return;
  }

  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.status(200).json(buildOrbitSystemCapabilities(process.env));
}
