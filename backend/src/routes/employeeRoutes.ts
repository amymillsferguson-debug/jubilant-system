import { Router, Request, Response } from 'express';
import { pool } from '../config/database';
import { authenticateToken } from '../middleware/auth';
import { EmployeeService } from '../services/employeeService';
import { CEUCycleService } from '../services/ceuCycleService';

const router = Router();
const employeeService = new EmployeeService();
const ceuCycleService = new CEUCycleService();

/**
 * GET /api/employees/profile
 * Get authenticated employee's profile
 */
router.get('/profile', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const profile = await employeeService.getEmployeeByUserId(userId);

    if (!profile) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    res.json(profile);
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

/**
 * PUT /api/employees/profile
 * Update employee profile
 */
router.put('/profile', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const { firstName, lastName, phone, department } = req.body;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const result = await pool.query(
      `UPDATE employees 
       SET first_name = COALESCE($1, first_name),
           last_name = COALESCE($2, last_name),
           phone = COALESCE($3, phone),
           department = COALESCE($4, department),
           updated_at = NOW()
       WHERE user_id = $5
       RETURNING *`,
      [firstName, lastName, phone, department, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Log audit
    await pool.query(
      'INSERT INTO audit_log (action, entity_type, entity_id, user_id, details) VALUES ($1, $2, $3, $4, $5)',
      ['UPDATE', 'employee', result.rows[0].id, userId, JSON.stringify({ firstName, lastName, phone, department })]
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

/**
 * GET /api/employees/compliance-status
 * Get employee's CEU compliance status
 */
router.get('/compliance-status', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const employee = await employeeService.getEmployeeByUserId(userId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const complianceStatus = await employeeService.getComplianceStatus(employee.id);
    res.json(complianceStatus);
  } catch (error) {
    console.error('Get compliance status error:', error);
    res.status(500).json({ error: 'Failed to fetch compliance status' });
  }
});

/**
 * GET /api/employees/cycles
 * Get all CEU cycles for authenticated employee
 */
router.get('/cycles', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const employee = await employeeService.getEmployeeByUserId(userId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const cycles = await ceuCycleService.getEmployeeCycles(employee.id);
    res.json(cycles);
  } catch (error) {
    console.error('Get cycles error:', error);
    res.status(500).json({ error: 'Failed to fetch cycles' });
  }
});

/**
 * GET /api/employees/cycles/:cycleId
 * Get specific CEU cycle details
 */
router.get('/cycles/:cycleId', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { cycleId } = req.params;
    const userId = req.user?.userId;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const cycle = await pool.query(
      `SELECT cc.* FROM ceu_cycles cc
       INNER JOIN employees e ON cc.employee_id = e.id
       INNER JOIN users u ON e.user_id = u.id
       WHERE cc.id = $1 AND u.id = $2`,
      [cycleId, userId]
    );

    if (cycle.rows.length === 0) {
      return res.status(404).json({ error: 'Cycle not found' });
    }

    res.json(cycle.rows[0]);
  } catch (error) {
    console.error('Get cycle error:', error);
    res.status(500).json({ error: 'Failed to fetch cycle' });
  }
});

/**
 * GET /api/employees/:employeeId (Admin)
 * Get employee details by ID
 */
router.get('/:employeeId', authenticateToken, async (req: Request, res: Response) => {
  try {
    const role = req.user?.role;
    if (role !== 'admin' && role !== 'manager') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { employeeId } = req.params;
    const result = await pool.query(
      'SELECT id, first_name, last_name, email, employee_id, department, center_for_guardianship_certified, certification_date, created_at FROM employees WHERE id = $1',
      [employeeId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get employee error:', error);
    res.status(500).json({ error: 'Failed to fetch employee' });
  }
});

/**
 * GET /api/employees (Admin)
 * List all employees with pagination
 */
router.get('/', authenticateToken, async (req: Request, res: Response) => {
  try {
    const role = req.user?.role;
    if (role !== 'admin' && role !== 'manager') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const offset = (page - 1) * limit;

    const result = await pool.query(
      `SELECT id, first_name, last_name, email, employee_id, department, center_for_guardianship_certified, certification_date 
       FROM employees 
       ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    const countResult = await pool.query('SELECT COUNT(*) FROM employees');
    const total = parseInt(countResult.rows[0].count);

    res.json({
      data: result.rows,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('List employees error:', error);
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});

export default router;
