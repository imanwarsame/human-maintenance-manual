import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { logWater, getHydrationForDate, updateWaterLog, deleteWaterLog } from '../../db/queries/hydration.js';

export function registerHydrationTools(server: McpServer): void {
  server.tool(
    'log_water',
    'Log a water intake entry for a given date. Use update_water_log or delete_water_log to correct one.',
    {
      date: z.string().describe('Date in YYYY-MM-DD format'),
      amount_ml: z.number().int().positive().describe('Amount of water in millilitres'),
      logged_at: z
        .string()
        .datetime({ offset: true })
        .optional()
        .describe('When it was drunk (ISO timestamp). Give one when logging for an earlier day; defaults to now'),
    },
    async ({ date, amount_ml, logged_at }) => {
      const log = await logWater(date, amount_ml, logged_at);
      return { content: [{ type: 'text', text: JSON.stringify(log) }] };
    }
  );

  server.tool(
    'update_water_log',
    'Correct a single water log: its amount, or the time it was drunk. Get log ids from get_hydration.',
    {
      id: z.string().uuid().describe('Water log UUID'),
      amount_ml: z.number().int().positive().optional().describe('Corrected amount in millilitres'),
      logged_at: z.string().optional().describe('Corrected ISO timestamp for when it was drunk'),
    },
    async ({ id, amount_ml, logged_at }) => {
      const log = await updateWaterLog(id, { ...(amount_ml !== undefined && { amount_ml }), ...(logged_at && { logged_at }) });
      return { content: [{ type: 'text', text: JSON.stringify(log) }] };
    }
  );

  server.tool(
    'delete_water_log',
    'Delete a single water log logged by mistake. Get log ids from get_hydration.',
    { id: z.string().uuid().describe('Water log UUID') },
    async ({ id }) => {
      await deleteWaterLog(id);
      return { content: [{ type: 'text', text: JSON.stringify({ deleted: id }) }] };
    }
  );

  server.tool(
    'get_hydration',
    'Get hydration logs for a specific date.',
    { date: z.string().describe('Date in YYYY-MM-DD format') },
    async ({ date }) => {
      const result = await getHydrationForDate(date);
      return { content: [{ type: 'text', text: JSON.stringify(result) }] };
    }
  );
}
