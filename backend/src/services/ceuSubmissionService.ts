import { pool } from '../config/database';

export class CEUSubmissionService {
  /**
   * Create a new CEU submission
   */
  async createSubmission(
    employeeId: number,
    ceuHours: number,
    provider: string,
    dateEarned: Date,
    description: string
  ) {
    const result = await pool.query(
      `INSERT INTO ceu_submissions 
       (employee_id, ceu_hours, provider, date_earned, description, submission_date, status)
       VALUES ($1, $2, $3, $4, $5, NOW(), 'pending')
       RETURNING *`,
      [employeeId, ceuHours, provider, dateEarned, description]
    );
    return result.rows[0];
  }

  /**
   * Get all submissions for an employee
   */
  async getEmployeeSubmissions(employeeId: number, limit = 10, offset = 0) {
    const result = await pool.query(
      `SELECT cs.*, COUNT(cd.id) as documentation_count
       FROM ceu_submissions cs
       LEFT JOIN ceu_documentation cd ON cs.id = cd.submission_id
       WHERE cs.employee_id = $1
       GROUP BY cs.id
       ORDER BY cs.submission_date DESC
       LIMIT $2 OFFSET $3`,
      [employeeId, limit, offset]
    );
    return result.rows;
  }

  /**
   * Get submission by ID
   */
  async getSubmissionById(submissionId: number) {
    const result = await pool.query(
      `SELECT cs.*, e.first_name, e.last_name, e.email,
              cd.file_name, cd.file_url, cd.uploaded_at
       FROM ceu_submissions cs
       INNER JOIN employees e ON cs.employee_id = e.id
       LEFT JOIN ceu_documentation cd ON cs.id = cd.submission_id
       WHERE cs.id = $1`,
      [submissionId]
    );
    return result.rows[0];
  }

  /**
   * Approve a submission
   */
  async approveSubmission(submissionId: number, reviewedBy: number, reviewNotes?: string) {
    const result = await pool.query(
      `UPDATE ceu_submissions
       SET status = 'approved', reviewed_by = $1, reviewed_at = NOW(), review_notes = $2
       WHERE id = $3
       RETURNING *`,
      [reviewedBy, reviewNotes || null, submissionId]
    );
    return result.rows[0];
  }

  /**
   * Reject a submission
   */
  async rejectSubmission(submissionId: number, reviewedBy: number, reason: string) {
    const result = await pool.query(
      `UPDATE ceu_submissions
       SET status = 'rejected', reviewed_by = $1, reviewed_at = NOW(), rejection_reason = $2
       WHERE id = $3
       RETURNING *`,
      [reviewedBy, reason, submissionId]
    );
    return result.rows[0];
  }

  /**
   * Get total approved CEUs for employee in current cycle
   */
  async getTotalApprovedCEUs(employeeId: number, cycleId: number) {
    const result = await pool.query(
      `SELECT COALESCE(SUM(ceu_hours), 0) as total
       FROM ceu_submissions
       WHERE employee_id = $1 AND ceu_cycle_id = $2 AND status = 'approved'`,
      [employeeId, cycleId]
    );
    return result.rows[0].total;
  }

  /**
   * Get submissions by status
   */
  async getSubmissionsByStatus(status: 'pending' | 'approved' | 'rejected', limit = 20, offset = 0) {
    const result = await pool.query(
      `SELECT cs.*, e.first_name, e.last_name, e.email, e.employee_id
       FROM ceu_submissions cs
       INNER JOIN employees e ON cs.employee_id = e.id
       WHERE cs.status = $1
       ORDER BY cs.submission_date DESC
       LIMIT $2 OFFSET $3`,
      [status, limit, offset]
    );
    return result.rows;
  }
}
