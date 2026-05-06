import { Router, Request, Response } from 'express';
import multer from 'multer';
import AWS from 'aws-sdk';
import { pool } from '../config/database';
import { authenticateToken } from '../middleware/auth';
import { EmployeeService } from '../services/employeeService';
import { CEUSubmissionService } from '../services/ceuSubmissionService';

const router = Router();
const employeeService = new EmployeeService();
const submissionService = new CEUSubmissionService();

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['application/pdf', 'image/jpeg', 'image/png', 'application/msword'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'));
    }
  }
});

// Configure AWS S3
const s3 = new AWS.S3({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION || 'us-east-1'
});

/**
 * POST /api/submissions
 * Create new CEU submission
 */
router.post('/', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { ceuHours, provider, dateEarned, description } = req.body;

    if (!ceuHours || !provider || !dateEarned) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Get employee
    const employee = await employeeService.getEmployeeByUserId(userId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Create submission
    const result = await pool.query(
      `INSERT INTO ceu_submissions 
       (employee_id, ceu_hours, provider, date_earned, description, submission_date, status)
       VALUES ($1, $2, $3, $4, $5, NOW(), $6)
       RETURNING *`,
      [employee.id, ceuHours, provider, dateEarned, description, 'pending']
    );

    const submissionId = result.rows[0].id;

    // Log audit
    await pool.query(
      'INSERT INTO audit_log (action, entity_type, entity_id, user_id, details) VALUES ($1, $2, $3, $4, $5)',
      ['CREATE', 'ceu_submission', submissionId, userId, JSON.stringify({ ceuHours, provider, dateEarned })]
    );

    // Create notification for admins
    await pool.query(
      `INSERT INTO notifications (user_id, type, title, message, related_id)
       SELECT u.id, 'submission_pending', 'New CEU Submission', $1, $2
       FROM users u WHERE u.role IN ('admin', 'manager')`,
      [`New CEU submission from ${employee.first_name} ${employee.last_name}`, submissionId]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Create submission error:', error);
    res.status(500).json({ error: 'Failed to create submission' });
  }
});

/**
 * GET /api/submissions/my-submissions
 * Get employee's CEU submissions
 */
router.get('/my-submissions', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const offset = (page - 1) * limit;

    const employee = await employeeService.getEmployeeByUserId(userId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const result = await pool.query(
      `SELECT cs.*, cd.file_name, cd.file_url, cd.uploaded_at
       FROM ceu_submissions cs
       LEFT JOIN ceu_documentation cd ON cs.id = cd.submission_id
       WHERE cs.employee_id = $1
       ORDER BY cs.submission_date DESC
       LIMIT $2 OFFSET $3`,
      [employee.id, limit, offset]
    );

    const countResult = await pool.query(
      'SELECT COUNT(*) FROM ceu_submissions WHERE employee_id = $1',
      [employee.id]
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
    console.error('Get submissions error:', error);
    res.status(500).json({ error: 'Failed to fetch submissions' });
  }
});

/**
 * GET /api/submissions/:submissionId
 * Get specific submission
 */
router.get('/:submissionId', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { submissionId } = req.params;
    const userId = req.user?.userId;
    const role = req.user?.role;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    let query = `
      SELECT cs.*, e.first_name, e.last_name, e.email, cd.file_name, cd.file_url, cd.uploaded_at
      FROM ceu_submissions cs
      INNER JOIN employees e ON cs.employee_id = e.id
      LEFT JOIN ceu_documentation cd ON cs.id = cd.submission_id
      WHERE cs.id = $1
    `;
    const params: any[] = [submissionId];

    // If not admin/manager, only allow viewing own submissions
    if (role !== 'admin' && role !== 'manager') {
      query += ' AND e.user_id = $2';
      params.push(userId);
    }

    const result = await pool.query(query, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get submission error:', error);
    res.status(500).json({ error: 'Failed to fetch submission' });
  }
});

/**
 * POST /api/submissions/:submissionId/upload
 * Upload documentation for submission
 */
router.post(
  '/:submissionId/upload',
  authenticateToken,
  upload.single('document'),
  async (req: Request, res: Response) => {
    try {
      const { submissionId } = req.params;
      const userId = req.user?.userId;
      const file = req.file;

      if (!userId || !file) {
        return res.status(400).json({ error: 'Unauthorized or no file provided' });
      }

      // Verify submission belongs to user
      const submissionResult = await pool.query(
        `SELECT cs.* FROM ceu_submissions cs
         INNER JOIN employees e ON cs.employee_id = e.id
         WHERE cs.id = $1 AND e.user_id = $2`,
        [submissionId, userId]
      );

      if (submissionResult.rows.length === 0) {
        return res.status(404).json({ error: 'Submission not found' });
      }

      // Upload to S3
      const key = `ceu-documents/${submissionId}/${Date.now()}-${file.originalname}`;
      const params = {
        Bucket: process.env.AWS_S3_BUCKET || 'ceu-tracking-bucket',
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype
      };

      await s3.upload(params).promise();

      const fileUrl = `https://${params.Bucket}.s3.amazonaws.com/${key}`;

      // Save file info to database
      const result = await pool.query(
        `INSERT INTO ceu_documentation 
         (submission_id, file_name, file_url, file_size, uploaded_at)
         VALUES ($1, $2, $3, $4, NOW())
         RETURNING *`,
        [submissionId, file.originalname, fileUrl, file.size]
      );

      // Log audit
      await pool.query(
        'INSERT INTO audit_log (action, entity_type, entity_id, user_id, details) VALUES ($1, $2, $3, $4, $5)',
        ['UPLOAD', 'ceu_documentation', result.rows[0].id, userId, JSON.stringify({ fileName: file.originalname })]
      );

      res.json(result.rows[0]);
    } catch (error) {
      console.error('Upload error:', error);
      res.status(500).json({ error: 'Failed to upload document' });
    }
  }
);

/**
 * GET /api/submissions/:submissionId/download/:docId
 * Download documentation
 */
router.get('/:submissionId/download/:docId', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { submissionId, docId } = req.params;
    const userId = req.user?.userId;
    const role = req.user?.role;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Verify access
    let query = `
      SELECT cd.* FROM ceu_documentation cd
      INNER JOIN ceu_submissions cs ON cd.submission_id = cs.id
      INNER JOIN employees e ON cs.employee_id = e.id
      WHERE cd.id = $1 AND cd.submission_id = $2
    `;
    const params: any[] = [docId, submissionId];

    if (role !== 'admin' && role !== 'manager') {
      query += ' AND e.user_id = $3';
      params.push(userId);
    }

    const result = await pool.query(query, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const document = result.rows[0];

    // Generate signed URL for download
    const url = new URL(document.file_url);
    const key = url.pathname.replace('/ceu-tracking-bucket/', '');
    const signedUrl = s3.getSignedUrl('getObject', {
      Bucket: process.env.AWS_S3_BUCKET || 'ceu-tracking-bucket',
      Key: key,
      Expires: 3600
    });

    res.json({ downloadUrl: signedUrl });
  } catch (error) {
    console.error('Download error:', error);
    res.status(500).json({ error: 'Failed to generate download link' });
  }
});

export default router;
