import { Router, Request, Response } from 'express';
import { pool } from '../config/database';
import { authenticateToken } from '../middleware/auth';

const router = Router();

// Middleware to check admin/manager role
const requireAdminOrManager = (req: Request, res: Response, next: Function) => {
  const role = req.user?.role;
  if (role !== 'admin' && role !== 'manager') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
};

/**
 * GET /api/admin/submissions/pending
 * Get all pending CEU submissions
 */
router.get('/submissions/pending', authenticateToken, requireAdminOrManager, async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const offset = (page - 1) * limit;

    const result = await pool.query(
      `SELECT cs.*, e.first_name, e.last_name, e.email, e.employee_id,
              COUNT(cd.id) as documentation_count
       FROM ceu_submissions cs
       INNER JOIN employees e ON cs.employee_id = e.id
       LEFT JOIN ceu_documentation cd ON cs.id = cd.submission_id
       WHERE cs.status = 'pending'
       GROUP BY cs.id, e.id
       ORDER BY cs.submission_date ASC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    const countResult = await pool.query(
      'SELECT COUNT(*) FROM ceu_submissions WHERE status = \'pending\''
    );

    res.json({
      data: result.rows,
      pagination: {
        page,
        limit,
        total: parseInt(countResult.rows[0].count),
        pages: Math.ceil(parseInt(countResult.rows[0].count) / limit)
      }
    });
  } catch (error) {
    console.error('Get pending submissions error:', error);
    res.status(500).json({ error: 'Failed to fetch pending submissions' });
  }
});

/**
 * GET /api/admin/submissions
 * Get all submissions with filters
 */
router.get('/submissions', authenticateToken, requireAdminOrManager, async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const offset = (page - 1) * limit;
    const status = req.query.status as string;
    const employeeId = req.query.employeeId as string;

    let query = `
      SELECT cs.*, e.first_name, e.last_name, e.email, e.employee_id,
             COUNT(cd.id) as documentation_count
      FROM ceu_submissions cs
      INNER JOIN employees e ON cs.employee_id = e.id
      LEFT JOIN ceu_documentation cd ON cs.id = cd.submission_id
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramCount = 1;

    if (status) {
      query += ` AND cs.status = $${paramCount}`;
      params.push(status);
      paramCount++;
    }

    if (employeeId) {
      query += ` AND cs.employee_id = $${paramCount}`;
      params.push(employeeId);
      paramCount++;
    }

    query += ` GROUP BY cs.id, e.id
              ORDER BY cs.submission_date DESC
              LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);

    // Get count
    let countQuery = 'SELECT COUNT(*) FROM ceu_submissions cs WHERE 1=1';
    const countParams: any[] = [];
    let countParamCount = 1;

    if (status) {
      countQuery += ` AND cs.status = $${countParamCount}`;
      countParams.push(status);
      countParamCount++;
    }

    if (employeeId) {
      countQuery += ` AND cs.employee_id = $${countParamCount}`;
      countParams.push(employeeId);
    }

    const countResult = await pool.query(countQuery, countParams);

    res.json({
      data: result.rows,
      pagination: {
        page,
        limit,
        total: parseInt(countResult.rows[0].count),
        pages: Math.ceil(parseInt(countResult.rows[0].count) / limit)
      }
    });
  } catch (error) {
    console.error('Get submissions error:', error);
    res.status(500).json({ error: 'Failed to fetch submissions' });
  }
});

/**
 * POST /api/admin/submissions/:submissionId/approve
 * Approve a CEU submission
 */
router.post('/submissions/:submissionId/approve', authenticateToken, requireAdminOrManager, async (req: Request, res: Response) => {
  try {
    const { submissionId } = req.params;
    const { reviewNotes } = req.body;
    const userId = req.user?.userId;

    // Update submission status
    const result = await pool.query(
      `UPDATE ceu_submissions
       SET status = 'approved', reviewed_by = $1, reviewed_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [userId, submissionId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    const submission = result.rows[0];

    // Get employee info
    const employeeResult = await pool.query(
      'SELECT * FROM employees WHERE id = $1',
      [submission.employee_id]
    );

    const employee = employeeResult.rows[0];

    // Log audit
    await pool.query(
      'INSERT INTO audit_log (action, entity_type, entity_id, user_id, details) VALUES ($1, $2, $3, $4, $5)',
      ['APPROVE', 'ceu_submission', submissionId, userId, JSON.stringify({ reviewNotes })]
    );

    // Create notification for employee
    const employeeUser = await pool.query(
      'SELECT id FROM users WHERE id = $1',
      [employee.user_id]
    );

    if (employeeUser.rows.length > 0) {
      await pool.query(
        `INSERT INTO notifications (user_id, type, title, message, related_id)
         VALUES ($1, 'submission_approved', 'CEU Submission Approved', $2, $3)`,
        [employeeUser.rows[0].id, `Your CEU submission of ${submission.ceu_hours} hours has been approved.`, submissionId]
      );
    }

    res.json(submission);
  } catch (error) {
    console.error('Approve submission error:', error);
    res.status(500).json({ error: 'Failed to approve submission' });
  }
});

