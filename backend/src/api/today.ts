import { Router } from 'express';
import { getHydrationForDate } from '../db/queries/hydration.js';
import { getMealPlansForDate } from '../db/queries/meals.js';
import { getActivitiesForDate } from '../db/queries/activities.js';

const router = Router();

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

// ?date=YYYY-MM-DD gives the same summary for any day. The app always sends
// its own local date, since the server's "today" is UTC.
router.get('/', async (req, res, next) => {
  try {
    const q = typeof req.query.date === 'string' ? req.query.date : undefined;
    if (q !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(q)) {
      res.status(400).json({ error: 'date must be YYYY-MM-DD' });
      return;
    }
    const date = q ?? todayDate();
    const [hydration, meals, activities] = await Promise.all([
      getHydrationForDate(date),
      getMealPlansForDate(date),
      getActivitiesForDate(date),
    ]);
    res.json({ date, hydration, meals, activities });
  } catch (err) {
    next(err);
  }
});

export default router;
