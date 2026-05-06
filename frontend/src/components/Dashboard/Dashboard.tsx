import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { ComplianceStatus, CEUCycle, CEUSubmission } from '../../types';
import './Dashboard.css';

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const [complianceStatus, setComplianceStatus] = useState<ComplianceStatus | null>(null);
  const [recentSubmissions, setRecentSubmissions] = useState<CEUSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const [complianceRes, submissionsRes] = await Promise.all([
        api.get('/employees/compliance-status'),
        api.get('/submissions/my-submissions?limit=5')
      ]);

      setComplianceStatus(complianceRes.data);
      setRecentSubmissions(submissionsRes.data.data);
    } catch (err) {
      console.error('Failed to fetch dashboard data:', err);
      setError('Failed to load dashboard data');
    } finally {
      setIsLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'compliant':
        return '#27ae60';
      case 'at-risk':
        return '#f39c12';
      case 'overdue':
        return '#e74c3c';
      default:
        return '#95a5a6';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'compliant':
        return '✓ Compliant';
      case 'at-risk':
        return '⚠ At Risk';
      case 'overdue':
        return '✗ Overdue';
      default:
        return 'Unknown';
    }
  };

  if (isLoading) {
    return <div className="dashboard loading">Loading dashboard...</div>;
  }

  if (error) {
    return <div className="dashboard error">Error: {error}</div>;
  }

  return (
    <div className="dashboard">
      <div className="dashboard-header">
        <h1>CEU Compliance Dashboard</h1>
        <button
          className="btn btn-primary"
          onClick={() => navigate('/submit-ceu')}
        >
          + Report CEU
        </button>
      </div>

      {complianceStatus && (
        <div className="compliance-card">
          <div className="compliance-status">
            <div
              className="status-indicator"
              style={{ backgroundColor: getStatusColor(complianceStatus.status) }}
            >
              {getStatusLabel(complianceStatus.status)}
            </div>
          </div>

          <div className="compliance-details">
            <div className="detail-item">
              <label>CEUs Earned</label>
              <div className="progress-section">
                <div className="progress-bar">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.min(
                        (complianceStatus.ceuHoursEarned / complianceStatus.ceuHoursRequired) * 100,
                        100
                      )}%`,
                      backgroundColor: getStatusColor(complianceStatus.status)
                    }}
                  />
                </div>
                <p className="progress-text">
                  {complianceStatus.ceuHoursEarned} / {complianceStatus.ceuHoursRequired} CEUs
                </p>
              </div>
            </div>

            <div className="detail-item">
              <label>Current Cycle</label>
              <p>
                {new Date(complianceStatus.currentCycle.cycleStartDate).toLocaleDateString()} -
                {' '}
                {new Date(complianceStatus.currentCycle.cycleEndDate).toLocaleDateString()}
              </p>
            </div>

            <div className="detail-item">
              <label>Deadline</label>
              <p className={`deadline ${complianceStatus.daysUntilDeadline < 90 ? 'urgent' : ''}`}>
                {complianceStatus.daysUntilDeadline} days remaining
              </p>
            </div>

            <div className="detail-item">
              <label>Compliance</label>
              <p className={complianceStatus.isCompliant ? 'compliant' : 'non-compliant'}>
                {complianceStatus.isCompliant ? '✓ On Track' : '✗ Action Required'}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="recent-submissions">
        <h2>Recent Submissions</h2>
        {recentSubmissions.length === 0 ? (
          <div className="empty-state">
            <p>No submissions yet</p>
            <button
              className="btn btn-secondary"
              onClick={() => navigate('/submit-ceu')}
            >
              Submit Your First CEU
            </button>
          </div>
        ) : (
          <div className="submissions-table">
            <table>
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>CEUs</th>
                  <th>Date Earned</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {recentSubmissions.map((submission) => (
                  <tr key={submission.id}>
                    <td>{submission.provider}</td>
                    <td>{submission.ceuHours}</td>
                    <td>{new Date(submission.dateEarned).toLocaleDateString()}</td>
                    <td>
                      <span className={`status-badge status-${submission.status}`}>
                        {submission.status.charAt(0).toUpperCase() + submission.status.slice(1)}
                      </span>
                    </td>
                    <td>
                      <button
                        className="btn btn-small"
                        onClick={() => navigate(`/submissions/${submission.id}`)}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
