import {
  ApiError,
  parseJsonBody,
  reportDatabaseError,
  runApiHandler,
  validateCreateTask,
} from '../../../api-lib/externalApi.js';

export default async function handler(req, res) {
  return runApiHandler(req, res, ['GET', 'POST'], async ({ supabase, userId }) => {
    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('tasks')
        .select('id, task_number, title, client_name, amount, advance_amount, date_received, due_date, status, payment_method, description')
        .eq('user_id', userId)
        .order('date_received', { ascending: false });
      if (error) {
        reportDatabaseError('list', error);
        throw new ApiError(500, 'Could not list tasks.');
      }
      return res.status(200).json({ tasks: data });
    }

    const task = validateCreateTask(parseJsonBody(req));
    const { data: taskNumber, error: numberError } = await supabase.rpc('next_budgetpro_task_number');
    if (numberError) {
      reportDatabaseError('number generation', numberError);
      throw new ApiError(500, 'Could not generate a task number. Apply the API migration in supabase_schema.sql.');
    }

    const { data, error } = await supabase
      .from('tasks')
      .insert({
        ...task,
        task_number: String(taskNumber),
        user_id: userId,
      })
      .select('id, task_number, status')
      .single();
    if (error) {
      reportDatabaseError('create', error);
      if (error.code === '23514' || error.code === '22P02') {
        throw new ApiError(400, 'Task data violates the database schema.');
      }
      throw new ApiError(500, 'Could not create the task.');
    }
    return res.status(201).json({
      success: true,
      id: data.id,
      task_number: data.task_number,
      status: data.status,
    });
  });
}
