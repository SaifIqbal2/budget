import {
  ApiError,
  findTask,
  getTaskIdentifier,
  formatTask,
  parseJsonBody,
  reportDatabaseError,
  runApiHandler,
  validateTaskPatch,
} from '../../../api-lib/externalApi.js';

export default async function handler(req, res) {
  return runApiHandler(req, res, ['GET', 'PATCH'], async ({ supabase, userId }) => {
    const identifier = getTaskIdentifier(req);
    if (req.method === 'GET') {
      const task = await findTask(supabase, userId, identifier);
      return res.status(200).json(formatTask(task));
    }

    const update = validateTaskPatch(parseJsonBody(req));
    const task = await findTask(supabase, userId, identifier);
    const { data, error } = await supabase
      .from('tasks')
      .update(update)
      .eq('id', task.id)
      .eq('user_id', userId)
      .select('id, task_number, status')
      .maybeSingle();
    if (error) {
      reportDatabaseError('update', error);
      if (error.code === '23514' || error.code === '22P02') {
        throw new ApiError(400, 'Task data violates the database schema.');
      }
      throw new ApiError(500, 'Could not update the task.');
    }
    if (!data) throw new ApiError(404, 'Task not found.');
    return res.status(200).json({
      success: true,
      id: data.id,
      task_number: data.task_number,
      status: data.status,
    });
  });
}