/**
 * POST /api/admin/submissions/:submissionId/reject
 * Reject a CEU submission
 */
router.post('/submissions/:submissionId/reject', authenticateToken, requireAdminOrManager, async (req: Request, res: Response) => {
  try {
    const { submissionId } = req.params;
    const { reason } = req.body;
    const userId = req.user?.userId;

    if (!reason) {
      return res.status(400).json({ error: 'Rejection reason required' });
    }

    // Update submission status
    const result = await pool.query(
      `UPDATE ceu_submissions
       SET status = 'rejected', rejection_reason = $1, reviewed_by = $2, reviewed_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [reason, userId, submissionId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    const submission = result.rows[0];

    // Get employee info
    const employeeResult = await pool.query(
      'SELECT * FROM employees WHERE id = $1',
      [submission.employee_id]
    );

    const employee = employeeResult.rows[0];

    // Log audit
    await pool.query(
      'INSERT INTO audit_log (action, entity_type, entity_id, user_id, details) VALUES ($1, $2, $3, $4, $5)',
      ['REJECT', 'ceu_submission', submissionId, userId, JSON.stringify({ reason })]
    );

    // Create notification for employee
    const employeeUser = await pool.query(
      'SELECT id FROM users WHERE id = $1',
      [employee.user_id]
    );

    if (employeeUser.rows.length > 0) {
      await pool.query(
        `INSERT INTO notifications (user_id, type, title, message, related_id)
         VALUES ($1, 'submission_rejected', 'CEU Submission Rejected', $2, $3)`,
        [employeeUser.rows[0].id, `Your CEU submission was rejected. Reason: ${reason}`, submissionId]
      );
    }

    res.json(submission);
  } catch (error) {
    console.error('Reject submission error:', error);
    res.status(500).json({ error: 'Failed to reject submission' });
  }
});

/**
 * GET /api/admin/compliance-report
 * Get organization-wide compliance report
 */
router.get('/compliance-report', authenticateToken, requireAdminOrManager, async (req: Request, res: Response) => {
  try {
    // Get compliance statistics
    const statsResult = await pool.query(`
      SELECT 
        COUNT(DISTINCT e.id) as total_employees,
        COUNT(DISTINCT CASE WHEN e.center_for_guardianship_certified = true THEN e.id END) as certified_count,
        COUNT(DISTINCT CASE WHEN cc.status = 'completed' THEN e.id END) as compliant_count,
        COUNT(DISTINCT CASE WHEN cc.status = 'overdue' THEN e.id END) as overdue_count
      FROM employees e
      LEFT JOIN ceu_cycles cc ON e.id = cc.employee_id AND cc.is_current = true
    `);

    // Get employees needing attention
    const attentionResult = await pool.query(`
      SELECT e.id, e.first_name, e.last_name, e.email,
             cc.cycle_end_date,
             COALESCE(SUM(cs.ceu_hours), 0) as ceus_earned
      FROM employees e
      INNER JOIN ceu_cycles cc ON e.id = cc.employee_id AND cc.is_current = true
      LEFT JOIN ceu_submissions cs ON cc.id = cs.ceu_cycle_id AND cs.status = 'approved'
      WHERE (COALESCE(SUM(cs.ceu_hours), 0) < 20)
        AND cc.cycle_end_date > NOW()
      GROUP BY e.id, cc.id, cc.cycle_end_date
      ORDER BY cc.cycle_end_date ASC
    `);

    res.json({
      statistics: statsResult.rows[0],
      employeesNeedingAttention: attentionResult.rows
    });
  } catch (error) {
    console.error('Compliance report error:', error);
    res.status(500).json({ error: 'Failed to generate compliance report' });
  }
});

/**
 * GET /api/admin/audit-log
 * Get audit log entries
 */
router.get('/audit-log', authenticateToken, requireAdminOrManager, async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = (page - 1) * limit;
    const action = req.query.action as string;
    const userId = req.query.userId as string;

    let query = `
      SELECT al.*, u.email as user_email
      FROM audit_log al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramCount = 1;

    if (action) {
      query += ` AND al.action = $${paramCount}`;
      params.push(action);
      paramCount++;
    }

    if (userId) {
      query += ` AND al.user_id = $${paramCount}`;
      params.push(userId);
      paramCount++;
    }

    query += ` ORDER BY al.created_at DESC
              LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);

    // Get count
    let countQuery = 'SELECT COUNT(*) FROM audit_log WHERE 1=1';
    const countParams: any[] = [];
    let countParamCount = 1;

    if (action) {
      countQuery += ` AND action = $${countParamCount}`;
      countParams.push(action);
      countParamCount++;
    }

    if (userId) {
      countQuery += ` AND user_id = $${countParamCount}`;
      countParams.push(userId);
    }

    const countResult = await pool.query(countQuery, countParams);

    res.json({
      data: result.rows,
      pagination: {
        page,
        limit,
        total: parseInt(countResult.rows[0].count),
        pages: Math.ceil(parseInt(countResult.rows[0].count) / limit)
      }
    });
  } catch (error) {
    console.error('Audit log error:', error);
    res.status(500).json({ error: 'Failed to fetch audit log' });
  }
});

export default router;
