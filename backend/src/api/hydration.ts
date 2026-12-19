import { Router } from 'express';
import { z } from 'zod';
import { logWater, getHydrationForDate, getHydrationForDateRange, updateWaterLog, deleteWaterLog } from '../db/queries/hydration.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const { date, from, to } = req.query as Record<string, string | undefined>;
    if (from && to) {
      const logs = await getHydrationForDateRange(from, to);
      res.json(logs);
      return;
    }
    const d = date ?? new Date().toISOString().slice(0, 10);
    const summary = await getHydrationForDate(d);
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

const LogWaterSchema = z.object({
  amount_ml: z.number().int().positive(),
  date: z.string().optional(),
  logged_at: z.string().datetime({ offset: true }).optional(),
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = LogWaterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const date = parsed.data.date ?? new Date().toISOString().slice(0, 10);
    const log = await logWater(date, parsed.data.amount_ml, parsed.data.logged_at);
    res.status(201).json(log);
  } catch (err) {
    next(err);
  }
});

const UpdateWaterSchema = z
  .object({
    amount_ml: z.number().int().positive().optional(),
    logged_at: z.string().datetime({ offset: true }).optional(),
  })
  .refine((v) => v.amount_ml !== undefined || v.logged_at !== undefined, 'Nothing to update');

router.patch('/:id', async (req, res, next) => {
  try {
    const parsed = UpdateWaterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const log = await updateWaterLog(req.params.id, parsed.data);
    res.json(log);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await deleteWaterLog(req.params.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
